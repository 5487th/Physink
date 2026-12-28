import { boot } from './driver.mjs'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
const { page, browser, go, btn, roughRamp, snap, errors, getfile } = await boot()
try {
  await go()
  await btn('Explore without AI')
  await btn('New drawing')
  await page.locator('canvas').first().waitFor()
  await roughRamp()
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  await snap('shape-review')
  console.log('rough ramp', await page.locator('.body-key').textContent())
  assert.equal(await page.locator('.body-key button').count(), 2)
  assert.equal(+(await page.getByLabel('Mass', { exact: true }).inputValue()), 5)
  await btn('Run experiment')
  await page.waitForTimeout(1120)
  await btn('Pause')
  await snap('shape-live')
  await btn('Split view')
  await snap('shape-split')
  await btn('Export')
  await getfile('Experiment · JSON', 'shape.json')
  const p = JSON.parse(readFileSync('qa/shape.json'))
  assert.equal(p.scene.type, 'assembly')
  assert.equal(p.project.assembly.parts.length, 2)
  await btn('New drawing')
  await page.locator('.pad input[type=file]').setInputFiles('docs/Notebook ramp.png')
  await page.locator('.pad[data-images="1"]').waitFor()
  await btn('Simulate')
  await page.locator('.build-layout').waitFor({timeout:20000})
  await snap('shape-notebook')
  console.log('photo', await page.locator('.body-key').textContent())
  assert.equal(await page.locator('.body-key button').count(), 2)
  assert.deepEqual(errors, [])
} catch (err) {
  await snap('shape-error')
  throw err
} finally {
  await browser.close()
}
