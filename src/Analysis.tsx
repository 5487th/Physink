import { memo, useMemo, useState, useRef, useEffect, type RefObject } from 'react'
import type { BarHandle } from './CommandBar'
import { aliases } from './editSchema'
import { subjectIds, readings } from './discussion'
import { tutorContext } from './askLab'
import { requestKind, looksLikeChange, isComparison } from './offlineEdits'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import katex from 'katex'
import { Download, X, GripHorizontal, ArrowUp, LoaderCircle, MessageSquareText } from 'lucide-react'
import { applyChanges, possible } from './commands'
import { symbol } from './Board'
import { modeOf, type Assembly } from './assembly'
import { simulated } from './environment'
import { relatedSteps } from './lessonSteps'
import { fields, label, round, tutorSchema, previewSchema, type Preview } from './schema'
import type { Setup, Kind, Key } from './schema'
import { chartSamples, graphWindow, axisValue } from './chartSamples'
import { frameAt, motionMetrics } from './physics'
import type { Run, Frame } from './physics'
import { useLang } from './language'
import { Button, CheckRow } from './ui'
import { download } from './library'
import { teachingAnswer, compareExplanation } from './teaching'
import { api, messageFor, type Provider } from './api'
import { providerName } from './Connection'
import { guide } from './localGuide'
const metrics = {
  y: ['Height', 'm'],
  x: ['Position', 'm'],
  vx: ['Velocity · x', 'm/s'],
  vy: ['Velocity · y', 'm/s'],
  speed: ['Speed', 'm/s'],
  ax: ['Acceleration · x', 'm/s²'],
  ay: ['Acceleration · y', 'm/s²'],
  acc: ['Acceleration', 'm/s²'],
  ke: ['Kinetic energy', 'J'],
  pe: ['Potential energy', 'J'],
  energy: ['Total energy', 'J'],
} as const
type Metric = keyof typeof metrics
import { csv } from './exports'
// Skip only intermediate paints of the same continuously advancing run.
// No averaging or thinning happens in the physics history or the export.
function betweenPaints(before: number, after: number, interval: number) {
  return after > before && after - before < interval
}
type GraphProps = {
  assembly?: Assembly
  focus?: number
  run?: Run
  time: number
  close: () => void
  kind: Kind
  interval: number
}
export const Graphs = memo(
  GraphPanel,
  (prev, next) =>
    !!next.run &&
    prev.run?.frames === next.run.frames &&
    prev.interval === next.interval &&
    prev.kind === next.kind &&
    prev.assembly === next.assembly &&
    prev.focus === next.focus &&
    prev.close === next.close &&
    ((prev.run === next.run && prev.time === next.time) ||
      betweenPaints(prev.time, next.time, next.interval)),
)
function GraphPanel({ run, time, close, kind, assembly, focus = 0 }: GraphProps) {
  const { t } = useLang()
  const [metric, setMetric] = useState<Metric>(
    assembly ? 'speed' : ['fall', 'projectile', 'pendulum', 'pulley'].includes(kind) ? 'y' : 'x',
  )
  const [height, resize] = useState(236),
    [selected, set] = useState([true, true])
  const [other, setOther] = useState<number>()
  const count = run?.frames[0].b.length ?? 0
  const compare = other !== undefined && other < count && other !== focus ? other : focus === 0 ? 1 : 0
  const start = useRef(0)
  const data = useMemo(() => {
    if (!run) return []
    return chartSamples(run, time, metric, focus, compare)
  }, [run, metric, time, focus, compare])
  if (!run)
    return (
      <section className="graphs" style={{ height }} aria-busy="true">
        <div className="row">
          <span>{t('Graphs')}</span>
          <div className="grow" />
          <Button title={t('Close')} onClick={close}>
            <X />
          </Button>
        </div>
      </section>
    )
  const both = count > 1
  return (
    <section className="graphs" style={{ height }}>
      <button
        aria-label={t('Resize graph', 'ግራፉን አስተካክል')}
        className="grip"
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow'))
            resize(Math.min(530, Math.max(160, height + (e.key === 'ArrowUp' ? 20 : -20))))
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = e.clientY + height
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(Math.max(160, Math.min(530, start.current - e.clientY)))
        }}
      >
        <GripHorizontal />
      </button>
      <div className={'row ' + (assembly ? 'custom-plot' : '')}>
        <select
          aria-label={t('Graphs')}
          value={metric}
          onChange={(e) => setMetric(e.target.value as Metric)}
        >
          {Object.entries(metrics).map(([id, [name, unit]]) => (
            <option key={id} value={id}>
              {name
                .split(' · ')
                .map((v) => t(v))
                .join(' · ')}{' '}
              ({unit})
            </option>
          ))}
        </select>
        {both &&
          ['A', 'B'].map((b, i) => (
            <CheckRow
              key={b}
              label={assembly ? symbol(i === 0 ? focus : compare) : b}
              value={selected[i]}
              onChange={(v) => {
                if (v || selected[1 - i]) set(selected.map((s, j) => (i === j ? v : s)))
              }}
            />
          ))}
        {assembly && count > 2 && (
          <select
            aria-label={t('Second series', 'ሁለተኛ ቁስ')}
            value={compare}
            onChange={(e) => {
              setOther(+e.target.value)
              set([selected[0], true])
            }}
          >
            {assembly.parts.map(
              (o, i) =>
                i !== focus && (
                  <option key={o.id} value={i}>
                    {symbol(i)} · {o.name}
                  </option>
                ),
            )}
          </select>
        )}
        <div className="grow" />
        <Button title="CSV" onClick={() => download(csv(run), 'physink.csv')}>
          <Download />
        </Button>
        <Button title={t('Close')} onClick={close}>
          <X />
        </Button>
      </div>
      <div className="grow min-h-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <LineChart data={data} margin={{ top: 12, right: 24, bottom: 10, left: 4 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              domain={graphWindow(run)}
              tickFormatter={(v) => String(round(v))}
              label={{
                value: t('Time') + ' (s)',
                position: 'insideBottom',
                offset: -6,
                fill: 'var(--muted)',
              }}
            />
            <YAxis
              width={68}
              tickFormatter={axisValue}
              label={{
                value: metrics[metric][1],
                angle: -90,
                position: 'insideLeft',
                offset: 2,
                fill: 'var(--muted)',
              }}
              domain={['auto', 'auto']}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--raised)',
                border: '1px solid var(--line)',
                borderRadius: 8,
              }}
              labelFormatter={(v) => v + ' s'}
            />
            {(!both || selected[0]) && (
              <Line
                type="linear"
                dataKey="A"
                name={assembly ? symbol(focus) : 'A'}
                stroke="var(--accent)"
                dot={data.length === 1}
                isAnimationActive={false}
                strokeWidth={2}
                unit={' ' + metrics[metric][1]}
              />
            )}
            {both && selected[1] && (
              <Line
                type="linear"
                dataKey="B"
                name={assembly ? symbol(compare) : 'B'}
                stroke="var(--teal)"
                dot={data.length === 1}
                isAnimationActive={false}
                strokeWidth={2}
                unit={' ' + metrics[metric][1]}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
export const Formula = memo(function Formula({ tex }: { tex: string }) {
  return (
    <div
      className="formula"
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(tex, {
          displayMode: true,
          throwOnError: false,
          trust: false,
          output: 'htmlAndMathml',
        }),
      }}
    />
  )
})
type EquationProps = { s: Setup; frame: Frame; focus?: number; interval: number }
export const Equations = memo(
  EquationPanel,
  (prev, next) =>
    prev.s === next.s &&
    prev.focus === next.focus &&
    prev.interval === next.interval &&
    (prev.frame === next.frame || betweenPaints(prev.frame.t, next.frame.t, next.interval)),
)
function EquationPanel({ s, frame, focus = 0 }: EquationProps) {
  const { t } = useLang()
  const { kind, p } = s,
    { m, m2, g, l, k, arm, mu, angle, force, drag } = p
  const a = frame.b[0],
    n = round,
    r = String.raw
  if (s.assembly) {
    const o = s.assembly.parts[focus],
      b = frame.b[focus]
    const gEffective = g * (o.gravityScale ?? 1)
    const v = (q: number) => round(q, 3)
    const extra = relatedSteps(s.assembly, frame, focus, g, t)
    const inactive = !simulated(s.assembly, o)
    const prescribed = modeOf(o) === 'kinematic'
    const items = [
      [
        t('Use both components to find speed.', 'ፍጥነቱን ለማግኘት ሁለቱን ክፍሎች ይጠቀሙ።'),
        r`v=\sqrt{v_x^2+v_y^2}`,
        r`\sqrt{(${n(b.vx)})^2+(${n(b.vy)})^2}\approx${n(b.speed)}\,\mathrm{m/s}`,
      ],
      [
        t(
          'Multiply the change in velocity per second by mass. At contact this is the average force over one step.',
          'የፍጥነት ለውጡን በመጠነ ቁስ ያባዙ።',
        ),
        r`|F_{net}|=m\frac{|\Delta v|}{\Delta t}`,
        r`${v(b.m)}\times ${v(b.acc)}\approx ${n(b.m * b.acc)}\,\mathrm N`,
      ],
      ...extra,
      [
        t('Kinetic energy includes rotation.', 'የእንቅስቃሴ ኃይል ዙረትንም ያካትታል።'),
        r`K=\tfrac12mv^2+\tfrac12 I\omega^2`,
        r`${n(0.5 * b.m * b.speed ** 2)}+${n(b.ke - 0.5 * b.m * b.speed ** 2)}\approx${n(b.ke)}\,\mathrm J`,
      ],
      [
        t(
          'Add gravitational and stored spring energy. A shared spring contributes half to each moving body.',
          'የስበትና የስፕሪንግ ድብቅ ኃይልን ይደምሩ።',
        ),
        r`U=mg_{eff}y+U_{spring}`,
        r`${n(b.m * gEffective * b.y)}+${n(b.pe - b.m * gEffective * b.y)}\approx${n(b.pe)}\,\mathrm J`,
      ],
      [
        t('Add kinetic and potential energy across all moving bodies.', 'የተንቀሳቃሽ ቁሶችን ኃይል ይደምሩ።'),
        r`E=\sum_i(K_i+U_i)`,
        r`E\approx ${n(frame.b.reduce((sum, o) => sum + o.energy, 0))}\,\mathrm J`,
      ],
    ]
    return (
      <div className="equations">
        <div className="row">
          <strong>
            {symbol(focus)} · {o.name}
          </strong>
          <code>{frame.t.toFixed(3)} s</code>
        </div>
        {inactive ? (
          <p>
            {t(
              'Physics is off for this layer. Enable it in Objects & layers to measure motion.',
              'የዚህ ንብርብር ፊዚክስ ጠፍቷል። በቁሶችና ንብርብሮች ውስጥ ያብሩት።',
            )}
          </p>
        ) : modeOf(o) === 'sensor' ? (
          <p>
            {t(
              'A sensor detects overlaps without exerting contact forces. Select a moving body to inspect its motion.',
              'ዳሳሽ ቁሶችን ሳይገፋ መደራረብን ይለያል።',
            )}
          </p>
        ) : modeOf(o) === 'decorative' ? (
          <p>
            {t(
              'Decorative shapes do not participate in the physics calculation.',
              'የማስዋቢያ ቅርጾች በፊዚክስ ስሌቱ ውስጥ አይሳተፉም።',
            )}
          </p>
        ) : o.fixed && !extra.length ? (
          <p>
            {t(
              'This surface is fixed. Select a moving body to inspect its motion.',
              'ይህ ቁስ ቋሚ ነው። ተንቀሳቃሽ ቁስ ይምረጡ።',
            )}
          </p>
        ) : (
          <>
            {prescribed && (
              <p>
                {t(
                  'This object moves at a prescribed velocity. Its motion is independent of the forces acting on other objects.',
                  'ይህ ቁስ በተወሰነ ፍጥነት ይንቀሳቀሳል። ሌሎች ኃይሎች አይቀይሩትም።',
                )}
              </p>
            )}
            {(o.fixed ? extra : prescribed ? items.slice(0, 1) : items).map(([desc, f, val], i) => (
              <section key={f}>
                <p>
                  <b>{String(i + 1).padStart(2, '0')}</b>
                  {desc}
                </p>
                <Formula tex={f} />
                <Formula tex={val} />
              </section>
            ))}
          </>
        )}
      </div>
    )
  }
  const detail: Record<Kind, [string, string, string]> = {
    projectile: [
      r`v_{0x}=v_0\cos\theta`,
      r`${p.v}\cos(${angle}^\circ)=${n(p.v * Math.cos((angle * Math.PI) / 180))}\,\mathrm{m/s}`,
      t(
        'Resolve launch speed along the horizontal. Gravity acts vertically.',
        'የመነሻ ፍጥነትን በአግድም ይከፋፍሉ። ስበት በቁመት ይሰራል።',
      ),
    ],
    fall: [
      r`a_y=-g-bv_y/m`,
      r`-${g}-\frac{${drag}(${n(a.vy)})}{${m}}=${n(a.ay)}`,
      t('Up is positive. Drag opposes the fall.', 'ወደ ላይ አዎንታዊ ነው። ተቃውሞ ውድቀትን ይቀንሳል።'),
    ],
    ramp: [
      s.rolling ? r`a=\tfrac57 g\sin\theta` : r`a=g(\sin\theta-\mu\cos\theta)`,
      s.rolling
        ? r`\tfrac57(${g})\sin ${angle}^\circ=${n(a.acc)}`
        : r`${g}(\sin ${angle}^\circ-${mu}\cos ${angle}^\circ)`,
      s.rolling
        ? t('A solid ball stores part of its energy in rotation.', 'የኃይሉ ክፍል ለኳሱ ዙሪያ ይውላል።')
        : t(
            'Resolve gravity down the slope and subtract friction. At rest, friction can prevent sliding.',
            'ከተዳፋት አቅጣጫ ስበት ሰበቃን ይቀንሱ።',
          ),
    ],
    pendulum: [
      r`T_0\approx2\pi\sqrt{L/g}`,
      g
        ? r`2\pi\sqrt{${l}/${g}}\approx${n(2 * Math.PI * Math.sqrt(l / g))}\,s`
        : r`g=0\Rightarrow T_0\to\infty`,
      t(
        'Estimate the period for small swings without damping. The simulation uses the full angle.',
        'ለትንሽ ማዕዘን የዙር ጊዜን ይገምቱ። ሙከራው ሙሉ ማዕዘን ይጠቀማል።',
      ),
    ],
    spring: [
      r`F_s=-kx`,
      r`-${k}(${n(a.x)})=${n(-k * a.x)}\,N`,
      t('The spring pulls toward equilibrium. Drag adds a separate force.', 'ስፕሪንጉ ወደ ሚዛን ቦታ ይስባል።'),
    ],
    push: [
      r`f_{\max}=\mu m g`,
      r`${mu}(${m})(${g})=${n(mu * m * g)}\,N`,
      t('Compare the friction limit with the applied force.', 'የሰበቃ ወሰንን ከተተገበረው ኃይል ጋር ያነጻጽሩ።') +
        ' F = ' +
        force +
        ' N',
    ],
    pulley: [
      r`a_A=g\frac{m_B-m_A}{m_A+m_B}`,
      r`${g}\frac{${m2}-${m}}{${m}+${m2}}=${n(a.ay)}`,
      t('Divide the difference in weights by the total mass.', 'የክብደት ልዩነቱን በጠቅላላ መጠነ ቁስ ይካፈሉ።'),
    ],
    collision: [
      r`p=m_Av_A+m_Bv_B`,
      r`${m}(${p.v})+${m2}(${p.v2})=${n(m * p.v + m2 * p.v2)}`,
      t(
        'Total momentum stays constant. Acceleration excludes the instantaneous impact.',
        'ጠቅላላ ሞመንተም ቋሚ ነው።',
      ),
    ],
    circle: [
      r`a_c=v^2/r`,
      r`${p.v}^2/${l}=${n(a.acc)}\,\mathrm{m/s^2}`,
      t('The center pulls the velocity vector around the circle.', 'ፍጥነት አቅጣጫውን ወደ ማዕከሉ ይቀይራል።'),
    ],
    torque: [
      r`\tau=g(m_A L-m_B R)\cos\theta`,
      r`\tau=${n(g * (m * l - m2 * arm) * Math.cos(frame.theta))}\,\mathrm{N\,m}`,
      t('Opposing torques determine the angular acceleration.', 'ተቃራኒ ቶርኮች አንግላዊ ፍጥነት ለውጥን ይወስናሉ።'),
    ],
  }
  const [formula, numbers, explanation] = detail[kind]
  const steps = [
    [explanation, formula, numbers],
    [
      t(
        'Multiply the acceleration magnitude by mass to find the net force on A.',
        'የድምር ኃይልን ለማግኘት የፍጥነት ለውጥን በመጠነ ቁስ ያባዙ።',
      ),
      r`|F|=m|a|`,
      r`${m}\times${n(a.acc, 3)}\approx${n(m * a.acc)}\,N`,
    ],
    [
      t('Add kinetic and potential energy for A.', 'የእንቅስቃሴ እና ድብቅ ኃይልን ይደምሩ።'),
      r`E=K+U`,
      r`${n(a.ke)}+(${n(a.pe)})\approx${n(a.energy)}\,J`,
    ],
  ]
  return (
    <div className="equations">
      <div className="row">
        <strong>{t('At time', 'በጊዜ')}</strong>
        <code>{frame.t.toFixed(3)} s</code>
      </div>
      {steps.map(([desc, f, v], i) => (
        <section key={f}>
          <p>
            <b>0{i + 1}</b> {desc}
          </p>
          <Formula tex={f} />
          <Formula tex={v} />
          {i === 0 && kind === 'ramp' && !s.rolling && (
            <Formula
              tex={r`a_{\parallel}=${n(a.ax * Math.cos((angle * Math.PI) / 180) - a.ay * Math.sin((angle * Math.PI) / 180), 3)}\,\mathrm{m/s^2}`}
            />
          )}{' '}
        </section>
      ))}
    </div>
  )
}
type Answer = {
  q: string
  subject: number
  setup: Setup
  answer: string
  changes: { key: Key; value: number }[]
  calculated?: boolean
  applied?: boolean
  preview?: Preview
}
function Proposal({ rows, parameter }: { rows: Preview; parameter: string }) {
  const { t } = useLang()
  function format(v: number, precision: number) {
    const n = round(v, precision)
    return Math.abs(v) >= 1e4 || (v !== 0 && n === 0) ? v.toExponential(2) : String(n)
  }
  return (
    <table className="proposal-table">
      <caption className="sr-only">{t('Effect of the proposed change', 'የተጠየቀው ለውጥ ውጤት')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('Quantity', 'መለኪያ')}</th>
          <th scope="col">{t('Before', 'በፊት')}</th>
          <th scope="col">{t('After', 'በኋላ')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => {
          const before = format(row.before, i ? 3 : 5),
            after = format(row.after, i ? 3 : 5)
          return (
            <tr key={i}>
              <th scope="row">
                {i ? row.name : parameter}
                {row.unit && <span>{row.unit}</span>}
              </th>
              <td title={String(row.before)}>{before}</td>
              <td title={String(row.after)} className={before !== after ? 'changed' : ''}>
                {after}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
export function Tutor({
  bar,
  ids,
  s,
  b,
  time,
  live,
  ready,
  provider,
  computing,
  focus = 0,
  settings,
  apply,
}: {
  s: Setup
  b?: Setup
  time: number
  live?: Frame
  ready: boolean
  provider: Provider
  computing: boolean
  focus?: number
  bar: RefObject<BarHandle | null>
  ids: string[]
  settings: () => void
  apply: (p: Setup) => void
}) {
  const { am, t } = useLang()
  const online = provider !== 'local'
  const [received, count] = useState(0)
  const [question, set] = useState(''),
    [answers, reply] = useState<Answer[]>([]),
    [busy, start] = useState(false),
    [err, error] = useState('')
  const controller = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const names = useMemo(() => (s.assembly ? aliases(s.assembly) : []), [s.assembly])
  const mention = question.match(/@([\p{L}\p{N}_-]*)$/u)
  const chips = mention
    ? names.filter((n) => n.handle.toLowerCase().includes(mention[1].toLowerCase())).slice(0, 8)
    : names.filter(
        (n) =>
          ids.includes(n.id) ||
          !!s.assembly?.parts.some((o) => o.id === n.id && ids.includes(o.inkId ?? '')),
      )
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (log.current && (answers.length || busy || err)) log.current.scrollTop = log.current.scrollHeight
  }, [answers, busy, err, computing])
  if (computing) return null
  const questions = [
    b
      ? t('Why do A and B differ?', 'A እና B ለምን ይለያያሉ?')
      : t('Why is the object accelerating?', 'የፍጥነቱ ለውጥ ለምን ይፈጠራል?'),
    t('Make gravity half as strong', 'ስበትን ግማሽ አድርግ'),
    t('Give me a practice question', 'የልምምድ ጥያቄ ስጠኝ'),
  ]
  async function ask(q: string) {
    if (!q.trim() || busy || !bar.current) return
    const kind = requestKind(q)
    const detailed =
      kind === 'edit' &&
      (isComparison(q) ||
        (looksLikeChange(q) &&
          /[@]|\b(?:copy|duplicate|remove|connect|disconnect|join|ground|rope|weld|spring|link|water|liquid|body type|fixed|dynamic|static|sensor|torque|wood|rubber|steel|applied|push|pull|overlay|show|hide|play|resume|restart|step|pause)\b|ገመድ|ውሃ|አገናኝ|አጫውት/i.test(
            q,
          )))
    if (detailed && bar.current.handle(q)) {
      set('')
      error('')
      return
    }
    start(true)
    count(0)
    error('')
    controller.current = new AbortController()
    try {
      const d = bar.current.context(q)
      const payload = tutorContext(d, live, b, focus)
      const measurement =
        kind === 'calculate' && !/^show measurements$|^መለኪያዎች$/i.test(q) ? readings(d) : undefined
      const data = measurement
        ? { answer: measurement, changes: [], calculated: true, preview: undefined }
        : ready
          ? await api('tutor', payload, controller.current.signal, provider, count)
          : await guide(payload, controller.current.signal)
      if (controller.current.signal.aborted) return
      if (!data) {
        error(
          t(
            'This guide handles measurements, practice and simple changes. Connect AI for open-ended questions.',
            'መመሪያው ለመለኪያ፣ ለልምምድና ለለውጥ ነው። ለሌሎች ጥያቄዎች AI ያገናኙ።',
          ),
        )
        return
      }
      const parsed = tutorSchema.parse({ answer: data.answer, changes: data.changes })
      const subject = payload.focus
      if (parsed.changes.some((c) => c.key !== 'g' && !possible(s, subject).includes(c.key)))
        throw Error('target')
      if (kind !== 'edit' && !data.calculated) parsed.changes = []
      bar.current?.remember(q, parsed.answer, subjectIds(d))

      reply([
        ...answers,
        {
          q,
          subject,
          setup: s,
          ...parsed,
          calculated: data.calculated === true,
          preview:
            data.calculated === true && parsed.changes.length === 1
              ? previewSchema.safeParse(data.preview).data
              : undefined,
        },
      ])
      set('')
    } catch (e) {
      if (!controller.current.signal.aborted)
        error(
          e instanceof Error && e.message === 'mention'
            ? t('Choose an existing name from @ suggestions.', 'ከ @ ምርጫዎች ውስጥ ያለ ስም ይጠቀሙ።')
            : messageFor(e, am),
        )
    } finally {
      start(false)
    }
  }
  return (
    <section className="tutor">
      <div ref={log} className="chat">
        <MessageSquareText className="accent" />
        <h3>{t('Ask about this run', 'ስለ ሙከራው ይጠይቁ')}</h3>
        {s.assembly && (
          <p>
            <strong>
              {t('Selected object', 'የተመረጠ ቁስ')} · {symbol(focus)} · {s.assembly.parts[focus].name}
            </strong>
          </p>
        )}
        {ready ? (
          <p>
            {online
              ? providerName(provider) +
                ' ' +
                t(
                  'receives your question, recent messages, diagram geometry, selection and measurements. Avoid personal data.',
                  'ጥያቄዎችን፣ የቅርብ መልዕክቶችን፣ ቅርጾችንና መለኪያዎችን ይቀበላል።',
                )
              : t(
                  'Local AI uses your model and measurements. Check its reasoning against the equations.',
                  'AI የሙከራዎን መለኪያዎች ይጠቀማል። መልሱን ከቀመሮች ጋር ያረጋግጡ።',
                )}
          </p>
        ) : (
          <>
            <div className="exchange">
              <small>{t('Offline guide', 'የሙከራ መመሪያ')}</small>
              <p>
                {b
                  ? compareExplanation(s, b, am, focus)
                  : teachingAnswer(s, time, am, false, focus, live)}
              </p>
            </div>
            <p className="guide-note">
              {t(
                'Choose a calculation or type a change. Connect AI for open-ended questions.',
                'ስሌት ይምረጡ ወይም ለውጥ ይጻፉ። ለተጨማሪ ጥያቄዎች AI ያገናኙ።',
              )}
              <Button className="secondary" onClick={settings}>
                {t('Connect')}
              </Button>
            </p>
          </>
        )}
        {(ready ? questions : [t('Show measurements', 'መለኪያዎች'), ...questions.slice(1)]).map((q) => (
          <button className="suggest" key={q} disabled={busy} onClick={() => ask(q)}>
            {q}
          </button>
        ))}

        {answers.map((a, i) => (
          <div className="exchange" key={i}>
            <strong>{a.q}</strong>
            <small>
              {a.calculated
                ? t('Engine calculation', 'የሞተር ስሌት')
                : online
                  ? providerName(provider)
                  : t('Local AI')}
            </small>
            {a.preview ? (
              <>
                {live && (
                  <p>
                    {t(
                      'Prediction from the starting setup. Applying keeps the live positions.',
                      'ትንበያው ከመነሻው ሁኔታ ነው። ሲተገበር የአሁኑ ቦታ ይቀመጣል።',
                    )}
                  </p>
                )}
                <Proposal rows={a.preview} parameter={t(label(s.kind, a.changes[0].key))} />
              </>
            ) : (
              <p>{a.answer}</p>
            )}
            {a.applied && a.changes.length > 0 && (
              <span role="status" className="applied">
                {t('Applied', 'ተተግብሯል')} ·{' '}
                {a.changes
                  .map((c) => t(label(s.kind, c.key)) + ' ' + c.value + ' ' + fields[c.key][1])
                  .join(', ')}
              </span>
            )}
            {a.changes.length > 0 && i === answers.length - 1 && !a.applied && (
              <Button
                className="secondary wrap"
                onClick={() => {
                  if (a.setup !== s) {
                    error(
                      t('The experiment changed. Ask again before applying.', 'ሙከራው ተቀይሯል። እንደገና ይጠይቁ።'),
                    )
                    return
                  }
                  apply(applyChanges(s, a.changes, a.subject))
                  reply(answers.map((x) => (x === a ? { ...x, applied: true } : x)))
                }}
              >
                {t('Apply')} ·{' '}
                {a.changes
                  .map((c) => t(label(s.kind, c.key)) + ' ' + c.value + ' ' + fields[c.key][1])
                  .join(', ')}
              </Button>
            )}
          </div>
        ))}
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        {busy && (
          <Button onClick={() => controller.current?.abort()}>
            <LoaderCircle className="spin" />
            {received > 0 && received + ' ' + t('characters', 'ፊደላት') + ' · '}
            {t('Cancel')}
          </Button>
        )}
      </div>
      {!!chips.length && (
        <div className="tutor-refs">
          {chips.map((n) => (
            <button
              type="button"
              key={n.token}
              disabled={busy}
              onClick={() => {
                set(
                  (mention ? question.slice(0, mention.index) : question + (question ? ' ' : '')) +
                    '@' +
                    n.handle +
                    ' ',
                )
                field.current?.focus()
              }}
            >
              @{n.handle}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(question)
        }}
      >
        <textarea
          ref={field}
          maxLength={600}
          disabled={busy}
          rows={3}
          aria-label={t('Question or change', 'ጥያቄ ወይም ለውጥ')}
          placeholder={
            ready
              ? t('Ask a physics question…', 'የፊዚክስ ጥያቄ ይጠይቁ…')
              : t('Try “Use Moon gravity”', '“ስበትን ግማሽ አድርግ” ይሞክሩ')
          }
          value={question}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void ask(question)
            }
          }}
        />
        <button aria-label={t('Send', 'ላክ')} className="btn primary" disabled={busy || !question.trim()}>
          <ArrowUp />
        </button>
      </form>
    </section>
  )
}
export function Stats({
  s,
  b,
  r,
  r2,
  time,
  focus = 0,
  focusB = 0,
}: {
  s: Setup
  b: Setup
  r: Run
  r2: Run
  time: number
  focus?: number
  focusB?: number
}) {
  const { t } = useLang()
  const rows = [
    t('Peak height', 'ከፍተኛ ቁመት'),
    !s.assembly && s.kind === 'projectile' ? t('Range', 'አግድም ርቀት') : t('Total distance', 'ጠቅላላ ርቀት'),
    t('Speed now', 'የአሁን ፍጥነት'),
    s.assembly ? t('First floor contact', 'መሬት የነካበት ጊዜ') : t('Flight time', 'የበረራ ጊዜ'),
    t('Total energy now', 'የአሁን ጠቅላላ ኃይል'),
  ]
  const dataA = useMemo(() => motionMetrics(r, focus), [r, focus]),
    dataB = useMemo(() => motionMetrics(r2, focusB), [r2, focusB])
  function values(run: Run, i: number, info: ReturnType<typeof motionMetrics>) {
    const f = frameAt(run, time)
    return [
      info.maxHeight,
      !s.assembly && s.kind === 'projectile' ? run.range : info.distance,
      f.b[i].speed,
      info.flightTime,
      f.b.reduce((n, o) => n + o.energy, 0),
    ]
  }
  const av = values(r, focus, dataA),
    bv = values(r2, focusB, dataB),
    units = ['m', 'm', 'm/s', 's', 'J']
  function number(v: number | null, i: number, delta = false) {
    return v === null ? '—' : (delta && round(v) > 0 ? '+' : '') + round(v) + ' ' + units[i]
  }
  return (
    <table className="stats">
      <thead>
        <tr>
          <th>{t('Measurements')}</th>
          <th>A{s.assembly ? ' · ' + symbol(focus) : ''}</th>
          <th>B{b.assembly ? ' · ' + symbol(focusB) : ''}</th>
          <th>Δ B − A</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((name, i) => (
          <tr key={name}>
            <th>{name}</th>
            <td>{number(av[i], i)}</td>
            <td>{number(bv[i], i)}</td>
            <td>{number(av[i] === null || bv[i] === null ? null : bv[i]! - av[i]!, i, true)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
