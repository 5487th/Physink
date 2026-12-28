import type { Body } from 'planck'
import { distance, minus, type Link, type Point } from './assembly.ts'
import { inverseInertia, rad, zero } from './dynamics.ts'

export function deflection(x: number, law: Link['law']) {
  return law === 'extension' ? Math.max(0, x) : law === 'compression' ? Math.min(0, x) : x
}
export const inverseMass = (b: Body) => (b.isDynamic() ? 1 / b.getMass() : 0)
const cross = (x: Point, y: Point) => x.x * y.y - x.y * y.x
export type Anchors = { bodyA: Body; bodyB: Body; localAnchorA: Point; localAnchorB: Point }
export function pair({ bodyA: u, bodyB: v, localAnchorA, localAnchorB }: Anchors) {
  const p = u.getWorldPoint(localAnchorA),
    q = v.getWorldPoint(localAnchorB)
  const length = distance(p, q)
  const dir = length > 1e-9 ? { x: (q.x - p.x) / length, y: (q.y - p.y) / length } : zero
  const relative = minus(v.getLinearVelocityFromWorldPoint(q), u.getLinearVelocityFromWorldPoint(p))
  const speed = dir.x * relative.x + dir.y * relative.y
  const inv =
    inverseMass(u) +
    inverseMass(v) +
    inverseInertia(u) * cross(minus(p, u.getWorldCenter()), dir) ** 2 +
    inverseInertia(v) * cross(minus(q, v.getWorldCenter()), dir) ** 2
  function apply(j: number) {
    if (u.isDynamic()) u.applyLinearImpulse({ x: -dir.x * j, y: -dir.y * j }, p, true)
    if (v.isDynamic()) v.applyLinearImpulse({ x: dir.x * j, y: dir.y * j }, q, true)
  }
  return { length, speed, inv, apply }
}
// A unilateral minimum is the counterpart of a maximum-length rope joint.
// Correct approach velocity at the boundary, including off-centre torque.
// The bias is capped so an edit cannot eject a deeply compressed pair.
export function minimum(target: number, ends: Anchors, dt: number) {
  const { length, speed, inv, apply } = pair(ends)
  if (!inv || !length || (length + speed * dt >= target && length >= target)) return 0
  const gap = target - length
  const limit = gap > 0 ? Math.min(10, (0.32 * gap) / dt) : gap / dt
  const impulse = Math.max(0, (limit - speed) / inv)
  if (impulse > 0) apply(impulse)
  return impulse / dt
}

export function elastic(l: Link, ends: Anchors, angle: () => number, segments = 1) {
  const { bodyA: u, bodyB: v } = ends
  const torsion = l.type === 'torsion',
    cable = l.type === 'rope'
  const law = cable ? 'extension' : torsion ? 'both' : l.law
  const rest = torsion ? (l.restAngle ?? 0) * rad : l.length / segments
  const stiffness = cable && !l.stretch ? 0 : segments * l.k
  const preload = cable ? 0 : (l.preload ?? 0)
  const position = () =>
    torsion ? angle() : distance(u.getWorldPoint(ends.localAnchorA), v.getWorldPoint(ends.localAnchorB))
  const delta = (x: number) => deflection(x - rest + (stiffness ? preload / stiffness : 0), law)
  const energy = () => 0.5 * stiffness * delta(position()) ** 2
  const invA = inverseInertia(u),
    invB = inverseInertia(v)
  const effective = (b: Body, p: Point, inv: number) =>
    torsion ? inv : inverseMass(b) + inv * distance(b.getWorldPoint(p), b.getWorldCenter()) ** 2
  const omega2 =
    stiffness * (effective(u, ends.localAnchorA, invA) + effective(v, ends.localAnchorB, invB))
  function kick(h: number) {
    const state = torsion ? undefined : pair(ends)
    const x = state?.length ?? angle()
    const speed = state?.speed ?? v.getAngularVelocity() - u.getAngularVelocity()
    const inv = state?.inv ?? invA + invB
    const d = delta(x)
    if (!inv || (!torsion && x < 1e-8) || (!d && law !== 'both' && law !== undefined)) return 0
    // ζ is the fraction of critical damping at this instant. Split the
    // velocity-dependent term analytically for a frozen configuration.
    const c = 2 * l.damping * Math.sqrt((stiffness || l.k * segments) / inv)
    if (!stiffness && !c) return 0
    // Tiny masses can have sub-millisecond time constants. Fall back to
    // a dissipative implicit step when that frequency is unresolved.
    const impulse =
      stiffness * inv * h * h > 0.16
        ? -((stiffness * (d + speed * h) + c * speed) * h) / (1 + inv * h * (c + stiffness * h))
        : -(stiffness * d + c * speed) * (c ? -Math.expm1(-c * inv * h) / (c * inv) : h)
    if (Math.abs(impulse) < 1e-12) return 0
    const j =
      law === 'extension' ? Math.min(0, impulse) : law === 'compression' ? Math.max(0, impulse) : impulse
    if (state) state.apply(j)
    else {
      if (invA) u.applyAngularImpulse(-j, true)
      if (invB) v.applyAngularImpulse(j, true)
    }
    return Math.abs(j / h)
  }
  return { energy, omega2, kick, position, force: () => Math.abs(stiffness * delta(position())) }
}
