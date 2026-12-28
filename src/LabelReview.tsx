import { useEffect, useRef, useState } from 'react'
import { ScanText, CircleAlert, Check, X, CircleOff } from 'lucide-react'
import { inkText } from './labelOCR'
import { acceptsLabel, assignLabel, clearReading, labelBounds, type InkUse } from './labelBinding'
import { type Assembly } from './assembly'
import { frozen } from './environment'
import { symbol } from './Board'
import { Button } from './ui'
import { useLang } from './language'

export function LabelReview({
  uses,
  corrections,
  record,
  a,
  select,
  update,
}: {
  uses: InkUse[]
  corrections: Record<number, InkUse | null>
  record: (changes: Record<number, InkUse | null>) => void
  a: Assembly
  select: (id: string) => void
  update: (a: Assembly) => void
}) {
  const { t } = useLang()
  const [open, pick] = useState(-1)
  const [input, set] = useState('')
  const [body, target] = useState('')
  const [error, warn] = useState(false)
  const [direction, setDirection] = useState('')
  const editor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open < 0 || !editor.current) return
    const el = editor.current
    const scroll = el.closest('main')
    // Remeasure if a narrow viewport or the on-screen keyboard changes the available height.
    const reveal = () => {
      if (!scroll) return
      const frame = scroll.getBoundingClientRect()
      const bounds = el.getBoundingClientRect()
      if (bounds.height > frame.height - 12) {
        const field = el.querySelector(':focus')
        if (field) field.scrollIntoView({ block: 'nearest' })
      } else if (bounds.bottom > frame.bottom - 7) scroll.scrollTop += bounds.bottom - frame.bottom + 7
      else if (bounds.top < frame.top + 7) scroll.scrollTop += bounds.top - frame.top - 7
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(el)
    if (scroll) observer.observe(scroll)
    return () => observer.disconnect()
  }, [open])
  const getUse = (i: number) =>
    corrections[i] === null ? { ...uses[i], applied: undefined } : (corrections[i] ?? uses[i])
  const row = getUse(open)
  const status = row?.status
  const unit = row?.label.unit
  const vector = unit === 'N' || unit === 'm/s'
  const candidates = row ? a.parts.filter((o) => !frozen(a, o) && acceptsLabel(o, unit)) : []
  const [min, max] = row ? labelBounds(unit) : [0, 0]
  const notices = {
    locked: t(
      'The nearest object is locked. Choose another target or unlock it in the editor.',
      'በአቅራቢያው ያለው ቁስ ተቆልፏል። ሌላ ቁስ ይምረጡ ወይም መቆለፊያውን ይክፈቱ።',
    ),
    direction: t('Enter a direction before applying this reading.', 'እሴቱን ከመጠቀምዎ በፊት አቅጣጫ ያስገቡ።'),
    estimate: t('This is an estimate. Check it against the sketch.', 'ግምት ነው። ከስዕሉ ጋር ያነጻጽሩ።'),
    supplied: t('Your typed value was kept. Confirm to replace it.', 'የጻፉት እሴት ተጠብቋል። ለመቀየር ያረጋግጡ።'),
    conflict: t(
      'AI and local readings differ. Check the original before applying.',
      'የ AI እና የመሣሪያ ንባብ ይለያያሉ። ስዕሉን ያረጋግጡ።',
    ),
    unassigned: t(
      'No nearby match. Choose a body to use this reading.',
      'በአቅራቢያ ያለ ቁስ አልተገኘም። ቁስ ይምረጡ።',
    ),
    ambiguous: t(
      'The label has more than one possible match. Choose a body.',
      'መለኪያው ለየትኛው ቁስ እንደሆነ ይምረጡ።',
    ),
    range: t('The reading is outside the supported range. Check the units.', 'ንባቡ ከተፈቀደው ክልል ውጭ ነው።'),
  }
  const show = (i: number) => {
    if (i === open) {
      pick(-1)
      return
    }
    const next = getUse(i)
    pick(i)
    setDirection(
      next.axis
        ? String(Number(((Math.atan2(next.axis.y, next.axis.x) * 180) / Math.PI).toFixed(4)))
        : '',
    )
    const id = a.parts.some((o) => o.id === next.id && !frozen(a, o) && acceptsLabel(o, next.label.unit))
      ? next.id!
      : ''
    target(id)
    if (id && a.parts.some((o) => o.id === id)) select(id)
    set(String(next.label.value))
    warn(false)
  }
  const apply = () => {
    const value = Number(input)
    if (!input.trim() || !Number.isFinite(value) || value < min || value > max) {
      warn(true)
      return
    }
    const angle = Number(direction)
    if (vector && (!direction.trim() || !Number.isFinite(angle) || Math.abs(angle) > 360)) {
      warn(true)
      return
    }
    const rad = (angle * Math.PI) / 180
    const axis = vector ? { x: Math.cos(rad), y: Math.sin(rad) } : undefined
    const changed = assignLabel(a, { ...row, id: body, axis, label: { ...row.label, value } })
    if (!changed) {
      warn(true)
      return
    }
    update(changed.scene)
    select(body)
    record({ ...corrections, [open]: changed.use })
    pick(-1)
  }
  return (
    <div className="ocr-panel">
      <div className="ink-readings">
        <ScanText aria-hidden="true" />
        {t('Labels read', 'የተነበቡ መለኪያዎች')}
        {uses.map((_, i) => {
          const use = getUse(i)
          const ignored = corrections[i] === null
          const ix = ignored ? -1 : a.parts.findIndex((o) => o.id === use.id)
          const attention = !ignored && !corrections[i] && use.status !== 'estimate'
          return (
            <button
              key={i}
              type="button"
              aria-expanded={open === i}
              aria-label={
                t('Review label', 'መለኪያ ያረጋግጡ') +
                ' ' +
                (ix >= 0 ? symbol(ix) + ' ' : '') +
                inkText(use.label)
              }
              className={ignored ? 'ignored-reading' : attention ? 'check-reading' : ''}
              onClick={() => show(i)}
            >
              {ignored ? <CircleOff /> : attention ? <CircleAlert /> : corrections[i] ? <Check /> : null}
              {ix >= 0 && <b>{symbol(ix)} </b>}
              {inkText(use.label)}
            </button>
          )
        })}
      </div>
      {row && (
        <div ref={editor} className="reading-config">
          <p>
            {!candidates.length
              ? t(
                  'Add a compatible shape or use the textbook model.',
                  'ተስማሚ ቅርጽ ያክሉ ወይም የመጽሐፍ ሞዴል ይጠቀሙ።',
                )
              : corrections[open] !== undefined
                ? t('Original reading', 'የመጀመሪያ ንባብ') + ' · ' + inkText(uses[open].label)
                : notices[status]}
            {vector && ' ' + t('0° points right. 90° points up.', '0° ወደ ቀኝ፣ 90° ወደ ላይ።')}
          </p>
          <div>
            {!!candidates.length && (
              <>
                <select
                  aria-label={t('Label target', 'የመለኪያ ቁስ')}
                  value={body}
                  onChange={(e) => {
                    target(e.target.value)
                    select(e.target.value)
                    warn(false)
                  }}
                >
                  <option value="">{t('Select body', 'ቁስ ይምረጡ')}</option>
                  {candidates.map((o) => (
                    <option key={o.id} value={o.id}>
                      {symbol(a.parts.indexOf(o))} · {o.name}
                    </option>
                  ))}
                </select>
                <label>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step="any"
                    aria-label={t('Label value', 'የመለኪያ ዋጋ')}
                    value={input}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        apply()
                      }
                    }}
                    onChange={(e) => {
                      warn(false)
                      set(e.target.value)
                    }}
                  />
                  {unit}
                </label>
                {vector && (
                  <label>
                    <input
                      type="number"
                      aria-label={t('Direction in degrees', 'አቅጣጫ በዲግሪ')}
                      placeholder={t('Angle', 'አንግል')}
                      min={-360}
                      max={360}
                      step="any"
                      value={direction}
                      onChange={(e) => {
                        setDirection(e.target.value)
                        warn(false)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          apply()
                        }
                      }}
                    />
                    °
                  </label>
                )}
                <Button
                  title={t('Confirm label', 'መለኪያ አረጋግጥ')}
                  className="primary"
                  disabled={!body}
                  onClick={apply}
                >
                  <Check />
                </Button>
              </>
            )}
            <Button title={t('Close label', 'መለኪያ ዝጋ')} onClick={() => pick(-1)}>
              <X />
            </Button>
          </div>
          {corrections[open] !== null && (
            <button
              type="button"
              className="ignore-reading"
              onClick={() => {
                update(clearReading(a, row))
                record({ ...corrections, [open]: null })
                pick(-1)
              }}
            >
              {t('Ignore this reading', 'ይህን ንባብ አትጠቀም')}
            </button>
          )}
          {error && (
            <p className="error" role="alert">
              {t('Check shape and value', 'ቅርጹንና ዋጋውን ያረጋግጡ')} · {min} – {max} {unit}
              {vector && ' · −360° – 360°'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
