import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  assemblySchema,
  part,
  connect,
  withMode,
  distance,
  aboveGround,
  type Assembly,
  type Part,
} from '../src/assembly.ts'
import { water, surface, baseLayer, shown, simulated } from '../src/environment.ts'
import { simulateAssembly } from '../src/world.ts'
import { createMotor } from '../src/motor.ts'
import { frameAt, hz } from '../src/physics.ts'
import { pack, unpack } from '../src/timeline.ts'
import { immersion, contours } from '../src/hydro.ts'
import { projectSchema, make } from '../src/schema.ts'
import { exportProject, importProject } from '../src/library.ts'
function near(a: number, b: number, e = 1e-5) {
  assert.ok(Math.abs(a - b) <= e, a + ' expected ' + b + ' ±' + e)
}
const scene = (...parts: Part[]): Assembly => ({
  parts,
  links: [],
  floor: false,
  duration: 3,
  pixelsPerMeter: 48,
})

test('the drawn surface catches bodies at its finite top, missing bodies continue below', () => {
  const a = scene(part('ball', { x: 1, y: 6, bounce: 0 }), part('out', { x: 6, y: 6 }))
  a.floor = true
  a.ground = { ...surface(a), infinite: false, x: 1, y: 2, width: 4 }
  near(aboveGround(a, { ...a.parts[0], y: -2 }).y, 2.5)
  near(aboveGround(a, { ...a.parts[1], y: -2 }).y, -2)
  const r = simulateAssembly(a, 9.81)
  near(r.frames.at(-1)!.b[0].y, 2.5, 0.02)
  assert.ok(r.frames.at(-1)!.b[1].y < 0)
  near(r.floorTimes![0]!, Math.sqrt(7 / 9.81), 0.02)
  assert.equal(r.floorTimes![1], null)
})
test('a kinematic pusher transfers momentum while a sensor only reports overlaps', () => {
  const a = scene(
    withMode(part('push', { x: -3, vx: 2 }), 'kinematic'),
    part('free', { x: 0, bounce: 0 }),
    withMode(part('gate', { x: 2, shape: 'box', width: 0.4 }), 'sensor'),
    withMode(part('paint', { x: -1 }), 'decorative'),
  )
  const run = simulateAssembly(a, 0)
  const end = run.frames.at(-1)!.b
  near(end[0].x, 3)
  near(end[0].vx, 2)
  // Planck mixes restitution by max. The pusher has e = 0.25.
  near(end[1].vx, 2.5)
  near(end[2].x, 2)
  assert.ok(run.frames.some((f) => f.overlaps?.some(([s, o]) => s === 'gate' && o === 'free')))
  assert.equal(end[3].m, 0)
  assert.deepEqual(unpack(pack(run), a), run)
})
test('compound fixtures preserve separation, rotate together and accelerate from net force', () => {
  const a = scene(
    part('A', { x: 0, compound: 'pair', fy: 2 }),
    part('B', { x: 2, compound: 'pair', mass: 3 }),
  )
  const r = simulateAssembly(a, 0)
  for (const f of r.frames) near(distance(f.b[0], f.b[1]), 2, 1e-5)
  const [u, v] = frameAt(r, 1).b
  near(u.angle, v.angle)
  assert.ok(u.angle < 0)
  near((u.vy + 3 * v.vy) / 4, 0.5, 1e-5)
})
test('one-sided springs exert no force or store energy in the opposite regime', () => {
  for (const law of ['extension', 'compression', 'both'] as const)
    for (const x of [1, 3]) {
      const a = scene(part('b', { x, y: 0 }))
      a.links = [
        { ...connect(a, 'b', 'spring', null, { x: 0, y: 0 }), k: 4, length: 2, damping: 0, law },
      ]
      const r = simulateAssembly(a, 0)
      const engaged = law === 'both' || (law === 'extension' ? x > 2 : x < 2)
      near(r.frames[0].b[0].pe, engaged ? 2 : 0)
      near(frameAt(r, 0.5).b[0].x, engaged ? 2 + (x - 2) * Math.cos(1) : x, 0.0002)
    }
})
test('torsion spring frequency follows I θ″ = −κ θ at a central pin', () => {
  const a = scene(part('rotor', { x: 0, y: 0, angle: 15, mass: 2, width: 2, height: 2 }))
  a.links = [{ ...connect(a, 'rotor', 'torsion', null, { x: 0, y: 0 }), restAngle: 0, k: 4, damping: 0 }]
  const r = simulateAssembly(a, 0)
  for (const f of r.frames) {
    near(f.b[0].angle, (Math.PI / 12) * Math.cos(2 * f.t), 0.00005)
    near(f.b[0].energy, 2 * (Math.PI / 12) ** 2, 0.00002)
  }
})
test('segmented rope sags, limits separation, stays slack without pushing and survives transfer', () => {
  const a = scene(part('bob', { x: 2, y: 5 }))
  a.links = [{ ...connect(a, 'bob', 'rope', null, { x: 0, y: 5 }), segments: 10, length: 4 }]
  const zero = simulateAssembly(a, 0)
  near(zero.frames.at(-1)!.b[0].x, 2, 0.0005)
  assert.ok(zero.frames[0].cables![0].nodes[4].y < 4)
  const fall = simulateAssembly(a, 9.81)
  assert.ok(fall.frames.every((f) => distance(f.b[0], { x: 0, y: 5 }) < 4.02))
  assert.deepEqual(unpack(pack(fall), a), fall)
  const restore = createMotor(a, 9.81, { assembly: a, frame: frameAt(fall, 1.5) })
  assert.deepEqual(restore.frame().cables, frameAt(fall, 1.5).cables)
})
test('buoyancy uses the submerged area, interaction point and relative flow', () => {
  const w = water({ x: 0, y: 0, width: 30, height: 6, fill: 0.5 })
  for (const shape of ['box', 'disk'] as const) {
    const s = contours(part('a', { shape }), [])
    const half = immersion(s, { x: 0, y: 3 }, 0.4, w)!
    near(half.fraction, 0.5)
    assert.ok(half.center.y < 3)
  }
  const a = scene(
    part('wood', { shape: 'box', density: 600, x: -3, y: 4 }),
    part('metal', { shape: 'box', density: 7850, x: 3, y: 3 }),
    part('neutral', { x: 0, y: 2, density: 1000 }),
  )
  a.waters = [w]
  a.duration = 8
  const settled = simulateAssembly(a, 9.81).frames.at(-1)!.b
  near(settled[0].y, 2.9, 0.02)
  assert.ok(settled[1].y < 0)
  near(settled[2].y, 2)
  const drifting = simulateAssembly({ ...a, waters: [{ ...w, flowX: 1 }] }, 9.81)
  near(frameAt(drifting, 2).b[2].vx, 1, 0.004)
})
test('live rebuild preserves unaffected pose, velocity, time and compound orientation after reorder', () => {
  const a = scene(part('a', { x: -2, vx: 3, spin: 2 }), part('b', { x: 6 }))
  const m = createMotor(a, 9.81)
  for (let n = 0; n < hz / 2; n++) m.advance()
  const prev = m.frame().b[0]
  const changed = scene({ ...a.parts[1], x: 9, mass: 4 }, a.parts[0], part('c', { x: -12 }))
  const follow = createMotor(changed, 9.81, m.restore())
  near(follow.frame().t, 0.5)
  for (const k of ['x', 'y', 'vx', 'vy', 'angle', 'spin'] as const) near(follow.frame().b[1][k], prev[k])
  near(follow.frame().b[0].x, 9)
  near(follow.advance().b[1].x, m.advance().b[0].x)
})
test('scene layers, material, joints, water and original vectors are strict parts of the file', () => {
  const a = scene(
    part('n', { layer: 'main', material: 'wood', density: 600, friction: 0.5, opacity: 0.66 }),
    part('b', { x: 7, layer: 'art' }),
  )
  a.layers = [
    { ...baseLayer, visible: false },
    { ...baseLayer, id: 'art', name: 'Art', simulated: false },
  ]
  a.waters = [water()]
  a.links = [{ ...connect(a, 'n', 'rope'), segments: 8 }]
  a.origin = { x: 40, y: 322 }
  assert.equal(shown(a, a.parts[0]), false)
  assert.equal(simulated(a, a.parts[0]), true)
  assert.equal(simulated(a, a.parts[1]), false)
  assert.ok(assemblySchema.safeParse(a).success)
  const p = { ...make('fall'), assembly: a }
  assert.ok(projectSchema.safeParse(p).success)
  assert.deepEqual(importProject(exportProject(p)).assembly, a)
  assert.equal(
    assemblySchema.safeParse({ ...a, waters: [{ ...water(), flowX: Infinity }] }).success,
    false,
  )
  assert.equal(
    assemblySchema.safeParse({ ...a, links: [{ ...a.links[0], segments: 500 }] }).success,
    false,
  )
  assert.equal(
    assemblySchema.safeParse({ ...a, layers: [{ ...baseLayer, token: 'private' }] }).success,
    false,
  )
})

import { freeSlot, place } from '../src/placement.ts'
import { newPlatform } from '../src/editor.ts'
import { checkpoint } from '../src/checkpoint.ts'
test('palette creates distinct platforms and resolves sloped or partial contacts', () => {
  const a = scene()
  a.floor = true
  const platforms: Part[] = []
  for (let i = 0; i < 7; i++) {
    const o = freeSlot(a, newPlatform(a), platforms)
    for (const p of platforms)
      assert.ok(Math.abs(o.x - p.x) >= p.width - 1e-6 || Math.abs(o.y - p.y) >= p.height - 1e-6)
    platforms.push(o)
  }
  const ball = part('b', { x: 4, y: 3 })
  const slope = newPlatform(a, { x: 4, y: 3, angle: 30, height: 0.2 })
  const placed = place(a, ball, [slope])
  near(placed.y, 3 + 0.6 / Math.cos(Math.PI / 6))
  near(place(a, part('c', { x: 4.6, y: 3.4 }), [ball]).y, 3.8)
  near(place(a, withMode(ball, 'sensor'), [slope]).y, 3)
  near(place(a, { ...ball, collisionShape: 'none' }, [slope]).y, 3)
})
test('freezing keeps the current pose, impulse increments momentum and checkpoints restart from the measured frame', () => {
  const a = scene(part('p', { mass: 3, x: 1, y: 2, vx: 1, spin: 1 }), part('q', { x: 10, vx: -2 }))
  const m = createMotor(a, 0)
  for (let i = 0; i < hz; i++) m.advance()
  assert.equal(m.impulse('p', { x: 6, y: 3 }), true)
  const [p, q] = m.frame().b
  near(p.x, 2)
  near(p.vx, 3)
  near(p.vy, 1)
  near(p.angle, 1)
  near(q.x, 8)
  const freeze = createMotor(
    { ...a, parts: [withMode(a.parts[0], 'static'), a.parts[1]] },
    0,
    m.restore(),
  )
  assert.equal(freeze.impulse('p', { x: 3, y: 0 }), false)
  const [fixed, next] = freeze.advance().b
  near(fixed.x, 2)
  near(fixed.vx, 0)
  near(fixed.angle, 1)
  near(next.x, 8 - 2 / hz)
  const start = checkpoint(a, m.frame())!
  const restart = createMotor(start, 0)
  near(restart.frame().t, 0)
  for (const k of ['x', 'y', 'vx', 'vy', 'angle', 'spin'] as const) near(restart.frame().b[0][k], p[k])
  const up = { ...a, floor: true, ground: { ...surface(a), y: 4 } }
  const raised = createMotor(up, 0, m.restore())
  near(raised.frame().b[0].y, 4.5)
  near(raised.frame().b[0].x, 2)
})
test('grip is force limited, imparts velocity, releases and respects per-body permissions', () => {
  const a = scene(part('p', { x: 0, y: 4 }), part('q', { x: 18, grabbable: false }))
  const m = createMotor(a, 0)
  assert.equal(m.grab('q', { x: 18, y: 4 }), false)
  assert.equal(m.grab('p', { x: 0, y: 4 }), true)
  for (let i = 0; i < 40; i++) {
    m.aim({ x: 0.05 * i, y: 4 })
    m.advance()
  }
  const b = m.frame().b[0]
  assert.ok(b.x > 1 && b.x < 2)
  near(b.vx, 6, 0.08)
  m.release()
  for (let i = 0; i < 20; i++) m.advance()
  near(m.frame().b[0].x, b.x + b.vx / 6)
})
test('damping, inertia, contact geometry and water permission control independent physical effects', () => {
  const a = scene(
    part('a', { x: 0, y: 1, torque: 3, inertia: 2, linearDamping: 1, vx: 2, fluid: false }),
    part('b', { x: 4, collisionShape: 'none', fluid: false }),
  )
  a.floor = true
  a.waters = [water({ x: 2, width: 10, flowX: 5, height: 6 })]
  const f = frameAt(simulateAssembly(a, 0), 1)
  near(f.b[0].vx, 2 / Math.E, 0.004)
  near(f.b[0].spin, 1.5)
  const r = frameAt(simulateAssembly(a, 9.81), 1.2)
  assert.ok(r.b[1].y < 0)
  near(r.b[1].vx, 0)
  near(r.b[0].y, 0.5, 0.03)
})
