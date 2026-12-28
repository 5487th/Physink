import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
export const origin =
  process.env.PHYSINK_QA === '1'
    ? 'http://127.0.0.1:4318'
    : process.env.PHYSINK_ALT_PORT === '1'
      ? 'http://127.0.0.1:4319'
      : 'http://127.0.0.1:4317'
export async function resultOf(pending) {
  const response = await pending
  if (!response.headers()['content-type']?.includes('application/x-ndjson')) return response.json()
  const page = response.request().frame().page()
  const path = new URL(response.url()).pathname
  const text = await page.evaluate((url) => window.physinkStreams.get(url), path)
  const record = JSON.parse(text.trim().split('\n').at(-1))
  return record.result ?? record
}
export async function boot(opts = {}) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    downloadsPath: resolve('qa'),
    args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
  })
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
    ...opts,
  })
  const page = await context.newPage()
  // Chromium may discard a streaming body before DevTools can retrieve it.
  // Observe only the already validated inference endpoints in this test page.
  await page.addInitScript(() => {
    const send = window.fetch
    window.physinkStreams = new Map()
    window.fetch = async (...args) => {
      const res = await send(...args)
      const url = new URL(res.url, location.href)
      if (
        url.origin === location.origin &&
        /^\/api\/(interpret|edit|tutor)$/.test(url.pathname) &&
        res.headers.get('content-type')?.includes('application/x-ndjson')
      ) {
        window.physinkStreams.set(
          url.pathname,
          res
            .clone()
            .text()
            .catch(() => ''),
        )
      }
      return res
    }
  })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) {
      errors.push(msg.text().slice(0, 200))
      console.log('console', errors.at(-1))
    }
  })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('pageerror', e.message)
  })
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && /^https?:/.test(r.url())) errors.push('remote: ' + r.url())
  })
  const btn = (name, scope = page) =>
    ['Language', 'Graphs'].includes(name)
      ? scope
          .locator('button[title="' + name + '"]')
          .first()
          .click()
      : scope.getByRole('button', { name, exact: true }).first().click()
  const snap = async (name) => {
    await page.waitForTimeout(180)
    await page.screenshot({ path: 'qa/' + name + '.png', animations: 'disabled' })
  }
  const drag = async (points, rough = false) => {
    const canvas = page.locator('.pad canvas').first()
    const rect = await canvas.boundingBox()
    const move = async ([x, y]) => page.mouse.move(rect.x + x, rect.y + y)
    await move(points[0])
    await page.mouse.down()
    let prev = points[0]
    for (const [x, y] of points.slice(1)) {
      const count = rough ? Math.ceil(Math.hypot(x - prev[0], y - prev[1]) / 17) : 1
      for (let i = 1; i <= count; i++)
        await move([
          prev[0] + ((x - prev[0]) * i) / count + (rough ? 1.8 * Math.sin(i * 1.3) : 0),
          prev[1] + ((y - prev[1]) * i) / count + (rough ? 1.5 * Math.cos(i * 0.78) : 0),
        ])
      prev = [x, y]
    }
    await page.mouse.up()
  }
  const oval = async (x, y, r) =>
    drag(
      Array.from({ length: 31 }, (_, i) => [
        x + (r + Math.sin(i * 1.3) * 2) * Math.cos(i * 0.211),
        y + Math.sin(i * 0.211) * (r + 3 * Math.sin(i)),
      ]),
    )
  const label = async (x, y, text) => {
    await btn('Text (T)')
    await page.locator('.pad canvas').first().click({ position: { x, y }, force: true })
    await page.locator('dialog input').fill(text)
    await btn('Apply')
  }
  const getfile = async (name, path) => {
    const [d] = await Promise.all([page.waitForEvent('download'), btn(name)])
    await d.saveAs('qa/' + path)
  }
  async function roughRamp() {
    await drag(
      [
        [270, 187],
        [268, 288],
        [272, 438],
        [526, 440],
        [761, 437],
        [547, 327],
        [277, 188],
      ],
      true,
    )
    await oval(390, 200, 40)
    await drag(
      [
        [390, 202],
        [387, 321],
        [370, 302],
        [387, 322],
        [405, 301],
      ],
      true,
    )
    await drag(
      [
        [683, 395],
        [674, 413],
        [674, 436],
      ],
      true,
    )
    await label(448, 180, '5 kg')
    await label(610, 399, '30°')
  }
  async function go() {
    await page.goto(origin + '/', { waitUntil: 'networkidle', timeout: 30000 })
  }
  page.on('request', (r) => {
    if (r.url() === origin + '/api/interpret') {
      const data = r.postDataJSON()
      if (data.image) writeFileSync('qa/ai-input.jpg', Buffer.from(data.image.split(',')[1], 'base64'))
    }
  })
  return { page, browser, btn, snap, drag, oval, label, getfile, roughRamp, go, errors }
}
