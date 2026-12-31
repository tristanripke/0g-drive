import { ethers } from 'ethers'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  V2_TESTNET,
  buildShareLink,
  bytesToHex,
  deriveStorageKey,
  generateFileKey,
  hashBlob,
  makeCard,
  signBinding,
  signForKeys,
  wrapFileKey,
  V2Backend,
  DriveStore,
  RelayerClient,
} from '../../core/dist/index.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CHUNK_SIZE = 1024 * 1024

export async function launchBrowser(launchOptions = {}) {
  for (const opts of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
    try {
      return await chromium.launch({ ...opts, ...launchOptions })
    } catch {
      continue
    }
  }
  throw new Error('No Chromium, Chrome, or Edge browser available for Playwright')
}

// An offline run reaches nothing but the local server. A request or WebSocket to another origin
// that no route of the harness or the suite answers is aborted and its URL recorded, so the run
// can fail with it. The browser resolves no host name but the loopback names either, which also
// stops preconnect and DNS prefetch hints from opening a socket.
export const outsideRequests = []
const guarded = new WeakSet()

async function guardOutside(context, localOrigin) {
  const isLocal = (url) => new URL(url).origin === localOrigin
  // registered first, so every route of the harness and the suite runs before it
  await context.route('**/*', (route) => {
    const url = route.request().url()
    if (isLocal(url)) return route.continue()
    outsideRequests.push(url)
    return route.abort('blockedbyclient')
  })
  await context.routeWebSocket(/.*/, (ws) => {
    if (isLocal(ws.url())) return ws.connectToServer()
    outsideRequests.push(ws.url())
    return ws.close()
  })
  guarded.add(context)
}

export async function launchOfflineBrowser(localOrigin, launchOptions = {}) {
  const browser = await launchBrowser({
    ...launchOptions,
    args: [...(launchOptions.args ?? []), '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
  })
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options = {}) => {
    // a service worker's requests pass no route
    const context = await newContext({ serviceWorkers: 'block', ...options })
    await guardOutside(context, localOrigin)
    return context
  }
  browser.newPage = () => {
    throw new Error('Use browser.newContext() and context.newPage(), so the page gets the offline guard')
  }
  return browser
}

export async function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer()
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      srv.close(() => resolvePort(addr.port))
    })
    srv.on('error', reject)
  })
}

export async function startPreviewServer() {
  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  const proc = spawn(
    process.platform === 'win32' ? 'cmd.exe' : 'npx',
    process.platform === 'win32'
      ? ['/d', '/s', '/c', `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`]
      : ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: resolve(ROOT, 'web'), stdio: ['ignore', 'pipe', 'pipe'] }
  )

  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) {
        return {
          url,
          stop: () =>
            new Promise((done) => {
              if (proc.exitCode !== null) return done()
              proc.once('exit', () => done())
              if (process.platform === 'win32') {
                spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' })
              } else {
                proc.kill('SIGTERM')
              }
              setTimeout(done, 2000)
            }),
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 150))
    }
  }
  proc.kill()
  throw new Error(`vite preview did not answer on ${url}`)
}

export class OfflineState {
  constructor() {
    this.accountId = '11111111-2222-4333-8444-555555555555'
    this.principalId = 'principal-1'
    this.verdict = 'serve'
    this.stopReason = undefined
    this.resetsAt = undefined
    this.balanceMicros = 4_820_000
    this.recurringMicros = 230_000
    this.runwaySecs = 21 * 86400
    this.debtMicros = 0
    this.topUpPaid = false
    this.relayerDown = false
    this.registeredKeys = new Set()
    this.blobs = new Map()
    this.files = []
    this.pending = new Map()
    this.nextFileId = 1
  }

  async putBlob(bytes) {
    const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const { dataHash } = await hashBlob(new Blob([buf]), CHUNK_SIZE)
    const existed = this.blobs.has(dataHash)
    this.blobs.set(dataHash, Buffer.from(buf))
    if (!existed) {
      this.files.unshift({
        fileId: `file-${this.nextFileId++}`,
        dataHash,
        fileSize: buf.length,
        availableAt: Math.floor(Date.now() / 1000),
      })
    }
    return { dataHash, fileSize: buf.length }
  }

  standingResponse() {
    return {
      accountId: this.accountId,
      principalId: this.principalId,
      keyId: 'key-1',
      verdict: this.verdict,
      ...(this.stopReason ? { reason: this.stopReason } : {}),
      ...(this.resetsAt ? { resetsAt: this.resetsAt } : {}),
    }
  }

  balanceResponse() {
    return {
      balances: [
        {
          product: 'storage',
          spendable_micros: this.balanceMicros,
          debt_micros: this.debtMicros,
          live_micros: this.balanceMicros,
          recurring_micros: this.recurringMicros,
          runway_secs: this.runwaySecs,
          read_at: Math.floor(Date.now() / 1000),
        },
      ],
    }
  }
}

export async function attachOfflineHarness(context, page, wallet, state, { walletPicker = false } = {}) {
  if (!guarded.has(context)) throw new Error('Create the context with a browser from launchOfflineBrowser()')
  const json = (route, status, body) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await context.route('**/_account/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/_account/, '')
    const body = req.postData() ? JSON.parse(req.postData()) : undefined

    if (path === '/v1/auth/email/start') return json(route, 202, {})
    if (path === '/v1/auth/email/verify') {
      if (body?.code === '000000') {
        return json(route, 401, { error: { code: 'bad_code', message: 'the code is wrong' } })
      }
      return json(route, 200, {
        session: 'offline-session',
        expires_at: Math.floor(Date.now() / 1000) + 7 * 86400,
        user_id: 'user-1',
        created: false,
        email_bound: true,
      })
    }
    if (path === '/v1/accounts') {
      return json(route, 200, {
        accounts: [
          {
            id: state.accountId,
            kind: 'personal',
            name: 'Personal',
            status: 'active',
            role: 'owner',
            principal_id: state.principalId,
          },
        ],
      })
    }
    if (path === '/v1/keys/nonce') return json(route, 200, { nonce: 'nonce-1234' })
    if (/^\/v1\/accounts\/[^/]+\/keys$/.test(path) && req.method() === 'GET') {
      return json(route, 200, {
        keys: [...state.registeredKeys].map((address, i) => ({
          id: `k-${i}`,
          type: 'signed',
          address,
          account_id: state.accountId,
          principal_id: state.principalId,
          kind: 'key',
          purpose: 'product',
          name: '0GDrive',
          expires_at: 0,
        })),
      })
    }
    if (/^\/v1\/accounts\/[^/]+\/(keys|session-keys)$/.test(path) && req.method() === 'POST') {
      if (body?.address) state.registeredKeys.add(body.address.toLowerCase())
      return json(route, 201, {
        id: `k-${state.registeredKeys.size}`,
        type: 'signed',
        address: body?.address,
        account_id: state.accountId,
        principal_id: state.principalId,
        kind: 'key',
        purpose: body?.purpose ?? 'product',
        name: body?.name ?? '0GDrive',
        expires_at: 0,
      })
    }
    if (/^\/v1\/accounts\/[^/]+\/balance$/.test(path) && req.method() === 'GET') {
      return json(route, 200, state.balanceResponse())
    }
    if (/^\/v1\/accounts\/[^/]+\/topups$/.test(path) && req.method() === 'POST') {
      return json(route, 200, { id: 'cs_test_offline', url: 'https://checkout.stripe.test/pay/cs_test_offline' })
    }
    if (/^\/v1\/accounts\/[^/]+\/topups\/[^/]+$/.test(path) && req.method() === 'GET') {
      return json(route, 200, { paid: state.topUpPaid, credited_micros: 10_000_000 })
    }
    return json(route, 404, { error: { code: 'not_found', message: 'not found' } })
  })

  await context.route(`${V2_TESTNET.relayer}/**`, async (route) => {
    if (state.relayerDown) {
      return json(route, 503, { reason: 'UNAVAILABLE', message: 'relayer offline', retry: false })
    }
    const req = route.request()
    const u = new URL(req.url())
    const path = u.pathname

    if (path === '/v1/info' && req.method() === 'GET') {
      return json(route, 200, {
        chunkSize: CHUNK_SIZE,
        maxFileSize: 1024 * 1024 * 1024,
        maxChunksPerFile: 1024,
        maxPartBytes: 16 * 1024 * 1024,
        replicas: 5,
        domain: {
          name: '0G Storage',
          version: '1',
          chainId: V2_TESTNET.chainId,
          verifyingContract: V2_TESTNET.storagePayouts,
        },
      })
    }
    if (path === '/v1/standing' && req.method() === 'GET') {
      return json(route, 200, state.standingResponse())
    }
    if (path === '/v1/files' && req.method() === 'GET') {
      return json(route, 200, { files: state.files })
    }
    if (path === '/v1/uploads' && req.method() === 'POST') {
      if (state.verdict === 'stop') {
        return json(route, 402, {
          reason: 'ACCOUNT',
          accountReason: state.stopReason ?? 'no_funds',
          message: 'account stopped',
        })
      }
      const body = JSON.parse(req.postData() || '{}')
      const hash = body.dataHash.toLowerCase()
      const fileId = `up-${state.nextFileId++}`
      if (state.blobs.has(hash)) {
        return json(route, 200, { fileId, dedup: true, completed: false, missing: [] })
      }
      const chunks = Math.max(1, Math.ceil(body.fileSize / CHUNK_SIZE))
      state.pending.set(fileId, { dataHash: hash, fileSize: body.fileSize, parts: new Map() })
      return json(route, 200, {
        fileId,
        dedup: false,
        completed: false,
        capability: 'cap-offline',
        missing: [[0, chunks]],
      })
    }
    const chunkMatch = /^\/v1\/uploads\/([^/]+)\/chunks\/(\d+)$/.exec(path)
    if (chunkMatch && req.method() === 'PUT') {
      const [, fileId, idxStr] = chunkMatch
      const entry = state.pending.get(fileId)
      if (!entry) return json(route, 404, { reason: 'NOT_PENDING', message: 'not pending' })
      const idx = Number(idxStr)
      entry.parts.set(idx, req.postDataBuffer() ?? Buffer.alloc(0))
      const count = Math.max(1, Math.ceil((req.postDataBuffer()?.length ?? 0) / CHUNK_SIZE))
      return json(route, 200, { stored: [[idx, idx + count]], moved: [] })
    }
    const completeMatch = /^\/v1\/uploads\/([^/]+)\/complete$/.exec(path)
    if (completeMatch && req.method() === 'POST') {
      const [, fileId] = completeMatch
      const entry = state.pending.get(fileId)
      if (!entry) return json(route, 404, { reason: 'NOT_PENDING', message: 'not pending' })
      const ordered = [...entry.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b)
      const full = Buffer.concat(ordered)
      state.blobs.set(entry.dataHash, full)
      if (!state.files.some((f) => f.dataHash === entry.dataHash)) {
        state.files.unshift({
          fileId,
          dataHash: entry.dataHash,
          fileSize: full.length,
          availableAt: Math.floor(Date.now() / 1000),
        })
      }
      state.pending.delete(fileId)
      return json(route, 200, { fileId })
    }
    const hotMatch = /^\/v1\/hot\/0x([0-9a-fA-F]+)$/.exec(path)
    if (hotMatch && req.method() === 'POST') {
      const hash = hotMatch[1].toLowerCase()
      const blob = state.blobs.get(hash)
      if (!blob) return json(route, 404, { reason: 'NOT_FOUND', message: 'file not found' })
      return json(route, 200, {
        url: `https://mock-hot.test/blob/${hash}`,
        providerId: 'hot-offline',
        fileSize: blob.length,
        chunkSize: CHUNK_SIZE,
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      })
    }
    const delMatch = /^\/v1\/files\/([0-9a-fA-F]+)$/.exec(path)
    if (delMatch && req.method() === 'DELETE') {
      const hash = delMatch[1].toLowerCase()
      state.files = state.files.filter((f) => f.dataHash !== hash)
      return json(route, 200, { fileId: hash, deletedAt: Math.floor(Date.now() / 1000), deletedNow: true, erasing: false })
    }
    return json(route, 404, { reason: 'NOT_FOUND', message: `unhandled ${path}` })
  })

  await context.route('https://mock-hot.test/blob/**', async (route) => {
    const hash = new URL(route.request().url()).pathname.split('/').pop()?.toLowerCase()
    const blob = hash ? state.blobs.get(hash) : null
    if (!blob) return json(route, 404, { reason: 'NOT_FOUND', message: 'missing blob' })
    const range = route.request().headers()['range']
    if (range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range)
      if (m) {
        const start = Number(m[1])
        const end = m[2] ? Math.min(blob.length - 1, Number(m[2])) : blob.length - 1
        const slice = blob.subarray(start, end + 1)
        return route.fulfill({
          status: 206,
          contentType: 'application/octet-stream',
          headers: {
            'Content-Range': `bytes ${start}-${end}/${blob.length}`,
            'Content-Length': String(slice.length),
            ETag: `"${hash}"`,
          },
          body: slice,
        })
      }
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      headers: { 'Content-Length': String(blob.length), ETag: `"${hash}"` },
      body: blob,
    })
  })

  await context.route(`${V2_TESTNET.rpc}**`, async (route) => {
    const body = JSON.parse(route.request().postData() || '{}')
    const answer = (req) => {
      switch (req.method) {
        case 'eth_chainId':
          return '0x40da'
        case 'net_version':
          return String(V2_TESTNET.chainId)
        case 'eth_getBalance':
          return '0x3782dace9d90000'
        case 'eth_blockNumber':
          return '0x100'
        default:
          return '0x'
      }
    }
    if (Array.isArray(body)) {
      return json(route, 200, body.map((r) => ({ jsonrpc: '2.0', id: r.id, result: answer(r) })))
    }
    return json(route, 200, { jsonrpc: '2.0', id: body.id ?? 1, result: answer(body) })
  })

  await page.exposeFunction('__eth', async (method, params) => {
    try {
      switch (method) {
        case 'eth_requestAccounts':
        case 'eth_accounts':
          return { ok: [wallet.address] }
        case 'eth_chainId':
          return { ok: '0x40da' }
        case 'net_version':
          return { ok: String(V2_TESTNET.chainId) }
        case 'wallet_switchEthereumChain':
        case 'wallet_addEthereumChain':
          return { ok: null }
        case 'eth_getBalance':
          return { ok: '0x3782dace9d90000' }
        case 'personal_sign': {
          const [data] = params
          return { ok: await wallet.signMessage(ethers.isHexString(data) ? ethers.getBytes(data) : data) }
        }
        default:
          return { ok: '0x' }
      }
    } catch (e) {
      return { err: e.shortMessage ?? e.message }
    }
  })

  // walletPicker: multi-wallet EIP-6963 fixture (MetaMask, Rabby, Phantom, WalletConnect) with real
  // official SVG data URIs so Get started opens Choose a wallet in place on the Start screen.
  // Pass walletPicker: 'phantom-fallback' to expose Phantom only via window.phantom.ethereum.
  const toSvgUri = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg)
  const walletFixtures = [
    {
      uuid: 'wallet-1',
      name: 'MetaMask',
      rdns: 'io.metamask',
      icon: toSvgUri(
        '<svg width="286" height="276" viewBox="0 0 286 276" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M205.692 248.199L159.179 276H126.821L80.3076 248.199L18.7324 266.563L0 203.263L18.7324 133.011L0 73.6146L18.7324 0L114.951 57.5478H171.049L267.267 0L286 73.6146L267.267 133.011L286 203.263L267.267 266.563L205.692 248.199Z" fill="#FA4B00"/><path d="M154.991 226.217L174.877 97.109L171.049 57.5478H114.951L111.123 97.109L131.009 226.217H154.991Z" fill="#FF8552"/></svg>'
      ),
    },
    {
      uuid: 'wallet-2',
      name: 'Rabby',
      rdns: 'io.rabby',
      icon: toSvgUri(
        '<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" fill="#8697FF"/><path d="M400.96 222.809C412.465 197.022 355.591 124.978 301.257 94.9627C267.009 71.7103 231.322 74.9048 224.094 85.1143C208.233 107.52 276.617 126.506 322.352 148.66C312.521 152.945 303.256 160.633 297.808 170.465C280.758 151.788 243.335 135.705 199.424 148.66C169.832 157.391 145.24 177.973 135.735 209.061C133.425 208.031 130.868 207.459 128.178 207.459C117.891 207.459 109.551 215.827 109.551 226.149C109.551 236.471 117.891 244.839 128.178 244.839C130.085 244.839 136.047 243.555 136.047 243.555L231.322 244.248C193.22 304.898 163.108 313.764 163.108 324.271C163.108 334.778 191.919 331.931 202.738 328.014C254.525 309.265 310.147 250.832 319.692 234.011C359.774 239.029 393.459 239.623 400.96 222.809Z" fill="white"/></svg>'
      ),
    },
    {
      uuid: 'wallet-3',
      name: 'Phantom',
      rdns: 'app.phantom',
      icon: toSvgUri(
        '<svg width="128" height="128" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="128" height="128" fill="#AB9FF2"/><path fill-rule="evenodd" clip-rule="evenodd" d="M55.6416 82.1477C50.8744 89.4525 42.8862 98.6966 32.2568 98.6966C27.232 98.6966 22.4004 96.628 22.4004 87.6424C22.4004 64.7584 53.6445 29.3335 82.6339 29.3335C99.1257 29.3335 105.697 40.7755 105.697 53.7689C105.697 70.4471 94.8739 89.5171 84.1156 89.5171C80.7013 89.5171 79.0264 87.6424 79.0264 84.6688C79.0264 83.8931 79.1552 83.0527 79.4129 82.1477C75.7409 88.4182 68.6546 94.2361 62.0192 94.2361C57.1877 94.2361 54.7397 91.1979 54.7397 86.9314C54.7397 85.3799 55.0618 83.7638 55.6416 82.1477ZM80.6133 53.3182C80.6133 57.1044 78.3795 58.9975 75.8806 58.9975C73.3438 58.9975 71.1479 57.1044 71.1479 53.3182C71.1479 49.532 73.3438 47.6389 75.8806 47.6389C78.3795 47.6389 80.6133 49.532 80.6133 53.3182ZM94.8102 53.3184C94.8102 57.1046 92.5763 58.9977 90.0775 58.9977C87.5407 58.9977 85.3447 57.1046 85.3447 53.3184C85.3447 49.5323 87.5407 47.6392 90.0775 47.6392C92.5763 47.6392 94.8102 49.5323 94.8102 53.3184Z" fill="#FFFDF8"/></svg>'
      ),
    },
    {
      uuid: 'wallet-4',
      name: 'WalletConnect',
      rdns: 'walletconnect',
      icon: toSvgUri(
        '<svg fill="none" height="400" viewBox="0 0 400 400" width="400" xmlns="http://www.w3.org/2000/svg"><circle cx="200" cy="200" fill="#3396ff" r="199.5" stroke="#66b1ff"/><path d="m122.519 148.965c42.791-41.729 112.171-41.729 154.962 0l5.15 5.022c2.14 2.086 2.14 5.469 0 7.555l-17.617 17.18c-1.07 1.043-2.804 1.043-3.874 0l-7.087-6.911c-29.853-29.111-78.253-29.111-108.106 0l-7.59 7.401c-1.07 1.043-2.804 1.043-3.874 0l-17.617-17.18c-2.14-2.086-2.14-5.469 0-7.555zm191.397 35.529 15.679 15.29c2.14 2.086 2.14 5.469 0 7.555l-70.7 68.944c-2.139 2.087-5.608 2.087-7.748 0l-50.178-48.931c-.535-.522-1.402-.522-1.937 0l-50.178 48.931c-2.139 2.087-5.608 2.087-7.748 0l-70.7015-68.945c-2.1396-2.086-2.1396-5.469 0-7.555l15.6795-15.29c2.1396-2.086 5.6085-2.086 7.7481 0l50.1789 48.932c.535.522 1.402.522 1.937 0l50.177-48.932c2.139-2.087 5.608-2.087 7.748 0l50.179 48.932c.535.522 1.402.522 1.937 0l50.179-48.931c2.139-2.087 5.608-2.087 7.748 0z" fill="#fff"/></svg>'
      ),
    },
  ]
  await context.addInitScript(({ walletPicker, walletFixtures }) => {
    const provider = {
      isMetaMask: true,
      async request({ method, params }) {
        const r = await window.__eth(method, params)
        if (r.err) throw Object.assign(new Error(r.err), { code: -32000 })
        return r.ok
      },
      on() {},
      removeListener() {},
    }
    window.ethereum = provider
    if (!walletPicker) return
    const fallbackPhantom = walletPicker === 'phantom-fallback'
    if (fallbackPhantom) {
      window.phantom = {
        ethereum: {
          async request({ method, params }) {
            const r = await window.__eth(method, params)
            if (r.err) throw Object.assign(new Error(r.err), { code: -32000 })
            return r.ok
          },
          on() {},
          removeListener() {},
        },
      }
    }
    const infos = fallbackPhantom
      ? walletFixtures.filter((w) => w.rdns !== 'app.phantom')
      : walletPicker === 'iconless'
        ? walletFixtures.map((w) => (w.rdns === 'io.rabby' ? { ...w, icon: '' } : w))
        : walletFixtures
    const announce = () =>
      infos.forEach((info) =>
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }))
      )
    window.addEventListener('eip6963:requestProvider', announce)
    announce()
  }, { walletPicker, walletFixtures })
}

// extraFiles: that many more small text files at the root (file-01.txt, ...), for a long list
export async function seedDriveInState(wallet, state, { withFiles = true, withTrash = true, password, extraFiles = 0 } = {}) {
  const masterKey = crypto.getRandomValues(new Uint8Array(32))
  const storageKey = deriveStorageKey(masterKey)
  state.registeredKeys.add(storageKey.address.toLowerCase())

  const { recoveryKey, shareKey } = await signForKeys(wallet, wallet.address, true)
  const binding = await signBinding(wallet, wallet.address, storageKey.address)
  const card = await makeCard({
    wallet: wallet.address,
    account: storageKey.address,
    binding,
    masterKey,
    recoveryKey,
    shareKey: shareKey.pubKey,
    ...(password ? { password } : {}),
  })

  const origFetch = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    if (url.startsWith(V2_TESTNET.relayer)) {
      const path = new URL(url).pathname
      const method = (init.method ?? 'GET').toUpperCase()
      const resp = (status, body) =>
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
      if (path === '/v1/info') {
        return resp(200, {
          chunkSize: CHUNK_SIZE,
          maxFileSize: 1024 * 1024 * 1024,
          maxChunksPerFile: 1024,
          maxPartBytes: 16 * 1024 * 1024,
          replicas: 5,
          domain: {
            name: '0G Storage',
            version: '1',
            chainId: V2_TESTNET.chainId,
            verifyingContract: V2_TESTNET.storagePayouts,
          },
        })
      }
      if (path === '/v1/standing') return resp(200, state.standingResponse())
      if (path === '/v1/files') return resp(200, { files: state.files })
      if (path === '/v1/uploads' && method === 'POST') {
        const body = JSON.parse(init.body)
        const hash = body.dataHash.toLowerCase()
        const fileId = `seed-${state.nextFileId++}`
        if (state.blobs.has(hash)) return resp(200, { fileId, dedup: true, completed: false, missing: [] })
        const chunks = Math.max(1, Math.ceil(body.fileSize / CHUNK_SIZE))
        state.pending.set(fileId, { dataHash: hash, fileSize: body.fileSize, parts: new Map() })
        return resp(200, { fileId, dedup: false, completed: false, capability: 'cap', missing: [[0, chunks]] })
      }
      const cm = /^\/v1\/uploads\/([^/]+)\/chunks\/(\d+)$/.exec(path)
      if (cm && method === 'PUT') {
        const entry = state.pending.get(cm[1])
        const buf = Buffer.from(await new Response(init.body).arrayBuffer())
        entry.parts.set(Number(cm[2]), buf)
        return resp(200, { stored: [[Number(cm[2]), Number(cm[2]) + 1]], moved: [] })
      }
      const fm = /^\/v1\/uploads\/([^/]+)\/complete$/.exec(path)
      if (fm && method === 'POST') {
        const entry = state.pending.get(fm[1])
        const ordered = [...entry.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b)
        const full = Buffer.concat(ordered)
        state.blobs.set(entry.dataHash, full)
        state.files.unshift({
          fileId: fm[1],
          dataHash: entry.dataHash,
          fileSize: full.length,
          availableAt: Math.floor(Date.now() / 1000),
        })
        state.pending.delete(fm[1])
        return resp(200, { fileId: fm[1] })
      }
      const hm = /^\/v1\/hot\/0x([0-9a-fA-F]+)$/.exec(path)
      if (hm && method === 'POST') {
        const blob = state.blobs.get(hm[1].toLowerCase())
        if (!blob) return resp(404, { reason: 'NOT_FOUND' })
        return resp(200, {
          url: `https://mock-hot.test/blob/${hm[1].toLowerCase()}`,
          providerId: 'hot-seed',
          fileSize: blob.length,
          chunkSize: CHUNK_SIZE,
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
        })
      }
      const dm = /^\/v1\/files\/([0-9a-fA-F]+)$/.exec(path)
      if (dm && method === 'DELETE') {
        const hash = dm[1].toLowerCase()
        state.files = state.files.filter((f) => f.dataHash !== hash)
        return resp(200, { fileId: hash, deletedAt: Math.floor(Date.now() / 1000), deletedNow: true, erasing: false })
      }
      return resp(404, { reason: 'NOT_FOUND', message: `unhandled ${method} ${path}` })
    }
    if (url.startsWith('https://mock-hot.test/blob/')) {
      const hash = url.split('/').pop().toLowerCase()
      const blob = state.blobs.get(hash)
      if (!blob) return new Response('not found', { status: 404 })
      const range = init.headers?.Range ?? init.headers?.range
      if (range) {
        const m = /bytes=(\d+)-(\d*)/.exec(range)
        if (m) {
          const start = Number(m[1])
          const end = m[2] ? Math.min(blob.length - 1, Number(m[2])) : blob.length - 1
          return new Response(blob.subarray(start, end + 1), { status: 206 })
        }
      }
      return new Response(blob, { status: 200 })
    }
    return origFetch(input, init)
  }

  try {
    const relayer = new RelayerClient(V2_TESTNET)
    const backend = new V2Backend(relayer, storageKey, masterKey, { card })
    const store = new DriveStore(backend)
    await backend.saveCard(card)

    let sharedActiveHash = ''
    let sharedExpiredHash = ''
    let sharedOldHash = ''

    if (withFiles) {
      await store.createFolder('Contracts')
      await store.createFolder('Photos')

      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzhhYWGMYAEYB8RmROaABADeOQ8CXl/xfgAAAABJRU5ErkJggg==',
        'base64'
      )
      const samples = [
        { name: 'quarterly-report-q3.pdf', mime: 'text/plain', data: Buffer.from('Quarterly report Q3 summary.\n') },
        { name: 'harbour-at-dusk.png', mime: 'image/png', data: png },
        { name: 'notes.md', mime: 'text/markdown', data: Buffer.from('# Notes\n\nHarbour meeting notes.\n') },
        { name: 'budget-2027.txt', mime: 'text/plain', data: Buffer.from('Budget 2027 draft.\n') },
      ]
      for (let i = 1; i <= extraFiles; i++) {
        samples.push({ name: `file-${String(i).padStart(2, '0')}.txt`, mime: 'text/plain', data: Buffer.from(`File ${i}.\n`) })
      }
      const keys = samples.map(() => generateFileKey())
      const uploaded = await backend.uploadFiles(
        samples.map((s, i) => ({ data: new Blob([s.data]), encryption: { type: 'aes256', key: keys[i] } })),
        {}
      )
      const metas = []
      for (let i = 0; i < samples.length; i++) {
        const ref = uploaded.files[i].ref
        metas.push({
          id: `seed_f${i + 1}`,
          name: samples[i].name,
          size: samples[i].data.length,
          mime: samples[i].mime,
          uploadedAt: Date.now() - (i + 1) * 3600_000,
          encryption: 'aes256',
          ...ref,
          wrappedKey: await wrapFileKey(masterKey, keys[i]),
          network: 'testnet:v2',
        })
      }
      await store.putFileRecords('', metas)

      const { grant, expiresAt } = await relayer.signReadGrant(
        storageKey,
        metas[0].rootHashes[0].replace(/^0x/i, '').toLowerCase(),
        86400
      )
      sharedActiveHash = buildShareLink({
        v: 1,
        n: metas[0].name,
        m: 'application/pdf',
        z: metas[0].size,
        r: metas[0].rootHashes,
        q: [],
        k: bytesToHex(keys[0]),
        g: grant,
        x: expiresAt,
      })
      sharedExpiredHash = buildShareLink({
        v: 1,
        n: metas[0].name,
        m: 'application/pdf',
        z: metas[0].size,
        r: metas[0].rootHashes,
        q: [],
        k: bytesToHex(keys[0]),
        g: grant,
        x: Date.now() - 3600_000,
      })
      sharedOldHash = buildShareLink({
        v: 1,
        n: metas[0].name,
        m: 'application/pdf',
        z: metas[0].size,
        r: metas[0].rootHashes,
        q: [],
        k: bytesToHex(keys[0]),
      })

      if (withTrash) {
        await store.removeFileRecords('', [metas[3].id], true)
      }
    }

    return {
      masterKeyHex: bytesToHex(masterKey),
      card,
      sharedActiveHash,
      sharedExpiredHash,
      sharedOldHash,
    }
  } finally {
    globalThis.fetch = origFetch
  }
}
