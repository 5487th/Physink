import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Download,
  ArrowLeftRight,
  Check,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ScanEye,
  MessageSquareText,
  ShieldCheck,
  ExternalLink,
  PencilLine,
  Unplug,
  WifiOff,
} from 'lucide-react'
import { motion } from 'motion/react'
import { hosted } from './runtime'
import { siteOrigin, type PcPort } from './pcLink'
import type { Provider } from './api'
import { profiles, type Availability, type ModelCapabilities, type Remote } from './providers'
import { Brand, cloudDefault, enabled, ProviderPicker } from './ProviderPicker'
export { providerName } from './providers'
import { ModelManager, type useInstaller } from './ModelManager'
import type { ModelState } from './modelState'
import { Button, Logo, Switches, PendulumArt, type Preferences } from './ui'
import { useLang } from './language'

export type EngineState = {
  ready: boolean
  installed: boolean
  model?: ModelState
  busy?: boolean
  school?: boolean
  schoolReady?: boolean
  student?: boolean
  clubReady?: boolean
  remoteModel?: string
  remoteProvider?: Remote
  capabilities?: ModelCapabilities
  providers?: Availability
}
export type ConnectionProps = {
  engine: EngineState
  manager: ReturnType<typeof useInstaller>
  provider: Provider
  active: boolean
  preview: boolean
  available: boolean
  checking: boolean
  select: (p: Provider) => void
  connect: (model: string, key?: string, test?: boolean, port?: PcPort) => void
  backend: string
  retry: () => void
  done: () => void
  disconnect: (changeTo?: Provider) => void
  busy: boolean
  error: string
  cancel: () => void
}
export function Privacy({ provider }: { provider: Provider }) {
  const { t } = useLang()
  if (provider === 'club')
    return (
      <>
        {t(
          'Online AI sends submitted sketches, labels, descriptions, scene details, selections, measurements, recent commands and questions to Hack Club AI, OpenRouter and the model provider. They may log requests. Omit personal details.',
          'በኢንተርኔት ስዕል፣ ቁሶች፣ ምርጫ፣ ትእዛዝ፣ ጥያቄ፣ ውይይትና መለኪያዎች ለHack Club AI፣ OpenRouter እና ለሞዴሉ አቅራቢ ይላካሉ። ሊመዘገቡ ይችላሉ። የግል መረጃ አይጠቀሙ።',
        )}
      </>
    )
  if (provider === 'school')
    return (
      <>
        {t(
          'Requires internet. Simulate sends your sketch, labels and description to Mistral. Commands and Tutor share scene details, selections, recent requests and measurements. Free mode may retain or train on data. Only use approved, non-personal content.',
          'ኢንተርኔት ያስፈልጋል። ስዕል፣ ምርጫ፣ ትእዛዝ፣ ጥያቄና መለኪያዎች ለ Mistral ይላካሉ። ውሂቡ ለሥልጠና ሊውል ይችላል። የግል መረጃ አይጠቀሙ።',
        )}
      </>
    )
  return (
    <>
      {t(
        hosted
          ? 'The Windows app processes sketches and questions on this PC. Closing the approval window disconnects this tab. The link expires after 15 idle minutes.'
          : 'Your sketches and questions stay on this computer. The model unloads after 15 idle minutes. Disconnecting stops local AI for all tabs.',
        hosted
          ? 'ስዕሎችና ጥያቄዎች በዚህ ኮምፒውተር ላይ ይሰራሉ። መስኮቱ ሲዘጋ ወይም ከ15 ደቂቃ ዕረፍት በኋላ ግንኙነቱ ይቋረጣል።'
          : 'ስዕሎችና ጥያቄዎች እዚህ መሣሪያ ላይ ይቆያሉ። ከ15 ደቂቃ ዕረፍት በኋላ AI ይቋረጣል። ማቋረጥ ሁሉንም ገጾች ይነካል።',
      )}
    </>
  )
}
function QwenOnPC({
  connect,
  cancel,
  busy,
  error,
}: Pick<ConnectionProps, 'connect' | 'cancel' | 'busy' | 'error'>) {
  const { t } = useLang()
  const [port, setPort] = useState<PcPort>(4317)
  const source =
    'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/'
  return (
    <section className="qwen-download">
      <div className="engine-summary">
        <Brand id="local" />
        <div className="grow">
          <strong>Qwen3.5 · 2B · Q4_K_M</strong>
          <small>{t('Runs on this PC · No API key', 'በዚህ ኮምፒውተር ላይ · ያለ ቁልፍ')}</small>
        </div>
      </div>
      <div className="pc-connect">
        <p>
          {t(
              'Run Start Physink.bat on this PC, then click Connect below. Choose “Allow this tab” and keep the approval window open.',
            'በዚህ ኮምፒውተር Start Physink.bat ይክፈቱ። በአዲሱ መስኮት “ለዚህ ገጽ ፍቀድ” ይምረጡና ክፍት ያድርጉት።',
          )}
        </p>
        {location.origin !== siteOrigin ? (
          <a className="btn big primary" href={siteOrigin} target="_blank" rel="noopener noreferrer">
            {t('Open physink.vercel.app to connect', 'ለማገናኘት physink.vercel.app ይክፈቱ')}
            <ExternalLink />
          </a>
        ) : busy ? (
          <Button className="secondary big" aria-label={t('Cancel')} onClick={cancel}>
            <LoaderCircle className="spin" />
            {t('Connecting to this PC…', 'ከኮምፒውተሩ ጋር በመገናኘት ላይ…')} · {t('Cancel')}
          </Button>
        ) : (
          <Button
            className="primary big"
            onClick={() => connect(profiles.local.models[0].id, undefined, false, port)}
          >
            <Cpu />
            {t('Connect to this PC', 'ከዚህ ኮምፒውተር ጋር አገናኝ')}
          </Button>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
      <details className="pc-setup">
        <summary>{t('Setup and downloads', 'ዝግጅትና ማውረድ')}</summary>
        <label>
          {t('Windows app port', 'የመተግበሪያው ፖርት')}
          <select
            disabled={busy}
            value={port}
            onChange={(e) => setPort(e.target.value === '4319' ? 4319 : 4317)}
          >
            <option value="4317">4317 · {t('Default', 'መደበኛ')}</option>
            <option value="4319">4319</option>
          </select>
        </label>
        <a className="btn big secondary" download="Physink Lite.zip" href="/downloads/physink-lite.zip">
          <Download /> {t('Download Physink for Windows', 'Physink ለWindows ያውርዱ')}
        </a>
        <ol>
          <li>
            {t(
              'Extract the ZIP. With Node.js 24 or newer installed, open Start Physink.bat.',
              'የZIP ፋይሉን ይክፈቱ። Node.js 24 ወይም በላይ ይጠቀሙና Start Physink.bat ያስጀምሩ።',
            )}
          </li>
          <li>
            {t(
              'Choose Local AI → Download and install. Physink verifies Qwen and runs it on your computer.',
              'የመሣሪያ AI ይምረጡና ያውርዱ። Physink ሞዴሉን አረጋግጦ ያስጀምራል።',
            )}
          </li>
        </ol>
        <p>
          {t(
            'New installs need a 1.98 GB download. Updating an older copy? Close the launcher and copy the new dist folder into your existing Physink folder. Keep your models and tools folders.',
            'ለአዲስ ጭነት 1.98 GB ያውርዱ። ለማዘመን የቀድሞውን መተግበሪያ ይዝጉና አዲሱን dist አቃፊ ወደ Physink ይቅዱ። models እና tools አቃፊዎችን ያቆዩ።',
          )}
        </p>
        <details>
          <summary>{t('Download Qwen files directly', 'የQwen ፋይሎችን በቀጥታ ያውርዱ')}</summary>
          <a href={source + 'Qwen3.5-2B-Q4_K_M.gguf?download=true'} rel="noreferrer">
            Qwen3.5 · GGUF (1.28 GB)
          </a>
          <a href={source + 'mmproj-F16.gguf?download=true'} rel="noreferrer">
            {t('Vision projector', 'የምስል ሞዴል')} · F16 (668 MB)
          </a>
          <p>
            {t(
              'For manual setup, place both files in the local models folder. Choose Local AI to install the remaining runtime.',
              'ሁለቱን ፋይሎች በmodels አቃፊ ያስቀምጡ። የመሣሪያ AI ይምረጡ።',
            )}
          </p>
        </details>
      </details>
    </section>
  )
}

function PersonalKey({
  input,
  disabled,
  submit,
  clear,
}: {
  input: React.RefObject<HTMLInputElement | null>
  disabled: boolean
  submit: () => void
  clear: () => void
}) {
  const { t } = useLang()
  const [revealed, show] = useState(false)
  useEffect(() => {
    const hide = () => show(false)
    window.addEventListener('blur', hide)
    const id = revealed ? window.setTimeout(hide, 8000) : undefined
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('blur', hide)
    }
  }, [revealed])
  useEffect(() => {
    if (disabled) show(false)
  }, [disabled])
  return (
    <div
      className="key-section"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false)
      }}
    >
      <div className="key-label">
        <label htmlFor="club-key">{t('Hack Club AI key', 'የHack Club AI ቁልፍ')}</label>
        <a href="https://ai.hackclub.com/" target="_blank" rel="noreferrer noopener">
          {t('Get a key', 'ቁልፍ ያግኙ')} <ExternalLink />
        </a>
      </div>
      <div className="key-input">
        <KeyRound aria-hidden />
        <input
          id="club-key"
          ref={input}
          onInput={clear}
          type={revealed ? 'text' : 'password'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          maxLength={240}
          placeholder={t('Enter your personal key', 'የራስዎን ቁልፍ ያስገቡ')}
          aria-describedby="key-help"
        />
        <Button
          disabled={disabled}
          title={revealed ? t('Hide key', 'ቁልፉን ደብቅ') : t('Show key', 'ቁልፉን አሳይ')}
          onClick={() => show(!revealed)}
        >
          {revealed ? <EyeOff /> : <Eye />}
        </Button>
      </div>
      <div id="key-help">
        {t('Free for eligible teens. Use your own key.', 'ለብቁ ወጣቶች ነፃ ነው። የራስዎን ቁልፍ ብቻ ይጠቀሙ።')}{' '}
        <a
          href="https://docs.ai.hackclub.com/guide/rules.html"
          target="_blank"
          rel="noreferrer noopener"
        >
          {t('Rules & limits', 'መመሪያዎች')}
        </a>
      </div>
    </div>
  )
}
export function Connection({
  engine,
  manager,
  provider,
  active,
  preview,
  select,
  connect,
  disconnect,
  available,
  checking,
  busy,
  error,
  cancel,
  skip,
  draw,
  backend,
  retry,
  done,
}: ConnectionProps & { skip?: () => void; draw?: () => void }) {
  const { t } = useLang()
  const input = useRef<HTMLInputElement>(null)
  const [invalid, setInvalid] = useState(false)
  const [without, setWithout] = useState(hosted && !!skip && !active)
  const [selection, pick] = useState<{ provider: Provider; id: string }>()
  const [changing, change] = useState<string>()
  const local = provider === 'local'
  const personal = provider === 'club'
  const pair = hosted && local && !active
  const profile = profiles[provider]
  const models = (!local && engine.providers?.[provider]?.models) || profile.models
  const selected =
    models.find(
      (m) =>
        m.id ===
        (active && !local
          ? (changing ?? engine.remoteModel)
          : selection?.provider === provider
            ? selection.id
            : ''),
    ) ?? models[0]
  const vision =
    active && !local && !changing ? (engine.capabilities?.vision ?? selected?.vision) : selected?.vision
  useEffect(() => {
    change(undefined)
  }, [active, engine.remoteModel, provider])
  const authorized = enabled(engine, provider)
  const needsFiles = local && engine.model && (!engine.installed || engine.model.phase !== 'ready')
  const background = engine.model && !['missing', 'ready'].includes(engine.model.phase)
  const canConnect = available && authorized && !!selected && (!local || engine.installed) && !needsFiles
  const offline = !checking && !available
  const state = offline
    ? t('Offline', 'ከመስመር ውጭ')
    : active
      ? t('Connected', 'ተገናኝቷል')
      : !authorized
        ? profile.access === 'managed'
          ? t('Not configured', 'አልተዘጋጀም')
          : t('Unavailable', 'አይገኝም')
        : needsFiles
          ? t('Setup', 'ዝግጅት')
          : local
            ? t('Installed', 'ተጭኗል')
            : t('Available', 'ዝግጁ')
  function choose(next: Provider) {
    if (input.current) input.current.value = ''
    setInvalid(false)
    setWithout(false)
    select(next)
  }
  function submit(test = false) {
    if (busy || !canConnect || active) return
    const key = input.current?.value.trim()
    if (input.current) input.current.value = ''
    if (personal && !key) {
      setInvalid(true)
      input.current?.focus()
      return
    }
    setInvalid(false)
    connect(selected.id, key, test)
  }
  return (
    <div className={'connection ' + (skip ? 'landing' : 'preferences')}>
      {!active && (
        <ProviderPicker
          engine={engine}
          provider={provider}
          choose={choose}
          busy={busy}
          without={without}
          skip={() => {
            if (input.current) input.current.value = ''
            select(provider)
            setInvalid(false)
            setWithout(true)
          }}
        />
      )}
      {!without && !pair && offline && (
        <div className="backend-alert" role="status">
          <WifiOff />
          <div>
            {backend ||
              t(
                'This device reports no internet connection. Local AI and the physics lab can still work.',
                'ኢንተርኔት የለም። የመሣሪያ AI እና ሙከራው ይሰራሉ።',
              )}
            {backend && !hosted && (
              <small>
                {t(
                  'Run Start Physink.bat in your Physink folder. Keep the launcher open and retry.',
                  'Start Physink.bat ያስጀምሩና ድጋሚ ይሞክሩ።',
                )}
              </small>
            )}
          </div>
          <Button className="secondary" onClick={retry}>
            <RefreshCw />
            {t('Retry', 'ድገም')}
          </Button>
        </div>
      )}
      {pair && !without ? (
        <QwenOnPC connect={connect} cancel={cancel} busy={busy} error={error} />
      ) : checking && !without ? (
        <div role="status" className="engine-summary">
          <LoaderCircle className="spin" />
          {t('Checking available engines…', 'የሚገኙ ሞተሮችን በማየት ላይ…')}
        </div>
      ) : without ? (
        <div className="enginecard">
          <div className="cpu">
            <PencilLine />
          </div>
          <div className="grow">
            <strong>{t('Physics lab', 'የፊዚክስ ሙከራ ቤት')}</strong>
            <small>
              {t(
                'Draw shapes, attach ropes and springs, then click Simulate. Explore motion with live measurements, graphs and equations.',
                'ቅርጾችን ይሳሉ፣ ገመድና ስፕሪንግ ይጨምሩ። ስዕል መለየትና ሙከራ ያለ ኢንተርኔት ይሰራሉ።',
              )}
            </small>
          </div>
        </div>
      ) : (
        <>
          <div className="engine-summary">
            <Brand id={provider} />
            <div className="grow">
              <strong>{profile.name}</strong>
              <small>
                {active ? (local ? selected?.name : engine.remoteModel) : t(...profile.description)}
              </small>
            </div>
            <span role="status" className={'badge' + (authorized && !offline ? ' ok' : '')}>
              {active && !offline ? <Check /> : <i />}
              {state}
            </span>
          </div>
          {!needsFiles && authorized && (
            <div className="engine-model">
              <label>
                {t('Model', 'ሞዴል')}
                <select
                  aria-label={t('Model', 'ሞዴል')}
                  value={selected?.id ?? ''}
                  disabled={!available || busy || (active && !changing) || !authorized || !models.length}
                  onChange={(event) => {
                    if (active) {
                      change(event.target.value)
                      return
                    }
                    pick({ provider, id: event.target.value })
                    select(provider)
                  }}
                >
                  {models.length ? (
                    models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))
                  ) : (
                    <option value="">{t('No models available', 'ሞዴል አይገኝም')}</option>
                  )}
                </select>
              </label>
              <div className="model-facts">
                {vision ? <ScanEye /> : <MessageSquareText />}
                {!selected
                  ? t('Vision unavailable', 'ምስል አይገኝም')
                  : vision
                    ? t('Vision + text', 'ምስልና ጽሑፍ')
                    : t('Text only', 'ጽሑፍ ብቻ')}
                <small>
                  {local
                    ? t('Offline · No key', 'ያለ ኢንተርኔትና ቁልፍ')
                    : personal
                      ? t('Free · Personal key', 'ነፃ · የግል ቁልፍ')
                      : t('Free mode · Managed key', 'ነፃ · የትምህርት ቤት ቁልፍ')}
                </small>
              </div>
            </div>
          )}
          {!authorized && !backend && (
            <div className="access-reason" role="status">
              {models.length > 0 && !local && (
                <strong>
                  {models.map((m) => m.name).join(' · ')}
                  {models.every((m) => m.vision) && ' · ' + t('Vision + text', 'ምስልና ጽሑፍ')}
                  {provider === 'school' && ' · ' + t('Free mode', 'ነፃ')}
                </strong>
              )}
              {local
                ? t('Local installation is disabled in this edition.', 'በዚህ እትም መጫን አይቻልም።')
                : t(
                    'This connection is unavailable. You can still draw and simulate.',
                    'ግንኙነቱ አይገኝም። ስዕልና ሙከራ መቀጠል ይችላሉ።',
                  )}
            </div>
          )}
          {local && engine.model?.inference === 'failed' && (
            <p role="alert" className="error">
              {t(
                'Local inference check failed. Retry the connection or repair Qwen below.',
                'የመሣሪያ ሞዴል ፈተና አልተሳካም።',
              )}
            </p>
          )}
          {local && !active && engine.model?.inference === 'passed' && (
            <p role="status" className="egress">
              {t('Local inference verified. Ready to connect.', 'ሞዴሉ ተፈትኗል። ለማገናኘት ዝግጁ ነው።')}
            </p>
          )}
          {needsFiles && engine.model && !backend && (
            <ModelManager
              actions={manager}
              value={engine.model}
              disabled={
                (!!engine.ready && !engine.model.warmed && engine.model.phase !== 'testing') || busy
              }
            />
          )}
          {personal && authorized && !active && (
            <PersonalKey
              input={input}
              disabled={busy || !canConnect}
              submit={() => submit()}
              clear={() => setInvalid(false)}
            />
          )}
          {authorized && !offline && !needsFiles && (
            <details className="engine-privacy">
              <summary>
                <ShieldCheck />
                {personal
                  ? t('Tab only · 15 min idle timeout · Data sharing', 'ለዚህ ገጽ ብቻ · 15 ደቂቃ · የውሂብ አጠቃቀም')
                  : local
                    ? t('Local privacy', 'የግል መረጃ ጥበቃ')
                    : t('School data sharing and costs', 'የውሂብ አጠቃቀምና ክፍያ')}
              </summary>
              <p>
                <Privacy provider={provider} />
              </p>
            </details>
          )}
          {authorized && !offline && !local && !active && (
            <div className="egress">
              {vision
                ? t('Simulate sends your sketch and text to ', 'ስዕልና ጽሑፍ ይላካሉ ወደ ')
                : t('Only text and traced shapes go to ', 'ጽሑፍና ቅርጾች ብቻ ይላካሉ ወደ ')}
              {personal ? 'Hack Club, OpenRouter & Qwen' : profile.name}.
              {hosted &&
                ' ' +
                  t(
                    'Your key passes through Physink’s secure server and expires here after 15 minutes of inactivity.',
                    'ቁልፉ በPhysink አገልጋይ በኩል ያልፋል። ከ15 ደቂቃ ዕረፍት በኋላ ይቋረጣል።',
                  )}
            </div>
          )}
          {(invalid || error) && (
            <p className="error" role="alert">
              {invalid
                ? t('Enter your personal key or continue without AI.', 'ቁልፍ ያስገቡ ወይም ያለ AI ይቀጥሉ።')
                : error}
            </p>
          )}
          {busy ? (
            <Button className="big secondary" aria-label={t('Cancel')} onClick={cancel}>
              <LoaderCircle className="spin" />
              {t('Checking connection…', 'ግንኙነት በመፈተሽ ላይ')} · {t('Cancel')}
            </Button>
          ) : active ? (
            <>
              <div className="connection-actions">
                <Button
                  className="secondary big"
                  onClick={() => disconnect(local ? cloudDefault(engine) : provider)}
                >
                  <ArrowLeftRight />
                  {t('Switch provider', 'አቅራቢ ቀይር')}
                </Button>
                {models.length > 1 && (
                  <Button
                    className={changing ? 'primary big' : 'secondary big'}
                    disabled={!available || (!!changing && changing === engine.remoteModel)}
                    onClick={() =>
                      changing ? connect(changing, undefined, true) : change(engine.remoteModel)
                    }
                  >
                    {changing ? t('Use model', 'ሞዴል ተጠቀም') : t('Change model', 'ሞዴል ቀይር')}
                  </Button>
                )}
                <Button className="secondary big" onClick={() => disconnect()}>
                  <Unplug />
                  {t('Disconnect')}
                </Button>
              </div>
              <p className="switch-hint">
                {preview
                  ? t(
                      'Connection test passed. Choose Use this engine to enable it for your project.',
                      'ግንኙነት ተረጋግጧል። ሞተሩን ለመጠቀም ያረጋግጡ።',
                    )
                  : t(
                      'Switching ends this session and keeps your project open.',
                      'ግንኙነቱን መቀየር የአሁኑን ግንኙነት ያቋርጣል። ስዕሉ ክፍት ሆኖ ይቆያል።',
                    )}
              </p>
              {changing && (
                <Button className="secondary big" onClick={() => change(undefined)}>
                  {t('Cancel')}
                </Button>
              )}
              {!changing && (
                <Button className="big primary" onClick={done}>
                  {preview
                    ? t('Use this engine', 'ይህን ሞተር ተጠቀም')
                    : skip
                      ? t('Continue to studio', 'ወደ ሙከራ ይቀጥሉ')
                      : t('Done', 'ጨርስ')}
                  <ArrowRight />
                </Button>
              )}
            </>
          ) : (
            !needsFiles &&
            authorized && (
              <div className="connection-actions">
                <Button className="secondary big" onClick={() => submit(true)} disabled={!canConnect}>
                  {t('Test connection', 'ግንኙነት ፈትሽ')}
                </Button>
                <Button className="primary big" onClick={() => submit()} disabled={!canConnect}>
                  {skip ? t('Connect and continue', 'ያገናኙ እና ይቀጥሉ') : t('Connect')}
                  <ArrowRight />
                </Button>
              </div>
            )
          )}
        </>
      )}
      {skip && !busy && !active && (
        <div className="lab-entry">
          {draw && (
            <Button className={'big ' + (without ? 'primary' : 'secondary')} onClick={draw}>
              <PencilLine />
              {t('Start drawing', 'መሳል ጀምር')}
            </Button>
          )}
          <Button className="secondary big" onClick={skip}>
            {hosted ? t('Explore examples', 'ምሳሌዎችን ይመልከቱ') : t('Explore without AI')}
          </Button>
        </div>
      )}
      {without && !skip && (
        <Button className="primary big" onClick={done}>
          {t('Return to studio', 'ወደ ሙከራ ተመለስ')}
          <ArrowRight />
        </Button>
      )}
      {engine.model &&
        !backend &&
        (!needsFiles || without) &&
        (!skip || background || (local && engine.installed)) && (
          <details className="manage-local" key={String(!!background)} open={!!background}>
            <summary>
              <Cpu />
              {t('Manage local models', 'የመሣሪያ ሞዴል አስተዳድር')}
              <span>{engine.installed ? t('Installed', 'ተጭኗል') : 'Qwen3.5'}</span>
            </summary>
            <ModelManager
              value={engine.model}
              actions={manager}
              disabled={
                (!!engine.ready && !engine.model.warmed && engine.model.phase !== 'testing') || busy
              }
            />
          </details>
        )}
    </div>
  )
}

export function Welcome({
  prefs,
  set,
  skip,
  draw,
  ...connection
}: ConnectionProps & {
  prefs: Preferences
  set: (p: Preferences) => void
  skip: () => void
  draw: () => void
}) {
  const { t } = useLang()
  return (
    <div className="welcome">
      <header>
        <Logo />
        <div className="flex gap-1">
          <Switches prefs={prefs} set={set} />
        </div>
      </header>
      <motion.main
        initial={prefs.lite ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <section className="illustration">
          <div className="gridpaper" />
          <PendulumArt />
          <div className="hero-copy">
            <div className="eyebrow">
              <span /> {t('Interactive physics lab', 'የፊዚክስ ሙከራ ቤት')}
            </div>
            <h1>
              {t('Draw it. Simulate it.', 'ይሳሉ። ያስመስሉ።')}
              <br />
              <em>{t('Understand it.', 'ይረዱ።')}</em>
            </h1>
          </div>
        </section>
        <section className="setup">
          <div className="setup-inner">
            <h2>
              {hosted
                ? t('Start an experiment', 'ሙከራ ይጀምሩ')
                : t('Choose your AI engine', 'የ AI ሞተርዎን ይምረጡ')}
            </h2>
            <Connection {...connection} skip={skip} draw={draw} />
          </div>
        </section>
      </motion.main>
      <footer>
        <span>AIGen Hackathon 2026</span>
        {location.port === '4319' && (
          <span>
            {t(
              'Local port 4319 · Earlier projects stay on 4317. Use JSON export and import to move a copy.',
              'ቀዳሚ ሙከራዎች በ4317 ይቆያሉ። ቅጂ ለማዘዋወር JSON ይጠቀሙ።',
            )}
          </span>
        )}
        <span>
          {t('Ethiopia', 'ኢትዮጵያ')} <b className="flag" />
        </span>
      </footer>
    </div>
  )
}
