import {
  assemblySchema,
  aboveGround,
  bounds,
  hinged,
  distance,
  edited,
  joints,
  materialKeys,
  maxLinks,
  maxParts,
  modeOf,
  part,
  replacePart,
  rotateAround,
  withMode,
  type Assembly,
  type Link,
  type MaterialKey,
  type Part,
  type Point,
} from './assembly.ts'
import {
  frozen,
  sheetSchema,
  materials,
  modes,
  motions,
  surface,
  water,
  type Water,
  type MotionKind,
  sheetOf,
  type Sheet,
  simulated,
} from './environment.ts'
import { fields, controls, round, type Setup, type Key } from './schema.ts'
import { aliases, editSchema, type EditInput, type Operation } from './editSchema.ts'
import { asksDelete, isComparison } from './offlineEdits.ts'
import { rampInfo, tilt } from './inclination.ts'
import { makeJoint, jointAdvice } from './connections.ts'
import { emptyAssembly, waterPatch } from './editor.ts'
import { freeSlot } from './placement.ts'
import { doublePendulum, doublePendulumRequest } from './pendulum.ts'
import type { Frame } from './physics.ts'

export const overlayMap = {
  force: 'Net force',
  velocity: 'Velocity vectors',
  acceleration: 'Acceleration vectors',
  trail: 'Motion trail',
  axes: 'Coordinate axes',
  path: 'Predicted path',
  center: 'Center of mass',
  measure: 'Measurements',
} as const
type OverlayName = (typeof overlayMap)[keyof typeof overlayMap]
export type ReviewLine = { name: string; property: string; before?: string; after: string }
export type PatchResult = {
  setup: Setup
  lines: ReviewLine[]
  focus: string[]
  overlays: Partial<Record<OverlayName, boolean>>
  note: string
  canvas?: Sheet
  playback?: { action?: 'play' | 'pause' | 'restart' | 'step'; speed?: number }
  comparison?: boolean
}
const format = (v: string | number) => (typeof v === 'number' ? String(round(v, 4)) : v)
function valid(value: number, min: number, max: number) {
  if (!Number.isFinite(value) || value < min || value > max) throw Error('range')
  return value
}
const own = (o: object, k: string) => Object.hasOwn(o, k)
function freeSpot(a: Assembly, o: Part, base: Point) {
  const f = surface(a),
    positions: Point[] = []
  for (let row = 0; row < 5; row++)
    for (const sign of [1, -1, 0]) {
      const dx = sign * (o.width + 0.22) * (1 + Math.floor(row / 3))
      positions.push({ x: base.x + dx, y: base.y + row * (o.height + 0.23) })
    }
  const valid = positions.find(
    (p) =>
      p.x >= -199 &&
      p.x <= 199 &&
      p.y <= 199 &&
      p.y - o.height / 2 >= f.y - 0.001 &&
      a.parts.every((b) => {
        if (b.shape === 'track') return true
        if (b.shape === 'disk' && o.shape === 'disk')
          return distance(b, p) > (b.width + o.width) / 2 + 0.01
        return (
          Math.abs(b.x - p.x) >= (b.width + o.width) / 2 + 0.015 ||
          Math.abs(b.y - p.y) >= (b.height + o.height) / 2 + 0.015
        )
      }),
  )
  if (!valid) throw Error('space')
  return valid
}
const blocked = (s: string) =>
  /friction|bounce|gravity|force|velocity|air|drag|resistance|damping|ሰበቃ|ስበት|ኃይል/i.test(s)
function absolute(o: Operation, before: number) {
  return o.action === 'scale' ? round(before * o.value, 6) : o.value
}

// Compile a bounded instruction set into a complete, immutable candidate.
// No source expression is evaluated, and no model-provided property is
// written before its key, target and numeric domain are verified.
export function applyPlan(d: EditInput, raw: unknown): PatchResult {
  const plan = editSchema.parse(raw),
    { am } = d
  const t = (s: string, a: string) => (am ? a : s)
  let a: Assembly | undefined = d.setup.assembly ?? (d.canvas ? emptyAssembly(d.canvas) : undefined)
  let playback: PatchResult['playback']
  // A What If request never changes the source, even if a provider misses
  // the compare operation. A provider may not request comparison on its own.
  const variantRequested = isComparison(d.instruction)
  let comparison =
    variantRequested && plan.edits.length > 0 && !plan.edits.some((item) => item.action === 'compare')
  const p = { ...d.setup.p }
  const references = aliases(a)
  let last = ''
  const id = (token: string) => {
    if (token === 'last' && last) return last
    const entry = references.find((o) => o.token === token)
    if (!entry) throw Error('target')
    return entry.id
  }
  const selected = new Set<string>()
  const lines: ReviewLine[] = []
  const overlays: PatchResult['overlays'] = {}
  const line = (name: string, property: string, after: string | number, before?: string | number) => {
    if (before === after) return
    lines.push({
      name,
      property,
      after: format(after),
      ...(before !== undefined ? { before: format(before) } : {}),
    })
  }
  const world = t('World', 'ዓለም')
  const pendulum = doublePendulumRequest(d.instruction)
  if (
    pendulum &&
    (plan.edits.length !== 1 ||
      plan.edits[0].action !== 'add' ||
      plan.edits[0].property !== 'doublePendulum')
  )
    throw Error('shape')
  const label = (key: string) => references.find((x) => x.id === key)?.name ?? key.slice(0, 7)
  for (const o of plan.edits) {
    const { action, property: k, value: v } = o
    // A named reference is a hard boundary for mutations. A new object can be
    // addressed as 'last' inside the same preview. A connection may include
    // an already selected endpoint as well as the explicitly named endpoint.
    if (d.mentioned.length) {
      const allowed = new Set([...d.mentioned, 'last'])
      if (action === 'connect') d.selected.forEach((token) => allowed.add(token))
      if (o.targets.some((target) => !allowed.has(target))) throw Error('target')
    }
    if (action === 'playback') {
      if (o.targets.length || comparison || !['speed', 'play', 'pause', 'step', 'restart'].includes(k))
        throw Error('playback')
      playback ??= {}
      if (k === 'speed') {
        if (![0.1, 0.25, 0.5, 1, 1.5, 2, 4].includes(v)) throw Error('speed')
        playback.speed = v
        line(world, t('Playback speed', 'የማጫወቻ ፍጥነት'), v + '×', (d.speed ?? 1) + '×')
      } else {
        if (playback.action) throw Error('playback')
        playback.action = k as NonNullable<PatchResult['playback']>['action']
        line(world, t('Playback', 'ማጫወቻ'), k)
      }
      continue
    }
    if (action === 'compare') {
      if (
        !variantRequested ||
        o !== plan.edits[0] ||
        o.targets.length ||
        comparison ||
        playback ||
        k !== 'none' ||
        !/(?:what (?:would happen )?if|what happens if|compare|comparison|ምን ይሆናል|አነጻጽር|አወዳድር)/i.test(
          d.instruction,
        )
      )
        throw Error('compare')
      comparison = true
      continue
    }
    const targets = o.targets.map(id)
    const parts: Part[] = targets.flatMap((key) => a?.parts.filter((q) => q.id === key) ?? [])
    if (action === 'show' || action === 'hide') {
      if (comparison) throw Error('compare')
      if (!own(overlayMap, k)) throw Error('overlay')
      const flag = overlayMap[k as keyof typeof overlayMap]
      overlays[flag] = action === 'show'
      if (a && k === 'axes') a = { ...a, axes: action === 'show' }
      line(
        parts.map((o) => o.name).join(', ') || world,
        flag,
        action === 'show' ? t('On', 'በርቷል') : t('Off', 'ጠፍቷል'),
      )
      parts.forEach((q) => selected.add(q.id))
      continue
    }
    if ((action === 'set' || action === 'scale') && o.targets.length === 1 && o.targets[0] === 'world') {
      const field = {
        mass: 'm',
        friction: 'mu',
        speed: 'v',
        bounce: 'e',
        height: 'h',
        length: 'l',
        gravity: 'g',
        stiffness: 'k',
      } as Record<string, Key>
      const prop = (own(field, k) ? field[k] : k) as Key
      if (a && ['axes', 'ruler', 'gravityArrow', 'walls', 'duration'].includes(k)) {
        if (k === 'duration') {
          if (!Number.isInteger(v) || v < 1 || v > 20) throw Error('range')
          line(world, k, v, a.duration)
          a = { ...a, duration: v }
        } else {
          if (v !== 0 && v !== 1) throw Error('range')
          if (k === 'walls') {
            const f = surface(a)
            a = { ...a, walls: { x: f.x, y: f.y, width: f.width, height: 10, ...a.walls, enabled: !!v } }
          } else a = { ...a, [k]: !!v }
          line(world, k, v ? 'On' : 'Off')
        }
        continue
      }
      if (prop !== 'g' && (a || !controls[d.setup.kind].includes(prop))) throw Error('property')
      const [, unit, min, max] = fields[prop]
      const n = valid(absolute(o, p[prop]), min, max)
      line(world, fields[prop][0] + ' ' + unit, n, p[prop])
      p[prop] = n
      continue
    }
    if (!a) throw Error('assembly')
    if (action === 'add') {
      if (k === 'doublePendulum') {
        if (!pendulum || targets.length || d.mentioned.length || v !== 0) throw Error('shape')
        if (a.parts.length + 2 > maxParts || a.links.length + 2 > maxLinks) throw Error('space')
        a = doublePendulum(d.instruction, am, a)
        for (const bob of a.parts.slice(-2)) {
          selected.add(bob.id)
          line(bob.name, t('Add', 'ጨምር'), round(bob.mass) + ' kg')
        }
        a.links.slice(-2).forEach((rod, i) => {
          line(
            i ? t('Lower rod', 'ሁለተኛ ዘንግ') : t('Upper rod', 'የመጀመሪያ ዘንግ'),
            t('Length', 'ርዝመት'),
            round(rod.length) + ' m',
          )
        })
        continue
      }
      const floor = surface(a)
      const center = floor.x,
        width = floor.width
      if (k === 'water') {
        if ((a.waters?.length ?? 0) >= 8 || parts.length > 1) throw Error('water limit')
        const container = parts[0]
        const left = Math.min(...a.parts.map((q) => q.x - q.width / 2)),
          right = Math.max(...a.parts.map((q) => q.x + q.width / 2))
        const w = water({
          x: container?.x ?? (a.parts.length ? (left + right) / 2 : floor.x),
          model: 'particles',
          tank: !container,
          y: container ? container.y - container.height / 2 : floor.y,
          width:
            container?.width ??
            Math.min(400, Math.max(6, a.parts.length ? right - left + 3 : floor.width * 0.6)),
          height: container?.height ?? 3,
          fill: valid(v, 0, 1),
          name: t('Water', 'ውሃ') + ' ' + ((a.waters?.length ?? 0) + 1),
        })
        a = { ...a, waters: [...(a.waters ?? []), w] }
        last = w.id
        line(
          w.name,
          t('Add water', 'ውሃ ጨምር'),
          round(w.fill * 100) + '% · ' + round(w.width) + ' × ' + round(w.height) + ' m',
        )
      } else {
        if (a.parts.length >= maxParts || !['box', 'disk', 'platform', 'ramp'].includes(k))
          throw Error('shape')
        const type = k === 'ramp' ? 'polygon' : k === 'disk' ? 'disk' : 'box',
          ramp = k === 'ramp',
          platform = k === 'platform'
        const name =
          (ramp
            ? t('Ramp', 'ተዳፋት')
            : platform
              ? t('Platform', 'መድረክ')
              : type === 'disk'
                ? t('Ball', 'ኳስ')
                : t('Block', 'ሳጥን')) +
          ' ' +
          (a.parts.filter((o) => o.shape === type).length + 1)
        const o = part(crypto.randomUUID(), {
          shape: type,
          name,
          x: center,
          y: floor.y + (ramp ? 1 : platform ? 2.5 : 4),
          mass: v === 0 ? 1 : valid(v, 0.1, 100),
          width: ramp ? 6 : platform ? Math.max(2, Math.min(width / 2, 6)) : 1,
          height: ramp ? 3 : platform ? 0.28 : 1,
          fixed: ramp || platform,
          vertices: ramp
            ? [
                { x: -2, y: -1 },
                { x: 4, y: -1 },
                { x: -2, y: 2 },
              ]
            : [],
        })
        if (!o.fixed && parts.length) Object.assign(o, freeSpot(a, o, parts[0] ?? o))
        else Object.assign(o, freeSlot(a, o, a.parts))
        a = { ...a, parts: [...a.parts, aboveGround(a, o)] }
        last = o.id
        line(name, t('Add', 'ጨምር'), round(o.x) + ', ' + round(o.y) + ' m')
      }
      selected.add(last)
      continue
    }
    if (action === 'copy') {
      if (
        a.parts.length === maxParts ||
        parts.length !== 1 ||
        targets.length !== 1 ||
        !['mass', 'factor', 'none'].includes(k)
      )
        throw Error('copy')
      const b = parts[0]
      if (frozen(a, b)) throw Error('locked')
      const pos =
        d.live && d.setup.assembly
          ? (d.samples[d.setup.assembly.parts.findIndex((o) => o.id === b.id)] ?? b)
          : b
      const name =
        b.name.replace(/\s*\d+$/, '').slice(0, 36) +
        ' ' +
        (1 + a.parts.filter((o) => o.shape === b.shape).length)
      const clone: Part = {
        ...b,
        ...freeSpot(a, b, pos),
        name,
        id: crypto.randomUUID(),
        inkId: undefined,
        inkIds: undefined,
        inkPose: undefined,
        compound: undefined,
        group: undefined,
        mass: valid(k === 'mass' ? v : k === 'factor' ? b.mass * v : b.mass, 0.1, 100),
        supplied: [...new Set([...b.supplied, 'mass' as const])],
      }
      a = { ...a, parts: [...a.parts, clone] }
      last = clone.id
      selected.add(last)
      line(
        clone.name,
        t('Copy', 'ቅጂ') + ' · ' + b.name,
        round(clone.mass) + ' kg · (' + round(clone.x) + ', ' + round(clone.y) + ') m',
      )
      continue
    }
    if (action === 'connect') {
      if (
        !joints.includes(k as Link['type']) ||
        parts.length !== targets.length ||
        !parts.length ||
        parts.length > 2 ||
        a.links.length >= maxLinks
      )
        throw Error('joint')
      const end = parts.find((o) => !o.fixed) ?? parts[0],
        start = parts.find((p) => p !== end)
      if (parts.some((q) => frozen(a!, q) || ['decorative', 'sensor'].includes(modeOf(q))))
        throw Error('locked')
      if ((end.compound && start?.compound === end.compound) || (!start && end.fixed))
        throw Error('joint')
      const type = k as Link['type'],
        pivot = hinged(type)
      const live =
        d.live && d.samples.length === a.parts.length
          ? ({ b: d.samples, t: d.time, theta: 0 } as Frame)
          : undefined
      const l = makeJoint(a, end.id, type, start?.id ?? null, live)
      if (jointAdvice(a, l, (s) => s)) throw Error('joint')
      if (v !== 0 && !pivot && type !== 'pulley') l.length = valid(v, 0.05, 100)
      a = { ...a, links: [...a.links, l] }
      last = l.id
      selected.add(l.id)
      line(
        k,
        (start?.name ?? world) + ' ↔ ' + end.name,
        pivot ? t('Pivot', 'መዞሪያ') : round(l.length) + ' m',
      )
      continue
    }
    if (!targets.length) throw Error('target')
    for (const key of targets) {
      if (!a) throw Error('target')
      const b: Part | undefined = a.parts.find((o) => o.id === key)
      const l: Link | undefined = a.links.find((o) => o.id === key)
      const w: Water | undefined = a.waters?.find((o) => o.id === key)
      const f: ReturnType<typeof surface> | undefined = key === ':ground' ? surface(a) : undefined
      const subject = b ?? l ?? w ?? f
      if (!subject) throw Error('target')
      if (frozen(a, subject)) throw Error('locked')
      const name = subject.name ?? label(key)
      if (action === 'remove') {
        if (
          !asksDelete(d.instruction) ||
          blocked(d.instruction) ||
          f ||
          (d.mentioned.length && !d.mentioned.includes(o.targets[targets.indexOf(key)]))
        )
          throw Error('remove')
        if (a.links.some((l) => (l.a === key || l.b === key) && frozen(a!, l))) throw Error('locked')
        const links: Link[] = a.links.filter((l) => l.id !== key && l.a !== key && l.b !== key)
        if (b && links.length !== a.links.length)
          line(name, t('Remove links', 'ማገናኛ አስወግድ'), a.links.length - links.length)
        a = {
          ...a,
          parts: a.parts.filter((o) => o.id !== key),
          links,
          waters: a.waters?.filter((w) => w.id !== key),
        }
        line(name, t('Remove', 'አስወግድ'), '−')
        continue
      }
      selected.add(key)
      if (action === 'cut' || action === 'reconnect') {
        if (!l || l.type !== 'rope' || !Number.isInteger(v)) throw Error('joint')
        const n: number = l.segments ?? 1
        const cutAt: number | undefined =
          action === 'cut' ? valid(v || Math.ceil(n / 2), 1, n) : undefined
        a = {
          ...a,
          links: a.links.map((r): Link =>
            r !== l
              ? r
              : {
                  ...l,
                  cutAt,
                  reconnect: (l.reconnect ?? 0) + (cutAt ? 0 : 1),
                  initialNodes: undefined,
                  breakForce: action === 'reconnect' && !l.cutAt ? undefined : l.breakForce,
                },
          ),
        }
        line(name, action, cutAt ?? t('Reconnected', 'ተያይዟል'))
        continue
      }
      if (action === 'collider') {
        if (!b || !['box', 'disk', 'none', 'outline'].includes(k)) throw Error('shape')
        a = replacePart(a, { ...b, collisionShape: k as Part['collisionShape'] })
        line(name, t('Collision shape', 'የግጭት ቅርጽ'), k, b.collisionShape ?? 'outline')
        continue
      }
      if (action === 'fluid') {
        if (!w || !['particles', 'bath', 'eco', 'standard', 'fine'].includes(k)) throw Error('water')
        const patch: Partial<Water> =
          k === 'bath' || k === 'particles'
            ? { model: k }
            : { model: 'particles', quality: k as Water['quality'] }
        a = { ...a, ...waterPatch(a, key, patch) }
        line(name, t('Water model', 'የውሃ ሞዴል'), k)
        continue
      }
      if (action === 'material') {
        if (!b || !own(materials, k)) throw Error('material')
        const material = k as keyof typeof materials
        a = replacePart(a, { ...b, material, ...materials[material] })
        line(name, 'Material', material, b.material ?? 'custom')
        for (const [prop, val] of Object.entries(materials[material]))
          line(name, prop, val, b[prop as keyof typeof materials.wood] ?? 1000)
        continue
      }
      if (action === 'motion') {
        if (!b || !motions.includes(k as MotionKind)) throw Error('motion')
        const q = withMode(b, k as MotionKind)
        if (modeOf(q) !== k) throw Error('motion')
        a = replacePart(a, q)
        line(name, 'Body type', k, modeOf(b))
        continue
      }
      if (action === 'law') {
        if (!l || l.type !== 'spring' || !modes.includes(k as (typeof modes)[number])) throw Error('law')
        a = {
          ...a,
          links: a.links.map((q) => (q === l ? { ...q, law: k as (typeof modes)[number] } : q)),
        }
        line(name, 'Response', k, l.law ?? 'both')
        continue
      }
      if (!['scale', 'set'].includes(action)) throw Error('action')
      if (b) {
        if (k === 'afloat') {
          const water = a.waters?.at(-1)
          if (!water) throw Error('water')
          const y = water.y + water.fill * water.height + b.height * 0.65
          const x = water.x + (targets.indexOf(key) - (targets.length - 1) / 2) * (b.width + 0.1)
          a = replacePart(a, { ...b, x, y })
          line(name, t('Above water', 'ከውሃ በላይ'), round(x) + ', ' + round(y) + ' m')
          continue
        }
        if (k === 'inclination') {
          const info = rampInfo(b)
          if (!info) throw Error('inclination')
          const n = valid(absolute(o, info.angle), 1, 85)
          a = tilt(a, b.id, n, true)
          line(name, 'Inclination', round(n) + '°', round(info.angle) + '°')
          continue
        }
        if (['fixedRotation', 'fluid', 'grabbable'].includes(k)) {
          if ((v !== 0 && v !== 1) || action !== 'set') throw Error('range')
          a = replacePart(a, { ...b, [k]: !!v })
          line(name, k, v ? 'On' : 'Off')
          continue
        }
        if (
          k === 'density' ||
          k === 'torque' ||
          k === 'gravityScale' ||
          k === 'spinDrag' ||
          k === 'linearDamping' ||
          k === 'inertia' ||
          k === 'collisionGroup' ||
          k === 'collisionMask'
        ) {
          const prev = b[k] ?? (k === 'density' ? 1000 : k === 'gravityScale' ? 1 : 0)
          const n = absolute(o, prev)
          a = replacePart(a, {
            ...b,
            [k]: n,
            ...(k === 'density' ? { material: 'custom' as const } : {}),
          })
          line(name, k, n, prev)
          continue
        }
        if (!materialKeys.includes(k as MaterialKey)) throw Error('body property')
        const prop = k as MaterialKey
        const n = valid(absolute(o, b[prop]), ...bounds[prop])
        if (
          (['mass', 'fx', 'fy', 'drag'].includes(k) && modeOf(b) !== 'dynamic') ||
          (['vx', 'vy', 'spin'].includes(k) && b.fixed)
        )
          throw Error('fixed')
        let q = prop === 'angle' ? rotateAround(b, n) : edited(b, prop, n)
        if (q[prop] !== n) throw Error('range')
        if (['x', 'y', 'angle', 'width', 'height'].includes(k)) q = aboveGround(a, q)
        a = replacePart(a, q)
        line(name, k, q[prop], b[prop])
        continue
      }
      if (f && k === 'enabled') {
        valid(v, 0, 1)
        a = { ...a, floor: !!v, ground: { ...f, deleted: false } }
        line(name, 'Ground', v ? 'On' : 'Off')
        continue
      }
      const allowed: string[] = l
        ? [
            'length',
            'k',
            'damping',
            'x',
            'y',
            'segments',
            'ropeMass',
            'restAngle',
            'stretch',
            'preload',
            'coils',
            'lower',
            'upper',
            'axis',
            'rate',
            'drive',
            'ratio',
            'breakForce',
            'breakTorque',
            'ropeCollision',
            'collide',
          ]
        : w
          ? [
              'fill',
              'density',
              'flowX',
              'flowY',
              'x',
              'y',
              'width',
              'height',
              'drag',
              'tank',
              'dots',
              'viscosity',
              'emit',
              'drain',
              'spout',
              'outlet',
              'jetX',
              'jetY',
            ]
          : ['x', 'y', 'width', 'friction', 'bounce']
      if (!allowed.includes(k)) throw Error('property')
      const prev =
        (subject as unknown as Record<string, number>)[k] ??
        (k === 'segments' ? 1 : k === 'ropeMass' ? 0.04 : 0)
      const n = absolute(o, prev)
      const flag = ['tank', 'dots', 'ropeCollision', 'collide'].includes(k)
      if (flag && ((v !== 0 && v !== 1) || action !== 'set')) throw Error('range')
      if (l) {
        const kinds: Record<string, string[]> = {
          stretch: ['rope'],
          segments: ['rope'],
          ropeMass: ['rope'],
          ropeCollision: ['rope'],
          restAngle: ['torsion'],
          coils: ['spring'],
          preload: ['spring', 'torsion'],
          length: ['rope', 'spring', 'rod', 'distance'],
          k: ['spring', 'rope', 'torsion'],
          damping: ['spring', 'rope', 'torsion'],
          axis: ['slider'],
          rate: ['motor', 'slider'],
          drive: ['motor', 'slider'],
          ratio: ['pulley'],
          lower: ['distance', 'pin', 'motor', 'torsion', 'slider', 'spring'],
          upper: ['distance', 'pin', 'motor', 'torsion', 'slider', 'spring'],
        }
        if (own(kinds, k) && !kinds[k].includes(l.type)) throw Error('property')
        const clear = k === 'segments' || k === 'length'
        a = {
          ...a,
          links: a.links.map((q) =>
            q.id === key
              ? {
                  ...q,
                  [k]: flag ? !!v : n,
                  ...(clear
                    ? { initialNodes: undefined, cutAt: k === 'segments' ? undefined : q.cutAt }
                    : {}),
                }
              : q,
          ),
        }
      }
      if (w) {
        const active = [
          'tank',
          'dots',
          'viscosity',
          'emit',
          'drain',
          'spout',
          'outlet',
          'jetX',
          'jetY',
        ].includes(k)
        a = {
          ...a,
          ...waterPatch(a, key, {
            [k]: flag ? !!v : n,
            ...(active && w.model !== 'particles' ? { model: 'particles' } : {}),
          }),
        }
      }
      if (f) a = { ...a, ground: { ...f, [k]: n, ...(k === 'width' ? { infinite: false } : {}) } }
      line(name, k, flag ? (v ? 'On' : 'Off') : n, flag ? undefined : prev)
    }
  }
  if (a && (d.setup.assembly?.floor !== a.floor || d.setup.assembly?.ground?.y !== a.ground?.y)) {
    const scene = a
    a = { ...a, parts: a.parts.map((o) => (simulated(scene, o) ? aboveGround(scene, o) : o)) }
  }
  const canvas = a && !a.parts.length && d.canvas ? sheetOf(a) : undefined
  if (canvas && !sheetSchema.safeParse(canvas).success) throw Error('range')
  if (canvas && a) a = undefined
  if (a && !assemblySchema.safeParse(a).success) throw Error('range')
  if (comparison) {
    if (canvas || !lines.length || (!d.setup.assembly && !!d.canvas)) throw Error('compare')
    lines.unshift({
      name: t('What if?', 'ቢሆንስ?'),
      property: t('Change B only', 'B ብቻ ቀይር'),
      after: 'A ↔ B',
    })
  }
  return {
    setup: { ...d.setup, p, assembly: a },
    playback,
    comparison,
    canvas,
    lines,
    focus: [...selected],
    overlays,
    note: plan.note,
  }
}
