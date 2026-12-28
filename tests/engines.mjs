import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { boot, resultOf } from './driver.mjs'

// Exercise the production selector without cloud calls or any installer actions.
const { page, go, btn, snap, browser, oval, drag, errors, getfile } = await boot()
const writes = []
page.on('request', (r) => {
  if (r.method() === 'POST') writes.push([new URL(r.url()).pathname, r.headers()['x-physink-provider']])
})
try {
  await page.route('**/api/status', (r) => r.fulfill({ json: { unavailable: true } }))
  await go()
  const cloud = page.locator('.cloud-choices button')
  assert.equal(await cloud.count(), 0)
  await page.locator('.backend-alert').filter({ hasText: 'Start Physink.bat' }).waitFor()
  assert.equal(await page.locator('#club-key').isDisabled(), true)
  await snap('selector-unavailable')
  await page.unroute('**/api/status')
  await btn('Retry')
  await page.locator('.engine-summary strong').filter({ hasText: 'Local Qwen' }).waitFor()
  assert.equal(await page.locator('.provider-picker .chosen').textContent(), 'Local AI')
  await btn('Cloud AI')
  await page.locator('#club-key:enabled').waitFor()
  assert.equal(await cloud.count(), 0)
  assert.equal(await page.locator('.engine-summary strong').innerText(), 'Hack Club AI')
  assert.equal(await page.locator('.engine-model select option').count(), 2)
  assert.equal(await page.locator('.access-reason').count(), 0)
  await btn('Continue without AI')
  await btn('Start drawing')
  await page.locator('.pad canvas').first().waitFor()
  await drag([
    [260, 70],
    [360, 272],
  ])
  await oval(365, 281, 37)
  assert.equal(await page.locator('.engine-status, .command').count(),0)
  await btn('Settings')
  await snap('selector-studio')
  await btn('Local AI')
  assert.equal(await page.getByRole('button', { name: 'Download and install' }).count(), 0)
  assert.deepEqual(writes, [])
  const response = page.waitForResponse((r) => r.url().endsWith('/api/connect'), { timeout: 125000 })
  await btn('Test connection')
  const data = await (await response).json()
  assert.equal(data.model?.inference, 'passed', data.error)
  assert.equal(data.ready, true)
  await page.locator('dialog .badge.ok').filter({ hasText: 'Connected' }).waitFor()
  await snap('selector-connected')
  await btn('Done')
  await page.locator('.engine-status.online').waitFor()
  assert.equal((await page.locator('.pad canvas').count()) > 0, true)
  console.log(
    'PASS backend outage, original provider set, retry, authorization, preserved drawing, real local inference check',
  )
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/interpret'), { timeout: 125000 })
  await btn('Simulate')
  const result = await answer
  const reading = await resultOf(result)
  assert.ok(result.ok() && reading.design?.length, reading.error || 'Expected a real scene')
  console.log(
    'LIVE local image interpretation',
    reading.kind,
    reading.design.map((g) => g.shape),
    result.headers()['content-type'],
  )
  await page.locator('.build-layout').waitFor()
  await btn('Run experiment')
  await btn('Pause')
  await btn('Export')
  await getfile('Experiment · JSON', 'engine-pendulum.json')
  const scene = JSON.parse(readFileSync('qa/engine-pendulum.json', 'utf8')).project.assembly
  assert.ok(
    scene.links.some((link) => ['rod', 'rope'].includes(link.type) && !link.a),
    'A swinging bob needs a pivot',
  )
  console.log(
    'Verified physical links',
    scene.links.map((link) => link.type),
  )
  await page.locator('.engine-status.online').click()
  await btn('Switch provider')
  await btn('Cloud AI')
  await page.locator('#club-key').waitFor()
  assert.equal(await page.locator('#club-key').inputValue(), '')
  await btn('Close')
  assert.ok(await page.getByRole('button', { name: 'Play', exact: true }).isVisible())
  assert.ok(writes.every(([path, provider]) => provider === 'local' && path !== '/api/model'))
  assert.deepEqual(errors, [])
  console.log('PASS Simulate, running, paused scene kept on disconnect, no cloud calls or installation')
} finally {
  await browser.close()
}
