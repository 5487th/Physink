import { readFileSync } from 'node:fs'
import { origin } from './driver.mjs'
import { make } from '../src/schema.ts'
import { assemble } from '../src/compose.ts'
import assert from 'node:assert/strict'
async function post(op, body = {}) {
  const start = Date.now()
  const r = await fetch(origin + '/api/' + op, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const out = await r.json()
  console.log(op, r.status, (Date.now() - start) / 1000, JSON.stringify(out).slice(0, 1200))
  return out
}
try {
  assert.equal((await post('connect')).ready, true)
  const prompt =
    'Two balls and a wooden block above a 30 degree ramp, with a flat platform below. Label the first ball 5 kg.'
  const info = await post('interpret', { prompt, vectors: '', am: false })
  const note = await post('interpret', {
    prompt: '',
    vectors: 'image',
    am: false,
    image: 'data:image/png;base64,' + readFileSync('docs/Notebook ramp.png').toString('base64'),
  })
  assert.ok(note.design?.length >= 2)
  assert.ok(info.design?.length >= 4)
  const source = { ...make('ramp'), instructions: prompt }
  const a = assemble(source, [], info).scene.assembly
  assert.deepEqual(
    a.parts.map((p) => p.shape),
    ['disk', 'disk', 'box', 'polygon', 'box'],
  )
  assert.equal(a.parts[0].mass, 5)
  console.log('PASS measured AI labels and five-body count after explicit noun reconciliation')
} finally {
  await post('disconnect')
}
