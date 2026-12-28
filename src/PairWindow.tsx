import { useEffect, useRef, useState } from 'react'
import { Check, Cpu, LoaderCircle, ShieldCheck, Unplug } from 'lucide-react'
import { api, messageFor } from './api'
import { translate } from './language'
import { isPcOperation, pcOrigin, pcStatus, siteOrigin } from './pcLink'
import { Button, Logo } from './ui'
import { hosted } from './runtime'

export const pairingWindow =
  !hosted &&
  [pcOrigin(4317), pcOrigin(4319)].includes(location.origin) &&
  new URLSearchParams(location.search).get('physink-link') === '1'
type Phase = 'waiting' | 'prompt' | 'starting' | 'connected' | 'ended'
const idleLimit = 15 * 60 * 1000

// This code runs on the loopback origin only. No CORS exception, model
// management, cloud credentials or user-selected URL is exposed to the site.
export function PairWindow() {
  const [phase, setPhase] = useState<Phase>('waiting')
  const [am, language] = useState(false)
  const [issue, setIssue] = useState('')
  const t = translate(am)
  const allow = useRef<() => void>(() => {})
  const end = useRef<() => void>(() => window.close())
  const focus = useRef<() => void>(() => {})
  useEffect(() => {
    document.title = 'Physink · Local Qwen'
    const parent: Window | null = window.opener
    const id = location.hash.slice(1)
    if (!parent || !/^[0-9a-f-]{36}$/.test(id) || window.self !== window.top) {
      setPhase('ended')
      return
    }
    let channel: MessagePort | undefined
    let approved = false,
      closed = false,
      starting = false,
      am = false
    let lastUse = 0
    const tasks = new Map<string, AbortController>()
    const expired = () => Date.now() - lastUse >= idleLimit && !tasks.size
    function finish(reason = '', dismiss = true) {
      if (closed) return
      closed = true
      approved = false
      for (const job of tasks.values()) job.abort()
      tasks.clear()
      channel?.postMessage({ type: 'closed', reason })
      channel?.close()
      if (dismiss) {
        setIssue(reason)
        setPhase('ended')
        if (!reason) window.close()
      }
    }
    const leave = () => finish('', false)
    const check = window.setInterval(() => {
      if (parent.closed || (approved && expired())) finish()
    }, 1500)
    const handshakeLimit = window.setTimeout(() => {
      if (!channel) finish('Open this window from Local AI at physink.vercel.app.')
    }, 8500)
    end.current = () => finish()
    focus.current = () => parent.focus()
    async function receive({ data }: MessageEvent) {
      if (closed || !channel || !data) return
      if (data.type === 'close') return finish()
      if (!approved || typeof data.key !== 'string' || data.key.length !== 36) return
      const { key, op } = data
      if (data.type === 'cancel') {
        tasks.get(key)?.abort()
        return
      }
      if (data.type !== 'request' || tasks.has(key) || (op !== 'status' && !isPcOperation(op))) return
      if (expired()) return finish()
      if (tasks.size >= 2) {
        channel.postMessage({
          type: 'result',
          key,
          error: translate(am)('Qwen is busy. Try again shortly.', 'ትንሽ ቆይተው ደግመው ይሞክሩ።'),
        })
        return
      }
      const task = new AbortController()
      const progress = (count: number) => channel?.postMessage({ type: 'progress', key, count })
      tasks.set(key, task)
      if (op !== 'status') lastUse = Date.now()
      try {
        const answer = await api(
          op,
          op === 'status' ? undefined : data.data,
          task.signal,
          'local',
          op === 'status' ? undefined : progress,
        )
        if (task.signal.aborted) return
        if (op === 'status' && (answer.app !== 'Physink' || !answer.ready)) return finish()
        channel.postMessage({ type: 'result', key, result: op === 'status' ? pcStatus(true) : answer })
      } catch (error) {
        if (task.signal.aborted) return
        if (
          op === 'status' ||
          (error instanceof Error && 'status' in error && [0, 503].includes(Number(error.status)))
        ) {
          return finish()
        }
        channel.postMessage({ type: 'result', key, error: messageFor(error, am) })
      } finally {
        tasks.delete(key)
        if (op !== 'status') lastUse = Date.now()
      }
    }
    function attach(event: MessageEvent) {
      if (
        channel ||
        closed ||
        event.origin !== siteOrigin ||
        event.source !== parent ||
        event.data?.type !== 'physink:pair' ||
        event.data?.id !== id ||
        event.ports.length !== 1
      )
        return
      channel = event.ports[0]
      window.removeEventListener('message', attach)
      history.replaceState(null, '', location.pathname + location.search)
      am = event.data.am === true
      document.documentElement.lang = am ? 'am' : 'en'
      language(am)
      channel.onmessage = receive
      channel.onmessageerror = () => finish()
      setPhase('prompt')
    }
    allow.current = async () => {
      if (closed || !channel || starting || approved) return
      starting = true
      setPhase('starting')
      const task = new AbortController()
      tasks.set('start', task)
      const t = translate(am)
      try {
        const state = await api('status', undefined, task.signal)
        if (state.app !== 'Physink' || state.engineVersion !== 3)
          throw Error(
            t('Start the updated Windows app and try again.', 'የተዘመነውን Physink ይክፈቱና ደግመው ይሞክሩ።'),
          )
        if (!state.installed)
          throw Error(
            t(
              'In the Windows app, choose Local AI → Download and install. Then try again.',
              'በWindows መተግበሪያ የመሣሪያ AI ይምረጡና ሞዴሉን ይጫኑ።',
            ),
          )
        const result = state.ready ? state : await api('connect', {}, task.signal)
        if (!result.ready) throw Error(t('Qwen did not start. Check the Windows app.', 'Qwen አልተነሳም።'))
        if (closed || parent.closed) return finish()
        approved = true
        lastUse = Date.now()
        setPhase('connected')
        channel.postMessage({ type: 'connected' })
        parent.focus()
      } catch (error) {
        if (!closed) finish(messageFor(error, am))
      } finally {
        tasks.delete('start')
      }
    }
    window.addEventListener('message', attach)
    window.addEventListener('pagehide', leave)
    parent.postMessage({ type: 'physink:hello', id }, siteOrigin)
    return () => {
      window.removeEventListener('message', attach)
      window.removeEventListener('pagehide', leave)
      clearInterval(check)
      clearTimeout(handshakeLimit)
      leave()
    }
  }, [])
  const live = phase === 'connected'
  return (
    <main className="pair-window">
      <Logo />
      <section>
        <div className="pair-title">
          <Cpu /> Qwen3.5 · 2B
        </div>
        <h1 aria-live="polite">
          {phase === 'waiting'
            ? t('Checking the site…', 'ገጹን በመፈተሽ ላይ…')
            : phase === 'prompt'
              ? t('Allow this tab to use Qwen?', 'ይህ ገጽ Qwen እንዲጠቀም ይፈቅዳሉ?')
              : phase === 'starting'
                ? t('Starting Qwen…', 'Qwen በመክፈት ላይ…')
                : live
                  ? t('Connected to this PC', 'ከዚህ ኮምፒውተር ጋር ተገናኝቷል')
                  : t('No active connection', 'ግንኙነት የለም')}
        </h1>
        {phase === 'ended' ? (
          <p>
            {issue ||
              t(
                'Choose Local AI on the Physink website to reconnect.',
                'ለማገናኘት በPhysink ገጽ የመሣሪያ AI ይምረጡ።',
              )}
          </p>
        ) : (
          <>
            {phase !== 'waiting' && (
              <strong>
                <ShieldCheck /> physink.vercel.app
              </strong>
            )}
            <p>
              {live
                ? t(
                    'Leave this window open while you use the website. Close it to disconnect. The connection expires after 15 minutes of inactivity.',
                    'ገጹን ሲጠቀሙ ይህን መስኮት ክፍት ያድርጉ። ሲዘጋ ወይም ከ15 ደቂቃ ዕረፍት በኋላ ግንኙነቱ ይቋረጣል።',
                  )
                : phase === 'starting'
                  ? t(
                      'The first load can take a minute. Keep this window open.',
                      'ሞዴሉ እስኪጫን መስኮቱን ክፍት ያድርጉ።',
                    )
                  : t(
                      'Qwen can read sketches, answer questions and suggest edits on this PC. Results return to the requesting tab. Leave this window open while connected.',
                      'Qwen ስዕሎችን ያነባል፣ ጥያቄዎችን ይመልሳል እንዲሁም ለውጦችን ይጠቁማል። መልሱ ወደ ገጹ ይመለሳል። ይህን መስኮት ክፍት ያድርጉ።',
                    )}
            </p>
          </>
        )}
        <div className="pair-actions">
          {phase === 'prompt' && (
            <Button className="primary big" onClick={() => allow.current()}>
              <Check />
              {t('Allow this tab', 'ለዚህ ገጽ ፍቀድ')}
            </Button>
          )}
          {live && (
            <Button className="primary big" onClick={() => focus.current()}>
              {t('Return to Physink', 'ወደ Physink ተመለስ')}
            </Button>
          )}
          <Button
            className="secondary big"
            onClick={() => (phase === 'ended' ? window.close() : end.current())}
          >
            {live ? (
              <>
                <Unplug />
                {t('Disconnect')}
              </>
            ) : phase === 'ended' ? (
              t('Close')
            ) : (
              <>
                {phase === 'starting' && <LoaderCircle className="spin" />}
                {t('Cancel')}
              </>
            )}
          </Button>
        </div>
      </section>
    </main>
  )
}
