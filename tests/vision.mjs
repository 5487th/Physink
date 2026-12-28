import { resultOf, boot } from './driver.mjs'
import assert from 'node:assert/strict'
const { browser, page, go, btn, snap, roughRamp, errors, drag, oval, getfile } = await boot()
const dialogModel = () => page.locator('.review select.model-select').inputValue()
const wait = async () => page.locator('dialog .build-layout').first().waitFor({ timeout: 135000 })
async function interpret(name) {
  await snap('sketch-' + name)
  const res = page.waitForResponse((r) => r.url().endsWith('/api/interpret'), { timeout: 135000 })
  await btn('Simulate')
  console.log(name, await resultOf(res))
  await wait()
  await snap('result-' + name)
}
try {
  await go()
  await btn('Local AI')
  await btn('Connect and continue')
  await page.locator('.pad canvas').first().waitFor({ timeout: 125000 })
  await roughRamp()
  await btn('Export')
  await getfile('Sketch · PNG', 'rough-ramp.png')
  await interpret('ramp')
  assert.ok((await page.locator('.body-key').textContent()).includes('Ramp'))
  assert.equal(+(await page.getByLabel('Mass', { exact: true }).inputValue()), 5)
  await btn('Run experiment')
  await btn('Split view')
  await snap('rough-split')
  await btn('New drawing')
  await drag(
    [
      [340, 97],
      [468, 95],
      [535, 97],
    ],
    true,
  )
  await drag(
    [
      [446, 95],
      [518, 236],
      [603, 385],
    ],
    true,
  )
  await oval(622, 421, 41)
  await interpret('pendulum')
  assert.ok((await page.locator('.object-tabs').textContent()).includes('Links 1'))
  await btn('Textbook model')
  assert.equal(await dialogModel(), 'pendulum')
  await btn('Cancel')
  await btn('New drawing')
  await page.locator('.pad input[type=file]').setInputFiles('qa/rough-ramp.png')
  await page.waitForTimeout(800)
  await interpret('photo')
  assert.ok((await page.locator('.body-key').textContent()).includes('Ramp'))
  await btn('Run experiment')
  await btn('Tutor')
  for (const q of ['Why is the object accelerating?', 'Make gravity half as strong']) {
    const result = page.waitForResponse((r) => r.url().endsWith('/api/tutor'), { timeout: 130000 })
    await btn(q)
    console.log('Tutor', await resultOf(result))
  }
  await snap('live-tutor')
  await page.locator('.exchange .btn').last().click()
  await btn('Properties')
  console.log('gravity', await page.locator('.world code').textContent())
  await btn('Tutor')
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/tutor'), { timeout: 130000 })
  await page.locator('.tutor textarea').fill('What does the velocity vector tell us here?')
  await page.locator('.tutor textarea').press('Enter')
  const tutor = await resultOf(answer)
  assert.ok(tutor.answer?.length > 0 && !tutor.calculated, 'expected a generated answer')
  console.log('Free-form dynamic tutor', tutor.answer.slice(0, 240))
  await btn('New drawing')
  await btn('Open marble sketch')
  await btn('Simulate')
  await btn('Review now without AI')
  assert.equal(await page.locator('.body-key button').count(), 10)
  await btn('Cancel')
  await btn('Settings')
  await btn('Disconnect')
  assert.deepEqual(errors, [])
} catch (e) {
  await snap('vision-error')
  throw e
} finally {
  await page
    .evaluate(() =>
      fetch('/api/disconnect', {
        method: 'POST',
        headers: { 'Content-type': 'application/json' },
        body: '{}',
      }),
    )
    .catch(() => {})
  await browser.close()
}
