import { boot } from './driver.mjs'
import { connectFixture, localOnly } from './assistantFixture.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { page, go, btn, errors, drag, snap, browser, getfile } = await boot({
  viewport: { width: 1370, height: 860 },
})
const q = (s) => page.locator(s)
const input = q('.command textarea'),
  preview = q('.edit-review'),
  answer = q('.cmd-answer')
const ask = async (s) => {
  await input.fill(s)
  await input.press('Enter')
  await q('.cmd-alert,.edit-review,.cmd-answer').first().waitFor({ timeout: 3600 })
  if (await q('.cmd-alert').count()) throw Error(s + ' → ' + (await q('.cmd-alert').innerText()))
}
const apply = async (s) => {
  if (s) await ask(s)
  await btn('Apply changes', preview)
  await preview.waitFor({ state: 'hidden' })
}
const get = async () => {
  await btn('Export')
  await getfile('Experiment · JSON', 'speech.json')
  return JSON.parse(readFileSync('qa/speech.json', 'utf8')).project
}
const at = async () => parseFloat(await q('.playback code').innerText())
try {
  await go()
  await connectFixture(page)
  await q('.pad canvas').first().waitFor()
  await btn('Expand commands')
  await btn('Edit', q('.cmd-modes'))
  await apply('Show rulers')
  assert.equal((await get()).sheet.ruler, true)
  await btn('Circle (C)')
  await drag([
    [320, 108],
    [390, 178],
  ])
  await btn('Select (V)')
  await drag([
    [355, 143],
    [355, 143],
  ])
  await ask('Set @B1 mass to 3 kg')
  await snap('bar-compare-preview')
  await btn('Edit request', preview)
  assert.equal(await input.inputValue(), 'Set @B1 mass to 3 kg')
  await apply('Set @B1 mass to 4 kg')
  await btn('Calculate', q('.cmd-modes'))
  await ask('Weight of @B1')
  assert.match(await answer.innerText(), /39.24 N/)
  await snap('bar-weights')
  await btn('Dismiss answer')
  await btn('Collapse commands')
  await apply('Play')
  await page.waitForFunction(
    () => parseFloat(document.querySelector('.playback code')?.textContent) > 0.25,
  )
  await apply('Pause')
  const time = await at()
  await apply('Set playback speed to 0.5x')
  assert.equal(await q('.playback select').inputValue(), '0.5')
  await btn('Undo')
  assert.equal(await q('.playback select').inputValue(), '1')
  assert.equal(await at(), time)
  await btn('Redo')
  assert.equal(await q('.playback select').inputValue(), '0.5')
  await apply('Step')
  // Six consecutive 120 Hz steps must each be visible, including frames
  // that used to round to the same hundredth of a second.
  for (let i = 1; i <= 6; i++) {
    if (i > 1) await btn('Step')
    const elapsed = await at()
    assert.ok(Math.abs(elapsed - time - i / 120) < 0.00101, `step ${i} at ${time} displayed ${elapsed}`)
  }
  await ask('Calculate the speed of @B1')
  assert.match(await answer.innerText(), /m\/s/)
  await btn('Dismiss answer')
  await ask('Check my setup')
  assert.match(await answer.innerText(), /common setup/)
  await btn('Dismiss answer')
  await apply('What if we use Moon gravity?')
  await q('.stats').waitFor()
  const labs = await q('.simulation .surface-label').allTextContents()
  assert.match(labs[0], /9.81/)
  assert.match(labs[1], /1.62/)
  assert.equal((await get()).p.g, 9.81)
  await snap('bar-compare')
  await btn('Undo')
  await q('.stats').waitFor({ state: 'hidden' })
  assert.ok((await at()) >= time)
  await btn('Redo')
  await q('.stats').waitFor()
  await btn('Undo')
  await apply('Add water at the bottom')
  await apply('Play')
  await page.waitForTimeout(260)
  await apply('Pause')
  await ask('Show measurements of @W1')
  assert.match(await answer.innerText(), /particles/)
  await snap('bar-water')
  await btn('Dismiss answer')
  await btn('Tutor')
  const tutor = q('.tutor textarea')
  await tutor.fill('Calculate the weight of @')
  await q('.tutor-refs button').first().click()
  await tutor.press('Enter')
  await q('.exchange')
    .filter({ hasText: /39.24 N/ })
    .waitFor()
  await tutor.fill('Set @B1 mass to 5 kg')
  await tutor.press('Enter')
  await apply()
  assert.equal((await get()).assembly.parts[0].mass, 5)
  await btn('Undo')
  assert.equal((await get()).assembly.parts[0].mass, 4)
  await btn('Properties')
  await localOnly(page)
  await page.setViewportSize({ width: 375, height: 762 })
  await btn('Expand commands')
  await ask('Calculate the mass of @B1')
  assert.match(await answer.innerText(), /4 kg/)
  await snap('bar-portrait')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  await btn('Dismiss answer')
  await btn('Settings')
  await q('dialog button[title="Language"]').click()
  await page.keyboard.press('Escape')
  await q('dialog[open]').waitFor({ state: 'hidden' })
  await ask('የ @B1 ክብደት አስላ')
  assert.match(await answer.innerText(), /39.24 N/)
  await snap('bar-mobile-am')
  assert.deepEqual(errors, [])
  console.log(
    'PASS contextual command bar, preview revision, linked measurements and tutor, What If, playback, undo, mobile offline Amharic',
  )
} catch (e) {
  await snap('conversation-error')
  throw e
} finally {
  await browser.close()
}
