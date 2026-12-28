import { World, Box, Polygon, Circle, Chain, Edge, type Body as Rigid } from 'planck'
import * as decomp from 'poly-decomp'
import {
  distance,
  aboveGround,
  collider,
  signedArea,
  modeOf,
  rotate,
  plus,
  minus,
  type Assembly,
  type Part,
  type Point,
} from './assembly.ts'
import type { Frame } from './physics.ts'
import { hasFloor, simulated, surface } from './environment.ts'
import { contours } from './hydro.ts'

export type LiveState = { assembly: Assembly; frame: Frame }
export const rad = Math.PI / 180
export const zero = { x: 0, y: 0 }
export type Pose = { x: number; y: number; angle: number; vx: number; vy: number; spin: number }

// Rebuilding a fixture after an edit is safe at a tick boundary. Compare the
// authored inputs, not array indices or current measured velocities. An edit
// to mass or friction must not teleport a moving body back to the start.
export function poseFor(o: Part, previous?: LiveState): Pose {
  const i = previous?.assembly.parts.findIndex((b) => b.id === o.id) ?? -1
  const old = previous?.assembly.parts[i],
    now = previous?.frame.b[i]
  if (!old || !now) return { ...o, angle: o.angle * rad }
  const stop = o.fixed || old.fixed
  return {
    x: o.x === old.x ? now.x : o.x,
    y: o.y === old.y ? now.y : o.y,
    angle: o.angle === old.angle ? now.angle : o.angle * rad,
    vx: o.fixed ? 0 : !stop && o.vx === old.vx ? now.vx : o.vx,
    vy: o.fixed ? 0 : !stop && o.vy === old.vy ? now.vy : o.vy,
    spin: o.fixed || o.fixedRotation ? 0 : !stop && o.spin === old.spin ? now.spin : o.spin,
  }
}
export function rotationalInertia(o: Part) {
  if (o.inertia !== undefined) return o.inertia
  if (o.shape === 'disk') return (o.mass * o.width ** 2) / 8
  if (o.shape === 'box') return (o.mass * (o.width ** 2 + o.height ** 2)) / 12
  if (o.shape === 'track') return 0
  const v = o.vertices
  let s = 0
  for (let i = 0; i < v.length; i++) {
    const a = v[i],
      b = v[(i + 1) % v.length]
    const cross = a.x * b.y - b.x * a.y
    s += cross * (a.x * a.x + a.x * b.x + b.x * b.x + a.y * a.y + a.y * b.y + b.y * b.y)
  }
  return Math.abs(s / (12 * signedArea(v))) * o.mass
}

// Fixtures share a rigid body. Concavities must be split instead of silently
// filling them with the convex hull used by a single Box2D polygon fixture.
function convexPieces(v: Point[]) {
  const vertices = v.map((p) => [p.x, p.y])
  decomp.makeCCW(vertices)
  decomp.removeCollinearPoints(vertices, 0.00001)
  const pieces = decomp
    .quickDecomp(vertices)
    .flatMap((piece) => {
      const p = piece.map(([x, y]) => ({ x, y }))
      return p.length <= 8 ? [p] : p.slice(2).map((u, i) => [p[0], p[i + 1], u])
    })
    .filter((p) => p.length >= 3 && Math.abs(signedArea(p)) > 0.00001)
  if (
    !pieces.length ||
    Math.abs(pieces.reduce((sum, p) => sum + Math.abs(signedArea(p)), 0) - Math.abs(signedArea(v))) >
      0.001
  )
    throw Error('This outline is too narrow. Simplify the corners or redraw it.')
  return pieces
}

export function createBodies(a: Assembly, g: number, previous?: LiveState) {
  const world = new World({ gravity: { x: 0, y: -g }, allowSleep: true, continuousPhysics: true })
  const base = world.createBody()
  const floor = surface(a)
  const half = floor.infinite ? 1e4 : floor.width / 2
  if (hasFloor(a))
    base.createFixture(new Edge({ x: floor.x - half, y: floor.y }, { x: floor.x + half, y: floor.y }), {
      friction: floor.friction,
      restitution: floor.bounce,
      userData: 'surface',
    })
  if (a.walls?.enabled) {
    const w = a.walls,
      x = w.x - w.width / 2,
      y = w.y,
      h = w.y + w.height,
      r = x + w.width
    const points = [
      { x, y },
      { x: r, y },
      { x: r, y: h },
      { x, y: h },
    ]
    points.forEach((p, i) => {
      if (
        i === 0 &&
        hasFloor(a) &&
        y === floor.y &&
        (floor.infinite || (x >= floor.x - half && r <= floor.x + half))
      )
        return
      base.createFixture(new Edge(p, points[(i + 1) % 4]), { friction: 0.45, userData: 'wall' })
    })
  }
  const oldFloor = previous && surface(previous.assembly)
  const floorChanged =
    !!previous &&
    hasFloor(a) &&
    (!hasFloor(previous.assembly) ||
      oldFloor?.y !== floor.y ||
      oldFloor?.x !== floor.x ||
      oldFloor?.width !== floor.width ||
      oldFloor?.infinite !== floor.infinite)
  const starts = a.parts.map((o) => {
    const p = poseFor(o, previous)
    const old = previous?.assembly.parts.find((b) => b.id === o.id)
    const repositioned =
      old &&
      (old.y !== o.y ||
        old.width !== o.width ||
        old.height !== o.height ||
        old.angle !== o.angle ||
        modeOf(old) !== modeOf(o))
    if (previous && old && simulated(a, o) && (floorChanged || repositioned)) {
      const at = { ...o, x: p.x, y: p.y, angle: p.angle / rad }
      // A ground edit may alter the start pose without affecting a body
      // currently high above the ground. Only correct contact penetrations.
      const initial = aboveGround(a, old)
      const oldFrame = previous.frame.b[previous.assembly.parts.indexOf(old)]
      if (floorChanged && oldFrame && initial.y === o.y && old.y !== o.y) p.y = at.y = oldFrame.y
      p.y = aboveGround(a, at).y
    }
    return p
  })
  const kinds = a.parts.map((o) => (simulated(a, o) ? modeOf(o) : 'decorative'))
  const sets = new Map<string, number[]>()
  a.parts.forEach((o, i) => {
    const key = o.compound ? 'c' + o.compound + '-' + kinds[i] : 'o' + o.id
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key)!.push(i)
  })
  const bodies: Rigid[] = [],
    offsets: Point[] = [],
    angles: number[] = [],
    inertia: number[] = []
  const outlines: ReturnType<typeof contours>[] = []
  const liquids = a.waters?.filter((w) => simulated(a, w) && w.model === 'particles') ?? []
  const wet = a.waters?.filter((w) => simulated(a, w) && w.fill > 0 && w.model !== 'particles') ?? []
  for (const w of liquids)
    if (w.tank !== false) {
      const x = w.x - w.width / 2,
        y = w.y,
        r = x + w.width,
        h = y + w.height
      const walls = [
        { x, y: h },
        { x, y },
        { x: r, y },
        { x: r, y: h },
      ]
      for (let i = 1; i < walls.length; i++) {
        if (
          i === 2 &&
          hasFloor(a) &&
          Math.abs(y - floor.y) < 0.001 &&
          (floor.infinite || (x >= floor.x - half && r <= floor.x + half))
        )
          continue
        base.createFixture(new Edge(walls[i - 1], walls[i]), {
          friction: 0.24,
          restitution: 0.03,
          userData: 'tank',
        })
      }
    }
  for (const group of sets.values()) {
    const first = group[0],
      start = starts[first],
      kind = kinds[first]
    const dynamic = kind === 'dynamic'
    const rigid = world.createBody({
      type: dynamic ? 'dynamic' : kind === 'kinematic' ? 'kinematic' : 'static',
      position: { x: start.x, y: start.y },
      angle: start.angle,
      bullet: dynamic,
      fixedRotation: dynamic && group.some((i) => a.parts[i].fixedRotation),
      gravityScale: a.parts[first].gravityScale ?? 1,
      angularDamping: a.parts[first].spinDrag ?? 0,
      linearDamping: a.parts[first].linearDamping ?? 0,
    })
    let total = 0,
      mx = 0,
      my = 0,
      moment = 0,
      px = 0,
      py = 0
    for (const i of group) {
      const o = a.parts[i],
        s = starts[i],
        off = rotate(minus(s, start), -start.angle),
        angle = s.angle - start.angle
      bodies[i] = rigid
      offsets[i] = off
      angles[i] = angle
      inertia[i] = dynamic ? rotationalInertia(o) : 0
      if (kind === 'decorative') continue
      const material = {
        density: 1,
        friction: o.friction,
        restitution: o.bounce,
        userData: i,
        isSensor: kind === 'sensor',
        filterCategoryBits: 1 << (o.collisionGroup ?? 0),
        filterMaskBits: o.collisionShape === 'none' ? 0 : (o.collisionMask ?? 255) | 256,
      }
      const pieces = o.shape === 'polygon' ? convexPieces(o.vertices) : []
      const local = (v: Point) => plus(off, rotate(v, angle))
      const hit = collider(o)
      if (hit.shape === 'disk') rigid.createFixture(new Circle(off, hit.width / 2), material)
      else if (hit.shape === 'box')
        rigid.createFixture(new Box(hit.width / 2, hit.height / 2, off, angle), material)
      else if (hit.shape === 'track')
        rigid.createFixture(new Chain(o.vertices.map(local), false), material)
      else for (const piece of pieces) rigid.createFixture(new Polygon(piece.map(local)), material)
      if (dynamic && (wet.length || liquids.length)) outlines[i] = contours(o, pieces)
      total += o.mass
      mx += o.mass * off.x
      my += o.mass * off.y
      px += o.mass * s.vx
      py += o.mass * s.vy
      moment += inertia[i] + o.mass * (off.x ** 2 + off.y ** 2)
    }
    if (dynamic) {
      const center = { x: mx / total, y: my / total }
      rigid.setMassData({ mass: total, center, I: moment })
      rigid.setLinearVelocity({ x: px / total, y: py / total })
      if (!rigid.isFixedRotation()) {
        let angular = 0
        const c = rigid.getWorldCenter()
        for (const i of group) {
          const s = starts[i]
          angular += inertia[i] * s.spin + a.parts[i].mass * ((s.x - c.x) * s.vy - (s.y - c.y) * s.vx)
        }
        const I = moment - total * (center.x ** 2 + center.y ** 2)
        rigid.setAngularVelocity(group.length === 1 ? start.spin : angular / Math.max(1e-10, I))
      }
    } else if (kind === 'kinematic') {
      rigid.setLinearVelocity({ x: start.vx, y: start.vy })
      rigid.setAngularVelocity(start.spin)
    }
  }
  const center = (i: number) => bodies[i].getWorldPoint(offsets[i])
  const angle = (i: number) => bodies[i].getAngle() + angles[i]
  const velocity = (i: number, p: Point) => bodies[i].getLinearVelocityFromWorldPoint(p)
  const localAnchor = (i: number, p: Point) => plus(offsets[i], rotate(p, angles[i]))
  return {
    world,
    base,
    bodies,
    kinds,
    center,
    angle,
    velocity,
    localAnchor,
    inertia,
    wet,
    liquids,
    outlines,
  }
}
export type Dynamics = ReturnType<typeof createBodies>
export function inverseInertia(b: Rigid) {
  if (!b.isDynamic() || b.isFixedRotation()) return 0
  return 1 / Math.max(1e-8, b.getInertia() - b.getMass() * distance(b.getLocalCenter(), zero) ** 2)
}
