// The app on 0G Storage v0.2.0, in headless Chromium with an injected
// wallet (a fresh key: it only signs): sign in to 0G Storage by email (a
// wrong code refused), create the drive (3 signatures, no transaction), a
// folder and uploads with no wallet prompt, preview, a share link read with
// no account, a recovery password, the storage row (Active, the account id
// to copy), a second device signing in and restoring with one signature, a
// device holding the key opening the drive with no sign-in, another wallet
// told the account holds someone else's drive, the drive opened read-only
// with its password and no wallet, delete forever, a stopped account
// refusing uploads up front, and the sign-in and storage row at 390 px.
// The sign-in is the test account's stand-in (lib/account.mjs). The run's
// files are deleted at the end and its keys revoked.
//
//   node scripts/test-v2-app.mjs [http://localhost:5173]
import { chromium } from 'playwright'
import { answerAsks } from './lib/ask.mjs'
import { ethers } from 'ethers'
import { connectExtension } from './lib/connect.mjs'
import { RelayerClient, V2_TESTNET, deriveStorageKey, downloadV2, hexToBytes, parseShareLink } from '../core/dist/index.js'
import { mockAccountService, revokeTestKeys, runFiles, signInByEmail } from './lib/account.mjs'

const base = process.argv[2] ?? 'http://localhost:5173'
const provider = new ethers.JsonRpcProvider(V2_TESTNET.rpc)
const t0 = Date.now()
const el = () => `[${((Date.now() - t0) / 1000).toFixed(0)}s]`
const step = (m) => console.log(`${el()} ${m}`)
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${el()} ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const wallet = ethers.Wallet.createRandom().connect(provider)
const stranger = ethers.Wallet.createRandom().connect(provider)
step(`fresh wallet ${wallet.address}`)

const prompts = { tx: 0, sign: 0 }
async function rpc(w, method, params) {
  switch (method) {
    case 'eth_requestAccounts':
    case 'eth_accounts':
      return [w.address]
    case 'eth_chainId':
      return '0x' + V2_TESTNET.chainId.toString(16)
    case 'net_version':
      return String(V2_TESTNET.chainId)
    case 'wallet_switchEthereumChain':
    case 'wallet_addEthereumChain':
      return null
    case 'personal_sign': {
      prompts.sign++
      const [data] = params
      return w.signMessage(ethers.isHexString(data) ? ethers.getBytes(data) : data)
    }
    case 'eth_sendTransaction': {
      prompts.tx++
      const [tx] = params
      const sent = await w.sendTransaction({ to: tx.to, data: tx.data, value: tx.value ? BigInt(tx.value) : 0n, gasLimit: tx.gas ? BigInt(tx.gas) : undefined })
      return sent.hash
    }
    default:
      return provider.send(method, params ?? [])
  }
}

const browser = await chromium.launch()
const errors = []
/** A page in its own context (a separate device: its own localStorage), with or without the wallet. */
async function device({ width = 1280, withWallet = true, w = wallet } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await mockAccountService(context)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  answerAsks(page, (q) => (q.title === 'New folder' ? 'Recipes' : true))
  if (withWallet) {
    await page.exposeFunction('__eth', async (method, params) => {
      try {
        return { ok: await rpc(w, method, params) }
      } catch (e) {
        return { err: e.shortMessage ?? e.message }
      }
    })
    await page.addInitScript(() => {
      const listeners = {}
      window.ethereum = {
        isMetaMask: true,
        async request({ method, params }) {
          const r = await window.__eth(method, params)
          if (r.err) throw Object.assign(new Error(r.err), { code: -32000 })
          return r.ok
        },
        on(ev, fn) {
          ;(listeners[ev] ??= []).push(fn)
        },
        removeListener() {},
      }
    })
  }
  return { context, page }
}

const storageRow = (page) => page.locator('#account .file-row-item dd').first()
const nav = (page, name) => page.locator('.sidebar').getByRole('button', { name, exact: true })
const row = (page, name) => page.locator('table tr', { has: page.locator('.fname-btn', { hasText: name }) })

async function uploadAndWait(page, files) {
  await page.setInputFiles('input.file-picker', files)
  await page.waitForFunction(
    (names) => {
      const rows = [...document.querySelectorAll('.queue-item')]
      return names.every((n) => rows.some((r) => r.textContent.includes(n) && (r.querySelector('.q-state.s-done') || r.classList.contains('q-error'))))
    },
    files.map((f) => f.name),
    { timeout: 8 * 60_000, polling: 1000 }
  )
  const failed = await page.$$eval('.queue-item', (rows) => rows.filter((r) => r.classList.contains('q-error')).map((r) => r.textContent))
  if (failed.length) throw new Error(`upload failed: ${failed.join(' | ')}`)
  for (const f of files) await row(page, f.name).waitFor({ timeout: 3 * 60_000 })
}

let masterKeyHex = null
let page
try {
  // ── device 1: sign in to 0G Storage, then create the drive ──
  ;({ page } = await device())
  await page.goto(base)
  await connectExtension(page)
  await page.getByRole('textbox', { name: 'Email address' }).fill('tests@0gdrive.test', { timeout: 2 * 60_000 })
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByRole('textbox', { name: 'Verification code' }).fill('000000')
  await page.getByRole('button', { name: 'Continue' }).click()
  const refused = await page.locator('.step-card .error-text').textContent({ timeout: 30_000 })
  check('sign-in: a wrong code is refused, in words', /wrong or has expired/.test(refused), refused)
  await page.getByRole('textbox', { name: 'Verification code' }).fill('123456')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Create my drive' }).click({ timeout: 2 * 60_000 })
  await page.getByRole('button', { name: 'New', exact: true }).waitFor({ timeout: 5 * 60_000 })
  check('drive created: 3 signatures, no transaction', prompts.sign === 3 && prompts.tx === 0, `${prompts.sign} signatures, ${prompts.tx} tx`)
  masterKeyHex = await page.evaluate((a) => localStorage.getItem('0gdrive:masterkey:' + a.toLowerCase()), wallet.address)
  await nav(page, 'Settings').click()
  await storageRow(page).filter({ hasText: /Active|Stopped|Not set up/ }).waitFor({ timeout: 60_000 })
  check('storage row after setup: Active', (await storageRow(page).textContent()).includes('Active'), await storageRow(page).textContent())
  await page.locator('#account').getByRole('button', { name: 'Copy Account ID', exact: true }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check('…with the account id to copy (for funding)', /^[0-9a-f-]{36}$/i.test(copied), copied)
  await nav(page, 'My drive').click()

  let p0 = { ...prompts }
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
  await page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ timeout: 2 * 60_000 })
  await page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).click()
  await page.locator('.breadcrumb', { hasText: 'Recipes' }).waitFor()
  await uploadAndWait(page, [
    { name: 'pancakes.md', mimeType: 'text/markdown', buffer: Buffer.from('Fluffy pancakes: 200g flour, 2 eggs, 300ml milk.') },
    { name: 'ramen.txt', mimeType: 'text/plain', buffer: Buffer.from('拉面做法:猪骨熬汤八小时。') },
  ])
  check('a folder and 2 uploads with no wallet prompt', prompts.tx === p0.tx && prompts.sign === p0.sign, `${prompts.tx - p0.tx} tx, ${prompts.sign - p0.sign} signatures`)

  await row(page, 'pancakes.md').locator('.fname-btn').dblclick()
  // Markdown: shown formatted, in a sandboxed frame (MarkdownPreview.tsx)
  const mdFrame = page.locator('.preview-modal iframe.preview-md')
  await mdFrame.waitFor({ timeout: 2 * 60_000 })
  const previewed = await (await (await mdFrame.elementHandle()).contentFrame()).evaluate(() => document.body.textContent.trim())
  check('preview downloads and decrypts', previewed.startsWith('Fluffy pancakes'), JSON.stringify(previewed.slice(0, 40)))
  await page.keyboard.press('Escape')

  // a share link, opened with nothing but the link
  await row(page, 'ramen.txt').getByRole('button', { name: 'Share' }).click()
  await page.getByRole('button', { name: 'Create link' }).click()
  const link = await page.locator('.share-link-box input').inputValue({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  const payload = parseShareLink(new URL(link).hash)?.payload
  const sharedBytes = await downloadV2(new RelayerClient(V2_TESTNET), payload.r, { grant: payload.g }, { decryption: { symmetricKey: payload.k } })
  const day = Math.abs(payload.x - Date.now() - 86_400_000) < 600_000
  check('a share link reads with nothing but the link (its grant), for a day by default', new TextDecoder().decode(sharedBytes.data) === '拉面做法:猪骨熬汤八小时。' && day, `${payload?.r?.[0]} until ${new Date(payload?.x).toISOString()}`)

  // a recovery password: saved with the drive, no prompt
  p0 = { ...prompts }
  await nav(page, 'Settings').click()
  await page.locator('#security [data-row="password"] button').click()
  const pw = page.locator('.modal input[type="password"]')
  await pw.nth(0).fill('correct horse battery staple')
  await pw.nth(1).fill('correct horse battery staple')
  await page.locator('.modal button[type="submit"]').click()
  await page.locator('#security [data-row="password"] .sec-ok', { hasText: 'Set' }).waitFor({ timeout: 2 * 60_000 })
  check('recovery password set with no wallet prompt', prompts.tx === p0.tx && prompts.sign === p0.sign)

  // ── device 2: the same wallet, nothing on the device ──
  const d2 = await device()
  await d2.page.goto(base)
  await connectExtension(d2.page)
  p0 = { ...prompts }
  await signInByEmail(d2.page)
  await d2.page.getByRole('button', { name: 'Open my drive' }).click({ timeout: 2 * 60_000 })
  await d2.page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ timeout: 3 * 60_000 })
  check('a second device signs in and restores with one signature', prompts.sign === p0.sign + 1 && prompts.tx === p0.tx, `${prompts.sign - p0.sign} signature(s)`)
  await d2.page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).click()
  await row(d2.page, 'ramen.txt').waitFor({ timeout: 2 * 60_000 })
  check('…and sees the files', true)
  await d2.context.close()

  // ── a device with the drive key opens the drive by itself; one without asks to sign in ──
  {
    const withKey = await device()
    await withKey.context.addInitScript(([a, k]) => localStorage.setItem('0gdrive:masterkey:' + a.toLowerCase(), k), [wallet.address, masterKeyHex])
    p0 = { ...prompts }
    await withKey.page.goto(base)
    await connectExtension(withKey.page)
    await withKey.page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ timeout: 3 * 60_000 })
    check('key on the device: the drive opens with no sign-in and no wallet prompt',
      prompts.sign === p0.sign && prompts.tx === p0.tx && (await withKey.page.getByRole('button', { name: /Send code|Finish setup|Create my drive/ }).count()) === 0,
      JSON.stringify({ sign: prompts.sign - p0.sign }))
    await withKey.context.close()

    const noKey = await device()
    await noKey.page.goto(base)
    await connectExtension(noKey.page)
    await noKey.page.getByRole('button', { name: 'Send code' }).waitFor({ timeout: 2 * 60_000 })
    check('…and with no key on the device, it asks to sign in to 0G Storage', (await noKey.page.getByRole('button', { name: /Create my drive|Open my drive/ }).count()) === 0)
    await noKey.context.close()

    // another wallet, the same email: one drive per account
    const other = await device({ w: stranger })
    await other.page.goto(base)
    await connectExtension(other.page)
    await signInByEmail(other.page)
    const told = await other.page.locator('.step-card', { hasText: 'belongs to another wallet' }).textContent({ timeout: 2 * 60_000 }).catch(() => '')
    check('another wallet signed in to that email: told the account holds another wallet’s drive, no Create',
      told.includes('belongs to another wallet') && (await other.page.getByRole('button', { name: 'Create my drive' }).count()) === 0, told.slice(0, 120))
    await other.context.close()
  }

  // ── device 3: no wallet, the address and the password ──
  const d3 = await device({ withWallet: false })
  await d3.page.goto(base)
  await d3.page.getByRole('button', { name: 'Lost access to your wallet?' }).click()
  await signInByEmail(d3.page)
  await d3.page.getByLabel('Wallet address', { exact: true }).fill(wallet.address)
  await d3.page.getByLabel('Recovery password', { exact: true }).fill('correct horse battery staple')
  await d3.page.getByRole('button', { name: 'Open drive', exact: true }).click()
  await d3.page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ timeout: 3 * 60_000 })
  check('no wallet: opened read-only with the password', (await d3.page.textContent('body')).includes('Opened with a recovery password.'))
  await d3.context.close()

  // ── delete forever: the file is deleted from 0G ──
  const ref = payload.r[0].replace(/^0x/, '')
  await page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).click()
  await row(page, 'ramen.txt').locator('.row-more-btn .more-btn').click()
  await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
  await nav(page, 'Activity').click()
  await page.locator('.activity li', { hasText: 'ramen.txt moved to trash' }).waitFor({ timeout: 2 * 60_000 })
  await page.locator('[data-guide="trash"]').click()
  await row(page, 'ramen.txt').hover()
  await row(page, 'ramen.txt').getByRole('button', { name: 'Delete forever' }).click()
  await nav(page, 'Activity').click()
  await page.locator('.activity li', { hasText: 'ramen.txt deleted forever' }).waitFor({ timeout: 2 * 60_000 })
  await page.waitForTimeout(8000)
  const account = deriveStorageKey(hexToBytes(masterKeyHex))
  const left = (await runFiles(new RelayerClient(V2_TESTNET), account)).map((f) => f.dataHash.replace(/^0x/, ''))
  check('delete forever deletes the file from 0G', !left.includes(ref), `${left.length} files left`)

  // ── a stopped account (not funded, a budget spent): uploads are refused up front, in words ──
  await page.route('**/v1/standing', (route) =>
    route.fulfill({ json: { accountId: copied, principalId: 'p', keyId: 'k', verdict: 'stop', reason: 'no_funds' } })
  )
  await page.reload()
  await page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ timeout: 3 * 60_000 })
  await nav(page, 'Settings').click()
  await storageRow(page).filter({ hasText: 'Stopped' }).waitFor({ timeout: 60_000 })
  await page.getByRole('button', { name: 'New', exact: true }).click()
  const refusedUpload = await page.getByRole('menuitem', { name: 'Upload files', exact: true }).evaluate((e) => ({
    off: e.getAttribute('aria-disabled'),
    said: document.getElementById(e.getAttribute('aria-describedby') ?? '')?.textContent ?? '',
  }))
  await page.keyboard.press('Escape')
  const pickerOff = await page.locator('input.file-picker').isDisabled()
  check('stopped account: the storage row says so, and an upload is refused before sending',
    refusedUpload.off === 'true' && /run out of funds/.test(refusedUpload.said) && pickerOff && (await storageRow(page).textContent()).includes('Out of funds'), JSON.stringify({ ...refusedUpload, pickerOff }))
  await page.unroute('**/v1/standing')

  // ── 390 px: the sign-in, the restore banner and the storage row fit a phone ──
  const phone = await device({ width: 390 })
  await phone.page.goto(base)
  await connectExtension(phone.page)
  await phone.page.getByRole('button', { name: 'Send code' }).waitFor({ timeout: 2 * 60_000 })
  const signInFits = await phone.page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth)
  await signInByEmail(phone.page)
  await phone.page.getByRole('button', { name: 'Open my drive' }).waitFor({ timeout: 2 * 60_000 })
  const bannerFits = await phone.page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth)
  await phone.page.getByRole('button', { name: 'Open my drive' }).click()
  await phone.page.locator('.sidebar .tree-name', { hasText: 'Recipes' }).waitFor({ state: 'attached', timeout: 3 * 60_000 })
  // the sidebar is a drawer on phones: open it, go to Settings, then the storage row must be on screen
  await phone.page.locator('.nav-toggle').click()
  await nav(phone.page, 'Settings').click()
  await phone.page.locator('#account .file-row-item').first().waitFor({ state: 'visible', timeout: 60_000 })
  await phone.page.locator('#account').getByRole('button', { name: 'Copy ID', exact: true }).waitFor({ timeout: 60_000 })
  await phone.page.waitForTimeout(500) // the drawer slides out
  const storage = await phone.page.evaluate(() => {
    // measure the row's cells (its term and definitions)
    const first = document.querySelector('#account .file-row-item')
    const cells = [...first.children].filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect())
    const btn = first.querySelector('button').getBoundingClientRect()
    return {
      left: Math.min(...cells.map((c) => c.left)),
      right: Math.max(...cells.map((c) => c.right)),
      rowWidth: Math.max(...cells.map((c) => c.right)) - Math.min(...cells.map((c) => c.left)),
      button: btn.right,
      width: window.innerWidth,
      scroll: document.scrollingElement.scrollWidth,
    }
  })
  check(
    '390 px: the sign-in, the restore banner and the storage row (with Copy account id) fit, no horizontal scroll',
    signInFits && bannerFits && storage.rowWidth > 0 && storage.left >= 0 && storage.right <= storage.width && storage.button <= storage.width && storage.scroll <= storage.width,
    JSON.stringify({ signInFits, bannerFits, ...storage })
  )
  await phone.context.close()
} catch (err) {
  check('run completed', false, err.message.split('\n')[0])
  const a = await page?.$$eval('.activity li', (els) => els.slice(0, 15).map((e) => e.textContent)).catch(() => [])
  console.log('activity:\n  ' + (a ?? []).join('\n  '))
} finally {
  if (masterKeyHex) {
    const account = deriveStorageKey(hexToBytes(masterKeyHex))
    const r = new RelayerClient(V2_TESTNET)
    const files = await runFiles(r, account)
    for (const f of files) await r.delete(account, f.dataHash).catch(() => undefined)
    step(`deleted the drive's ${files.length} files`)
  }
  await browser.close()
  await revokeTestKeys()
}

if (errors.length) console.log('page errors:\n  ' + errors.join('\n  '))
const passed = results.filter((r) => r.ok).length
console.log(`\n${passed}/${results.length} checks passed`)
process.exit(passed === results.length && results.length > 0 ? 0 : 1)
