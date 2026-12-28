import {
  aboveGround,
  collider,
  constrain,
  modeOf,
  plus,
  rotate,
  support,
  type Part,
  type Point,
  type Assembly,
} from './assembly.ts'
import { simulated, surface, type Sheet } from './environment.ts'
import type { Frame } from './physics.ts'

const angle = Math.PI / 180
export const geometryChanged = (o: Part, old?: Part) =>
  !old ||
  o.x !== old.x ||
  o.y !== old.y ||
  o.width !== old.width ||
  o.height !== old.height ||
  o.angle !== old.angle ||
  o.collisionShape !== old.collisionShape ||
  o.shape !== old.shape

export function measuredParts(a: Assembly, f?: Frame) {
  return a.parts.map((o, i) => {
    const s = f?.b[i]
    return s ? { ...o, x: s.x, y: s.y, angle: s.angle / angle } : o
  })
}
function edges(o: Part) {
  const u = o.width / 2,
    v = o.height / 2
  const points = (
    o.shape === 'box'
      ? [
          { x: -u, y: -v },
          { x: u, y: -v },
          { x: u, y: v },
          { x: -u, y: v },
        ]
      : o.vertices
  ).map((p) => plus(o, rotate(p, o.angle * angle)))
  if (o.shape !== 'track') points.push(points[0])
  return points
}
// Vertical translation at first separation. For a pair of straight edges
// the height difference is linear in x, so its extrema occur at an endpoint.
// For a circle include the normal contact point in the interior of the edge.
function clearHeight(o: Part, base: Part) {
  if (o.shape === 'disk' && base.shape === 'disk') {
    const dy = Math.sqrt(Math.max(0, ((o.width + base.width) / 2) ** 2 - (o.x - base.x) ** 2))
    return dy > Math.abs(o.y - base.y) ? base.y + dy - o.y : 0
  }
  let top = -Infinity,
    bottom = Infinity
  function over(x: number, y: number) {
    top = Math.max(top, y - x)
    bottom = Math.min(bottom, y - x)
  }
  if (o.shape === 'disk' || base.shape === 'disk') {
    const first = o.shape === 'disk',
      disk = first ? o : base,
      r = disk.width / 2
    const v = edges(first ? base : o)
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1],
        b = v[i],
        dx = b.x - a.x,
        dy = b.y - a.y
      const offset = (r * dy) / Math.hypot(dx, dy)
      const probe = (t: number) => {
        const x = a.x + t * dx,
          y = a.y + t * dy
        if (Math.abs(x - disk.x) >= r) return
        const h = Math.sqrt(Math.max(0, r * r - (x - disk.x) ** 2))
        const d = first ? y - disk.y : disk.y - y
        over(0, d + h)
        over(0, d - h)
      }
      probe(0)
      probe(1)
      if (Math.abs(dx) > 1e-9) {
        probe(constrain((disk.x + offset - a.x) / dx, 0, 1))
        probe(constrain((disk.x - offset - a.x) / dx, 0, 1))
      }
    }
  } else {
    const one = edges(o),
      two = edges(base)
    function check(points: Point[], line: Point[], reverse: boolean) {
      for (const p of points)
        for (let i = 1; i < line.length; i++) {
          const u = line[i - 1],
            v = line[i],
            d = v.x - u.x
          if (Math.abs(d) < 1e-9) continue
          const s = (p.x - u.x) / d
          if (s < 0 || s > 1) continue
          const y = u.y + (v.y - u.y) * s
          if (reverse) over(y, p.y)
          else over(p.y, y)
        }
    }
    check(one, two, false)
    check(two, one, true)
  }
  return top > 1e-5 && bottom < -1e-5 ? top : 0
}
function collidable(s: Sheet, o: Part) {
  return simulated(s, o) && !['decorative', 'sensor'].includes(modeOf(o)) && o.collisionShape !== 'none'
}
export function mutuallySolid(a: Part, b: Part) {
  return (
    !!(
      (a.collisionMask ?? 255) & (1 << (b.collisionGroup ?? 0)) &&
      (b.collisionMask ?? 255) & (1 << (a.collisionGroup ?? 0))
    ) && !(a.compound && a.compound === b.compound)
  )
}
export function place(s: Sheet, input: Part, others: Part[]) {
  if (!collidable(s, input)) return input
  const o = aboveGround(s, input)
  if (o.shape === 'track') return o
  const candidates = others.filter((p) => p.id !== o.id && collidable(s, p) && mutuallySolid(o, p))
  let y = o.y
  for (let i = 0; i < candidates.length; i++) {
    let lift = 0
    const body = collider({ ...o, y })
    for (const p of candidates) {
      if (y - support(body) >= p.y + support({ ...p, angle: p.angle + 180 }) - 1e-6) continue
      if (y + support({ ...body, angle: body.angle + 180 }) <= p.y - support(p) + 1e-6) continue
      lift = Math.max(lift, clearHeight(body, collider(p)))
    }
    if (!lift) break
    y += lift
  }
  return y === o.y ? o : { ...o, y: Math.min(200, y) }
}

// Initial hand-drawn contacts are resolved only on the newly created body.
// This must never be re-run on all moving objects during an unrelated edit.
export function placeNew(a: Assembly, old?: Assembly, frame?: Frame): Assembly {
  const current = old ? measuredParts(old, frame) : []
  const byId = new Map(current.map((o) => [o.id, o]))
  const placed = a.parts.filter((o) => o.fixed || byId.has(o.id)).map((o) => byId.get(o.id) ?? o)
  const parts = a.parts.map((o) => {
    if (o.fixed || byId.has(o.id) || o.compound) return o
    const next = place(a, o, placed)
    placed.push(next)
    return next
  })
  return { ...a, parts }
}
export function freeSlot(s: Sheet, input: Part, others: Part[]) {
  const floor = surface(s)
  let best = input,
    score = Infinity
  const step = Math.min(input.width + 0.26, floor.width / 2)
  const half = Math.max(0, (floor.width - input.width) / 2)
  for (let k = 0; k <= Math.min(32, Math.ceil(floor.width / step) * 2 + 2); k++) {
    const n = Math.ceil(k / 2) * (k % 2 === 1 ? -1 : 1)
    const x = constrain(
      input.x + step * n,
      Math.max(-200, floor.x - half),
      Math.min(200, floor.x + half),
    )
    let test = place(s, { ...input, x }, others)
    if (test.y > input.y)
      test = place(s, { ...test, y: Math.min(200, test.y + (input.fixed ? 0.65 : 0.2)) }, others)
    const cost = 2 * Math.abs(test.y - input.y) + 0.08 * Math.abs(x - input.x)
    if (cost < score) {
      best = test
      score = cost
    }
    if (cost === 0) break
  }
  return best
}

// Translate a selection as a unit. Shifting each member separately would
// change lever arms and deform compounds when a duplicate meets the floor.
export function groupOffset(s: Sheet, members: Part[], occupied: Part[], preferred: Point) {
  if (!members.length) return preferred
  const floor = surface(s)
  const box = s.walls?.enabled ? s.walls : undefined
  const span = (o: Part) =>
    o.shape === 'disk' ? o.width / 2 : Math.max(o.width / 2, Math.hypot(o.width, o.height) * 0.5)
  const left = Math.min(...members.map((o) => o.x - span(o)))
  const right = Math.max(...members.map((o) => o.x + span(o)))
  const step = Math.max(0.35, Math.min(right - left + 0.18, 3.5))
  const minX = box ? box.x - box.width / 2 : -200
  const maxX = box ? box.x + box.width / 2 : 200
  const x0 = constrain(preferred.x, minX - left, maxX - right)
  let best: Point | undefined,
    cost = Infinity
  for (let k = 0; k < 22; k++) {
    const dx = x0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step
    if (left + dx < minX - 1e-6 || right + dx > maxX + 1e-6) continue
    const hidden = Math.max(
      0,
      floor.x - floor.width / 2 - left - dx,
      right + dx - floor.x - floor.width / 2,
    )
    const price = Math.abs(dx - preferred.x) + hidden * 3
    if (price >= cost) continue
    let dy = preferred.y
    let ok = false
    for (let r = 0; r < 16; r++) {
      let lift = 0
      for (const m of members) {
        const o = { ...m, x: m.x + dx, y: m.y + dy }
        const candidate = place(s, o, occupied)
        lift = Math.max(lift, candidate.y - o.y)
      }
      if (lift < 1e-5) {
        ok = true
        break
      }
      dy += lift + 0.025
    }
    if (
      !ok ||
      members.some(
        (o) =>
          o.y + dy > 200 ||
          o.y + dy < -200 ||
          (box && o.y + dy + support({ ...o, angle: o.angle + 180 }) > box.y + box.height),
      )
    )
      continue
    const value = price + 2.5 * Math.abs(dy - preferred.y)
    if (value < cost) {
      cost = value
      best = { x: dx, y: dy }
    }
    if (value === 0) break
  }
  return best
}
