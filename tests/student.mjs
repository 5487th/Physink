// Browser integration using the isolated, no-network development fixture only.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { resultOf, boot, origin } from './driver.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
if (!origin.endsWith(':4318')) throw Error('Use the isolated test server')
const state = () =>
  fetch(origin + '/api/status')
    .then((r) => r.json())
    .catch(() => null)
assert.equal(await state(), null, 'Finish the previous QA session first')
const switching = process.argv.includes('switch')
const api = fork('server/index.ts', [], {
  execArgv: ['--import', pathToFileURL(resolve('tests/student-fixture.mjs')).href],
  cwd: process.env.PHYSINK_TEST_LITE || process.cwd(),
  silent: true,
  windowsHide: true,
  env: {
    ...process.env,
    PHYSINK_DISABLE_LOCAL_AI: switching ? '0' : '1',
    PHYSINK_QA_SWITCH: switching ? '1' : '0',
  },
})
const events = [],
  logs = []
api.on('message', (d) => events.push(d))
for (const stream of [api.stdout, api.stderr]) stream.on('data', (d) => logs.push(d.toString()))
async function until(check) {
  for (let i = 0; i < 120; i++) {
    if (await check()) return
    await delay(120)
  }
  throw Error('Unmet condition in isolated contract test')
}
let task
try {
  await until(async () => (await state())?.student)
  assert.equal((await state()).installed, switching)
  const secret = events.find((d) => d.sentinel)?.sentinel
  assert.ok(secret)
  task = await boot()
  const { page, btn, go, errors, getfile, roughRamp } = task
  const captured = []
  page.on('console', (msg) => logs.push(msg.text()))
  page.on('request', (req) => {
    if (!req.url().endsWith('/api/connect')) captured.push(req.postData() || '')
    captured.push(req.url(), JSON.stringify(req.headers()))
  })
  page.on('response', (res) => {
    if (res.url().startsWith(origin + '/api/'))
      res
        .text()
        .then((text) => captured.push(text))
        .catch(() => {})
  })
  if (!switching) {
    const local = await fetch(origin + '/api/connect', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json', 'X-Physink-Provider': 'local' },
      body: '{}',
    })
    assert.equal(local.status, 503)
  }
  await go()
  assert.equal(await page.getByRole('button', { name: 'Local AI',exact:true }).count(), 1)
  await btn('Cloud AI')
  const key = page.locator('#club-key')
  assert.equal(await key.getAttribute('type'), 'password')
  await btn('Show key')
  assert.equal(await key.getAttribute('type'), 'text')
  await btn('Hide key')
  await btn('Connect and continue')
  await page.getByRole('alert').filter({ hasText: 'Enter your personal key' }).waitFor()
  assert.equal(events.length, 1)
  await key.fill('sk-hc-v1-' + randomUUID())
  await key.press('Enter')
  await page.getByRole('alert').filter({ hasText: 'Invalid or revoked' }).waitFor()
  assert.equal(await key.inputValue(), '')
  await btn('Language')
  await key.fill('sk-hc-v1-' + randomUUID())
  await key.press('Enter')
  await page.getByRole('alert').filter({ hasText: 'ቁልፉ' }).waitFor()
  await page.locator('.welcome header button').first().click()
  assert.equal(await key.inputValue(), '')
  await key.fill(secret)
  await btn('Test connection')
  await page.getByText(/Connection test passed/).waitFor()
  assert.equal(events.filter((e)=>e.run).length,0)
  await btn('Use this engine')
  await page.locator('.pad canvas').first().waitFor()
  assert.ok(events.some((e) => e.checked) && events.some((e) => e.catalogue))
  assert.equal(events.filter((e) => e.run).length, 0)
  assert.equal((await state()).clubReady, false)
  const peer = await page.context().newPage()
  await peer.goto(origin + '/')
  await btn('Cloud AI',peer)
  assert.equal(
    await peer.evaluate(() =>
      fetch('/api/status')
        .then((r) => r.json())
        .then((v) => v.clubReady),
    ),
    false,
  )
  await peer.locator('#club-key').waitFor()
  await peer.close()
  const cookies = (await page.context().cookies()).filter((c) => c.name.startsWith('physink_'))
  assert.ok(cookies.length === 1 && cookies[0].httpOnly && cookies[0].sameSite === 'Strict')
  captured.push(JSON.stringify(cookies))
  await roughRamp()
  await page.locator('.engine-status').click()
  for (const model of ['qwen/qwen3-vl-8b-instruct','qwen/qwen3-vl-30b-a3b-instruct']){
    await btn('Change model')
    await page.locator('.engine-model select').selectOption(model)
    const changed=page.waitForResponse(r=>r.url().endsWith('/api/change-model'))
    await btn('Use model')
    assert.equal((await (await changed).json()).remoteModel,model)
    await page.locator('.engine-summary small').filter({hasText:model}).waitFor()
  }
  await btn('Done')
  assert.equal(events.filter((e) => e.run).length, 0)
  await btn('Simulate')
  await page.locator('.build-layout').waitFor()
  assert.ok(events.some((e) => e.image && e.vectors))
  if (switching) {
    await btn('Run experiment')
    await btn('Pause')
    await btn('Draw view')
    await btn('Simulate')
    await page.locator('.build-layout').waitFor()
    assert.equal(events.filter((e) => e.run).length, 1)
    await btn('Cancel')
    await btn('Settings')
    await btn('Switch provider')
    await btn('Local AI')
    await page.getByRole('button', { name: 'Local AI', exact: true }).waitFor()
    assert.equal(await page.locator('.provider-picker .chosen').textContent(), 'Local AI')
    assert.ok(!(await page.context().cookies()).some((c) => c.name.startsWith('physink_')))
    await btn('Connect')
    await page.locator('dialog').waitFor({ state: 'hidden', timeout: 125000 })
    assert.equal((await state()).ready, true)
    const response = page.waitForResponse((r) => r.url().endsWith('/api/interpret'), { timeout: 130000 })
    await page.locator('.reread button').click()
    const reading = await resultOf(response)
    assert.equal(reading.kind, 'ramp')
    await page.locator('.build-layout').waitFor()
    assert.ok(events.some((e) => e.local))
    assert.equal(events.filter((e) => e.run).length, 1)
    await btn('Cancel')
    await btn('Settings')
    await btn('Switch provider')
    await btn('Cloud AI')
    await key.waitFor()
    assert.equal(await key.inputValue(), '')
    assert.equal((await state()).ready, false)
    await key.fill(secret)
    await btn('Connect')
    await page.locator('dialog').waitFor({ state: 'hidden' })
    assert.equal(events.filter((e) => e.run).length, 1)
    await page.locator('.reread button').click()
    await page.locator('.build-layout').waitFor()
    assert.equal(events.filter((e) => e.run).length, 2)
    console.log(
      'PASS same rough sketch, fixture online → live Qwen → fixture online, no credential transfer or automatic submission',
    )
  }
  await btn('AI layout')
  assert.equal(await page.locator('.body-key button').count(), 2)
  await btn('Run experiment')
  await btn('Pause')
  await btn('Tutor')
  await page.locator('.tutor textarea').fill('How should I read a velocity graph?')
  await page.locator('.tutor textarea').press('Enter')
  await page.getByText('Development fixture for a question about the velocity graph.').waitFor()
  await btn('Export')
  await getfile('Experiment · JSON', 'student-contract.json')
  const file = readFileSync('qa/student-contract.json', 'utf8')
  const p = JSON.parse(file).project
  assert.equal(p.source, 'Online AI')
  assert.ok(p.assembly.parts.some((o) => o.mass === 5))
  assert.ok(p.marks.length > 0)
  const sphere = p.assembly.parts.find(o => o.mass === 5)
  const token = 'B' + (p.assembly.parts.indexOf(sphere) + 1)
  const cmd = page.locator('.command textarea')
  const edit = async (request) => {
    await cmd.fill(request)
    await cmd.press('Enter')
    await page.locator('dialog .edit-review').waitFor()
    await btn('Apply changes')
  }
  const first = 'Set @' + token + ' mass to 7 kg'
  await edit(first)
  await edit('Now double its mass')
  const calls = events.filter(x => x.edit)
  assert.equal(calls.length, 2)
  assert.ok(calls.every(e => !e.hasImage && e.context.bodies.length === 2))
  assert.deepEqual(calls[0].context.mentioned, [token])
  assert.ok(calls[0].context.bodies.every(b => Number.isFinite(b.measured?.y)))
  const tutorTurn='How should I read a velocity graph? → Development fixture for a question about the velocity graph.'
  assert.deepEqual(calls[0].context.history,[tutorTurn])
  assert.deepEqual(calls[1].context.history, [tutorTurn,first])
  assert.deepEqual(calls[1].context.selected, [token])
  assert.deepEqual(calls[1].context.lastEdited, [token])
  assert.equal(calls[1].context.bodies.find(b=>b.id===token).mass,7)
  await btn('Export')
  await getfile('Experiment · JSON', 'student-edits.json')
  const after = readFileSync('qa/student-edits.json', 'utf8')
  captured.push(after)
  assert.equal(after.includes(tutorTurn),false)
  assert.equal(after.includes('Development fixture for a question'),false)
  const result=JSON.parse(after).project
  assert.equal(result.assembly.parts.find(b=>b.id===sphere.id).mass,14)
  assert.deepEqual(result.assembly.parts.filter(b=>b.id!==sphere.id),p.assembly.parts.filter(b=>b.id!==sphere.id))
  await btn('Undo')
  await cmd.fill('Set @' + token + ' mass to 8 development malformed')
  await cmd.press('Enter')
  await page.locator('.cmd-alert').waitFor()
  await cmd.press('Escape')
  await btn('New drawing')
  await btn('Open marble sketch')
  const prompt = page.locator('.prompt textarea')
  const before = events.filter((e) => e.run).length
  await prompt.fill('development cancel')
  await btn('Simulate')
  await until(() => events.filter((e) => e.run).length > before)
  await btn('Cancel')
  await until(() => events.some((e) => e.cancelled))
  for (const [action, pattern] of [
    ['quota', /allowance/],
    ['failure', /reach Hack Club/],
    ['malformed', /incomplete/],
    ['expiry', /Invalid or revoked/],
  ]) {
    await prompt.fill('development ' + action)
    await btn('Simulate')
    await page.locator('dialog .error').filter({ hasText: pattern }).waitFor()
    assert.equal(await page.locator('.body-key button').count(), 10)
    await btn('Cancel')
  }
  await btn('Settings')
  await key.waitFor()
  await key.fill(secret)
  await btn('Connect', page.locator('dialog'))
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await btn('Settings')
  await btn('Disconnect')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.ok(!(await page.context().cookies()).some((c) => c.name.startsWith('physink_')))
  const stored = await page.evaluate(async () => {
    const req = indexedDB.open('physink')
    const db = await new Promise((resolve) => (req.onsuccess = () => resolve(req.result)))
    const read = db.transaction('projects').objectStore('projects').getAll()
    const rows = await new Promise((resolve) => (read.onsuccess = () => resolve(read.result)))
    return JSON.stringify([
      rows,
      localStorage,
      sessionStorage,
      document.cookie,
      document.documentElement.outerHTML,
    ])
  })
  assert.ok(![file, stored, ...logs, ...captured].some((s) => s.includes(secret)))
  assert.ok(
    errors.every((e) => /401|402|422|503/.test(e)),
    'Unexpected browser error',
  )
  assert.equal((await state()).ready, false)
  console.log(
    'PASS online development fixtures only. Verified masked input, tab isolation, diagram and vector input, editable scene, tutor, quota, cancellation, expiry, offline trace and private exports.',
  )
} finally {
  await task?.browser.close()
  if (switching && api.exitCode === null)
    await fetch(origin + '/api/disconnect', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{}',
    }).catch(() => {})
  if (api.exitCode === null) {
    const end = once(api, 'exit')
    api.kill()
    await end
  }
}
