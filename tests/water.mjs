import { boot } from './driver.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { go, page, browser, btn, snap, drag, errors, getfile } = await boot({
  viewport: { width: 1440, height: 900 },
})
const q = (s) => page.locator(s)
const field = (name) => page.getByLabel(name, { exact: true }).first()
async function set(name, v) {
  await field(name).fill(String(v))
  await field(name).press('Enter')
}
const count = async () => Number(await q('[data-count]').first().getAttribute('data-count'))
const t = async () => parseFloat(await q('.playback code').textContent())
const data = async () => {
  await btn('Export')
  await getfile('Experiment · JSON', 'water-check.json')
  return JSON.parse(readFileSync('qa/water-check.json')).project
}
try {
  await go()
  await btn('Start drawing')
  await btn('Advanced')
  await btn('Water (W)')
  await drag(
    [
      [256, 255],
      [799, 571],
    ],
    true,
  )
  await snap('water-placed')
  assert.equal(await field('Water model').inputValue(), 'particles')
  await field('Water resolution').selectOption('eco')
  await field('Water resolution').selectOption('standard')
  await btn('Live sandbox')
  await q('[data-count]').first().waitFor()
  const start = await count()
  assert.ok(start > 100)
  await page.waitForTimeout(600)
  await btn('Pause')
  const t0 = await t()
  await btn('Pour')
  assert.ok((await count()) > start)
  await btn('Undo')
  assert.equal(await count(), start)
  assert.equal(await t(), t0)
  await btn('Redo')
  const full = await count()
  await btn('Drain')
  assert.ok((await count()) < full)
  await btn('Splash')
  await btn('Play')
  await page.waitForTimeout(240)
  await btn('Pause')
  await snap('water-splash')
  await page.getByText('Particle view', { exact: true }).first().click()
  await snap('water-particles')
  await btn('Save current state as start')
  const doc = await data()
  assert.ok(doc.sheet.waters[0].initialFluid.values.length > 400)
  assert.equal(await t(), 0)
  await set('Emitter', 2)
  await set('Drain rate', 0.2)
  await set('Viscosity', 1.7)
  await btn('Play')
  const tick = await t()
  const duration = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0,
          t = performance.now()
        const go = (now) => {
          frames++
          if (now - t > 1600) resolve({ ms: now - t, frames })
          else requestAnimationFrame(go)
        }
        requestAnimationFrame(go)
      }),
  )
  console.log(
    'Live water',
    start,
    'particles,',
    duration.frames,
    'browser redraws in',
    Math.round(duration.ms),
    'ms, simulation advanced',
    (await t()) - tick,
  )
  assert.ok((await count()) > start)
  await btn('Pause')
  await btn('Add block')
  await field('Material').selectOption('wood')
  await set('Position X', 8.5)
  await set('Position Y', 9)
  await btn('Play')
  await page.waitForTimeout(900)
  await btn('Split view')
  await q('.board [data-water] path').first().waitFor()
  await snap('water-floating')
  const captions = await page.locator('.board [data-caption]').evaluateAll((items) => {
    const boxes = items.map((el) => el.getBoundingClientRect())
    const overlaps = boxes.filter((b, i) =>
      boxes
        .slice(i + 1)
        .some((c) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top),
    )
    return { count: boxes.length, overlap: overlaps.length }
  })
  assert.ok(captions.count >= 2)
  assert.equal(captions.overlap, 0)
  await btn('Pause')
  await btn('Save current state as start')
  const saved = await data()
  assert.ok(saved.assembly.waters[0].initialFluid.values.length > 400)
  await q('nav .save').click()
  await page.waitForTimeout(500)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('Explore without AI')
  await btn('Examples')
  await btn('Saved', q('dialog'))
  await btn('Open', q('.savedrow').first())
  await q('.board [data-water] path').first().waitFor()
  await snap('water-opened')
  const reloaded = await data()
  assert.deepEqual(reloaded.assembly.waters, saved.assembly.waters)
  await btn('Draw view')
  await btn('Scene hierarchy')
  await q('.sandbox button').filter({ hasText: 'Water 1' }).first().click()
  await field('Water model').selectOption('bath')
  await field('Water model').selectOption('particles')
  await page.getByText('Solid tank walls', { exact: true }).click()
  await btn('Live sandbox')
  await page.waitForTimeout(750)
  await snap('water-release')
  await btn('Pause')
  assert.equal((await data()).assembly.waters[0].tank, false)
  assert.deepEqual(errors, [])
  console.log(
    'PASS empty canvas water, pour/undo, splash, emitter, drain, checkpoint/reload, two canvases and open walls',
  )
} catch (err) {
  await snap('water-error')
  throw err
} finally {
  await browser.close()
}
