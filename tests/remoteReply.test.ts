import { test } from 'node:test'
import assert from 'node:assert/strict'
import { remoteReply } from '../server/remoteReply.ts'
import { schoolEngine } from '../server/school.ts'

test('cap streamed AI provider replies at the byte limit, closing incomplete responses', async () => {
  const key = crypto.randomUUID()
  const reader = (size: number) => {
    let cancelled = false
    const stream = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(1024))
      },
      cancel() {
        cancelled = true
      },
    })
    const response = new Response(stream, { headers: size ? { 'content-length': String(size) } : {} })
    return { response, cancelled: () => cancelled }
  }
  for (const length of [4096, 0]) {
    const { response, cancelled } = reader(length)
    await assert.rejects(() => remoteReply(response, 2048, key), { code: 422 })
    assert.ok(cancelled())
  }
  const valid = JSON.stringify({ question: 'ስበት' })
  assert.deepEqual(await remoteReply(new Response(valid), 300, key), JSON.parse(valid))
  await assert.rejects(() => remoteReply(new Response(valid), valid.length, key), { code: 422 })
  const escaped = JSON.stringify({ detail: key }).replaceAll('-', '\\u002d')
  await assert.rejects(() => remoteReply(new Response(escaped), 512, key), { code: 422 })
})

test('school replies with missing fields or a truncated finish reason are rejected and accidental key reuse is stopped before sending', async () => {
  const key = crypto.randomUUID()
  const signal = new AbortController().signal
  let sent = 0
  const provider = schoolEngine(
    {
      PHYSINK_SCHOOL_TOKEN: key,
      PHYSINK_SCHOOL_ACCESS: 'approved-free-mode',
      PHYSINK_GUARDIAN_CONSENT: 'verified',
    },
    async () => {
      sent++
      return Response.json({ choices: [{ finish_reason: 'length', message: { content: '{}' } }] })
    },
  )
  await assert.rejects(() => provider.complete('system', key, undefined, {}, signal), { code: 400 })
  assert.equal(sent, 0)
  await assert.rejects(() => provider.complete('system', 'example', undefined, {}, signal), {
    code: 422,
  })
  await assert.rejects(() => provider.verify(signal), { code: 503 })
  assert.equal(sent, 2)
})
