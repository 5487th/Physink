import {
  assemblySchema,
  bounds,
  distance,
  edited,
  replacePart,
  type Assembly,
  type MaterialKey,
  type Part,
  type Point,
} from './assembly.ts'
import { frozen } from './environment.ts'
import { rampInfo, tilt } from './inclination.ts'
import type { InkLabel, InkUnit } from './labelOCR.ts'
import type { Reading } from './schema.ts'

export type InkUse = {
  label: InkLabel
  id?: string
  status:
    'estimate' | 'supplied' | 'ambiguous' | 'range' | 'unassigned' | 'conflict' | 'direction' | 'locked'
  axis?: Point
  // Review-only data. Never stored in a project or sent to a provider.
  applied?: { before: Part; after: Part }
}
type Direction = { id: string; center: Point; axis: Point }
export function labelBounds(unit: InkUnit): [number, number] {
  if (unit === '°') return [1, 85]
  if (unit === 'kg') return bounds.mass
  return unit === 'N' ? bounds.fx : bounds.vx
}
export function acceptsLabel(o: Part, unit: InkUnit) {
  return unit === '°' ? !!rampInfo(o) : !o.fixed
}
function keys(unit: InkUnit): MaterialKey[] {
  if (unit === 'kg') return ['mass']
  if (unit === '°') return ['height']
  return unit === 'N' ? ['fx', 'fy'] : ['vx', 'vy']
}
function values(label: InkLabel, axis?: Point) {
  return axis ? [axis.x, axis.y].map((n) => Math.round(n * label.value * 1e5) / 1e5) : [label.value]
}
export function applyInkLabel(a: Assembly, use: InkUse, given: boolean): Assembly | undefined {
  const { label, id, axis } = use
  const [min, max] = labelBounds(label.unit)
  const o = id && a.parts.find((p) => p.id === id)
  if (
    !o ||
    frozen(a, o) ||
    !acceptsLabel(o, label.unit) ||
    !Number.isFinite(label.value) ||
    label.value < min ||
    label.value > max
  )
    return
  let result: Assembly
  if (label.unit === '°') {
    result = tilt(a, o.id, label.value, given)
    // A resize limit may make a steep requested angle impossible.
    const reached = rampInfo(result.parts.find((p) => p.id === o.id)!)?.angle
    if (reached === undefined || Math.abs(reached - label.value) > 0.05) return
  } else {
    const numbers = values(label, axis)
    let updated = o
    for (const [i, key] of keys(label.unit).entries()) {
      const n = numbers[i]
      if (!Number.isFinite(n)) return
      updated = given ? edited(updated, key, n) : { ...updated, [key]: n }
    }
    result = replacePart(a, updated)
  }
  return assemblySchema.safeParse(result).success ? result : undefined
}

// Resolve all targets before changing geometry. Moving a ramp cannot change
// which body receives a neighbouring mass. Uncertain matches stay in review.
export function combineInk(a: Assembly, labels: InkLabel[], directions: Direction[], reading?: Reading) {
  let scene = a
  const origin = a.origin
  const uses: InkUse[] = []
  if (!origin || !labels.length) return { scene, uses }
  const scale = a.pixelsPerMeter
  for (const label of labels.slice(0, 24)) {
    const { unit } = label
    const at = { x: (label.x - origin.x) / scale, y: (origin.y - label.y) / scale }
    const vector = unit === 'N' || unit === 'm/s'
    const arrow = vector
      ? directions
          .filter((d) => distance(d.center, label) <= Math.max(112, label.width * 1.6))
          .sort((x, y) => distance(x.center, label) - distance(y.center, label))[0]
      : undefined
    const ranked = a.parts
      .filter((p) => acceptsLabel(p, unit) && (!arrow || p.id === arrow.id))
      .map((body) => ({ body, d: distance(body, at) - Math.max(body.width, body.height) / 2 }))
      .sort((x, y) => x.d - y.d)
    const target = ranked[0]
    const axis = arrow?.axis
    const use: InkUse = { label, axis, id: target?.body.id, status: 'estimate' }
    uses.push(use)
    if (!target || (!arrow && target.d * scale > Math.max(165, label.width * 1.8))) {
      use.status = 'unassigned'
      use.id = undefined
    } else if (frozen(a, target.body)) {
      use.status = 'locked'
    } else if (keys(unit).some((key) => target.body.supplied.includes(key))) {
      use.status = 'supplied'
    } else if (vector && !axis) {
      use.status = 'direction'
    } else if (ranked[1] && ranked[1].d - target.d < Math.max(4, label.height * 0.24) / scale) {
      use.status = 'ambiguous'
    } else if (reading) {
      const key = unit === '°' ? 'angle' : unit === 'kg' ? 'm' : unit === 'N' ? 'force' : 'v'
      const detected = reading.measurements.find((m) => m.key === key)?.value
      if (detected !== undefined && ranked.length === 1 && Math.abs(detected - label.value) > 0.01)
        use.status = 'conflict'
    }
  }
  for (const use of uses) {
    if (use.status !== 'estimate') continue
    if (
      uses.some(
        (x) =>
          x !== use &&
          x.id === use.id &&
          x.label.unit === use.label.unit &&
          x.label.value !== use.label.value,
      )
    ) {
      use.status = 'ambiguous'
      continue
    }
    const result = assignLabel(scene, use, false)
    if (result) {
      use.applied = result.use.applied
      scene = result.scene
    } else use.status = 'range'
  }
  return { scene, uses }
}

// Undo the contribution of a single reading, preserving unrelated inspector
// changes. If the student has since edited the measured field, that edit wins.
export function clearReading(a: Assembly, use: InkUse): Assembly {
  if (!use.applied) return a
  const { before, after } = use.applied
  const current = a.parts.find((o) => o.id === after.id)
  const affected = keys(use.label.unit)
  if (
    !current ||
    frozen(a, current) ||
    affected.some(
      (key) =>
        Math.abs(current[key] - after[key]) > 1e-7 ||
        current.supplied.includes(key) !== after.supplied.includes(key),
    )
  )
    return a
  let scene = a
  if (use.label.unit === '°') {
    const original = rampInfo(before),
      now = rampInfo(current),
      previous = rampInfo(after)
    if (!original || !now || !previous || Math.abs(now.angle - previous.angle) > 0.05) return a
    scene = tilt(a, current.id, original.angle, false)
  }
  const body = { ...scene.parts.find((p) => p.id === current.id)! }
  if (use.label.unit !== '°') for (const key of affected) body[key] = before[key]
  for (const prop of ['supplied', 'overrides'] as const) {
    const keep = (body[prop] ?? []).filter((key) => !affected.includes(key))
    const restored = [...keep, ...(before[prop] ?? []).filter((key) => affected.includes(key))]
    if (prop === 'overrides' && !restored.length && !before[prop]) delete body.overrides
    else body[prop] = restored
  }
  const restored = replacePart(scene, body)
  return assemblySchema.safeParse(restored).success ? restored : a
}

export function assignLabel(a: Assembly, use: InkUse, given = true) {
  const base = clearReading(a, use)
  const before = base.parts.find((p) => p.id === use.id)
  if (!before) return
  const scene = applyInkLabel(base, use, given)
  if (!scene) return
  const after = scene.parts.find((p) => p.id === use.id)!
  return { scene, use: { ...use, applied: { before, after } } }
}
