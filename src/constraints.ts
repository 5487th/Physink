import {
  DistanceJoint,
  RevoluteJoint,
  RopeJoint,
  PrismaticJoint,
  PulleyJoint,
  WeldJoint,
  type Body,
  type Joint,
} from 'planck'
import { distance, hinged, rotate, type Assembly, type Link } from './assembly.ts'
import { simulated } from './environment.ts'
import { pulleySupports } from './cables.ts'
import { explicitAnchors } from './checkpoint.ts'
import { rad, zero, type Dynamics, type LiveState } from './dynamics.ts'
import { elastic, minimum, type Anchors } from './elastic.ts'
import { makeCable } from './rope.ts'
import type { JointFrame } from './physics.ts'

export { deflection } from './elastic.ts'
export type JointSet = {
  broken: number
  add: (joint: Joint, span?: number) => void
  springs: { spring: ReturnType<typeof elastic>; span: number }[]
}
type Connection = JointSet & {
  l: Link
  i: number
  j: number
  ends: Anchors
  joints: { joint: Joint; span: number }[]
  force: number
  torque: number
  cableLoad?: Float64Array
  segment: number
  travel: () => number
}
export function constrainBodies(a: Assembly, d: Dynamics, prior?: LiveState) {
  const { world, base, bodies, kinds, localAnchor, angle } = d
  const index = (id: string | null) => a.parts.findIndex((o) => o.id === id)
  const systems: Connection[] = []
  const cables: { id: string; nodes: Body[] }[] = []
  const stiffness = a.parts.map(() => 0)
  const skip = new Map<Body, Set<Body>>()
  const canMove = (b: Body) => b.isDynamic()
  function disconnect(s: Connection, segment: number) {
    if (s.broken) return
    s.broken = s.l.type === 'rope' ? Math.max(1, segment) : 1
    s.joints = s.joints.filter(({ joint, span }) => {
      if (span && span !== s.broken) return true
      world.destroyJoint(joint)
      return false
    })
    s.springs = s.springs.filter((item) => item.span && item.span !== s.broken)
    if (s.l.a) skip.get(s.ends.bodyA)?.delete(s.ends.bodyB)
  }
  for (const l of a.links) {
    const i = index(l.a),
      j = index(l.b),
      u = bodies[i] ?? base,
      v = bodies[j]
    if (
      u === v ||
      !simulated(a, l) ||
      [kinds[i], kinds[j]].some((k) => k === 'decorative' || k === 'sensor')
    )
      continue
    const pin = hinged(l.type)
    const anchors = explicitAnchors(a, l)
    const localA = i < 0 ? { x: l.x, y: l.y } : localAnchor(i, anchors.offsetA ?? zero)
    const localB = localAnchor(j, anchors.offsetB ?? zero)
    const def = {
      bodyA: u,
      bodyB: v,
      localAnchorA: localA,
      localAnchorB: localB,
      collideConnected: l.collide ?? !pin,
    }
    const relative = () => angle(j) - (i < 0 ? 0 : angle(i))
    const gap = () => distance(u.getWorldPoint(localA), v.getWorldPoint(localB))
    const previous = prior?.assembly.links.find((p) => p.id === l.id)
    const priorBreak =
      previous &&
      previous.type === l.type &&
      previous.a === l.a &&
      previous.b === l.b &&
      previous.segments === l.segments &&
      previous.reconnect === l.reconnect &&
      !previous.cutAt &&
      previous.breakForce === l.breakForce &&
      previous.breakTorque === l.breakTorque
        ? prior?.frame.joints?.find((f) => f.id === l.id)?.broken
        : undefined
    const s: Connection = {
      l,
      i,
      j,
      ends: def,
      joints: [],
      springs: [],
      force: 0,
      torque: 0,
      cableLoad: l.type === 'rope' ? new Float64Array((l.segments ?? 1) + 1) : undefined,
      segment: 0,
      broken: l.cutAt ?? priorBreak ?? 0,
      travel: pin ? relative : gap,
      add(joint, span = 0) {
        world.createJoint(joint)
        s.joints.push({ joint, span })
      },
    }
    systems.push(s)
    if (l.type === 'rope') {
      const nodes = makeCable(l, d, s, def, skip, prior)
      if (nodes.length) cables.push({ id: l.id, nodes })
      continue
    }
    if (s.broken || (!canMove(u) && !canMove(v))) continue
    // Reference angles are authored relative angles. Transform into the
    // shared rigid-body coordinates when a part belongs to a compound.
    const baseAngle = (l.reference ?? a.parts[j].angle - (a.parts[i]?.angle ?? 0)) * rad
    const referenceAngle = baseAngle + v.getAngle() - u.getAngle() - relative()
    const limit = l.lower !== undefined || l.upper !== undefined
    if (l.type === 'weld') s.add(new WeldJoint({ ...def, referenceAngle }))
    if (l.type === 'slider') {
      const axis = rotate({ x: 1, y: 0 }, (l.axis ?? 0) * rad + (i < 0 ? 0 : angle(i) - u.getAngle()))
      const slider = new PrismaticJoint({
        ...def,
        localAxisA: axis,
        referenceAngle,
        enableLimit: limit,
        lowerTranslation: l.lower ?? -200,
        upperTranslation: l.upper ?? 200,
        enableMotor: !!l.drive,
        maxMotorForce: l.drive ?? 0,
        motorSpeed: l.rate ?? 0,
      })
      s.add(slider)
      s.travel = () => slider.getJointTranslation()
    }
    if (l.type === 'pulley') {
      const supports = pulleySupports(a, l)
      const rope = new PulleyJoint({
        ...def,
        ...supports,
        groundAnchorA: supports.groundA,
        groundAnchorB: supports.groundB,
        ratio: l.ratio ?? 1,
      })
      s.add(rope)
      s.travel = () => distance(u.getWorldPoint(localA), supports.groundA)
    }
    if (l.type === 'pin' || l.type === 'torsion' || l.type === 'motor') {
      const joint = new RevoluteJoint({
        ...def,
        referenceAngle,
        enableMotor: l.type === 'motor',
        maxMotorTorque: l.drive ?? 15,
        motorSpeed: l.rate ?? 2,
        enableLimit: limit,
        lowerAngle: (l.lower ?? -720) * rad,
        upperAngle: (l.upper ?? 720) * rad,
      })
      s.add(joint)
      s.travel = () => joint.getJointAngle()
    }
    if (l.type === 'rod' || (l.type === 'distance' && !limit))
      s.add(new DistanceJoint({ ...def, length: l.length, frequencyHz: 0 }))
    if ((l.type === 'distance' || l.type === 'spring') && l.upper !== undefined)
      s.add(new RopeJoint({ ...def, maxLength: l.upper }))
    if (l.type === 'spring' || l.type === 'torsion') {
      const spring = elastic(l, def, relative)
      s.springs.push({ spring, span: 0 })
      if (i !== -1) stiffness[i] += spring.omega2
      stiffness[j] += spring.omega2
      if (l.type === 'spring' && !def.collideConnected && i >= 0) {
        if (!skip.has(u)) skip.set(u, new Set())
        skip.get(u)!.add(v)
      }
      if (l.type === 'spring') s.force = spring.force()
      else s.torque = spring.force()
    }
  }
  if (skip.size)
    world.on('pre-solve', (c) => {
      const u = c.getFixtureA().getBody(),
        v = c.getFixtureB().getBody()
      if (skip.get(u)?.has(v) || skip.get(v)?.has(u)) c.setEnabled(false)
    })
  function register(s: Connection, force: number, torque: number, span = 0) {
    if (force > s.force) {
      s.force = force
      s.segment = span
    }
    s.torque = Math.max(s.torque, torque)
  }
  function beforeStep(dt: number) {
    for (const s of systems) {
      s.force = s.torque = s.segment = 0
      s.cableLoad?.fill(0)
      if (!s.broken && (s.l.type === 'spring' || s.l.type === 'distance') && s.l.lower)
        register(s, minimum(s.l.lower, s.ends, dt), 0)
    }
  }
  function kick(h: number) {
    for (const s of systems) {
      for (const { spring, span } of s.springs) {
        const f = spring.kick(h)
        if (s.cableLoad) s.cableLoad[span] += f / 2
        else if (s.l.type === 'torsion') register(s, 0, f)
        else register(s, f, 0, span)
      }
    }
  }
  function afterStep(dt: number) {
    for (const s of systems) {
      for (const { joint, span } of s.joints) {
        const f = joint.getReactionForce(1 / dt)
        let torque = Math.abs(joint.getReactionTorque(1 / dt))
        if (joint instanceof RevoluteJoint && s.l.type === 'motor')
          torque += Math.abs(joint.getMotorTorque(1 / dt))
        if (s.cableLoad) s.cableLoad[span] += Math.hypot(f.x, f.y)
        else register(s, Math.hypot(f.x, f.y), torque, span)
      }
      if (s.cableLoad) {
        // A taut cable shares its load between the end-to-end safety
        // constraint (index 0) and its physical spans in series. Each
        // span's elastic contribution is the mean of the two half kicks.
        // Break at the most loaded span, never add serial tensions.
        for (let i = 1; i < s.cableLoad.length; i++) register(s, s.cableLoad[0] + s.cableLoad[i], 0, i)
      }
      if (
        !s.broken &&
        ((s.l.breakForce && s.force >= s.l.breakForce) ||
          (s.l.breakTorque && s.torque >= s.l.breakTorque))
      )
        disconnect(s, s.segment || Math.ceil((s.l.segments ?? 1) / 2))
    }
  }
  function elasticEnergy(s: Connection) {
    let n = 0
    for (const { spring } of s.springs) n += spring.energy()
    return n
  }
  function energy() {
    const sums = new Float64Array(a.parts.length)
    for (const s of systems) {
      const { bodyA: u, bodyB: v } = s.ends
      const amount = elasticEnergy(s) / (u.isDynamic() && v.isDynamic() ? 2 : 1)
      if (u.isDynamic()) sums[s.i] += amount
      if (v.isDynamic()) sums[s.j] += amount
    }
    return sums
  }
  function jointSamples(): JointFrame[] {
    return systems.map((s) => ({
      id: s.l.id,
      force: s.broken ? 0 : s.force,
      torque: s.broken ? 0 : s.torque,
      travel: s.travel(),
      energy: elasticEnergy(s),
      broken: s.broken,
    }))
  }
  function cableSamples() {
    return cables.map((c) => ({
      id: c.id,
      nodes: c.nodes.map((b) => {
        const { x, y } = b.getPosition(),
          { x: vx, y: vy } = b.getLinearVelocity()
        return { x, y, vx, vy }
      }),
    }))
  }
  return {
    kick,
    beforeStep,
    afterStep,
    energy,
    omega: Math.sqrt(Math.max(0, ...stiffness)),
    jointSamples,
    cableSamples,
    flexible: !!cables.length,
  }
}
