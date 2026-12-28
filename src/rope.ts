import { Circle, RopeJoint, type Body } from 'planck'
import type { Link, Point } from './assembly.ts'
import { sagging } from './cables.ts'
import { zero, type Dynamics, type LiveState } from './dynamics.ts'
import { elastic, type Anchors } from './elastic.ts'
import type { JointSet } from './constraints.ts'

// Flexible links have N spans, N-1 discrete masses and no bending stiffness.
// Each inequality is unilateral. No compression force is applied to slack
// spans. The end-to-end limit controls the finite-iteration error with a
// heavy load. A cut removes that limit as well as the affected span.
export function makeCable(
  l: Link,
  d: Dynamics,
  group: JointSet,
  def: Anchors & { collideConnected: boolean },
  skip: Map<Body, Set<Body>>,
  prior?: LiveState,
) {
  const { world } = d
  const n = l.segments ?? 1,
    { bodyA: u, bodyB: v, localAnchorA, localAnchorB } = def
  const p = u.getWorldPoint(localAnchorA),
    q = v.getWorldPoint(localAnchorB)
  const maxLength = l.length * (1 + (l.stretch ?? 0))
  if (!group.broken && (u.isDynamic() || v.isDynamic())) {
    group.add(new RopeJoint({ ...def, maxLength }), 0)
  }
  const nodes: Body[] = []
  if (n > 1) {
    const old = prior?.assembly.links.find((x) => x.id === l.id)
    const saved = prior?.frame.cables?.find((c) => c.id === l.id)?.nodes
    const keep =
      old &&
      old.a === l.a &&
      old.b === l.b &&
      saved?.length === n - 1 &&
      old.length === l.length &&
      old.reconnect === l.reconnect
    const initial = keep ? saved : l.initialNodes?.length === n - 1 ? l.initialNodes : undefined
    const points: Point[] = initial ?? sagging(p, q, l.length, n)
    const mass = (l.ropeMass ?? 0.04) / (n - 1),
      radius = Math.min(0.05, l.length / n / 5)
    for (const [k, point] of points.entries()) {
      const node = world.createDynamicBody({
        position: point,
        linearVelocity: initial ? { x: initial[k].vx, y: initial[k].vy } : zero,
        fixedRotation: true,
        bullet: true,
      })
      node.createFixture(new Circle(radius), {
        density: mass / (Math.PI * radius * radius),
        friction: 0.35,
        filterCategoryBits: 256,
        filterMaskBits: l.ropeCollision === false ? 0 : 255,
        userData: 'rope',
      })
      // Ignore fixtures on attached bodies. A world attachment still leaves
      // the floor collidable because the base represents all boundaries.
      skip.set(node, new Set(u === d.base ? [v] : [u, v]))
      nodes.push(node)
    }
  }
  const chain = [u, ...nodes, v]
  for (let k = 1; k < chain.length; k++) {
    if (group.broken === k) continue
    const span = {
      bodyA: chain[k - 1],
      bodyB: chain[k],
      localAnchorA: k === 1 ? localAnchorA : zero,
      localAnchorB: k === chain.length - 1 ? localAnchorB : zero,
      collideConnected: true,
    }
    if (n > 1) group.add(new RopeJoint({ ...span, maxLength: maxLength / n }), k)
    if (l.stretch || l.damping) group.springs.push({ spring: elastic(l, span, () => 0, n), span: k })
  }
  return nodes
}
