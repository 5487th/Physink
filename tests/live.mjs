import assert from 'node:assert/strict'
import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
const { page, browser, btn, snap, go, drag, errors, getfile } = await boot({
  viewport: { width: 1440, height: 900 },
})
const q = (s) => page.locator(s)
const data = async (csv = false) => {
  await btn('Export')
  const name = 'live-test.' + (csv ? 'csv' : 'json')
  await getfile(csv ? 'Measurements · CSV' : 'Experiment · JSON', name)
  const text = readFileSync('qa/' + name, 'utf8')
  return csv ? text.trim().split('\n').at(-1).split(',').map(Number) : JSON.parse(text).project
}
const time = async () => parseFloat(await q('.playback code').textContent())
const select = async (x, y) =>
  drag([
    [x, y],
    [x, y],
  ])
try {
  await go()
  await btn('Start drawing')
  await btn('Advanced')
  await q('.pad canvas').first().waitFor()
  for (let k = 0; k < 4; k++) {
    if (!(await page.getByRole('button', { name: 'Add platform', exact: true }).count()))
      await btn('Deselect')
    await btn('Add platform')
  }
  const { assembly } = await data()
  console.log(
    'Platforms',
    assembly.parts.map((p) => [p.x, p.y]),
  )
  assert.equal(assembly.parts.length, 4)
  for (const a of assembly.parts)
    for (const b of assembly.parts)
      if (a !== b)
        assert.ok(Math.abs(a.x - b.x) >= a.width - 1e-6 || Math.abs(a.y - b.y) >= a.height - 1e-6)
  await snap('platforms')
  for (let k = 0; k < 4; k++) await btn('Undo')
  await btn('Circle (C)')
  await drag([
    [320, 80],
    [400, 160],
  ])
  await btn('Select (V)')
  await select(360, 120)
  await btn('Live sandbox')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.playback code')?.textContent) > 0.27,
  )
  await btn('Pause')
  const t = await time()
  const start = await data(true)
  await btn('Apply impulse')
  let pushed = await data(true)
  assert.ok(Math.abs(pushed[5] - start[5] - 2) < 0.01)
  assert.ok(Math.abs(pushed[6] - start[6] - 3) < 0.01)
  assert.equal(await time(), t)
  await btn('Undo')
  assert.ok(Math.abs((await data(true))[5] - start[5]) < 0.01)
  await btn('Redo')
  assert.ok(Math.abs((await data(true))[5] - pushed[5]) < 0.01)
  await btn('Save current state as start')
  const saved = await data(),
    o = saved.assembly.parts[0]
  assert.equal(await time(), 0)
  assert.ok(Math.abs(o.vx - 2) < 0.01)
  assert.ok(Math.abs(o.y - pushed[4]) < 0.01)
  await btn('Play')
  await page.waitForTimeout(300)
  await btn('Freeze in place')
  await page.waitForTimeout(250)
  await btn('Pause')
  const frozen = await data(true)
  assert.ok(Math.abs(frozen[5]) < 0.001 && Math.abs(frozen[6]) < 0.001)
  assert.ok(Math.abs(frozen[3] - o.x) > 0.2)
  await snap('live-frozen')
  await btn('Undo')
  await btn('Restart')
  assert.ok(Math.abs((await data(true))[4] - o.y) < 0.01)
  await btn('Play')
  await page.waitForFunction(() => parseFloat(document.querySelector('.playback code')?.textContent) > 3)
  await btn('Pause')
  const resting = await data(true)
  const { x, y } = await q('.pad canvas')
    .nth(1)
    .evaluate((c) => {
      const rect = c.getBoundingClientRect()
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let x = 0,
        y = 0,
        count = 0
      for (let n = 0; n < c.width * c.height; n++)
        if (pixels[n * 4 + 3] > 120) {
          x += n % c.width
          y += Math.floor(n / c.width)
          count++
        }
      return {
        x: rect.x + (rect.width * x) / count / c.width,
        y: rect.y + (rect.height * y) / count / c.height,
      }
    })
  await btn('Grab and throw')
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i < 18; i++) {
    await page.mouse.move(x + i * 7, y - i * 13)
    await page.waitForTimeout(24)
  }
  await page.mouse.up()
  await btn('Pause')
  const thrown = await data(true)
  console.log('Throw', resting.slice(3, 7), thrown.slice(3, 7))
  assert.ok(thrown[4] > resting[4] + 1.5)
  assert.ok(thrown[5] > 0.5)
  await snap('live-throw')
  await btn('Restart')
  await btn('Split view')
  await page.getByRole('button', { name: 'Beginner', exact: true }).click()
  assert.equal(await page.getByLabel('Body type', { exact: true }).count(), 1)
  await btn('Advanced')
  await btn('Play')
  await page.waitForTimeout(260)
  await btn('Pause')
  await btn('Save current state as start')
  const again = await data()
  assert.equal(again.marks.length, 1)
  assert.ok(again.assembly.parts[0].x > o.x)
  assert.ok(again.marks[0].x > saved.marks[0].x)
  assert.deepEqual(errors, [])
  console.log(
    'PASS platforms, release, impulse & undo, live checkpoint, freeze, original ink and skill switch',
  )
} catch (e) {
  await snap('live-error')
  throw e
} finally {
  await browser.close()
}
