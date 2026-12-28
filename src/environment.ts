import { z } from 'zod'

// All coordinates outside of the drawing layer use metres, with +y pointing up.
// The origin is the one shared mapping from ink (logical pixels) to the world.
export const identifier = z.string().regex(/^[A-Za-z0-9-]{1,48}$/)
const position = z.number().min(-200).max(200)
const title = z.string().trim().min(1).max(44)
const unit = z.number().min(0).max(1)
const extent = z.number().min(0.08).max(400)
const px = z.number().min(-200000).max(200000)
const tint = z.string().regex(/^#[a-fA-F0-9]{6}$/)
export const appearance = {
  visible: z.boolean().optional(),
  locked: z.boolean().optional(),
  layer: identifier.optional(),
  group: identifier.optional(),
  opacity: unit.optional(),
  color: tint.optional(),
  order: z.number().int().min(-100000).max(100000).optional(),
}
const layerSchema = z.strictObject({
  id: identifier,
  name: title,
  visible: z.boolean(),
  locked: z.boolean(),
  simulated: z.boolean(),
})
const surfaceSchema = z.strictObject({
  ...appearance,
  name: title.optional(),
  x: position,
  y: position,
  width: extent,
  friction: unit,
  bounce: unit,
  infinite: z.boolean().optional(),
  deleted: z.boolean().optional(),
})
const waterSchema = z.strictObject({
  model: z.enum(['bath', 'particles']).optional(),
  tank: z.boolean().optional(),
  quality: z.enum(['eco', 'standard', 'fine']).optional(),
  dots: z.boolean().optional(),
  viscosity: z.number().min(0).max(8).optional(),
  emit: z.number().min(0).max(200).optional(),
  drain: z.number().min(0).max(200).optional(),
  spout: z.number().min(0).max(1).optional(),
  outlet: z.number().min(0).max(1).optional(),
  jetX: z.number().min(-30).max(30).optional(),
  jetY: z.number().min(-30).max(30).optional(),
  initialFluid: z
    .strictObject({
      step: z.number().min(0.00001).max(1000),
      values: z
        .array(z.number().min(-500).max(500))
        .max(4096)
        .refine((v) => v.length % 4 === 0),
      feed: z.number().min(0).max(1),
      sink: z.number().min(0).max(1),
      seed: z.number().int().min(0).max(1e9),
    })
    .optional(),
  ...appearance,
  id: identifier,
  name: title,
  x: position,
  y: position,
  width: extent,
  height: extent,
  fill: unit,
  density: z.number().min(1).max(20000),
  drag: z.number().min(0).max(50),
  flowX: z.number().min(-30).max(30),
  flowY: z.number().min(-30).max(30),
})
const wallsSchema = z.strictObject({
  x: position,
  y: position,
  width: extent,
  height: extent,
  enabled: z.boolean(),
})
export const environment = {
  floor: z.boolean(),
  pixelsPerMeter: z.number().min(1).max(10000),
  origin: z.strictObject({ x: px, y: px }).optional(),
  ground: surfaceSchema.optional(),
  waters: z.array(waterSchema).max(8).optional(),
  layers: z
    .array(layerSchema)
    .min(1)
    .max(16)
    .refine((xs) => new Set(xs.map((l) => l.id)).size === xs.length)
    .optional(),
  walls: wallsSchema.optional(),
  axes: z.boolean().optional(),
  ruler: z.boolean().optional(),
  gravityArrow: z.boolean().optional(),
}
export const sheetSchema = z.strictObject(environment)
export type Sheet = z.infer<typeof sheetSchema>
export type Ground = z.infer<typeof surfaceSchema>
export type Water = z.infer<typeof waterSchema>
export type Layer = z.infer<typeof layerSchema>
export type Walls = z.infer<typeof wallsSchema>
export type Decor = Partial<Pick<Ground, keyof typeof appearance>>
export const baseLayer: Layer = {
  id: 'main',
  name: 'Main',
  visible: true,
  locked: false,
  simulated: true,
}
export const layersOf = (s: Sheet) => s.layers ?? [baseLayer]
export const layerOf = (s: Sheet, o: Decor) =>
  layersOf(s).find((l) => l.id === (o.layer ?? 'main')) ?? layersOf(s)[0]
export const shown = (s: Sheet, o: Decor) => o.visible !== false && layerOf(s, o).visible
export const frozen = (s: Sheet, o: Decor) => !!o.locked || layerOf(s, o).locked
export const simulated = (s: Sheet, o: Decor) => layerOf(s, o).simulated
export const depth = (s: Sheet, o: Decor) => layersOf(s).indexOf(layerOf(s, o)) * 250000 + (o.order ?? 0)
export const surface = (s: Sheet): Ground =>
  s.ground ?? { x: 8, y: 0, width: 16, friction: 0.55, bounce: 0, infinite: true }
export const hasFloor = (s: Sheet) => s.floor && !s.ground?.deleted && simulated(s, surface(s))
export const water = (patch: Partial<Water> = {}): Water => ({
  id: crypto.randomUUID(),
  name: 'Water',
  x: 6,
  y: 0,
  width: 9,
  height: 3,
  fill: 1,
  density: 1000,
  drag: 3,
  flowX: 0,
  flowY: 0,
  ...patch,
})
export const toPaper = (s: Sheet, p: { x: number; y: number }) => ({
  x: (s.origin?.x ?? 0) + p.x * s.pixelsPerMeter,
  y: (s.origin?.y ?? 0) - p.y * s.pixelsPerMeter,
})
export const toWorld = (s: Sheet, p: { x: number; y: number }) => ({
  x: (p.x - (s.origin?.x ?? 0)) / s.pixelsPerMeter,
  y: ((s.origin?.y ?? 0) - p.y) / s.pixelsPerMeter,
})
export function paper(width: number, height: number): Sheet {
  const x = Math.round(Math.min(60, width * 0.09))
  const y = Math.max(86, Math.round(height - Math.min(84, height * 0.16)))
  const scale = Math.min(48, Math.max(24, Math.round(width / 12)))
  const w = Math.max(2, (width - 2 * x) / scale)
  return {
    origin: { x, y },
    pixelsPerMeter: scale,
    floor: true,
    ground: { ...surface({ floor: true, pixelsPerMeter: scale }), x: w / 2, width: Math.min(400, w) },
    gravityArrow: true,
  }
}
export function sheetOf(s: Sheet): Sheet {
  return Object.fromEntries(
    Object.keys(environment)
      .filter((k) => k in s)
      .map((k) => [k, s[k as keyof Sheet]]),
  ) as Sheet
}
export function wallsOf(s: Sheet): Walls {
  const q = surface(s)
  return (
    s.walls ?? {
      enabled: false,
      x: q.x,
      y: q.y,
      width: q.width,
      height: Math.max(5, Math.min(100, (s.origin?.y ?? 480) / s.pixelsPerMeter)),
    }
  )
}
export const motions = ['dynamic', 'static', 'kinematic', 'sensor', 'decorative'] as const
export type MotionKind = (typeof motions)[number]
export const materials = {
  wood: { density: 600, friction: 0.4, bounce: 0.3 },
  cork: { density: 240, friction: 0.48, bounce: 0.18 },
  rubber: { density: 1100, friction: 0.8, bounce: 0.78 },
  ice: { density: 917, friction: 0.04, bounce: 0.1 },
  steel: { density: 7850, friction: 0.3, bounce: 0.55 },
  glass: { density: 2500, friction: 0.2, bounce: 0.42 },
}
export const modes = ['both', 'extension', 'compression'] as const
export const bodyOptions = {
  ...appearance,
  motion: z.enum(motions).optional(),
  material: z.enum(['custom', 'wood', 'cork', 'rubber', 'ice', 'steel', 'glass']).optional(),
  density: z.number().min(10).max(30000).optional(),
  pivotX: z.number().min(-80).max(80).optional(),
  pivotY: z.number().min(-80).max(80).optional(),
  gravityScale: z.number().min(-3).max(5).optional(),
  torque: z.number().min(-500).max(500).optional(),
  spinDrag: z.number().min(0).max(50).optional(),
  fixedRotation: z.boolean().optional(),
  linearDamping: z.number().min(0).max(50).optional(),
  inertia: z.number().min(0.00001).max(1e6).optional(),
  collisionShape: z.enum(['outline', 'disk', 'box', 'none']).optional(),
  grabbable: z.boolean().optional(),
  fluid: z.boolean().optional(),
  compound: identifier.optional(),
  collisionGroup: z.number().int().min(0).max(7).optional(),
  collisionMask: z.number().int().min(0).max(255).optional(),
}
export const jointOptions = {
  ...appearance,
  name: title.optional(),
  law: z.enum(modes).optional(),
  preload: z.number().min(-500).max(500).optional(),
  coils: z.number().int().min(2).max(32).optional(),
  lower: z.number().min(-720).max(720).optional(),
  upper: z.number().min(-720).max(720).optional(),
  breakForce: z.number().min(0.001).max(1e7).optional(),
  breakTorque: z.number().min(0.001).max(1e7).optional(),
  cutAt: z.number().int().min(1).max(16).optional(),
  reconnect: z.number().int().min(0).max(1e7).optional(),
  stretch: z.number().min(0).max(1).optional(),
  ropeCollision: z.boolean().optional(),
  ratio: z.number().min(0.1).max(10).optional(),
  groundA: z.strictObject({ x: position, y: position }).optional(),
  groundB: z.strictObject({ x: position, y: position }).optional(),
  axis: z.number().min(-360).max(360).optional(),
  rate: z.number().min(-100).max(100).optional(),
  drive: z.number().min(0).max(5000).optional(),
  reference: z.number().min(-1440).max(1440).optional(),
  initialNodes: z
    .array(z.strictObject({ x: position, y: position, vx: position, vy: position }))
    .max(15)
    .optional(),
  restAngle: z.number().min(-720).max(720).optional(),
  segments: z.number().int().min(1).max(16).optional(),
  ropeMass: z.number().min(0.001).max(10).optional(),
  inkId: z
    .string()
    .regex(/^[a-zA-Z0-9-]{1,64}$/)
    .optional(),
  collide: z.boolean().optional(),
  offsetA: z.strictObject({ x: position, y: position }).optional(),
  offsetB: z.strictObject({ x: position, y: position }).optional(),
}
