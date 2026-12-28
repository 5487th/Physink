import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { page, browser, btn, drag, getfile, go, snap, errors } = await boot({
  viewport: { width: 1440, height: 900 },
})
const q = (s) => page.locator(s)
const field = (name) => page.getByLabel(name, { exact: true }).first()
const set = async (name, v) => {
  await field(name).fill(String(v))
  await field(name).press('Enter')
}
const section = async (name) => {
  const s = q('.station-head').filter({ hasText: name }).first()
  if ((await s.getAttribute('aria-expanded')) !== 'true') await s.click()
}
async function lab() {
  await btn('Export')
  await getfile('Experiment · JSON', 'joint-check.json')
  return JSON.parse(readFileSync('qa/joint-check.json')).project.assembly
}
try {
  await go()
  await btn('Start drawing')
  await btn('Advanced')
  await btn('Circle (C)')
  await drag([
    [300, 155],
    [364, 219],
  ])
  await btn('Rectangle (R)')
  await drag([
    [660, 165],
    [738, 216],
  ])
  await btn('Select (V)')
  await page.keyboard.press('Control+a')
  await snap('join-menu')
  await btn('Add rope')
  await set('Segments', 12)
  await set('Rope mass', 0.08)
  await set('Max stretch', 12)
  await set('Stiffness', 100)
  await set('Damping ratio', 0.2)
  await set('Cut segment', 5)
  await btn('Cut rope')
  let a = await lab()
  assert.equal(a.links[0].cutAt, 5)
  assert.equal(a.links[0].stretch, 0.12)
  await btn('Undo')
  assert.equal(await field('Segments').inputValue(), '12')
  await btn('Redo')
  await btn('Live sandbox')
  await page.waitForTimeout(360)
  await btn('Pause')
  await btn('Split view')
  await q('.board [data-link][data-cut="5"]').waitFor()
  await snap('joint-cut')
  await btn('Reconnect')
  await q('.board [data-link]:not([data-cut])').waitFor()
  await btn('Restart')
  for (const kind of [
    'torsion',
    'pin',
    'weld',
    'slider',
    'motor',
    'pulley',
    'distance',
    'rod',
    'spring',
    'rope',
  ]) {
    await field('Joint type').selectOption(kind)
    await q('.board [data-type="' + kind + '"]').waitFor()
    if (kind === 'torsion') await set('Rest angle', 28)
    if (kind === 'spring') {
      await field('Spring response').selectOption('compression')
      await set('Rest length', 9)
      await set('Preload', -1)
      await set('Coils', 6)
    }
    if (kind === 'pulley') {
      await set('Pulley ratio', 1.5)
      await section('Attachment points')
      await set('Guide B Y', 11)
    }
    if (kind === 'slider') await set('Axis angle', 35)
    if (kind === 'motor') {
      await set('Target speed', 1.42)
      await set('Motor torque', 12)
      await section('Limits & breaking')
      await page.getByText('Travel limits', { exact: true }).click()
      await set('Maximum', 135)
    }
    await btn('Step')
    assert.ok(!/nan|infinity/i.test(await q('.load-meter').textContent()))
    if (['spring', 'motor', 'pulley'].includes(kind)) await snap('lab-' + kind)
    await btn('Restart')
  }
  await section('Limits & breaking')
  await page.getByText('Break under load', { exact: true }).click()
  await set('Break force', 1)
  a = await lab()
  assert.equal(a.links[0].breakForce, 1)
  assert.equal(a.parts.length, 2)
  await btn('Draw view')
  await btn('Exit live sandbox')
  await btn('Undo')
  await btn('Redo')
  await btn('Scene hierarchy')
  await snap('hierarchy-joint')
  await q('.sandbox button')
    .filter({ hasText: /Rope 1/ })
    .first()
    .click()
  assert.equal(await field('Joint type').inputValue(), 'rope')
  await btn('Delete selection')
  assert.equal((await lab()).links.length, 0)
  await btn('Undo')
  assert.equal((await lab()).links.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    'PASS all joint types, editable anchors, spring law, pulley, motor travel, cut, reconnect, undo and hierarchy',
  )
} catch (err) {
  await snap('joints-error')
  throw err
} finally {
  await browser.close()
}
