// The hosted and loopback origin stay distinct, even in the in-memory browser
// fixture. Run with --live to exercise the published site and installed Qwen.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const live = process.argv.includes('--live')
const installedPC = live || process.argv.includes('--installed')
const full = installedPC && process.argv.includes('--full')
const site = 'https://physink.vercel.app'
const pc = 'http://127.0.0.1:4317'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
})
const context = await browser.newContext({
  viewport: { width: 1440, height: 920 },
  reducedMotion: 'reduce',
  serviceWorkers: live && full ? 'allow' : 'block',
})
const logs = [],
  issues = []
let installed = true,
  running = false,
  cloud = false
const model = 'qwen/qwen3-vl-30b-a3b-instruct'
const status = () => ({
  app: 'Physink',
  engineVersion: 3,
  installed: false,
  ready: false,
  student: true,
  clubReady: cloud,
  ...(cloud ? { remoteModel: model, remoteProvider: 'club' } : {}),
})
context.on('request', (r) => {
  const url = new URL(r.url())
  if (url.pathname.startsWith('/api/'))
    logs.push([url.origin, url.pathname, r.method(), r.headers()['x-physink-provider']])
})
context.on('page', (page) => page.on('pageerror', (err) => issues.push(err.message)))
if (!live) {
  const headers = {
    'content-security-policy':
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'referrer-policy': 'no-referrer',
  }
  await context.route('**/*', async (route) => {
    const r = route.request(),
      { origin, pathname } = new URL(r.url())
    const web = origin === site
    if (installedPC && origin === pc) return route.continue()
    if (!web && ![pc, 'http://127.0.0.1:4319'].includes(origin)) return route.abort()
    if (pathname === '/') {
      const html = readFileSync('dist-qa/index.html', 'utf8')
      return route.fulfill({
        body: web ? html.replace('<head>', '<head><meta name="physink-web" content="1"/>') : html,
        contentType: 'text/html',
        headers,
      })
    }
    if (pathname.startsWith('/api/')) {
      if (web) {
        if (pathname === '/api/connect') cloud = true
        if (pathname === '/api/disconnect') cloud = false
        if (!['/api/connect', '/api/status', '/api/disconnect'].includes(pathname))
          return route.fulfill({ status: 400, json: { error: 'Unexpected cloud call' } })
        return route.fulfill({ json: status() })
      }
      if (pathname === '/api/connect' && installed) running = true
      if (pathname === '/api/status' || pathname === '/api/connect')
        return route.fulfill({ json: { app: 'Physink', engineVersion: 3, installed, ready: running } })
      if (pathname === '/api/tutor' && running)
        return route.fulfill({
          contentType: 'application/x-ndjson',
          body:
            JSON.stringify({ characters: 25 }) +
            '\n' +
            JSON.stringify({ result: { answer: 'Local velocity is a vector.', changes: [] } }) +
            '\n',
        })
      return route.fulfill({ status: 400, json: { error: 'Unexpected operation' } })
    }
    if (/^\/(?:assets\/[\w.-]+|mark\.svg)$/.test(pathname))
      return route.fulfill({ path: resolve('dist-qa' + pathname), headers })
    return route.abort()
  })
}
const page = await context.newPage()
page.setDefaultTimeout(live ? 60000 : 12000)
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first()
const click = (name, scope) => button(name, scope).click()
const snap = async (name, scope = page) => {
  await scope.screenshot({
    path: 'qa/pc-' + (live ? 'live-' : '') + name + '.png',
    animations: 'disabled',
    fullPage: true,
  })
}
async function noAssistant() {
  await page
    .locator('.prompt, .command, .tutor, .engine-status, .sketch-demo')
    .first()
    .waitFor({ state: 'detached' })
  assert.equal(await button('Tutor').count(), 0)
  assert.equal(
    await page.getByText(/Focus command bar|AI off|Connect AI to interpret|Ask or edit/).count(),
    0,
  )
}
// Measure the actual ink and physical floor on their separate Konva layers.
// The longest horizontal stroke in the marble sketch is its authored rail.
async function checkMarbleFloor() {
  await page.locator('.pad canvas').nth(1).waitFor()
  for (const [width, height] of [
    [1280, 720],
    [375, 740],
    [1440, 920],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(230)
    const [floor, rail] = await page.locator('.pad canvas').evaluateAll((canvases) =>
      canvases.slice(0, 2).map((c) => {
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        const rows = new Uint32Array(c.height)
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) rows[y] += pixels[(y * c.width + x) * 4 + 3]
        }
        const max = Math.max(...rows)
        if (!max) return null
        const first = rows.findIndex((n) => n >= max * 0.7)
        const last = rows.findLastIndex((n) => n >= max * 0.7)
        return ((first + last + 1) * c.clientHeight) / (2 * c.height)
      }),
    )
    console.log('Marble floor and rail in CSS pixels', width, height, floor, rail)
    assert.ok(floor && rail && Math.abs(floor - rail) <= 1.5)
  }
  await snap('marble-aligned')
}
async function pair(allow = true) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), click('Connect to this PC')])
  popup.setDefaultTimeout(13000)
  await button('Allow this tab', popup).waitFor()
  assert.equal(new URL(popup.url()).hash, '')
  if (!allow) return popup
  await snap('approval', popup)
  await click('Allow this tab', popup)
  await page.locator('.engine-status.online').waitFor({ timeout: 130000 })
  await page.locator('.command textarea').waitFor()
  assert.ok(await button('Tutor').isVisible())
  return popup
}
async function waitForIdle(popup) {
  if (!installedPC) return
  // The machine can also be serving a real student's open desktop tab.
  // Poll only from the approved window and never cancel another request.
  await popup.waitForFunction(
    async () => {
      const state = await (await fetch('/api/status', { cache: 'no-store' })).json()
      return state.ready && !state.busy
    },
    undefined,
    { polling: 2000, timeout: 180000 },
  )
}
async function checkDrawingAndEdits() {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await click('Local AI')
  const popup = await pair()
  const canvas = page.locator('.pad canvas').first()
  await canvas.waitFor()
  const rect = await canvas.boundingBox()
  assert.ok(rect && rect.width > 350)
  for (let i = 0; i <= 40; i++) {
    const angle = (i * Math.PI) / 20
    await page.mouse.move(
      rect.x + rect.width * 0.43 + 40 * Math.cos(angle),
      rect.y + rect.height * 0.36 + 40 * Math.sin(angle),
    )
    if (!i) await page.mouse.down()
  }
  await page.mouse.up()
  await waitForIdle(popup)
  const pending = popup.waitForRequest(pc + '/api/interpret', { timeout: 30000 })
  await click('Simulate')
  const request = await pending
  assert.match(request.postDataJSON().image, /^data:image\//)
  await page.locator('dialog .build-layout').waitFor({ timeout: 135000 })
  assert.ok((await request.response()).ok())
  await snap('model-sketch')
  await click('Run experiment')
  await click('Pause')
  const command = page.locator('.command textarea')
  await command.fill('Set the mass of @B1 to 3 kg.')
  await waitForIdle(popup)
  const edit = popup.waitForRequest(pc + '/api/edit', { timeout: 30000 })
  await command.press('Enter')
  const editRequest = await edit
  const review = page.locator('dialog .edit-review')
  await review.waitFor({ timeout: 135000 })
  assert.ok((await editRequest.response()).ok())
  assert.match(await review.innerText(), /3\s*kg/)
  await snap('model-edit')
  await click('Apply changes', review)
  await review.waitFor({ state: 'detached' })
  assert.equal(Number(await page.getByLabel('Mass', { exact: true }).first().inputValue()), 3)
  assert.ok(logs.filter(([, , method]) => method === 'POST').every(([o]) => o === pc))
  await click('Disconnect', popup)
  await noAssistant()
  console.log(
    'PASS hosted welcome → approved PC → image analysis, previewed and applied mass edit and local disconnect',
  )
}
async function checkDoublePendulum() {
  const command = page.locator('.command textarea')
  const modal = page.locator('dialog .build-layout')
  const send = async (text) => {
    await command.fill(text)
    await command.press('Enter')
  }
  const originalName = await page.locator('.name').inputValue()
  const count = logs.filter(([, , method]) => method === 'POST').length
  await send('make me a double penindulum')
  await modal.waitFor({ timeout: 8000 })
  assert.equal(await modal.locator('.body-key button').count(), 2)
  assert.match(await modal.innerText(), /Links 2/)
  await click('Cancel')
  assert.equal(await page.locator('.name').inputValue(), originalName)
  await click('Expand commands')
  await click('Edit', page.locator('.cmd-modes'))
  await send('Create a double pendulum with 2 m and 1.5 m rods and 1 kg and 2 kg masses')
  await modal.waitFor({ timeout: 8000 })
  await snap('pendulum-preview')
  await click('Run experiment')
  await page.locator('.simulation .readouts').waitFor()
  await page.waitForTimeout(520)
  await click('Pause')
  await snap('pendulum')
  assert.equal(await page.locator('.simulation [data-body]').count(), 2)
  assert.equal(await page.locator('.name').inputValue(), 'Double pendulum')
  await click('Export')
  const [file] = await Promise.all([page.waitForEvent('download'), click('Experiment · JSON')])
  const {
    project: { assembly: a },
  } = JSON.parse(readFileSync(await file.path(), 'utf8'))
  assert.deepEqual(
    a.parts.map((p) => [p.shape, p.mass, p.fixed]),
    [
      ['disk', 1, false],
      ['disk', 2, false],
    ],
  )
  assert.deepEqual(
    a.links.map((l) => [l.type, l.a, l.b, Math.round(l.length * 1000)]),
    [
      ['rod', null, a.parts[0].id, 2000],
      ['rod', a.parts[0].id, a.parts[1].id, 1500],
    ],
  )
  assert.equal(a.waters?.length ?? 0, 0)
  await send('Add a double pendulum')
  const review = page.locator('dialog .edit-review')
  await review.waitFor({ timeout: 8000 })
  await click('Apply changes', review)
  await page.waitForFunction(() => document.querySelectorAll('.simulation [data-body]').length === 4)
  await click('Undo')
  await page.waitForFunction(() => document.querySelectorAll('.simulation [data-body]').length === 2)
  await click('New drawing')
  await send('Double pendulum')
  await modal.waitFor({ timeout: 8000 })
  assert.match(await modal.innerText(), /Links 2/)
  await click('Run experiment')
  await click('Pause')
  assert.equal(await page.locator('.simulation [data-body]').count(), 2)
  assert.equal(logs.filter(([, , method]) => method === 'POST').length, count)
  console.log(
    'PASS double pendulum from Auto, Edit, existing project, blank project, cancel, export, add, undo and user spelling',
  )
}
try {
  await page.goto(site + '/', { waitUntil: 'domcontentloaded', timeout: 100000 })
  await click('Local AI')
  await button('Connect to this PC').waitFor()
  await snap('welcome')
  assert.equal(logs.filter(([o]) => o === pc).length, 0)
  await page.locator('.pc-setup > summary').click()
  assert.equal(
    await page.getByRole('link', { name: 'Download Physink for Windows' }).getAttribute('href'),
    '/downloads/physink-lite.zip',
  )
  await page.locator('.pc-setup > summary').click()
  if (!installedPC) {
    const denied = await pair(false)
    assert.ok(!logs.some(([o]) => o === pc))
    await click('Cancel', denied)
    await page.locator('.pc-connect .error').waitFor()
    assert.equal(running, false)
    installed = false
    const missing = await pair(false)
    await click('Allow this tab', missing)
    await page
      .locator('.pc-connect .error')
      .filter({ hasText: /Download and install/ })
      .waitFor()
    installed = true
    const cancelled = await pair(false)
    await click('Cancel')
    await button('Connect to this PC').waitFor()
    assert.ok(!running)
    if (!cancelled.isClosed()) await cancelled.waitForEvent('close')
    console.log('PASS refused, missing and cancelled connections. No local AI started.')
  }
  await click('Physics lab')
  await click('Start drawing')
  await page.locator('.pad canvas').first().waitFor()
  await noAssistant()
  await snap('drawing')
  await click('Keyboard shortcuts')
  await noAssistant()
  await page.keyboard.press('Escape')
  await click('Open marble sketch')
  await checkMarbleFloor()
  await click('Simulate')
  await page.locator('.build-layout').waitFor()
  await click('Run experiment')
  await click('Pause')
  await noAssistant()
  await click('Equations')
  await page.locator('.equations').waitFor()
  await snap('physics')
  assert.ok(logs.every(([, path, method]) => path === '/api/status' && method === 'GET'))
  console.log('PASS no assistant, drawings, simulation, equations and no inference calls')
  const before = await page.locator('.name').inputValue()
  await click('Settings')
  await click('Local AI')
  const popup = await pair()
  assert.equal(await page.locator('.name').inputValue(), before)
  await click('Tutor')
  const question = page.locator('.tutor textarea')
  await waitForIdle(popup)
  await question.fill('How do I interpret the velocity vector for this object?')
  await question.press('Enter')
  await page.locator('.exchange').last().waitFor({ timeout: 130000 })
  await page.locator('.tutor .exchange p').first().waitFor({ timeout: 130000 })
  const reply = await page.locator('.exchange').last().innerText()
  console.log('Tutor result:', reply.slice(0, 225))
  assert.ok(
    logs.some(
      ([o, path, method, provider]) =>
        o === pc && path === '/api/tutor' && method === 'POST' && provider === 'local',
    ),
  )
  assert.ok(logs.filter(([, , method]) => method === 'POST').every(([o]) => o === pc))
  assert.ok(reply.length > 32)
  await snap('tutor')
  await popup.close()
  await noAssistant()
  await page.locator('.tabs button.selected').filter({ hasText: 'Properties' }).waitFor()
  assert.equal(await page.locator('.name').inputValue(), before)
  console.log(
    'PASS web → approved PC → ' +
      (installedPC ? 'Qwen' : 'test model') +
      ' → tutor. Closed window revoked the tab.',
  )
  await click('Settings')
  await click('Local AI')
  const again = await pair()
  if (!installedPC || full) await checkDoublePendulum()
  await click('Settings')
  await click('Disconnect')
  await noAssistant()
  if (!again.isClosed()) await again.waitForEvent('close')
  assert.equal(
    await page.locator('.name').inputValue(),
    !installedPC || full ? 'Double pendulum' : before,
  )
  assert.equal(
    logs.some(([, p]) => p === '/api/model'),
    false,
  )
  assert.equal(
    logs.some(([o, p]) => o === pc && p === '/api/disconnect'),
    false,
  )
  if (full) await checkDrawingAndEdits()
  if (!installedPC) {
    await click('Settings')
    await click('Local AI')
    const idle = await pair()
    const separate = await context.newPage()
    await separate.goto(site + '/')
    await click('Start drawing', separate)
    await separate.locator('.pad canvas').first().waitFor()
    assert.equal(await separate.locator('.prompt, .command, .tutor, .engine-status').count(), 0)
    assert.equal(await button('Tutor', separate).count(), 0)
    await separate.close()
    await idle.evaluate(() => {
      const now = Date.now
      Date.now = () => now() + 16 * 60 * 1000
    })
    await noAssistant()
    if (!idle.isClosed()) await idle.waitForEvent('close')
    await click('Settings')
    await click('Local AI')
    const connected = await pair()
    await page.reload()
    if (!connected.isClosed()) await connected.waitForEvent('close')
    await click('Start drawing')
    await page.locator('.pad canvas').first().waitFor()
    await noAssistant()
    console.log('PASS connection isolated per tab, expires when idle and ends on reload')
    await click('Settings')
    await click('Hack Club AI')
    await page.locator('#club-key').fill('fixture-only')
    await click('Connect')
    await page.locator('.engine-status.online').waitFor()
    await page.locator('.command').waitFor()
    await click('Settings')
    await click('Disconnect')
    await noAssistant()
    await page.reload()
    await click('Explore examples')
    await page.locator('.simulation').first().waitFor()
    await noAssistant()
    await page.setViewportSize({ width: 375, height: 740 })
    await snap('mobile')
    await click('Settings')
    await click('Local AI')
    await page.locator('.pc-setup > summary').click()
    await page.locator('.pc-setup select').selectOption('4319')
    await snap('setup-mobile')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    const alt = await pair(false)
    assert.equal(new URL(alt.url()).port, '4319')
    await click('Cancel', alt)
    console.log('PASS cloud connection visibility, disconnected examples and mobile alternate port')
  }
  assert.deepEqual(issues, [])
  console.log('PASS explicit disconnect, no PC-wide shutdown, no keys or model manager exposed')
} catch (err) {
  console.error('requests', logs.slice(-16), 'errors', issues)
  for (const [i, tab] of context.pages().entries())
    if (!tab.isClosed()) await snap('failure-' + i, tab).catch(() => {})
  throw err
} finally {
  await browser.close()
}
