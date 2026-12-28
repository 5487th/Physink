import { distance, constrain, signedArea, simple, type Point } from './assembly.ts'
import type { Mark } from './schema.ts'
export type Outline = {
  type: 'disk' | 'box' | 'polygon' | 'track' | 'rope' | 'spring' | 'rod' | 'arrow'
  points: Point[]
  center: Point
  width: number
  height: number
  angle: number
  inferred?: boolean
  inkId?: string
  inkIds?: string[]
}
export function box(pts: Point[]) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const p of pts) {
    left = Math.min(left, p.x)
    top = Math.min(top, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
  }
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
  }
}
export function coordinate(m: Mark, x: number, y: number): Point {
  const r = (m.rotation * Math.PI) / 180
  return { x: m.x + x * Math.cos(r) - y * Math.sin(r), y: m.y + x * Math.sin(r) + y * Math.cos(r) }
}
export function path(type: Outline['type'], pts: Point[]): Outline {
  const { center, width, height } = box(pts)
  return { type, center, width, height, angle: 0, points: pts }
}
function distToLine(q: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const f = constrain(((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return Math.hypot(q.x - a.x - f * dx, q.y - a.y - f * dy)
}
// Iterative Ramer–Douglas–Peucker with a hard work limit for very dense stylus input.
export function thin(p: Point[], tolerance: number) {
  if (p.length < 3) return p
  const keep = new Set([0, p.length - 1]),
    stack = [[0, p.length - 1]]
  while (stack.length && keep.size < 100) {
    const [l, r] = stack.pop()!
    let dist = tolerance,
      split = -1
    for (let i = l + 1; i < r; i++) {
      const d = distToLine(p[i], p[l], p[r])
      if (d > dist) {
        dist = d
        split = i
      }
    }
    if (split >= 0) {
      keep.add(split)
      stack.push([l, split], [split, r])
    }
  }
  return [...keep].sort((a, b) => a - b).map((i) => p[i])
}
export function hull(points: Point[]) {
  const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  function chain(seq: Point[]) {
    const stack: Point[] = []
    for (const p of seq) {
      while (stack.length >= 2) {
        const a = stack.at(-2)!,
          b = stack.at(-1)!
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break
        stack.pop()
      }
      stack.push(p)
    }
    return stack.slice(0, -1)
  }
  return chain(sorted).concat(chain(sorted.reverse()))
}
export function simplifyLoop(pts: Point[], tol: number) {
  let p = thin([...pts, pts[0]], tol).slice(0, -1)
  for (let i = p.length - 1; i >= 0 && p.length > 3; i--) {
    if (distToLine(p[i], p[(i + p.length - 1) % p.length], p[(i + 1) % p.length]) < tol) p.splice(i, 1)
  }
  return p
}
export function loopShape(points: Point[], rough = true): Outline | undefined {
  const b = box(points),
    { width: w, height: h, center } = b,
    size = Math.max(w, h)
  if (Math.min(w, h) < 5) return
  const area = Math.abs(signedArea(points)),
    fill = area / (w * h)
  if (fill < 0.1) return
  const radial = points.map((p) => Math.hypot((p.x - center.x) / (w / 2), (p.y - center.y) / (h / 2)))
  const err = Math.sqrt(radial.reduce((s, n) => s + (n - 1) ** 2, 0) / radial.length)
  const poly = simplifyLoop(
    points,
    rough ? Math.max(2, Math.min(size * 0.042, Math.min(w, h) * 0.15)) : size * 0.008,
  )
  if (poly.length >= 5 && err < 0.16 && fill > 0.57 && fill < 0.93 && w / h > 0.7 && w / h < 1.39) {
    const diameter = (w + h) * 0.5
    return { type: 'disk', center, width: diameter, height: diameter, angle: 0, points: [] }
  }
  if (poly.length === 4 && fill > 0.83)
    return { type: 'box', center, width: w, height: h, angle: 0, points: [] }
  if (poly.length < 3 || poly.length > 32 || !simple(poly)) return
  return path('polygon', poly)
}
function scanStroke(p: Point[]): Outline | undefined {
  const { width: w, height: h } = box(p),
    size = Math.max(w, h)
  const a = p[0],
    b = p.at(-1)!
  if (size < 20) return
  if (distance(a, b) < size * 0.27) {
    const shape = loopShape(p)
    if (shape) return shape
  }
  const v = thin(p, Math.max(3, size * 0.026))
  // A long shaft and a hooked tip on both sides form a pen-drawn arrow.
  if (
    v.length >= 3 &&
    distance(v[0], v[1]) > size * 0.65 &&
    v.slice(2).every((q) => distance(q, v[1]) < size * 0.42)
  ) {
    const d = v[1],
      dx = d.x - a.x,
      dy = d.y - a.y
    if (v.slice(2).some((q) => (q.x - d.x) * dx + (q.y - d.y) * dy < -0.045 * size ** 2))
      return { ...path('arrow', [a, d]), inferred: true }
  }
  if (v.length > 6 && distance(a, b) > size * 0.88) {
    const sides = v
      .slice(1, -1)
      .map((q) => Math.sign((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)))
    if (sides.filter((x, i) => i && x !== sides[i - 1]).length >= 4)
      return { ...path('spring', [a, b]), inferred: true }
  }
  if (size < 46 || v.length > 32) return
  return { ...path('track', v), inferred: true }
}
// Independent strokes often form one closed object. Merge only when the last
// endpoint returns to the first. Open strokes remain separate rails.
function joined(strokes: Point[][], ids: string[]) {
  const done = new Set<number>(),
    loops: Outline[] = []
  for (let i = 0; i < strokes.length; i++) {
    if (done.has(i)) continue
    const start = strokes[i]
    if (distance(start[0], start.at(-1)!) < 16) continue
    let pts = start
    const used = new Set([i])
    for (let j = 0; j < 12; j++) {
      const end = pts.at(-1)!
      let best = -1,
        flip = false,
        d = 13
      for (let k = i + 1; k < Math.min(i + 48, strokes.length); k++) {
        if (done.has(k) || used.has(k)) continue
        const next = strokes[k]
        const f = distance(end, next[0]),
          r = distance(end, next.at(-1)!)
        if (Math.min(f, r) < d) {
          best = k
          d = Math.min(f, r)
          flip = r < f
        }
      }
      if (best < 0) break
      const next = flip ? strokes[best].slice().reverse() : strokes[best]
      pts = pts.concat(next.slice(1))
      used.add(best)
      if (distance(pts[0], pts.at(-1)!) < 15) {
        const shape = loopShape(pts)
        if (shape) {
          loops.push({ ...shape, inkId: ids[i], inkIds: [...used].map((k) => ids[k]) })
          used.forEach((k) => done.add(k))
        }
        break
      }
    }
  }
  return { loops, rest: strokes.filter((_, i) => !done.has(i)) }
}
export function vectorOutlines(marks: Mark[]) {
  const result: Outline[] = [],
    strokes: Point[][] = []
  const small: Point[] = []
  const ids: string[] = []
  for (const m of marks) {
    if (m.joinedInto || m.annotation) continue
    if (m.type === 'text' || m.type === 'image') continue
    const before = result.length
    const { w, h } = m,
      coord = (x: number, y: number) => coordinate(m, x, y),
      a = coord(0, 0),
      b = coord(w, h)
    if (m.type === 'pencil') {
      const pts = m.points!,
        p: Point[] = []
      for (let i = 0; i < pts.length; i += 2) p.push(coord(pts[i], pts[i + 1]))
      const bb = box(p),
        size = Math.max(bb.width, bb.height)
      if (m.closed) {
        const pathPoints = thin(p, Math.max(0.8, size * 0.009))
        if (pathPoints.length > 3 && distance(pathPoints[0], pathPoints.at(-1)!) < 1) pathPoints.pop()
        if (pathPoints.length >= 3 && pathPoints.length <= 32 && simple(pathPoints))
          result.push({ ...path('polygon', pathPoints), inkId: m.id })
        continue
      }
      if (size < 46) small.push(bb.center)
      if (size < 18) continue
      const loop = distance(p[0], p.at(-1)!) < size * 0.27 ? loopShape(p) : undefined
      if (loop) result.push({ ...loop, inferred: true })
      else {
        strokes.push(p)
        ids.push(m.id)
      }
    } else if (m.type === 'line') {
      strokes.push([a, b])
      ids.push(m.id)
    } else if (m.type === 'triangle') result.push(path('polygon', [a, coord(0, h), b]))
    else if (m.type === 'rectangle' || m.type === 'circle') {
      const ratio = Math.abs(w / h)
      if (m.type === 'circle' && (ratio < 0.75 || ratio > 1.33)) {
        result.push(
          path(
            'polygon',
            Array.from({ length: 20 }, (_, i) =>
              coord(
                (w * (1 + Math.cos((i * Math.PI) / 10))) / 2,
                (h * (1 + Math.sin((i * Math.PI) / 10))) / 2,
              ),
            ),
          ),
        )
      } else {
        const disk = m.type === 'circle',
          d = (Math.abs(w) + Math.abs(h)) * 0.5
        result.push({
          type: disk ? 'disk' : 'box',
          center: coord(w / 2, h / 2),
          angle: -m.rotation,
          width: disk ? d : Math.abs(w),
          height: disk ? d : Math.abs(h),
          points: [],
        })
      }
    } else result.push(path(m.type, [a, b]))
    if (result.length > before) result[before].inkId = m.id
  }
  const { loops, rest } = joined(strokes, ids)
  result.push(...loops)
  for (const s of rest) {
    const o =
      scanStroke(s) ?? (s.length === 2 && distance(s[0], s[1]) > 18 ? path('track', s) : undefined)
    if (o) result.push({ ...o, inkId: ids[strokes.indexOf(s)] })
  }
  return result.filter((o) => {
    if (!o.inferred) return true
    const size = Math.max(o.width, o.height)
    if (size < 46 && small.filter((p) => distance(p, o.center) < 62).length >= 2) return false
    if (
      o.type === 'track' &&
      size < 70 &&
      result.some(
        (p) =>
          p.type === 'polygon' &&
          p.width > size * 4 &&
          Math.abs(box(p.points).right - o.center.x) < p.width * 0.3 &&
          Math.abs(box(p.points).bottom - o.center.y) < size,
      )
    )
      return false
    return true
  })
}
