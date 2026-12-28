import { boot, origin } from './driver.mjs'
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
const { page, browser, btn, go, errors, snap } = await boot()
const status = async () => fetch(origin + '/api/status').then((r) => r.json())
const post = async (op, data = {}) =>
  fetch(origin + '/api/' + op, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await delay(200)
  }
  throw Error('State timeout')
}
try {
  await go()
  assert.equal(await page.locator('.provider-picker .chosen').textContent(), 'Local AI')
  assert.equal((await status()).ready, false)
  await btn('Local AI')
  await snap('on-device-welcome')
  await btn('Connect and continue')
  await btn('Cancel')
  await until(async () => !(await status()).busy)
  await btn('Explore without AI')
  await btn('Settings')
  await btn('Connect')
  await page.locator('dialog').waitFor({ state: 'hidden', timeout: 125000 })
  assert.ok((await status()).ready)
  await btn('New drawing')
  await page.locator('.prompt textarea').fill('A bouncing mass on a horizontal spring')
  await btn('Simulate')
  await until(async () => (await status()).busy)
  const parallel = await post('interpret', { prompt: 'free fall', vectors: '', am: false })
  assert.equal(parallel.status, 429)
  await btn('Cancel')
  await until(async () => !(await status()).busy)
  assert.equal(await page.locator('dialog').count(), 0)
  await btn('Settings')
  await snap('on-device-settings')
  await btn('Switch provider')
  await btn('Cloud AI')
  await page.locator('#club-key').waitFor()
  assert.equal((await status()).ready, false)
  assert.equal(await page.locator('.prompt, .command, .tutor').count(), 0)
  // The machine may have no internet while its own loopback server is reachable.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    window.dispatchEvent(new Event('offline'))
  })
  await page.locator('.backend-alert').waitFor()
  await btn('Local AI')
  await btn('Connect')
  await page.locator('dialog').waitFor({ state: 'hidden', timeout: 125000 })
  assert.ok((await status()).ready)
  await page.locator('.engine-status.online').waitFor()
  assert.equal(await page.locator('.prompt textarea').inputValue(), 'A bouncing mass on a horizontal spring')
  await btn('Settings')
  await btn('Disconnect')
  await until(async () => !(await status()).ready)
  assert.equal((await post('interpret', { prompt: 'free fall', vectors: '', am: false })).status, 503)
  assert.equal((await post('tutor', { question: 'bad', script: 'x' })).status, 400)
  assert.equal(
    (
      await post('interpret', {
        prompt: 'long',
        vectors: '',
        image: 'https://example.invalid',
        am: false,
      })
    ).status,
    400,
  )
  assert.equal((await post('unknown')).status, 404)
  assert.deepEqual(errors, [])
  console.log(
    'PASS cancellation, reconnect, busy response, malformed request, external image rejection, switching with retained drawing, no-internet hint, disconnect and stopped model',
  )
} catch (err) {
  await snap('connection-error')
  throw err
} finally {
  await post('disconnect')
  await browser.close()
}
