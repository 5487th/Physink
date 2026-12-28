import { z } from 'zod'
import { assemblySchema } from './assembly.ts'
import { appearance, sheetSchema } from './environment.ts'
export const kinds = [
  'projectile',
  'fall',
  'ramp',
  'pendulum',
  'spring',
  'collision',
  'push',
  'pulley',
  'circle',
  'torque',
] as const
export type Kind = (typeof kinds)[number]
export const titles: Record<Kind, string> = {
  projectile: 'Projectile motion',
  fall: 'Free fall',
  ramp: 'Inclined plane',
  pendulum: 'Simple pendulum',
  spring: 'Spring oscillator',
  collision: 'Collision',
  push: 'Force & friction',
  pulley: 'Pulley',
  circle: 'Circular motion',
  torque: 'Seesaw',
}
// Bounds define both solver domain and editor constraints.
export const fields = {
  m: ['Mass', 'kg', 0.1, 100, 0.1, 2],
  m2: ['Second mass', 'kg', 0.1, 100, 0.1, 3],
  g: ['Gravity', 'm/s²', 0, 30, 0.01, 9.81],
  v: ['Initial velocity', 'm/s', 0, 50, 0.1, 0],
  v2: ['Velocity B', 'm/s', -40, 40, 0.1, -2],
  angle: ['Angle', '°', 0, 89, 1, 30],
  h: ['Height', 'm', 0, 100, 0.1, 10],
  mu: ['Friction', '', 0, 1, 0.01, 0.1],
  e: ['Restitution', '', 0, 1, 0.01, 1],
  k: ['Spring constant', 'N/m', 1, 200, 1, 20],
  l: ['Length', 'm', 0.2, 40, 0.1, 5],
  d: ['Displacement', 'm', 0.05, 5, 0.05, 1],
  force: ['Applied force', 'N', -100, 100, 0.5, 10],
  drag: ['Linear drag', 'kg/s', 0, 2, 0.01, 0],
  arm: ['Right arm', 'm', 0.2, 15, 0.1, 2],
} as const
export type Key = keyof typeof fields
export const keys = Object.keys(fields) as Key[]
export type Params = Record<Key, number>
export const defaults = Object.fromEntries(keys.map((key) => [key, fields[key][5]])) as Params
export const controls: Record<Kind, Key[]> = {
  projectile: ['m', 'v', 'angle', 'h', 'drag'],
  fall: ['m', 'h', 'v', 'drag'],
  ramp: ['m', 'angle', 'l', 'v', 'mu'],
  pendulum: ['m', 'l', 'angle', 'drag'],
  spring: ['m', 'k', 'd', 'v', 'drag'],
  collision: ['m', 'm2', 'v', 'v2', 'l', 'e'],
  push: ['m', 'force', 'v', 'mu'],
  pulley: ['m', 'm2', 'l'],
  circle: ['m', 'l', 'v'],
  torque: ['m', 'm2', 'l', 'arm', 'angle'],
}
export function label(kind: Kind, key: Key) {
  if (key === 'l')
    return (
      (
        {
          circle: 'Radius',
          ramp: 'Ramp length',
          pendulum: 'Rod length',
          collision: 'Initial gap',
          torque: 'Left arm',
          pulley: 'Travel limit',
        } as Partial<Record<Kind, string>>
      )[kind] || 'Length'
    )
  if (key === 'angle')
    return kind === 'projectile' ? 'Launch angle' : kind === 'ramp' ? 'Inclination' : 'Release angle'
  if (key === 'v' && kind === 'fall') return 'Downward speed'
  return fields[key][0]
}
export const paramSchema = z.strictObject(
  Object.fromEntries(keys.map((k) => [k, z.number().min(fields[k][2]).max(fields[k][3])])) as Record<
    Key,
    z.ZodNumber
  >,
)
export const valueSchema = z
  .strictObject({ key: z.enum(keys as [Key, ...Key[]]), value: z.number() })
  .refine(
    ({ key, value }) => value >= fields[key][2] && value <= fields[key][3],
    'Outside laboratory range',
  )
// Coordinates are normalized to the image, x right and y down. The vision
// model can describe geometry and labels, never instructions to execute.
export const glyphs = [
  'disc',
  'block',
  'platform',
  'ramp-right',
  'ramp-left',
  'rail',
  'spring',
  'rope',
  'rod',
  'arrow',
] as const
const pct = z.number().min(0).max(1000)
export const glyphSchema = z
  .strictObject({
    shape: z.enum(glyphs),
    x1: pct,
    y1: pct,
    x2: pct,
    y2: pct,
    label: z.string().max(80),
  })
  .refine((g) => Math.hypot(g.x2 - g.x1, g.y2 - g.y1) >= 5, 'Empty outline')
export const designSchema = z.array(glyphSchema).max(32)
export type Design = z.infer<typeof designSchema>
export const readingSchema = z
  .strictObject({
    kind: z.enum(kinds),
    measurements: z.array(valueSchema).max(10),
    design: designSchema.optional(),
    labels: z.string().max(220).optional(),
    confidence: z.enum(['low', 'medium', 'high']),
    observation: z.string().max(350),
    question: z.string().max(220),
  })
  .refine(
    (r) =>
      r.measurements.every(({ key }) => key === 'g' || controls[r.kind].includes(key)) &&
      new Set(r.measurements.map((m) => m.key)).size === r.measurements.length,
    'Invalid measurement for this experiment',
  )
export type Reading = z.infer<typeof readingSchema>
// Numerical previews are produced exclusively by the trusted solver. A model
// response is still restricted to answer and changes by tutorSchema below.
export const previewSchema = z
  .array(
    z.strictObject({
      name: z.string().max(40),
      unit: z.string().max(12),
      before: z.number(),
      after: z.number(),
    }),
  )
  .min(2)
  .max(8)
export type Preview = z.infer<typeof previewSchema>
export const tutorSchema = z.strictObject({
  answer: z.string().min(1).max(1600),
  changes: z.array(valueSchema).max(4),
})
export const types = [
  'pencil',
  'line',
  'rectangle',
  'circle',
  'triangle',
  'arrow',
  'spring',
  'rope',
  'text',
  'image',
] as const
const coord = z.number().min(-100000).max(100000)
export const markSchema = z
  .strictObject({
    id: z.string().regex(/^[a-zA-Z0-9-]{1,64}$/),
    type: z.enum(types),
    ...appearance,
    name: z.string().trim().min(1).max(44).optional(),
    joinedInto: z
      .string()
      .regex(/^[a-zA-Z0-9-]{1,64}$/)
      .optional(),
    closed: z.boolean().optional(),
    annotation: z.boolean().optional(),
    x: coord,
    y: coord,
    w: coord,
    h: coord,
    rotation: coord,
    stroke: z.number().min(1).max(20),
    color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    points: z.array(coord).max(40000).optional(),
    text: z.string().max(250).optional(),
    src: z
      .string()
      .max(6000000)
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/)
      .optional(),
  })
  .refine((s) =>
    s.type === 'image'
      ? !!s.src
      : s.type === 'text'
        ? !!s.text
        : s.type === 'pencil'
          ? !!s.points && s.points.length >= 4 && s.points.length % 2 === 0
          : true,
  )
export type Mark = z.infer<typeof markSchema>
export const projectSchema = z
  .strictObject({
    version: z.literal(1),
    draft: z.boolean().optional(),
    sheet: sheetSchema.optional(),
    display: z
      .strictObject({
        'Velocity vectors': z.boolean(),
        'Acceleration vectors': z.boolean(),
        'Net force': z.boolean(),
        'Motion trail': z.boolean(),
        'Center of mass': z.boolean(),
        Measurements: z.boolean(),
        'Coordinate axes': z.boolean(),
        'Predicted path': z.boolean(),
      })
      .optional(),
    recognition: readingSchema.optional(),
    assembly: assemblySchema.optional(),
    art: z.enum(['football', 'bicycle', 'bucket', 'swing', 'cart', 'crate']).optional(),
    id: z.uuid(),
    name: z.string().max(90),
    kind: z.enum(kinds),
    p: paramSchema,
    rolling: z.boolean(),
    marks: z.array(markSchema).max(1500),
    instructions: z.string().max(900),
    updated: z.number().int().nonnegative(),
    source: z.enum(['Starter', 'Manual', 'Sketch', 'Local AI', 'Online AI']),
    explicit: z.array(z.enum(keys as [Key, ...Key[]])).max(keys.length),
    note: z.string().max(800),
  })
  .refine((p) => new Set(p.marks.map((m) => m.id)).size === p.marks.length)
export type Project = z.infer<typeof projectSchema>
export type Setup = Pick<Project, 'kind' | 'p' | 'rolling' | 'assembly'>
export function make(kind: Kind, values: Partial<Params> = {}, name = titles[kind]): Project {
  return {
    version: 1,
    id: crypto.randomUUID(),
    kind,
    name,
    p: { ...defaults, ...presets[kind], ...values },
    rolling: false,
    marks: [],
    instructions: '',
    updated: Date.now(),
    source: 'Starter',
    explicit: [],
    note: '',
  }
}
export const presets: Record<Kind, Partial<Params>> = {
  projectile: { v: 18, angle: 40, m: 0.45, h: 0 },
  fall: { h: 18 },
  ramp: { l: 12, mu: 0.12, m: 5 },
  pendulum: { l: 3, angle: 36 },
  spring: { k: 24, d: 1.5 },
  collision: { v: 4, l: 8 },
  push: { force: 12, m: 3, mu: 0.2 },
  pulley: { m: 6, m2: 4 },
  circle: { v: 5, l: 3 },
  torque: { l: 2.5, arm: 2, angle: 0 },
}
export const worlds = { Earth: 9.81, Moon: 1.62, Mars: 3.71, 'Zero gravity': 0 }
export const round = (n: number, d = 2) => Number(n.toFixed(d))
