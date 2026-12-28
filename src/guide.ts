import { applyChanges, command, parameters } from './commands.ts'
import { compareExplanation, teachingAnswer } from './teaching.ts'
import { solve, motionMetrics, frameAt, type Frame } from './physics.ts'
import { fields, label, round, type Setup } from './schema.ts'

export type GuideInput = {
  a: Setup
  b?: Setup
  time: number
  am: boolean
  focus: number
  live?: Frame
  question: string
}
// The keyboard guide and the server share one solver and one bounded command
// grammar. Unrecognized questions never yield an invented answer.
export function calculate(d: GuideInput) {
  const { a, b, am, focus: i } = d
  const q = d.question.trim()
  const note = (answer: string) => ({ answer, changes: [], calculated: true })
  if (
    b &&
    /^(?:why do a and b differ|compare(?: a and b)?|explain the difference|A እና B ለምን ይለያያሉ|አነጻጽር)[?!.፧።]*$/i.test(
      q,
    )
  )
    return note(compareExplanation(a, b, am, i))
  if (/practice question|የልምምድ ጥያቄ/i.test(q)) return note(teachingAnswer(a, d.time, am, true, i, d.live))
  if (
    /^(?:why is the (?:object|ball|body) accelerating|explain (?:this|the acceleration|the forces)|why is it accelerating|የፍጥነቱ ለውጥ ለምን ይፈጠራል|ግለጽ)[?!.፧።]*$/i.test(
      q,
    )
  )
    return note(teachingAnswer(a, d.time, am, false, i, d.live))
  if (/^(?:show (?:measurements|values)|measurements|መለኪያዎች)[?!.፧።]*$/i.test(q)) {
    const f = d.live ?? frameAt(solve(a), d.time),
      o = f.b[i]
    return note(
      [
        't = ' + round(f.t, 3) + ' s',
        'v = (' + round(o.vx, 3) + ', ' + round(o.vy, 3) + ') m/s',
        'a = (' + round(o.ax, 3) + ', ' + round(o.ay, 3) + ') m/s²',
        '|F| = m|a| ≈ ' + round(o.m * o.acc, 3) + ' N',
        'K + U = ' + round(o.ke, 3) + ' + (' + round(o.pe, 3) + ') ≈ ' + round(o.energy, 3) + ' J',
      ].join('\n'),
    )
  }
  const change = command(
    q
      .replace(/^what (?:would happen |if )(?:on|we were on) (?:the )?(moon|mars|earth)\??$/i, 'Use $1')
      .replace(
        /^what (?:would happen )?if (?:i |we )?(?=double|triple|halve|change|set|reduce|switch)/i,
        '',
      ),
    a,
    i,
  )
  if (!change) return
  const next = applyChanges(a, [change], i)
  const run = solve(a),
    alt = solve(next)
  const r = motionMetrics(run, i),
    r2 = motionMetrics(alt, i)
  const bothLanded =
    !a.assembly &&
    (a.kind === 'projectile' || a.kind === 'fall') &&
    r.flightTime !== null &&
    r2.flightTime !== null
  const row = (name: string, unit: string, before: number, after: number) => ({
    name,
    unit,
    before,
    after,
  })
  const start = run.frames[0].b[i],
    second = alt.frames[0].b[i]
  const showWeight = (change.key === 'g' || change.key === 'm') && !a.assembly?.parts[i]?.fixed
  const preview = [
    row(
      am ? change.key : label(a.kind, change.key),
      fields[change.key][1],
      parameters(a, i)[change.key],
      parameters(next, i)[change.key],
    ),
    ...(showWeight ? [row(am ? 'ክብደት' : 'Weight', 'N', start.m * a.p.g * (a.assembly?.parts[i]?.gravityScale ?? 1), second.m * next.p.g * (next.assembly?.parts[i]?.gravityScale ?? 1))] : []),
    bothLanded && a.kind === 'projectile'
      ? row(am ? 'አግድም ርቀት' : 'Range', 'm', r.range, r2.range)
      : row(am ? 'የቁሱ ጉዞ' : 'Path length', 'm', r.distance, r2.distance),
    row(am ? 'ከፍተኛ ቁመት' : 'Peak height', 'm', r.maxHeight, r2.maxHeight),
    row(
      bothLanded ? (am ? 'የበረራ ጊዜ' : 'Flight time') : am ? 'የሙከራ ጊዜ' : 'Run duration',
      's',
      run.duration,
      alt.duration,
    ),
    row(am ? 'የመነሻ |a|' : 'Initial |a|', 'm/s²', start.acc, second.acc),
  ]
  const answer =
    (am ? 'የታቀደ ለውጥ' : 'Proposed change') +
    ' · ' +
    preview
      .map((v) => v.name + ' ' + round(v.before, 4) + ' → ' + round(v.after, 4) + ' ' + v.unit)
      .join('\n')
  return { answer, changes: [change], calculated: true, preview }
}
export type GuideResult = ReturnType<typeof calculate>
