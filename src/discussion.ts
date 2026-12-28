import { aliases, editInput, references, type EditInput } from './editSchema.ts'
import { vectors, referenceMarks } from './library.ts'
import { vectorOutlines } from './outline.ts'
import type { Frame } from './physics.ts'
import type { Editor } from './useEditor'
import { partFor, linkFor } from './editor.ts'
import { round } from './schema.ts'
import type { Overlay } from './Scene'
import { objectScope } from './offlineEdits.ts'
import { jointAdvice } from './connections.ts'
import { modeOf } from './assembly.ts'
import { frozen, simulated } from './environment.ts'

export type Exchange = { instruction: string; focus: string[]; answer?: string }
type Params = {
  e: Editor
  frame?: Frame
  pad: boolean
  history: Exchange[]
  am: boolean
  playing: boolean
  speed: number
  overlay: Overlay
}
export function discussion(
  instruction: string,
  { e, frame, pad, history, am, playing, speed, overlay }: Params,
) {
  const { p, a } = e
  const visible = referenceMarks(p.marks, e.sheet).filter((m) => m.type !== 'image')
  const draft = pad && !p.assembly && !!p.draft
  const list = aliases(a, e.sheet)
  const ref = references(instruction, list)
  if (ref.unknown.length) throw Error('mention')
  const token = (id: string) => list.find((t) => t.id === id)?.token
  const recent = history.findLast((item) => item.focus.length)?.focus ?? []
  const selected = [
    ...new Set(
      e.ids
        .map((id) => token(partFor(a, id)?.id ?? linkFor(a, id)?.id ?? id))
        .filter((k): k is string => !!k),
    ),
  ]
  const samples = (draft ? [] : (frame?.b ?? [])).map(
    ({ x, y, vx, vy, ax, ay, angle, spin, ke, pe }) => ({ x, y, vx, vy, ax, ay, angle, spin, ke, pe }),
  )
  const jointSamples = frame?.joints?.map((j) => ({ ...j, id: token(j.id) }))
  const waterSamples = e.frame?.fluids?.map((w) => {
    let sum = 0
    for (let i = 0; i < w.values.length; i += 4) sum += Math.hypot(w.values[i + 2], w.values[i + 3])
    const n = w.values.length / 4
    return {
      id: token(w.id),
      particles: n,
      area: (n * w.step * w.step * Math.sqrt(3)) / 2,
      speed: n ? sum / n : 0,
    }
  })
  return editInput.parse({
    setup: { kind: p.kind, p: p.p, rolling: p.rolling, assembly: a },
    canvas: draft && !a ? e.sheet : undefined,
    instruction,
    selected,
    mentioned: ref.mentioned,
    recent: list.filter((q) => recent.includes(q.id)).map((q) => q.token),
    history: history
      .slice(-5)
      .map((x) => (x.instruction + (x.answer ? ' → ' + x.answer : '')).slice(0, 320)),
    vectors: vectors(visible, vectorOutlines(visible)).slice(0, 2000),
    time: frame?.t ?? 0,
    samples,
    playing,
    live: e.live,
    am,
    speed,
    jointSamples,
    waterSamples,
    panels: Object.entries(overlay)
      .filter(([, v]) => v)
      .map(([k]) => k),
  })
}
export const subjects = (d: EditInput) => {
  const a = d.setup.assembly
  const exact = d.mentioned.length ? d.mentioned : d.selected.length ? d.selected : d.recent
  const linked = exact.filter((k) => k[0] === 'J' || k[0] === 'W')
  if (d.mentioned.length || linked.length) return exact
  if (a) {
    const picked = objectScope(d, d.instruction.toLowerCase())
    if (picked.length) return picked.map((x) => x.k)
  }
  return exact
}
export function subjectIndex(d: EditInput, fallback = 0) {
  const a = d.setup.assembly
  if (!a) return 0
  const [ref] = subjects(d)
  if (ref?.startsWith('B')) return Number(ref.slice(1)) - 1
  if (ref?.startsWith('J'))
    return Math.max(
      0,
      a.parts.findIndex((p) => p.id === a.links[Number(ref.slice(1)) - 1]?.b),
    )
  return fallback < a.parts.length ? fallback : 0
}
export function subjectIds(d: EditInput) {
  const target = subjects(d)
  return aliases(d.setup.assembly, d.canvas)
    .filter((t) => target.includes(t.token))
    .map((t) => t.id)
}
export function diagnose(d: EditInput) {
  const a = d.setup.assembly
  if (!a) return
  const t = (en: string, am?: string) => (d.am && am ? am : en)
  const list: string[] = []
  if (!a.parts.some((o) => modeOf(o) === 'dynamic' && simulated(a, o)))
    list.push(
      t('No dynamic bodies. Set a solid to Dynamic to see it fall.', 'ተንቀሳቃሽ ቁስ የለም። የቁሱን ዓይነት ይቀይሩ።'),
    )
  if (d.setup.p.g === 0)
    list.push(
      t(
        'Gravity is zero. Set a starting velocity or apply a force.',
        'ስበት ዜሮ ነው። የመነሻ ፍጥነት ወይም ኃይል ይጨምሩ።',
      ),
    )
  for (const o of a.parts) {
    if (!simulated(a, o))
      list.push(o.name + ' · ' + t('Physics is off on this layer.', 'የዚህ ንብርብር ፊዚክስ ጠፍቷል።'))
    if (modeOf(o) === 'dynamic' && (o.collisionMask === 0 || o.collisionShape === 'none'))
      list.push(
        o.name +
          ' · ' +
          t('Contacts are off. It can fall through the floor.', 'ግጭት ጠፍቷል። ቁሱ መሬትን ያልፋል።'),
      )
    if (o.fixedRotation && o.torque)
      list.push(o.name + ' · ' + t('Unlock rotation for torque to act.', 'ቶርክ እንዲሠራ ዙረትን ይክፈቱ።'))
  }
  for (const l of a.links) {
    const message = jointAdvice(a, l, t)
    if (message) list.push((l.name ?? l.type) + ' · ' + message)
    if (l.cutAt || d.jointSamples?.find((x) => x.id === 'J' + (a.links.indexOf(l) + 1))?.broken)
      list.push(
        (l.name ?? l.type) +
          ' · ' +
          t('Broken connection. Select it to reconnect.', 'ግንኙነቱ ተቋርጧል። እንደገና ያገናኙ።'),
      )
  }
  if (!a.floor && !a.walls?.enabled && !a.parts.some((o) => o.fixed))
    list.push(
      t(
        'No floor or fixed supports. Free bodies can leave the canvas.',
        'መሬት ወይም ቋሚ ድጋፍ የለም። ቁሶች ውጭ ሊወጡ ይችላሉ።',
      ),
    )
  return (
    list.slice(0, 5).join('\n') ||
    t(
      'No common setup issues detected. Step through the run and inspect the forces or sensor overlaps.',
      'የታወቀ ችግር አልተገኘም። በየደረጃው ኃይሎችን ያረጋግጡ።',
    )
  )
}

export function clarification(d: EditInput) {
  const a = d.setup.assembly
  if (!a) return
  const t = (en: string, am: string) => (d.am ? am : en)
  const tokens = subjects(d)
  if (tokens.some((k) => k.startsWith('B') && frozen(a, a.parts[Number(k.slice(1)) - 1])))
    return t('Unlock this object or its layer to edit it.', 'ቁሱን ወይም ንብርብሩን ይክፈቱ።')
  if (/connect|join|pulley|አገናኝ|መዘውር/i.test(d.instruction))
    return t(
      'Which bodies should be connected? Shift-select two or name them with @.',
      'የትኞቹ ቁሶች ይገናኙ? Shift በመጫን ሁለት ይምረጡ ወይም @ ይጠቀሙ።',
    )
  if (!tokens.length && a.parts.length > 1) {
    const choices = aliases(a)
      .filter((t) => t.token.startsWith('B'))
      .slice(0, 4)
    return (
      t('Which body did you mean? Select one or type ', 'የትኛው ቁስ? ይምረጡ ወይም ይጻፉ ') +
      choices.map((t) => '@' + t.handle).join(', ') +
      '.'
    )
  }
}

export function readings(d: EditInput) {
  const q = d.instruction.toLowerCase()
  const a = d.setup.assembly
  const tags = subjects(d),
    names = aliases(a, d.canvas)
  const t = (en: string, am: string) => (d.am ? am : en)
  if (
    /diagnos|check (?:my |the )?(?:scene|setup)|why (?:is|does).*(?:not mov|stuck|frozen)|ምርመራ|ችግር/.test(
      q,
    )
  )
    return diagnose(d)
  const lines: string[] = []
  const fmt = (v: number) => round(v, 3)
  for (const tag of tags.slice(0, 6)) {
    const name = names.find((o) => o.token === tag)?.name
    const j = d.jointSamples?.find((j) => j.id === tag),
      w = d.waterSamples?.find((w) => w.id === tag)
    if (j) {
      lines.push(
        name +
          ' · ' +
          (j.broken
            ? t('Broken', 'ተቋርጧል')
            : fmt(j.force) + ' N · ' + fmt(j.torque) + ' N·m · ' + fmt(j.energy) + ' J'),
      )
      continue
    }
    if (w) {
      lines.push(
        name +
          ' · ' +
          w.particles +
          ' ' +
          t('particles', 'ቅንጣቶች') +
          ' · ' +
          fmt(w.area) +
          ' m² · ' +
          t('mean speed', 'አማካይ ፍጥነት') +
          ' ' +
          fmt(w.speed) +
          ' m/s',
      )
      continue
    }
    if (!tag.startsWith('B') || !a) continue
    const i = Number(tag.slice(1)) - 1
    const o = a.parts[i],
      b = d.samples[i]
    const m = modeOf(o) === 'dynamic' && simulated(a, o) ? o.mass : 0
    const v = b ?? o
    const speed = Math.hypot(v.vx, v.vy)
    const before = lines.length
    const note = (s: string) => lines.push(name + ' · ' + s)
    if (/kinetic|energy|ኃይል መጠን|ኢነርጂ/.test(q) && b)
      note('K = ' + fmt(b.ke) + ' J · U = ' + fmt(b.pe) + ' J · E = ' + fmt(b.ke + b.pe) + ' J')
    if (/speed|velocity|fast|ፍጥነት/.test(q))
      note('v = (' + fmt(v.vx) + ', ' + fmt(v.vy) + ') m/s · |v| = ' + fmt(speed) + ' m/s')
    if (/position|height|where|ቁመት|አቀማመጥ/.test(q)) note('r = (' + fmt(v.x) + ', ' + fmt(v.y) + ') m')
    if (/mass|መጠነ ቁስ/.test(q)) note('m = ' + fmt(o.mass) + ' kg')
    if (/weight|ክብደት/.test(q))
      note(
        'W = mg = ' +
          fmt(o.mass) +
          ' × ' +
          fmt(d.setup.p.g * (o.gravityScale ?? 1)) +
          ' = ' +
          fmt(o.mass * d.setup.p.g * (o.gravityScale ?? 1)) +
          ' N',
      )
    if (/momentum|ሞመንተም/.test(q))
      note('p = mv = (' + fmt(o.mass * v.vx) + ', ' + fmt(o.mass * v.vy) + ') kg·m/s')
    if (m && b && /force|acceleration|ኃይል|ፍጥነት ለውጥ/.test(q))
      note(
        'F = ma = (' +
          fmt(m * b.ax) +
          ', ' +
          fmt(m * b.ay) +
          ') N · |a| = ' +
          fmt(Math.hypot(b.ax, b.ay)) +
          ' m/s²',
      )
    if (before === lines.length && /measurements|values|መለኪያ/.test(q) && b)
      note(
        'x = ' +
          fmt(b.x) +
          ' m · y = ' +
          fmt(b.y) +
          ' m · |v| = ' +
          fmt(speed) +
          ' m/s · E = ' +
          fmt(b.ke + b.pe) +
          ' J',
      )
  }
  return lines.length ? 't = ' + round(d.time, 3) + ' s\n' + lines.join('\n') : undefined
}
