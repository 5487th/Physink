import { boot, origin } from './driver.mjs'
import { assertLabOnly } from './assistantFixture.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { page, go, browser, btn, errors, snap, roughRamp, getfile } = await boot()
const posts = []
page.on('request', (r) => {
  if (r.method() === 'POST') posts.push(r.url())
})
try {
  await go()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await btn('Start drawing')
  await page.locator('.pad canvas').first().waitFor()
  await roughRamp()
  await btn('Settings')
  await btn('Cloud AI')
  await page.locator('#club-key').waitFor()
  await btn('Close', page.locator('dialog'))
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  assert.ok((await page.locator('.body-key button').count()) >= 2)
  assert.equal(+(await page.getByLabel('Mass', { exact: true }).inputValue()), 5)
  await btn('Run experiment')
  await btn('Pause')
  await assertLabOnly(page)
  await page.locator('.world select').selectOption('Custom')
  await page.locator('.world input[type=number]').fill('4.905')
  await page.locator('.world input[type=number]').blur()
  await page.locator('.world code').filter({hasText:'4.905'}).waitFor()
  await btn('Equations')
  await page.locator('.katex').first().waitFor()
  await btn('Properties')
  await btn('Draw view')
  await snap('guide-trace-again')
  await page.locator('.reread button').click()
  await page.locator('.build-layout').waitFor()
  await btn('Cancel')
  await btn('Simulate view')
  await btn('Export')
  await getfile('Experiment · JSON', 'model-free.json')
  const project = JSON.parse(readFileSync('qa/model-free.json', 'utf8')).project
  assert.equal(project.p.g, 4.905)
  assert.ok(project.assembly.parts.length >= 2)
  assert.ok(project.marks.length >= 5)
  await btn('Graphs')
  await page.locator('.recharts-wrapper').first().waitFor()
  await btn('Graphs')
  await page.context().setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.backend-alert').waitFor()
  await btn('Explore without AI')
  await assertLabOnly(page)
  await page.locator('.world select').selectOption('Moon')
  await snap('guide-moon')
  assert.match(await page.locator('.world code').textContent(), /1\.62/)
  // Exercise the cached worker for freely composed geometry.
  await btn('New drawing')
  await btn('Open marble sketch')
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  await btn('Run experiment')
  await btn('Pause')
  await assertLabOnly(page)
  await btn('Equations')
  await page.locator('.katex').first().waitFor()
  await page.context().setOffline(false)
  assert.deepEqual(posts, [])
  assert.deepEqual(errors, [])
  console.log(
    'PASS model-free drawing, rough ramp, custom gravity, equations, graphs, offline page reload, Moon gravity and ten-body worker on ' +
      origin,
  )
} catch (e) {
  await snap('guide-error')
  throw e
} finally {
  await browser.close()
}
