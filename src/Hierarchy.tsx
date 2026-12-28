import { useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  Circle,
  Eye,
  EyeOff,
  Folder,
  Globe,
  Layers,
  Link2,
  Lock,
  LockOpen,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Power,
  Square,
  Trash2,
  Type,
  Waves,
  Triangle,
  Image as Picture,
} from 'lucide-react'
import {
  GROUND,
  WORLD,
  entity,
  keyOf,
  linkFor,
  partFor,
  selectable,
  waterFor,
  withSheet,
} from './editor'
import { depth, layerOf, layersOf, sheetOf, surface, type Layer } from './environment'
import { modeOf } from './assembly'
import { Button } from './ui'
import { useLang } from './language'
import type { Editor } from './useEditor'

export function Fold({
  label,
  icon,
  initial = false,
  children,
  extra,
}: {
  label: string
  icon?: ReactNode
  initial?: boolean
  children: ReactNode
  extra?: ReactNode
}) {
  const [open, set] = useState(initial)
  return (
    <section className={'station ' + (open ? 'unfolded' : '')}>
      <button type="button" className="station-head" aria-expanded={open} onClick={() => set(!open)}>
        {icon}
        <span>{label}</span>
        {extra}
        <ChevronDown className="fold-icon" />
      </button>
      {open && <div className="station-body">{children}</div>}
    </section>
  )
}
export function RenameField({
  value,
  change,
  label,
}: {
  value: string
  change: (value: string) => void
  label: string
}) {
  const [temp, edit] = useState<string>()
  return (
    <input
      className="node-name"
      maxLength={44}
      aria-label={label}
      title={value}
      value={temp ?? value}
      onChange={(ev) => edit(ev.target.value)}
      onBlur={() => {
        if (temp?.trim() && temp.trim() !== value) change(temp.trim())
        edit(undefined)
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter') ev.currentTarget.blur()
        if (ev.key === 'Escape') {
          ev.stopPropagation()
          edit(undefined)
        }
      }}
    />
  )
}
export function AddShelf({ e }: { e: Editor }) {
  const { t } = useLang()
  return (
    <div className="add-shelf">
      {(
        [
          ['disk', t('Ball', 'ኳስ'), t('Add ball', 'ኳስ ጨምር'), Circle],
          ['box', t('Block', 'ሳጥን'), t('Add block', 'ሳጥን ጨምር'), Square],
          ['platform', t('Platform', 'መድረክ'), t('Add platform', 'መድረክ ጨምር'), Minus],
          ['water', t('Water', 'ውሃ'), t('Add water', 'ውሃ ጨምር'), Waves],
        ] as const
      ).map(([id, name, title, Icon]) => (
        <Button key={id} title={title} onClick={() => e.add(id)}>
          <Icon />
          <span>{name}</span>
        </Button>
      ))}
    </div>
  )
}
import { linkLabels } from './connections'
export function useNodeLabel(e: Editor) {
  const { t } = useLang()
  return (id: string) => {
    if (id === GROUND) return surface(e.sheet).name ?? t('Ground', 'መሬት')
    if (id === WORLD) return t('World', 'ዓለም')
    const o = partFor(e.a, id),
      l = linkFor(e.a, id)
    const m = e.p.marks.find((m) => m.id === id)
    const joint = l ? linkLabels(t)[l.type] : ''
    return (
      o?.name ??
      l?.name ??
      (l ? joint + ' ' + ((e.a?.links.indexOf(l) ?? 0) + 1) : undefined) ??
      waterFor(e.sheet, id)?.name ??
      m?.name ??
      (m
        ? (
            (m.type === 'text' ? m.text : m.type === 'image' ? t('Image', 'ምስል') : t('Stroke', 'መስመር')) +
            ' ' +
            (e.p.marks.indexOf(m) + 1)
          ).slice(0, 44)
        : id)
    )
  }
}
function LayerActions({ e, l }: { e: Editor; l: Layer }) {
  const { t } = useLang(),
    s = e.sheet,
    layers = layersOf(s),
    i = layers.indexOf(l)
  function patch(delta: Partial<Layer>) {
    e.world({ layers: layers.map((q) => (q === l ? { ...q, ...delta } : q)) })
  }
  function shift(by: number) {
    const all = [...layers]
    all.splice(i, 1)
    all.splice(i + by, 0, l)
    e.world({ layers: all })
  }
  function remove() {
    if (l.id === 'main' || layers.length < 2) return
    const id = layers.find((q) => q.id !== l.id)!.id
    const move = <T extends { layer?: string }>(q: T): T => (q.layer === l.id ? { ...q, layer: id } : q)
    const sheet = {
      ...sheetOf(s),
      layers: layers.filter((q) => q !== l),
      waters: s.waters?.map(move),
      ground: s.ground ? move(s.ground) : undefined,
    }
    let next = withSheet({ ...e.p, marks: e.p.marks.map(move) }, sheet)
    if (next.assembly)
      next = {
        ...next,
        assembly: {
          ...next.assembly,
          parts: next.assembly.parts.map(move),
          links: next.assembly.links.map(move),
        },
      }
    if (e.send(next)) e.drawOn(id)
  }
  return (
    <div className="layer-controls">
      <RenameField
        value={l.name}
        label={t('Layer name', 'የንብርብሩ ስም')}
        change={(name) => patch({ name })}
      />
      <Button
        title={t('Raise layer', 'ንብርብር ከፍ አድርግ')}
        disabled={i === layers.length - 1}
        onClick={() => shift(1)}
      >
        <ArrowUp />
      </Button>
      <Button title={t('Lower layer', 'ንብርብር ዝቅ አድርግ')} disabled={!i} onClick={() => shift(-1)}>
        <ArrowDown />
      </Button>
      {l.id !== 'main' && layers.length > 1 && (
        <Button
          title={t('Remove layer and keep its objects', 'ንብርብሩን አስወግድና ቁሶቹን አስቀምጥ')}
          onClick={remove}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  )
}
export function Hierarchy({ e, advanced }: { e: Editor; advanced: boolean }) {
  const { t } = useLang(),
    name = useNodeLabel(e)
  const s = e.sheet,
    layers = layersOf(s)
  const all = selectable(e.doc, s)
  if (!s.ground?.deleted) all.push(GROUND)
  all.sort((a, b) => depth(s, entity(e.doc, s, b) ?? {}) - depth(s, entity(e.doc, s, a) ?? {}))
  const [collapsed, set] = useState<string[]>([])
  const patch = (l: Layer, values: Partial<Layer>) =>
    e.world({ layers: layers.map((q) => (q.id === l.id ? { ...q, ...values } : q)) })
  function row(id: string) {
    const v = entity(e.doc, s, id),
      o = partFor(e.a, id),
      m = e.p.marks.find((m) => m.id === id)
    const l = linkFor(e.a, id)
    const Icon =
      id === GROUND
        ? Minus
        : l
          ? Link2
          : waterFor(s, id)
            ? Waves
            : o
              ? o.shape === 'disk'
                ? Circle
                : o.shape === 'box'
                  ? Square
                  : o.shape === 'track'
                    ? Minus
                    : Triangle
              : m?.type === 'image'
                ? Picture
                : m?.type === 'text'
                  ? Type
                  : PenTool
    const label = name(id)
    const joined = o?.compound || v?.group
    return (
      <div
        className={'tree-row ' + (e.ids.includes(id) ? 'picked ' : '') + (joined ? 'nested' : '')}
        key={id}
      >
        <button
          type="button"
          title={label}
          data-node={id}
          aria-pressed={e.ids.includes(id)}
          onClick={(ev) => e.choose(id, ev.shiftKey, ev.altKey)}
        >
          {o?.compound ? <Box /> : v?.group ? <Folder /> : null}
          <Icon style={{ color: v?.color }} />
          <span>{label}</span>
          {advanced && o && <small>{modeOf(o).slice(0, 3).toUpperCase()}</small>}
        </button>
        <Button
          title={(v?.visible === false ? t('Show', 'አሳይ') : t('Hide', 'ደብቅ')) + ' ' + label}
          disabled={e.locked(id)}
          onClick={() => e.style({ visible: v?.visible === false }, [id])}
        >
          {v?.visible === false ? <EyeOff /> : <Eye />}
        </Button>
        <Button
          title={(v?.locked ? t('Unlock', 'ክፈት') : t('Lock', 'ቆልፍ')) + ' ' + label}
          onClick={() => e.style({ locked: !v?.locked }, [id])}
        >
          {v?.locked ? <Lock /> : <LockOpen />}
        </Button>
      </div>
    )
  }
  return (
    <div className="hierarchy">
      <div className="tree-title">
        <Button
          title={t('World settings', 'የዓለም ቅንብሮች')}
          onClick={() => e.select([WORLD])}
          className={e.id === WORLD ? 'active' : ''}
        >
          <Globe />
          {t('World', 'ዓለም')}
          <code>{e.p.p.g} m/s²</code>
        </Button>
        <Button title={t('Add layer', 'ንብርብር ጨምር')} onClick={e.newLayer}>
          <Plus />
        </Button>
      </div>
      <div className="tree-items">
        {[...layers].reverse().map((l) => {
          const fields = all.filter((id) => layerOf(s, entity(e.doc, s, id) ?? {}).id === l.id)
          const name = l.id === 'main' && l.name === 'Main' ? t('Main', 'ዋና') : l.name
          const current = e.layer.id === l.id,
            open = !collapsed.includes(l.id)
          return (
            <div key={l.id}>
              <div className={'layer-head ' + (current ? 'drawing-layer' : '')}>
                <Button
                  title={(open ? t('Collapse', 'ዝጋ') : t('Expand', 'ዘርጋ')) + ' ' + name}
                  aria-expanded={open}
                  onClick={() => set(open ? [...collapsed, l.id] : collapsed.filter((i) => i !== l.id))}
                >
                  <ChevronDown style={{ transform: open ? 'none' : 'rotate(-90deg)' }} />
                </Button>
                <Button
                  title={t('Draw on', 'የስዕል ንብርብር') + ' ' + name}
                  aria-pressed={current}
                  onClick={() => e.drawOn(l.id)}
                >
                  <Layers />
                  <span>{name}</span>
                  {current && <MousePointer2 />}
                </Button>
                <Button
                  title={t('Simulate layer', 'ንብርብር አስመስል') + ' ' + name}
                  aria-pressed={l.simulated}
                  onClick={() => patch(l, { simulated: !l.simulated })}
                >
                  <Power />
                </Button>
                <Button
                  title={
                    (l.visible ? t('Hide layer', 'ንብርብር ደብቅ') : t('Show layer', 'ንብርብር አሳይ')) +
                    ' ' +
                    name
                  }
                  onClick={() => patch(l, { visible: !l.visible })}
                >
                  {l.visible ? <Eye /> : <EyeOff />}
                </Button>
                <Button
                  title={
                    (l.locked ? t('Unlock layer', 'ንብርብር ክፈት') : t('Lock layer', 'ንብርብር ቆልፍ')) +
                    ' ' +
                    name
                  }
                  onClick={() => patch(l, { locked: !l.locked })}
                >
                  {l.locked ? <Lock /> : <LockOpen />}
                </Button>
              </div>
              {open && (
                <>
                  {current && (advanced || layers.length > 1) && <LayerActions e={e} l={l} />}
                  {fields.map(row)}
                  {!fields.length && (
                    <p className="quiet">
                      {t('Draw here or move a selection to this layer.', 'እዚህ ይሳሉ ወይም የመረጡትን ቁስ ያዛውሩ።')}
                    </p>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
      {e.selected && e.selected.inkIds && (
        <small className="quiet">
          {t('Source strokes', 'የመነሻ መስመሮች')} · {e.selected.inkIds.length} ·{' '}
          {keyOf(e.selected).slice(0, 6)}
        </small>
      )}
    </div>
  )
}
