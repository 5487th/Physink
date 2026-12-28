import { collider, type Assembly, type Point } from './assembly.ts'
import { hasFloor, surface } from './environment.ts'
import type { Dynamics } from './dynamics.ts'

export type ParticleSet = {
  x: Float64Array
  y: Float64Array
  oldX: Float64Array
  oldY: Float64Array
  count: number
  radius: number
}
function boxContact(x: number, y: number, w: number, h: number, r: number, p: Point) {
  const dx = Math.abs(x) - w,
    dy = Math.abs(y) - h
  if (dx >= r || dy >= r) return false
  if (dx > 0 && dy > 0) {
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d >= r) return false
    p.x = x + Math.sign(x) * dx * (r / d - 1)
    p.y = y + Math.sign(y) * dy * (r / d - 1)
  } else {
    p.x = dx > dy ? (x < 0 ? -1 : 1) * (w + r) : x
    p.y = dx > dy ? y : (y < 0 ? -1 : 1) * (h + r)
  }
  return true
}

function pathContact(x: number, y: number, v: Point[], track: boolean, r: number, p: Point) {
  let inside = false,
    d = Infinity,
    nx = 0,
    ny = 0
  for (let k = track ? 1 : 0; k < v.length; k++) {
    const a = v[(k + v.length - 1) % v.length],
      b = v[k]
    const dx = b.x - a.x,
      dy = b.y - a.y
    if (!track && a.y > y !== b.y > y && x < ((y - a.y) * dx) / dy + a.x) inside = !inside
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    const u = a.x + t * dx,
      w = a.y + t * dy
    const gap = (x - u) ** 2 + (y - w) ** 2
    if (gap < d) {
      d = gap
      nx = u
      ny = w
    }
  }
  if (!inside && d >= r * r) return false
  const s = (inside ? -r : r) / Math.sqrt(Math.max(1e-13, d))
  p.x = nx + (x - nx) * s
  p.y = ny + (y - ny) * s
  return true
}

// Collision projection is carried out in each body's own frame. Static
// strokes may be open, polygons may be concave, sensors do not block flow.
export function fluidBoundary(a: Assembly, d: Dynamics) {
  const floor = hasFloor(a) ? surface(a) : undefined
  const walls = a.walls?.enabled ? a.walls : undefined
  const vessels = d.liquids
    .filter((w) => w.tank !== false)
    .map((w) => ({
      left: w.x - w.width / 2,
      right: w.x + w.width / 2,
      bottom: w.y,
      top: w.y + w.height,
    }))
  const obstacles = a.parts.flatMap((o, i) => {
    if (
      o.fluid === false ||
      ['decorative', 'sensor'].includes(d.kinds[i]) ||
      o.collisionShape === 'none'
    )
      return []
    const hit = collider(o)
    return [
      {
        i,
        shape: hit.shape,
        w: hit.width / 2,
        h: hit.height / 2,
        vertices: hit.vertices,
        span: Math.max(
          Math.hypot(hit.width, hit.height) / 2,
          ...hit.vertices.map((p) => Math.hypot(p.x, p.y)),
        ),
        x: o.x,
        y: o.y,
        c: 1,
        s: 0,
      },
    ]
  })
  const p = { x: 0, y: 0 }
  function prepare() {
    for (const obstacle of obstacles) {
      const { x, y } = d.center(obstacle.i)
      const angle = d.angle(obstacle.i)
      obstacle.x = x
      obstacle.y = y
      obstacle.c = Math.cos(angle)
      obstacle.s = Math.sin(angle)
    }
  }
  function project({ x, y, oldX, oldY, count, radius: r }: ParticleSet) {
    for (let k = 0; k < count; k++) {
      let u = x[k],
        v = y[k]
      for (const o of obstacles) {
        const dx = u - o.x,
          dy = v - o.y
        if (Math.abs(dx) > o.span + r || Math.abs(dy) > o.span + r) continue
        if (o.shape === 'disk') {
          const len2 = dx * dx + dy * dy
          if (len2 >= (o.w + r) ** 2) continue
          if (len2 < 1e-14) {
            v = o.y + o.w + r
            continue
          }
          const f = (o.w + r) / Math.sqrt(len2)
          u = o.x + dx * f
          v = o.y + dy * f
        } else {
          const lx = dx * o.c + dy * o.s,
            ly = dy * o.c - dx * o.s
          const hit =
            o.shape === 'box'
              ? boxContact(lx, ly, o.w, o.h, r, p)
              : pathContact(lx, ly, o.vertices, o.shape === 'track', r, p)
          if (hit) {
            u = o.x + p.x * o.c - p.y * o.s
            v = o.y + p.y * o.c + p.x * o.s
          }
        }
      }
      for (const w of vessels) {
        if (v < w.bottom - r || v > w.top + r || u < w.left - r || u > w.right + r) continue
        if (u < w.left + r) u = oldX[k] >= w.left ? w.left + r : w.left - r
        if (u > w.right - r) u = oldX[k] <= w.right ? w.right - r : w.right + r
        if (v < w.bottom + r) v = oldY[k] >= w.bottom ? w.bottom + r : w.bottom - r
      }
      if (walls) {
        u = Math.min(walls.x + walls.width / 2 - r, Math.max(u, walls.x - walls.width / 2 + r))
        v = Math.min(walls.y + walls.height - r, Math.max(v, walls.y + r))
      }
      if (
        floor &&
        v < floor.y + r &&
        (floor.infinite || Math.abs(u - floor.x) <= floor.width / 2) &&
        oldY[k] >= floor.y - r
      )
        v = floor.y + r
      x[k] = u
      y[k] = v
    }
  }
  return { prepare, project }
}
