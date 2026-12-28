import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createProviders } from '../server/providers.ts'
import { cloudIds, isRemote, type Remote } from '../src/providers.ts'
import { readEvents } from '../server/stream.ts'
import { Failure } from '../server/engine.ts'

const signal = new AbortController().signal
const token = randomUUID()
const invalid = (e: unknown) => e instanceof Failure && e.code === 422 && !e.message.includes(token)
const event = (v: unknown) => 'data: ' + (typeof v === 'string' ? v : JSON.stringify(v)) + '\r\n\r\n'
const events = (items: unknown[]) => {
  const data = new TextEncoder().encode(items.map(event).join(''))
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < data.length; i += 7) c.enqueue(data.slice(i, i + 7))
        c.close()
      },
    }),
    { headers: { 'content-type': 'text/event-stream; charset=utf-8' } },
  )
}

test('only original services can connect and retired IDs never send a request', async () => {
  const registry = createProviders({}, async () => {
    throw new Error('No network allowed')
  })
  assert.deepEqual(cloudIds, ['club', 'school'])
  assert.deepEqual(Object.keys(registry.providers), ['club', 'school'])
  assert.equal(registry.providers.club?.available, true)
  assert.equal(registry.providers.school?.available, false)
  for (const id of ['openai', 'grok', 'gemini', 'anthropic', 'openrouter', 'groq', 'compatible']) {
    assert.equal(isRemote(id), false)
    await assert.rejects(
      registry.open(id as Remote, {}, signal),
      (e: unknown) => e instanceof Failure && e.code === 403,
    )
  }
})
test('partial, over-limit, secret-bearing and interrupted streams are rejected', async () => {
  for (const list of [
    [{ choices: [{ delta: { content: 'incomplete' } }] }],
    [{ choices: [{ delta: { content: 'incomplete' }, finish_reason: 'length' }] }, '[DONE]'],
    [{ choices: [{ delta: { content: token }, finish_reason: 'stop' }] }, '[DONE]'],
    [{ type: 'message_stop' }],
  ]) {
    await assert.rejects(readEvents(events(list), 4096, token), invalid)
  }
  await assert.rejects(readEvents(events(['[DONE]']), 2, token), invalid)
})
