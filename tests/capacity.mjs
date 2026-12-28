// Exercise the documented limits in a disposable browser profile.
import { boot } from './driver.mjs'
import { part, connect } from '../src/assembly.ts'
import { make } from '../src/schema.ts'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
const p = make('fall')
p.name = 'Many-body stress test'
p.draft = false
p.source = 'Sketch'
const scene = (p.assembly = { parts: [], links: [], duration: 20, pixelsPerMeter: 48, floor: true })
for (let i = 0; i < 32; i++) {
  const col = i % 8,
    row = Math.floor(i / 8)
  const o = part('body-' + i, {
    name: 'Object ' + (i + 1),
    x: 2 * col,
    y: 4 + row * 2,
    shape: i % 3 ? 'disk' : 'box',
    mass: 1 + 0.2 * (i % 4),
    vx: i % 2 ? 0.8 : -0.6,
    spin: 0.2,
    width: 0.75,
    height: 0.75,
  })
  scene.parts.push(o)
  if (i >= 8) scene.links.push(connect(scene, o.id, 'spring', 'body-' + (i - 8)))
}
const { page, btn, go, browser, snap, getfile, errors } = await boot()
try {
  await go()
  await btn('Explore without AI')
  await btn('Examples')
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ project: p })),
  })
  const board = page.locator('.board')
  await board.waitFor()
  assert.equal(await board.locator('[data-body]').count(), 32)
  assert.ok(await page.getByRole('button', { name: 'Add disc', exact: true }).isDisabled())
  await page.getByLabel('Selected object', { exact: true }).selectOption('body-31')
  await btn('Links 24')
  assert.ok(await page.getByRole('button', { name: 'Add connection', exact: true }).isDisabled())
  await btn('Body')
  const mass = page.getByLabel('Mass', { exact: true })
  for (const x of [2.2, 3.4, 1.8, 2.1]) {
    await mass.fill(String(x))
    await mass.press('Enter')
  }
  await page.locator('.simulation .readouts').waitFor({ timeout: 60000 })
  const slider = page.getByLabel('Time', { exact: true })
  assert.equal(await slider.getAttribute('max'), '20')
  await slider.focus()
  await slider.press('End')
  assert.ok(Number(await slider.inputValue()) > 19.99)
  await snap('capacity')
  await btn('Graphs')
  await page.getByLabel('Second series', { exact: true }).selectOption('26')
  await getfile('CSV', 'capacity.csv')
  const lines = readFileSync('qa/capacity.csv', 'utf8').trim().split('\n')
  assert.equal(lines.length, 1 + 32 * 2401)
  assert.ok(!/NaN|undefined|Infinity/.test(lines.join('\n')))
  assert.equal(lines.at(-1).split(',')[1], 'AF')
  assert.equal(lines.at(-1).split(',')[2], '2.1')
  assert.deepEqual(errors, [])
  console.log(
    'PASS 32 bodies, 24 springs, rapid edits, 20 seconds, final sample and all 76,832 body records',
  )
} catch (e) {
  await snap('capacity-error')
  throw e
} finally {
  await browser.close()
}
