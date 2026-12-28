import { test } from 'node:test'
import assert from 'node:assert/strict'
import { make } from '../src/schema.ts'
import { command, possible, applyChanges } from '../src/commands.ts'
import { reconcile } from '../src/recognition.ts'
import { part } from '../src/assembly.ts'
import { launch, motionMetrics, solve } from '../src/physics.ts'
test('horizontal motion at zero gravity does not stop on launch', () => {
  const run = solve(make('projectile', { g: 0, h: 0, v: 5, angle: 0 }))
  assert.equal(run.range, 450)
  assert.equal(run.flightTime, null)
})
test('natural language command rules and unsupported actions', () => {
  const s = make('projectile')
  assert.deepEqual(command('Make gravity half as strong', s), { key: 'g', value: 4.905 })
  assert.deepEqual(command('Set gravity to 4', s), { key: 'g', value: 4 })
  assert.deepEqual(command('ስበትን ግማሽ አድርግ', s), { key: 'g', value: 4.905 })
  assert.equal(command('What if I double the mass?', s), undefined)
  assert.equal(command('Set gravity to 9000', s), undefined)
  assert.equal(command('Set spring constant to 2', s), undefined)
})
test('conflicting vision classification gets low confidence', () => {
  const r = reconcile(make('ramp'), {
    kind: 'pulley',
    confidence: 'high',
    measurements: [],
    observation: 'A ball on a 23 degree incline',
    question: '',
  })
  assert.equal(r.kind, 'ramp')
  assert.equal(r.confidence, 'low')
})
test('long zero-g finite preview and exact last impact frame', () => {
  const s = solve(make('projectile', { g: 0, v: 8, angle: 40 }))
  assert.equal(s.duration, 90)
  assert.equal(s.flightTime, null)
  const a = solve(make('projectile', { g: 9.3, v: 7.4, angle: 29 }))
  assert.equal(a.frames.at(-1)?.t, a.duration)
  assert.ok(a.frames.at(-1)!.b[0].y < 1e-9)
})

test('What If uses the selected body even when a platform comes first or the second pulley mass rises', () => {
  const pulley = solve(make('pulley', { m: 4, m2: 1, l: 5, g: 10 }))
  assert.equal(motionMetrics(pulley, 0).maxHeight, 5)
  assert.ok(Math.abs(motionMetrics(pulley, 1).maxHeight - 10) < 1e-7)
  const setup = make('fall')
  setup.assembly = {
    parts: [part('fixed', { fixed: true, x: 6, y: 2, locked: true }), part('fall', { x: 2, y: 6 })],
    floor: true,
    links: [],
    duration: 2,
    pixelsPerMeter: 48,
  }
  const r = solve(setup)
  const stationary = motionMetrics(r, 0)
  assert.equal(stationary.maxHeight, 2)
  assert.equal(stationary.distance, 0)
  assert.equal(stationary.flightTime, null)
  assert.equal(motionMetrics(r, 1).maxHeight, 6)
  assert.ok(motionMetrics(r, 1).distance > 5)
  assert.deepEqual(possible(setup, 0), [])
  assert.equal(
    applyChanges(setup, [{ key: 'mu', value: 0.9 }], 0).assembly!.parts[0].friction,
    setup.assembly.parts[0].friction,
  )
})
test('very small drag converges to vacuum and very small gravity preserves the downward flight time', () => {
  const { p } = make('projectile', { h: 12, v: 11, m: 1, angle: 35, drag: 0, g: 9.81 })
  const exact = launch(p)
  for (const drag of [1e-15, 1e-14, 1e-12, 1e-10]) {
    const damped = launch({ ...p, drag })
    assert.ok(Math.abs(damped.land - exact.land) < 1e-7)
    assert.ok(Math.abs(damped.sample(0.8).y - exact.sample(0.8).y) < 1e-7)
  }
  assert.ok(Math.abs(launch({ ...p, g: 1e-14, h: 10, v: 20 }, true).land - 0.5) < 1e-10)
  assert.equal(solve(make('collision', { v: 1, v2: 2 })).impact, null)
})
