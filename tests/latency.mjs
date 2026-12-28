import { boot } from './driver.mjs'
import { strict as assert } from 'node:assert'
const { go, btn, page, browser, errors } = await boot()
try {
  await go()
  await btn('Explore without AI')
  await btn('New drawing')
  await btn('Open marble sketch')
  await page.locator('.sketch-readout').waitFor()
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  await page.evaluate(() => {
    window.blocks = []
    new PerformanceObserver((list) =>
      window.blocks.push(...list.getEntries().map((e) => Math.round(e.duration))),
    ).observe({ type: 'longtask' })
  })
  console.time('open 10-body scene')
  await btn('Run experiment')
  await page.locator('.simulation .readouts').waitFor()
  await btn('Pause')
  console.timeEnd('open 10-body scene')
  await page.waitForTimeout(400)
  console.log('initial blocks > 50ms', await page.evaluate(() => window.blocks.splice(0)))
  for (let i = 0; i < 3; i++) {
    const input = page.getByLabel('Mass', { exact: true })
    await input.fill('' + (i + 3))
    await input.press('Enter')
    await page.waitForTimeout(700)
  }
  console.log('edit blocks > 50ms', await page.evaluate(() => window.blocks.splice(0)))
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await btn('Play')
  await page.waitForTimeout(1100)
  await btn('Pause')
  await page.waitForTimeout(150)
  console.log('What If blocks > 50ms', await page.evaluate(() => window.blocks.splice(0)))
  await btn('What if?')
  await btn('Equations')
  await btn('Graphs')
  await page.locator('.equations .katex').first().waitFor()
  await page.locator('.graphs .recharts-wrapper').first().waitFor()
  await btn('Restart')
  if (process.env.PHYSINK_CPU_TEST) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  await page.evaluate(() => {
    window.blocks.length = 0
    window.samples = []
    new MutationObserver(() => window.samples.push(performance.now())).observe(
      document.querySelector('.playback code'),
      { childList: true, characterData: true, subtree: true },
    )
  })
  await btn('Play')
  await page.waitForTimeout(2400)
  const click = performance.now()
  await btn('Pause')
  const ms = Math.round(performance.now() - click)
  const playback = await page.evaluate(() => ({
    elapsed: parseFloat(document.querySelector('.playback code').textContent),
    formula: parseFloat(document.querySelector('.equations code').textContent),
    updates: window.samples.length,
    durationMs: Math.round(window.samples.at(-1) - window.samples[0]),
    longestTaskMs: Math.max(0, ...window.blocks),
    longTasks: window.blocks.length,
  }))
  console.log('Ten moving bodies with both graph and equations', { ...playback, clickMs: ms })
  assert.equal(playback.formula, playback.elapsed)
  assert.ok(playback.elapsed > 0 && playback.updates > 1)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
