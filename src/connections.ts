import {
  connect,
  constrain,
  distance,
  hinged,
  minus,
  rotate,
  type Link,
  type Assembly,
  type Point,
} from './assembly.ts'
import { measuredParts } from './placement.ts'
import type { Frame } from './physics.ts'

export function linkLabels(t: (s: string, a?: string) => string) {
  return {
    rope: t('Rope', 'ገመድ'),
    rod: t('Rod', 'ዘንግ'),
    spring: t('Spring', 'ስፕሪንግ'),
    pin: t('Pivot', 'ማጠንጠኛ'),
    torsion: t('Torsion spring', 'የመጠምዘዝ ስፕሪንግ'),
    weld: t('Weld', 'ብየዳ'),
    distance: t('Distance', 'ርቀት'),
    slider: t('Slider', 'ተንሸራታች'),
    motor: t('Motor', 'ሞተር'),
    pulley: t('Pulley', 'መዘውር'),
  }
}
export function makeJoint(
  a: Assembly,
  b: string,
  type: Link['type'],
  from: string | null = null,
  f?: Frame,
  at?: Point,
) {
  const parts = measuredParts(a, f)
  const start = parts.find((o) => o.id === from),
    end = parts.find((o) => o.id === b)!
  const l = connect({ ...a, parts }, b, type, from, at)
  const joint = hinged(type)
  if (joint) {
    const pin =
      at ??
      (start && type !== 'motor' && type !== 'slider'
        ? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
        : { x: end.x, y: end.y })
    l.x = pin.x
    l.y = pin.y
    l.reference = (end.angle - (start?.angle ?? 0)) % 360
    if (f) {
      l.offsetA = start ? rotate(minus(pin, start), (-start.angle * Math.PI) / 180) : undefined
      l.offsetB = rotate(minus(pin, end), (-end.angle * Math.PI) / 180)
    }
  }
  if (type === 'torsion') {
    l.k = 3
    l.restAngle = l.reference
  }
  if (type === 'rope') {
    l.segments = 10
    l.length = constrain(l.length * 1.12, 0.05, 100)
    l.ropeMass = 0.04
    l.ropeCollision = true
  }
  if (type === 'motor') {
    l.drive = 15
    l.rate = 2
  }
  if (type === 'slider') {
    l.axis = 0
    l.lower = -2
    l.upper = 2
  }
  if (type === 'pulley' && start) {
    const y = Math.min(200, Math.max(start.y, end.y) + 2.4)
    l.groundA = { x: start.x, y }
    l.groundB = { x: end.x, y }
    l.ratio = 1
  }
  return l
}
export function retarget(
  a: Assembly,
  l: Link,
  type: Link['type'],
  from = l.a,
  b = l.b,
  f?: Frame,
): Link {
  const { id, name, layer, group, locked, visible, color, opacity, order, inkId } = l
  const attached = makeJoint(a, b, type, from, f)
  return { ...attached, id, name, layer, group, locked, visible, color, opacity, order, inkId }
}
export function localAnchor(a: Assembly, id: string, at: Point, f?: Frame) {
  const o = measuredParts(a, f).find((o) => o.id === id)!
  return rotate(minus(at, o), (-o.angle * Math.PI) / 180)
}
export function movedAnchor(
  a: Assembly,
  l: Link,
  end: 'a' | 'b' | 'pin' | 'groundA' | 'groundB',
  p: Point,
  f?: Frame,
): Link {
  const point = { x: constrain(p.x, -200, 200), y: constrain(p.y, -200, 200) }
  if (end === 'groundA' || end === 'groundB') return { ...l, [end]: point }
  if (end === 'pin')
    return {
      ...l,
      ...point,
      offsetA: l.a ? localAnchor(a, l.a, point, f) : undefined,
      offsetB: localAnchor(a, l.b, point, f),
    }
  if (end === 'a' && !l.a) return { ...l, ...point }
  const target = end === 'a' ? l.a! : l.b
  return { ...l, [end === 'a' ? 'offsetA' : 'offsetB']: localAnchor(a, target, point, f) }
}
export function jointAdvice(a: Assembly, l: Link, t: (s: string, am?: string) => string) {
  const from = a.parts.find((o) => o.id === l.a),
    to = a.parts.find((o) => o.id === l.b)!
  if (!to || (l.a && !from)) return t('Choose both endpoints.', 'ሁለቱን ጫፎች ይምረጡ።')
  if (to.compound && to.compound === from?.compound)
    return t('Both points are on one rigid body. Split it first.', 'ነጥቦቹ በአንድ ቁስ ላይ ናቸው። መጀመሪያ ይለያዩ።')
  if ([from, to].some((o) => o?.motion === 'sensor' || o?.motion === 'decorative'))
    return t('Use physical bodies for both endpoints.', 'ሁለቱም ጫፎች በቁስ ላይ ይሁኑ።')
  if (l.type !== 'rope' && ![from, to].some((o) => o && !o.fixed && o.motion !== 'kinematic'))
    return t('This connection needs a dynamic body.', 'ቢያንስ አንድ ተንቀሳቃሽ ቁስ ያስፈልጋል።')
  if (
    l.type === 'pulley' &&
    (!from ||
      !l.groundA ||
      !l.groundB ||
      distance(l.groundA, from) < 0.1 ||
      distance(l.groundB, to) < 0.1)
  )
    return t('Place two guides above the two masses.', 'ከቁሶቹ በላይ ሁለት መዘውሮችን ያኑሩ።')
  if (l.type === 'motor' && to.fixedRotation && (from?.fixedRotation || !from || from.fixed))
    return t('Unlock rotation to run the motor.', 'ሞተሩ እንዲሠራ ዙረትን ይክፈቱ።')
  return ''
}
