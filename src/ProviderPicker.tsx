import school from '@lobehub/icons-static-svg/icons/mistral-color.svg'
import local from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import club from './hackclub.svg'
import { Cloud, Cpu, PencilLine } from 'lucide-react'
import { useLang } from './language'
import { Button } from './ui'
import { cloudIds, profiles, type Provider } from './providers'
import type { EngineState } from './Connection'
import { hosted } from './runtime'
const logos = { school, club, local }

export function Brand({ id }: { id: Provider }) {
  return <img className={'brandmark brand-' + id} src={logos[id]} alt="" />
}
export function enabled(engine: EngineState, id: Provider) {
  if (id === 'local') return hosted || !!engine.model || engine.installed
  return engine.providers?.[id]?.available ?? (id === 'club' ? engine.student : engine.school)
}
export function cloudDefault(engine: EngineState) {
  return engine.school ? 'school' : 'club'
}
export function ProviderPicker({
  engine,
  provider,
  choose,
  busy,
  without,
  skip,
}: {
  engine: EngineState
  provider: Provider
  choose: (id: Provider) => void
  busy: boolean
  without: boolean
  skip: () => void
}) {
  const { t } = useLang()
  const device = provider === 'local'
  return (
    <>
      <div
        role="group"
        aria-label={t('AI connection', 'የ AI ግንኙነት')}
        className={'seg small provider-picker' + (hosted ? ' web-picker' : '')}
      >
        <Button
          disabled={busy}
          className={!device && !without ? 'chosen' : ''}
          aria-pressed={!device && !without}
          onClick={() => choose(device ? cloudDefault(engine) : provider)}
        >
          {hosted ? <Brand id="club" /> : <Cloud />}
          {hosted ? 'Hack Club AI' : t('Cloud AI', 'የደመና AI')}
        </Button>
        <Button
          disabled={busy}
          className={device && !without ? 'chosen' : ''}
          aria-pressed={device && !without}
          onClick={() => choose('local')}
        >
          <Cpu />
          {t('Local AI', 'የመሣሪያ AI')}
        </Button>
        <Button
          disabled={busy}
          className={without ? 'chosen' : ''}
          aria-pressed={without}
          onClick={skip}
        >
          <PencilLine />
          {hosted ? t('Physics lab', 'የፊዚክስ ሙከራ') : t('Continue without AI', 'ያለ AI ይቀጥሉ')}
        </Button>
      </div>
      {!without && !device && engine.school && (
        <div
          className="cloud-choices group-options"
          role="group"
          aria-label={t('Cloud providers', 'የደመና አቅራቢዎች')}
        >
          {cloudIds
            .filter((id) => enabled(engine, id))
            .map((id) => (
              <Button key={id} disabled={busy} aria-pressed={provider === id} onClick={() => choose(id)}>
                <Brand id={id} /> {profiles[id].name}
              </Button>
            ))}
        </div>
      )}
    </>
  )
}
