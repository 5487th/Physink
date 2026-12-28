import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import axe from 'axe-core'

const { page, browser, go, btn, snap, getfile, errors } = await boot()
const field = (name) => page.getByLabel(name, { exact: true }).first()
const reading = (label) => page.locator('.ink-readings button').filter({ hasText: label }).first()

try {
  await go()
  await btn('Start drawing')
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d')
    c.width = 1010
    c.height = 700
    ctx.fillStyle = '#f7f8ff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = ctx.strokeStyle = '#172741'
    ctx.lineWidth = 4
    ctx.font = '42px Arial'
    for (const [i, value] of ['2 kg', '7 kg', '15 N', '20 m/s'].entries()) {
      const x = i % 2 ? 548 : 105
      const y = i < 2 ? 151 : 420
      ctx.fillText(value, x + 63, y + 23)
      if (i < 2) {
        ctx.beginPath()
        ctx.arc(x, y, 40, 0, Math.PI * 2)
        ctx.stroke()
      } else ctx.strokeRect(x - 50, y - 40, 92, 80)
    }
    return c.toDataURL().split(',')[1]
  })
  await page.locator('.pad input[type=file]').setInputFiles({
    name: 'directions.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  })
  await page.locator('.pad[data-images="1"]').waitFor()
  await btn('Simulate')
  await page.locator('.build-layout').waitFor({ timeout: 25000 })
  await snap('reading-detected')
  console.log(await page.locator('.ink-readings').textContent())
  assert.equal(await page.locator('.ink-readings button').count(), 4)
  await reading('2 kg').click()
  const first = await field('Label target').inputValue()
  await reading('15 N').click()
  const later = await field('Label target').inputValue()
  assert.notEqual(first, later)
  await btn('Confirm label')
  await page.locator('.reading-config [role=alert]').waitFor()
  await field('Direction in degrees').fill('90')
  await btn('Confirm label')
  await reading('2 kg').click()
  assert.equal(await field('Label target').isDisabled(), false)
  await field('Label target').selectOption(later)
  await btn('Confirm label')
  await reading('20 m/s').click()
  const velocity = await field('Label target').inputValue()
  await page.setViewportSize({ width: 360, height: 760 })
  await field('Direction in degrees').fill('180')
  await snap('reading-direction')
  assert.ok(
    await field('Direction in degrees').evaluate((el) => {
      const rect = el.getBoundingClientRect(),
        frame = el.closest('main').getBoundingClientRect()
      const onTop = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return rect.bottom <= frame.bottom && rect.top >= frame.top && onTop === el
    }),
  )
  await page.evaluate(axe.source)
  const failures = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
    ).violations.map((v) => v.id),
  )
  assert.deepEqual(failures, [])
  assert.ok(await page.locator('.reading-config').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await btn('Confirm label')
  await btn('Run experiment')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.locator('.simulation .readouts').waitFor()
  await btn('Pause')
  await btn('Export')
  await getfile('Experiment · JSON', 'reading-directions.json')
  const file = readFileSync('qa/reading-directions.json', 'utf8')
  const { parts } = JSON.parse(file).project.assembly
  const body = (id) => parts.find((p) => p.id === id)
  assert.equal(body(first).mass, 1)
  assert.equal(body(later).mass, 2)
  assert.deepEqual([body(later).fx, body(later).fy], [0, 15])
  assert.deepEqual([body(velocity).vx, body(velocity).vy], [-20, 0])
  assert.ok(!file.includes('"applied":'))
  assert.deepEqual(errors, [])
  console.log(
    'PASS directed labels, missing direction, assigning another body, mobile review, accessibility and saved numerical values',
  )
} catch (e) {
  await snap('reading-problem')
  throw e
} finally {
  await browser.close()
}
