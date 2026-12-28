import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  connect,
  distance,
  part,
  assemblySchema,
  type Assembly,
  type Link,
  type Part,
} from '../src/assembly.ts'
import { frameAt, hz } from '../src/physics.ts'
import { simulateAssembly } from '../src/world.ts'
import { createMotor } from '../src/motor.ts'
import { endpoints } from '../src/cables.ts'
import { pack, unpack } from '../src/timeline.ts'
import { checkpoint } from '../src/checkpoint.ts'
const near = (a: number, b: number, e = 0.001) =>
  assert.ok(Math.abs(a - b) < e, a + ' expected ' + b + ' ±' + e)
const scene = (...parts: Part[]): Assembly => ({
  parts,
  links: [],
  duration: 2,
  floor: false,
  pixelsPerMeter: 48,
})
function single(type: Link['type'], patch: Partial<Link> = {}, object: Partial<Part> = {}) {
  const a = scene(part('B', { x: 2, y: 0, ...object }))
  a.links = [{ ...connect(a, 'B', type, null, { x: 0, y: 0 }), ...patch }]
  assert.ok(assemblySchema.safeParse(a).success)
  return a
}
test('hinge, powered hinge and weld constrain the specified world point', () => {
  for (const type of ['pin', 'motor', 'weld'] as const) {
    const a = single(type, { drive: 20, rate: 2 }, { x: 0, torque: 1 })
    const f = frameAt(simulateAssembly(a, 9.81), 1)
    near(f.b[0].y, 0)
    near(f.b[0].spin, type === 'motor' ? 2 : type === 'weld' ? 0 : 8, 0.01)
    near(f.joints![0].force, 9.81, 0.01)
  }
  const a = single('motor', { lower: -90, upper: 35, rate: 3 }, { x: 0 })
  const f = frameAt(simulateAssembly(a, 9.81), 1)
  near(f.b[0].angle, (35 * Math.PI) / 180, 0.04)
})
test('weld transmits load and preserves the initial relative angle when two bodies move together', () => {
  const a = scene(part('a', { x: -1, y: 3, angle: 35, fy: 3 }), part('b', { x: 1, y: 3, angle: -10 }))
  a.links = [{ ...connect(a, 'b', 'weld', 'a'), x: 0, y: 3 }]
  const r = simulateAssembly(a, 0)
  for (const f of r.frames) {
    near(distance(f.b[0], f.b[1]), 2, 0.002)
    near(f.b[0].angle - f.b[1].angle, Math.PI / 4, 0.002)
  }
  near(frameAt(r, 1).b.reduce((s, b) => s + b.vy, 0) / 2, 1.5)
})
test('a slider projects gravity onto its free axis and respects travel limits', () => {
  const a = single('slider', { axis: -30 }, { x: 0 })
  const first = frameAt(simulateAssembly(a, 9.81), 0.5)
  near(first.b[0].vx, 0.5 * 9.81 * 0.5 * Math.cos(Math.PI / 6))
  near(first.b[0].vy, -0.25 * 9.81 * 0.5)
  const limited = { ...a, links: [{ ...a.links[0], upper: 1, lower: 0 }] }
  const end = simulateAssembly(limited, 9.81).frames.at(-1)!
  near(end.joints![0].travel, 1, 0.008)
  near(end.b[0].speed, 0)
})
test('an ideal 1:1 pulley matches Atwood acceleration and stays on its prescribed route', () => {
  const a = scene(part('a', { mass: 1, x: -2, y: 2 }), part('b', { x: 2, y: 2, mass: 3 }))
  a.links = [{ ...connect(a, 'b', 'pulley', 'a'), groundA: { x: -2, y: 15 }, groundB: { x: 2, y: 15 } }]
  const r = simulateAssembly(a, 9.81)
  for (const f of r.frames) {
    near(f.b[0].y + f.b[1].y, 4, 0.01)
    near(f.b[0].vy, (9.81 / 2) * f.t, 0.01)
  }
  assert.deepEqual(unpack(pack(r), a), r)
})
test('distance stop, minimum stop and rigid rod do not cross their limits', () => {
  const a = single('distance', { lower: 1, upper: 3 }, { vx: -2 })
  const r = simulateAssembly(a, 0)
  for (const f of r.frames) assert.ok(f.b[0].x >= 0.995)
  const reverse = { ...a, parts: [{ ...a.parts[0], vx: 2 }] }
  near(simulateAssembly(reverse, 0).frames.at(-1)!.b[0].x, 3, 0.01)
  near(
    simulateAssembly({ ...reverse, links: [{ ...a.links[0], type: 'rod' }] }, 0).frames.at(-1)!.b[0].x,
    2,
    0.01,
  )
})
test('a one-sided spring includes signed preload and reports the actual force and stored energy', () => {
  for (const force of [4, -4]) {
    const a = single('spring', {
      preload: force,
      k: 8,
      length: 2,
      law: force > 0 ? 'extension' : 'compression',
      damping: 0,
    })
    const r = simulateAssembly(a, 0)
    const j = r.frames[0].joints![0]
    near(j.force, 4)
    near(j.energy, 1)
    near(r.frames[1].b[0].vx, -force / hz)
    near(r.frames[0].b[0].pe, 1)
  }
})
test('rope breaks above threshold, stays broken on parameter changes, and reconnects on request', () => {
  const a = single('rope', { breakForce: 5, x: 2, y: 2, length: 2 })
  const m = createMotor(a, 9.81)
  for (let n = 0; n < hz; n++) m.advance()
  assert.equal(m.frame().joints![0].broken, 1)
  assert.ok(m.frame().b[0].y < -4)
  const next = createMotor({ ...a, parts: [{ ...a.parts[0], mass: 2 }] }, 9.81, m.restore())
  assert.equal(next.frame().joints![0].broken, 1)
  const again = createMotor(
    { ...a, links: [{ ...a.links[0], reconnect: 1, breakForce: undefined }] },
    9.81,
    next.restore(),
  )
  assert.equal(again.frame().joints![0].broken, 0)
  for (let n = 0; n < hz; n++) again.advance()
  near(again.frame().b[0].y, 0, 0.01)
})
test('cutting a flexible rope disconnects the load and leaves a movable chain on either side', () => {
  const a = single('rope', { x: 2, y: 4, length: 4, segments: 10, ropeMass: 0.1 })
  const r = simulateAssembly(a, 9.81)
  near(r.frames.at(-1)!.b[0].y, 0, 0.02)
  const snapped = { ...a, links: [{ ...a.links[0], cutAt: 5 }] }
  const f = frameAt(r, 1)
  const m = createMotor(snapped, 9.81, { assembly: a, frame: f })
  for (let i = 0; i < hz; i++) m.advance()
  const state = m.frame()
  const chain = state.cables![0].nodes
  assert.equal(state.joints![0].broken, 5)
  assert.ok(state.b[0].y < -4)
  assert.ok(chain[3].y > 2)
  assert.ok(chain[4].y < -2)
  const start = checkpoint(snapped, state)!
  const rest = createMotor(start, 9.81)
  assert.deepEqual(rest.frame().cables, state.cables)
})
test('elastic rope never pushes a slack load, and extends under tension up to a hard maximum', () => {
  const a = single('rope', { length: 2, stretch: 0.25, k: 100, damping: 0.4 }, { x: 1.5 })
  near(simulateAssembly(a, 0).frames.at(-1)!.b[0].x, 1.5)
  a.links[0].x = 1.5
  a.links[0].y = 2
  const r = simulateAssembly(a, 9.81)
  for (const f of r.frames) assert.ok(distance(f.b[0], a.links[0]) < 2.51)
  near(r.frames.at(-1)!.b[0].y, -0.0981, 0.005)
})
test('off-centre pivot stays attached after capturing a moving scene and every link has finite readings', () => {
  const a = single('pin', {}, { vy: 2 })
  const r = simulateAssembly(a, 9.81)
  const f = frameAt(r, 1)
  const start = checkpoint(a, f)!
  const { p, q } = endpoints(start, start.links[0])
  near(distance(p, q), 0, 0.002)
  for (const frame of r.frames)
    for (const reading of frame.joints!)
      for (const v of Object.values(reading)) if (typeof v === 'number') assert.ok(Number.isFinite(v))
})
