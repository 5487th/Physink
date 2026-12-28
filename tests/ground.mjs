import { boot } from './driver.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { page, go, browser, btn, drag, getfile, snap, errors } = await boot({
  viewport: { width: 1440, height: 900 },
})
const line = async () =>
  page
    .locator('.pad canvas')
    .first()
    .evaluate((c) => {
      const p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      const lines = []
      for (let y = 0; y < c.height; y++) {
        let hits = 0
        for (let x = 0; x < c.width; x++) if (p[(y * c.width + x) * 4 + 3] > 105) hits++
        if (hits > c.width * 0.45) lines.push({ y: (y * c.clientHeight) / c.height, count: hits })
      }
      return lines.sort((a, b) => b.count - a.count)[0]?.y
    })
const download = async (name, format = 'json') => {
  await btn('Export')
  await getfile(format === 'json' ? 'Experiment · JSON' : 'Measurements · CSV', name + '.' + format)
  const data = readFileSync('qa/' + name + '.' + format, 'utf8')
  return format === 'json' ? JSON.parse(data).project : data
}
try {
  await go()
  await btn('Start drawing')
  const pad = page.locator('.pad')
  await pad.locator('canvas').first().waitFor()
  await snap('draw-ground')
  const first = await line(),
    bounds = await pad.boundingBox()
  assert.ok(first < bounds.height && first > bounds.height * 0.65)
  await btn('Select (V)')
  await drag([
    [460, first + 2],
    [460, first - 20],
    [460, first - 70],
    [460, first - 94],
  ])
  const level = page.getByLabel('Ground Y', { exact: true })
  await level.waitFor({ timeout: 6000 })
  await snap('ground-moved')
  const second = await line(),
    height = Number(await level.inputValue())
  console.log('Ground', first, second, height)
  assert.ok(Math.abs(second - first + 96) < 3)
  assert.ok(Math.abs(height - 2) < 0.04)
  await btn('Undo')
  await page.waitForTimeout(180)
  assert.ok(Math.abs((await line()) - first) < 3)
  await btn('Redo')
  await page.waitForTimeout(120)
  await drag([
    [bounds.width - 42, second + 1],
    [bounds.width - 62, second],
    [bounds.width - 211, second],
  ])
  const width = page.getByLabel('Width', { exact: true }).first()
  await width.waitFor()
  assert.ok(Math.abs(Number(await width.inputValue()) - (bounds.width - 211 - 94) / 48) < 0.08)
  await snap('ground-finite-width')
  await btn('Undo')
  await btn('Circle (C)')
  await drag([
    [400, 145],
    [480, 225],
  ])
  await btn('Live sandbox')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.playback code')?.textContent) > 2.4,
  )
  await btn('Pause')
  await snap('ground-landing')
  const p = await download('ground-landing')
  const data = await download('ground-landing', 'csv')
  const frame = data.trim().split('\n').at(-1).split(',')
  const y = Number(frame[4]),
    r = p.assembly.parts[0].height / 2
  console.log('Physics contact', y - r, 'm, ground', p.assembly.ground.y, 'm')
  assert.ok(Math.abs(y - r - height) < 0.04)
  assert.ok(Math.abs(Number(frame[6])) < 0.03)
  assert.equal(p.marks.length, 1)
  await btn('Restart')
  await btn('Exit live sandbox')
  await btn('Select (V)')
  const b = await line()
  await drag([
    [720, b],
    [720, b],
  ])
  await btn('Delete ground')
  await page.waitForTimeout(240)
  assert.equal(await line(), undefined)
  await btn('Undo')
  await page.waitForTimeout(240)
  assert.ok((await line()) > 0)
  await btn('Redo')
  await page.waitForTimeout(150)
  assert.equal(await line(), undefined)
  await btn('Live sandbox')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.playback code')?.textContent) > 1.85,
  )
  await btn('Pause')
  const falling = (await download('without-ground', 'csv')).trim().split('\n').at(-1).split(',')
  assert.ok(Number(falling[4]) - r < height - 1, 'the disc must pass through the deleted surface')
  assert.ok(Number(falling[6]) < -10)
  console.log('Without ground', Number(falling[4]) - r, 'm at', falling[0], 'vertical speed', falling[6])
  await btn('New drawing')
  await pad.locator('canvas').first().waitFor()
  await page.waitForTimeout(230)
  const baseline = await line()
  await btn('Circle (C)')
  await drag([
    [385, baseline - 34],
    [455, baseline + 36],
  ])
  await page.waitForTimeout(150)
  const inkBottom = () =>
    pad
      .locator('canvas')
      .nth(1)
      .evaluate((c) => {
        const bytes = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        for (let i = bytes.length - 1; i > 0; i -= 4)
          if (bytes[i] > 128) return (Math.floor(i / 4 / c.width) * c.clientHeight) / c.height
        return -1
      })
  assert.ok(
    Math.abs((await inkBottom()) - baseline) < 3,
    'shape tool prevents penetration when the circle is finished',
  )
  await btn('Undo')
  await btn('Pencil (P)')
  await drag(
    Array.from({ length: 37 }, (_, i) => [
      420 + (35 + Math.cos(i) * 1.2) * Math.cos((i * Math.PI) / 18),
      baseline + (35 + Math.sin(i) * 1.2) * Math.sin((i * Math.PI) / 18),
    ]),
  )
  await page.waitForTimeout(150)
  assert.ok(
    (await inkBottom()) > baseline + 30,
    'Pencil preserves an irregular stroke across the surface',
  )
  const before = await download('overlap-ink')
  await btn('Live sandbox')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.playback code')?.textContent) > 0.54,
  )
  await btn('Pause')
  await snap('overlap-resolved')
  const actualFloor = await line(),
    actualInk = await inkBottom()
  console.log('Live ink edge', actualInk, 'px, contact surface', actualFloor, 'px')
  assert.ok(
    Math.abs(actualInk - actualFloor) < 4,
    'live ink must be lifted onto the actual collision boundary',
  )
  const after = await download('overlap-checked')
  assert.deepEqual(
    after.marks,
    before.marks,
    'moving the visual ink during playback must preserve the original',
  )
  assert.ok(after.assembly.parts[0].inkPose)
  await btn('Exit live sandbox')
  await page.waitForTimeout(160)
  assert.ok((await inkBottom()) > (await line()) + 15, 'Draw returns to source positions')
  assert.deepEqual(errors, [])
  console.log('PASS actual ground pixels, drag height, undo/redo, landing and deletion')
} catch (err) {
  await snap('ground-error')
  throw err
} finally {
  await browser.close()
}
