import assert from 'node:assert/strict'
import { boot } from './driver.mjs'
const { page, go, browser, btn, snap, drag, oval, errors } = await boot({
  viewport: { width: 1440, height: 900 },
})
const locator = (s) => page.locator(s)
const field = async (name, v) => {
  const input = page.getByLabel(name, { exact: true }).first()
  await input.fill(String(v))
  await input.press('Enter')
}
async function doc() {
  await page.waitForTimeout(650)
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('physink')
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    const files = await new Promise((resolve, reject) => {
      const r = db.transaction('projects').objectStore('projects').getAll()
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    db.close()
    return files.sort((a, b) => b.updated - a.updated)[0]
  })
}
const time = async () => parseFloat(await locator('.playback code').textContent())
const section = async (label) => {
  const b = locator('.station-head').filter({ hasText: label }).first()
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
}
const click = async (x, y) =>
  drag([
    [x, y],
    [x, y],
  ])
try {
  await go()
  await btn('Start drawing')
  await locator('.pad canvas').first().waitFor()
  await btn('Advanced')
  await snap('world-editor')
  await btn('Line (L)')
  for (const segment of [
    [
      [300, 145],
      [300, 350],
    ],
    [
      [300, 350],
      [550, 350],
    ],
    [
      [550, 350],
      [300, 145],
    ],
  ])
    await drag(segment)
  await btn('Select (V)')
  await drag([
    [270, 120],
    [570, 380],
  ])
  await snap('multi-choice')
  await btn('Join strokes')
  let data = await doc()
  assert.equal(data.marks.filter((m) => m.joinedInto).length, 3)
  await btn('Separate strokes')
  assert.equal((await doc()).marks.length, 3)
  await btn('Undo')
  assert.equal((await doc()).marks.length, 4)
  await btn('Redo')
  assert.equal((await doc()).marks.length, 3)
  await page.keyboard.press('Control+a')
  await btn('Join strokes')
  await section('Source stroke')
  await btn('Edit points')
  await drag([
    [300, 145],
    [291, 139],
    [294, 122],
  ])
  await btn('Finish editing points')
  data = await doc()
  assert.ok(data.marks.at(-1).y < 140)
  await btn('Circle (C)')
  await drag([
    [590, 150],
    [650, 210],
  ])
  await btn('Rectangle (R)')
  await drag([
    [730, 130],
    [815, 210],
  ])
  await btn('Select (V)')
  await click(620, 180)
  await page.keyboard.down('Shift')
  await click(780, 180)
  await page.keyboard.up('Shift')
  await btn('Group')
  await btn('Merge rigid body')
  data = await doc()
  assert.equal(data.assembly.parts.filter((o) => o.compound).length, 2)
  await btn('Separate bodies')
  await btn('Ungroup')
  await btn('Add rope')
  await field('Length', 5)
  await field('Segments', 12)
  await snap('rope-editor')
  data = await doc()
  assert.equal(data.assembly.links[0].segments, 12)
  await btn('Scene hierarchy')
  await btn('Add water')
  await field('Flow X', 1)
  await field('Width', 16)
  await snap('water-editor')
  await btn('Scene hierarchy')
  await btn('Add layer')
  data = await doc()
  assert.equal(data.assembly.layers.length, 2)
  await btn('Add block')
  await page.getByLabel('Material', { exact: true }).selectOption('wood')
  await field('Mass', 2.75)
  await field('Position X', 4)
  await snap('body-editor')
  data = await doc()
  assert.equal(data.assembly.parts.at(-1).density, 600)
  await btn('Live sandbox')
  await page.waitForTimeout(600)
  await btn('Pause')
  const t0 = await time()
  assert.ok(t0 > 0)
  await btn('Step')
  assert.ok((await time()) >= t0)
  await snap('live-pause')
  await btn('Play')
  await btn('Pencil (P)')
  await oval(202, 122, 28)
  await btn('Pause')
  const t1 = await time()
  data = await doc()
  assert.ok(t1 > t0)
  assert.equal(data.assembly.parts.length, 5)
  assert.equal(data.assembly.links.length, 1)
  await btn('Undo')
  assert.equal((await doc()).assembly.parts.length, 4)
  assert.equal(await time(), t1)
  await btn('Redo')
  await btn('Restart')
  await btn('Eraser (E)')
  await drag([
    [230, 122],
    [200, 122],
  ])
  data = await doc()
  assert.equal(data.assembly.parts.length, 4)
  await btn('Play')
  await page.waitForTimeout(500)
  await snap('live-draw')
  await btn('Split view')
  await locator('.board [data-water]').first().waitFor()
  await snap('live-split')
  await btn('Pause')
  await btn('Exit live sandbox')
  await btn('Simulate view')
  await locator('.board [data-link]').first().waitFor()
  await page.locator('nav .save').click()
  await page.waitForTimeout(700)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await btn('Explore without AI')
  await btn('Examples')
  await btn('Saved', locator('dialog'))
  await btn('Open', locator('.savedrow').first())
  await locator('.board [data-water]').first().waitFor()
  assert.equal(await locator('.board [data-body]').count(), 4)
  assert.equal(await locator('.board [data-link]').count(), 1)
  await snap('world-reopen')
  assert.deepEqual(errors, [])
  console.log(
    'PASS stroke join, separate, points, multi-select, compound, link, layers, water, live drawing, erasing, undo, reload',
    t0,
    t1,
  )
} catch (err) {
  await snap('sandbox-error')
  throw err
} finally {
  await browser.close()
}
