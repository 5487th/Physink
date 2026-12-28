import { constrain, type Point } from './assembly.ts'

type Region = { x: number; y: number; width: number; height: number }
function intersects(a: Region, b: Region) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// All positions are SVG coordinates in CSS pixels. Estimate a generous box for
// the local mono font and reserve it immediately, keeping layout deterministic
// without a DOM measurement or another render per physics sample.
export function captions(width: number, height: number) {
  const used: Region[] = []
  const reserve = (x: number, y: number, w: number, h: number) =>
    used.push({ x, y, width: w, height: h })
  const place = (label: string, anchors: Point[], optional = false) => {
    const w = Math.ceil(label.length * 6.8 + 10)
    if (w > width - 4 || height < 24) return
    const half = w / 2
    const tried = new Set<string>()
    const trial = (px: number, py: number) => {
      const x = constrain(px, half + 2, width - half - 2)
      const y = constrain(py, 15, height - 7)
      const k = Math.round(x) + ',' + Math.round(y)
      if (tried.has(k)) return
      tried.add(k)
      const box = { x: x - half, y: y - 13, width: w, height: 19 }
      if (used.some((r) => intersects(r, box))) return
      used.push(box)
      return { x, y }
    }
    for (const p of anchors) {
      const result = trial(p.x, p.y)
      if (result) return result
    }
    if (optional) return
    const p = anchors[0]
    for (const dy of [-20, 20, -40, 40, -60, 60]) {
      for (const dx of [0, -half, half]) {
        const result = trial(p.x + dx, p.y + dy)
        if (result) return result
      }
    }
  }
  return { reserve, place }
}
