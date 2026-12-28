import { distance, plus, rotate, hinged, type Point, type Link, type Assembly } from './assembly.ts'
import type { Frame } from './physics.ts'

// Start the cable in a gravity-aligned arc, approximately uniform in arc
// length. The intermediate masses then move freely under unilateral limits.
export function sagging(p: Point, q: Point, length: number, n: number) {
  const gap = distance(p, q)
  const bend = Math.abs(p.x - q.x) < Math.max(0.025, gap * 0.08)
  const point = (u: number, d: number) => ({
    x: p.x + (q.x - p.x) * u + (bend ? 4 * d * u * (1 - u) * 0.35 : 0),
    y: p.y + (q.y - p.y) * u - 4 * d * u * (1 - u),
  })
  if (gap >= length - 1e-6) return Array.from({ length: n - 1 }, (_, i) => point((i + 1) / n, 0))
  let lo = 0,
    hi = length
  const size = n * 8
  for (let j = 0; j < 20; j++) {
    const d = (lo + hi) / 2
    let prev = p,
      sum = 0
    for (let i = 1; i <= size; i++) {
      const next = point(i / size, d)
      sum += distance(prev, next)
      prev = next
    }
    if (sum < length) lo = d
    else hi = d
  }
  const nodes: Point[] = []
  let prev = p,
    s = 0
  for (let i = 1; i <= size && nodes.length < n - 1; i++) {
    const next = point(i / size, hi),
      span = distance(prev, next)
    while (nodes.length < n - 1 && s + span >= ((nodes.length + 1) * length) / n) {
      const part = (((nodes.length + 1) * length) / n - s) / (span || 1)
      nodes.push({ x: prev.x + part * (next.x - prev.x), y: prev.y + part * (next.y - prev.y) })
    }
    prev = next
    s += span
  }
  return nodes
}
export function endpoints(a: Assembly, l: Link, frame?: Frame) {
  function end(id: string, off?: Point) {
    const index = a.parts.findIndex((o) => o.id === id),
      initial = a.parts[index],
      b = frame?.b[index]
    if (!initial) return { x: l.x, y: l.y }
    const p = b ?? initial
    const pivot = hinged(l.type)
    const v =
      off ??
      (pivot
        ? rotate({ x: l.x - initial.x, y: l.y - initial.y }, (-initial.angle * Math.PI) / 180)
        : { x: 0, y: 0 })
    return plus(p, rotate(v, b?.angle ?? (initial.angle * Math.PI) / 180))
  }
  return { p: l.a ? end(l.a, l.offsetA) : { x: l.x, y: l.y }, q: end(l.b, l.offsetB) }
}
export function linkPoints(a: Assembly, l: Link, frame?: Frame) {
  const { p, q } = endpoints(a, l, frame)
  if (l.type === 'pulley') {
    const { groundA, groundB } = pulleySupports(a, l)
    return [p, groundA, groundB, q]
  }
  const nodes =
    l.type === 'rope'
      ? (frame?.cables?.find((c) => c.id === l.id)?.nodes ??
        l.initialNodes ??
        (distance(p, q) < l.length - 0.002 ? sagging(p, q, l.length, Math.max(8, l.segments ?? 8)) : []))
      : []
  return [p, ...nodes, q]
}

export function pulleySupports(a: Assembly, l: Link) {
  const { p, q } = endpoints(a, l)
  const y = Math.min(200, Math.max(p.y, q.y) + 2.4)
  const groundA = l.groundA ?? { x: p.x, y },
    groundB = l.groundB ?? { x: q.x, y }
  return {
    groundA,
    groundB,
    lengthA: Math.max(0.05, distance(p, groundA)),
    lengthB: Math.max(0.05, distance(q, groundB)),
  }
}
export function linkBreak(l: Link, frame?: Frame) {
  return frame?.joints?.find((j) => j.id === l.id)?.broken || l.cutAt || 0
}
export function brokenPaths(path: Point[], cutAt: number) {
  if (!cutAt) return [path]
  if (path.length < 3) {
    const [p, q] = path
    const center = (t: number) => ({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) })
    return [
      [p, center(0.33)],
      [center(0.67), q],
    ]
  }
  return [path.slice(0, cutAt), path.slice(cutAt)].filter((points) => points.length > 1)
}

export function sliderEnds(a: Assembly, l: Link, f?: Frame) {
  const { p } = endpoints(a, l, f)
  const i = a.parts.findIndex((o) => o.id === l.a)
  const rotation = f?.b[i]?.angle ?? ((a.parts[i]?.angle ?? 0) * Math.PI) / 180
  const point = (x: number) => plus(p, rotate({ x, y: 0 }, rotation + ((l.axis ?? 0) * Math.PI) / 180))
  return [point(l.lower ?? -2), point(l.upper ?? 2)]
}
export function coilPoints(p: Point, q: Point, n: number, size: number): Point[] {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    d = Math.hypot(dx, dy) || 1
  return Array.from({ length: 2 * n + 2 }, (_, i) => {
    const f = i / (2 * n + 1),
      r = (i % 2 ? 1 : -1) * (i === 0 || i === 2 * n + 1 ? 0 : Math.min(size, d / 10))
    return { x: p.x + dx * f - (dy * r) / d, y: p.y + dy * f + (dx * r) / d }
  })
}
export function jointPaths(
  a: Assembly,
  l: Link,
  f: Frame | undefined,
  project: (p: Point) => Point,
  size = 6,
) {
  const cut = linkBreak(l, f)
  const points = linkPoints(a, l, f).map(project)
  const start = points[0],
    end = points.at(-1)!
  const path =
    l.type === 'spring' && !cut
      ? coilPoints(start, end, l.coils ?? 8, size)
      : l.type === 'slider'
        ? sliderEnds(a, l, f).map(project)
        : points
  return { start, end, cut, points, path, lines: brokenPaths(path, cut) }
}
