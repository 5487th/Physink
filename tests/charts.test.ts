import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartSamples, graphWindow, axisValue } from '../src/chartSamples.ts'
import { make } from '../src/schema.ts'
import { solve } from '../src/physics.ts'
test('a long chart preserves each one-frame peak of both objects without inventing new samples', () => {
  const r = solve(make('collision', { v: 1, v2: 0, l: 28 }))
  assert.ok(r.frames.length > 3000)
  for (const [i, n, v] of [
    [35, 0, -321],
    [36, 0, 878],
    [34, 1, 777],
    [37, 1, -22],
    [2511, 0, 4000],
  ]) {
    r.frames[i].b[n].ax = v
  }
  const data = chartSamples(r, 12, 'ax', 0, 1)
  assert.ok(data.length <= 600)
  assert.ok(data.every((p, i) => i === 0 || p.t > data[i - 1].t))
  assert.equal(data.at(-1)!.t, 12)
  assert.equal(Math.max(...data.map((q) => q.A)), 878)
  assert.equal(Math.min(...data.map((q) => q.A)), -321)
  assert.equal(Math.max(...data.map((q) => q.B!)), 777)
  assert.equal(Math.min(...data.map((q) => q.B!)), -22)
  assert.equal(Math.max(...chartSamples(r, 29, 'ax', 0, 1).map((q) => q.A)), 4000)
  assert.equal(chartSamples(r, 0, 'ax', 0, 1).length, 1)
})
test('chart zoom starts at the earliest retained sample after a rolling live window or change', () => {
  const r = solve(make('pendulum', { l: 2 }))
  r.frames = r.frames.slice(1200)
  assert.deepEqual(graphWindow(r), [10, 12])
  const data = chartSamples(r, 11.5, 'energy', 0, 1)
  assert.equal(data[0].t, 10)
  assert.equal(data.at(-1)!.t, 11.5)
  assert.ok(data.every((q) => q.B === undefined))
  r.frames = r.frames.slice(-1)
  assert.deepEqual(graphWindow(r), [12, 13])
  assert.equal(axisValue(25000), '2.5e+4')
  assert.equal(axisValue(4.905), '4.905')
})
