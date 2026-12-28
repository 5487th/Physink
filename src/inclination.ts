import { frozen } from './environment.ts'
import { edited, limit, type Assembly, type Part } from './assembly.ts'

export function rampInfo(o: Part) {
  if (o.shape !== 'polygon' || !o.fixed || o.vertices.length !== 3 || o.angle !== 0) return
  const v = o.vertices.map((p) => ({ x: p.x + o.x, y: p.y + o.y })).sort((a, b) => a.y - b.y)
  const top = v[2],
    toe = v.slice(0, 2).sort((a, b) => Math.abs(b.x - top.x) - Math.abs(a.x - top.x))[0]
  if (Math.abs(top.x - toe.x) < 0.25 || Math.abs(v[0].y - v[1].y) > o.height * 0.13) return
  const slope = (top.y - toe.y) / (top.x - toe.x)
  return { top, toe, slope, angle: (Math.atan(Math.abs(slope)) * 180) / Math.PI }
}
// Change height relative to the ramp's base. A disc or block already resting
// against the surface follows it. Detached objects stay at their coordinates.
export function tilt(a: Assembly, id: string, degrees?: number, given = true): Assembly {
  const o = a.parts.find((p) => p.id === id)
  const info = o && rampInfo(o)
  if (!o || !info || frozen(a, o)) return a
  const { top, toe, slope } = info
  const ratio = degrees && degrees < 89 ? Math.tan((degrees * Math.PI) / 180) / Math.abs(slope) : 1
  const next = edited(o, 'height', o.height * ratio)
  if (next === o) return a
  next.y = limit('y', toe.y + ((o.y - toe.y) * next.height) / o.height)
  if (!given) next.supplied = o.supplied
  const m = (slope * next.height) / o.height
  const parts = a.parts.map((b) => {
    if (b.id === id) return next
    if (
      b.fixed ||
      frozen(a, b) ||
      (b.shape !== 'disk' && b.shape !== 'box') ||
      b.x < Math.min(top.x, toe.x) ||
      b.x > Math.max(top.x, toe.x)
    )
      return b
    const at = (k: number) => toe.y + k * (b.x - toe.x) + (b.height / 2) * Math.hypot(1, k)
    const gap = b.y - at(slope)
    if (gap < -0.53 * b.height || gap > 0.55 * b.height) return b
    const align = b.shape === 'box' && !b.supplied.includes('angle') && gap < 0.24 * b.height
    return {
      ...b,
      y: limit('y', at(m) + (gap < 0.09 * b.height ? 0.012 : gap)),
      angle: align ? (Math.atan(m) * 180) / Math.PI : b.angle,
    }
  })
  return { ...a, parts }
}
export function rescale(a: Assembly, newScale: number): Assembly {
  const k = a.pixelsPerMeter / newScale
  // Recalibration keeps authored pixels aligned. Scale spatial fields only,
  // keeping inputs in SI (mass, speed, force, angular limits) unchanged.
  const length = (n?: number) => (n === undefined ? undefined : n * k)
  const point = <T extends { x: number; y: number }>(p: T) => ({ ...p, x: p.x * k, y: p.y * k })
  return {
    ...a,
    pixelsPerMeter: newScale,
    ground: a.ground && { ...point(a.ground), width: a.ground.width * k },
    walls: a.walls && { ...point(a.walls), width: a.walls.width * k, height: a.walls.height * k },
    waters: a.waters?.map((water) => ({
      ...point(water),
      width: water.width * k,
      height: water.height * k,
      initialFluid: water.initialFluid && {
        ...water.initialFluid,
        step: water.initialFluid.step * k,
        values: water.initialFluid.values.map((v, i) => (i % 4 < 2 ? v * k : v)),
      },
    })),
    parts: a.parts.map((o) => ({
      ...o,
      x: o.x * k,
      y: o.y * k,
      inkPose: o.inkPose && {
        ...point(o.inkPose),
        width: o.inkPose.width * k,
        height: o.inkPose.height * k,
      },
      pivotX: length(o.pivotX),
      pivotY: length(o.pivotY),
      width: o.shape === 'track' ? Math.max(0.08, o.width * k) : o.width * k,
      height: o.shape === 'track' ? Math.max(0.08, o.height * k) : o.height * k,
      vertices: o.vertices.map((p) => ({ x: p.x * k, y: p.y * k })),
    })),
    links: a.links.map((l) => {
      const linear = l.type === 'slider' || l.type === 'distance' || l.type === 'spring'
      return {
        ...point(l),
        length: l.length * k,
        lower: linear ? length(l.lower) : l.lower,
        upper: linear ? length(l.upper) : l.upper,
        offsetA: l.offsetA && point(l.offsetA),
        offsetB: l.offsetB && point(l.offsetB),
        groundA: l.groundA && point(l.groundA),
        groundB: l.groundB && point(l.groundB),
        initialNodes: l.initialNodes?.map(point),
      }
    }),
  }
}
