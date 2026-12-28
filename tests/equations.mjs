import { boot } from './driver.mjs'
import { make } from '../src/schema.ts'
import { part, connect } from '../src/assembly.ts'
import { paper, water } from '../src/environment.ts'
import { exportProject } from '../src/library.ts'
import assert from 'node:assert/strict'
const { page, go, btn, browser, snap, errors } = await boot({ viewport: { width: 1368, height: 820 } })
const a = {
  ...paper(880, 540),
  duration: 4,
  parts: [
    part('ball', { x: 4, y: 3, mass: 2, density: 500, name: 'Spring bob' }),
    part('ramp', {
      name: 'Incline',
      shape: 'polygon',
      fixed: true,
      x: 11,
      y: 1,
      width: 3,
      height: 3,
      vertices: [
        { x: -1, y: 2 },
        { x: -1, y: -1 },
        { x: 2, y: -1 },
      ],
    }),
    part('cart', { name: 'Lift', fixed: false, motion: 'kinematic', shape: 'box', x: 8, y: 4, vy: 0.2 }),
    part('trigger', { name: 'Detector', fixed: true, motion: 'sensor', shape: 'box', x: 2, y: 6 }),
  ],
  links: [],
  waters: [water({ x: 4, y: 0, width: 5, height: 2, density: 1000 })],
}
a.links = [{ ...connect(a, 'ball', 'spring', null, { x: 4, y: 6 }), k: 20, length: 2, preload: 4 }]
const p = { ...make('fall', { g: 10 }, 'Spring and buoyancy'), assembly: a, draft: false }
const root = page.locator('.equations')
const check = async () => {
  await root.waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('.katex-error').count(), 0)
  const bad = await root
    .locator('.formula')
    .evaluateAll((nodes) =>
      nodes
        .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 3)
        .map((e) => [e.textContent.slice(0, 60), e.scrollWidth, e.clientWidth]),
    )
  assert.deepEqual(bad, [], 'Equation overflows ' + JSON.stringify(bad))
}
const equations = async (id) => {
  await btn('Properties')
  await page.getByLabel('Selected object', { exact: true }).selectOption(id)
  await btn('Equations')
  await check()
}
try {
  await go()
  await btn('Start drawing')
  await btn('Examples')
  await page
    .locator('dialog input[type=file]')
    .setInputFiles({
      name: 'equations.json',
      mimeType: 'application/json',
      buffer: Buffer.from(exportProject(p)),
    })
  await page.locator('.simulation .readouts').first().waitFor({ timeout: 18000 })
  await btn('Restart')
  await btn('Equations')
  await check()
  const text = await root.innerText()
  assert.match(text, /spring deformation/)
  assert.match(text, /fully submerged/)
  assert.match(text, /14\.4/)
  await root.getByText(/spring deformation/).scrollIntoViewIfNeeded()
  await snap('equations-spring')
  await root.getByText(/fully submerged/).scrollIntoViewIfNeeded()
  await snap('equations-water')
  await equations('ramp')
  await snap('equations-ramp')
  assert.match(await root.innerText(), /frictionless slider/)
  await equations('cart')
  assert.match(await root.innerText(), /prescribed velocity/)
  await equations('trigger')
  assert.match(await root.innerText(), /detects overlaps/)
  await equations('ball')
  await btn('Language')
  await check()
  assert.match(await root.innerText(), /የስፕሪንጉን/)
  await page.setViewportSize({ width: 360, height: 730 })
  await page.waitForTimeout(300)
  if (!(await root.isVisible()))
    await page.locator('button.inspectorbtn,button[title="ባህሪያት አሳይ"]').first().click()
  await check()
  await snap('equations-phone')
  assert.deepEqual(errors, [])
  console.log(
    'PASS spring, fully submerged prediction, slope and role-specific equations, Amharic and narrow viewport',
  )
} catch (error) {
  await snap('equations-test-error')
  throw error
} finally {
  await browser.close()
}
