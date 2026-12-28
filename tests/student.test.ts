// Controlled provider fixtures. No network or real API credentials.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Request as ExpressRequest, Response as ExpressResponse } from 'express'
import { studentEngine, selectModel } from '../server/student.ts'
import { createSessions } from '../server/sessions.ts'
import { Failure } from '../server/engine.ts'
import { calculate } from '../src/guide.ts'
import { make, tutorSchema } from '../src/schema.ts'
import { applyChanges } from '../src/commands.ts'
const id = 'qwen/qwen3-vl-30b-a3b-instruct'
const entry = {
  id,
  architecture: { input_modalities: ['image', 'text'], output_modalities: ['text'] },
  supported_parameters: ['structured_outputs', 'response_format'],
}
const key = 'sk-hc-v1-' + randomUUID()
const controller = new AbortController()
const safeFailure = (code: number) => (e: unknown) =>
  e instanceof Failure && e.code === code && !e.message.includes(key)
const stats = () => Response.json({ totalRequests: 0, totalTokens: 0 })
test('student connection chooses a recognized model with image and structured output support', () => {
  assert.equal(selectModel({ data: [{ id: 'other' }, null, entry] }), id)
  for (const raw of [
    null,
    { object: [] },
    { data: [] },
    ...[
      { ...entry, id: 'unknown' },
      { ...entry, architecture: { ...entry.architecture, input_modalities: ['text'] } },
      { ...entry, supported_parameters: ['tools'] },
    ].map((v) => ({ data: [v] })),
  ])
    assert.throws(() => selectModel(raw), safeFailure(422))
})
test('reject missing, unsupported and malformed connections before sending anything', async () => {
  let calls = 0
  for (const input of [
    {},
    null,
    { key, url: 'foo' },
    { key: 'invalid' },
    { key: key + '\nWrong data' },
    { key: key.repeat(10) },
  ]) {
    await assert.rejects(
      studentEngine(input, controller.signal, async () => {
        calls++
        return stats()
      }),
      safeFailure(400),
    )
  }
  assert.equal(calls, 0)
})
test('student requests use fixed origins, filtered authorization, an actual image part and a JSON schema', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  const send: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return calls.length === 1
      ? stats()
      : calls.length === 2
        ? Response.json({ data: [entry] })
        : Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] })
  }
  const conn = await studentEngine({ key }, controller.signal, send)
  assert.equal(calls.length, 2)
  assert.equal(conn.model, id)
  assert.ok(!JSON.stringify(conn).includes(key))
  const img = 'data:image/jpeg;base64,YQ=='
  assert.deepEqual(
    await conn.complete('prompt', 'question', img, { type: 'object' }, controller.signal),
    { ok: true },
  )
  assert.deepEqual(
    calls.map((v) => v.url),
    ['stats', 'models', 'chat/completions'].map((path) => 'https://ai.hackclub.com/proxy/v1/' + path),
  )
  for (const { url, init } of calls) {
    assert.equal(init?.redirect, 'error')
    assert.equal(init?.cache, 'no-store')
    assert.ok(
      new Headers(init?.headers).get('Authorization') ===
        (url.endsWith('/models') ? null : 'Bearer ' + key),
    )
    assert.ok(!String(init?.body).includes(key))
    if (url.endsWith('completions')) {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.model, id)
      assert.equal(body.messages[1].content[1].image_url.url, img)
      assert.equal(body.response_format.json_schema.strict, true)
    } else assert.equal(init?.body, undefined)
  }
  await assert.rejects(conn.complete('prompt', key, undefined, {}, controller.signal), safeFailure(400))
  assert.equal(calls.length, 3)
})
test('credentials and remote error detail never cross back to clients', async () => {
  for (const code of [400, 401, 402, 403, 404, 413, 422, 429, 500, 503]) {
    await assert.rejects(
      studentEngine({ key }, controller.signal, async () =>
        Response.json({ error: key }, { status: code }),
      ),
      safeFailure(code >= 500 ? 503 : code),
    )
  }
  for (const body of [{}, { totalRequests: -5 }, { totalRequests: 0, unexpected: key }]) {
    await assert.rejects(
      studentEngine({ key }, controller.signal, async () => Response.json(body)),
      safeFailure(422),
    )
  }
  await assert.rejects(
    studentEngine({ key }, controller.signal, async () => {
      throw Error(key)
    }),
    safeFailure(503),
  )
  const abort = new AbortController()
  abort.abort()
  await assert.rejects(
    studentEngine({ key }, abort.signal, async () => {
      throw abort.signal.reason
    }),
    safeFailure(408),
  )
})
test('refuse partial, malformed, oversized or sensitive provider responses', async () => {
  for (const reply of [
    null,
    { choices: [] },
    { choices: [{ finish_reason: 'length', message: { content: '{}' } }] },
    { choices: [{ message: { content: '{"answer":' } }] },
    { choices: [{ message: { content: key } }] },
    { choices: [{ message: { content: 'a'.repeat(500000) } }] },
  ]) {
    const client = await studentEngine({ key }, controller.signal, async (url) =>
      String(url).endsWith('stats')
        ? stats()
        : String(url).endsWith('models')
          ? Response.json({ data: [entry] })
          : Response.json(reply),
    )
    await assert.rejects(
      client.complete('system', 'user', undefined, {}, controller.signal),
      safeFailure(422),
    )
  }
})
test('a tab and matching HttpOnly ticket are both required, idle polling cannot keep a key alive', async () => {
  let now = 0
  const s = createSessions(() => now),
    tab = randomUUID()
  const req = (id = tab, cookie = '') =>
    ({ get: () => id, headers: { cookie } }) as unknown as ExpressRequest
  let cookie = ''
  const res = {
    cookie: (name: string, value: string, o: { httpOnly: boolean; sameSite: string; path: string }) => {
      assert.ok(o.httpOnly && o.sameSite === 'strict' && o.path === '/api')
      cookie = name + '=' + value
    },
    clearCookie: () => {
      cookie = ''
    },
  } as unknown as ExpressResponse
  let invoked = 0
  const connection = {
    kind: 'club' as const,
    model: id,
    complete: async () => {
      invoked++
    },
  }
  s.connect(req(), res, connection)
  const mine = req(tab, cookie)
  assert.ok(s.describe(mine).clubReady)
  for (const other of [req(), req(randomUUID(), cookie), req(tab, 'broken')]) {
    assert.equal(s.describe(other).clubReady, false)
    await assert.rejects(
      s.withSession(other, res, 'club', controller.signal, async () => {
        invoked++
      }),
      safeFailure(403),
    )
  }
  await assert.rejects(
    s.withSession(mine, res, 'school', controller.signal, async () => {
      invoked++
    }),
    safeFailure(403),
  )
  assert.equal(invoked, 0)
  now = 14 * 60000
  assert.ok(s.describe(mine).clubReady)
  now = 15 * 60000
  assert.equal(s.describe(mine).clubReady, false)
  s.connect(req(), res, connection)
  const current = req(tab, cookie)
  assert.equal(s.describe(mine).clubReady, false)
  const active = s.withSession(
    current,
    res,
    'club',
    controller.signal,
    async (_fn, signal) =>
      new Promise((resolve) => signal.addEventListener('abort', () => resolve(false))),
  )
  await assert.rejects(
    s.withSession(current, res, 'club', controller.signal, async () => {}),
    safeFailure(429),
  )
  s.disconnect(current, res)
  await assert.rejects(active)
  assert.ok(!cookie)
  assert.equal(s.describe(current).clubReady, false)
})
test('the model-free lab guide calculates a proposal, waits for apply and declines open questions', () => {
  const input = {
    a: make('projectile'),
    time: 0,
    am: false,
    focus: 0,
    question: 'Make gravity half as strong',
  }
  const proposal = calculate(input)!
  assert.equal(proposal.calculated, true)
  assert.equal(input.a.p.g, 9.81)
  assert.equal(applyChanges(input.a, proposal.changes).p.g, 4.905)
  assert.match(proposal.answer, /9.81 → 4.905/)
  assert.match(calculate({ ...input, question: 'Show measurements' })!.answer, /K \+ U/)
  assert.match(calculate({ ...input, question: 'What would happen on the Moon?' })!.answer, /1.62/)
  assert.ok(tutorSchema.safeParse({ answer: proposal.answer, changes: proposal.changes }).success)
  assert.equal(
    calculate({ ...input, question: 'What if I double the mass?' })?.changes[0]?.value,
    2 * input.a.p.m,
  )
  assert.equal(calculate({ ...input, question: 'Set gravity to 250' }), undefined)
  assert.equal(calculate({ ...input, question: 'What did Galileo think?' }), undefined)
  assert.equal(calculate({ ...input, am: true, question: 'ስበትን ግማሽ አድርግ' })?.changes[0]?.value, 4.905)
})
