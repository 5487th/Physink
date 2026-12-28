import { useMemo, useState, useEffect, useRef } from 'react'
import {
  Globe2,
  ChevronDown,
  Box,
  LockKeyhole,
  BookOpen,
  FlaskConical,
  FileDown,
  SlidersHorizontal,
  ArrowUpRight,
  Copy,
  Trash2,
  Pencil,
  FolderOpen,
  FileUp,
  Check,
  ScanLine,
  MousePointer2,
  Layers,
} from 'lucide-react'
import { controls, fields, kinds, label, make, round, titles, worlds } from './schema'
import type { Project, Key, Setup, Kind, Reading } from './schema'
import { bodies, experiments, importProject, save, saved, remove, proposal, guess } from './library'
import { descriptions, solve } from './physics'
import { Scene } from './Scene'
import { Board } from './Board'
import { useTimeline } from './useTimeline'
import { labExamples } from './labExamples'
import labSheet from '../docs/Physink-Classroom.pdf?url'
import type { Overlay } from './Scene'
import { useLang } from './language'
import { Button, Modal, CheckRow } from './ui'
export function World({ s, update }: { s: Setup; update: (s: Setup) => void }) {
  const { t } = useLang()
  const [custom, set] = useState(false)
  const planet = Object.entries(worlds).find(([, value]) => value === s.p.g)?.[0]
  return (
    <div className="world">
      <label className="world-select">
        <Globe2 />
        <select
          aria-label={t('Environment')}
          value={custom ? 'Custom' : planet || 'Custom'}
          onChange={(e) => {
            const name = e.target.value
            set(name === 'Custom')
            if (name !== 'Custom')
              update({ ...s, p: { ...s.p, g: worlds[name as keyof typeof worlds] } })
          }}
        >
          {Object.keys(worlds).map((n) => (
            <option key={n} value={n}>
              {t(n)}
            </option>
          ))}
          <option value="Custom">{t('Custom')}</option>
        </select>
        <code>{round(s.p.g, 3)} m/s²</code>
      </label>
      {(custom || !planet) && <Parameter k="g" s={s} update={update} />}
    </div>
  )
}
function Parameter({
  k,
  s,
  update,
  origin,
}: {
  k: Key
  s: Setup
  update: (s: Setup) => void
  origin?: string
}) {
  const { t } = useLang()
  const [, unit, min, max, step] = fields[k],
    v = s.p[k],
    name = t(label(s.kind, k))
  const [draft, set] = useState<string | null>(null)
  function change(value: number) {
    if (Number.isFinite(value) && value >= min && value <= max && value !== v)
      update({ ...s, p: { ...s.p, [k]: value } })
  }
  return (
    <div className="param">
      <div className="row">
        <span>
          {name}
          {origin && <small>{origin}</small>}
        </span>
        <label className="numeric">
          <input
            type="number"
            aria-label={name}
            value={draft ?? round(v, 5)}
            min={min}
            max={max}
            step="any"
            onChange={(e) => {
              set(e.target.value)
              if (e.target.value !== '') change(+e.target.value)
            }}
            onBlur={() => set(null)}
            title={min + ' – ' + max + ' ' + unit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          {unit}
        </label>
      </div>
      <input
        className="slider"
        aria-label={name + ' slider'}
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        style={{
          background:
            'linear-gradient(90deg,var(--accent) ' +
            (100 * (v - min)) / (max - min) +
            '%,var(--track) 0)',
        }}
        onChange={(e) => change(+e.target.value)}
      />
    </div>
  )
}
export function ModelSelect({ kind, select }: { kind: Kind; select: (k: Kind) => void }) {
  const { t } = useLang()
  return (
    <select
      className="model-select"
      aria-label={t('Model')}
      value={kind}
      onChange={(e) => select(e.target.value as Kind)}
    >
      {kinds.map((k) => (
        <option key={k} value={k}>
          {t(titles[k])}
        </option>
      ))}
    </select>
  )
}
export function Objects({ s }: { s: Setup }) {
  const { t } = useLang()
  return (
    <div className="objects">
      {bodies(s).map((name, i) => {
        const body = i === 0 || (i === 1 && controls[s.kind].includes('m2'))
        return (
          <span key={i}>
            {body ? <i className={i ? 'teal' : ''} /> : <LockKeyhole />}
            {t(name)}
            {body && controls[s.kind].includes('m2') ? ' ' + (i ? 'B' : 'A') : ''}
          </span>
        )
      })}
    </div>
  )
}
export function Properties({
  s,
  update,
  review,
}: {
  s: Setup
  update: (p: Setup) => void
  review?: Project
}) {
  const { t } = useLang()
  return (
    <>
      {s.kind === 'ramp' && (
        <div className="seg small">
          {[false, true].map((roll) => (
            <Button
              key={String(roll)}
              className={s.rolling === roll ? 'chosen' : ''}
              onClick={() => update({ ...s, rolling: roll })}
            >
              {roll ? t('Rolling ball', 'የሚንከባለል ኳስ') : t('Sliding block', 'ተንሸራታች ቁስ')}
            </Button>
          ))}
        </div>
      )}
      {controls[s.kind]
        .filter((k) => !(k === 'mu' && s.rolling))
        .map((k) => (
          <Parameter
            k={k}
            key={k}
            s={s}
            update={update}
            origin={review ? t(review.explicit.includes(k) ? 'Given' : 'Estimated') : undefined}
          />
        ))}
      <div className="heading">
        <Globe2 />
        {t('Environment')}
      </div>
      <World s={s} update={update} />
    </>
  )
}
export function Assumptions({ s }: { s: Setup }) {
  const { t } = useLang()
  const am: Record<Kind, string> = {
    fall: 'ቁሱ ወደ ታች ይወድቃል። መሬት ሲደርስ ሙከራው ያበቃል።',
    projectile: 'ኳሱ እንደ ነጥብ ይቆጠራል። የአየር ተቃውሞ ፍጥነትን ይቀንሳል።',
    ramp: 'ሲንሸራተት የሰበቃ ቅንጅት ቋሚ ነው። ኳሱ ሳይንሸራተት ይንከባለላል።',
    pendulum: 'በቀላል ዘንግ ላይ ነጥብ ቁስ ይወዛወዛል።',
    spring: 'ቁሱ በአግድም ስፕሪንግ ይንቀሳቀሳል።',
    collision: 'ግጭቱ በአንድ መስመር ይከሰታል። ሞመንተም ይጠበቃል።',
    push: 'ቋሚ ኃይል ቁሱን ይገፋል። ሰበቃ መንሸራተትን ይቃወማል።',
    pulley: 'መዘውሩ ያለ ሰበቃ ነው። ከባዱ ቁስ ወደ ታች ይሄዳል።',
    circle: 'ከላይ ሲታይ በቋሚ ፍጥነት ክብ መንገድ ላይ ይንቀሳቀሳል።',
    torque: 'ሁለት ቁሶች በቀላል ምሰሶ ላይ ይዞራሉ።',
  }
  return <p>{t(descriptions[s.kind], am[s.kind])}</p>
}
export function DisplayOptions({ overlay, set }: { overlay: Overlay; set: (o: Overlay) => void }) {
  const { t } = useLang()
  return (
    <div className="display-options">
      {(Object.keys(overlay) as (keyof Overlay)[]).map((k) => (
        <CheckRow
          key={k}
          label={t(k)}
          value={overlay[k]}
          onChange={(v) => set({ ...overlay, [k]: v })}
        />
      ))}
    </div>
  )
}
export function Inspector({
  p,
  update,
  overlay,
  setOverlay,
  changeKind,
}: {
  p: Project
  update: (s: Setup) => void
  overlay: Overlay
  setOverlay: (o: Overlay) => void
  changeKind: (k: Kind) => void
}) {
  const { t } = useLang()
  return (
    <div className="inspector">
      <div className="heading">
        <Box />
        {t('Objects')}
      </div>
      <ModelSelect kind={p.kind} select={changeKind} />
      <Objects s={p} />
      <div className="heading">
        <SlidersHorizontal />
        {t('Properties')}
      </div>
      <Properties s={p} update={update} />
      <details>
        <summary>
          <Layers />
          {t('Overlays')}
          <ChevronDown />
        </summary>
        <DisplayOptions overlay={overlay} set={setOverlay} />
      </details>
      <details>
        <summary>
          <ScanLine />
          {t('Interpretation', 'ትርጓሜ')}
          <ChevronDown />
        </summary>
        <small>
          {t(p.source)}
          {p.recognition ? ' · ' + t('Confidence', 'እርግጠኝነት') + ' ' + p.recognition.confidence : ''}
        </small>
        {p.note && <p>{p.note}</p>}
        <Assumptions s={p} />
      </details>
    </div>
  )
}
export function Review({
  p,
  reading,
  close,
  accept,
  problem,
  back,
}: {
  back?: () => void
  p: Project
  reading?: Reading
  close: () => void
  accept: (p: Project) => void
  problem?: string
}) {
  const { t } = useLang()
  const [next, set] = useState(() => proposal(p, reading))
  const run = useMemo(() => solve(next), [next])
  function update(s: Setup) {
    const changed = Object.keys(s.p).filter((k) => s.p[k as Key] !== next.p[k as Key]) as Key[]
    set({ ...next, ...s, explicit: [...new Set([...next.explicit, ...changed])] })
  }
  return (
    <Modal wide title={t('Review experiment', 'ሙከራውን ይገምግሙ')} onClose={close}>
      <div className="review">
        <section>
          <div className="preview">
            <Scene art={next.art} s={next} run={run} time={0} mini />
          </div>
          <div className="heading">
            <ScanLine />
            {t(next.source)}
            {reading && (
              <small>
                {t('Confidence', 'እርግጠኝነት')} · {reading.confidence}
              </small>
            )}
          </div>
          {problem && <p className="error">{problem}</p>}
          {!reading && !guess(p) && (
            <p>
              {t(
                'Choose the closest model. The sketch alone is ambiguous.',
                'ተመሳሳይ ሞዴል ይምረጡ። ስዕሉ ግልጽ አይደለም።',
              )}
            </p>
          )}
          {next.note && <p>{next.note}</p>}
          <ModelSelect
            kind={next.kind}
            select={(kind) =>
              set({
                ...proposal(p, undefined, kind),
                source: 'Manual',
                name: p.name === next.name ? p.name : titles[kind],
              })
            }
          />
          <Objects s={next} />
          <Assumptions s={next} />
          <p>
            {t(
              'Check inferred values, including handwriting. Only typed measurements and your edits are marked given.',
              'የተገመቱ እሴቶችን ይፈትሹ። የተጻፉና የተስተካከሉ መለኪያዎች ብቻ የተሰጡ ናቸው።',
            )}
          </p>
        </section>
        <section>
          <Properties s={next} update={update} review={next} />
        </section>
      </div>
      <div className="modal-actions">
        {back && (
          <>
            <Button onClick={back}>{t('Back to shapes', 'ወደ ቅርጾቹ')}</Button>
            <div className="grow" />
          </>
        )}
        <Button className="secondary" onClick={close}>
          {t('Cancel')}
        </Button>
        <Button className="primary" onClick={() => accept(next)}>
          {t('Run experiment', 'ሙከራውን ጀምር')}
          <ArrowUpRight />
        </Button>
      </div>
    </Modal>
  )
}
function Sample({
  project,
  open,
  desc,
  goal,
  level,
  topic,
  lite,
}: {
  project: Project
  open: () => void
  desc: string
  goal: string
  level: string
  topic?: string
  lite: boolean
}) {
  const { t } = useLang()
  const [active, hover] = useState(false),
    [time, set] = useState(0)
  const animate = active && !lite && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const { run } = useTimeline(!project.assembly || animate ? project : undefined)
  useEffect(() => {
    if (!animate || !run) return
    const start = performance.now()
    const id = setInterval(() => set(((performance.now() - start) / 1350) % (run.duration || 1)), 33)
    return () => clearInterval(id)
  }, [animate, run])
  return (
    <button
      className="sample"
      onMouseEnter={() => hover(true)}
      onMouseLeave={() => hover(false)}
      onFocus={() => hover(true)}
      onBlur={() => hover(false)}
      onClick={open}
    >
      <div className="preview">
        {project.assembly ? (
          <Board a={project.assembly} run={run} time={time} mini />
        ) : (
          run && (
            <Scene
              art={project.art}
              s={project}
              run={run}
              time={animate ? time : run.duration * 0.18}
              mini
            />
          )
        )}
      </div>
      <div className="sample-info">
        <small>
          {level} · {topic ?? t(titles[project.kind])}
        </small>
        <strong>{project.name}</strong>
        <p>
          {desc} {goal}
        </p>
        <span>
          {t('Open experiment', 'ሙከራውን ክፈት')} <ArrowUpRight />
        </span>
      </div>
    </button>
  )
}
export function Library({
  close,
  open,
  initial,
  lite,
  current,
  onChange,
}: {
  close: () => void
  open: (p: Project) => void
  initial: boolean
  lite: boolean
  current: Project
  onChange: (p: Project | null) => void
}) {
  const { am, t } = useLang()
  const [section, tab] = useState<'examples' | 'labs' | 'saved'>(initial ? 'saved' : 'examples'),
    mine = section === 'saved',
    [projects, set] = useState<Project[]>([]),
    [error, warn] = useState(''),
    [deleting, del] = useState(''),
    [editing, edit] = useState(''),
    [name, rename] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  const starters = useMemo(() => experiments(am), [am])
  const labs = useMemo(() => labExamples(am), [am])
  const refresh = () =>
    saved()
      .then(set)
      .catch(() => warn(t('Local database unavailable.', 'ማከማቻው አይሰራም።')))
  useEffect(() => {
    void refresh()
  }, [mine])
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn()
      await refresh()
      warn('')
      del('')
      edit('')
    } catch {
      warn(t('Could not update local storage.', 'ማከማቻው አልተቀየረም።'))
    }
  }
  return (
    <Modal wide title={t('Experiment library', 'የሙከራ ቤተ መጻሕፍት')} onClose={close}>
      <div className="row library-tabs">
        <div className="seg">
          <Button
            className={section === 'examples' ? 'chosen' : ''}
            aria-pressed={section === 'examples'}
            onClick={() => tab('examples')}
          >
            <BookOpen />
            {t('Examples')}
          </Button>
          <Button
            className={section === 'labs' ? 'chosen' : ''}
            aria-pressed={section === 'labs'}
            onClick={() => tab('labs')}
          >
            <FlaskConical />
            {t('Labs', 'ላብ')}
          </Button>
          <Button className={mine ? 'chosen' : ''} aria-pressed={mine} onClick={() => tab('saved')}>
            <FolderOpen />
            {t('Saved')}
          </Button>
        </div>
        <Button title={t('Import JSON', 'JSON አስገባ')} onClick={() => ref.current?.click()}>
          <FileUp />
          <span className="optional">{t('Import JSON', 'JSON አስገባ')}</span>
        </Button>
      </div>
      <input
        hidden
        ref={ref}
        type="file"
        accept=".json"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            if (f.size > 35000000) throw Error()
            open(importProject(await f.text()))
          } catch {
            warn(t('Invalid Physink project or over 35 MB.', 'የማይሰራ ፋይል ወይም ከ35 MB በላይ።'))
          }
        }}
      />
      {error && <p className="error">{error}</p>}
      {!mine ? (
        <>
          {section === 'labs' && (
            <div className="lab-intro">
              <span>
                {t(
                  'Make a prediction. Press Play to test it, or switch to Live to change the experiment as it runs.',
                  'ውጤቱን ይገምቱ። ለመሞከር አጫውትን ይጫኑ። በሙከራው ጊዜ ለውጥ ለማድረግ ወደ ቀጥታ ሁነታ ይቀይሩ።',
                )}
              </span>
              <a className="btn secondary" download="Physink-Classroom.pdf" href={labSheet}>
                <FileDown />
                {t('Lab sheet · PDF', 'መልመጃ · PDF')}
              </a>
            </div>
          )}
          <div className="samples">
            {(section === 'labs' ? labs : starters).map((item) => (
              <Sample key={item.project.name} {...item} lite={lite} open={() => open(item.project)} />
            ))}
          </div>
        </>
      ) : (
        <div className="saved">
          {!projects.length && (
            <p>{t('Your saved experiments will appear here.', 'የተቀመጡ ሙከራዎች እዚህ ይታያሉ።')}</p>
          )}
          {projects.map((p) => (
            <div className="savedrow" key={p.id}>
              {editing === p.id ? (
                <>
                  <input
                    aria-label={t('Rename')}
                    autoFocus
                    value={name}
                    maxLength={90}
                    onChange={(e) => rename(e.target.value)}
                  />
                  <Button
                    title={t('Save')}
                    disabled={!name.trim()}
                    onClick={() =>
                      action(async () => {
                        const q = { ...p, name: name.trim() }
                        await save(q)
                        if (current.id === p.id) onChange(q)
                      })
                    }
                  >
                    <Check />
                  </Button>
                  <Button onClick={() => edit('')}>{t('Cancel')}</Button>
                </>
              ) : deleting === p.id ? (
                <>
                  <span className="grow">
                    {t('Delete')} {p.name}?
                  </span>
                  <Button
                    className="danger"
                    onClick={() =>
                      action(async () => {
                        await remove(p.id)
                        if (current.id === p.id) onChange(null)
                      })
                    }
                  >
                    {t('Delete')}
                  </Button>
                  <Button onClick={() => del('')}>{t('Cancel')}</Button>
                </>
              ) : (
                <>
                  <button className="grow text-left" onClick={() => open(p)}>
                    <strong>{p.name}</strong>
                    <small>
                      {p.assembly ? t('Custom scene', 'የራስዎ ሙከራ') : t(titles[p.kind])} ·{' '}
                      {new Date(p.updated).toLocaleString()}
                    </small>
                  </button>
                  <Button
                    title={t('Rename')}
                    onClick={() => {
                      edit(p.id)
                      rename(p.name)
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    title={t('Duplicate')}
                    onClick={() =>
                      action(() =>
                        save({ ...p, id: crypto.randomUUID(), name: p.name.slice(0, 78) + ' · 2' }),
                      )
                    }
                  >
                    <Copy />
                  </Button>
                  <Button title={t('Delete')} onClick={() => del(p.id)}>
                    <Trash2 />
                  </Button>
                  <Button title={t('Open')} onClick={() => open(p)}>
                    <MousePointer2 />
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
export function switchKind(p: Project, k: Kind) {
  return {
    ...p,
    draft: false,
    art: undefined,
    recognition: undefined,
    assembly: undefined,
    kind: k,
    p: make(k).p,
    note: '',
    source: 'Manual' as const,
    rolling: false,
    explicit: [],
  }
}
