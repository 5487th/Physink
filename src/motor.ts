import { MouseJoint, type Contact } from 'planck'
import type { Point } from './assembly.ts'
import { waterEngine, type WaterAction } from './liquid.ts'
import { frozen } from './environment.ts'
import { active, type Assembly } from './assembly.ts'
import { body, hz, type Frame } from './physics.ts'
import { createBodies, inverseInertia, type LiveState } from './dynamics.ts'
import { constrainBodies } from './constraints.ts'
import { immersion, displacedForce } from './hydro.ts'

export type Motor = ReturnType<typeof createMotor>
export function createMotor(a: Assembly, g: number, prior?: LiveState) {
  const d = createBodies(a, g, prior)
  const liquids = waterEngine(a, d, g, prior)
  const { world, bodies, center, angle, velocity, inertia, wet, outlines } = d
  const { kick, beforeStep, afterStep, energy, omega, flexible, cableSamples, jointSamples } =
    constrainBodies(a, d, prior)
  const substeps = Math.min(
    12,
    Math.max(flexible ? 3 : wet.length ? 2 : 1, Math.ceil(omega / (hz * 0.28))),
  )
  const dt = 1 / (hz * substeps)
  const focus = active(a)
  const floorTimes: (number | null)[] = a.parts.map(() => null)
  let impact: number | null = null,
    step = prior ? Math.round(prior.frame.t * hz) : 0
  const touching = new Map<Contact, [string, string]>()
  world.on('begin-contact', (c) => {
    const u = c.getFixtureA(),
      v = c.getFixtureB()
    const i = u.getUserData(),
      j = v.getUserData()
    if (u.isSensor() || v.isSensor()) {
      if (typeof i === 'number' && typeof j === 'number')
        touching.set(c, u.isSensor() ? [a.parts[i].id, a.parts[j].id] : [a.parts[j].id, a.parts[i].id])
      return
    }
    if (i === focus || j === focus) impact ??= step / hz
    const land = i === 'surface' ? j : j === 'surface' ? i : null
    if (typeof land === 'number') floorTimes[land] ??= step / hz
  })
  world.on('end-contact', (c) => {
    touching.delete(c)
  })
  function sample(prev?: Frame, first = false): Frame {
    const elastic = energy()
    const b = bodies.map((rigid, i) => {
      const o = a.parts[i],
        p = center(i),
        { x, y } = p,
        { x: vx, y: vy } = velocity(i, p)
      const spin = rigid.getAngularVelocity(),
        m = rigid.isDynamic() ? o.mass : 0
      if (!Number.isFinite(x + y + vx + vy + spin + angle(i) + elastic[i]))
        throw Error('Invalid motion. Separate overlapping objects or reduce the force.')
      const ax = prev ? (vx - prev.b[i].vx) * hz : 0,
        ay = prev ? (vy - prev.b[i].vy) * hz : 0
      if (prev && first) Object.assign(prev.b[i], { ax, ay, acc: Math.hypot(ax, ay) })
      return body(
        m,
        x,
        y,
        vx,
        vy,
        ax,
        ay,
        m * g * (o.gravityScale ?? 1) * y + elastic[i],
        0.5 * inertia[i] * spin ** 2,
        angle(i),
        spin,
      )
    })
    const frame: Frame = { t: step / hz, b, theta: b[focus]?.angle ?? 0 }
    if (flexible) frame.cables = cableSamples()
    if (a.links.length) frame.joints = jointSamples()
    if (liquids.active) frame.fluids = liquids.sample()
    if (touching.size)
      frame.overlaps = [
        ...new Map([...touching.values()].map((pair) => [pair.join('/'), pair])).values(),
      ]
    return frame
  }
  let current = sample()
  let grip: MouseJoint | undefined
  function release() {
    if (grip) world.destroyJoint(grip)
    grip = undefined
  }
  function movable(id: string) {
    const i = a.parts.findIndex((o) => o.id === id)
    if (i < 0 || !bodies[i].isDynamic() || frozen(a, a.parts[i])) return
    return bodies[i]
  }
  function grab(id: string, target: Point) {
    release()
    const b = movable(id)
    if (!b || a.parts.find((o) => o.id === id)?.grabbable === false) return false
    // Force-limited, damped constraint at the touched point. When released
    // the body carries the linear and angular momentum gained from the hand.
    grip = new MouseJoint({
      bodyA: d.base,
      bodyB: b,
      target: { ...target },
      maxForce: b.getMass() * 155,
      frequencyHz: 6.5,
      dampingRatio: 0.88,
      collideConnected: true,
    })
    world.createJoint(grip)
    b.setAwake(true)
    return true
  }
  function aim(q: Point) {
    if (Number.isFinite(q.x + q.y)) grip?.setTarget(q)
  }
  function impulse(id: string, j: Point, at?: Point) {
    const b = movable(id)
    if (!b || !Number.isFinite(j.x + j.y) || Math.max(Math.abs(j.x), Math.abs(j.y)) > 500) return false
    b.applyLinearImpulse(j, at ?? b.getWorldCenter(), true)
    current = sample()
    return true
  }
  function disturb(id: string, type: WaterAction, p?: Point) {
    if (!liquids.disturb(id, type, p)) return false
    current = sample()
    return true
  }
  function advance() {
    step++
    if (liquids.active) liquids.step(1 / hz)
    for (let sub = 0; sub < substeps; sub++) {
      beforeStep(dt)
      kick(dt / 2)
      for (let i = 0; i < a.parts.length; i++) {
        const o = a.parts[i],
          b = bodies[i]
        if (!b.isDynamic()) continue
        const p = center(i),
          v = velocity(i, p)
        const correction = ((o.gravityScale ?? 1) - b.getGravityScale()) * o.mass * g
        if (o.fx || o.fy || o.drag || correction)
          b.applyForce({ x: o.fx - o.drag * v.x, y: o.fy - o.drag * v.y - correction }, p, true)
        if (o.torque) b.applyTorque(o.torque, true)
        if (o.fluid === false) continue
        for (const w of wet) {
          const submerged = immersion(outlines[i], p, angle(i), w)
          if (!submerged) continue
          const { fraction, center: q } = submerged
          const motion = b.getLinearVelocityFromWorldPoint(q)
          const lift = displacedForce(o, w, g, fraction)
          // Include rotation of the wetted area and a stable velocity
          // relaxation towards the local current. Units of drag are 1/s.
          const rate = -Math.expm1(-w.drag * fraction * dt) / dt
          const r = b.getWorldCenter()
          const drag =
            (rate * o.mass) / (1 + o.mass * inverseInertia(b) * ((q.x - r.x) ** 2 + (q.y - r.y) ** 2))
          b.applyForce(
            { x: drag * (w.flowX - motion.x), y: lift + drag * (w.flowY - motion.y) },
            q,
            true,
          )
          if (rate) b.applyTorque(-inertia[i] * rate * b.getAngularVelocity(), true)
        }
      }
      world.step(dt, flexible ? 22 : 12, flexible ? 8 : 5)
      kick(dt / 2)
      afterStep(dt)
    }
    current = sample(current, step === 1)
    return current
  }
  return {
    advance,
    grab,
    aim,
    release,
    impulse,
    disturb,
    frame: () => current,
    restore: (): LiveState => ({ assembly: a, frame: current }),
    floorTimes,
    impact: () => impact,
  }
}
