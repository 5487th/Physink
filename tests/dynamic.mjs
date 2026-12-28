import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { page, go, browser, btn, oval, drag, label, snap, getfile, errors } = await boot({
  viewport: { width: 1512, height: 900 },
})
const sel = page.getByLabel('Selected object', { exact: true }),
  dlg = page.locator('dialog')
const field = async (name, value) => {
  const input = page.getByLabel(name, { exact: true }).first()
  await input.fill(String(value))
  await input.press('Enter')
  assert.equal(Number(await input.inputValue()), Number(value))
}
const at = async (t) =>
  page.getByLabel('Time', { exact: true }).evaluate((elem, t) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(elem, t)
    elem.dispatchEvent(new Event('input', { bubbles: true }))
  }, t)
const id = async (name) =>
  await sel.evaluate((e, n) => [...e.options].find((o) => o.textContent.includes(n))?.value, name)
const pick = async (name) => {
  const value = await id(name)
  assert.ok(value, 'missing ' + name)
  await sel.selectOption(value)
}
const review = page.locator('.build-layout')
const exportProject = async (name) => {
  await btn('Export')
  await getfile('Experiment · JSON', name + '.json')
  return JSON.parse(readFileSync('qa/' + name + '.json'))
}
async function moveBody(name, dx, dy) {
  const el = dlg.locator('.board [data-body="' + (await id(name)) + '"]').first()
  const b = await el.boundingBox()
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}
try {
  await go()
  await btn('Explore without AI')
  await btn('New drawing')
  await page.locator('.pad canvas').first().waitFor()
  await page.locator('.name').fill('Marble cascade')
  await page.locator('.name').blur()
  await drag(
    [
      [184, 251],
      [182, 292],
      [186, 408],
      [187, 506],
      [440, 510],
      [645, 505],
      [540, 445],
      [356, 341],
      [187, 252],
    ],
    true,
  )
  await oval(311, 266, 42)
  await oval(221, 112, 29)
  await drag(
    [
      [715, 190],
      [735, 187],
      [769, 189],
      [767, 253],
      [713, 255],
      [712, 191],
    ],
    true,
  )
  await btn('Spring (S)')
  await drag([
    [741, 43],
    [740, 190],
  ])
  await btn('Rectangle (R)')
  for (let i = 0; i < 5; i++)
    await drag([
      [690 + i * 66, 425],
      [714 + i * 66, 505],
    ])
  await btn('Line (L)')
  await drag([
    [155, 510],
    [1022, 510],
  ])
  await label(343, 176, '2 kg')
  await label(510, 475, '28°')
  await snap('cascade-drawing')
  const initial = await exportProject('cascade-sketch')
  assert.equal(initial.project.marks.length, 13)
  await btn('Simulate')
  await review.waitFor()
  console.log('objects', await page.locator('.body-key').innerText())
  await snap('cascade-review')
  assert.equal(await sel.locator('option').count(), 10)
  assert.ok((await page.locator('.object-tabs').textContent()).includes('Links 1'))
  await pick('Ramp')
  await field('Inclination', 26)
  await field('Inclination', 28)
  await pick('Disc 2')
  await moveBody('Disc 2', 8, 5)
  await field('Mass', 1.5)
  await field('Restitution', 0.5)
  await btn('Duplicate object')
  assert.equal(await sel.locator('option').count(), 11)
  await btn('Delete object')
  assert.equal(await sel.locator('option').count(), 10)
  for (const n of ['Add disc', 'Add block', 'Add ramp']) {
    await btn(n)
    await btn('Delete object')
  }
  await pick('Disc 2')
  await btn('Links 1')
  await btn('Add connection')
  for (const name of ['rod', 'pin', 'spring', 'rope'])
    await page.getByLabel('Joint type').selectOption(name)
  await btn('Remove connection')
  await field('Stiffness', 80)
  await snap('cascade-joints')
  await btn('World')
  await field('Duration', 7)
  await field('Sketch scale', 52)
  await btn('Body')
  await btn('Run experiment')
  await btn('Pause')
  await btn('Restart')
  await at(1.8)
  await snap('cascade-live')
  await at(3.2)
  await snap('cascade-impact')
  await btn('Restart')
  await btn('Play')
  await page.waitForTimeout(950)
  await btn('Pause')
  const data = await exportProject('cascade')
  assert.equal(data.scene.type, 'assembly')
  assert.ok(data.project.marks.length === 13 && data.project.assembly.parts.length === 10)
  assert.equal(data.project.assembly.links[0].k, 80)
  assert.equal(data.project.assembly.duration, 7)
  assert.ok(!/credential|api.?key|authorization|password|token/i.test(JSON.stringify(data)))
  await btn('Split view')
  await at(1.95)
  await snap('cascade-split')
  await btn('Simulate view')
  await pick('Block 2')
  await btn('Equations')
  await page.locator('.katex').first().waitFor()
  await snap('cascade-equations')
  assert.equal(await page.locator('.katex-error').count(), 0)
  assert.equal(await page.getByRole('button',{name:'Tutor',exact:true}).count(), 0)
  assert.equal(await page.locator('.command').count(), 0)
  await btn('Properties')
  await btn('Graphs')
  await at(3.5)
  await page.getByLabel('Second series').selectOption('6')
  await page.locator('.graphs select').first().selectOption('energy')
  await page.locator('.recharts-wrapper').waitFor()
  await snap('cascade-graphs')
  await getfile('CSV', 'cascade.csv')
  const csv = readFileSync('qa/cascade.csv', 'utf8').trim().split('\n')
  assert.equal(csv.length, 8411)
  assert.equal(new Set(csv.slice(1).map((l) => l.split(',')[1])).size, 10)
  const changed = (i) => Math.abs(+csv.at(-10 + i).split(',')[3] - Number(csv[1 + i].split(',')[3]))
  assert.ok(changed(0) > 1 && changed(1) > 1, 'discs should travel')
  assert.ok(
    [3, 4, 5, 6, 7].some((i) => changed(i) > 0.2),
    'falling disc must move one of the upright blocks',
  )
  await btn('Graphs')
  await pick('Disc 1')
  await btn('What if?')
  await page.locator('.stats').waitFor()
  await at(1.9)
  await snap('cascade-compare')
  assert.equal(await page.locator('.board').count(), 2)
  assert.notEqual(
    await page.locator('.readouts').first().textContent(),
    await page.locator('.readouts').last().textContent(),
  )
  await btn('What if?')
  await btn('Export')
  await getfile('Simulation · PNG', 'cascade-scene.png')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.context().setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('Explore without AI')
  await btn('Examples')
  await btn('Saved', dlg)
  await btn('Open', page.locator('.savedrow').filter({ hasText: 'Marble cascade' }).first())
  await page.locator('.board').waitFor()
  assert.equal(await page.locator('.board [data-body]').count(), 10)
  await btn('Step')
  await btn('Draw view')
  await page.locator('.pad canvas').first().waitFor()
  await btn('Simulate')
  await review.waitFor()
  assert.equal(await sel.locator('option').count(), 10)
  await page.context().setOffline(false)
  await btn('Cancel')
  await btn('Examples')
  await dlg.locator('input[type=file]').setInputFiles('qa/cascade.json')
  await page.locator('.board').waitFor()
  assert.equal(await sel.locator('option').count(), 10)
  assert.deepEqual(errors, [])
  console.log(
    'PASS freehand custom ten-body scene, joints, spring, drag, floor, impacts, graphs, equations, comparison, CSV, JSON, PNG, offline reopening and original strokes',
  )
} catch (e) {
  await snap('cascade-error')
  throw e
} finally {
  await browser.close()
}
