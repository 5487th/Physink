import { z } from 'zod'
import {
  environment,
  bodyOptions,
  jointOptions,
  type MotionKind,
  hasFloor,
  surface,
  type Sheet,
} from './environment.ts'

export const maxParts = 32,
  maxLinks = 24
const pos = z.number().min(-200).max(200)
const id = z.string().regex(/^[A-Za-z0-9-]{1,48}$/)
const vertexSchema = z.strictObject({ x: pos, y: pos })
export type Point = z.infer<typeof vertexSchema>
export const shapes = ['disk', 'box', 'polygon', 'track'] as const
export const joints = [
  'rope',
  'spring',
  'rod',
  'pin',
  'torsion',
  'weld',
  'distance',
  'slider',
  'motor',
  'pulley',
] as const
export function hinged(type: Link['type']) {
  return ['pin', 'torsion', 'weld', 'motor', 'slider'].includes(type)
}
export const materialKeys = [
  'mass',
  'friction',
  'bounce',
  'vx',
  'vy',
  'fx',
  'fy',
  'angle',
  'drag',
  'width',
  'height',
  'x',
  'y',
  'spin',
] as const
export type MaterialKey = (typeof materialKeys)[number]
export const bounds: Record<MaterialKey, [number, number]> = {
  mass: [0.1, 100],
  friction: [0, 1],
  bounce: [0, 1],
  vx: [-50, 50],
  vy: [-50, 50],
  fx: [-100, 100],
  fy: [-100, 100],
  angle: [-360, 360],
  drag: [0, 2],
  width: [0.08, 80],
  height: [0.08, 80],
  x: [-200, 200],
  y: [-200, 200],
  spin: [-30, 30],
}
export const constrain = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const limit = (k: MaterialKey, x: number) => constrain(x, ...bounds[k])
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function signedArea(vertices: Point[]) {
  return (
    vertices.reduce((s, a, i) => {
      const b = vertices[(i + 1) % vertices.length]
      return s + a.x * b.y - a.y * b.x
    }, 0) / 2
  )
}
export function centroid(v: Point[]): Point {
  let x = 0,
    y = 0
  const area = signedArea(v)
  if (Math.abs(area) < 1e-7) return { x: 0, y: 0 }
  for (let i = 0; i < v.length; i++) {
    const a = v[i],
      b = v[(i + 1) % v.length],
      k = (a.x * b.y - b.x * a.y) / (6 * area)
    x += (a.x + b.x) * k
    y += (a.y + b.y) * k
  }
  return { x, y }
}
export function simple(v: Point[]) {
  const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  for (let i = 0; i < v.length; i++) {
    const a = v[i],
      b = v[(i + 1) % v.length]
    for (let j = i + 2; j < v.length; j++) {
      if (i === 0 && j === v.length - 1) continue
      const c = v[j],
        d = v[(j + 1) % v.length]
      if (
        cross(a, b, c) * cross(a, b, d) <= 0 &&
        cross(c, d, a) * cross(c, d, b) <= 0 &&
        Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
        Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
        Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
        Math.max(c.y, d.y) >= Math.min(a.y, b.y)
      )
        return false
    }
  }
  return true
}
const properties = Object.fromEntries(
  materialKeys.map((k) => [k, z.number().min(bounds[k][0]).max(bounds[k][1])]),
) as Record<MaterialKey, z.ZodNumber>
export const partSchema = z
  .strictObject({
    id,
    name: z.string().trim().min(1).max(44),
    shape: z.enum(shapes),
    fixed: z.boolean(),
    vertices: z.array(vertexSchema).max(32),
    ...properties,
    ...bodyOptions,
    supplied: z.array(z.enum(materialKeys)).max(materialKeys.length),
    inkId: z
      .string()
      .regex(/^[a-zA-Z0-9-]{1,64}$/)
      .optional(),
    // Stored only when the user's original ink sits at a different pose from
    // the reviewed shape, for example after resolving a ground overlap.
    inkPose: z
      .strictObject({
        x: z.number().min(-100000).max(100000),
        y: z.number().min(-100000).max(100000),
        width: z.number().min(1e-6).max(100000),
        height: z.number().min(1e-6).max(100000),
        angle: properties.angle,
      })
      .optional(),
    inkIds: z
      .array(z.string().regex(/^[a-zA-Z0-9-]{1,64}$/))
      .min(1)
      .max(24)
      .optional(),
    overrides: z.array(z.enum(materialKeys)).max(materialKeys.length).optional(),
  })
  .refine((o) => {
    const v = o.vertices
    if (o.shape === 'box' || o.shape === 'disk')
      return !v.length && (o.shape !== 'disk' || o.width === o.height)
    if (v.length < 2 || v.some((p, i) => i > 0 && distance(p, v[i - 1]) < 0.012)) return false
    if (o.shape === 'track') return o.fixed
    if (
      v.length < 3 ||
      Math.abs(signedArea(v)) < 0.002 ||
      distance(v[0], v.at(-1)!) < 0.012 ||
      !simple(v)
    )
      return false
    const center = centroid(v)
    return (
      Math.hypot(center.x, center.y) < 0.001 &&
      v.every((p) => Math.abs(p.x) <= o.width + 0.001 && Math.abs(p.y) <= o.height + 0.001)
    )
  }, 'Invalid or crossing contour')
export const linkSchema = z
  .strictObject({
    id,
    type: z.enum(joints),
    ...jointOptions,
    a: id.nullable(),
    b: id,
    x: pos,
    y: pos,
    length: z.number().min(0.05).max(100),
    k: z.number().min(1).max(500),
    damping: z.number().min(0).max(1),
  })
  .refine((l) => {
    if (l.type === 'pulley' && !l.a) return false
    if (l.cutAt && (l.type !== 'rope' || l.cutAt > (l.segments ?? 1))) return false
    if (l.initialNodes && (l.type !== 'rope' || l.initialNodes.length !== (l.segments ?? 1) - 1))
      return false
    if (l.lower !== undefined && l.upper !== undefined && l.upper < l.lower) return false
    if (
      (l.type === 'distance' || l.type === 'spring') &&
      ((l.lower ?? 0) < 0 || (l.upper ?? 0.05) < 0.05)
    )
      return false
    return true
  }, 'Check joint limits, segments and attachment points')
export const assemblySchema = z
  .strictObject({
    parts: z.array(partSchema).min(1).max(maxParts),
    links: z.array(linkSchema).max(maxLinks),
    ...environment,
    duration: z.number().int().min(1).max(20),
  })
  .refine((a) => {
    const ids = new Set(a.parts.map((o) => o.id))
    return (
      ids.size === a.parts.length &&
      new Set([...ids, ...a.links.map((l) => l.id), ...(a.waters ?? []).map((w) => w.id)]).size ===
        ids.size + a.links.length + (a.waters?.length ?? 0) &&
      a.parts.every(
        (o) =>
          (!o.motion || o.fixed === isFixed(o.motion)) &&
          (!o.compound || a.parts.every((b) => b.compound !== o.compound || modeOf(b) === modeOf(o))),
      ) &&
      a.links.every((l) => ids.has(l.b) && l.a !== l.b && (l.a === null || ids.has(l.a)))
    )
  }, 'Invalid connection or duplicate id')
export type Assembly = z.infer<typeof assemblySchema>
export type Link = z.infer<typeof linkSchema>
export type Part = z.infer<typeof partSchema>
export function bindInk(body: Part, source?: Part, scale = 1): Part {
  if (!source || !body.inkId || source.inkId !== body.inkId) return body
  const original = source.inkPose ?? source
  const pose = {
    x: original.x * scale,
    y: original.y * scale,
    angle: original.angle,
    width: original.width * scale,
    height: original.height * scale,
  }
  const same =
    pose.x === body.x &&
    pose.y === body.y &&
    pose.angle === body.angle &&
    pose.width === body.width &&
    pose.height === body.height
  if (same && !body.inkPose) return body
  return { ...body, inkPose: same ? undefined : pose }
}
export function part(id: string, patch: Partial<Part> = {}): Part {
  return {
    id,
    name: 'Disc',
    shape: 'disk',
    width: 1,
    height: 1,
    fixed: false,
    x: 2,
    y: 4,
    angle: 0,
    vertices: [],
    mass: 1,
    friction: 0.4,
    bounce: 0.25,
    vx: 0,
    vy: 0,
    fx: 0,
    fy: 0,
    spin: 0,
    drag: 0,
    supplied: [],
    ...patch,
  }
}
export function active(a: Assembly, id?: string) {
  const i = a.parts.findIndex((o) => o.id === id)
  return i < 0
    ? Math.max(
        0,
        a.parts.findIndex((o) => !o.fixed),
      )
    : i
}
export function connect(
  a: Assembly,
  b: string,
  type: Link['type'] = 'rope',
  from: string | null = null,
  at?: Point,
): Link {
  const end = a.parts.find((o) => o.id === b)!
  const start = a.parts.find((o) => o.id === from) ?? at ?? { x: end.x, y: Math.min(200, end.y + 2) }
  return {
    id: crypto.randomUUID(),
    type,
    a: from,
    b,
    x: start.x,
    y: start.y,
    length: constrain(distance(start, end), 0.05, 100),
    k: 30,
    damping: 0.04,
  }
}
export function edited(o: Part, key: MaterialKey, value: number): Part {
  const n = limit(key, value)
  const updated: Part = { ...o, [key]: n, supplied: [...new Set([...o.supplied, key])] }
  if (o.inkId && ['mass', 'friction', 'bounce', 'vx', 'vy', 'fx', 'fy', 'spin', 'drag'].includes(key))
    updated.overrides = [...new Set([...(o.overrides ?? []), key])]
  if (key === 'width' || key === 'height') {
    if (o.shape === 'disk') updated.height = updated.width = n
    const coord = key === 'width' ? 'x' : 'y'
    updated.vertices = o.vertices.map((p) => ({ ...p, [coord]: (p[coord] * n) / o[key] }))
  }
  return partSchema.safeParse(updated).success ? updated : o
}
export function replacePart(a: Assembly, o: Part): Assembly {
  return { ...a, parts: a.parts.map((p) => (p.id === o.id ? o : p)) }
}
export function removePart(a: Assembly, id: string): Assembly {
  return {
    ...a,
    parts: a.parts.filter((p) => p.id !== id),
    links: a.links.filter((l) => l.a !== id && l.b !== id),
  }
}
export function ordered(a: Assembly): Assembly {
  return { ...a, parts: [...a.parts].sort((a, b) => Number(a.fixed) - Number(b.fixed)) }
}

export function isFixed(motion: MotionKind) {
  return motion === 'static' || motion === 'decorative' || motion === 'sensor'
}
export function modeOf(o: Part): MotionKind {
  return o.motion ?? (o.fixed ? 'static' : 'dynamic')
}
export function withMode(o: Part, motion: MotionKind): Part {
  if (o.shape === 'track' && !isFixed(motion)) return o
  return {
    ...o,
    motion,
    fixed: isFixed(motion),
    compound: motion === modeOf(o) ? o.compound : undefined,
  }
}
export function rotate(p: Point, r: number): Point {
  return { x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.y * Math.cos(r) + p.x * Math.sin(r) }
}
export function plus(p: Point, q: Point): Point {
  return { x: p.x + q.x, y: p.y + q.y }
}
export function minus(p: Point, q: Point): Point {
  return { x: p.x - q.x, y: p.y - q.y }
}
export function collider(o: Part) {
  if (!o.collisionShape || o.collisionShape === 'outline' || o.collisionShape === 'none') return o
  if (o.collisionShape === 'disk') {
    const diameter = Math.min(o.width, o.height)
    return { ...o, shape: 'disk' as const, width: diameter, height: diameter }
  }
  return { ...o, shape: 'box' as const }
}
export function support(input: Part) {
  const o = collider(input)
  const r = (o.angle * Math.PI) / 180
  if (o.shape === 'disk') return o.width / 2
  if (o.shape === 'box') return (Math.abs(o.width * Math.sin(r)) + Math.abs(o.height * Math.cos(r))) / 2
  return -Math.min(...o.vertices.map((v) => rotate(v, r).y))
}
export function aboveGround(a: Sheet, o: Part): Part {
  const f = surface(a)
  if (
    !hasFloor(a) ||
    modeOf(o) === 'decorative' ||
    modeOf(o) === 'sensor' ||
    o.collisionShape === 'none' ||
    !((o.collisionMask ?? 255) & 1) ||
    (!f.infinite &&
      Math.abs(o.x - f.x) > f.width / 2 + support({ ...o, angle: o.angle + (o.x >= f.x ? 90 : -90) }))
  )
    return o
  const y = f.y + support(o)
  return o.y < y - 0.00001 ? { ...o, y: limit('y', y) } : o
}
export function localPivot(o: Part) {
  return { x: o.pivotX ?? 0, y: o.pivotY ?? 0 }
}
export function rotateAround(o: Part, angle: number) {
  const old = rotate(localPivot(o), (o.angle * Math.PI) / 180)
  const next = rotate(localPivot(o), (angle * Math.PI) / 180)
  return {
    ...edited(o, 'angle', angle),
    x: limit('x', o.x + old.x - next.x),
    y: limit('y', o.y + old.y - next.y),
  }
}
