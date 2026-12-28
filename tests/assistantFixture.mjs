// Browser tests that exercise AI-only controls must establish a connection.
// Use real deterministic solvers for the replies instead of calling an AI service.
import { localEdit } from '../src/offlineEdits.ts'
import { calculate } from '../src/guide.ts'
import { describedKind } from '../src/recognition.ts'
import assert from 'node:assert/strict'

export async function connectFixture(page) {
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  let ready = false
  // The offline worker also fetches /api/status. Route its requests as well
  // as those originating in the page so they share a single test session.
  await page.context().route('**/api/*', async (route) => {
    const r = route.request()
    const operation = new URL(r.url()).pathname.slice(5)
    const fulfill = (json) => route.fulfill({ json })
    if (operation === 'connect') ready = true
    if (operation === 'disconnect') ready = false
    if (['status', 'connect', 'disconnect'].includes(operation))
      return fulfill({ app: 'Physink', engineVersion: 3, installed: true, ready, student: true })
    assert.equal(r.headers()['x-physink-provider'], 'local')
    assert.ok(ready)
    const d = r.postDataJSON()
    if (operation === 'edit') return fulfill(localEdit(d) ?? { operations: [] })
    if (operation === 'tutor') return fulfill(calculate(d) ?? { answer: 'Fixture answer', changes: [] })
    if (operation === 'interpret')
      return fulfill({
        kind: describedKind(d.prompt || '') ?? 'ramp',
        measurements: [],
        confidence: 'medium',
        observation: 'Fixture reading',
        question: '',
      })
    throw Error('Unexpected fixture operation ' + operation)
  })
  const entry = await page.locator('.welcome').count()
  // Lite can legitimately report missing model files before the fixture
  // is attached. Refresh its status before opening the connection picker.
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/status')),
    page.evaluate(() => window.dispatchEvent(new Event('online'))),
  ])
  if (!entry) await button('Settings').click()
  await button('Local AI').click()
  await button(entry ? 'Connect and continue' : 'Connect').click()
  await page.locator('.engine-status.online').waitFor()
}
export async function localOnly(page) {
  // The Windows localhost server remains reachable when the WAN drops.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    window.dispatchEvent(new Event('offline'))
  })
}
export async function assertLabOnly(page) {
  assert.equal(await page.locator('.prompt, .command, .tutor, .engine-status, .sketch-demo').count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Tutor', exact: true }).count(), 0)
}
