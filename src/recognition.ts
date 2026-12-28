import type { Kind, Reading, Project, Mark } from './schema.ts'
import { readingSchema } from './schema.ts'
import { measurements } from './measurements.ts'
function sketchText(p: Project) {
  return [p.instructions, ...p.marks.map((m) => m.text)].filter(Boolean).join(' ')
}
/** Check high-specificity cues independently of the model's self-reported confidence. */
export function describedKind(text: string): Kind | undefined {
  const clues: [Kind, RegExp][] = [
    ['pulley', /\bpulley|counterweight|\batwood|መዘውር/i],
    ['ramp', /\binclin|down (?:a |the )?(?:slope|hill)|\bramp|slop(?:e|ing) surface|ተዳፋት/i],
    ['pendulum', /pendulum|swing|suspend|hang(?:s|ing)? from|ዥዋዥዌ/i],
    ['spring', /spring|hooke|ስፕሪንግ/i],
    ['collision', /colli|elastic impact|ግጭት/i],
    ['circle', /circular motion|centripet/i],
    ['torque', /seesaw|torque|lever arm/i],
    ['projectile', /launch|projectile|parabol|kicked|thrown/i],
    ['fall', /free.?fall|\bdrop(?:ped)?\b|\bfall(?:ing|s)?\b|ውድቀት/i],
  ]
  return clues.find(([, pattern]) => pattern.test(text))?.[0]
}
export function geometry(marks: Mark[]): Kind | undefined {
  if (marks.some((m) => m.type === 'triangle')) return 'ramp'
  if (marks.some((m) => m.type === 'spring')) return 'spring'
  const paths = marks
    .filter((m) => ['line', 'pencil', 'circle', 'rope'].includes(m.type) && !m.rotation)
    .map((m) => {
      const pts = m.points || [0, 0, m.w, m.h]
      const xs = pts.filter((_, i) => i % 2 === 0),
        ys = pts.filter((_, i) => i % 2 === 1)
      const left = Math.min(...xs),
        top = Math.min(...ys),
        w = Math.max(...xs) - left,
        h = Math.max(...ys) - top
      const loop = m.type === 'circle' || (xs.length > 6 && Math.hypot(m.w, m.h) < 0.24 * Math.max(w, h))
      const straight =
        pts.length === 4 || xs.every((x, i) => Math.abs(m.h * x - m.w * ys[i]) < 0.08 * (w * w + h * h))
      const has = (nx: number, ny: number) =>
        xs.some(
          (x, i) => Math.abs(x - left - nx * w) < 0.12 * w && Math.abs(ys[i] - top - ny * h) < 0.12 * h,
        )
      return {
        loop,
        w,
        h,
        x: m.x + left + w / 2,
        y: m.y + top + h / 2,
        straight,
        endX: m.x + m.w,
        endY: m.y + m.h,
        triangle: loop && has(0, 1) && has(1, 1) && has(0, 0) !== has(1, 0),
      }
    })
  if (paths.some((p) => p.triangle && p.w > 70 && p.h > 30)) return 'ramp'
  const balls = paths.filter(
    (p) => p.loop && p.h > 20 && p.w / p.h > 0.6 && p.w / p.h < 1.5 && !p.triangle,
  )
  if (balls.length === 1) {
    const b = balls[0]
    if (
      paths.some(
        (l) =>
          !l.loop &&
          l.straight &&
          l.h > 1.5 * b.h &&
          l.y < b.y &&
          Math.hypot(l.endX - b.x, l.endY - b.y) < b.h * 0.95,
      )
    )
      return 'pendulum'
  }
}
export function reconcile(p: Project, input: Reading, am = false): Reading {
  const fromText = describedKind(sketchText(p))
  const shape = geometry(p.marks)
  const observation = describedKind(input.observation)
  const kind = fromText || shape || observation || input.kind
  const conflict = kind !== input.kind
  if (!conflict) return input
  const values = measurements(input.observation, kind)
  const typed = measurements(sketchText(p), kind)
  const next = {
    ...input,
    kind,
    measurements: Object.entries({ ...values, ...typed }).map(([key, value]) => ({ key, value })),
    confidence: 'low',
    question: am
      ? 'ሞዴሉንና መለኪያዎቹን ያረጋግጡ።'
      : 'The model and diagram cues disagree. Check the experiment type and measurements.',
  }
  return readingSchema.parse(next)
}
