import {
  forwardRef,
  useState,
  useImperativeHandle,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
} from 'react'
import {
  ArrowUp,
  AtSign,
  ChevronUp,
  ChevronDown,
  Pencil,
  Calculator,
  MessageCircle,
  Wand2,
  Settings2,
  Check,
  ChevronRight,
  Cloud,
  Cpu,
  Lightbulb,
  LoaderCircle,
  ScanLine,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useLang } from './language'
import { Button, Modal } from './ui'
import { api, messageFor, type Provider } from './api'
import { aliases, type Target, type EditInput } from './editSchema'
import { applyPlan, type PatchResult } from './patch'
import { doublePendulumRequest } from './pendulum'
import { localEdit, looksLikeChange, isComparison, requestKind, type RequestKind } from './offlineEdits'
import { discussion, clarification, subjectIds, type Exchange } from './discussion'
import { askLab, type Explanation } from './askLab'
import { Board } from './Board'

import { changeAssembly, emptyAssembly, inkOf, linkFor, partFor } from './editor'
import { keys, type Project, type Setup } from './schema'
import type { Editor } from './useEditor'
import { solve, type Frame } from './physics'
import { Scene, type Overlay } from './Scene'
import { useNodeLabel } from './Hierarchy'

type Proposal = {
  base: Project
  original: Pick<EditInput, 'setup' | 'canvas'>
  change: PatchResult
  source: string
  instruction: string
}
type Props = {
  e: Editor
  ready: boolean
  provider: Provider
  engine: string
  frame?: Frame
  playing: boolean
  speed: number
  variant?: Setup
  pad: boolean
  compare: boolean
  modal: boolean
  pauseForReview: (v: boolean) => void
  overlay: Overlay
  setting: () => void
  generate: (description?: string) => void

  apply: (p: Project, focus: string[], change: PatchResult) => void
}
export type BarHandle = {
  handle: (question?: string) => boolean
  description: () => string | undefined
  context: (instruction: string) => EditInput
  remember: (instruction: string, answer: string, focus: string[]) => void
}
const propertyLabels: Record<string, [string, string, string?]> = {
  mass: ['Mass', 'መጠነ ቁስ', 'kg'],
  g: ['Gravity', 'ስበት', 'm/s²'],
  length: ['Length', 'ርዝመት', 'm'],
  x: ['Position X', 'አቀማመጥ X', 'm'],
  y: ['Position Y', 'አቀማመጥ Y', 'm'],
  fx: ['Force X', 'ኃይል X', 'N'],
  fy: ['Force Y', 'ኃይል Y', 'N'],
  density: ['Density', 'እፍጋት', 'kg/m³'],
  friction: ['Friction', 'ሰበቃ'],
  bounce: ['Restitution', 'መመለሻ'],
  vx: ['Velocity X', 'ፍጥነት X', 'm/s'],
  vy: ['Velocity Y', 'ፍጥነት Y', 'm/s'],
  k: ['Stiffness', 'ጥንካሬ'],
  angle: ['Rotation', 'ዙረት', '°'],
  damping: ['Damping ratio', 'የመቀነሻ ሬሾ'],
  torque: ['Torque', 'ቶርክ', 'N·m'],
  inertia: ['Moment of inertia', 'የዙረት ኢነርሽያ', 'kg·m²'],
  spin: ['Angular velocity', 'የማዕዘን ፍጥነት', 'rad/s'],
  spinDrag: ['Spin drag', 'የዙረት ተቃውሞ'],
  linearDamping: ['Linear damping', 'የመስመር ተቃውሞ'],
  drag: ['Drag', 'ተቃውሞ'],
  gravityScale: ['Gravity scale', 'የስበት መጠን'],
  height: ['Height', 'ቁመት', 'm'],
  width: ['Width', 'ስፋት', 'm'],
  duration: ['Duration', 'ቆይታ', 's'],
  grabbable: ['Allow grabbing', 'መያዝ ፍቀድ'],
  fixedRotation: ['Lock rotation', 'ዙረትን ቆልፍ'],
  fluid: ['Interact with water', 'ከውሃ ጋር ይገናኝ'],
  collisionGroup: ['Collision category', 'የግጭት ምድብ'],
  collisionMask: ['Collision mask', 'የግጭት ማጣሪያ'],
  flowX: ['Flow X', 'ፍሰት X', 'm/s'],
  flowY: ['Flow Y', 'ፍሰት Y', 'm/s'],
  fill: ['Fill fraction', 'የውሃ መጠን'],
  emit: ['Emitter', 'ውሃ መግቢያ', 'm²/s'],
  drain: ['Drain', 'የመውጫ ፍጥነት', 'm²/s'],
  tank: ['Solid tank walls', 'ጠንካራ የገንዳ ግድግዳ'],
  dots: ['Particle view', 'ቅንጣቶችን አሳይ'],
  viscosity: ['Viscosity', 'ውፍረት'],
  jetX: ['Jet X', 'የመግቢያ ፍጥነት X', 'm/s'],
  jetY: ['Jet Y', 'የመግቢያ ፍጥነት Y', 'm/s'],
  restAngle: ['Rest angle', 'የዕረፍት ማዕዘን', '°'],
  ratio: ['Pulley ratio', 'የመዘውር ሬሾ'],
  rate: ['Target speed', 'የታለመ ፍጥነት'],
  drive: ['Drive limit', 'የኃይል ገደብ'],
  segments: ['Segments', 'ክፍሎች'],
  ropeMass: ['Rope mass', 'የገመድ መጠነ ቁስ', 'kg'],
  ropeCollision: ['Rope collisions', 'የገመድ ግጭት'],
  breakForce: ['Breaking force', 'የመቋረጫ ኃይል', 'N'],
  breakTorque: ['Breaking torque', 'የመቋረጫ ቶርክ', 'N·m'],
  coils: ['Coils', 'ዙሮች'],
  cut: ['Cut segment', 'የሚቆረጥ ክፍል'],
  reconnect: ['Reconnect', 'እንደገና አገናኝ'],
  preload: ['Preload', 'ቅድመ ጫና'],
  stretch: ['Maximum stretch', 'ከፍተኛ መለጠጥ'],
  ruler: ['Rulers', 'መለኪያ መስመሮች'],
  gravityArrow: ['Gravity arrow', 'የስበት ቀስት'],
  walls: ['World boundaries', 'የዓለም ገደብ'],
  axis: ['Axis angle', 'የዘንግ ማዕዘን', '°'],
  axes: ['Axes', 'ዘንጎች'],
  Response: ['Spring response', 'የስፕሪንግ ተግባር'],
  Material: ['Material', 'ቁስ ዓይነት'],
  'Body type': ['Body type', 'የቁስ ዓይነት'],
}
const terms: Record<string, string> = {
  On: 'በርቷል',
  Off: 'ጠፍቷል',
  play: 'አጫውት',
  pause: 'ለአፍታ አቁም',
  step: 'እርምጃ',
  restart: 'እንደገና ጀምር',
  dynamic: 'ተንቀሳቃሽ',
  static: 'ቋሚ',
  sensor: 'ዳሳሽ',
  kinematic: 'ተወስኖ የሚንቀሳቀስ',
  decorative: 'ስዕል ብቻ',
  both: 'ሁለቱም',
  compression: 'ግፊት',
  extension: 'ስበት',
  wood: 'እንጨት',
  steel: 'ብረት',
  rubber: 'ጎማ',
  glass: 'ብርጭቆ',
  cork: 'ቡሽ',
  ice: 'በረዶ',
  custom: 'ብጁ',
  disk: 'ክብ',
  box: 'ሳጥን',
  outline: 'የውጭ መስመር',
  none: 'ምንም',
  eco: 'ዝቅተኛ',
  standard: 'መደበኛ',
  fine: 'ከፍተኛ',
  bath: 'ቋሚ ፈሳሽ',
  particles: 'ቅንጣቶች',
}
function Review({
  proposal,
  modify,
  close,
  apply,
}: {
  proposal: Proposal
  modify: () => void
  close: () => void
  apply: () => void
}) {
  const { t } = useLang()
  const translate = (v: string | number) =>
    typeof v === 'string' && Object.hasOwn(terms, v) ? t(v, terms[v]) : v
  const { change, source, original } = proposal
  const [before, showBefore] = useState(false)
  const preview = before ? original : change
  const a = preview.setup.assembly ?? (preview.canvas ? emptyAssembly(preview.canvas) : undefined)
  const classic = useMemo(
    () => (a || !change.lines.length ? undefined : solve(preview.setup)),
    [preview, a, change],
  )
  const focus =
    before && a && original.setup.assembly
      ? [
          ...new Set([
            ...change.focus,
            ...a.parts
              .filter((body) => !change.setup.assembly?.parts.some((p) => p.id === body.id))
              .map((p) => p.id),
          ]),
        ]
      : change.focus
  return (
    <Modal title={t('Review changes', 'ለውጦቹን ይገምግሙ')} onClose={close}>
      <div className="edit-review">
        <div className="preview-heading">
          <span className="review-engine">{source}</span>
          {!!change.lines.length && (
            <div className="seg small" role="group" aria-label={t('Edit preview', 'የለውጥ ቅድመ እይታ')}>
              <Button
                aria-pressed={before}
                className={before ? 'chosen' : ''}
                onClick={() => showBefore(true)}
              >
                {t('Before', 'በፊት')}
              </Button>
              <Button
                aria-pressed={!before}
                className={!before ? 'chosen' : ''}
                onClick={() => showBefore(false)}
              >
                {t('After', 'በኋላ')}
              </Button>
            </div>
          )}
        </div>
        <p className="review-sentence">{proposal.instruction}</p>
        {!!change.lines.length && (a || classic) && (
          <div className="edit-image" data-preview={before ? 'before' : 'after'}>
            {a ? (
              <Board a={a} mini selection={focus[0]} highlight={focus} />
            ) : (
              <Scene s={preview.setup} run={classic!} mini time={0} art={proposal.base.art} />
            )}
            {a && !a.parts.length && !a.waters?.length && !a.floor && (
              <span className="empty-preview">{t('Empty canvas', 'ባዶ ስዕል')}</span>
            )}
          </div>
        )}
        {change.note && <p>{change.note}</p>}
        <div className="edits-list">
          {change.lines.map(({ property, name, before, after }, i) => {
            const pair = propertyLabels[property]
            return (
              <div key={i}>
                <span>
                  <b>{name}</b>
                  {pair ? t(pair[0], pair[1]) : t(property)}
                </span>
                <code>
                  {before !== undefined && (
                    <>
                      <s>{translate(before)}</s>
                      <ChevronRight />
                    </>
                  )}
                  {translate(after)}
                  {pair?.[2] ? ' ' + pair[2] : ''}
                </code>
              </div>
            )
          })}
        </div>
        {!!change.lines.length && (
          <small>
            {t(
              'Apply this edit to the current experiment. Undo with Ctrl+Z.',
              'ለውጡን አሁን ይተግብሩ። በ Ctrl+Z ይመልሱ።',
            )}
          </small>
        )}
        <div className="edit-actions">
          <Button className="edit-revise" onClick={modify}>
            <Pencil />
            {t('Edit request', 'ጥያቄውን አስተካክል')}
          </Button>
          <Button className="secondary" onClick={close}>
            {change.lines.length ? t('Cancel') : t('Close')}
          </Button>
          {!!change.lines.length && (
            <Button className="primary" onClick={apply}>
              <Check />
              {t('Apply changes', 'ለውጦቹን ተግብር')}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
function failureMessage(error: unknown, am: boolean) {
  const text = error instanceof Error ? error.message : ''
  if (text === 'locked')
    return am ? 'ቁሱን ወይም ንብርብሩን ይክፈቱ።' : 'Unlock the object and its layer before editing.'
  if (text === 'assembly')
    return am ? 'ቅርጽ ይሳሉ ወይም የትምህርቱን እሴት ይቀይሩ።' : 'Draw a shape or change a parameter of this lesson.'
  if (text === 'space')
    return am ? 'ለቁሱ ቦታ ያስፈልጋል።' : 'There is no clear space nearby. Move the original first.'
  if (text === 'fixed') return am ? 'ተንቀሳቃሽ ቁስ ይምረጡ።' : 'Select a moving body for this change.'
  return am ? 'ትክክለኛ ቁስና እሴት ይምረጡ።' : 'Check the object and value. Nothing was changed.'
}
export function commitCandidate(p: Project, change: PatchResult, overlay: Overlay): Project {
  const a = change.setup.assembly,
    prev = p.assembly
  let result = changeAssemblyIfNeeded()
  function changeAssemblyIfNeeded() {
    if (!prev || !a) return p
    const removed = new Set([
      ...prev.parts.filter((o) => !a.parts.some((b) => b.id === o.id)).flatMap(inkOf),
      ...prev.links
        .filter((l) => !a.links.some((q) => q.id === l.id))
        .map((l) => l.inkId)
        .filter(Boolean),
    ])
    return changeAssembly(
      {
        ...p,
        marks: p.marks.filter(
          (m) => !removed.has(m.id) && (!m.joinedInto || !removed.has(m.joinedInto)),
        ),
      },
      a,
    )
  }
  result = {
    ...result,
    ...change.setup,
    display: { ...overlay, ...change.overlays },
    draft: !!change.canvas,
    sheet: a ? undefined : (change.canvas ?? p.sheet),
    explicit: [...new Set([...p.explicit, ...keys.filter((k) => p.p[k] !== change.setup.p[k])])],
  }
  return result
}
export const CommandBar = forwardRef<BarHandle, Props>(function CommandBar(
  {
    e,
    ready,
    provider,
    engine,
    frame,
    playing,
    speed,
    variant,
    pad,
    compare,
    modal,
    pauseForReview,
    overlay,
    setting,
    generate,

    apply,
  },
  ref,
) {
  const { am, t } = useLang(),
    label = useNodeLabel(e)
  const p = e.p,
    a = e.a
  const [input, setInput] = useState<string>(),
    [history, remember] = useState<Exchange[]>([])
  const [expanded, expand] = useState(false),
    [intent, choose] = useState<RequestKind>('auto'),
    [reply, respond] = useState<Explanation>()
  const choices = [
    { id: 'auto', name: t('Auto', 'ራስ ሰር'), Icon: Wand2 },
    { id: 'edit', name: t('Edit', 'አስተካክል'), Icon: Settings2 },
    { id: 'calculate', name: t('Calculate', 'አስላ'), Icon: Calculator },
    { id: 'explain', name: t('Explain', 'አስረዳ'), Icon: MessageCircle },
  ] as const
  const [received, count] = useState(0)
  const [busy, working] = useState(false),
    [error, warn] = useState(''),
    [suggest, hints] = useState(false)
  const [query, search] = useState<{ start: number; end: number; term: string }>()
  const [index, move] = useState(0)
  const [proposal, review] = useState<Proposal>()
  const pause = busy || !!proposal
  useLayoutEffect(() => {
    if (!pause) return
    pauseForReview(true)
    return () => pauseForReview(false)
  }, [pause, pauseForReview])
  const [fallback, offer] = useState<EditInput>()
  const control = useRef<HTMLTextAreaElement>(null)
  const controller = useRef<AbortController | null>(null)
  const draft = pad && !p.assembly && !!p.draft
  const text = input ?? (draft ? p.instructions : '')
  useEffect(() => {
    setInput(undefined)
  }, [draft, p.instructions])
  const commands = t('Local controls', 'የመሣሪያ ትእዛዞች')
  const name = ready ? engine : commands
  const list = useMemo(() => aliases(a, e.sheet), [a, e.sheet])
  const selected = [...new Set(e.ids.map((id) => partFor(a, id)?.id ?? linkFor(a, id)?.id ?? id))]
  const chips = selected.map((id) => list.find((t) => t.id === id)).filter((x): x is Target => !!x)
  const matches = query
    ? list.filter((x) =>
        (x.handle + ' ' + x.name + ' ' + x.token).toLowerCase().includes(query.term.toLowerCase()),
      )
    : []
  useLayoutEffect(() => {
    if (query)
      control.current
        ?.closest('.cmd-well')
        ?.querySelector('[role=option][aria-selected=true]')
        ?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  const start = t('Make a ball roll down a 30° ramp.', 'በ30 ዲግሪ ተዳፋት ላይ ኳስ አንከባልል።')
  const options = a
    ? [
        e.objects.length === 2
          ? t('Connect these two objects with a rope.', 'ሁለቱን ቁሶች በገመድ አገናኝ።')
          : a.parts.some((o) => o.shape === 'disk')
            ? t('Add another ball twice as heavy.', 'ሁለት እጥፍ ክብደት ያለው ሌላ ኳስ ጨምር።')
            : t('Add a ball.', 'ኳስ ጨምር።'),
        e.joint?.type === 'rope'
          ? t('Make the rope longer.', 'የገመዱን ርዝመት ጨምር።')
          : a.waters?.length
            ? t('Make the wooden block float.', 'የእንጨት ሳጥኑን አንሳፍፍ።')
            : t('Add water at the bottom.', 'ከታች ውሃ ጨምር።'),
        t('Show the forces.', 'ኃይሎቹን አሳይ።'),
        t('Use Moon gravity.', 'የጨረቃ ስበት ተጠቀም።'),
      ]
    : draft
      ? [
          start,
          t('Drop a 2 kg ball from 15 m.', '2 ኪግ ኳስ ከ15 ሜትር ጣል።'),
          t('Two balls connected by a spring.', 'በስፕሪንግ የተገናኙ ሁለት ኳሶች።'),
        ]
      : [
          t('Make gravity half as strong.', 'ስበትን ግማሽ አድርግ።'),
          t('Double the mass.', 'መጠነ ቁሱን እጥፍ አድርግ።'),
          t('Use Moon gravity.', 'የጨረቃ ስበት ተጠቀም።'),
        ]
  if (a || !draft)
    options.push(
      t('Show measurements', 'መለኪያዎች አሳይ'),
      t('What if we use Moon gravity?', 'የጨረቃ ስበት ተጠቀም አነጻጽር'),
    )
  if (a) options.push(t('Check my setup', 'ምርመራ'))
  function detect(value: string, cursor: number) {
    const match = value.slice(0, cursor).match(/@([\p{L}\p{N}_-]*)$/u)
    search(match ? { start: cursor - match[0].length, end: cursor, term: match[1] } : undefined)
    move(0)
  }
  function type(value: string, cursor = value.length) {
    setInput(value)
    warn('')
    respond(undefined)
    offer(undefined)
    hints(false)
    detect(value, cursor)
  }
  function insert(entry: Target) {
    if (!query) return
    const prefix = text.slice(0, query.start) + '@' + entry.handle + ' '
    type((prefix + text.slice(query.end)).slice(0, 900), prefix.length)
    search(undefined)
    window.requestAnimationFrame(() => {
      control.current?.focus()
      control.current?.setSelectionRange(prefix.length, prefix.length)
    })
  }
  function cancel() {
    controller.current?.abort()
    controller.current = null
    working(false)
    review(undefined)
  }
  useEffect(() => {
    return () => {
      controller.current?.abort()
      controller.current = null
    }
  }, [])
  // Preserve an unsent draft across engine changes, but never share
  // earlier replies, accepted requests or pending work with a new engine.
  useLayoutEffect(() => {
    cancel()
    remember([])
    respond(undefined)
    offer(undefined)
    warn('')
    search(undefined)
    hints(false)
  }, [provider, ready])
  useEffect(() => {
    if (modal) {
      hints(false)
      search(undefined)
    }
  }, [modal])
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (
        (ev.ctrlKey || ev.metaKey) &&
        ev.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        ev.preventDefault()
        control.current?.focus()
        control.current?.select()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useLayoutEffect(() => {
    const field = control.current
    if (!field) return
    const align = () => {
      field.placeholder = field.clientWidth < 265 ? t('Ask or edit…', 'ጠይቅ ወይም ቀይር…') : hint
      field.style.height = '1px'
      field.style.height =
        Math.max(24, Math.min(window.innerHeight < 560 ? 48 : 96, field.scrollHeight)) + 'px'
    }
    align()
    window.addEventListener('resize', align)
    return () => window.removeEventListener('resize', align)
  }, [text, e.ids.length, am, expanded])
  const current = useRef(p)
  current.current = p
  async function propose(d: EditInput, online: boolean) {
    const ac = new AbortController()
    controller.current = ac
    working(true)
    count(0)
    warn('')
    offer(undefined)
    let parsing = false
    try {
      const plan = online ? await api('edit', d, ac.signal, provider, count) : localEdit(d)
      if (ac.signal.aborted) return
      if (current.current !== p) {
        warn(t('The scene changed. Ask again to use the latest state.', 'ሙከራው ተቀይሯል። እንደገና ይሞክሩ።'))
        return
      }
      if (!plan) {
        warn(
          clarification(d) ?? t('Select an object or try a suggested change.', 'ቁስ ይምረጡ ወይም ምሳሌ ይሞክሩ።'),
        )
        return
      }
      parsing = true
      const change = applyPlan(d, plan)
      if (!change.lines.length && !change.note) {
        warn(t('These values already match.', 'እሴቶቹ አስቀድመው ተመሳሳይ ናቸው።'))
        return
      }
      review({
        base: p,
        original: { setup: d.setup, canvas: d.canvas },
        change,
        instruction: d.instruction,
        source: online ? engine : commands,
      })
    } catch (err) {
      if (!ac.signal.aborted) {
        warn(parsing ? failureMessage(err, am) : messageFor(err, am))
        if (online && localEdit(d)) offer(d)
      }
    } finally {
      if (controller.current === ac) {
        controller.current = null
        working(false)
      }
    }
  }

  function context(instruction: string) {
    return discussion(instruction, { e, frame, pad, history, am, playing, speed, overlay })
  }
  function storeAnswer(instruction: string, answer: string, focus: string[]) {
    remember((previous) => [...previous.slice(-4), { instruction, answer, focus }])
  }
  async function explain(d: EditInput, calc: boolean) {
    const ac = new AbortController()
    controller.current = ac
    working(true)
    count(0)
    try {
      const result = await askLab(d, frame, variant, calc, ready, provider, ac.signal, count)
      if (ac.signal.aborted) return
      respond(result)
      storeAnswer(d.instruction, result.answer, subjectIds(d))
      setInput('')
      choose('auto')
    } catch (err) {
      if (ac.signal.aborted) return
      const reason = err instanceof Error ? err.message : ''
      warn(
        reason === 'measure'
          ? t(
              'Choose an object and ask for speed, height, force or energy.',
              'ቁስ ይምረጡ እና ፍጥነት፣ ቁመት፣ ኃይል ወይም ኢነርጂ ይጠይቁ።',
            )
          : reason === 'explanation'
            ? t(
                'Try “Show measurements” offline or connect an AI engine for open questions.',
                'መለኪያዎችን ይመልከቱ ወይም ለተጨማሪ ጥያቄዎች AI ያገናኙ።',
              )
            : messageFor(err, am),
      )
    } finally {
      if (controller.current === ac) {
        controller.current = null
        working(false)
      }
    }
  }
  function fresh(q: string) {
    if (!draft || intent !== 'auto' || requestKind(q) !== 'edit' || isComparison(q)) return false
    if (!a && e.sheet.waters?.length && /play|pause|step|restart|drain|emit|ፍሰት|አጫውት|አቁም/i.test(q))
      return false
    if (!a)
      return (
        !/ground|floor|world|ruler|walls|water|gravity|fluid|መሬት|ስበት|ውሃ|@/i.test(q) ||
        /ball|block|disc|ramp|cart|ኳስ|ኳሶች|ጋሪ|ሳጥን|ሳጥኖች|ተዳፋት/i.test(q)
      )
    return !looksLikeChange(q)
  }
  function handle(question?: string) {
    if (busy || proposal) return true
    const q = (question ?? text).trim()
    if (!q) return false
    const intentNow = question || intent === 'auto' ? requestKind(q) : intent
    const pendulum = intentNow === 'edit' && doublePendulumRequest(q)
    if (!pendulum && !question && fresh(q)) return false
    hints(false)
    search(undefined)
    warn('')
    respond(undefined)
    offer(undefined)
    try {
      if (pendulum && (pendulum === 'new' || (!a && !e.sheet.waters?.length))) {
        generate(q)
        return true
      }
      const d = context(q)
      if (intentNow === 'edit') void propose(d, ready && !pendulum)
      else void explain(d, intentNow === 'calculate')
    } catch (err) {
      warn(
        err instanceof Error && err.message === 'mention'
          ? t('Choose an existing name from @ suggestions.', 'ከ @ ምርጫዎች ውስጥ ያለ ስም ይጠቀሙ።')
          : t('The scene is still updating. Try again in a moment.', 'ሙከራው እየተቀየረ ነው። እንደገና ይሞክሩ።'),
      )
    }
    return true
  }
  useImperativeHandle(ref, () => ({
    handle,
    context,
    remember: storeAnswer,
    description: () => (draft && (!text || fresh(text)) ? text : undefined),
  }))
  function submit() {
    if (!handle()) {
      if (pad) generate()
      else hints(true)
    }
  }
  function accept() {
    if (!proposal) return
    if (p !== proposal.base) {
      review(undefined)
      warn(t('Scene changed. Review again.', 'ሙከራው ተለውጧል። እንደገና ይመርምሩ።'))
      return
    }
    const { change, instruction } = proposal
    const next = commitCandidate(e.doc, change, overlay)
    const restore = draft ? { ...next, source: 'Sketch' as const } : next
    apply(restore, change.focus, change)
    remember((prev) => [...prev.slice(-4), { instruction, focus: change.focus }])
    setInput('')
    choose('auto')
    review(undefined)
    search(undefined)
    hints(false)
  }
  const hint = t('Describe an experiment or tell me what to change…', 'ሙከራ ይግለጹ ወይም ምን እንደሚቀየር ይጻፉ…')
  const Icon = ready ? (provider === 'local' ? Cpu : Cloud) : SlidersHorizontal
  const quick = fresh(text)
  const asking = intent === 'auto' ? requestKind(text) : intent
  return (
    <div
      className={'prompt command' + (busy ? ' processing' : '') + (expanded ? ' expanded' : '')}
      onBlur={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) {
          hints(false)
          search(undefined)
        }
      }}
    >
      <div className="cmd-well">
        {expanded && (
          <div className="cmd-modes" role="group" aria-label={t('Request type', 'የጥያቄ ዓይነት')}>
            {choices.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busy}
                aria-pressed={intent === opt.id}
                onClick={() => {
                  choose(opt.id)
                  warn('')
                  hints(false)
                  control.current?.focus()
                }}
              >
                <opt.Icon />
                {opt.name}
              </button>
            ))}
            {ready && provider !== 'local' && (
              <small>
                {t('Online · sends scene and recent messages', 'በመስመር ላይ · ሙከራና መልዕክቶች ይላካሉ')}
              </small>
            )}
            {(!ready || provider === 'local') && <small>{t('On this device', 'በዚህ መሣሪያ ላይ')}</small>}
          </div>
        )}
        {(suggest || query || error || busy || reply) && (
          <div className="cmd-pop" role="region" aria-label={t('Command options', 'የትእዛዝ ምርጫዎች')}>
            {error ? (
              <div className="cmd-alert" role="alert">
                <span>{error}</span>
                {fallback && (
                  <Button onClick={() => void propose(fallback, false)}>
                    {t('Try local controls', 'የመሣሪያ ትእዛዝ ይሞክሩ')}
                  </Button>
                )}
                <Button
                  title={t('Dismiss', 'ዝጋ')}
                  onClick={() => {
                    warn('')
                    offer(undefined)
                  }}
                >
                  <X />
                </Button>
              </div>
            ) : busy ? (
              <div className="cmd-progress" role="status">
                <LoaderCircle className="spin" />
                {t('Reviewing the scene with', 'ሙከራው እየተመረመረ ነው')} {name}…
                {received > 0 && ' · ' + received + ' ' + t('characters', 'ፊደላት')}
              </div>
            ) : reply ? (
              <div className="cmd-answer" role="status">
                <div>
                  <small>{reply.byEngine ? t('Physics engine', 'የፊዚክስ ስሌት') : name}</small>
                  <Button title={t('Dismiss answer', 'መልስ ዝጋ')} onClick={() => respond(undefined)}>
                    <X />
                  </Button>
                </div>
                <b>{reply.question}</b>
                <p>{reply.answer}</p>
              </div>
            ) : query ? (
              <div className="cmd-menu" role="listbox" aria-label={t('Object names', 'የቁሶች ስም')}>
                {!matches.length ? (
                  <p>{t('No matching object', 'ተመሳሳይ ቁስ የለም')}</p>
                ) : (
                  matches.map((m, i) => (
                    <button
                      role="option"
                      type="button"
                      key={m.token}
                      aria-selected={i === index}
                      onMouseDown={(ev) => ev.preventDefault()}
                      onClick={() => insert(m)}
                    >
                      <code>@{m.handle}</code>
                      <span>{m.name}</span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="cmd-menu">
                <small>
                  {t('Suggestions', 'የጥያቄ ምሳሌዎች')} · {name}
                </small>
                {options.map((q) => (
                  <button
                    type="button"
                    key={q}
                    onClick={() => {
                      choose('auto')
                      type(q)
                      control.current?.focus()
                    }}
                  >
                    <ChevronRight />
                    {q}
                  </button>
                ))}
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      type(history.at(-1)!.instruction)
                      control.current?.focus()
                    }}
                  >
                    <small>{t('Last request', 'የመጨረሻ ጥያቄ')}</small> {history.at(-1)!.instruction}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {chips.length > 0 && (
          <div className="context-tags">
            {chips.map((m) => (
              <button
                type="button"
                aria-label={t('Remove context', 'ከምርጫ አስወግድ') + ' ' + m.name}
                key={m.token}
                onClick={() =>
                  e.select(
                    e.ids.filter((id) => (partFor(a, id)?.id ?? linkFor(a, id)?.id ?? id) !== m.id),
                    false,
                  )
                }
              >
                <span>@{label(m.id)}</span>
                <X />
              </button>
            ))}
          </div>
        )}
        <div className="cmd-entry">
          <Button
            className={'cmd-engine ' + (ready ? 'connected' : '')}
            title={name + ' · ' + t('Settings')}
            onClick={setting}
          >
            <Icon />
            <span>{name}</span>
            {ready && <i />}
          </Button>
          {compare && <code className="cmd-target">A</code>}
          <textarea
            ref={control}
            rows={expanded ? 2 : 1}
            autoComplete="off"
            spellCheck={false}
            aria-label={t('Experiment description', 'የሙከራ መግለጫ')}
            aria-keyshortcuts="Control+K Meta+K"
            placeholder={hint}
            maxLength={900}
            value={text}
            readOnly={busy}
            onChange={(ev) => type(ev.target.value, ev.target.selectionStart)}
            onClick={(ev) => detect(text, ev.currentTarget.selectionStart)}
            onKeyDown={(ev) => {
              if (ev.nativeEvent.isComposing) return
              if (ev.key === 'Escape') {
                ev.stopPropagation()
                ev.preventDefault()
                if (busy) cancel()
                else {
                  warn('')
                  hints(false)
                  search(undefined)
                  respond(undefined)
                  expand(false)
                  choose('auto')
                  control.current?.blur()
                }
              }
              if (query && matches.length) {
                if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
                  ev.preventDefault()
                  move((index + (ev.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length)
                  return
                }
                const complete =
                  query.start > 0 &&
                  matches.some((entry) =>
                    [entry.handle, entry.token].some(
                      (k) => k.toLowerCase() === query.term.toLowerCase(),
                    ),
                  )
                if (ev.key === 'Tab' || (ev.key === 'Enter' && !complete && !ev.shiftKey)) {
                  ev.preventDefault()
                  insert(matches[index] ?? matches[0])
                  return
                }
              }
              if (ev.key === 'ArrowUp' && !text && history.length) {
                ev.preventDefault()
                type(history.at(-1)!.instruction)
                return
              }
              if (ev.key === 'Enter' && !ev.shiftKey) {
                ev.preventDefault()
                submit()
              }
            }}
          />
          {!text && <kbd>Ctrl K</kbd>}
          {!busy && (
            <>
              {(a || draft) && (
                <Button
                  title={t('Mention object', 'ቁስ ጥቀስ')}
                  onClick={() => {
                    const area = control.current!
                    const before =
                      text.slice(0, area.selectionStart) + (area.selectionStart ? ' @' : '@')
                    type((before + text.slice(area.selectionEnd)).slice(0, 900), before.length)
                    area.focus()
                    requestAnimationFrame(() => area.setSelectionRange(before.length, before.length))
                  }}
                >
                  <AtSign />
                </Button>
              )}
              <Button
                title={t('Suggest a change', 'ለውጥ ጠቁም')}
                aria-expanded={suggest}
                className={suggest ? 'active' : ''}
                onClick={() => {
                  search(undefined)
                  warn('')
                  respond(undefined)
                  hints(!suggest)
                }}
              >
                <Lightbulb />
              </Button>
              <Button
                title={expanded ? t('Collapse commands', 'ትእዛዝ አጥብ') : t('Expand commands', 'ትእዛዝ አስፋ')}
                aria-expanded={expanded}
                onClick={() => {
                  expand(!expanded)
                  if (expanded) choose('auto')
                  control.current?.focus()
                }}
              >
                {expanded ? <ChevronDown /> : <ChevronUp />}
              </Button>
            </>
          )}
          <Button
            className={'cmd-submit ' + (busy ? 'cancel' : text.trim() ? 'primary' : '')}
            title={
              busy
                ? t('Cancel request', 'ትእዛዝ ሰርዝ')
                : quick
                  ? t('Review experiment', 'ሙከራውን ይገምግሙ')
                  : asking === 'edit'
                    ? t('Preview changes', 'ለውጥ ተመልከት')
                    : t('Ask about this experiment', 'ስለዚህ ሙከራ ጠይቅ')
            }
            onClick={() => (busy ? cancel() : submit())}
          >
            {busy ? <X /> : quick ? <ScanLine /> : <ArrowUp />}
          </Button>
        </div>
      </div>
      {proposal && (
        <Review
          proposal={proposal}
          close={cancel}
          apply={accept}
          modify={() => {
            cancel()
            type(proposal.instruction)
            expand(true)
            requestAnimationFrame(() => {
              control.current?.focus()
              control.current?.setSelectionRange(
                proposal.instruction.length,
                proposal.instruction.length,
              )
            })
          }}
        />
      )}
    </div>
  )
})
