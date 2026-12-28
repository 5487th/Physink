import { boot } from './driver.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import axe from 'axe-core'
import { rampInfo } from '../src/inclination.ts'
const { page, browser, go, btn, snap, getfile, errors } = await boot()
const getProject = async (path) => {
  await btn('Export')
  await getfile('Experiment · JSON', path + '.json')
  return JSON.parse(readFileSync('qa/' + path + '.json', 'utf8')).project
}
const check = async () => {
  const issues = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
    ).violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(','))]),
  )
  assert.deepEqual(issues, [])
}
const lbl = (name) => page.getByLabel(name, { exact: true })
const posts = []
page.on('request', (r) => {
  if (r.method() === 'POST') posts.push(r.url())
})
const review = async (kind) => {
  await btn('Simulate')
  await page.locator('.build-layout').waitFor({ timeout: 25000 })
  await snap('label-review-' + kind)
  console.log(
    kind,
    await page.locator('.body-key').textContent(),
    await page.locator('.ocr-panel').allTextContents(),
  )
  await lbl('Review label A 5 kg').waitFor({ timeout: 2500 })
  await lbl('Review label B 30°').waitFor({ timeout: 2500 })
  assert.equal(await page.locator('.body-key button').count(), 2)
  await btn('Original')
  await page.locator('.source-lens canvas').first().waitFor()
  await snap('review-original-' + kind)
  const lens = lbl('Magnify original')
  await lens.press('Enter')
  await lens.press('ArrowRight')
  assert.equal(await lens.getAttribute('aria-pressed'), 'true')
  await check()
  await lens.press('Space')
  assert.equal(await lens.getAttribute('aria-pressed'), 'false')
  await btn('Traced outlines')
  await page.locator('.build-layout .board').waitFor()
}
try {
  await go()
  await page.evaluate(axe.source)
  await btn('Start drawing')
  await btn('Examples')
  await page.locator('dialog input[type=file]').setInputFiles('docs/Notebook ramp.json')
  await page.locator('.pad canvas').first().waitFor()
  const before = await getProject('labels-pen-start')
  await review('pen')
  assert.equal(Number(await lbl('Mass').inputValue()), 5)
  await btn('Review label B 30°')
  assert.ok(Math.abs(Number(await lbl('Inclination').inputValue()) - 30) < 0.05)
  await check()
  await btn('Confirm label')
  await btn('Review label A 5 kg')
  await lbl('Label value').fill('9999')
  await btn('Confirm label')
  await page.locator('.ocr-panel [role=alert]').waitFor()
  await lbl('Label value').fill('7.5')
  await snap('label-review-correct')
  await btn('Confirm label')
  assert.equal(Number(await lbl('Mass').inputValue()), 7.5)
  await btn('Review label A 7.5 kg')
  assert.equal(await lbl('Label value').inputValue(), '7.5')
  await btn('Ignore this reading')
  assert.equal(Number(await lbl('Mass').inputValue()), 1)
  await btn('Review label 5 kg')
  await lbl('Label value').fill('7.5')
  await lbl('Label value').press('Enter')
  await lbl('Review label A 7.5 kg').waitFor()
  await btn('Run experiment')
  await page.locator('.simulation .readouts').waitFor()
  await btn('Pause')
  const after = await getProject('labels-pen-finish')
  assert.deepEqual(after.marks, before.marks)
  const disc = after.assembly.parts.find((b) => b.shape === 'disk')
  const ramp = after.assembly.parts.find((b) => b.shape === 'polygon')
  assert.equal(disc.mass, 7.5)
  assert.ok(disc.supplied.includes('mass'))
  assert.ok(ramp.supplied.includes('height'))
  assert.ok(Math.abs(rampInfo(ramp).angle - 30) < 0.05)
  await btn('New drawing')
  await page.locator('.pad input[type=file]').setInputFiles('docs/Notebook ramp.png')
  await page.locator('.pad[data-images="1"]').waitFor()
  const image = await getProject('labels-photo-start')
  // Keep the saved typed-override case without requiring a chat control.
  const draft = JSON.parse(readFileSync('qa/labels-photo-start.json', 'utf8'))
  draft.project.instructions = '8 kg'
  await btn('Examples')
  await page.locator('dialog input[type=file]').setInputFiles({name:'photo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(draft))})
  await page.locator('dialog').waitFor({state:'hidden'})
  await page.locator('.pad[data-images="1"]').waitFor()
  await review('photo')
  assert.equal(Number(await lbl('Mass').inputValue()), 8)
  await btn('Review label A 5 kg')
  assert.match(await page.locator('.reading-config').textContent(), /typed value/)
  await page.setViewportSize({ width: 360, height: 740 })
  await snap('label-review-mobile')
  await check()
  const overflow = await page
    .locator('.build-layout, .ocr-panel, .reading-config')
    .evaluateAll((els) => els.some((el) => el.scrollWidth > el.clientWidth + 2))
  assert.equal(overflow, false)
  await btn('Close label')
  await btn('Run experiment')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.locator('.simulation .readouts').waitFor()
  await btn('Pause')
  const photo = await getProject('labels-photo-finish')
  assert.deepEqual(photo.marks, image.marks)
  const plane = photo.assembly.parts.find((b) => b.shape === 'polygon')
  assert.equal(photo.assembly.parts.find((b) => b.shape === 'disk').mass, 8)
  assert.ok(!plane.supplied.includes('height'))
  assert.ok(Math.abs(rampInfo(plane).angle - 30) < 0.05)
  assert.deepEqual(posts, [])
  assert.deepEqual(errors, [])
  console.log(
    'PASS manual OCR from editable handwriting and PNG, precise angle, typed override, correction, range, provenance, no AI, mobile, preserved ink',
  )
} catch (e) {
  await snap('label-review-error')
  throw e
} finally {
  await browser.close()
}
