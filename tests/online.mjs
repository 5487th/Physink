import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { boot, origin } from './driver.mjs'
if (!origin.endsWith(':4318')) throw Error('Use the isolated development server.')
const status = () =>
  fetch(origin + '/api/status')
    .then((r) => r.json())
    .catch(() => null)
assert.equal(await status(), null, 'Finish the other QA run first')
const api = fork('server/index.ts', [], {
  execArgv: ['--import', './tests/online-fixture.mjs'],
  windowsHide: true,
  silent: true,
})
const messages = [],
  logs = []
api.on('message', (data) => messages.push(data))
for (const stream of [api.stdout, api.stderr]) stream.on('data', (s) => logs.push(s.toString()))
let task
try {
  for (let i = 0; i < 80 && !(await status())?.school; i++) await delay(200)
  assert.ok((await status())?.school)
  const sentinel = messages.find((m) => m.sentinel)?.sentinel
  assert.ok(sentinel)
  task = await boot()
  const { page, go, btn, snap, getfile, errors } = task
  const raw = async (op, body) =>
    fetch(origin + '/api/' + op, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'X-Physink-Provider': 'school' },
      body: JSON.stringify(body),
    })
  assert.equal((await raw('interpret', {})).status, 403)
  await go()
  await page.getByRole('button', { name: 'Connect and continue' }).waitFor()
  assert.equal(await page.locator('.provider-picker .chosen').textContent(), 'Cloud AI')
  await snap('online-fixture-welcome')
  await btn('Local AI')
  await page.getByRole('button', { name: 'Connect and continue' }).waitFor()
  await btn('Cloud AI')
  await btn('Connect and continue')
  await page.locator('.pad canvas').first().waitFor()
  assert.equal((await raw('interpret', {})).status, 403)
  await page.locator('.prompt textarea').fill('A mechanics diagram for the development fixture')
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  assert.equal(await page.locator('.body-key button').count(), 3)
  await btn('Run experiment')
  await btn('Pause')
  await page.getByLabel('Selected object').selectOption('o2')
  assert.equal(await page.getByLabel('Mass', { exact: true }).inputValue(), '4')
  await btn('Tutor')
  await page.locator('.tutor textarea').fill('How should I read the velocity graph?')
  await page.locator('.tutor textarea').press('Enter')
  await page.getByText('Development fixture for the online tutor contract.').waitFor()
  await page.locator('.tutor textarea').fill('Double the mass')
  await page.locator('.tutor textarea').press('Enter')
  await page.locator('.exchange .btn').last().click()
  await btn('Properties')
  assert.equal(await page.getByLabel('Mass', { exact: true }).inputValue(), '8')
  await btn('Export')
  await getfile('Experiment · JSON', 'online-contract.json')
  const file = readFileSync('qa/online-contract.json', 'utf8')
  const project = JSON.parse(file).project
  assert.equal(project.assembly.parts[0].mass, 2)
  assert.equal(project.assembly.parts[1].mass, 8)
  assert.equal(project.source, 'Online AI')
  await btn('New drawing')
  await btn('Open marble sketch')
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  await btn('AI layout')
  assert.equal(await page.locator('.body-key button').count(), 3)
  await btn('Traced outlines')
  assert.equal(await page.locator('.body-key button').count(), 10)
  await btn('Cancel')
  await page.locator('.prompt textarea').fill('test quota')
  await btn('Simulate')
  await page.locator('dialog .error').filter({ hasText: /quota/ }).waitFor()
  assert.equal(await page.locator('.body-key button').count(), 10)
  await btn('Cancel')
  await page.locator('.prompt textarea').fill('test failure')
  await btn('Simulate')
  await page
    .locator('dialog .error')
    .filter({ hasText: /reach online AI/ })
    .waitFor()
  await btn('Cancel')
  await btn('Settings')
  await btn('Switch provider')
  await btn('Local AI')
  await page.getByRole('button', { name: 'Local AI', exact: true }).waitFor()
  assert.equal(await page.locator('.provider-picker .chosen').textContent(), 'Local AI')
  assert.equal(await page.locator('.prompt, .command, .tutor').count(), 0)
  await btn('Cloud AI')
  await btn('Connect')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.prompt textarea').inputValue(), 'test failure')
  await btn('Settings')
  await btn('Disconnect')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  const stored = await page.evaluate(async () => {
    const req = indexedDB.open('physink')
    const db = await new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result)
    })
    const read = db.transaction('projects').objectStore('projects').getAll()
    const rows = await new Promise((resolve) => {
      read.onsuccess = () => resolve(read.result)
    })
    return JSON.stringify([rows, localStorage, sessionStorage, document.cookie, document.body.innerText])
  })
  assert.ok(![file, stored, ...logs].some((s) => s.includes(sentinel)))
  assert.ok(messages.some((m) => m.image))
  assert.ok(
    errors.every((s) => s.includes('429') || s.includes('503')),
    JSON.stringify(errors),
  )
  console.log(
    'PASS development fixtures only. Consent-gated provider, session isolation, tutor target, fallback, quota, image transport and credential checks',
  )
} catch (err) {
  await task?.snap('online-contract-error')
  throw err
} finally {
  await task?.browser.close()
  if (api.exitCode === null) {
    const done = once(api, 'exit')
    api.kill()
    await done
  }
}
