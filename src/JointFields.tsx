import { useState } from 'react'
import { Anchor, Gauge, Link2, Scissors, Unlink } from 'lucide-react'
import { NumberField } from './Builder'
import { Fold } from './Hierarchy'
import { Button, Toggle } from './ui'
import { hinged, joints, modeOf, type Link, type Point } from './assembly'
import { linkLabels, movedAnchor, retarget, jointAdvice } from './connections'
import { explicitAnchors } from './checkpoint'
import { pulleySupports, linkBreak } from './cables'
import { modes } from './environment'
import { round } from './schema'
import { useLang } from './language'
import type { SectionProps } from './WorldFields'

type Props = SectionProps & { l: Link }
function Cut({ e, l }: Props) {
  const { t } = useLang()
  const n = l.segments ?? 1
  const [index, set] = useState(Math.ceil(n / 2))
  const at = Math.min(n, Math.max(1, index))
  const cut = linkBreak(l, e.frame)
  const rope = l.type === 'rope'
  if (cut)
    return (
      <>
        <p className="joint-warning">
          {rope ? t('Open at segment', 'የተቋረጠ ክፍል') + ' ' + cut : t('Connection broken', 'ግንኙነቱ ተቋርጧል')}
        </p>
        <Button
          className="secondary"
          onClick={() =>
            e.updateLink({
              ...l,
              reconnect: (l.reconnect ?? 0) + 1,
              cutAt: undefined,
              initialNodes: undefined,
              breakForce: l.cutAt ? l.breakForce : undefined,
              breakTorque: l.cutAt ? l.breakTorque : undefined,
            })
          }
        >
          <Link2 />
          {t('Reconnect', 'እንደገና አገናኝ')}
        </Button>
        {!l.cutAt && <p>{t('Reconnecting clears the failed break limit.', 'ሲያገናኙ የመቋረጫ ገደቡ ይጠፋል።')}</p>}
      </>
    )
  if (!rope) return null
  return (
    <>
      {n > 1 && (
        <NumberField
          name={t('Cut segment', 'የሚቆረጥ ክፍል')}
          value={at}
          step={1}
          min={1}
          max={n}
          change={(n) => set(Math.round(n))}
        />
      )}
      <Button className="secondary" onClick={() => e.updateLink({ ...l, cutAt: at })}>
        <Scissors />
        {t('Cut rope', 'ገመድ ቁረጥ')}
      </Button>
    </>
  )
}

function Anchors({ e, l, advanced }: Props) {
  const { t } = useLang()
  const a = e.a!
  const pivot = hinged(l.type)
  const { groundA, groundB } = pulleySupports(a, l)
  const offsets = explicitAnchors(a, l)
  function point(name: string, value: Point, change: (p: Point) => void) {
    return (['x', 'y'] as const).map((k) => (
      <NumberField
        key={name + k}
        name={name + ' ' + k.toUpperCase()}
        value={value[k]}
        unit="m"
        min={-200}
        max={200}
        change={(n) => change({ ...value, [k]: n })}
      />
    ))
  }
  const move = (key: Parameters<typeof movedAnchor>[2], p: Point) =>
    e.updateLink(movedAnchor(a, l, key, p, e.frame))
  if (!advanced && l.a && !pivot && l.type !== 'pulley') return null
  return (
    <Fold label={t('Attachment points', 'የግንኙነት ነጥቦች')} initial={!l.a || pivot || l.type === 'pulley'}>
      <div className="fields">
        {(!l.a || pivot) &&
          point(t('Anchor', 'ማሰሪያ'), { x: l.x, y: l.y }, (p) => move(pivot ? 'pin' : 'a', p))}
        {l.type === 'pulley' && (
          <>
            {point(t('Guide A', 'መዘውር A'), groundA, (p) => move('groundA', p))}
            {point(t('Guide B', 'መዘውር B'), groundB, (p) => move('groundB', p))}
          </>
        )}
        {advanced &&
          (['offsetA', 'offsetB'] as const).map((key) =>
            key === 'offsetA' && !l.a
              ? null
              : point(t('Offset', 'ርቀት') + ' ' + key.at(-1), offsets[key] ?? { x: 0, y: 0 }, (p) =>
                  e.updateLink({ ...offsets, [key]: p }),
                ),
          )}
      </div>
      {advanced && (
        <p>
          {t(
            'Anchors use world coordinates. Offsets move with the body. Drag the handles on the drawing to reposition them.',
            'ማሰሪያዎች ከዓለም መነሻ፣ ርቀቶች ከቁሱ መሃል ይለካሉ። ነጥቦቹን ይጎትቱ።',
          )}
        </p>
      )}
    </Fold>
  )
}
export function LinkFields(props: Props) {
  const { e, l, advanced } = props
  const { t } = useLang()
  const a = e.a!,
    parts = a.parts
  const change = (patch: Partial<Link>) => e.updateLink({ ...l, ...patch })
  const labels = linkLabels(t)
  const laws = {
    both: t('Push and pull', 'ይገፋል እና ይጎትታል'),
    extension: t('Extension only', 'ሲለጠጥ ብቻ'),
    compression: t('Compression only', 'ሲጨመቅ ብቻ'),
  }
  const pivot = hinged(l.type),
    angular = pivot && l.type !== 'slider'
  const torsion = l.type === 'torsion',
    spring = l.type === 'spring',
    rope = l.type === 'rope'
  const canLimit = ['spring', 'torsion', 'slider', 'distance', 'pin', 'motor'].includes(l.type)
  const limited = l.lower !== undefined || l.upper !== undefined
  const measured = e.frame?.joints?.find((s) => s.id === l.id)
  const advice = jointAdvice(a, l, t)
  const valid = parts.filter((o) => !['sensor', 'decorative'].includes(modeOf(o)))
  const value = (
    key: keyof Link,
    name: string,
    unit: string,
    min: number,
    max: number,
    initial: number,
    step = 0.1,
  ) => (
    <NumberField
      name={name}
      unit={unit}
      value={typeof l[key] === 'number' ? Number(l[key]) : initial}
      min={min}
      max={max}
      step={step}
      change={(v) => change({ [key]: key === 'coils' ? Math.round(v) : v })}
    />
  )
  const min = angular ? -720 : l.type === 'slider' ? -200 : 0
  const max = angular ? 720 : 200
  const span = angular ? 90 : l.type === 'slider' ? 2 : l.length
  const newEnds = (type: Link['type'], from = l.a, to = l.b) =>
    e.updateLink(retarget(a, l, type, from, to, e.frame))
  return (
    <>
      <Fold initial label={t('Joint', 'ማገናኛ')} icon={<Anchor />}>
        <div className="inline-property">
          <span>{t('Type', 'ዓይነት')}</span>
          <select
            aria-label={t('Joint type', 'የማገናኛ ዓይነት')}
            value={l.type}
            onChange={(ev) => newEnds(ev.target.value as Link['type'])}
          >
            {joints
              .filter((k) => k !== 'pulley' || l.a)
              .map((k) => (
                <option value={k} key={k}>
                  {labels[k]}
                </option>
              ))}
          </select>
        </div>
        <div className="fields">
          <label>
            {t('From', 'ከ')}
            <select
              aria-label={t('From', 'ከ')}
              value={l.a ?? ''}
              onChange={(ev) => newEnds(l.type, ev.target.value || null)}
            >
              {l.type !== 'pulley' && <option value="">{t('World pin', 'ቋሚ ነጥብ')}</option>}
              {valid
                .filter((o) => o.id !== l.b)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t('Attach to', 'ወደ')}
            <select
              aria-label={t('Attach to', 'ወደ')}
              value={l.b}
              onChange={(ev) => newEnds(l.type, l.a, ev.target.value)}
            >
              {valid
                .filter((o) => o.id !== l.a)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {advice && (
          <p className="joint-warning" role="status">
            {advice}
          </p>
        )}
        {measured && (
          <div className="load-meter">
            <Gauge />
            <code>{round(measured.force)} N</code>
            {angular ? (
              <code>{round(measured.torque)} N·m</code>
            ) : (
              <code>{round(measured.travel)} m</code>
            )}
            {spring || torsion || l.stretch ? (
              <code>{round(measured.energy, 3)} J</code>
            ) : angular ? (
              <code>{round((measured.travel * 180) / Math.PI)}°</code>
            ) : null}
          </div>
        )}
        {spring && (
          <label>
            {t('Spring response', 'የስፕሪንግ ተግባር')}
            <select
              aria-label={t('Spring response', 'የስፕሪንግ ተግባር')}
              value={l.law ?? 'both'}
              onChange={(ev) => change({ law: ev.target.value as Link['law'] })}
            >
              {modes.map((k) => (
                <option key={k} value={k}>
                  {laws[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="fields">
          {!pivot &&
            l.type !== 'pulley' &&
            !(limited && l.type === 'distance') &&
            value('length', spring ? t('Rest length', 'የዕረፍት ርዝመት') : t('Length'), 'm', 0.05, 100, 2)}
          {torsion && value('restAngle', t('Rest angle', 'የዕረፍት ማዕዘን'), '°', -720, 720, 0, 1)}
          {l.type === 'pulley' && value('ratio', t('Pulley ratio', 'የመዘውር ሬሾ'), '×', 0.1, 10, 1)}
          {l.type === 'slider' && value('axis', t('Axis angle', 'የዘንግ ማዕዘን'), '°', -360, 360, 0, 1)}
          {(l.type === 'motor' || l.type === 'slider') && (
            <>
              {value(
                'rate',
                t('Target speed', 'የታሰበ ፍጥነት'),
                angular ? 'rad/s' : 'm/s',
                -100,
                100,
                angular ? 2 : 0,
              )}
              {value(
                'drive',
                angular ? t('Motor torque', 'የሞተር ቶርክ') : t('Motor force', 'የሞተር ኃይል'),
                angular ? 'N·m' : 'N',
                0,
                5000,
                angular ? 15 : 0,
              )}
            </>
          )}
          {rope && (
            <>
              <NumberField
                name={t('Segments', 'ክፍሎች')}
                min={1}
                max={16}
                step={1}
                value={l.segments ?? 1}
                change={(v) =>
                  change({
                    segments: Math.round(v),
                    initialNodes: undefined,
                    cutAt: undefined,
                    reconnect: (l.reconnect ?? 0) + 1,
                  })
                }
              />
              {(l.segments ?? 1) > 1 &&
                value('ropeMass', t('Rope mass', 'የገመድ መጠነ ቁስ'), 'kg', 0.001, 10, 0.04, 0.01)}
              {advanced && (
                <NumberField
                  name={t('Max stretch', 'ከፍተኛ መለጠጥ')}
                  min={0}
                  max={100}
                  value={(l.stretch ?? 0) * 100}
                  unit="%"
                  step={1}
                  change={(v) => change({ stretch: v / 100 })}
                />
              )}
            </>
          )}
          {(torsion || spring || (rope && !!l.stretch)) &&
            value('k', t('Stiffness', 'ጥንካሬ'), torsion ? 'N·m/rad' : 'N/m', 1, 500, 30)}
          {(torsion || spring || (rope && advanced)) &&
            value('damping', t('Damping ratio', 'የመቀዛቀዝ ሬሾ'), 'ζ', 0, 1, 0.04, 0.01)}
          {(torsion || spring) &&
            advanced &&
            value('preload', t('Preload', 'ቅድመ ጫና'), torsion ? 'N·m' : 'N', -500, 500, 0)}
          {spring && advanced && value('coils', t('Coils', 'ዙሮች'), '', 2, 32, 8, 1)}
        </div>
        {rope && (
          <p>
            {t(
              'Slack spans cannot push. One span is massless. More spans add a flexible cable. Set maximum stretch above zero for an elastic rope.',
              'የላላ ገመድ አይገፋም። ተጨማሪ ክፍሎች ገመዱ እንዲታጠፍ ያደርጋሉ።',
            )}
          </p>
        )}
        {l.type === 'slider' && (
          <p>
            {t(
              'The slider travels along its local axis. A zero motor force allows free sliding.',
              'ተንሸራታቹ በዘንጉ አቅጣጫ ይንቀሳቀሳል። የሞተር ኃይል ዜሮ ሲሆን ነጻ ነው።',
            )}
          </p>
        )}
        {l.type === 'pulley' && (
          <p>
            {t(
              'Ideal fixed guides keep length A + ratio × length B constant. Keep masses below the guides.',
              'የገመዱ ርዝመት ቋሚ ነው። ቁሶቹ ከመዘውሮች በታች ይቆዩ።',
            )}
          </p>
        )}
        {(spring || torsion) && (
          <p>
            {t(
              'Preload biases the force at rest. Positive values pull or twist clockwise.',
              'ቅድመ ጫና በዕረፍት ላይ ያለውን ኃይል ይቀይራል።',
            )}
          </p>
        )}
        {advanced && l.a && (
          <Toggle
            label={t('Connected bodies collide', 'የተገናኙ ቁሶች ይጋጫሉ')}
            value={l.collide ?? !pivot}
            onChange={(collide) => change({ collide })}
          />
        )}
        {advanced && rope && (l.segments ?? 1) > 1 && (
          <Toggle
            label={t('Rope collisions', 'የገመድ ግጭት')}
            value={l.ropeCollision !== false}
            onChange={(ropeCollision) => change({ ropeCollision })}
          />
        )}
        <Cut {...props} key={l.id} />
      </Fold>
      <Anchors {...props} />
      {advanced && (
        <Fold
          label={t('Limits & breaking', 'ገደብና መቋረጥ')}
          icon={<Unlink />}
          initial={limited || !!l.breakForce || !!l.breakTorque}
        >
          {canLimit && (
            <>
              <Toggle
                label={t('Travel limits', 'የጉዞ ገደብ')}
                value={limited}
                onChange={(on) =>
                  change(
                    on
                      ? { lower: min === 0 ? span * 0.5 : -span, upper: min === 0 ? span * 1.5 : span }
                      : { lower: undefined, upper: undefined },
                  )
                }
              />
              {limited && (
                <div className="fields">
                  {value('lower', t('Minimum', 'ዝቅተኛ'), angular ? '°' : 'm', min, l.upper ?? max, min)}
                  {value(
                    'upper',
                    t('Maximum', 'ከፍተኛ'),
                    angular ? '°' : 'm',
                    Math.max(l.lower ?? min, min === 0 ? 0.05 : min),
                    max,
                    max,
                  )}
                </div>
              )}
            </>
          )}
          <Toggle
            label={t('Break under load', 'በጫና ይቋረጥ')}
            value={l.breakForce !== undefined}
            onChange={(v) => change({ breakForce: v ? 50 : undefined })}
          />
          {l.breakForce !== undefined &&
            value('breakForce', t('Break force', 'የመቋረጫ ኃይል'), 'N', 0.001, 1e7, 50)}
          {pivot && (
            <>
              <Toggle
                label={t('Break under torque', 'በቶርክ ይቋረጥ')}
                value={l.breakTorque !== undefined}
                onChange={(v) => change({ breakTorque: v ? 25 : undefined })}
              />
              {l.breakTorque !== undefined &&
                value('breakTorque', t('Break torque', 'የመቋረጫ ቶርክ'), 'N·m', 0.001, 1e7, 25)}
            </>
          )}
        </Fold>
      )}
    </>
  )
}
