import { lazy, Suspense, useMemo, useState } from 'react'
import {
  Circle,
  Square,
  Triangle,
  LockKeyhole,
  Link2,
  SlidersHorizontal,
  Globe2,
  Layers,
  Trash2,
  Copy,
  Plus,
  Play,
  ScanLine,
  BookOpen,
  Move,
  ChevronDown,
  RotateCcw,
  ArrowLeft,
  Shapes,
  PenLine,
  ScanEye,
  Image as ImageIcon,
  ZoomIn,
} from 'lucide-react'
import type { InkUse } from './labelBinding'
import { LabelReview } from './LabelReview'
import { Board, colorOf, symbol } from './Board'
import { linkLabels, makeJoint, retarget, jointAdvice } from './connections'
import { Modal, Button, Toggle } from './ui'
import { World, Review, DisplayOptions } from './Panels'
import { useLang } from './language'
import { rampInfo, tilt, rescale } from './inclination'
import {
  assemblySchema,
  active,
  bindInk,
  bounds,
  hinged,
  constrain,
  edited,
  joints,
  maxParts,
  maxLinks,
  ordered,
  part,
  removePart,
  replacePart,
  type MaterialKey,
  type Assembly,
  type Link,
  type Part,
} from './assembly'
import { projectSchema, round, type Project, type Setup, type Reading } from './schema'
import { assemble, type Build } from './compose'
import { surface, simulated, frozen, layersOf } from './environment'
import { freeSlot, geometryChanged } from './placement'
import { aboveGround } from './assembly'
import { referenceMarks } from './library'
import { vectorOutlines } from './outline'
import type { Overlay } from './Scene'

export function SketchReadout({ p }: { p: Project }) {
  const { am, t } = useLang()
  const result = useMemo(
    () => (p.marks.length ? assemble(p, vectorOutlines(p.marks), undefined, am) : undefined),
    [p, am],
  )
  const a = result?.scene?.assembly
  return (
    <div className="sketch-readout">
      <div className="heading">
        <ScanLine />
        {t('Live trace', 'ቅርጾች')}
        <small>
          {p.marks.length} {p.marks.length === 1 ? t('mark', 'ምልክት') : t('marks', 'ምልክቶች')}
        </small>
      </div>
      {a ? (
        <>
          <div className="preview">
            <Board a={a} mini />
          </div>
          <div className="ink-types">
            <span>
              <i />
              {a.parts.filter((o) => !o.fixed).length} {t('moving', 'ተንቀሳቃሽ')}
            </span>
            <span>
              <LockKeyhole />
              {a.parts.filter((o) => o.fixed).length} {t('fixed', 'ቋሚ')}
            </span>
            <span>
              <Link2 />
              {a.links.length} {t(a.links.length === 1 ? 'link' : 'links', 'ግንኙነቶች')}
            </span>
          </div>
        </>
      ) : !result?.photo ? (
        <p>
          {t(
            'Try closing a loop to form a moving body, or draw a line for a fixed rail.',
            'ተንቀሳቃሽ ቁስ ለመፍጠር ዝግ ቅርጽ ይሳሉ።',
          )}
        </p>
      ) : null}
      {result?.photo && (
        <p>{t('Photo outlines are read when you select Simulate.', 'ፎቶው አስመስል ሲጫኑ ይነበባል።')}</p>
      )}
      <div className="heading">
        <PenLine />
        {t('Label your sketch', 'ስዕልዎን ያብራሩ')}
      </div>
      <div className="sketch-legend">
        <code>5 kg</code>
        <span>{t('Mass of the nearest body', 'የቅርቡ ቁስ መጠነ ቁስ')}</span>
        <code>30°</code>
        <span>{t('Slope of a triangular ramp', 'የተዳፋቱ ማዕዘን')}</span>
        <code>→ 3 m/s</code>
        <span>{t('Initial velocity', 'የመጀመሪያ ፍጥነት')}</span>
        <code>→ 8 N</code>
        <span>{t('Applied force', 'የተተገበረ ኃይል')}</span>
      </div>
      <p>
        {t(
          'Use the text tool for exact values. Check estimated shapes and positions before you run.',
          'ለትክክለኛ እሴቶች የጽሑፍ መሣሪያን ይጠቀሙ።',
        )}
      </p>
    </div>
  )
}
export const names: Record<MaterialKey, [string, string, string]> = {
  mass: ['Mass', 'መጠነ ቁስ', 'kg'],
  friction: ['Friction', 'ሰበቃ', 'μ'],
  bounce: ['Restitution', 'መመለሻ', 'e'],
  x: ['Position X', 'አቀማመጥ X', 'm'],
  y: ['Position Y', 'አቀማመጥ Y', 'm'],
  vx: ['Velocity X', 'ፍጥነት X', 'm/s'],
  vy: ['Velocity Y', 'ፍጥነት Y', 'm/s'],
  fx: ['Force X', 'ኃይል X', 'N'],
  fy: ['Force Y', 'ኃይል Y', 'N'],
  angle: ['Rotation', 'ዙረት', '°'],
  spin: ['Spin', 'የዙረት ፍጥነት', 'rad/s'],
  width: ['Width', 'ስፋት', 'm'],
  height: ['Height', 'ቁመት', 'm'],
  drag: ['Linear drag', 'የአየር ተጽዕኖ', 'kg/s'],
}
export function NumberField({
  name,
  value,
  unit = '',
  min,
  max,
  change,
  given,
  step = 0.1,
}: {
  name: string
  value: number
  unit?: string
  min: number
  max: number
  change: (n: number) => void
  given?: boolean
  step?: number
}) {
  const [draft, set] = useState<string>()
  const { t } = useLang()
  const invalid =
    draft !== undefined && (draft === '' || !Number.isFinite(+draft) || +draft < min || +draft > max)
  function commit() {
    if (draft !== undefined && !invalid && +draft !== value) change(+draft)
    set(undefined)
  }
  return (
    <label className="body-field" title={name + ' · ' + min + ' – ' + max + ' ' + unit}>
      <span>
        {name}
        {given && <i title={t('Given')} />}
      </span>
      <div className={invalid ? 'field-box invalid' : 'field-box'}>
        <input
          aria-label={name}
          type="number"
          min={min}
          max={max}
          value={draft ?? round(value, 4)}
          step={step}
          onChange={(e) => set(e.target.value)}
          aria-invalid={invalid}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
            if (e.key === 'Escape' && draft !== undefined) {
              e.stopPropagation()
              e.preventDefault()
              set(undefined)
            }
          }}
          onBlur={commit}
        />
        <small>{unit}</small>
      </div>
      {invalid && (
        <small className="error">
          {min} … {max}
        </small>
      )}
    </label>
  )
}
type Controls = {
  s: Setup
  update: (s: Setup) => void
  selection: string
  select: (id: string) => void
  review?: boolean
  overlay?: Overlay
  setOverlay?: (o: Overlay) => void
  note?: string
}
export function PartsBar({
  a,
  selection,
  select,
  update,
}: {
  a: Assembly
  selection: string
  select: (id: string) => void
  update: (a: Assembly) => void
}) {
  const { t } = useLang()
  const i = active(a, selection),
    o = a.parts[i]
  const writable = layersOf(a).filter((layer) => layer.visible && !layer.locked)
  const destination =
    writable.find((layer) => layer.id === (o.layer ?? 'main')) ??
    writable.find((layer) => layer.simulated) ??
    writable[0]
  const add = (shape: 'disk' | 'box' | 'polygon' | 'copy') => {
    if (!destination) return
    const clone = shape === 'copy'
    const xy = {
      x: constrain(o.x + (clone ? o.width + 0.25 : 1), -195, 195),
      y: constrain(o.y + (clone ? 0 : 1.8), 0.55, 195),
    }
    const n = a.parts.length + 1
    const next = clone
      ? {
          ...o,
          inkId: undefined,
          inkIds: undefined,
          inkPose: undefined,
          group: undefined,
          compound: undefined,
          locked: false,
          visible: true,
          overrides: undefined,
          id: crypto.randomUUID(),
          name: o.name.slice(0, 34) + ' · ' + n,
          ...xy,
        }
      : part(crypto.randomUUID(), {
          ...xy,
          shape,
          name:
            (shape === 'disk'
              ? t('Disc', 'ክብ')
              : shape === 'box'
                ? t('Block', 'ሳጥን')
                : t('Ramp', 'ተዳፋት')) +
            ' ' +
            n,
          ...(shape === 'polygon'
            ? {
                vertices: [
                  { x: -1, y: -0.5 },
                  { x: 2, y: -0.5 },
                  { x: -1, y: 1 },
                ],
                fixed: true,
                width: 3,
                height: 1.5,
              }
            : {}),
        })
    update({ ...a, parts: [...a.parts, freeSlot(a, { ...next, layer: destination.id }, a.parts)] })
    select(next.id)
  }
  return (
    <div className="parts-bar">
      <span>{t('Add', 'ጨምር')}</span>
      <Button
        title={t('Add disc', 'ክብ ጨምር')}
        onClick={() => add('disk')}
        disabled={a.parts.length >= maxParts || !destination}
      >
        <Circle />
      </Button>
      <Button
        title={t('Add block', 'ሳጥን ጨምር')}
        onClick={() => add('box')}
        disabled={a.parts.length >= maxParts || !destination}
      >
        <Square />
      </Button>
      <Button
        title={t('Add ramp', 'ተዳፋት ጨምር')}
        onClick={() => add('polygon')}
        disabled={a.parts.length >= maxParts || !destination}
      >
        <Triangle />
      </Button>
      <div className="grow" />
      <Button
        title={t('Duplicate object', 'ቁሱን አባዛ')}
        onClick={() => add('copy')}
        disabled={a.parts.length >= maxParts || !destination}
      >
        <Copy />
      </Button>
      <Button
        title={t('Delete object', 'ቁሱን ሰርዝ')}
        disabled={
          a.parts.length < 2 ||
          frozen(a, o) ||
          a.links.some((l) => (l.a === o.id || l.b === o.id) && frozen(a, l))
        }
        onClick={() => {
          const next = removePart(a, o.id)
          update(next)
          select(next.parts[active(next)].id)
        }}
      >
        <Trash2 />
      </Button>
    </div>
  )
}
function JointEditor({ a, o, update }: { a: Assembly; o: Part; update: (a: Assembly) => void }) {
  const { t } = useLang()
  const [selected, choose] = useState('')
  const l = a.links.find((l) => l.id === selected) ?? a.links[0]
  const titles = linkLabels(t)
  const locked = !!l && frozen(a, l)
  function rewire(type: Link['type'], from = l.a, b = l.b) {
    if (type === 'pulley' && !from) {
      from =
        a.parts.find((o) => o.id !== b && !o.fixed)?.id ?? a.parts.find((o) => o.id !== b)?.id ?? null
      if (!from) return
    }
    const next = retarget(a, l, type, from, b)
    update({ ...a, links: a.links.map((q) => (q !== l ? q : next)) })
  }
  const first = a.parts.find((p) => !p.fixed)
  function set(patch: Partial<Link>) {
    update({ ...a, links: a.links.map((q) => (q === l ? { ...q, ...patch } : q)) })
  }
  return (
    <div className="link-edit">
      <div className="row">
        {l && (
          <select
            value={l.id}
            aria-label={t('Connection', 'ግንኙነት')}
            onChange={(e) => choose(e.target.value)}
          >
            {a.links.map((v, i) => (
              <option key={v.id} value={v.id}>
                {i + 1} · {titles[v.type]} → {a.parts.find((b) => b.id === v.b)?.name}
              </option>
            ))}
          </select>
        )}
        {l && (
          <Button
            disabled={locked}
            title={t('Remove connection', 'ግንኙነት አጥፋ')}
            onClick={() => update({ ...a, links: a.links.filter((v) => v !== l) })}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {l && (
        <fieldset
          disabled={locked}
          className="fields"
          key={l.id}
          aria-label={t('Connection settings', 'የግንኙነት ቅንብሮች')}
        >
          <label>
            {t('Joint type', 'የግንኙነት ዓይነት')}
            <select
              aria-label={t('Joint type', 'የግንኙነት ዓይነት')}
              value={l.type}
              onChange={(e) => {
                rewire(e.target.value as Link['type'])
              }}
            >
              {joints.map((id) => (
                <option key={id} value={id} disabled={id === 'pulley' && a.parts.length < 2}>
                  {titles[id]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Attach to', 'ቁስ')}
            <select
              aria-label={t('Attach to', 'ቁስ')}
              value={l.b}
              onChange={(e) => rewire(l.type, l.a, e.target.value)}
            >
              {a.parts
                .filter((p) => p.id !== l.a)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t('From', 'ከ')}
            <select
              aria-label={t('From', 'ከ')}
              value={l.a ?? ''}
              onChange={(e) => rewire(l.type, e.target.value || null)}
            >
              {l.type !== 'pulley' && <option value="">{t('Anchor', 'መልህቅ')}</option>}
              {a.parts
                .filter((p) => p.id !== l.b)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          {!hinged(l.type) && l.type !== 'pulley' && (
            <NumberField
              name={l.type === 'spring' ? t('Rest length', 'የዕረፍት ርዝመት') : t('Length')}
              min={0.05}
              max={100}
              value={l.length}
              change={(length) => set({ length, initialNodes: undefined })}
              unit="m"
            />
          )}
          {(!l.a || hinged(l.type)) && (
            <>
              <NumberField
                name={t('Anchor X', 'መልህቅ X')}
                min={-200}
                max={200}
                value={l.x}
                change={(x) =>
                  set({ x, offsetA: undefined, offsetB: undefined, initialNodes: undefined })
                }
                unit="m"
              />
              <NumberField
                name={t('Anchor Y', 'መልህቅ Y')}
                min={-200}
                max={200}
                value={l.y}
                change={(y) =>
                  set({ y, offsetA: undefined, offsetB: undefined, initialNodes: undefined })
                }
                unit="m"
              />
            </>
          )}
          {l.type === 'pulley' && (
            <NumberField
              name={t('Ratio', 'ሬሾ')}
              min={0.1}
              max={10}
              value={l.ratio ?? 1}
              step={0.1}
              change={(ratio) => set({ ratio })}
            />
          )}
          {l.type === 'motor' && (
            <NumberField
              name={t('Target speed', 'የታለመ ፍጥነት')}
              min={-40}
              max={40}
              unit="rad/s"
              value={l.rate ?? 2}
              change={(rate) => set({ rate })}
            />
          )}
          {(l.type === 'spring' || l.type === 'torsion') && (
            <>
              <NumberField
                name={t('Stiffness', 'ግትርነት')}
                min={1}
                max={500}
                value={l.k}
                change={(k) => set({ k })}
                unit={l.type === 'torsion' ? 'N·m/rad' : 'N/m'}
                step={1}
              />
              <NumberField
                name={t('Damping ratio', 'መቀነሻ')}
                min={0}
                max={1}
                value={l.damping}
                change={(damping) => set({ damping })}
                step={0.01}
              />
            </>
          )}
        </fieldset>
      )}
      {locked && <LockedNote />}
      {l && jointAdvice(a, l, t) && <p className="hint">{jointAdvice(a, l, t)}</p>}
      <Button
        className="secondary big"
        disabled={!first || a.links.length >= maxLinks}
        onClick={() => {
          if (!first) return
          const next = makeJoint(a, o.fixed ? first.id : o.id, 'rope')
          update({ ...a, links: [...a.links, next] })
          choose(next.id)
        }}
      >
        <Plus />
        {t('Add connection', 'ግንኙነት ጨምር')}
      </Button>
      <p>
        {t(
          'A rope can go slack. A rod keeps its length. A spring pulls or pushes. A pivot lets the body rotate around one point.',
          'ገመድ ሊላላ ይችላል። ዘንግ ርዝመቱን ይጠብቃል። ስፕሪንግ ይጎትታል ወይም ይገፋል።',
        )}
      </p>
    </div>
  )
}
function LockedNote() {
  const { t } = useLang()
  return (
    <p className="edit-lock">
      <LockKeyhole aria-hidden="true" />
      {t(
        'Unlock the object or its layer in the editor to make changes.',
        'ለመቀየር የቁሱን ወይም የንብርብሩን መቆለፊያ ይክፈቱ።',
      )}
    </p>
  )
}
export function BodyControls({
  s,
  update,
  selection,
  select,
  review,
  overlay,
  setOverlay,
  note,
}: Controls) {
  const { t } = useLang()
  const [tab, pick] = useState('object')
  const [sizeError, flag] = useState(false)
  const a = s.assembly!
  const i = active(a, selection),
    o = a.parts[i]
  const slope = rampInfo(o)
  const floorInfo = surface(a)
  const change = (assembly: Assembly) => update({ ...s, assembly })
  const locked = frozen(a, o)
  const patch = (next: Part) => {
    if (locked) return
    const moved = geometryChanged(next, o) || o.fixed !== next.fixed || o.motion !== next.motion
    change(replacePart(a, moved ? aboveGround(a, next) : next))
  }
  const field = (k: MaterialKey) => {
    const [en, am, u] = names[k],
      [min, max] = bounds[k]
    const title = k === 'width' && o.shape === 'disk' ? t('Diameter', 'ዲያሜትር') : t(en, am)
    return (
      <NumberField
        name={title}
        unit={u}
        key={o.id + k}
        min={min}
        max={max}
        value={o[k]}
        given={o.supplied.includes(k)}
        change={(v) => patch(edited(o, k, v))}
        step={['friction', 'bounce', 'drag'].includes(k) ? 0.01 : k === 'angle' ? 1 : 0.1}
      />
    )
  }
  const objectFields: MaterialKey[] = o.fixed
    ? ['friction', 'bounce']
    : ['mass', 'bounce', 'friction', 'drag', 'vx', 'vy']
  const positionFields: MaterialKey[] = [
    'x',
    'y',
    'width',
    ...(o.shape === 'disk' ? [] : ['height' as const]),
    'angle',
  ]
  const tabs = [
    ['object', SlidersHorizontal, t('Body', 'ቁስ')],
    ['links', Link2, t('Links', 'ግንኙነት')],
    ['world', Globe2, t('World', 'አካባቢ')],
  ] as const
  return (
    <div className="body-controls">
      <div className="part-select">
        <i style={{ background: colorOf(o, i) }} />
        <select
          aria-label={t('Selected object', 'የተመረጠ ቁስ')}
          value={o.id}
          onChange={(e) => {
            select(e.target.value)
            pick('object')
          }}
        >
          {a.parts.map((v, index) => (
            <option key={v.id} value={v.id}>
              {symbol(index)} · {v.name}
              {v.fixed ? '  /  ' + t('Fixed', 'ቋሚ') : ''}
            </option>
          ))}
        </select>
        <small>
          {i + 1}/{a.parts.length}
        </small>
      </div>
      <div className="seg small object-tabs">
        {tabs.map(([id, Icon, name]) => (
          <Button key={id} className={id === tab ? 'chosen' : ''} onClick={() => pick(id)}>
            <Icon />
            {name}
            {id === 'links' && a.links.length ? ' ' + a.links.length : ''}
          </Button>
        ))}
      </div>
      {tab === 'object' && (
        <>
          {locked && <LockedNote />}
          <fieldset disabled={locked} aria-label={o.name}>
            <div className="fixed-row">
              {o.shape !== 'track' ? (
                <Toggle
                  label={t('Fixed in place', 'በቦታው ቋሚ')}
                  value={o.fixed}
                  onChange={(fixed) => patch({ ...o, fixed, motion: undefined, compound: undefined })}
                />
              ) : (
                <span>{t('Rails are fixed surfaces', 'መንገዶቹ ቋሚ ናቸው')}</span>
              )}
            </div>
            <div className="fields">
              {objectFields.map(field)}
              {slope && (
                <NumberField
                  name={t('Inclination')}
                  unit="°"
                  value={slope.angle}
                  given={o.supplied.includes('height')}
                  min={1}
                  max={85}
                  step={1}
                  change={(n) => change(tilt(a, o.id, n))}
                />
              )}
            </div>
            <details>
              <summary>
                <Move />
                {t('Size & position', 'መጠንና ቦታ')}
                <ChevronDown />
              </summary>
              <div className="fields">
                {o.shape !== 'track' && (
                  <label>
                    {t('Body shape', 'የቁሱ ቅርጽ')}
                    <select
                      className="body-shape"
                      aria-label={t('Body shape', 'የቁሱ ቅርጽ')}
                      value={o.shape}
                      onChange={(e) => {
                        const shape = e.target.value as 'disk' | 'box'
                        const d = Math.min(o.width, o.height)
                        const name = o.name.replace(
                          /^(Disc|Block|Polygon|Ramp|ክብ|ሳጥን|ባለ ብዙ ጎን|ተዳፋት)(?= \d+$)/,
                          shape === 'disk' ? t('Disc', 'ክብ') : t('Block', 'ሳጥን'),
                        )
                        patch({
                          ...o,
                          name,
                          shape,
                          vertices: [],
                          ...(shape === 'disk' ? { width: d, height: d } : {}),
                        })
                      }}
                    >
                      {o.shape === 'polygon' && (
                        <option value="polygon" disabled>
                          {t('Polygon', 'ባለ ብዙ ጎን')}
                        </option>
                      )}
                      <option value="disk">{t('Disc', 'ክብ')}</option>
                      <option value="box">{t('Block', 'ሳጥን')}</option>
                    </select>
                  </label>
                )}
                {positionFields.map(field)}
              </div>
              <label className="object-rename">
                {t('Object name', 'የቁሱ ስም')}
                <input
                  key={o.id + o.name}
                  maxLength={44}
                  defaultValue={o.name}
                  onBlur={(e) => {
                    const name = e.target.value.trim()
                    if (!name) e.target.value = o.name
                    else if (name !== o.name) patch({ ...o, name })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
              </label>
            </details>
            {!o.fixed && (
              <details>
                <summary>
                  <RotateCcw />
                  {t('Forces & spin', 'ኃይሎችና ዙረት')}
                  <ChevronDown />
                </summary>
                <div className="fields">
                  {field('fx')}
                  {field('fy')}
                  {field('spin')}
                </div>
              </details>
            )}
          </fieldset>
        </>
      )}
      {tab === 'links' && <JointEditor a={a} o={o} update={change} />}
      {tab === 'world' && (
        <>
          <World s={s} update={update} />
          <Toggle
            label={
              (floorInfo.deleted ? t('Restore ground', 'መሬትን መልስ') : t('Ground', 'መሬት')) +
              ' · y = ' +
              round(floorInfo.y, 3) +
              ' m'
            }
            disabled={!floorInfo.deleted && frozen(a, floorInfo)}
            value={a.floor && !floorInfo.deleted}
            onChange={(floor) => {
              const updated = {
                ...a,
                floor,
                ground:
                  floor && floorInfo.deleted
                    ? { ...floorInfo, deleted: false, visible: true, locked: false }
                    : a.ground,
              }
              change(
                floor ? { ...updated, parts: a.parts.map((p) => aboveGround(updated, p)) } : updated,
              )
            }}
          />
          {a.floor && !floorInfo.deleted && !simulated(a, floorInfo) && (
            <p>
              {t('Enable physics for the ground layer to restore collisions.', 'የመሬቱን ንብርብር ፊዚክስ ያብሩ።')}
            </p>
          )}
          <div className="fields">
            <NumberField
              name={t('Duration', 'ጊዜ')}
              min={1}
              max={20}
              step={1}
              value={a.duration}
              unit="s"
              change={(n) => change({ ...a, duration: Math.round(n) })}
            />
            <NumberField
              name={t('Sketch scale', 'የስዕል ልኬት')}
              min={1}
              max={10000}
              unit="px/m"
              value={a.pixelsPerMeter}
              step={1}
              change={(n) => {
                const updated = rescale(a, n)
                const valid = assemblySchema.safeParse(updated).success
                flag(!valid)
                if (valid) change(updated)
              }}
            />
          </div>
          {sizeError && (
            <p role="alert" className="error">
              {t('Scale is outside the supported object sizes.', 'ልኬቱ በተፈቀደው ክልል ውስጥ አይደለም።')}
            </p>
          )}
          <p>
            {t(
              'Gravity acts downward. Positive X is right and positive Y is up.',
              'ስበት ወደ ታች ይሰራል። X ወደ ቀኝ፣ Y ወደ ላይ ነው።',
            )}
          </p>
        </>
      )}
      {!review && (
        <>
          <PartsBar a={a} selection={selection} select={select} update={change} />
          {tab !== 'world' && <World s={s} update={update} />}
          {overlay && setOverlay && (
            <details>
              <summary>
                <Layers />
                {t('Overlays')}
                <ChevronDown />
              </summary>
              <DisplayOptions overlay={overlay} set={setOverlay} />
            </details>
          )}
          <p>
            {t(
              'Restart to drag bodies. Editing a value recalculates the run from the beginning.',
              'ቁሶቹን ለማንቀሳቀስ ከመጀመሪያ ይጀምሩ።',
            )}
          </p>
          {note && <p>{note}</p>}
        </>
      )}
    </div>
  )
}
const SourcePreview = lazy(() => import('./Drawing').then((d) => ({ default: d.SourcePreview })))
type ReviewProps = {
  p: Project
  reading?: Reading
  problem?: string
  build?: Build
  close: () => void
  accept: (p: Project, bodyId?: string) => void
}
export function BuildReview(props: ReviewProps) {
  const { t } = useLang()
  const { reading, build, accept, close, problem } = props
  const p = build?.scene && build.scene.id !== props.p.id ? build.scene : props.p
  const [classic, lesson] = useState(false)
  const [model, useModel] = useState(false)
  const [source, showSource] = useState(false)
  const sketch = useMemo(
    () => referenceMarks(p.marks, p.assembly ?? p.sheet),
    [p.marks, p.sheet, p.assembly],
  )
  const [corrections, record] = useState<Record<number, InkUse | null>>({})
  const [original, replace] = useState(build?.scene),
    [alternate, modify] = useState(build?.model)
  const next = model ? alternate : original,
    set = model ? modify : replace
  const [selection, select] = useState('')
  const [error, warn] = useState('')
  function run() {
    if (!next?.assembly) return
    try {
      const initial = (model ? build?.model : build?.scene)?.assembly
      const assembly = ordered(next.assembly)
      if (initial)
        assembly.parts = assembly.parts.map((o) =>
          bindInk(
            o,
            initial.parts.find((q) => q.id === o.id),
            initial.pixelsPerMeter / assembly.pixelsPerMeter,
          ),
        )
      const compiled = projectSchema.parse({ ...next, assembly })

      // Preserve the original marks reference so the controller doesn't mark
      // this validated project as a new unsimulated drawing.
      accept({ ...compiled, marks: p.marks }, selection)
    } catch {
      warn(
        t(
          'Could not build this geometry. Check very thin outlines and connections.',
          'ቅርጾቹንና ግንኙነቶችን ያረጋግጡ።',
        ),
      )
    }
  }
  if (classic || !build) return <Review {...props} back={build ? () => lesson(false) : undefined} />
  if (!next?.assembly)
    return (
      <Modal title={t('Check your sketch', 'ስዕልዎን ይመልከቱ')} onClose={close}>
        {problem && <p className="error">{problem}</p>}
        <p>
          {t(
            'I couldn’t separate any bodies. Draw a larger closed outline, or try a photo with darker ink and a plain background.',
            'ቅርጾችን መለየት አልቻልኩም። ተለቅ ያለ ዝግ ቅርጽ ይሳሉ።',
          )}
        </p>
        <div className="modal-actions">
          <Button onClick={() => lesson(true)}>
            <BookOpen />
            {t('Textbook model', 'የመጽሐፍ ሞዴል')}
          </Button>
          <Button className="primary" onClick={close}>
            <ArrowLeft />
            {t('Edit sketch', 'ስዕሉን ያስተካክሉ')}
          </Button>
        </div>
      </Modal>
    )
  const a = next.assembly
  const update = (assembly: Assembly) => set({ ...next, assembly })
  const fixed = a.parts.filter((v) => v.fixed).length,
    moving = a.parts.length - fixed
  return (
    <Modal
      title={t('Review your scene', 'ቅርጾቹን ይገምግሙ')}
      onClose={close}
      wide
      actions={
        <div className="modal-actions build-actions">
          <Button onClick={() => lesson(true)}>
            <BookOpen />
            {t('Textbook model', 'የመጽሐፍ ሞዴል')}
          </Button>
          <div className="grow" />
          <Button onClick={close}>{t('Cancel')}</Button>
          <Button className="primary" onClick={run} disabled={!moving}>
            <Play fill="currentColor" />
            {t('Run experiment', 'ሙከራውን አስጀምር')}
          </Button>
        </div>
      }
    >
      <div className="build-layout">
        <section className="build-source">
          <div className="build-heading">
            <Shapes />
            <strong>{t('Detected shapes', 'የተለዩ ቅርጾች')}</strong>
            <div className="grow" />
            <span>
              {moving} {t('moving', 'ተንቀሳቃሽ')} · {fixed} {t('fixed', 'ቋሚ')}
            </span>
          </div>
          {(build.model || !!sketch.length) && (
            <div className="seg small source-tabs">
              {!!sketch.length && (
                <Button
                  aria-pressed={source}
                  className={source ? 'chosen' : ''}
                  onClick={() => showSource(true)}
                >
                  <ImageIcon />
                  {t('Original', 'የመጀመሪያው')}
                </Button>
              )}
              <Button
                className={!source && !model ? 'chosen' : ''}
                aria-pressed={!source && !model}
                onClick={() => {
                  showSource(false)
                  if (model) select('')
                  useModel(false)
                }}
              >
                <PenLine />
                {build.from === 'description'
                  ? t('Named shapes', 'የተገለጹ ቅርጾች')
                  : t('Traced outlines', 'የተሳሉ ቅርጾች')}
              </Button>
              {build.model && (
                <Button
                  className={!source && model ? 'chosen' : ''}
                  aria-pressed={!source && model}
                  onClick={() => {
                    showSource(false)
                    if (!model) select('')
                    useModel(true)
                  }}
                >
                  <ScanEye />
                  {t('AI layout', 'የ AI አቀማመጥ')}
                </Button>
              )}
            </div>
          )}
          {!!build.scans?.length && !model && (
            <div className="trace-report">
              <ScanEye aria-hidden="true" />
              <span>
                {[
                  ...new Set(
                    build.scans.map((s) => (s.engine === 'Ink' ? t('Pen', 'እስክሪብቶ') : s.engine)),
                  ),
                ].join(' + ')}{' '}
                · {t('Local trace', 'የመሣሪያ ትንተና')}
                {build.scans.some((s) => s.perspective) && ' · ' + t('Page straightened', 'ገጹ ቀጥ ብሏል')}
                {build.scans.some((s) => Math.abs(s.angle) > 0.2) &&
                  ' · ' + t('Deskewed', 'ዘንበል ማለት ታርሟል')}
                {build.scans.some((s) => s.rules) && ' · ' + t('Rules filtered', 'መስመሮች ተጣርተዋል')}
              </span>
            </div>
          )}
          <div className="preview build-preview">
            {source ? (
              <Suspense fallback={<p role="status">{t('Loading sketch…', 'ስዕሉን በመክፈት ላይ…')}</p>}>
                <SourcePreview marks={sketch} />
              </Suspense>
            ) : (
              <Board a={a} selection={selection} select={select} update={update} />
            )}
          </div>
          {source ? (
            <div className="parts-bar source-tip">
              <ZoomIn />
              {t('Select to zoom. Move or use arrow keys to inspect.', 'ለማጉላት ይጫኑ። ለማንቀሳቀስ ቀስቶቹን ይጠቀሙ።')}
            </div>
          ) : (
            <PartsBar a={a} selection={selection} select={select} update={update} />
          )}
          <div className="body-key">
            {a.parts.map((o, i) => (
              <button
                aria-pressed={active(a, selection) === i}
                onClick={() => {
                  showSource(false)
                  select(o.id)
                }}
                key={o.id}
              >
                {o.fixed ? <LockKeyhole /> : <i style={{ background: colorOf(o, i) }} />}
                {symbol(i)} · {o.name}
              </button>
            ))}
          </div>
          {!!build.inkUses?.length && !model && (
            <LabelReview
              uses={build.inkUses}
              a={a}
              update={update}
              select={select}
              corrections={corrections}
              record={record}
            />
          )}
          {(next.note || reading) && (
            <div className="interpretation">
              <ScanLine aria-hidden="true" />
              <p>
                {next.note}
                {p.id !== props.p.id &&
                  ' ' + t('This opens as a separate experiment.', 'እንደ አዲስ ሙከራ ይከፈታል።')}
                {reading &&
                  ' · ' +
                    t('AI confidence', 'የ AI እርግጠኝነት') +
                    ' ' +
                    t(next.recognition?.confidence ?? reading.confidence)}
              </p>
            </div>
          )}
          {problem && <p className="error">{problem}</p>}
          {moving > 0 && !a.parts.some((o) => !o.fixed && simulated(a, o)) && (
            <p className="error">
              {t(
                'Physics is off for all moving bodies. Enable a layer in Objects & layers before running.',
                'የተንቀሳቃሽ ቁሶችን ንብርብር ፊዚክስ ያብሩ።',
              )}
            </p>
          )}
          {!moving && (
            <p className="error">
              {t(
                'All bodies are fixed. Unfix a shape or add a disc to see motion.',
                'ቁሶቹ ቋሚ ናቸው። ተንቀሳቃሽ ቁስ ይጨምሩ።',
              )}
            </p>
          )}
        </section>
        <section>
          <BodyControls
            s={next}
            update={(s) => set({ ...next, ...s })}
            selection={selection}
            select={select}
            review
          />
          <p className="estimated-note">
            <i />
            {t(
              'Marked values are supplied. Other values are estimates. Drag shapes to correct their positions.',
              'ምልክት ያላቸው እሴቶች የተሰጡ ናቸው። የቀሩት ግምቶች ናቸው።',
            )}
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </section>
      </div>
    </Modal>
  )
}
