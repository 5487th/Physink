import { boot } from './driver.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { page, go, btn, errors, getfile, browser, snap } = await boot({
  viewport: { width: 1368, height: 856 },
})
const q = (s) => page.locator(s),
  lab = (name) => page.getByLabel(name, { exact: true }).first()
const check = async (name) => {
  const issues = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'body,nav,.studio,.workspace,.sandbox,.live-playback,.prompt,.cmd-well,.cmd-entry,.cmd-modes,.simulator,.layer-controls,.node-line,.scene-heading,.station-head,.fields,.field-box,.tree-row,.water-actions,.masks,.tabs,.btn,.inspector',
      ),
    ]
      .filter((e) => e.clientWidth && e.scrollWidth - e.clientWidth > 4)
      .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
  )
  const out = await page.evaluate(() => {
    const rect = (s) => document.querySelector(s)?.getBoundingClientRect()
    const a = rect('.pad'),
      b = rect('.tools')
    if (!a || !b) return
    if (b.left < a.left - 1 || b.right > a.right + 1 || b.top < a.top - 1 || b.bottom > a.bottom + 1)
      return [a.width, a.height, b.x, b.y, b.width, b.height]
  })
  if (out) issues.push(['tools bounds', ...out])
  assert.deepEqual(issues, [], name + ' ' + JSON.stringify(issues))
}
const section = async (name) => {
  const head = q('.station-head').filter({ hasText: name }).first()
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
}
const type = async (name, value) => {
  await lab(name).fill(String(value))
  await lab(name).press('Enter')
}
async function data() {
  await btn('Export')
  await getfile('Experiment · JSON', 'inspector.json')
  return JSON.parse(readFileSync('qa/inspector.json')).project.assembly
}
try {
  await go()
  await btn('Start drawing')
  await btn('Advanced')
  await btn('Add block')
  await type('Object name', 'Delivery cart')
  for (const role of ['kinematic', 'decorative', 'static', 'sensor', 'dynamic']) {
    await lab('Body type').selectOption(role)
    assert.equal(await lab('Body type').inputValue(), role)
    await check(role)
  }
  await lab('Material').selectOption('wood')
  await type('Mass', 4)
  await type('Density', 550)
  await section('Transform')
  await type('Pivot X', 0.18)
  await type('Pivot Y', -0.15)
  await section('Forces & rotation')
  await type('Torque', 1.4)
  await type('Linear damping', 0.06)
  await type('Spin drag', 0.09)
  await type('Gravity scale', 0.5)
  await type('Inertia', 0.85)
  for (const name of ['Allow grabbing', 'Lock rotation', 'Interact with water'])
    await page.getByRole('switch', { name, exact: true }).click()
  await section('Collision filters')
  await lab('Collision shape').selectOption('box')
  await type('Category', 3)
  await q('.masks button').nth(5).click()
  await section('Appearance & layer')
  await type('Opacity', 61)
  await btn('Hide object')
  await btn('Show object')
  await btn('Lock object')
  assert.equal(await q('.node-line [title="Delete selection"]').isDisabled(), true)
  await btn('Simulate')
  await q('dialog .body-controls').waitFor()
  assert.ok(
    await q('dialog').getByLabel('Mass', { exact: true }).isDisabled(),
    'review must preserve object locks',
  )
  assert.ok(await q('dialog').getByRole('button', { name: 'Delete object', exact: true }).isDisabled())
  assert.ok(await q('dialog .edit-lock').isVisible())
  await snap('inspector-locked-review')
  await btn('Cancel', q('dialog'))
  await btn('Unlock object')
  const first = (await data()).parts[0]
  for (const [k, v] of Object.entries({
    name: 'Delivery cart',
    mass: 4,
    density: 550,
    torque: 1.4,
    inertia: 0.85,
    pivotX: 0.18,
    pivotY: -0.15,
    gravityScale: 0.5,
    grabbable: false,
    fluid: false,
    fixedRotation: true,
    opacity: 0.61,
    collisionMask: 223,
    collisionGroup: 2,
  }))
    assert.equal(first[k], v, k)
  await btn('Scene hierarchy')
  await btn('Add layer')
  await btn('Add ball')
  await type('Object name', 'Rolling marble')
  await section('Objects & layers')
  await check('hierarchy')
  const layer = q('button[title^="Simulate layer"]').first()
  await layer.click()
  await snap('inspector-layers')
  await layer.click()
  await btn('Live sandbox')
  await btn('Pause')
  assert.equal(await page.locator('.command').count(), 0)
  await check('live without assistant')
  for (const [width, height] of [
    [320, 650],
    [375, 730],
    [412, 880],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1024, 730],
    [1368, 856],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(120)
    if (width === 320 || width === 568 || width === 844) await snap('live-mobile-' + width)
    await check('live ' + width)
    if (await page.getByRole('button', { name: 'Show inspector', exact: true }).isVisible())
      await btn('Show inspector')
    await page.waitForTimeout(100)
    await check('inspector ' + width)
    if (width === 375 || width === 844) await snap('inspector-mobile-' + width)
    if (width < 901) await page.keyboard.press('Escape')
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS role changes, names, physical and appearance fields, layer participation, and responsive inspectors',
  )
} catch (e) {
  await snap('inspector-error')
  throw e
} finally {
  await browser.close()
}
