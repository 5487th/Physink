import { Grid2X2, Move, Orbit, Trash2, Waves, Droplets, ArrowDownToLine, GlassWater } from 'lucide-react'
import { NumberField } from './Builder'
import { Fold } from './Hierarchy'
import { Button, Toggle } from './ui'

import { surface, wallsOf, frozen, type Water, type Ground, type Walls } from './environment'
import { waterPatch } from './editor'
import { worlds, round } from './schema'
import { useLang } from './language'
import type { Editor } from './useEditor'
export type SectionProps = { e: Editor; advanced: boolean }
export function WorldFields({ e, advanced }: SectionProps) {
  const { t } = useLang()
  const { sheet: s, p } = e,
    w = wallsOf(s)
  const gravity = (g: number) =>
    e.send({ ...p, p: { ...p.p, g }, explicit: [...new Set([...p.explicit, 'g' as const])] })
  const adjust = (values: Partial<Walls>) => e.world({ walls: { ...w, ...values } })
  const ground = surface(s)
  return (
    <>
      <Fold initial icon={<Orbit />} label={t('Environment', 'አካባቢ')}>
        <div className="fields">
          <label>
            {t('Preset', 'አካባቢ')}
            <select
              value={Object.entries(worlds).find(([, v]) => v === p.p.g)?.[0] ?? ''}
              aria-label={t('Gravity preset', 'የስበት ምርጫ')}
              onChange={(ev) => gravity(worlds[ev.target.value as keyof typeof worlds])}
            >
              <option value="" disabled>
                {t('Custom')}
              </option>
              {Object.keys(worlds).map((id) => (
                <option key={id} value={id}>
                  {t(id)}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            name={t('Gravity')}
            min={0}
            max={30}
            value={p.p.g}
            change={gravity}
            unit="m/s²"
            step={0.01}
          />
        </div>
        {ground.deleted ? (
          <Button
            className="secondary big"
            onClick={() =>
              e.world({
                floor: true,
                ground: { ...ground, deleted: false, visible: true, locked: false },
              })
            }
          >
            {t('Restore ground', 'መሬትን መልስ')}
          </Button>
        ) : (
          <Toggle
            label={t('Collidable ground', 'የሚያስቆም መሬት')}
            disabled={frozen(s, ground)}
            value={s.floor}
            onChange={(floor) => e.world({ floor })}
          />
        )}
        <Toggle
          label={t('World boundaries', 'የሙከራ ድንበሮች')}
          value={w.enabled}
          onChange={(enabled) => adjust({ enabled })}
        />
        {w.enabled && (
          <div className="fields">
            <NumberField
              name={t('Center X', 'መሃል X')}
              min={-200}
              max={200}
              value={w.x}
              change={(x) => adjust({ x })}
              unit="m"
            />
            <NumberField
              name={t('Bottom Y', 'ታች Y')}
              min={-200}
              max={200}
              value={w.y}
              change={(y) => adjust({ y })}
              unit="m"
            />
            <NumberField
              name={t('Width', 'ስፋት')}
              min={0.08}
              max={400}
              value={w.width}
              change={(width) => adjust({ width })}
              unit="m"
            />
            <NumberField
              name={t('Height', 'ቁመት')}
              min={0.08}
              max={400}
              value={w.height}
              change={(height) => adjust({ height })}
              unit="m"
            />
          </div>
        )}
      </Fold>
      <Fold initial={advanced} label={t('Canvas guides', 'የስዕል መመሪያዎች')} icon={<Grid2X2 />}>
        <Toggle
          label={t('Coordinate axes', 'መጋጠሚያ ዘንጎች')}
          value={!!s.axes}
          onChange={(axes) => e.world({ axes })}
        />
        <Toggle
          label={t('Metric rulers', 'የሜትር መለኪያ')}
          value={!!s.ruler}
          onChange={(ruler) => e.world({ ruler })}
        />
        <Toggle
          label={t('Gravity indicator', 'የስበት አቅጣጫ')}
          value={!!s.gravityArrow}
          onChange={(gravityArrow) => e.world({ gravityArrow })}
        />
        <small>1 m = {round(s.pixelsPerMeter)} px · +y ↑</small>
      </Fold>
      {e.a && (
        <Fold initial={advanced} label={t('Recording', 'ቀረጻ')}>
          <div className="fields">
            <NumberField
              name={t('Duration', 'ቆይታ')}
              min={1}
              max={20}
              step={1}
              unit="s"
              value={e.a.duration}
              change={(duration) => e.setAssembly({ ...e.a!, duration: Math.round(duration) })}
            />
          </div>
          <p>
            {t(
              'Live stores the last 20 seconds of measurements. Exit Live to record a repeatable run.',
              'ቀጥታ ሙከራው የመጨረሻዎቹን 20 ሰከንዶች ይይዛል።',
            )}
          </p>
        </Fold>
      )}
    </>
  )
}
export function GroundFields({ e }: SectionProps) {
  const { t } = useLang()
  const f = surface(e.sheet)
  const set = (v: Partial<Ground>) => e.world({ ground: { ...f, ...v } })
  return (
    <Fold initial icon={<Move />} label={t('Collision surface', 'የግጭት ወለል')}>
      <Toggle
        label={t('Enabled', 'ነቅቷል')}
        value={e.sheet.floor}
        onChange={(floor) => e.world({ floor })}
      />
      <Toggle
        label={t('Infinite width', 'ወሰን የሌለው ስፋት')}
        value={!!f.infinite}
        onChange={(infinite) => set({ infinite })}
      />
      <div className="fields">
        {!f.infinite && (
          <NumberField
            name={t('Center X', 'መሃል X')}
            min={-200}
            max={200}
            value={f.x}
            change={(x) => set({ x })}
            unit="m"
          />
        )}
        <NumberField
          name={t('Ground Y', 'መሬት Y')}
          min={-200}
          max={200}
          value={f.y}
          change={(y) => set({ y })}
          unit="m"
        />
        {!f.infinite && (
          <NumberField
            name={t('Width', 'ስፋት')}
            min={0.08}
            max={400}
            value={f.width}
            change={(width) => set({ width })}
            unit="m"
          />
        )}
        <NumberField
          name={t('Friction')}
          min={0}
          max={1}
          step={0.01}
          value={f.friction}
          change={(friction) => set({ friction })}
          unit="μ"
        />
        <NumberField
          name={t('Restitution')}
          min={0}
          max={1}
          step={0.01}
          value={f.bounce}
          change={(bounce) => set({ bounce })}
          unit="e"
        />
      </div>
      <p>
        {t(
          'Drag the top edge with Select. Pull either handle to set a finite width.',
          'የላይኛው መስመር የግጭት ወሰን ነው። በመምረጫው ያንቀሳቅሱ። ስፋቱን ለመቀየር ጫፉን ይጎትቱ።',
        )}
      </p>
      <Button className="secondary big" onClick={() => e.add('platform')}>
        {t('Add platform', 'መድረክ ጨምር')}
      </Button>
      <Button className="big remove-obj" onClick={() => e.remove()}>
        <Trash2 />
        {t('Delete ground', 'መሬትን አጥፋ')}
      </Button>
    </Fold>
  )
}
export function WaterFields({ e, w, advanced }: SectionProps & { w: Water }) {
  const { t } = useLang()
  const change = (patch: Partial<Water>, group = false) =>
    e.world(waterPatch(e.sheet, w.id, patch), group)
  return (
    <>
      <Fold initial icon={<Waves />} label={t('Fluid region', 'የፈሳሽ ክልል')}>
        <div className="inline-property">
          <span>{t('Water model', 'የውሃ ሞዴል')}</span>
          <select
            aria-label={t('Water model', 'የውሃ ሞዴል')}
            value={w.model ?? 'bath'}
            onChange={(ev) => change({ model: ev.target.value as Water['model'] })}
          >
            <option value="particles">{t('Moving water', 'የሚንቀሳቀስ ውሃ')}</option>
            <option value="bath">{t('Still water', 'የረጋ ውሃ')}</option>
          </select>
        </div>
        {w.model === 'particles' && (
          <>
            {e.live ? (
              <div className="water-actions">
                <Button title={t('Pour', 'አፍስስ')} onClick={() => e.disturb(w.id, 'pour')}>
                  <GlassWater />
                  {t('Pour', 'አፍስስ')}
                </Button>
                <Button title={t('Splash', 'ርጭ')} onClick={() => e.disturb(w.id, 'splash')}>
                  <Droplets />
                  {t('Splash', 'ርጭ')}
                </Button>
                <Button title={t('Drain', 'አፍሳሽ')} onClick={() => e.disturb(w.id, 'drain')}>
                  <ArrowDownToLine />
                  {t('Drain', 'አፍሳሽ')}
                </Button>
              </div>
            ) : (
              <p>
                {t(
                  'Turn on Live to pour and splash. Draw another tank with W.',
                  'ለማፍሰስና ለመርጨት ቀጥታ ሙከራን ይክፈቱ።',
                )}
              </p>
            )}
            <Toggle
              label={t('Solid tank walls', 'ጠንካራ የገንዳ ግድግዳ')}
              value={w.tank !== false}
              onChange={(tank) => change({ tank })}
            />
            <Toggle
              label={t('Particle view', 'ቅንጣቶችን አሳይ')}
              value={!!w.dots}
              onChange={(dots) => change({ dots })}
            />
            <div className="inline-property">
              <span>{t('Resolution', 'ጥራት')}</span>
              <select
                aria-label={t('Water resolution', 'የውሃ ጥራት')}
                value={w.quality ?? 'standard'}
                onChange={(ev) => change({ quality: ev.target.value as Water['quality'] })}
              >
                <option value="eco">{t('Fast', 'ፈጣን')}</option>
                <option value="standard">{t('Balanced', 'መደበኛ')}</option>
                <option value="fine">{t('Detailed', 'ዝርዝር')}</option>
              </select>
            </div>
            {e.frame?.fluids
              ?.filter((q) => q.id === w.id)
              .map((q) => (
                <div key={q.id} className="load-meter" data-count={q.values.length / 4}>
                  <Waves />
                  <code>
                    {q.values.length / 4} {t('particles', 'ቅንጣቶች')}
                  </code>
                  <code>{round(((q.values.length / 4) * q.step ** 2 * Math.sqrt(3)) / 2, 2)} m²</code>
                </div>
              ))}
          </>
        )}
        <label className="level">
          <span>
            {t('Fill level', 'የውሃ መጠን')} <code>{round(w.fill * 100, 0)}%</code>
          </span>
          <input
            type="range"
            aria-label={t('Fill level', 'የውሃ መጠን')}
            min={0}
            max={100}
            value={round(w.fill * 100, 0)}
            onChange={(ev) => change({ fill: +ev.target.value / 100 }, true)}
          />
        </label>
        <div className="fields">
          <NumberField
            name={t('Fluid density', 'የፈሳሽ እፍጋት')}
            value={w.density}
            change={(density) => change({ density })}
            min={1}
            max={20000}
            unit="kg/m³"
            step={10}
          />
          <NumberField
            name={t('Fluid drag', 'የፈሳሽ ተቃውሞ')}
            value={w.drag}
            change={(drag) => change({ drag })}
            min={0}
            max={50}
            unit="s⁻¹"
          />
          <NumberField
            name={t('Flow X', 'ፍሰት X')}
            value={w.flowX}
            change={(flowX) => change({ flowX })}
            min={-30}
            max={30}
            unit="m/s"
          />
          <NumberField
            name={t('Flow Y', 'ፍሰት Y')}
            value={w.flowY}
            change={(flowY) => change({ flowY })}
            min={-30}
            max={30}
            unit="m/s"
          />
        </div>
        <p>
          {t(
            'Try wood and steel in the same water. The submerged volume determines the upward force.',
            'እንጨትና ብረት በአንድ ውሃ ውስጥ ይሞክሩ። የሰመጠው መጠን የማንሳት ኃይሉን ይወስናል።',
          )}
        </p>
        {advanced && <code>Fᵦ = ρ V g · {round(w.y + w.fill * w.height)} m</code>}
      </Fold>
      {w.model === 'particles' && (
        <Fold label={t('Flow & viscosity', 'ፍሰት እና ውፍረት')} icon={<Droplets />} initial={advanced}>
          <div className="fields">
            <NumberField
              name={t('Viscosity', 'የፈሳሽ ውፍረት')}
              value={w.viscosity ?? 1.35}
              change={(viscosity) => change({ viscosity })}
              min={0}
              max={8}
              step={0.05}
              unit="×"
            />
            <NumberField
              name={t('Emitter', 'ውሃ መግቢያ')}
              value={w.emit ?? 0}
              change={(emit) => change({ emit })}
              min={0}
              max={200}
              unit="m²/s"
            />
            <NumberField
              name={t('Drain rate', 'የመውጫ ፍጥነት')}
              value={w.drain ?? 0}
              change={(drain) => change({ drain })}
              min={0}
              max={200}
              unit="m²/s"
            />
            <NumberField
              name={t('Spout X', 'መግቢያ X')}
              value={(w.spout ?? 0.5) * 100}
              change={(v) => change({ spout: v / 100 })}
              min={0}
              max={100}
              step={1}
              unit="%"
            />
            <NumberField
              name={t('Drain X', 'መውጫ X')}
              value={(w.outlet ?? 0.5) * 100}
              change={(v) => change({ outlet: v / 100 })}
              min={0}
              max={100}
              step={1}
              unit="%"
            />
            <NumberField
              name={t('Jet X', 'የመግቢያ ፍጥነት X')}
              value={w.jetX ?? 0}
              change={(jetX) => change({ jetX })}
              min={-30}
              max={30}
              unit="m/s"
            />
            <NumberField
              name={t('Jet Y', 'የመግቢያ ፍጥነት Y')}
              value={w.jetY ?? -1.5}
              change={(jetY) => change({ jetY })}
              min={-30}
              max={30}
              unit="m/s"
            />
          </div>
          <p>
            {t(
              'Water moves in a 2D slice. Flow rates measure area per second. Changing fill, size or resolution reseeds this fluid. The emitter stops at the particle budget.',
              'ውሃው በሁለት አቅጣጫ ይንቀሳቀሳል። ፍሰቱ በሰከንድ በስፋት ይለካል። መጠንና ጥራት ሲቀየሩ ውሃው እንደገና ይጀምራል።',
            )}
          </p>
        </Fold>
      )}
      <Fold initial label={t('Transform', 'አቀማመጥ')} icon={<Move />}>
        <div className="fields">
          <NumberField
            name={t('Center X', 'መሃል X')}
            min={-200}
            max={200}
            value={w.x}
            change={(x) => change({ x })}
            unit="m"
          />
          <NumberField
            name={t('Bottom Y', 'ታች Y')}
            min={-200}
            max={200}
            value={w.y}
            change={(y) => change({ y })}
            unit="m"
          />
          <NumberField
            name={t('Width', 'ስፋት')}
            min={0.08}
            max={400}
            value={w.width}
            change={(width) => change({ width })}
            unit="m"
          />
          <NumberField
            name={t('Height', 'ቁመት')}
            min={0.08}
            max={400}
            value={w.height}
            change={(height) => change({ height })}
            unit="m"
          />
        </div>
      </Fold>
    </>
  )
}
