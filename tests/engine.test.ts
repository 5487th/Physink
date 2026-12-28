import test from 'node:test'
import assert from 'node:assert/strict'
import { make, readingSchema, projectSchema, kinds, tutorSchema } from '../src/schema.ts'
import { solve, frameAt, launch, radians, afterImpact, oscillator, pushed } from '../src/physics.ts'
import { measurements, proposal, importProject, exportProject } from '../src/library.ts'
const near = (v: number, expected: number, tol = 1e-7) =>
  assert.ok(Math.abs(v - expected) < tol, v + ' != ' + expected)
test('free fall at rest and with downward speed', () => {
  const r = solve(make('fall', { h: 20, g: 10 }))
  near(r.duration, 2)
  near(frameAt(r, 1).b[0].y, 15)
  near(frameAt(r, 1).b[0].vy, -10)
  near(solve(make('fall', { h: 20, v: 5, g: 0 })).duration, 4)
})
test('ballistic range, apex, flight time and drag', () => {
  const s = make('projectile', { g: 10, v: 20, angle: 45 })
  const r = solve(s)
  near(r.range, 40)
  near(r.maxHeight, 10)
  near(r.duration, 2 * Math.sqrt(2))
  s.p.drag = 0.4
  const f = launch(s.p)
  assert.ok(f.sample(f.land).x < 40)
  near(f.sample(f.apex).vy, 0)
  near(f.sample(f.land).y, 0)
})
test('pendulum small angle, energy and nonlinear period', () => {
  const r = solve(make('pendulum', { l: 3, angle: 2 }))
  const period = 2 * Math.PI * Math.sqrt(3 / 9.81)
  near(frameAt(r, period / 4).b[0].x, 0, 0.002)
  near(frameAt(r, period / 2).theta, -radians(2), 0.00002)
  near(r.frames.at(-1)!.b[0].energy, r.frames[0].b[0].energy, 1e-8)
  const big = solve(make('pendulum', { l: 3, angle: 80 }))
  assert.ok(frameAt(big, period / 4).theta > 0)
})
test('spring closed form and critical / overdamping', () => {
  const { p } = make('spring', { k: 4, m: 1, d: 2 })
  near(oscillator(p, Math.PI / 4).x, 0)
  near(oscillator(p, Math.PI / 2).x, -2)
  for (const drag of [0.1, 1, 2]) {
    const q = { ...p, k: 1, m: 0.25, drag }
    near(oscillator(q, 0).x, 2)
    near(oscillator(q, 0).vx, 0)
    assert.ok(oscillator(q, 12).energy < 2)
  }
})
test('collisions conserve momentum and obey restitution', () => {
  for (const e of [0, 0.5, 1]) {
    const { p } = make('collision', { m: 5, m2: 2, v: 4, v2: -2, e })
    const [va, vb] = afterImpact(p)
    near(p.m * va + p.m2 * vb, p.m * p.v + p.m2 * p.v2)
    near(vb - va, 6 * e)
    if (e === 1) near(p.m * va ** 2 + p.m2 * vb ** 2, p.m * p.v ** 2 + p.m2 * p.v2 ** 2)
  }
})
test('incline, static friction, rolling and force reversal', () => {
  const p = make('ramp', { angle: 30, g: 10, mu: 0, l: 10 })
  near(solve(p).duration, 2)
  near(solve({ ...p, rolling: true }).frames[0].b[0].acc, 25 / 7)
  p.p.mu = 1
  near(solve(p).distance, 0)
  near(pushed({ ...p.p, force: 2 }, 4).x, 0)
  near(pushed({ ...p.p, m: 1, mu: 0, force: -2, v: 2 }, 3).x, -3)
})
test('pulley, circle, torque', () => {
  near(solve(make('pulley', { g: 10, m: 4, m2: 1 })).frames[0].b[0].ay, -6)
  near(solve(make('circle', { l: 4, v: 6 })).frames[10].b[0].acc, 9)
  near(solve(make('torque', { l: 3, arm: 2, m: 2, m2: 3 })).frames.at(-1)!.theta, 0)
})
test('all modes, extreme values and zero gravity stay finite', () => {
  for (const kind of kinds)
    for (const g of [0, 9.81, 30])
      for (const m of [0.1, 100]) {
        const r = solve(make(kind, { g, m, angle: 89, l: 0.2, drag: 2, v: 50, h: 0 }))
        for (const f of r.frames)
          for (const b of f.b) assert.ok(Object.values(b).every(Number.isFinite), kind)
      }
})
test('malformed and incomplete AI fixtures fail closed', () => {
  const valid = {
    kind: 'ramp',
    confidence: 'medium',
    measurements: [{ key: 'm', value: 5 }],
    observation: 'Triangle',
    question: '',
  }
  assert.ok(readingSchema.safeParse(valid).success)
  for (const bad of [
    {},
    null,
    '{}',
    { ...valid, kind: 'script' },
    { ...valid, code: 'run()' },
    { ...valid, confidence: undefined },
    { ...valid, measurements: [{ key: 'k', value: 1 }] },
    { ...valid, measurements: [{ key: 'm', value: -1 }] },
  ])
    assert.equal(readingSchema.safeParse(bad).success, false)
  assert.equal(tutorSchema.safeParse({ answer: '', changes: [] }).success, false)
  assert.equal(
    tutorSchema.safeParse({ answer: 'x', changes: [{ key: 'g', value: 100 }] }).success,
    false,
  )
})
test('project persistence and no credential fields', () => {
  const p = make('ramp')
  assert.throws(() => exportProject({ ...p, ...{ apiKey: 'sentinel' } }))
  assert.throws(() => importProject('{"project":{"version":8}}'))
  assert.ok(projectSchema.safeParse(importProject(exportProject(p))).success)
  assert.ok(!exportProject(p).includes('apiKey'))
})
test('typed measurements take priority over AI estimates', () => {
  const p = { ...make('ramp'), instructions: 'A ramp of 30 degrees, 5 kg, friction 0.2' }
  assert.deepEqual(measurements(p.instructions, 'ramp'), { angle: 30, m: 5, mu: 0.2 })
  const q = proposal(p, {
    kind: 'ramp',
    measurements: [{ key: 'm', value: 40 }],
    confidence: 'high',
    observation: '',
    question: '',
  })
  near(q.p.m, 5)
})
