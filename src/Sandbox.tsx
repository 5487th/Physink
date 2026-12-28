import {
  ArrowDownToLine,
  ArrowUpToLine,
  Boxes,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  Group as GroupIcon,
  Layers,
  Lock,
  LockOpen,
  Paintbrush,
  PenTool,
  Scissors,
  Trash2,
  Undo2,
  Waypoints,
  X,
} from 'lucide-react'
import { AddShelf, Fold, Hierarchy, RenameField, useNodeLabel } from './Hierarchy'
import { GroundFields, WaterFields, WorldFields, type SectionProps } from './WorldFields'
import { LinkFields } from './JointFields'
import { BodyFields, LinksFor } from './BodyFields'
import { NumberField } from './Builder'
import { entity, keyOf, waterFor, WORLD, GROUND, resizeMark, markPoints } from './editor'
import { layersOf, layerOf } from './environment'
import { edited } from './assembly'
import { box } from './outline'
import { Button, Toggle } from './ui'
import type { Frame } from './physics'
import { round, type Mark } from './schema'
import { useLang } from './language'

import type { Overlay } from './Scene'
import { DisplayOptions } from './Panels'

function SourceFields({ m, e, advanced }: { m: Mark } & SectionProps) {
  const { t } = useLang()
  const size = box(markPoints(m)),
    w = m.points ? size.width : m.w,
    h = m.points ? size.height : m.h
  const patch = (v: Partial<Mark>) => e.transform([{ ...m, ...v }])
  const editable = !['circle', 'text', 'image'].includes(m.type)
  return (
    <Fold label={t('Source stroke', 'የመነሻ መስመር')} initial={!e.selected && !e.joint} icon={<PenTool />}>
      {m.type === 'image' && (
        <p className="hint">
          {t(
            'Choose Simulate to trace this photo. The lab keeps your original image.',
            'ፎቶውን ለመተንተን አስመስል ይምረጡ። ዋናው ምስል ይቀመጣል።',
          )}
        </p>
      )}
      <div className="fields">
        {!e.selected && (
          <>
            <NumberField
              name={t('Canvas X', 'በስዕል X')}
              min={-100000}
              max={100000}
              unit="px"
              value={m.x}
              change={(x) => patch({ x })}
            />
            <NumberField
              name={t('Canvas Y', 'በስዕል Y')}
              min={-100000}
              max={100000}
              unit="px"
              value={m.y}
              change={(y) => patch({ y })}
            />
            {w !== 0 && (
              <NumberField
                name={t('Width', 'ስፋት')}
                min={0.1}
                max={10000}
                unit="px"
                value={Math.abs(w)}
                change={(v) => patch(resizeMark(m, v / Math.abs(w), 1))}
              />
            )}
            {h !== 0 && (
              <NumberField
                name={t('Height', 'ቁመት')}
                min={0.1}
                max={10000}
                unit="px"
                value={Math.abs(h)}
                change={(v) => patch(resizeMark(m, 1, v / Math.abs(h)))}
              />
            )}
            <NumberField
              name={t('Rotation', 'ዙረት')}
              min={-360}
              max={360}
              unit="°"
              value={m.rotation % 360}
              change={(rotation) => patch({ rotation })}
            />
          </>
        )}
        {m.type !== 'image' && m.type !== 'text' && (
          <NumberField
            name={t('Thickness', 'ውፍረት')}
            min={1}
            max={20}
            value={m.stroke}
            unit="px"
            step={1}
            change={(stroke) => patch({ stroke })}
          />
        )}
      </div>
      {editable && (
        <Button
          className={'secondary big ' + (e.points ? 'active' : '')}
          aria-pressed={e.points}
          onClick={() => e.vertices(!e.points)}
        >
          <Waypoints />
          {e.points ? t('Finish editing points', 'ጫፍ ማስተካከል ጨርስ') : t('Edit points', 'ጫፎችን አስተካክል')}
        </Button>
      )}
      {advanced && m.type !== 'image' && (
        <Toggle
          label={t('Annotation only', 'ማብራሪያ ብቻ')}
          value={!!m.annotation}
          onChange={(annotation) => patch({ annotation })}
        />
      )}
    </Fold>
  )
}

function Appearance({ e, advanced }: SectionProps) {
  const { t } = useLang()
  const v = entity(e.doc, e.sheet, e.id)
  if (!v) return null
  const opacity = round((v.opacity ?? 1) * 100, 1)
  const m = e.p.marks.find((m) => m.id === e.id)
  return (
    <Fold label={t('Appearance & layer', 'መልክና ንብርብር')} initial={e.ids.length > 1} icon={<Paintbrush />}>
      <div className="inline-property">
        <label>
          {t('Color', 'ቀለም')}{' '}
          <input
            type="color"
            aria-label={t('Object color', 'የቁስ ቀለም')}
            value={v.color ?? m?.color ?? '#a38aff'}
            onChange={(ev) => e.style({ color: ev.target.value }, e.ids, true)}
          />
        </label>
        <NumberField
          name={t('Opacity', 'የእይታ መጠን')}
          value={opacity}
          min={0}
          max={100}
          unit="%"
          step={1}
          change={(n) => e.style({ opacity: n / 100 })}
        />
      </div>
      <div className="inline-property">
        <span>{t('Layer', 'ንብርብር')}</span>
        <select
          aria-label={t('Object layer', 'የቁስ ንብርብር')}
          value={layerOf(e.sheet, v).id}
          onChange={(ev) => e.style({ layer: ev.target.value })}
        >
          {layersOf(e.sheet).map((l) => (
            <option value={l.id} key={l.id}>
              {l.name === 'Main' ? t('Main', 'ዋና') : l.name}
            </option>
          ))}
        </select>
      </div>
      {e.id !== GROUND && (
        <div className="pair-tools">
          <Button
            className="secondary"
            disabled={(v.order ?? 0) <= -100000}
            onClick={() => e.style({ order: (v.order ?? 0) - 1 })}
          >
            <ArrowDownToLine />
            {t('Lower', 'ዝቅ አድርግ')}
          </Button>
          <Button
            className="secondary"
            disabled={(v.order ?? 0) >= 100000}
            onClick={() => e.style({ order: (v.order ?? 0) + 1 })}
          >
            <ArrowUpToLine />
            {t('Raise', 'ከፍ አድርግ')}
          </Button>
        </div>
      )}
      {v.group && (
        <small>
          {t('Group', 'ቡድን')} · {v.group.slice(0, 8)}
        </small>
      )}
      {advanced && <code className="entity-id">{e.selected?.id ?? e.joint?.id ?? e.id}</code>}
    </Fold>
  )
}
function SelectionActions({ e }: SectionProps) {
  const { t } = useLang()
  const many = e.ids.length > 1,
    grouped = e.ids.some((k) => entity(e.doc, e.sheet, k)?.group)
  const strokes = e.p.marks.filter((m) => e.ids.includes(m.id))
  const canJoin =
    strokes.length === e.ids.length &&
    strokes.every((m) => m.type === 'line' || (m.type === 'pencil' && !m.closed))
  const joined = e.p.marks.some((m) => m.joinedInto === e.id)
  const merged = e.objects.some((o) => o.compound)
  if (!many && !joined && !grouped && !merged && !canJoin) return null
  return (
    <>
      <div className="selection-actions">
        {many && !grouped && (
          <Button className="secondary" onClick={() => e.group()}>
            <FolderPlus />
            {t('Group', 'አዋህድ')}
          </Button>
        )}
        {grouped && (
          <Button className="secondary" onClick={() => e.group(true)}>
            <GroupIcon />
            {t('Ungroup', 'ቡድን ለይ')}
          </Button>
        )}
        {canJoin && (
          <Button className="secondary" onClick={() => e.join()}>
            <Waypoints />
            {t('Join strokes', 'መስመሮችን አገናኝ')}
          </Button>
        )}
        {joined && (
          <Button className="secondary" onClick={() => e.join(true)}>
            <Scissors />
            {t('Separate strokes', 'መስመሮችን ለይ')}
          </Button>
        )}
        {!merged && e.objects.length > 1 && e.objects.every((o) => o.shape !== 'track') && (
          <Button className="secondary" onClick={() => e.merge()}>
            <Boxes />
            {t('Merge rigid body', 'አንድ ቁስ አድርግ')}
          </Button>
        )}
        {merged && (
          <Button className="secondary" onClick={() => e.merge(true)}>
            <Undo2 />
            {t('Separate bodies', 'ቁሶችን ለይ')}
          </Button>
        )}
      </div>
      {many && e.objects.length > 1 && (
        <Fold label={t('Apply to all', 'ለሁሉም ተግብር')}>
          <div className="fields">
            {(['mass', 'friction', 'bounce'] as const).map((k) => (
              <NumberField
                key={k}
                name={k === 'mass' ? t('Mass') : k === 'friction' ? t('Friction') : t('Restitution')}
                min={k === 'mass' ? 0.1 : 0}
                max={k === 'mass' ? 100 : 1}
                step={0.01}
                unit={k === 'mass' ? 'kg' : ''}
                value={e.objects[0][k]}
                change={(v) =>
                  e.setAssembly({
                    ...e.a!,
                    parts: e.a!.parts.map((o) => (e.objects.includes(o) ? edited(o, k, v) : o)),
                  })
                }
              />
            ))}
          </div>
        </Fold>
      )}
    </>
  )
}
export function Sandbox({
  e,
  advanced,
  frame,
  pad,
  overlay,
  setOverlay,
}: { frame?: Frame; pad: boolean; overlay: Overlay; setOverlay: (v: Overlay) => void } & SectionProps) {
  const { t } = useLang(),
    label = useNodeLabel(e)
  const many = e.ids.length > 1
  const v = entity(e.doc, e.sheet, e.id)
  const world = e.id === WORLD || !e.id || !v
  const m = e.p.marks.find((m) => m.id === e.id)
  const w = waterFor(e.sheet, e.id)
  const locked = e.ids.some(e.locked)
  const props = { e, advanced }
  const i = e.selected && e.a ? e.a.parts.indexOf(e.selected) : -1
  const reading = frame?.b[i]
  const mentions = frame?.overlaps ?? []
  return (
    <div className="sandbox">
      <div className="scene-heading">
        <Button
          className={world ? 'active' : ''}
          title={t('Scene hierarchy', 'ሙከራ · የቁሶች ዝርዝር')}
          onClick={() => e.select([WORLD])}
        >
          {world ? <Globe /> : <Layers />}
          {t('Scene', 'ሙከራ')}
        </Button>
        <small>
          {(e.a?.parts.length ?? 0) + (e.a?.links.length ?? 0) + (e.sheet.waters?.length ?? 0)}
        </small>
        <span>{e.live ? t('Live', 'ቀጥታ') : e.p.assembly ? t('Model', 'ሞዴል') : t('Sketch', 'ስዕል')}</span>
        <Button title={t('Deselect', 'ምርጫን አጥፋ')} onClick={() => e.select([])}>
          <X />
        </Button>
      </div>
      {(world || advanced) && <AddShelf e={e} />}
      <Fold
        key={world ? 'tree' : 'focus'}
        initial={world}
        label={t('Objects & layers', 'ቁሶችና ንብርብሮች')}
        icon={<Layers />}
      >
        <Hierarchy {...props} />
      </Fold>
      {mentions.length > 0 && (
        <div className="sensor-log" role="status">
          {mentions.map(([s, o]) => (
            <span key={s + o}>
              {label(s)} · {label(o)}
            </span>
          ))}
        </div>
      )}
      {world ? (
        <WorldFields {...props} />
      ) : (
        <div key={e.ids.join('|')}>
          <div className="node-line">
            {many ? (
              <strong>
                {e.ids.length} {t('selected', 'ተመርጠዋል')}
              </strong>
            ) : locked ? (
              <strong>{label(e.id)}</strong>
            ) : (
              <RenameField
                value={label(e.id)}
                label={t('Object name', 'የቁስ ስም')}
                change={(name) => e.style({ name })}
              />
            )}
            <Button
              title={v.visible === false ? t('Show object', 'ቁስ አሳይ') : t('Hide object', 'ቁስ ደብቅ')}
              disabled={locked}
              onClick={() => e.style({ visible: v.visible === false })}
            >
              {v.visible === false ? <EyeOff /> : <Eye />}
            </Button>
            <Button
              title={locked ? t('Unlock object', 'ቁስ ክፈት') : t('Lock object', 'ቁስ ቆልፍ')}
              onClick={() => e.style({ locked: !locked })}
            >
              {locked ? <Lock /> : <LockOpen />}
            </Button>
            {e.id !== GROUND && (
              <Button title={t('Duplicate selection', 'ምርጫ ቅዳ')} disabled={locked} onClick={e.copy}>
                <Copy />
              </Button>
            )}
            <Button
              title={t('Delete selection', 'የተመረጠውን አጥፋ')}
              disabled={locked}
              onClick={() => e.remove()}
            >
              <Trash2 />
            </Button>
          </div>
          {locked && (
            <p className="quiet">{t('Unlock the object and its layer to edit.', 'ቁሱንና ንብርብሩን ይክፈቱ።')}</p>
          )}
          {reading && !many && (
            <div className="live-measures">
              <code>x {round(reading.x)}</code>
              <code>y {round(reading.y)} m</code>
              <code>v {round(reading.speed)} m/s</code>
            </div>
          )}
          <fieldset disabled={locked}>
            <SelectionActions {...props} />
            {many ? (
              <LinksFor {...props} />
            ) : e.id === GROUND ? (
              <GroundFields {...props} />
            ) : w ? (
              <WaterFields {...props} w={w} />
            ) : e.joint ? (
              <LinkFields {...props} l={e.joint} />
            ) : e.selected ? (
              <BodyFields {...props} o={e.selected} frame={frame} />
            ) : null}
            {m && pad && !many && <SourceFields {...props} m={m} />}
            <Appearance {...props} />
          </fieldset>
          {e.selected && e.selected.compound && (
            <p>
              {t('Shares one rigid body with', 'አንድ ቁስ ከ')}{' '}
              {e.a?.parts
                .filter((o) => o !== e.selected && o.compound === e.selected?.compound)
                .map((q) => label(keyOf(q)))
                .join(', ')}
            </p>
          )}
        </div>
      )}
      {(e.live || !pad) && (
        <Fold label={t('Overlays')}>
          <DisplayOptions overlay={overlay} set={setOverlay} />
        </Fold>
      )}
    </div>
  )
}
