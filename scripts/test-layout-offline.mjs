import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  launchOfflineBrowser,
  outsideRequests,
  startPreviewServer,
} from './lib/offline-harness.mjs'
import { createLayoutHelpers, runStaticStyleAndCopyChecks } from './lib/layout-audit-helpers.mjs'
import {
  runExistingAccountCodeStepCheck,
  runOnboardingLayoutChecks,
  runWalletPickerLayoutChecks,
} from './lib/onboarding-layout-checks.mjs'
import { runWorkspaceLayoutChecks } from './lib/workspace-layout-checks.mjs'
import { runSearchAndAssistantChecks } from './lib/search-and-assistant-checks.mjs'
import { runModalInteractionChecks } from './lib/modal-interaction-checks.mjs'
import { runPanesAndScrollChecks } from './lib/panes-and-scroll-checks.mjs'
import { runInteractionAndOverlayChecks } from './lib/interaction-and-overlay-checks.mjs'
import { runFocusAndLayerChecks } from './lib/focus-and-layers-checks.mjs'
import { runUiChecks } from './lib/ui-checks.mjs'
import { runSurfaceAndBootChecks } from './lib/surface-and-boot-checks.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SHOT_DIR = process.env.SHOT_DIR || resolve(tmpdir(), '0gdrive-layout-verify')
const SAVE_SHOTS = process.argv.includes('--screenshots') || Boolean(process.env.SHOT_DIR)
if (SAVE_SHOTS) mkdirSync(SHOT_DIR, { recursive: true })

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

runStaticStyleAndCopyChecks({ root: ROOT, check })

const server = await startPreviewServer()
const browser = await launchOfflineBrowser(new URL(server.url).origin)
const consoleErrors = []
const pageErrors = []
const setupTopBar = {}
const menuShapes = {}

const helpers = createLayoutHelpers({
  root: ROOT,
  shotDir: SHOT_DIR,
  saveShots: SAVE_SHOTS,
  check,
  consoleErrors,
  pageErrors,
})

const ctx = {
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  shotDir: SHOT_DIR,
  saveShots: SAVE_SHOTS,
  setupTopBar,
  menuShapes,
  ...helpers,
}

const moduleCtx = {
  browser,
  server,
  check,
  attachAssistantRoutes: helpers.attachAssistantRoutes,
  watch: helpers.watch,
}

try {
  await runOnboardingLayoutChecks(ctx)
  await runWorkspaceLayoutChecks(ctx)
  await runExistingAccountCodeStepCheck(ctx)
  await runSearchAndAssistantChecks(ctx)
  await runModalInteractionChecks(ctx)
  await runPanesAndScrollChecks(ctx)
  await runInteractionAndOverlayChecks(ctx)
  await runWalletPickerLayoutChecks(ctx)
  await runFocusAndLayerChecks(moduleCtx)
  await runUiChecks(moduleCtx)
  await runSurfaceAndBootChecks(moduleCtx)
} finally {
  await browser.close()
  await server.stop()
}

check('Zero console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors))
check('Zero uncaught page errors', pageErrors.length === 0, JSON.stringify(pageErrors))
check('No request left the local server', outsideRequests.length === 0, JSON.stringify([...new Set(outsideRequests)]))

const passed = results.filter((r) => r.ok).length
console.log(`${passed}/${results.length} checks passed`)
if (SAVE_SHOTS) console.log(`Screenshots saved in ${SHOT_DIR}`)
process.exit(passed === results.length ? 0 : 1)
