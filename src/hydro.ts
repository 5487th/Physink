import { centroid, plus, rotate, signedArea, type Part, type Point } from './assembly.ts'
import type { Water } from './environment.ts'

// Clip each convex piece separately. This also handles a concave object's
// disconnected wetted areas. The slab thickness cancels in the area fraction.
function clip(input: Point[], axis: 'x' | 'y', value: number, dir: 1 | -1) {
  const output: Point[] = []
  if (!input.length) return output
  let a = input.at(-1)!,
    inside = (a[axis] - value) * dir >= 0
  for (const b of input) {
    const keep = (b[axis] - value) * dir >= 0
    if (keep !== inside) {
      const t = (value - a[axis]) / (b[axis] - a[axis])
      output.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
    if (keep) output.push(b)
    a = b
    inside = keep
  }
  return output
}
export function contours(o: Part, pieces: Point[][]) {
  const w = o.width / 2,
    h = o.height / 2
  const shapes =
    o.shape === 'disk'
      ? [
          Array.from({ length: 48 }, (_, i) => ({
            x: w * Math.cos((i * Math.PI) / 24),
            y: w * Math.sin((i * Math.PI) / 24),
          })),
        ]
      : o.shape === 'box'
        ? [
            [
              { x: -w, y: -h },
              { x: w, y: -h },
              { x: w, y: h },
              { x: -w, y: h },
            ],
          ]
        : pieces
  const radius = o.shape === 'disk' ? w : Math.max(...shapes.flat().map((v) => Math.hypot(v.x, v.y)))
  return { shapes, area: shapes.reduce((s, v) => s + Math.abs(signedArea(v)), 0), radius }
}
export function immersion(outline: ReturnType<typeof contours>, p: Point, r: number, w: Water) {
  if (!w.fill || !outline.area) return
  const left = w.x - w.width / 2,
    right = left + w.width,
    top = w.y + w.height * w.fill,
    { radius } = outline
  if (p.x + radius <= left || p.x - radius >= right || p.y + radius <= w.y || p.y - radius >= top) return
  if (p.x - radius >= left && p.x + radius <= right && p.y - radius >= w.y && p.y + radius <= top)
    return { fraction: 1, center: p }
  let x = 0,
    y = 0,
    area = 0
  for (const piece of outline.shapes) {
    let v = piece.map((q) => plus(p, rotate(q, r)))
    v = clip(clip(v, 'x', left, 1), 'x', right, -1)
    v = clip(clip(v, 'y', w.y, 1), 'y', top, -1)
    if (v.length < 3) continue
    const a = Math.abs(signedArea(v))
    if (a < 1e-7) continue
    const c = centroid(v)
    x += c.x * a
    y += c.y * a
    area += a
  }
  if (!area) return
  return { fraction: Math.min(1, area / outline.area), center: { x: x / area, y: y / area } }
}
export function displacedForce(o: Part, w: Water, g: number, fraction: number) {
  return w.density * g * (o.mass / (o.density ?? 1000)) * fraction
}
