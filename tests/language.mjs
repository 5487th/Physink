import { reconcile } from '../src/recognition.ts'
import { make } from '../src/schema.ts'
import { readingSchema } from '../src/schema.ts'
import { strict as assert } from 'node:assert'
const origin = process.env.PHYSINK_QA === '1' ? 'http://127.0.0.1:4318' : 'http://127.0.0.1:4317'
async function call(op, body = {}) {
  const r = await fetch(origin + '/api/' + op, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await r.json()
  console.log(op, r.status, JSON.stringify(data).slice(0, 600))
  return data
}
try {
  await call('connect')
  for (const prompt of [
    'Launch a football at 20 m/s and 35 degrees on Mars.',
    'Drop a 2 kg ball from a height of 15 m.',
    'Two carts collide head on. The first mass is 4 kg and the second mass is 2 kg.',
  ]) {
    const raw = await call('interpret', { prompt, vectors: '', am: false })
    const checked = reconcile({ ...make('ramp'), instructions: prompt }, readingSchema.parse(raw))
    assert.equal(
      checked.kind,
      prompt.startsWith('Drop') ? 'fall' : prompt.startsWith('Two') ? 'collision' : 'projectile',
    )
  }
  const { kind, p, rolling } = make('projectile'),
    a = { kind, p, rolling },
    b = { ...a, p: { ...p, g: 1.62 } }
  const result = await call('tutor', {
    a,
    b,
    question: 'Why do A and B differ?',
    history: '',
    time: 0.8,
    am: false,
  })
  assert.equal(result.calculated, true)
  assert.match(result.answer, /6\.06/)
  const am = await call('tutor', { a, question: 'ለምን ኳሱ ይወድቃል?', history: '', time: 0.8, am: true })
  assert.ok(/[\u1200-\u137f]/.test(am.answer))
  const invalid = await call('interpret', { vectors: '', prompt: '', am: false })
  assert.ok(invalid.error)
} finally {
  await call('disconnect')
}
