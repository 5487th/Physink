import { test } from 'node:test'
import assert from 'node:assert/strict'
import { part, type Assembly, type Part } from '../src/assembly.ts'
import { water, type Water } from '../src/environment.ts'
import { make } from '../src/schema.ts'
import { importProject, exportProject } from '../src/library.ts'
import { createMotor, type Motor } from '../src/motor.ts'
import { simulateAssembly } from '../src/world.ts'
import { pack, unpack } from '../src/timeline.ts'
import { checkpoint } from '../src/checkpoint.ts'
import { waterInk } from '../src/waterInk.ts'
import { pressureGrid } from '../src/pressure.ts'

const scene = (patch: Partial<Water> = {}, parts: Part[] = []): Assembly => ({
  parts,
  links: [],
  duration: 2,
  pixelsPerMeter: 48,
  floor: true,
  waters: [
    water({
      id: 'pool',
      model: 'particles',
      quality: 'eco',
      x: 0,
      y: 0,
      width: 8,
      height: 4,
      fill: 0.65,
      ...patch,
    }),
  ],
})
const state = (m: Motor) => m.frame().fluids![0]
const count = (m: Motor) => state(m).values.length / 4
const vals = (m: Motor, col: number) => Array.from(state(m).values.filter((_, i) => i % 4 === col))
const tick = (m: Motor, n: number) => {
  for (let k = 0; k < n; k++) m.advance()
}
test('free surfaces respond to taps and pouring, conserve particles, drain and stay deterministic', () => {
  const a = scene()
  const m = createMotor(a, 9.81),
    copy = createMotor(a, 9.81)
  const initial = count(m)
  tick(m, 240)
  tick(copy, 240)
  assert.deepEqual(copy.frame(), m.frame())
  assert.equal(count(m), initial)
  assert.ok(Math.min(...vals(m, 1)) >= 0)
  assert.ok(Math.max(...vals(m, 0)) < 4)
  assert.ok(m.disturb('pool', 'splash'))
  assert.ok(Math.max(...vals(m, 3)) > 2)
  tick(m, 20)
  assert.ok(m.disturb('pool', 'pour'))
  assert.ok(count(m) > initial)
  assert.ok(m.disturb('pool', 'drain'))
  assert.equal(count(m), initial)
  const image = waterInk(a.waters![0], m.frame())!
  assert.equal(image.count, initial)
  assert.ok(image.surface.includes('Q') && !image.surface.includes('NaN'))
})
test('fluid follows body boundaries, denser objects sink, light objects float, and recording round-trips', () => {
  const a = scene({ quality: 'standard' }, [
    part('oak', { shape: 'box', x: -2, y: 4, density: 600 }),
    part('iron', { shape: 'box', x: 2, y: 4, density: 7850 }),
  ])
  const r = simulateAssembly(a, 9.81)
  const m = createMotor(a, 9.81, { assembly: a, frame: r.frames.at(-1)! })
  tick(m, 400)
  const [wood, metal] = m.frame().b
  assert.ok(wood.y > 2 && wood.y < 3.2)
  assert.ok(metal.y > 0.48 && metal.y < 0.55)
  assert.deepEqual(unpack(pack(r), a), r)
  const next = checkpoint(a, m.frame())!
  const restored = importProject(exportProject({ ...make('fall'), assembly: next }))
  const restart = createMotor(restored.assembly!, 9.81)
  assert.deepEqual(state(m), state(restart))
})
test('an open pour spreads past its original edges, while a closed vessel retains water', () => {
  const m = createMotor(scene({ tank: false }), 9.81)
  tick(m, 170)
  assert.ok(Math.max(...vals(m, 0)) > 4.8)
  assert.ok(Math.max(...vals(m, 1)) < 2.6)
  assert.ok(Math.min(...vals(m, 1)) > 0)
})
test('continuous emission and drain remove real volume, including through live changes', () => {
  const a = scene({ emit: 1.5, fill: 0.25 })
  const m = createMotor(a, 9.81)
  const n = count(m)
  tick(m, 240)
  const expected = Math.floor(3 / (state(m).step ** 2 * Math.sqrt(3) * 0.5))
  assert.equal(count(m) - n, expected)
  const drain = scene({ fill: 0.25, drain: 2 })
  const r = createMotor(drain, 9.81, m.restore())
  assert.deepEqual(state(m), state(r))
  tick(r, 240)
  assert.ok(count(r) < count(m))
})
test('viscosity exchanges momentum and dissipates relative motion', () => {
  const grid = pressureGrid(2, 1)
  const x = new Float64Array([0, 1]),
    y = new Float64Array([0, 0])
  grid.find({ x, y, count: 2, radius: 0.4, oldX: x, oldY: y })
  const u = new Float64Array([0.8, -0.2]),
    v = new Float64Array([0, 0])
  grid.project({ x, y, count: 2, radius: 0.4, oldX: x, oldY: y })
  grid.diffuse(u, v, 5, 1 / 120)
  assert.ok(Math.abs(u[0] + u[1] - 0.6) < 1e-10)
  assert.ok(u[0] < 0.8 && u[1] > -0.2)
})
test('moving objects transfer horizontal momentum to water and receive equal opposite drag', () => {
  // Isolate two-way drag from stresses exerted by the solid surface and walls.
  const ball = part('disk', {
    x: 0,
    y: 1.5,
    vx: 1,
    collisionShape: 'none',
    fluid: true,
    shape: 'disk',
    width: 0.6,
    height: 0.6,
  })
  const a = scene({ tank: false, fill: 0.8, drag: 10 }, [ball])
  const m = createMotor(a, 0)
  const b = m.advance().b[0]
  assert.ok(b.vx < 0.999)
  const off = createMotor(scene({ tank: false, fill: 0.8, drag: 10 }, [{ ...ball, fluid: false }]), 0)
  assert.equal(off.advance().b[0].vx, 1)
  const moved = vals(m, 2).reduce((n, x) => n + x, 0)
  const particleMass = ((a.waters![0].density * state(m).step ** 2 * Math.sqrt(3)) / 2) * 0.01
  const waterMomentum = particleMass * moved
  const impulse = (ball.vx - b.vx) * ball.mass
  assert.ok(waterMomentum > 0)
  assert.ok(
    Math.abs(waterMomentum - impulse) < 0.00001,
    waterMomentum + ' water vs ' + impulse + ' ball',
  )
})
