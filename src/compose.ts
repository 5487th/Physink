import { sheetOf, toPaper } from './environment.ts'
import { aboveGround } from './assembly.ts'
import { placeNew } from './placement.ts'
import { doublePendulum, doublePendulumRequest, pendulumProject } from './pendulum.ts'
import { tilt } from './inclination.ts'
import {
  active,
  assemblySchema,
  bindInk,
  centroid,
  connect,
  constrain,
  distance,
  edited,
  limit,
  maxLinks,
  maxParts,
  ordered,
  part,
  partSchema,
  type Assembly,
  type Part,
  type Point,
  type MaterialKey,
} from './assembly.ts'
import { box, coordinate, path, vectorOutlines, type Outline } from './outline.ts'
import { penLabels, readPhoto } from './photo.ts'
import { coversLabel, type InkLabel } from './labelOCR.ts'
import { combineInk, type InkUse } from './labelBinding.ts'
import type { ScanInfo } from './photoScan.ts'
import { measurements, unitText } from './measurements.ts'
import { round, type Design, type Project, type Reading } from './schema.ts'

type Item = Outline & { label?: string; fixed?: boolean; massLabel?: string }
type Label = Point & { text: string }
export type Build = {
  scene?: Project
  model?: Project
  skipped: number
  photo: boolean
  scans?: ScanInfo[]
  inkUses?: InkUse[]
  from: 'vision' | 'ink' | 'description'
}
const connection = (o: Item) => o.type === 'rope' || o.type === 'spring' || o.type === 'rod'
function planItems(plan: Design, ratio = 1.5): Item[] {
  const w = 640,
    h = w / constrain(ratio, 0.25, 4)
  return plan.map((g) => {
    const a = { x: (g.x1 * w) / 1000, y: (g.y1 * h) / 1000 },
      b = { x: (g.x2 * w) / 1000, y: (g.y2 * h) / 1000 },
      label = g.label
    const { left, right, top, bottom, center, width, height } = box([a, b])
    if (g.shape === 'ramp-left' || g.shape === 'ramp-right') {
      const x = g.shape === 'ramp-right' ? left : right
      return {
        ...path('polygon', [
          { x, y: top },
          { x: left, y: bottom },
          { x: right, y: bottom },
        ]),
        label,
        fixed: true,
      }
    }
    if (g.shape === 'disc') {
      const d = (width + height) / 2
      return { type: 'disk', center, width: d, height: d, angle: 0, points: [], label }
    }
    if (g.shape === 'block' || g.shape === 'platform') {
      return {
        type: 'box',
        center,
        width,
        height,
        angle: 0,
        points: [],
        fixed: g.shape === 'platform',
        label,
      }
    }
    return { ...path(g.shape === 'rail' ? 'track' : g.shape, [a, b]), label }
  })
}
const countsAm: Record<string, string> = {
  አንድ: '1',
  ሁለት: '2',
  ሦስት: '3',
  ሶስት: '3',
  አራት: '4',
  አምስት: '5',
  ስድስት: '6',
  ሰባት: '7',
  ስምንት: '8',
  ዘጠኝ: '9',
  አሥር: '10',
  አስር: '10',
}
function descriptionText(text: string) {
  return unitText(text)
    .replace(/አንድ|ሁለት|[ሶሦ]ስት|አራት|አምስት|ስድስት|ሰባት|ስምንት|ዘጠኝ|አ[ሥስ]ር/g, (n) => countsAm[n])
    .replace(/ኳሶች|ኳስ/g, ' ball ')
    .replace(/ተዳ[ፋፉ]ት/g, ' ramp ')
    .replace(/ሳጥኖች|ሳጥን|ብሎኮች|ብሎክ/g, ' box ')
    .replace(/ጋሪዎች|ጋሪ/g, ' cart ')
    .replace(/መድረኮች|መድረክ/g, ' platform ')
    .replace(/ገመድ/g, ' rope ')
    .replace(/ግጭት/g, ' collision ')
}
// When AI is disconnected only explicit nouns and simple arrangements are used.
// Each occurrence becomes an independent body.
export function describedShapes(text: string): Item[] {
  if (doublePendulumRequest(text)) {
    const a = doublePendulum(text, false)
    const bodies = a.parts.map((body) => ({
      type: 'disk' as const,
      points: [],
      angle: 0,
      center: toPaper(a, body),
      width: body.width * a.pixelsPerMeter,
      height: body.height * a.pixelsPerMeter,
      label: body.mass + ' kg',
    }))
    return [...bodies, ...a.links.map((link, i) => path('rod', [toPaper(a, link), bodies[i].center]))]
  }
  const items: Item[] = []
  const numbers: Record<string, number> = {
    a: 1,
    an: 1,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  }
  const re =
    /\b(?:(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:(\d+(?:\.\d+)?\s*kg)\s+)?(?:(?:small|large|heavy|light|identical|red|blue|green|bouncy|wooden|rubber)\s+)*(balls?|dis[ck]s?|circles?|spheres?|blocks?|crates?|boxes|box|squares?|cubes?|carts?|dominoes|dominos|platforms?|ramps?|inclines?|hills?|slopes?|walls?|shelve[s]?|shelf|marbles?|bobs?|masses|mass|football|pendulum)\b/gi
  const source = descriptionText(text)
    .replace(/\b(?:of|with|having)\s+(?:a\s+)?mass(?:\s+of)?(?=\s+\d)/gi, ' ')
    .replace(
      /\b(?:label|mark|call|name) (?:the )?(?:first|second|third|fourth|last|left|right)?\s*(?:ball|block|disc|box|cart|mass)\b/gi,
      ' ',
    )
    .replace(
      /\b(?:the )?(?:first|second|third|fourth|last|left|right) (?:ball|block|disc|box|cart|mass)\b/gi,
      ' ',
    )
  const stack = /stack|tower|on top of|above another/i.test(source)
  const collision = /colli|toward(s)? (each other|one another)/i.test(source)
  let moving = 0,
    fixed = 0
  for (const m of source.matchAll(re)) {
    const count = constrain((numbers[m[1]?.toLowerCase()] ?? Number(m[1])) || 1, 1, maxParts)
    for (let j = 0; j < count && items.length < maxParts; j++) {
      const noun = m[3],
        domino = /domino/i.test(noun),
        wall = /wall/i.test(noun)
      if (/ramp|slop|incline|hill/i.test(noun)) {
        const x = 65 + fixed++ * 420
        items.push({
          ...path('polygon', [
            { x, y: 170 },
            { x, y: 385 },
            { x: x + 395, y: 385 },
          ]),
          fixed: true,
        })
        continue
      }
      const immovable = wall || /platform|shel/i.test(noun)
      if (immovable) {
        items.push({
          type: 'box',
          width: wall ? 15 : 425,
          height: wall ? 300 : 16,
          center: { x: wall ? 585 : 255, y: wall ? 225 : 320 + fixed * 110 },
          fixed: true,
          angle: 0,
          points: [],
        })
        fixed++
        continue
      }
      const disk = /ball|dis[ck]|circle|sphere|marble|bob|pendulum/i.test(noun)
      const center = {
        x: stack ? 125 : 110 + moving * (domino ? 38 : collision ? 195 : 78),
        y: stack ? 282 - moving * 58 : domino ? 267 : collision ? 282 : 115 - (moving % 2) * 5,
      }
      const label =
        domino && moving === 0 ? '1 m/s' : collision ? (moving === 0 ? '3 m/s' : '-3 m/s') : ''
      items.push({
        type: disk ? 'disk' : 'box',
        width: domino ? 14 : 56,
        height: domino ? 85 : 56,
        center,
        angle: domino && !moving ? -15 : 0,
        points: [],
        label,
        massLabel: m[2],
      })
      moving++
    }
  }
  const movers = items.filter((o) => !o.fixed)
  // Position objects on a described incline before applying its measured angle.
  const slope = items.find((o) => o.type === 'polygon' && o.fixed)
  if (slope && !stack && !/above|drop|fall|launch/i.test(text)) {
    for (const [i, m] of movers.entries()) {
      const x = slope.center.x - slope.width / 2 + 46 + i * 74
      if (x > slope.center.x + slope.width / 2) break
      m.center = {
        x,
        y:
          slope.center.y +
          ((x - slope.center.x) * slope.height) / slope.width -
          (m.height / 2) * Math.hypot(1, slope.height / slope.width) -
          0.7,
      }
    }
  }
  if (!movers.length && /free.?fall|projectile|drop|launch/i.test(text)) {
    const disk: Item = {
      type: 'disk',
      width: 40,
      height: 40,
      angle: 0,
      points: [],
      center: { x: 100, y: 180 },
    }
    items.push(disk)
    movers.push(disk)
  }
  if (movers.length && /rope|spring|pendulum|\brod\b|ስፕሪንግ/i.test(source)) {
    const type = /spring|ስፕሪንግ/i.test(source) ? 'spring' : /rope/i.test(source) ? 'rope' : 'rod'
    const pivot = {
      x: movers[0].center.x - (/pendulum/i.test(text) ? 72 : 0),
      y: movers[0].center.y - 175,
    }
    items.push(path(type, [movers.length > 1 ? movers[1].center : pivot, movers[0].center]))
  }
  return items
}
// Match distinct model readings to clean traced outlines without replacing
// pen geometry with estimated bounding boxes. Require like-for-like counts
// and consistent relative positions within each class of shape.
function bindReadings(items: Item[], design: Design) {
  const detected = planItems(design)
  const normalize = (list: Item[]) => {
    const points = list.map((q) => q.center),
      extent = box(points)
    const xs = Math.max(extent.width, ...list.map((q) => q.width), 1)
    const ys = Math.max(extent.height, ...list.map((q) => q.height), 1)
    return list.map((q) => ({
      item: q,
      x: (q.center.x - extent.center.x) / xs,
      y: (q.center.y - extent.center.y) / ys,
    }))
  }
  for (const type of ['box', 'disk', 'arrow', 'spring', 'rope', 'rod'] as const) {
    const labels = detected.filter((g) => g.type === type),
      outlines = items.filter((g) => g.type === type)
    if (labels.length !== outlines.length || !labels.some((g) => g.label)) continue
    const source = normalize(labels),
      target = normalize(outlines)
    const claimed = new Set<Item>()
    for (const label of source) {
      if (!label.item.label) continue
      const candidates = target
        .map((v) => ({ item: v.item, d: distance(v, label) }))
        .sort((a, b) => a.d - b.d)
      const hit = candidates[0]
      if (hit.d > 0.34 || claimed.has(hit.item) || (candidates[1] && candidates[1].d - hit.d < 0.12))
        continue
      claimed.add(hit.item)
      hit.item.label = label.item.label
    }
  }
}
function inferRods(items: Item[]) {
  const disks = items.filter((o) => o.type === 'disk')
  for (const o of items) {
    if (o.type !== 'track' || o.points.length !== 2 || o.height < o.width * 0.65) continue
    const [top, end] = o.points.slice().sort((a, b) => a.y - b.y)
    if (
      disks.some(
        (b) => distance(end, b.center) < b.width * 0.82 && distance(top, b.center) > b.width * 1.6,
      )
    ) {
      o.type = 'rod'
      o.points = [top, end]
    }
  }
}
function uniformLabels(o: Part, text: string, typed: boolean, allowFix = true) {
  text = unitText(text)
  const assign = (key: MaterialKey, n: number) => {
    if (!Number.isFinite(n) || limit(key, n) !== n || (!typed && o.supplied.includes(key))) return
    o[key] = n
    if (typed && !o.supplied.includes(key)) o.supplied.push(key)
  }
  const m = measurements(text, 'push'),
    r = measurements(text, 'collision')
  const value = text.match(/(-?\d+(?:\.\d+)?)\s*m\/s(?![²2])/i)
  if (m.m !== undefined) assign('mass', m.m)
  if (m.mu !== undefined) assign('friction', m.mu)
  if (m.force !== undefined) assign('fx', m.force)
  if (r.e !== undefined) assign('bounce', r.e)
  const angle = Number(text.match(/(\d+(?:\.\d+)?)\s*(?:°|deg|ዲግሪ)/i)?.[1] ?? 0)
  if (value) {
    const v = Number(value[1])
    const sign = /left|ወደ ግራ/i.test(text) ? -1 : /right|ወደ ቀኝ/i.test(text) ? 1 : Math.sign(v)
    const a = /\bup(?:wards?)?\b|ወደ ላይ/i.test(text)
      ? 90
      : /\bdownwards?\b|vertical(ly)? down|m\/s\s+down\b(?!\s+(?:a |the )?(?:ramp|slope|incline))|ወደ ታች/i.test(
            text,
          )
        ? -90
        : angle
    assign('vx', round(sign * Math.abs(v) * Math.cos((a * Math.PI) / 180), 5))
    assign('vy', round(Math.abs(v) * Math.sin((a * Math.PI) / 180), 5))
  }
  const drag = measurements(text, 'fall').drag
  if (drag !== undefined) assign('drag', drag)
  if (allowFix && /\bfixed\b|\bstatic\b|immovable|ቋሚ/i.test(text)) o.fixed = true
  if (allowFix && /\bmovable\b|\bdynamic\b/i.test(text) && o.shape !== 'track') o.fixed = false
}
export function compile(
  p: Project,
  raw: Item[],
  reading?: Reading,
  am = false,
  online = false,
  mode: Build['from'] = 'ink',
  observations: InkLabel[] = [],
) {
  const items = structuredClone(raw)
  inferRods(items)
  if (mode === 'ink' && reading?.design) bindReadings(items, reading.design)
  const labels: Label[] = p.marks
    .filter((m) => m.type === 'text' && !m.joinedInto && !m.annotation)
    .map((m) => ({ ...coordinate(m, m.w / 2, m.h / 2), text: m.text! }))
  const prompt = unitText(p.instructions)
  const typed = [prompt, ...labels.map((l) => l.text)].join(' ')
  const detected = reading?.labels ?? ''
  const explicit = measurements(typed, 'ramp')
  const rawGravity = /zero gravity|no gravity|weightless|\b0\s*g\b/i.test(typed) ? 0 : explicit.g
  const g = rawGravity ?? reading?.measurements.find((m) => m.key === 'g')?.value ?? p.p.g
  const outlines = items.filter((o) => !connection(o) && o.type !== 'arrow')
  const points = outlines.flatMap((o) =>
    o.points.length
      ? o.points
      : [
          { x: o.center.x - o.width / 2, y: o.center.y - o.height / 2 },
          { x: o.center.x + o.width / 2, y: o.center.y + o.height / 2 },
        ],
  )
  if (!points.length) return
  const ext = box(points)
  const size = Math.max(ext.width, ext.height)
  const sheet = mode === 'ink' ? (p.assembly?.origin ? sheetOf(p.assembly) : p.sheet) : undefined
  const scale = constrain(
    Number(typed.match(/(\d+(?:\.\d+)?)\s*px\s*(?:\/|=)\s*(?:1\s*)?m\b/i)?.[1]) ||
      sheet?.pixelsPerMeter ||
      Math.max(48, size / 25),
    1,
    10000,
  )
  const bottom = outlines.some(
    (o) =>
      o.type === 'track' ||
      o.fixed ||
      (o.type === 'polygon' && o.points.length === 3) ||
      (o.width > 5 * o.height && o.type === 'box'),
  )
  const ground =
    sheet?.origin?.y ??
    ext.bottom + (bottom ? 0 : scale * (/colli|domino|stack|tower/i.test(prompt) ? 0.035 : 3.5))
  const x0 = sheet?.origin?.x ?? ext.left - scale
  const si = (q: Point) => ({ x: (q.x - x0) / scale, y: (ground - q.y) / scale })
  const parts: Part[] = [],
    pairs: { o: Part; item: Item }[] = []
  const t = (en: string, alt: string) => (am ? alt : en)
  const authored = new Map<string, Part>()
  const counts = new Map<string, number>()
  for (const item of outlines) {
    if (parts.length >= maxParts) break
    const { type, width, height, center, points } = item
    if (type !== 'disk' && type !== 'box' && type !== 'polygon' && type !== 'track') continue
    const w = limit('width', width / scale),
      h = type === 'disk' ? w : limit('height', height / scale)
    const ramp = type === 'polygon' && points.length === 3 && width > height * 0.75
    const fixed = item.fixed ?? (ramp || type === 'track' || (type === 'box' && width > height * 5))
    const label =
      type === 'disk'
        ? t('Disc', 'ክብ')
        : type === 'box'
          ? fixed
            ? t('Platform', 'መድረክ')
            : t('Block', 'ሳጥን')
          : type === 'track'
            ? t('Rail', 'መንገድ')
            : ramp
              ? t('Ramp', 'ተዳፋት')
              : t('Polygon', 'ባለ ብዙ ጎን')
    const count = (counts.get(label) ?? 0) + 1
    counts.set(label, count)
    const verts = points.map(si)
    const c = type === 'polygon' ? centroid(verts) : si(center)
    const o = part('o' + (parts.length + 1), {
      shape: type,
      name: label + ' ' + count,
      fixed,
      width: w,
      height: h,
      x: c.x,
      y: c.y,
      angle: limit('angle', item.angle % 360),
      vertices: verts.map((v) => ({ x: v.x - c.x, y: v.y - c.y })),
    })
    if (item.inkId) {
      o.inkId = item.inkId
      if (item.inkIds) o.inkIds = item.inkIds
      const mark = p.marks.find((m) => m.id === item.inkId)
      if (mark) {
        if (mark.name) o.name = mark.name
        for (const k of ['visible', 'locked', 'group', 'layer', 'opacity', 'order'] as const)
          if (mark[k] !== undefined) Object.assign(o, { [k]: mark[k] })
        if (!['#ebedf7', '#20253c'].includes(mark.color)) o.color = mark.color
      }
    }
    if (!partSchema.safeParse(o).success) continue
    if (o.inkId) authored.set(o.id, { ...o })
    if (item.label) uniformLabels(o, item.label, false, mode !== 'ink')
    parts.push(o)
    pairs.push({ o, item })
  }
  if (!parts.length) return
  const nearest = (pt: Point, list = pairs) => {
    let best: (typeof pairs)[number] | undefined,
      d = Infinity
    for (const entry of list) {
      const q = distance(entry.o, pt) - Math.min(entry.o.width, entry.o.height) / 2
      if (q < d) {
        d = q
        best = entry
      }
    }
    return { entry: best, d }
  }
  const a: Assembly = {
    parts,
    links: [],
    duration: 8,
    ...sheet,
    origin: { x: x0, y: ground },
    pixelsPerMeter: scale,
    floor:
      sheet?.floor !== false && !/no (?:ground|floor)|without (?:a )?(?:ground|floor)/i.test(prompt),
  }
  const initial = parts[active(a)]
  const movable = pairs.filter((q) => !q.o.fixed)
  const masses = [...prompt.matchAll(/(\d+(?:\.\d+)?)\s*(?:kg|ኪግ)(?!\/)/gi)]
  if (!initial.fixed) {
    if (
      movable.length === 1 ||
      !pairs.some(({ item }) => item.label && /\d+\s*kg\b/i.test(item.label))
    ) {
      uniformLabels(initial, detected, false, false)
      if (reading) for (const m of reading.measurements) if (m.key === 'm') initial.mass = m.value
    }
    // Keep separate speeds and a fixed support from changing the first body.
    const each = /\b(?:each(?!\s+other)|every|identical)\b|እያንዳንዱ/i.test(prompt)
    const speeds = [...prompt.matchAll(/(-?\d+(?:\.\d+)?)\s*m\/s(?![²2])/gi)]
    const pairsOfSpeeds = movable.length > 1 && speeds.length > 1
    // Keep a quantity with its noun group. In "two 3 kg balls and a 5 kg
    // box", the second mass belongs to the box, not to the second ball.
    const grouped = mode === 'description' && movable.some(({ item }) => item.massLabel)
    const common = (grouped ? prompt.replace(/\d+(?:\.\d+)?\s*kg(?!\/)/gi, '') : prompt).replace(
      /\b(?:fixed|stationary|static|immovable)\s+(?:flat\s+)?(?:platform|ground|wall|rail|ramp|slope|floor)s?\b/gi,
      ' ',
    )
    uniformLabels(
      initial,
      pairsOfSpeeds ? common.replace(/-?\d+(?:\.\d+)?\s*m\/s(?![²2])/gi, '') : common,
      true,
      parts.length === 1,
    )
    if (grouped || masses.length > 1 || each)
      movable.forEach(({ o, item }, i) => {
        const mass = grouped ? item.massLabel : masses[i]?.[0]
        if (mass) uniformLabels(o, mass, true)
        else if (each && masses.length === 1) uniformLabels(o, masses[0][0], true)
      })
    if (each) {
      const shared = common.replace(/-?\d+(?:\.\d+)?\s*(?:m\/s[²2]?|(?:kg|ኪግ)(?!\/))/gi, '')
      movable.slice(1).forEach(({ o }) => uniformLabels(o, shared, true, false))
    }
    if (pairsOfSpeeds || (each && speeds.length))
      movable.forEach(({ o }, i) => {
        const speed = speeds[i] ?? (each ? speeds[0] : undefined)
        if (!speed) return
        const first = speed.index!,
          last = first + speed[0].length
        const preceding = prompt
          .slice(Math.max(0, first - 28), first)
          .split(/[,;]|\band\b|\bwith\b/)
          .at(-1)!
        const following = prompt.slice(last, last + 19).split(/[,;]|\band\b|\bwith\b/)[0]
        const direction =
          following.match(
            /^\s*(?:(?:to|towards?)\s+(?:the\s+)?)?(left|right|upwards?|downwards?)\b/i,
          )?.[1] ?? preceding.match(/\b(left|right|upwards?|downwards?)\b(?:\s+at)?\s*$/i)?.[1]
        const inward = /toward(s)? (?:each other|one another)|head.on|colli/i.test(prompt)
        uniformLabels(o, speed[0] + ' ' + (direction ?? (inward && i === 1 ? 'left' : '')), true)
      })
    for (const tag of labels) {
      const { entry } = nearest(si(tag), /fixed|rail|ramp|static/i.test(tag.text) ? pairs : movable)
      if (entry) uniformLabels(entry.o, tag.text, true)
    }
    const height = measurements(typed, 'fall').h
    if (height !== undefined && !bottom && !items.some(connection)) {
      const groupDrop =
        mode === 'description' &&
        /drop|fall|release|ጣል|ውድቀት/i.test(prompt) &&
        !/stack|tower|on top of/i.test(prompt) &&
        prompt.match(/\d\s*m\b(?!\/)/gi)?.length === 1
      const targets = groupDrop ? movable.map(({ o }) => o) : [initial]
      for (const o of targets) Object.assign(o, edited(o, 'y', height + o.height / 2))
    }
  }
  const inkArrows: { id: string; center: Point; axis: Point }[] = []
  let estimatedArrows = 0
  for (const item of items) {
    if (!connection(item) && item.type !== 'arrow') continue
    let [q, u] = item.points.map(si)
    if (item.type === 'arrow') {
      const o = nearest(q, movable).entry?.o
      if (!o) continue
      const d = distance(q, u)
      if (!d) continue
      const dx = (u.x - q.x) / d,
        dy = (u.y - q.y) / d
      inkArrows.push({ id: o.id, center: item.center, axis: { x: dx, y: dy } })
      const nearby = labels
        .filter((l) => distance(item.center, l) < Math.max(110, d * scale * 0.65))
        .map((l) => l.text)
        .join(' ')
      const text = [nearby, prompt, item.label].join(' ')
      const f = measurements(text, 'push').force
      const v = measurements(text, 'projectile').v
      if (
        f === undefined &&
        v === undefined &&
        (dy < -0.94 ||
          observations.some(
            (l) =>
              (l.unit === 'N' || l.unit === 'm/s') &&
              distance(l, item.center) <= Math.max(112, l.width * 1.6),
          ))
      )
        continue
      const n = f ?? v ?? Math.min(d, 10)
      if (f === undefined && v === undefined) estimatedArrows++
      const kx = f === undefined ? 'vx' : 'fx',
        ky = f === undefined ? 'vy' : 'fy'
      o[kx] = limit(kx, round(n * dx, 4))
      o[ky] = limit(ky, round(n * dy, 4))
      const supplied = [nearby, prompt].join(' ')
      if (
        f !== undefined
          ? measurements(supplied, 'push').force !== undefined
          : measurements(supplied, 'projectile').v !== undefined
      )
        o.supplied = [...new Set<MaterialKey>([...o.supplied, kx, ky])]
      continue
    }
    if (a.links.length === maxLinks) continue
    if (nearest(q, movable).d < nearest(u, movable).d) {
      const temp = q
      q = u
      u = temp
    }
    const b = nearest(u, movable).entry?.o
    if (!b) continue
    const start = nearest(
      q,
      pairs.filter((v) => v.o !== b && !v.o.fixed),
    )
    const from = start.d < 0.65 ? (start.entry?.o.id ?? null) : null
    const l = connect(a, b.id, item.type as 'rope' | 'rod' | 'spring', from, q)
    if (item.inkId) l.inkId = item.inkId
    if (l.type === 'rope' && sheet) l.segments = 8
    const text = [item.label, typed].join(' ')
    const length = measurements(text, 'pendulum').l
    if (length !== undefined) l.length = length
    if (l.type === 'spring') l.k = measurements(text, 'spring').k ?? l.k
    if (Math.abs(l.x) <= 200 && Math.abs(l.y) <= 200) a.links.push(l)
  }
  const ramps = pairs.filter(({ o }) => o.fixed && o.shape === 'polygon' && o.vertices.length === 3)
  // A specified inclination changes the height about the base. Keep nearby
  // discs above the new contact face instead of burying them in the ramp.
  const inclination = explicit.angle ?? reading?.measurements.find((m) => m.key === 'angle')?.value
  let sorted = ordered(a)
  for (const { o } of ramps) {
    const nearestAngle = labels.filter((l) => measurements(l.text, 'ramp').angle !== undefined)
    const target = nearestAngle
      .filter((l) => nearest(si(l), ramps).entry?.o === o)
      .sort((u, v) => distance(si(u), o) - distance(si(v), o))[0]
    const angle = target
      ? measurements(target.text, 'ramp').angle
      : ramps.length === 1
        ? inclination
        : undefined
    sorted = tilt(sorted, o.id, angle, explicit.angle !== undefined && angle !== undefined)
  }
  // Carry material edits across drawing additions. A newly typed label
  // wins over a previous value. New geometry always comes from the ink.
  if (mode === 'ink' && p.assembly) {
    const saved = new Map(p.assembly.parts.filter((o) => o.inkId).map((o) => [o.inkId, o]))
    sorted.parts = sorted.parts.map((o) => {
      const before = saved.get(o.inkId)
      if (!before?.overrides || o.shape !== before.shape) return o
      return before.overrides.reduce(
        (v, k) =>
          v.supplied.includes(k) || ['height', 'width', 'x', 'y', 'angle'].includes(k)
            ? v
            : edited(v, k, before[k]),
        o,
      )
    })
    sorted.duration = p.assembly.duration
    if (!/floor|ground/i.test(prompt)) sorted.floor = p.assembly.floor
  }
  const local = combineInk(sorted, observations, inkArrows, reading)
  sorted = local.scene
  if (sheet) sorted = placeNew({ ...sorted, parts: sorted.parts.map((o) => aboveGround(sorted, o)) })
  sorted = { ...sorted, parts: sorted.parts.map((o) => bindInk(o, authored.get(o.id))) }
  const valid = assemblySchema.safeParse(sorted)
  if (!valid.success) return
  const skipped = outlines.length - parts.length
  const notes = [
    reading?.observation,
    mode === 'description'
      ? t('Arrangement inferred from the description.', 'አቀማመጡ ከመግለጫው ተገምቷል።')
      : mode === 'vision'
        ? t('Layout estimated by vision.', 'አቀማመጡን AI ገምቷል።')
        : t('Shapes traced from your sketch.', 'ቅርጾቹ ከስዕልዎ ተገኝተዋል።'),
    estimatedArrows
      ? t('Unlabeled arrows set an estimated starting velocity.', 'ቀስቶች የመጀመሪያ ፍጥነቱን ያሳያሉ።')
      : '',
    inclination && ramps.length ? String(inclination) + '° ' + t('incline', 'ተዳፋት') : '',
    skipped ? t('Some outlines could not be fitted.', 'አንዳንድ ቅርጾች አልተለዩም።') : '',
  ]
  const scene: Project = {
    ...p,
    assembly: valid.data,
    sheet: undefined,
    recognition: reading,
    p: { ...p.p, g },
    rolling: false,
    art: undefined,
    source: reading ? (online ? 'Online AI' : 'Local AI') : 'Sketch',
    draft: false,
    explicit: rawGravity !== undefined ? ['g'] : [],
    note: notes.filter(Boolean).join(' ').slice(0, 800),
    name: /^(Untitled experiment|ስም የሌለው ሙከራ)$/.test(p.name)
      ? t('Sketch study', 'የስዕል ሙከራ') +
        ' · ' +
        parts.length +
        ' ' +
        t(parts.length === 1 ? 'body' : 'bodies', 'ቁሶች')
      : p.name,
  }
  return { scene, skipped, inkUses: local.uses }
}
export async function trace(
  marks: Project['marks'],
  signal?: AbortSignal,
  onScan?: (info: ScanInfo) => void,
): Promise<Item[]> {
  const pen = await penLabels(marks, signal)
  if (pen) onScan?.(pen)
  const penIds = new Set(marks.filter((m) => m.type === 'pencil' && !m.closed).map((m) => m.id))
  const out = vectorOutlines(marks).filter(
    (o) => !pen?.labels?.length || !o.inkId || !penIds.has(o.inkId) || !coversLabel(pen.labels, o),
  )
  for (const m of marks
    .filter((m) => m.type === 'image' && !m.annotation && !m.joinedInto)
    .slice(0, 8)) {
    signal?.throwIfAborted()
    out.push(...(await readPhoto(m, signal, onScan)))
  }
  return out
}
export function assemble(
  p: Project,
  traced: Item[],
  reading?: Reading,
  am = false,
  online = false,
  scans: ScanInfo[] = [],
): Build {
  if (p.assembly && !p.draft) return { scene: p, skipped: 0, photo: false, from: 'ink' }
  // A pair of rods must form a chain. Matching shape counts alone also
  // accepts two independent pendulums or two rods with no fixed pivot.
  if (!p.marks.length && !traced.length && !p.assembly && doublePendulumRequest(p.instructions)) {
    return { scene: pendulumProject(p, am), skipped: 0, photo: false, from: 'description' }
  }
  const image = p.marks.find((m) => m.type === 'image')
  const photo = !!image
  const plan = reading?.design?.length
    ? compile(
        p,
        planItems(reading.design, image ? Math.abs(image.w / image.h) : 1.5),
        reading,
        am,
        online,
        'vision',
      )
    : undefined
  const ink = traced.length
    ? compile(
        p,
        traced,
        reading,
        am,
        online,
        'ink',
        scans.flatMap((s) => s.labels ?? []),
      )
    : undefined
  if (ink) {
    const aiLayout = plan?.scene.assembly?.parts.some((o) => !o.fixed) ? plan.scene : undefined
    if (reading?.design?.length) {
      const signature = (a: Assembly) =>
        a.parts
          .map((o) => o.shape)
          .sort()
          .join(' ') + a.links.length
      if (!aiLayout || signature(aiLayout.assembly!) !== signature(ink.scene.assembly!)) {
        ink.scene.recognition = { ...reading, confidence: 'low' }
        ink.scene.note = am
          ? 'የ AI ግምት ከስዕሉ ይለያል። ቅርጾቹን ያረጋግጡ።'
          : 'AI and traced outlines disagree. Check the shapes and labels before running.'
      }
    }
    return { ...ink, model: aiLayout, photo, from: 'ink' }
  }
  const named = describedShapes(p.instructions)
  const description = compile(p, named, reading, am, online, 'description')
  if (plan && description && !photo) {
    const signature = (a: Assembly) =>
      a.parts
        .map((o) => o.shape + (o.fixed ? '!' : ''))
        .sort()
        .join(' ') +
      a.links
        .map((l) => l.type)
        .sort()
        .join(' ')
    // User-specified counts and shape names win over visual model guesses.
    if (signature(plan.scene.assembly!) !== signature(description.scene.assembly!) && named.length) {
      description.scene.note =
        (am
          ? 'የቁሶቹ ብዛትና ቅርጽ ከመግለጫው ተወስደዋል።'
          : 'The AI layout differs from your description. Using the named shapes and counts.') +
        ' ' +
        (am ? 'አቀማመጡን ያረጋግጡ።' : 'Check the estimated positions.')
      return { ...description, model: plan.scene, photo, from: 'description' }
    }
  }
  if (plan) return { ...plan, photo, from: 'vision' }
  if (description) return { ...description, photo, from: 'description' }
  return { skipped: 0, photo, from: 'ink' }
}
