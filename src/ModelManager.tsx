import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowDownToLine,
  RotateCw,
  Play,
  Pause,
  Trash2,
  X,
  CircleCheck,
  Download,
  LoaderCircle,
  HardDriveDownload,
  ShieldCheck,
  FileWarning,
} from 'lucide-react'
import { useLang } from './language'
import { Button } from './ui'
import { api, messageFor } from './api'
import type { EngineState } from './Connection'
import { pendingModel, type ModelAction, type ModelState, type ModelError } from './modelState'

export function useInstaller(
  model: ModelState | undefined,
  update: Dispatch<SetStateAction<EngineState>>,
) {
  const [error, warn] = useState(''),
    [pending, requesting] = useState(false)
  const revision = useRef(0)
  const { am } = useLang()
  function publish(value: ModelState) {
    update((s) => ({ ...s, model: value, installed: value.installed }))
  }
  useEffect(() => {
    if (!model || !pendingModel(model.phase)) return
    let gone = false
    let timer = 0
    const read = async () => {
      const id = revision.current
      try {
        const latest: ModelState = await api('model')
        if (!gone && latest.phase && id === revision.current) publish(latest)
      } catch {
        if (!gone) timer = window.setTimeout(read, 2000)
      }
    }
    timer = window.setTimeout(read, 630)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [model])
  async function act(action: ModelAction) {
    if (pending) return
    revision.current++
    requesting(true)
    warn('')
    try {
      const next = await api('model', action === 'remove' ? { action, confirm: true } : { action })
      publish(next)
    } catch (e) {
      warn(messageFor(e, am))
      const next = await api('model').catch(() => undefined)
      if (next?.phase) publish(next)
    } finally {
      revision.current++
      requesting(false)
    }
  }
  return { error, act, pending }
}
const size = (n: number) =>
  n >= 1e9
    ? (n / 1e9).toFixed(2) + ' GB'
    : n >= 1e6
      ? (n / 1e6).toFixed(1) + ' MB'
      : Math.round(n / 1e3) + ' kB'
const time = (s: number) =>
  s >= 3600
    ? Math.floor(s / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min'
    : s >= 60
      ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s'
      : s + ' s'
const messages: Record<ModelError, [string, string]> = {
  network: [
    'Transfer interrupted. Check the connection and resume. Verified files stay here.',
    'ዝውውሩ ተቋርጧል። ኢንተርኔት ሲመለስ ይቀጥሉ።',
  ],
  integrity: [
    'Checksum mismatch. The damaged download was discarded. Retry to get a clean copy.',
    'የፋይሉ ማረጋገጫ አልተዛመደም። እንደገና ይሞክሩ።',
  ],
  storage: [
    'Could not write to Physink. Close other copies of the app and check the folder permissions.',
    'የፋይሉን ፈቃድ ያረጋግጡ፣ ሌሎች የPhysink መስኮቶችን ይዝጉ።',
  ],
  incompatible: [
    'Local AI requires 64-bit Windows on an x64 PC. All other lab tools remain available.',
    'የመሣሪያ AI የ64 ቢት Windows x64 ይፈልጋል። ሌሎች መሣሪያዎች ይሠራሉ።',
  ],
  blocked: [
    'The file source could not be verified. The transfer stopped.',
    'የፋይሉ ምንጭ አልተረጋገጠም። ዝውውሩ ቆሟል።',
  ],
  unsafe: [
    'Unsafe path. Use a regular folder inside Physink. No linked locations are allowed.',
    'በPhysink ውስጥ መደበኛ አቃፊ ይጠቀሙ።',
  ],
  inuse: ['Disconnect local AI before managing its files.', 'ፋይሎችን ከመቀየር በፊት የመሣሪያ AI ያቋርጡ።'],
  incomplete: [
    'The server sent an incomplete or unexpected file. Try resuming.',
    'ፋይሉ አልተሟላም። እንደገና ይቀጥሉ።',
  ],
  space: ['Free some disk space, then try again.', 'በዲስኩ ላይ ቦታ ያስለቅቁና እንደገና ይሞክሩ።'],
}
type Controls = ReturnType<typeof useInstaller>
export function ModelManager({
  value: m,
  actions,
  disabled = false,
}: {
  value: ModelState
  actions: Controls
  disabled?: boolean
}) {
  const { t, am } = useLang()
  const [confirm, ask] = useState(false)
  const { error, act, pending } = actions
  const phases = {
    missing: t('Optional download', 'አማራጭ ማውረጃ'),
    ready: t('Installed', 'ተጭኗል'),
    paused: t('Paused', 'ቆሟል'),
    checking: t('Checking files', 'ፋይሎችን በማየት ላይ'),
    downloading: t('Downloading', 'በማውረድ ላይ'),
    verifying: t('Verifying SHA-256', 'SHA-256 በማረጋገጥ ላይ'),
    installing: t('Installing', 'በመጫን ላይ'),
    testing: t('Testing inference', 'ሞዴል በመፈተሽ ላይ'),
    removing: t('Removing', 'በማስወገድ ላይ'),
    error: t('Needs attention', 'እርምጃ ያስፈልጋል'),
    pausing: t('Pausing', 'በማቆም ላይ'),
    cancelling: t('Cancelling', 'በመሰረዝ ላይ'),
  }
  const file =
    m.file === 'runtime'
      ? 'llama.cpp'
      : m.file === 'projector'
        ? t('Vision projector', 'የምስል ሞዴል')
        : t('Qwen weights', 'የQwen ሞዴል')
  const running = pendingModel(m.phase),
    stopped = ['paused', 'error'].includes(m.phase)
  const failedRemoval = m.phase === 'error' && m.operation === 'remove'
  const transfer = running || stopped
  const verifying = ['verifying', 'checking', 'removing'].includes(m.phase)
  const bytes = verifying ? m.checked : m.received
  const total = verifying ? m.checking : m.total
  const storage = m.remainingDisk !== null && m.remainingDisk < m.diskNeeded
  const problem =
    m.error ??
    (!m.compatible
      ? 'incompatible'
      : storage
        ? 'space'
        : m.remainingDisk === null && !m.installed
          ? 'storage'
          : undefined)
  const label = phases[m.phase]
  const idle = m.installed && !transfer
  const block =
    pending || disabled || !m.compatible || storage || problem === 'unsafe' || m.remainingDisk === null
  const download = Math.max(0, m.total - m.received)
  return (
    <section
      className="model-manager"
      data-phase={m.phase}
      aria-label={t('Local AI files', 'የመሣሪያ AI ፋይሎች')}
    >
      {!idle && !transfer && <h3>{t('Install Qwen on this computer', 'Qwenን በዚህ ኮምፒውተር ላይ ይጫኑ')}</h3>}
      <div className="model-title">
        {idle ? <CircleCheck /> : running ? <LoaderCircle className="spin" /> : <HardDriveDownload />}
        <strong>Qwen3.5 · 2B · Q4_K_M</strong>
        <span role="status">{label}</span>
      </div>
      {!transfer && (
        <>
          <p>
            {t(
              'Offline handwriting, diagrams, scene edits and tutor · Windows x64',
              'ያለ ኢንተርኔት ምስል ለማንበብና ለመማር · Windows x64',
            )}
          </p>
          <div className="model-spec">
            <span>
              <b>{size(idle ? m.fullSize : download)}</b>
              {idle ? t('Full package', 'ጠቅላላ መጠን') : t('Download', 'አውርድ')}
            </span>
            <span>
              <b>8 GB</b>
              {t('RAM suggested', 'የሚመከር RAM')}
            </span>
            <span>
              <b>{size(idle ? m.installSize : m.diskNeeded)}</b>
              {idle ? t('Installed size', 'የተጫነ መጠን') : t('Space needed', 'የሚፈለግ ቦታ')}
            </span>
          </div>
          <p className="model-host">
            {m.compatible ? t('Compatible', 'ተስማሚ') : t('Incompatible', 'ተስማሚ አይደለም')} ·{' '}
            {Math.round(m.ram / 1024 ** 3)} GB RAM
            {m.remainingDisk !== null && ' · ' + size(m.remainingDisk) + ' ' + t('free', 'ነፃ')}
            {m.remainingDisk === null && ' · ' + t('Free space unknown', 'ነፃ ቦታ አልታወቀም')}
          </p>
          <p>
            {idle ? t('Full package', 'ጠቅላላ መጠን') : t('Download size', 'የሚወርድ መጠን')} ·{' '}
            {(idle ? m.fullSize : download).toLocaleString('en-US')} {t('bytes', 'ባይት')} · F16 +
            llama.cpp b13735
          </p>
          <p className="model-source">
            <ShieldCheck />
            <span>
              {idle
                ? t(
                    'Repair downloads only damaged or missing components from Hugging Face and GitHub.',
                    'ጥገና የሚያወርደው የጠፋውንና የተበላሸውን ብቻ ነው።',
                  )
                : t(
                    'From Hugging Face and GitHub. SHA-256 verified before installation. No drawing is sent.',
                    'ከHugging Face እና GitHub ይወርዳል። ሲጫን SHA-256 ይረጋገጣል። ስዕል አይላክም።',
                  )}
            </span>
          </p>
          {m.ram < 7 * 1024 ** 3 && (
            <p className="notice">
              {t(
                'Low memory can make local AI slow. You can use the offline lab at any time.',
                'ትንሽ RAM ሞዴሉን ሊያዘገይ ይችላል። ላቡን ያለ AI መጠቀም ይችላሉ።',
              )}
            </p>
          )}
        </>
      )}
      {m.phase === 'testing' && (
        <>
          <p>
            {t(
              'Starting Qwen and checking a sample response locally. Keep working in the lab.',
              'Qwen በመጀመር ላይ። ሙከራውን ይቀጥሉ።',
            )}
          </p>
          <Button onClick={() => void act('cancel')} disabled={pending}>
            {t('Cancel')}
          </Button>
        </>
      )}
      {idle && m.inference === 'passed' && (
        <p role="status">{t('Local inference check passed.', 'የመሣሪያ ሞዴል ፈተና አልፏል።')}</p>
      )}
      {idle && m.inference === 'failed' && (
        <p role="alert">
          {t(
            'Qwen could not finish its test. Retry the connection or repair the files.',
            'Qwen ፈተናውን አላጠናቀቀም። እንደገና ይሞክሩ።',
          )}
        </p>
      )}
      {transfer && !failedRemoval && m.phase !== 'testing' && (
        <>
          <div className="file-progress">
            <span>{m.file ? file : t('Local AI')}</span>
            {!!total && (
              <code>
                {size(bytes)} / {size(total)}
              </code>
            )}
          </div>
          <progress
            aria-label={label}
            max={total || 1}
            value={total ? Math.min(bytes, total) : undefined}
          />
          <div className="file-progress">
            <span>
              {verifying ? (
                <>
                  <ShieldCheck /> SHA-256
                </>
              ) : m.speed > 0 ? (
                size(m.speed) + '/s'
              ) : (
                label
              )}
            </span>
            {m.eta !== null && <code>≈ {time(m.eta)}</code>}
          </div>
          {running && (
            <p>
              {t(
                'Keep working in the lab. Return here from Settings.',
                'ወደ ላቡ ይሂዱ። ከቅንብሮች ወደዚህ መመለስ ይችላሉ።',
              )}
            </p>
          )}
        </>
      )}
      {(problem || error) && (
        <p className="model-alert" role="alert">
          <FileWarning />
          {error || (problem && messages[problem][am ? 1 : 0])}
        </p>
      )}
      {m.preserved && (
        <p>
          {t(
            'Modified files were preserved in the project folder.',
            'የተቀየሩ ፋይሎች በፕሮጀክቱ አቃፊ ውስጥ ተቀምጠዋል።',
          )}
        </p>
      )}
      {disabled && <p>{t('Disconnect local AI to manage its files.', 'ፋይሎችን ለመቀየር የመሣሪያ AI ያቋርጡ።')}</p>}
      {confirm && !transfer ? (
        <div className="model-confirm">
          <p>
            {t(
              'Remove verified model and runtime files from this computer? Your experiments stay saved.',
              'የተረጋገጡት የሞዴል ፋይሎች ይወገዱ? ሙከራዎችዎ ይቀመጣሉ።',
            )}
          </p>
          <div className="model-actions">
            <Button onClick={() => ask(false)}>{t('Keep files', 'ፋይሎችን አስቀምጥ')}</Button>
            <Button
              className="secondary remove"
              disabled={pending || disabled}
              onClick={() => {
                ask(false)
                void act('remove')
              }}
            >
              <Trash2 />
              {t('Confirm removal', 'ማስወገድን አረጋግጥ')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="model-actions">
          {!transfer && !idle && !m.hasFiles && (
            <Button className="primary" disabled={block} onClick={() => void act('start')}>
              <ArrowDownToLine />
              {t('Download and install', 'አውርድና ጫን')}
            </Button>
          )}
          {!transfer && m.hasFiles && (
            <>
              <Button
                className={idle ? 'secondary' : 'primary'}
                disabled={block}
                onClick={() => void act('repair')}
              >
                <RotateCw />
                {idle ? t('Verify & repair', 'አረጋግጥ እና ጠግን') : t('Download and install', 'አውርድና ጫን')}
              </Button>
              <Button className="remove" disabled={pending || disabled} onClick={() => ask(true)}>
                <Trash2 />
                {t('Uninstall', 'አስወግድ')}
              </Button>
            </>
          )}
          {['checking', 'downloading', 'verifying'].includes(m.phase) && (
            <Button className="secondary" disabled={pending} onClick={() => void act('pause')}>
              <Pause />
              {t('Pause', 'ለጊዜው አቁም')}
            </Button>
          )}
          {stopped && !failedRemoval && (
            <Button className="primary" disabled={block} onClick={() => void act('resume')}>
              {m.phase === 'paused' ? <Play /> : <Download />}
              {m.phase === 'paused' ? t('Resume', 'ቀጥል') : t('Retry download', 'እንደገና አውርድ')}
            </Button>
          )}
          {(stopped || ['checking', 'downloading', 'verifying'].includes(m.phase)) && (
            <Button disabled={pending} onClick={() => void act('cancel')}>
              <X />
              {failedRemoval ? t('Dismiss', 'ዝጋ') : t('Cancel download', 'ማውረድ ሰርዝ')}
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
