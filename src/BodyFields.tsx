import { useState } from 'react'
import { rotationalInertia } from './dynamics'
import { Snowflake, Zap } from 'lucide-react'
import { Anchor, Box, Move, Navigation, ScanLine, SlidersHorizontal } from 'lucide-react'
import { Fold, useNodeLabel } from './Hierarchy'
import { linkLabels } from './connections'
import type { SectionProps } from './WorldFields'
import { keyOf, physicalMark, withAssembly } from './editor'
import { motions, materials, type MotionKind } from './environment'
import {
  bounds,
  aboveGround,
  centroid,
  edited,
  joints,
  modeOf,
  replacePart,
  rotate,
  rotateAround,
  withMode,
  type Part,
  type MaterialKey,
} from './assembly'
import { box } from './outline'
import { rampInfo, tilt } from './inclination'
import type { Frame } from './physics'
import { round } from './schema'
import { Button, Toggle } from './ui'
import { names, NumberField } from './Builder'
import { useLang } from './language'

const captions: Record<MotionKind, [string, string, string, string]> = {
  dynamic: [
    'Dynamic',
    'ተንቀሳቃሽ',
    'Responds to forces, gravity and collisions.',
    'ለኃይል፣ ለስበት እና ለግጭት ምላሽ ይሰጣል።',
  ],
  static: ['Static', 'ቋሚ', 'Stays in place and blocks moving bodies.', 'በቦታው ይቆያል፣ ሌሎችን ያስቆማል።'],
  kinematic: [
    'Kinematic',
    'በተወሰነ ፍጥነት',
    'Moves with the velocity you set and can push dynamic bodies.',
    'ባስገቡት ፍጥነት ይንቀሳቀሳል እና ቁሶችን ይገፋል።',
  ],
  sensor: [
    'Sensor',
    'ዳሳሽ',
    'Reports moving bodies that pass through, without pushing them.',
    'የሚያልፉ ቁሶችን ሳይገፋ ይለያል።',
  ],
  decorative: [
    'Decorative',
    'ለገጽታ ብቻ',
    'Visible in the scene with no physical interactions.',
    'ይታያል፣ በግጭት አይሳተፍም።',
  ],
}
const substances = {
  wood: ['Wood', 'እንጨት'],
  cork: ['Cork', 'የቡሽ ቅርፊት'],
  rubber: ['Rubber', 'ጎማ'],
  ice: ['Ice', 'በረዶ'],
  steel: ['Steel', 'ብረት'],
  glass: ['Glass', 'ብርጭቆ'],
} as const
export function LinksFor({ e, advanced }: SectionProps) {
  const { t } = useLang(),
    label = useNodeLabel(e)
  const ids = e.objects.map((o) => o.id)
  const linked = e.a?.links.filter((l) => ids.includes(l.b) || (l.a && ids.includes(l.a)))
  const titles = linkLabels(t)
  const enabled =
    ids.length <= 2 &&
    e.objects.every((o) => !['sensor', 'decorative'].includes(modeOf(o))) &&
    (e.objects.some((o) => !o.fixed) || ids.length === 2)
  if (!enabled && !linked?.length) return null
  return (
    <Fold
      label={t('Joints', 'ማገናኛዎች')}
      icon={<Anchor />}
      initial={ids.length === 2 || !!linked?.length}
      extra={<small>{linked?.length ?? 0}</small>}
    >
      {linked?.map((l) => (
        <Button key={l.id} className="attached" onClick={() => e.choose(keyOf(l), false, true)}>
          <Anchor />
          {label(keyOf(l))} · {label(keyOf(e.a!.parts.find((o) => o.id === l.b)!))}
        </Button>
      ))}
      {enabled && (
        <>
          <p>
            {ids.length === 1
              ? t(
                  'Connect to a world anchor or Shift-select another body.',
                  'ቋሚ ነጥብ ጋር ያገናኙ ወይም Shift በመጫን ሌላ ቁስ ይምረጡ።',
                )
              : t('Connect the two selected bodies.', 'የተመረጡትን ሁለት ቁሶች ያገናኙ።')}
          </p>
          <div className="quick-connect">
            {joints
              .filter(
                (k) =>
                  (advanced || ['rope', 'rod', 'spring', 'pin'].includes(k)) &&
                  (k !== 'pulley' || ids.length === 2) &&
                  (k === 'rope' || e.objects.some((o) => modeOf(o) === 'dynamic')),
              )
              .map((type) => (
                <Button
                  className="secondary"
                  title={t('Add', 'ጨምር') + ' ' + titles[type].toLowerCase()}
                  key={type}
                  onClick={() => e.attach(type)}
                >
                  + {titles[type]}
                </Button>
              ))}
          </div>
        </>
      )}
    </Fold>
  )
}
function Vertices({ o, e }: { o: Part; e: SectionProps['e'] }) {
  const { t } = useLang()
  const [index, set] = useState(0)
  const i = Math.min(index, o.vertices.length - 1)
  const v = o.vertices[i]
  if (!v) return null
  function change(key: 'x' | 'y', value: number) {
    const list = o.vertices.map((p, n) => (n === i ? { ...p, [key]: value } : p))
    const c = o.shape === 'polygon' ? centroid(list) : { x: 0, y: 0 },
      offset = rotate(c, (o.angle * Math.PI) / 180)
    const vertices = list.map((p) => ({ x: p.x - c.x, y: p.y - c.y }))
    const size = box(vertices)
    const next = {
      ...o,
      x: o.x + offset.x,
      y: o.y + offset.y,
      vertices,
      width: Math.max(0.08, size.width),
      height: Math.max(0.08, size.height),
    }
    const a = replacePart(e.a!, next)
    const proxy = physicalMark(next, a)
    const marks = e.p.marks.map((m) =>
      m.id === o.inkId && !o.inkIds ? { ...m, ...proxy, color: m.color, stroke: m.stroke } : m,
    )
    e.send(withAssembly({ ...e.p, marks }, a))
  }
  return (
    <Fold label={t('Vertices', 'ጫፎች')} icon={<ScanLine />} extra={<small>{o.vertices.length}</small>}>
      <select value={i} onChange={(ev) => set(+ev.target.value)} aria-label={t('Vertex', 'ጫፍ')}>
        {o.vertices.map((_, i) => (
          <option key={i} value={i}>
            {t('Vertex', 'ጫፍ')} {i + 1}
          </option>
        ))}
      </select>
      <div className="fields">
        <NumberField
          name={t('Local X', 'አንጻራዊ X')}
          min={-80}
          max={80}
          value={v.x}
          change={(n) => change('x', n)}
          unit="m"
        />
        <NumberField
          name={t('Local Y', 'አንጻራዊ Y')}
          min={-80}
          max={80}
          value={v.y}
          change={(n) => change('y', n)}
          unit="m"
        />
      </div>
      <p>
        {t(
          'Coordinates are relative to the centroid, recalculated with each edit.',
          'መጋጠሚያዎቹ ከመሃል ይለካሉ።',
        )}
      </p>
    </Fold>
  )
}
function LiveForces({ o, e }: { o: Part; e: SectionProps['e'] }) {
  const { t } = useLang()
  const [x, setX] = useState(2),
    [y, setY] = useState(3)
  return (
    <Fold label={t('Live actions', 'ቀጥታ ቁጥጥር')} initial icon={<Zap />}>
      {modeOf(o) === 'dynamic' && (
        <>
          <div className="fields">
            <NumberField
              name={t('Impulse X', 'ግፊት X')}
              unit="N·s"
              min={-500}
              max={500}
              step={0.1}
              value={x}
              change={setX}
            />
            <NumberField
              name={t('Impulse Y', 'ግፊት Y')}
              unit="N·s"
              min={-500}
              max={500}
              step={0.1}
              value={y}
              change={setY}
            />
          </div>
          <Button className="secondary" onClick={() => e.impulse(o.id, { x, y })} disabled={!x && !y}>
            <Zap />
            {t('Apply impulse', 'ግፊት ስጥ')}
          </Button>
        </>
      )}
      <Button
        className="secondary"
        onClick={() =>
          e.updatePart({ ...withMode(o, o.fixed ? 'dynamic' : 'static'), vx: 0, vy: 0, spin: 0 })
        }
      >
        <Snowflake />
        {o.fixed ? t('Release body', 'ቁስ ልቀቅ') : t('Freeze in place', 'ባለበት አቁም')}
      </Button>
      <p>
        {t('Save the current state as a start to repeat this motion.', 'እንቅስቃሴውን ለመድገም እንደ መነሻ ያስቀምጡ።')}
      </p>
    </Fold>
  )
}
export function BodyFields({ e, o, advanced, frame }: SectionProps & { o: Part; frame?: Frame }) {
  const { t } = useLang()
  const a = e.a!,
    kind = modeOf(o),
    motion = kind === 'dynamic' || kind === 'kinematic',
    solid = motion || kind === 'static'
  const dynamic = kind === 'dynamic'
  function patch(values: Partial<Part>) {
    e.updatePart({ ...o, ...values })
  }
  function field(k: MaterialKey) {
    const [en, am, unit] = names[k],
      [min, max] = bounds[k]
    return (
      <NumberField
        key={k}
        name={k === 'width' && o.shape === 'disk' ? t('Diameter', 'ዲያሜትር') : t(en, am)}
        unit={unit}
        min={min}
        max={max}
        value={o[k]}
        given={o.supplied.includes(k)}
        step={['friction', 'bounce', 'drag'].includes(k) ? 0.01 : 0.1}
        change={(value) => {
          let q = k === 'angle' ? rotateAround(o, value) : edited(o, k, value)
          if (k === 'bounce' || k === 'friction') q = { ...q, material: 'custom' }
          if (['x', 'y', 'angle', 'width', 'height'].includes(k)) q = aboveGround(a, q)
          e.updatePart(q)
        }}
      />
    )
  }
  const slope = rampInfo(o)
  const group = o.compound ? a.parts.filter((x) => x.compound === o.compound) : [o]
  const total = group.reduce((n, x) => n + x.mass, 0)
  const com = (k: 'x' | 'y') =>
    round(group.reduce((sum, x) => sum + ((frame?.b[a.parts.indexOf(x)] ?? x)[k] * x.mass) / total, 0))
  const [, , description, alt] = captions[kind]
  return (
    <>
      <Fold initial label={t('Physics body', 'የቁስ ባህሪያት')} icon={<Box />}>
        <div className="inline-property">
          <span>{t('Body type', 'የቁስ ዓይነት')}</span>
          <select
            value={kind}
            aria-label={t('Body type', 'የቁስ ዓይነት')}
            onChange={(ev) => e.updatePart(withMode(o, ev.target.value as MotionKind))}
          >
            {motions
              .filter((m) => o.shape !== 'track' || !['dynamic', 'kinematic'].includes(m))
              .map((m) => (
                <option key={m} value={m}>
                  {t(captions[m][0], captions[m][1])}
                </option>
              ))}
          </select>
        </div>
        <p>{t(description, alt)}</p>
        {solid && (
          <div className="inline-property">
            <span>{t('Material', 'ቁስ ዓይነት')}</span>
            <select
              value={o.material ?? 'custom'}
              aria-label={t('Material', 'ቁስ ዓይነት')}
              onChange={(ev) => {
                const material = ev.target.value as keyof typeof materials | 'custom'
                patch({ material, ...(material === 'custom' ? {} : materials[material]) })
              }}
            >
              <option value="custom">{t('Custom')}</option>
              {Object.entries(substances).map(([k, [en, am]]) => (
                <option key={k} value={k}>
                  {t(en, am)}
                </option>
              ))}
            </select>
          </div>
        )}
        {solid && (
          <div className="fields">
            {dynamic && field('mass')}
            {dynamic && (advanced || !!e.sheet.waters?.length) && (
              <NumberField
                name={t('Density', 'እፍጋት')}
                value={o.density ?? 1000}
                min={10}
                max={30000}
                step={10}
                unit="kg/m³"
                change={(density) => patch({ density, material: 'custom' })}
              />
            )}
            {field('friction')}
            {field('bounce')}
            {motion && (
              <>
                {field('vx')}
                {field('vy')}
              </>
            )}
            {slope && (
              <NumberField
                name={t('Inclination', 'ዝንባሌ')}
                value={slope.angle}
                min={1}
                max={85}
                unit="°"
                step={1}
                change={(angle) => e.setAssembly(tilt(a, o.id, angle, true))}
              />
            )}
          </div>
        )}
        {dynamic && !!e.sheet.waters?.length && (
          <p>
            {t('Mass stays fixed. Density sets volume for buoyancy.', 'መጠነ ቁስ አይቀየርም። እፍጋት ይዘትን ይወስናል።')}
          </p>
        )}
        {kind === 'sensor' && (
          <div className="overlaps">
            {frame?.overlaps
              ?.filter(([s]) => s === o.id)
              .map(([, id]) => (
                <code key={id}>{a.parts.find((q) => q.id === id)?.name}</code>
              ))}
            {!frame?.overlaps?.some(([s]) => s === o.id) && (
              <small>{t('No overlap', 'የተደራረበ ቁስ የለም')}</small>
            )}
          </div>
        )}
      </Fold>
      {e.live && solid && o.shape !== 'track' && !o.compound && <LiveForces o={o} e={e} />}
      <Fold initial={advanced} label={t('Transform', 'አቀማመጥ')} icon={<Move />}>
        <div className="fields">
          {field('x')}
          {field('y')}
          {field('width')}
          {o.shape !== 'disk' && field('height')}
          {field('angle')}
          <NumberField
            name={t('Scale by', 'መጠን ቀይር')}
            value={1}
            unit="×"
            min={0.05}
            max={12}
            change={(n) => {
              let next = edited(o, 'width', o.width * n)
              if (o.shape !== 'disk') next = edited(next, 'height', o.height * n)
              e.updatePart(aboveGround(a, next))
            }}
          />
          {advanced && (
            <>
              <NumberField
                name={t('Pivot X', 'መዞሪያ X')}
                min={-80}
                max={80}
                value={o.pivotX ?? 0}
                unit="m"
                change={(pivotX) => patch({ pivotX })}
              />
              <NumberField
                name={t('Pivot Y', 'መዞሪያ Y')}
                min={-80}
                max={80}
                value={o.pivotY ?? 0}
                unit="m"
                change={(pivotY) => patch({ pivotY })}
              />
            </>
          )}
        </div>
        {solid && o.shape !== 'track' && (
          <div className="inline-property">
            <span>{t('Center of mass', 'የመጠነ ቁስ ማዕከል')}</span>
            <code>
              ({com('x')}, {com('y')}) m
            </code>
          </div>
        )}
        {advanced && (
          <p>
            {t(
              'Coordinates set the start pose. The pivot is the local point kept still when rotating here.',
              'መጋጠሚያዎቹ የመነሻ ቦታን ይወስናሉ። ማዕዘን ሲቀየር መዞሪያው አይንቀሳቀስም።',
            )}
          </p>
        )}
      </Fold>
      {motion && (
        <Fold
          label={dynamic ? t('Forces & rotation', 'ኃይልና ዙረት') : t('Rotation', 'ዙረት')}
          icon={<Navigation />}
        >
          <div className="fields">
            {dynamic && (
              <>
                {field('fx')}
                {field('fy')}
                {field('drag')}
              </>
            )}
            {field('spin')}
            {advanced && dynamic && (
              <>
                <NumberField
                  name={t('Torque', 'ቶርክ')}
                  value={o.torque ?? 0}
                  min={-500}
                  max={500}
                  unit="N·m"
                  change={(torque) => patch({ torque })}
                />
                <NumberField
                  name={t('Linear damping', 'የመስመር ተቃውሞ')}
                  value={o.linearDamping ?? 0}
                  min={0}
                  max={50}
                  unit="s⁻¹"
                  change={(linearDamping) => patch({ linearDamping })}
                />
                <NumberField
                  name={t('Inertia', 'የዙረት ኢነርሽያ')}
                  value={rotationalInertia(o)}
                  min={0.00001}
                  max={1e6}
                  unit="kg·m²"
                  step={0.01}
                  change={(inertia) => patch({ inertia })}
                />
                <NumberField
                  name={t('Spin drag', 'የዙረት ተቃውሞ')}
                  value={o.spinDrag ?? 0}
                  min={0}
                  max={50}
                  unit="s⁻¹"
                  change={(spinDrag) => patch({ spinDrag })}
                />
                <NumberField
                  name={t('Gravity scale', 'የስበት ምጥጥን')}
                  value={o.gravityScale ?? 1}
                  min={-3}
                  max={5}
                  unit="×"
                  change={(gravityScale) => patch({ gravityScale })}
                />
              </>
            )}
          </div>
          {advanced && dynamic && (
            <>
              {o.inertia !== undefined && (
                <Button className="secondary" onClick={() => patch({ inertia: undefined })}>
                  {t('Use shape inertia', 'የቅርጹን ኢነርሽያ ተጠቀም')}
                </Button>
              )}
              <Toggle
                label={t('Allow grabbing', 'መያዝ ፍቀድ')}
                value={o.grabbable !== false}
                onChange={(grabbable) => patch({ grabbable })}
              />
              <Toggle
                label={t('Interact with water', 'ከውሃ ጋር ይገናኝ')}
                value={o.fluid !== false}
                onChange={(fluid) => patch({ fluid })}
              />
            </>
          )}
          {dynamic && (
            <Toggle
              label={t('Lock rotation', 'ዙረትን ቆልፍ')}
              value={!!o.fixedRotation}
              onChange={(fixedRotation) => patch({ fixedRotation })}
            />
          )}
        </Fold>
      )}
      <LinksFor e={e} advanced={advanced} />
      {advanced && (solid || kind === 'sensor') && (
        <Fold label={t('Collision filters', 'የግጭት ማጣሪያ')} icon={<SlidersHorizontal />}>
          <div className="inline-property">
            <span>{t('Collision shape', 'የግጭት ቅርጽ')}</span>
            <select
              aria-label={t('Collision shape', 'የግጭት ቅርጽ')}
              value={o.collisionShape ?? 'outline'}
              onChange={(ev) => patch({ collisionShape: ev.target.value as Part['collisionShape'] })}
            >
              <option value="outline">{t('Outline', 'የቅርጽ ዳር')}</option>
              <option value="box">{t('Bounding box', 'አራት ማዕዘን')}</option>
              <option value="disk">{t('Inscribed disc', 'ውስጣዊ ክብ')}</option>
              {kind !== 'sensor' && <option value="none">{t('No contacts', 'ግጭት የለም')}</option>}
            </select>
          </div>
          <NumberField
            name={t('Category', 'ምድብ')}
            min={1}
            max={8}
            step={1}
            value={(o.collisionGroup ?? 0) + 1}
            change={(n) => patch({ collisionGroup: Math.round(n) - 1 })}
          />
          <p>{t('Collide with categories', 'ከእነዚህ ምድቦች ጋር ይጋጭ')}</p>
          <div className="masks">
            {Array.from({ length: 8 }, (_, i) => (
              <Button
                className={(o.collisionMask ?? 255) & (1 << i) ? 'active' : ''}
                aria-pressed={!!((o.collisionMask ?? 255) & (1 << i))}
                key={i}
                onClick={() => patch({ collisionMask: (o.collisionMask ?? 255) ^ (1 << i) })}
              >
                {i + 1}
              </Button>
            ))}
          </div>
        </Fold>
      )}
      {advanced && !!o.vertices.length && <Vertices e={e} o={o} />}
    </>
  )
}
