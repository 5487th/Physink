import type { Water } from './environment'
import type { Frame } from './physics'
import type { Point } from './assembly'

type Geometry = { surface: string; drops: string; count: number; area: number }
const cache = new WeakMap<Float32Array | number[], Geometry>()
const number = (v: number) => String(Math.round(v * 1000) / 1000)
const point = (p: Point) => number(p.x) + ' ' + number(p.y)

// Marching squares on a compact density field. It covers the occupied
// cells only, so a single far-away droplet cannot allocate a giant grid.
export function waterInk(w: Water, frame?: Frame): Geometry | undefined {
  const state = frame?.fluids?.find((q) => q.id === w.id) ?? w.initialFluid
  if (!state || w.model !== 'particles') return
  const { step, values } = state
  const last = cache.get(values)
  if (last && !!last.drops === !!w.dots) return last
  const count = values.length / 4
  const area = count * step * step * Math.sqrt(3) * 0.5
  const scale = step / 2,
    offset = w.x - w.width / 2,
    top = w.y + w.height
  const field = new Map<number, number>()
  const stride = 16777216
  const r = number(step * 0.23),
    diam = number(step * 0.46)
  const dot = 'a' + r + ' ' + r + ' 0 1 0 ' + diam + ' 0a' + r + ' ' + r + ' 0 1 0 -' + diam + ' 0z'
  let drops = ''
  for (let k = 0; k < values.length; k += 4) {
    const x = (values[k] - offset) / scale,
      y = (top - values[k + 1]) / scale
    const i = Math.floor(x),
      j = Math.floor(y)
    if (w.dots) drops += 'M' + number(x * scale - step * 0.23) + ' ' + number(y * scale) + dot
    for (let v = j - 3; v <= j + 3; v++)
      for (let u = i - 3; u <= i + 3; u++) {
        const amount = 1 - ((x - u) ** 2 + (y - v) ** 2) / 5
        if (amount <= 0) continue
        const key = v * stride + u
        field.set(key, (field.get(key) ?? 0) + amount * amount)
      }
  }
  const threshold = 0.52
  const edges = new Map<number, { p: Point; next: number[] }>()
  const link = (i: number, j: number) => {
    edges.get(i)!.next.push(j)
    edges.get(j)!.next.push(i)
  }
  const cells = new Set<number>()
  for (const [k, v] of field)
    if (v >= threshold) {
      cells.add(k)
      cells.add(k - 1)
      cells.add(k - stride)
      cells.add(k - stride - 1)
    }
  for (const key of cells) {
    const a = field.get(key) ?? 0
    const b = field.get(key + 1) ?? 0,
      c = field.get(key + stride + 1) ?? 0,
      d = field.get(key + stride) ?? 0
    if (
      (a >= threshold && b >= threshold && c >= threshold && d >= threshold) ||
      (a < threshold && b < threshold && c < threshold && d < threshold)
    )
      continue
    const y = Math.round(key / stride),
      x = key - y * stride
    const list: number[] = []
    function cross(k: number, u: number, v: number, x0: number, y0: number, vertical: boolean) {
      if (u >= threshold === v >= threshold) return
      if (!edges.has(k)) {
        const f = (threshold - u) / (v - u)
        const p = { x: (x0 + (vertical ? 0 : f)) * scale, y: (y0 + (vertical ? f : 0)) * scale }
        if (w.tank !== false) {
          const margin = 0.38 * step
          if (p.y >= 0 && p.y < w.height + margin && p.x >= -margin && p.x <= w.width + margin) {
            p.x = Math.max(0, Math.min(w.width, p.x))
            p.y = Math.min(w.height, p.y)
          }
        }
        edges.set(k, { p, next: [] })
      }
      list.push(k)
    }
    cross(2 * key, a, b, x, y, false)
    cross(2 * (key + 1) + 1, b, c, x + 1, y, true)
    cross(2 * (key + stride), d, c, x, y + 1, false)
    cross(2 * key + 1, a, d, x, y, true)
    if (list.length === 4 && a >= threshold) list.push(list.shift()!)
    for (let i = 1; i < list.length; i += 2) link(list[i - 1], list[i])
  }
  let surface = ''
  const seen = new Set<number>()
  for (const key of edges.keys()) {
    if (seen.has(key)) continue
    const path: Point[] = []
    let node: number | undefined = key
    while (node !== undefined && !seen.has(node)) {
      seen.add(node)
      const e: { p: Point; next: number[] } = edges.get(node)!
      path.push(e.p)
      node = e.next.find((x) => !seen.has(x))
    }
    if (path.length < 3) continue
    const mid = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
    surface += 'M' + point(mid(path.at(-1)!, path[0]))
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        q = path[(i + 1) % path.length]
      surface += 'Q' + point(p) + ' ' + point(mid(p, q))
    }
    surface += 'Z'
  }
  const geo = { surface, drops, count, area }
  cache.set(values, geo)
  return geo
}
