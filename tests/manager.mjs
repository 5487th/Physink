// Browser integration for the install lifecycle. The real installation is read-only.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import {
  realpathSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  readdirSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import axe from 'axe-core'
import { boot, origin } from './driver.mjs'
import { resolve, join, dirname, basename } from 'node:path'
import { pathToFileURL } from 'node:url'
if (!origin.endsWith(':4318')) throw Error('Use the isolated test server')
const state = () =>
  fetch(origin + '/api/model')
    .then((r) => r.json())
    .catch(() => null)
assert.equal(await state(), null, 'Close the previous QA session first')
const parent = realpathSync('qa')
const folder = realpathSync(mkdtempSync(join(parent, 'installer-browser-')))
assert.equal(dirname(folder), parent)
const api = fork('server/index.ts', [], {
  execArgv: ['--import', pathToFileURL(resolve('tests/installer-fixture.mjs')).href],
  cwd: process.env.PHYSINK_TEST_LITE || process.cwd(),
  silent: true,
  windowsHide: true,
  env: { ...process.env, PHYSINK_DISABLE_LOCAL_AI: '0', PHYSINK_TEST_INSTALL: folder },
})
const logs = []
for (const stream of [api.stdout, api.stderr]) stream.on('data', (d) => logs.push(d.toString()))
async function setBehavior(behavior = 'normal', ms = 0) {
  const msg = once(api, 'message', { signal: AbortSignal.timeout(4000) })
  api.send({ ms, behavior })
  const [info] = await msg
  assert.equal(info.folder, basename(folder))
  return info.requests
}
async function ready() {
  for (let i = 0; i < 80; i++) {
    if ((await state())?.phase === 'missing') return
    if (api.exitCode !== null)
      throw Error('Isolated fixture launch failed. ' + logs.join('').slice(-550))
    await delay(100)
  }
  throw Error('Fixture did not start')
}
const key = randomUUID()
const post = async (data, tab = key, site = origin) =>
  fetch(origin + '/api/model', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Physink-Tab': tab, origin: site },
    body: JSON.stringify(data),
  })
let task
try {
  await ready()
  assert.equal((await state()).hasFiles, false)
  assert.equal((await post({ action: 'start' }, '')).status, 403)
  assert.equal((await post({ action: 'start' }, key, 'http://example.test')).status, 403)
  assert.equal((await post({ action: 'remove' })).status, 400)
  assert.equal((await post({ action: 'start', url: 'https://example.test' })).status, 400)
  assert.equal((await post({ action: 'start', file: 'unexpected' })).status, 400)
  task = await boot()
  const { page, btn, go, snap, drag, errors } = task
  const phase = async (name) =>
    page.locator('.model-manager[data-phase="' + name + '"]').waitFor({ timeout: 16000 })
  const audit = async (name) => {
    await page.waitForTimeout(210)
    if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(axe.source)
    const issues = await page.evaluate(async () => {
      const report = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return report.violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(','))])
    })
    assert.deepEqual(issues, [], name + ' accessibility ' + JSON.stringify(issues))
    const spills = await page
      .locator('.model-manager, .model-manager *')
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 2)
          .map((n) => n.className),
      )
    assert.deepEqual(spills, [], name + ' horizontal overflow ' + JSON.stringify(spills))
  }
  await go()
  await btn('Local AI')
  await phase('missing')
  await audit('first launch')
  await snap('install-optional')
  await page.setViewportSize({ width: 375, height: 760 })
  await btn('Language')
  await page.locator('.welcome header button').last().click()
  await audit('mobile Amharic')
  await snap('install-mobile-am')
  await page.locator('.welcome header button').first().click()
  await btn('Theme')
  await page.setViewportSize({ width: 1366, height: 768 })
  assert.deepEqual(await setBehavior('normal', 145), [])
  await btn('Download and install')
  await phase('downloading')
  await page.locator('.model-manager .file-progress code').filter({ hasText: '≈' }).waitFor()
  await audit('progress')
  await snap('install-transfer')
  await btn('Pause')
  await phase('paused')
  const checkpoint = (await state()).received
  assert.ok(checkpoint > 0)
  await page.reload({ waitUntil: 'networkidle' })
  await btn('Local AI')
  await phase('paused')
  assert.equal((await state()).received, checkpoint)
  await btn('Resume')
  await phase('downloading')
  await btn('Start drawing')
  await drag(
    [
      [230, 160],
      [380, 277],
      [335, 367],
      [275, 377],
    ],
    true,
  )
  await btn('Settings')
  await phase('downloading')
  await snap('install-in-studio')
  await btn('Cancel download')
  await page.waitForFunction(() => !document.querySelector('.downloading-model'))
  assert.equal((await state()).phase, 'missing')
  assert.deepEqual(readdirSync(join(folder, '.physink-install')), [])
  const requests = await setBehavior('bad-hash')
  assert.equal(requests[1].start, checkpoint)
  await btn('Local AI')
  await btn('Download and install')
  await phase('error')
  await audit('checksum failure')
  await snap('install-integrity')
  assert.equal((await state()).error, 'integrity')
  await setBehavior('interrupt')
  await btn('Retry download')
  await phase('error')
  assert.equal((await state()).error, 'network')
  await setBehavior()
  await btn('Retry download')
  await page.getByRole('button', { name: 'Connect', exact: true }).waitFor()
  assert.ok((await state()).installed)
  assert.equal((await fetch(origin + '/api/status').then((r) => r.json())).ready, false)
  const manager = page.locator('.manage-local')
  const expand = async () => {
    if (!(await manager.evaluate((m) => m.open))) await manager.locator('summary').click()
  }
  await expand()
  await phase('ready')
  await audit('installed')
  await snap('install-done')
  const projector = join(folder, 'models', 'mmproj-F16.gguf')
  const data = readFileSync(projector)
  data[303] ^= 1
  writeFileSync(projector, data)
  const before = (await setBehavior('normal', 18)).length
  await btn('Verify & repair')
  await page.waitForFunction(() => !!document.querySelector('.downloading-model'))
  await page.waitForFunction(() => !document.querySelector('.downloading-model'))
  assert.ok((await state()).installed)
  assert.deepEqual(
    (await setBehavior()).slice(before).map((v) => v.index),
    [1],
  )
  assert.notDeepEqual(readFileSync(projector), data)
  assert.ok(existsSync(join(folder, '.physink-preserved')))
  await expand()
  await btn('Uninstall', manager)
  await audit('confirmation')
  await snap('install-remove')
  await btn('Keep files')
  assert.ok(existsSync(projector))
  await btn('Uninstall', manager)
  await btn('Confirm removal')
  await phase('missing')
  assert.equal(existsSync(projector), false)
  await btn('Download and install')
  await page.getByRole('button', { name: 'Connect', exact: true }).waitFor()
  assert.equal((await state()).installed, true)
  await btn('Close')
  await btn('Undo')
  await btn('Redo')
  assert.deepEqual(errors, [])
  console.log(
    'PASS isolated installer, user gesture, size, real stream progress, pause, reload, Range, background drawing, cancel, interrupted and corrupt data, verification, repair, removal and reinstall. No external requests or model startup.',
  )
} catch (e) {
  await task?.snap('install-error').catch(() => {})
  throw e
} finally {
  await task?.browser.close()
  if (api.exitCode === null) {
    const done = once(api, 'exit')
    api.kill()
    await done
  }
  if (
    realpathSync(folder) === folder &&
    dirname(folder) === parent &&
    basename(folder).startsWith('installer-browser-')
  )
    rmSync(folder, { recursive: true, force: true })
}
