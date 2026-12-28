import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { boot } from './driver.mjs'

const { page, go, btn, browser, errors, snap, getfile } = await boot({
  viewport: { width: 1366, height: 840 },
  reducedMotion: 'no-preference',
})
const cdp = await page.context().newCDPSession(page)
const clock = page.locator('.playback code')
const time = async () => parseFloat(await clock.textContent())
const results = []
const waterWorkers = () => page.workers().filter((w) => w.url().includes('/live.worker-'))
try {
  await go()
  await btn('Start drawing')
  await btn('Examples')
  await btn('Labs', page.locator('dialog'))
  await page.locator('dialog .sample').filter({ hasText: 'Float or sink?' }).click()
  await page.locator('.simulation .readouts').waitFor({ timeout: 20000 })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.evaluate(() => {
    // Observe rendered samples, not just the browser's animation callbacks.
    const play = document.querySelector('.playback .play')
    const code = document.querySelector('.playback code')
    let last = 0
    const samples = []
    const tasks = []
    new PerformanceObserver((events) => {
      for (const e of events.getEntries()) tasks.push([e.startTime, e.duration])
    }).observe({ type: 'longtask' })
    new MutationObserver(() => samples.push(performance.now())).observe(code, {
      subtree: true, characterData: true, childList: true,
    })
    play.addEventListener('click', (event) => {
      if (play.title === 'Pause') last = event.timeStamp
    }, true)
    const pauses = []
    new MutationObserver(() => {
      if (play.title === 'Play' && last) {
        pauses.push(performance.now() - last)
        last = 0
      }
    }).observe(play, { attributes: true, attributeFilter: ['title'] })
    window.playbackReport = (start) => {
      const times = samples.filter((t) => t > start)
      const blocks = tasks.filter(([t]) => t > start)
      return {
        updates: times.length,
        longestTaskMs: Math.max(0, ...blocks.map(([, d]) => d)),
        pauseMs: Math.round(pauses.at(-1)),
        pauses: pauses.length,
      }
    }
  })
  for (const [mode, speed, cpu] of [
    ['recorded', 1, 1],
    ['live', 1, 1],
    ['live', 4, 1],
    ['live', 1, 4],
    ['live', 4, 4],
  ]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await page.getByLabel('Speed', { exact: true }).selectOption(String(speed))
    const before = await time()
    const start = await page.evaluate(() => performance.now())
    if (mode === 'live' && results.length === 1) await btn('Live sandbox')
    else await btn('Play')
    await page.waitForFunction((t) => parseFloat(document.querySelector('.playback code').textContent) > t, before + 0.12)
    await page.waitForTimeout(650)
    const pressed = performance.now()
    await btn('Pause')
    await page.locator('.playback .play[title="Play"]').waitFor()
    const clickMs = Math.round(performance.now() - pressed)
    const stopped = await time()
    const end = await page.evaluate(() => performance.now())
    await page.waitForTimeout(180)
    const report = await page.evaluate((t) => window.playbackReport(t), start)
    const row = { mode, speed, cpu, clickMs, ...report, wallMs: Math.round(end - start), seconds: +(stopped - before).toFixed(3) }
    console.log(JSON.stringify(row))
    results.push(row)
    assert.equal(report.pauses, results.length, 'Pause should commit once per click')
    assert.ok(report.pauseMs < 1000, 'A pause must reach the controls in under a second')
    if (mode === 'live') assert.equal(waterWorkers().length, 1)
    assert.equal(await time(), stopped, 'A paused clock must stay frozen')
    assert.ok(report.updates > 1 && stopped > before)
    await btn('Step')
    assert.ok(Math.abs((await time()) - stopped - 1 / 120) < 0.001, 'Step advances one sample')
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  // Keep playing past the rolling history window. The CSV may contain
  // neither missing samples nor the future samples waiting in the worker.
  await btn('Play')
  await page.waitForFunction(() => parseFloat(document.querySelector('.playback code').textContent) > 22, undefined, { timeout: 25000 })
  await btn('Pause')
  const end = await time()
  await btn('Export')
  await getfile('Measurements · CSV', 'water-history.csv')
  const rows = readFileSync('qa/water-history.csv', 'utf8').trim().split(/\r?\n/).slice(1)
  const last = Math.round(end * 120)
  assert.equal(rows.length, 2 * (20 * 120 + 1))
  rows.forEach((row, i) => {
    const [stamp, body] = row.split(',')
    assert.equal(+stamp, (last - 2400 + Math.floor(i / 2)) / 120)
    assert.equal(body, i % 2 ? 'B' : 'A')
  })
  const slider = page.locator('.playback input[type=range]')
  await slider.evaluate((el, t) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, t)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, last / 120 - 1)
  assert.ok(Math.abs((await time()) - end + 1) < 0.001, 'Rewind one second in live history')
  await btn('Step')
  assert.ok(Math.abs((await time()) - end + 1 - 1/120) < 0.001)
  await btn('Restart')
  assert.equal(await time(), 0)
  await page.waitForTimeout(150)
  assert.equal(waterWorkers().length, 0)
  // A browser can refuse new workers. Keep the rest of the studio unchanged.
  await page.evaluate(() => {
    window.Worker = class extends Worker {
      constructor(url, options) {
        if (options?.name === 'Physink live water') throw new Error('Blocked by test')
        super(url, options)
      }
    }
  })
  await btn('Play')
  await page.waitForFunction(() => parseFloat(document.querySelector('.playback code').textContent) > 0.35)
  await btn('Pause')
  assert.equal(waterWorkers().length, 0)
  assert.ok((await time()) > 0.35)
  assert.deepEqual(errors, [])
  console.log('PASS offline live water, Pause, Step, 20-second history, rewind, restart and worker fallback')
} catch (error) {
  await snap('playback-error')
  throw error
} finally {
  writeFileSync('qa/playback.json', JSON.stringify(results, null, 2))
  await browser.close()
}
