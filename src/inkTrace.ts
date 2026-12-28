import { box, hull, loopShape, path, thin, type Outline } from './outline.ts'
import { distance, signedArea, type Point } from './assembly.ts'


// Notebook ink is isolated relative to the paper immediately around each
// pixel. This keeps a shadow or a grey page from becoming a giant filled body.
function inkMask(data: Uint8ClampedArray, w: number, h: number) {
  const n = w * h,
    lum = new Float32Array(n),
    mask = new Uint8Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) {
    const j = i * 4
    lum[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2]
    mean += lum[i]
  }
  const integral = new Float64Array((w + 1) * (h + 1)),
    s = w + 1
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (mean / n < 120) lum[i] = 255 - lum[i]
      row += lum[i]
      integral[(y + 1) * s + x + 1] = integral[y * s + x + 1] + row
    }
  }
  const r = Math.max(8, Math.round(Math.max(w, h) / 40))
  for (let y = 0; y < h; y++) {
    let count = 0
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - r),
        t = Math.max(0, y - r),
        b = Math.min(h, y + r + 1),
        a = Math.min(w, x + r + 1)
      const avg =
        (integral[b * s + a] + integral[t * s + l] - integral[b * s + l] - integral[t * s + a]) /
        ((a - l) * (b - t))
      const i = y * w + x
      if (lum[i] < avg - 36 || lum[i] < Math.max(mean / n, 255 - mean / n) * 0.47) {
        mask[i] = 1
        count++
      }
    }
    if (count > w * 0.93) mask.fill(0, y * w, (y + 1) * w)
  }
  return mask
}
function thicken(input: Uint8Array, w: number, r: number) {
  const mid = new Uint8Array(input.length),
    out = new Uint8Array(input.length)
  for (let i = 0; i < input.length; i++)
    if (input[i]) mid.fill(1, i - Math.min(r, i % w), i + 1 + Math.min(r, w - 1 - (i % w)))
  for (let i = 0; i < input.length; i++) if (mid[i]) for (let j = -r; j <= r; j++) out[i + w * j] = 1
  return out
}
function regions(mask: Uint8Array, w: number, h: number, color: number, min: number) {
  const visited = new Uint8Array(mask.length),
    queue = new Int32Array(mask.length)
  const sets: { boundary: Point[]; count: number }[] = []
  for (let start = 0; start < mask.length; start++) {
    if (visited[start] || mask[start] !== color) continue
    let tail = 1,
      edge = false
    visited[start] = 1
    queue[0] = start
    const boundary: Point[] = []
    for (let k = 0; k < tail; k++) {
      const i = queue[k],
        x = i % w,
        y = Math.floor(i / w)
      let border = false
      if (!x || !y || x === w - 1 || y === h - 1) edge = true
      for (const j of [i - 1, i + 1, i + w, i - w]) {
        if (mask[j] !== color) {
          border = true
          continue
        }
        if (visited[j] || (j === i - 1 && !x) || (j === i + 1 && x === w - 1)) continue
        visited[j] = 1
        queue[tail++] = j
      }
      if (border) boundary.push({ x, y })
    }
    if (tail >= min && (!edge || color === 1) && boundary.length > 4)
      sets.push({ boundary, count: tail })
  }
  return sets.sort((a, b) => b.count - a.count).slice(0, 60)
}
export function photoOutlines(data: Uint8ClampedArray, w: number, h: number) {
  const input = inkMask(data, w, h),
    size = Math.max(w, h)
  if (input.reduce((a, b) => a + b, 0) > w * h * 0.44) return []
  const r = Math.max(1, Math.round(size / 240)),
    mask = thicken(input, w, r)
  const result: Outline[] = []
  const minSize = Math.max(10, 0.034 * size)
  const holes = regions(mask, w, h, 0, minSize ** 2 * 0.36)
  for (const { boundary, count } of holes) {
    const p = hull(boundary),
      b = box(p)
    if (
      Math.min(b.width, b.height) < minSize * 0.76 ||
      Math.max(b.width, b.height) < minSize ||
      count / Math.abs(signedArea(p)) < 0.48
    )
      continue
    // Restore the approximate centreline after closing tiny gaps in the ink.
    const pts = p.map(({ x, y }) => ({
      x: b.center.x + (x - b.center.x) * (1 + (2 * r + 3) / b.width),
      y: b.center.y + (y - b.center.y) * (1 + (2 * r + 3) / b.height),
    }))
    const o = loopShape(pts)
    if (o) result.push(o)
  }
  for (const { boundary, count } of regions(mask, w, h, 1, minSize * 4)) {
    const b = box(boundary),
      p = hull(boundary),
      long = Math.max(b.width, b.height)
    if (
      long < minSize * 1.6 ||
      result.some(
        (o) =>
          Math.abs(o.center.x - b.center.x) < b.width / 2 &&
          Math.abs(o.center.y - b.center.y) < b.height / 2,
      )
    )
      continue
    // Dilation can make a row of handwritten digits look like a solid
    // polygon. A filled body also needs dense ink in the original mask.
    // A rotated thin line has a tall bounding box but a very small area
    // relative to the square of its length. Keep that case as a rail.
    const area = Math.abs(signedArea(p))
    const span = Math.hypot(b.width, b.height)
    const thinStroke = area < 0.058 * span * span
    let solid = false
    if (!thinStroke && count / area > 0.76 && Math.min(b.width, b.height) > minSize) {
      let ink = 0
      for (let y = b.top; y <= b.bottom; y++) {
        for (let x = b.left; x <= b.right; x++) ink += input[y * w + x]
      }
      solid = ink > area * 0.47
    }
    if (solid) {
      const o = loopShape(p)
      if (o) result.push(o)
    } else if (long > size * 0.12) {
      const byX = b.width > b.height
      const grouped = new Map<number, number[]>()
      for (const v of boundary) {
        const k = byX ? v.x : v.y,
          arr = grouped.get(k) ?? []
        arr.push(byX ? v.y : v.x)
        grouped.set(k, arr)
      }
      const m = [...grouped.keys()]
        .sort((a, b) => a - b)
        .map((k) => {
          const v = grouped.get(k)!,
            mid = (Math.max(...v) + Math.min(...v)) / 2
          return byX ? { x: k, y: mid } : { x: mid, y: k }
        })
      const rail = thin(m, Math.max(3, long * 0.035))
      if (rail.length >= 2 && rail.length <= 16 && distance(rail[0], rail.at(-1)!) > long * 0.7)
        result.push(path('track', rail))
    }
  }
  return finishOutlines(result, r)
}
export function finishOutlines(result: Outline[],r:number) {
  // A drawn angle arc can close a second small region at a ramp's toe.
  // Rejoin only neighboring pieces whose combined area fills one triangle.
  for (let i = 0; i < result.length; i++) {
    const a = result[i]
    if (a.type !== 'polygon' || a.points.length < 4) continue
    for (let j = i + 1; j < result.length; j++) {
      const b = result[j]
      if (b.type !== 'polygon' || b.width > a.width * 0.42 || b.height > a.height * 0.42) continue
      if (!a.points.some((q) => b.points.some((v) => distance(v, q) < r * 4 + 6))) continue
      const joined = hull([...a.points, ...b.points]),
        tri = loopShape(joined)
      if (tri?.type !== 'polygon' || tri.points.length !== 3) continue
      const area = Math.abs(signedArea(a.points)) + Math.abs(signedArea(b.points))
      if (area < Math.abs(signedArea(joined)) * 0.93) continue
      result[i] = tri
      result.splice(j, 1)
      break
    }
  }
  return result.filter((o) => {
    const largest = Math.max(...result.map((v) => Math.max(v.width, v.height)))
    const size = Math.max(o.width, o.height)
    if (size < largest * 0.075 && o.type !== 'disk') return false
    if (size < largest * 0.1 && Math.min(o.width, o.height) < size * 0.7) return false
    return true
  })
}
