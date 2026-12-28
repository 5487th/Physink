import { z } from 'zod'
import { assemblySchema, type Assembly, type Point } from './assembly.ts'
import { kinds, paramSchema } from './schema.ts'
import { sheetSchema, type Sheet } from './environment.ts'

// Temporary aliases allow both small and remote models to select objects
// without seeing project UUIDs. They have meaning only for this one review.
export const actions = [
  'set',
  'scale',
  'copy',
  'add',
  'connect',
  'material',
  'motion',
  'law',
  'show',
  'hide',
  'remove',
  'playback',
  'compare',
  'cut',
  'reconnect',
  'collider',
  'fluid',
] as const
export const targetPattern =
  /^(?:B(?:[1-9]|[12][0-9]|3[0-2])|J(?:[1-9]|1[0-9]|2[0-4])|W[1-8]|world|ground|last)$/
const token = z.string().regex(targetPattern)
const reservedHandle = new RegExp(targetPattern.source, 'i')
// A selection can include every body, joint and water, plus ground and world.
const scope = z
  .array(token)
  .max(32 + 24 + 8 + 2)
  .refine((list) => new Set(list).size === list.length)
export const operationSchema = z.strictObject({
  action: z.enum(actions),
  targets: z
    .array(token)
    .max(32)
    .refine((v) => new Set(v).size === v.length),
  property: z.string().regex(/^[A-Za-z][A-Za-z0-9]{0,21}$/),
  value: z.number().min(-30000).max(30000),
})
export const editSchema = z
  .strictObject({
    note: z
      .string()
      .trim()
      .max(420)
      .refine((s) => !/[<>\x00-\x08]|javascript:|https?:\/\//i.test(s)),
    edits: z.array(operationSchema).max(8),
  })
  .refine((x) => !!x.note || !!x.edits.length)
export type Operation = z.infer<typeof operationSchema>
export type Plan = z.infer<typeof editSchema>
export function op(
  action: Operation['action'],
  targets: string[] = [],
  property = 'none',
  value = 0,
): Operation {
  return { action, targets, property, value }
}
const measurement = z.strictObject({
  x: z.number(),
  y: z.number(),
  vx: z.number(),
  vy: z.number(),
  ax: z.number(),
  ay: z.number(),
  angle: z.number(),
  spin: z.number(),
  ke: z.number(),
  pe: z.number(),
})
export const editInput = z
  .strictObject({
    setup: z.strictObject({
      kind: z.enum(kinds),
      p: paramSchema,
      rolling: z.boolean(),
      assembly: assemblySchema.optional(),
    }),
    canvas: sheetSchema.optional(),
    speed: z.number().min(0.1).max(4).optional(),
    panels: z.array(z.string().min(1).max(30)).max(12).optional(),
    jointSamples: z
      .array(
        z.strictObject({
          id: token,
          force: z.number(),
          torque: z.number(),
          travel: z.number(),
          energy: z.number(),
          broken: z.number().int().min(0).max(16),
        }),
      )
      .max(24)
      .optional(),
    waterSamples: z
      .array(
        z.strictObject({
          id: token,
          particles: z.number().int().min(0).max(1024),
          area: z.number().nonnegative(),
          speed: z.number().nonnegative(),
        }),
      )
      .max(8)
      .optional(),
    selected: scope,
    mentioned: scope,
    recent: scope,
    instruction: z.string().trim().min(1).max(900),
    history: z.array(z.string().max(320)).max(5),
    vectors: z.string().max(2000),
    time: z.number().nonnegative(),
    samples: z.array(measurement).max(32),
    playing: z.boolean(),
    live: z.boolean(),
    am: z.boolean(),
  })
  .refine((d) => {
    const tags = new Set(aliases(d.setup.assembly, d.canvas).map((x) => x.token))
    return (
      !(d.canvas && d.setup.assembly) &&
      [...d.selected, ...d.mentioned, ...d.recent].every((k) => tags.has(k)) &&
      (!d.jointSamples || d.jointSamples.every((j) => j.id.startsWith('J') && tags.has(j.id))) &&
      (!d.waterSamples || d.waterSamples.every((w) => w.id.startsWith('W') && tags.has(w.id))) &&
      (!d.setup.assembly || !d.samples.length || d.samples.length === d.setup.assembly.parts.length)
    )
  })
export type EditInput = z.infer<typeof editInput>
export type Target = { token: string; id: string; name: string; handle: string }
export function aliases(a?: Assembly, sheet?: Sheet) {
  const handles = new Set<string>()
  function entry(token: string, id: string, name: string): Target {
    const raw =
      name
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
        .slice(0, 40) || token
    let handle = raw,
      n = 1
    // Mentions are case insensitive. A body named b2, World or Ground
    // must never intercept a reference to the corresponding scene token.
    while (
      handles.has(handle.toLowerCase()) ||
      (reservedHandle.test(handle) && handle.toLowerCase() !== token.toLowerCase())
    )
      handle = raw + '_' + ++n
    handles.add(handle.toLowerCase())
    return { token, id, name, handle }
  }
  return [
    ...(a?.parts ?? []).map((o, i) => entry('B' + (i + 1), o.id, o.name)),
    ...(a?.links ?? []).map((l, i) =>
      entry('J' + (i + 1), l.id, l.name ?? l.type[0].toUpperCase() + l.type.slice(1) + ' ' + (i + 1)),
    ),
    ...(a?.waters ?? sheet?.waters ?? []).map((w, i) => entry('W' + (i + 1), w.id, w.name)),
    entry('ground', ':ground', a?.ground?.name ?? sheet?.ground?.name ?? 'Ground'),
    entry('world', ':world', 'World'),
  ]
}
export function references(input: string, list: Target[]) {
  const mentioned: string[] = [],
    unknown: string[] = []
  const clean = input.replace(/@([\p{L}\p{N}_-]+)/gu, (_, raw: string) => {
    const v = raw.toLowerCase()
    const hit = list.find((t) => [t.handle, t.token].some((k) => k.toLowerCase() === v))
    if (!hit) {
      unknown.push(raw)
      return '@' + raw
    }
    if (!mentioned.includes(hit.token)) mentioned.push(hit.token)
    return hit.token
  })
  return { clean, mentioned, unknown }
}
export function compactGeometry(vertices: Point[], max = 8) {
  if (vertices.length <= max) return vertices.map((p) => [p.x, p.y])
  return Array.from({ length: max }, (_, i) => vertices[Math.floor((i * vertices.length) / max)]).map(
    (p) => [p.x, p.y],
  )
}
