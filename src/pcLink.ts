// The site never receives a network capability for the machine. Each connection
// is an in-memory MessagePort to a single, user-approved Physink window.
import { translate } from './language'
export const siteOrigin = 'https://physink.vercel.app'
export type PcPort = 4317 | 4319
export const pcOrigin = (port: PcPort) => 'http://127.0.0.1:' + (port === 4319 ? 4319 : 4317)
export const pcOperations = ['interpret', 'edit', 'tutor'] as const
export type PcOperation = (typeof pcOperations)[number]
export const isPcOperation = (op: unknown): op is PcOperation =>
  pcOperations.some((allowed) => op === allowed)
export const pcStatus = (ready: boolean) => ({
  app: 'Physink',
  engineVersion: 3,
  ready,
  installed: ready,
})

type Waiting = {
  finish: (value?: unknown, error?: Error) => void
  progress?: (characters: number) => void
}
type Link = {
  request: (
    op: string,
    data?: unknown,
    signal?: AbortSignal,
    progress?: Waiting['progress'],
  ) => Promise<unknown>
  close: (reason?: Error) => void
}
let active: Link | undefined
export function linked() {
  return !!active
}
export function disconnectPC() {
  active?.close()
  return pcStatus(false)
}
export function requestPC(
  op: string,
  data?: unknown,
  signal?: AbortSignal,
  progress?: Waiting['progress'],
) {
  if (!active || !(isPcOperation(op) || op === 'status')) throw Error('Connect to this PC in Settings.')
  return active.request(op, data, signal, progress)
}

export function connectPC(port: PcPort, signal: AbortSignal, am: boolean) {
  const t = translate(am)
  if (location.origin !== siteOrigin)
    throw Error(t('Open physink.vercel.app to connect to this PC.', 'ለማገናኘት physink.vercel.app ይክፈቱ።'))
  signal.throwIfAborted()
  disconnectPC()
  const origin = pcOrigin(port)
  const id = crypto.randomUUID()
  const popup = window.open(
    origin + '/?physink-link=1#' + id,
    '_blank',
    'popup,width=480,height=500,resizable=yes,scrollbars=yes',
  )
  if (!popup)
    throw Error(t('Allow pop-ups for Physink and try again.', 'ለPhysink ብቅ ባይ መስኮቶችን ይፍቀዱና ደግመው ይሞክሩ።'))
  return new Promise<ReturnType<typeof pcStatus>>((resolve, reject) => {
    const unavailable = t(
      'Couldn’t reach this PC. Run Start Physink.bat from the updated Windows app and try again. Check the port under Setup.',
      'የተዘመነውን Start Physink.bat ያስጀምሩና የግንኙነት ቁጥሩን ያረጋግጡ።',
    )
    const ended = t('Local Qwen disconnected. Reconnect in Settings.', 'የQwen ግንኙነት ተቋርጧል። ከቅንብሮች ያገናኙ።')
    const waiting = new Map<string, Waiting>()
    const { port1, port2 } = new MessageChannel()
    let hello = false,
      closed = false,
      paired = false
    let deadline = window.setTimeout(() => close(Error(unavailable)), 10000)
    const check = window.setInterval(() => {
      if (popup.closed)
        close(Error(paired ? ended : hello ? t('Connection cancelled.', 'ግንኙነቱ ተሰርዟል።') : unavailable))
    }, 650)
    const abort = () => close(Error('Cancelled'))
    function close(reason?: Error) {
      if (closed) return
      closed = true
      if (active === link) active = undefined
      clearTimeout(deadline)
      clearInterval(check)
      signal.removeEventListener('abort', abort)
      window.removeEventListener('message', handshake)
      window.removeEventListener('pagehide', leave)
      for (const entry of waiting.values()) entry.finish(undefined, reason ?? Error(ended))
      port1.postMessage({ type: 'close' })
      port1.close()
      if (!popup!.closed) popup!.close()
      if (!paired) reject(reason ?? Error(ended))
      else if (reason) window.dispatchEvent(new CustomEvent('physink-expired', { detail: 'local' }))
    }
    function leave() {
      close()
    }
    function handshake(event: MessageEvent) {
      if (
        hello ||
        closed ||
        event.source !== popup ||
        event.origin !== origin ||
        event.data?.type !== 'physink:hello' ||
        event.data?.id !== id
      )
        return
      hello = true
      window.removeEventListener('message', handshake)
      clearTimeout(deadline)
      deadline = window.setTimeout(
        () => close(Error(t('Approval timed out. Try again.', 'የፈቃድ ጊዜ አልፏል። ደግመው ይሞክሩ።'))),
        180000,
      )
      popup!.postMessage({ type: 'physink:pair', id, am }, origin, [port2])
    }
    const link: Link = {
      close,
      request(op, data, signal, progress) {
        return new Promise((done, fail) => {
          signal?.throwIfAborted()
          const key = crypto.randomUUID()
          const abortRequest = () => {
            port1.postMessage({ type: 'cancel', key })
            finish(undefined, signal?.reason ?? Error('Cancelled'))
          }
          function finish(value?: unknown, error?: Error) {
            signal?.removeEventListener('abort', abortRequest)
            waiting.delete(key)
            if (error) fail(error)
            else done(value)
          }
          waiting.set(key, { finish, progress })
          signal?.addEventListener('abort', abortRequest, { once: true })
          try {
            port1.postMessage({ type: 'request', key, op, data })
          } catch {
            finish(undefined, Error('Invalid request.'))
          }
        })
      },
    }
    port1.onmessage = ({ data }) => {
      if (closed || !hello || !data) return
      if (data.type === 'closed') {
        close(Error(paired ? ended : data.reason || t('Connection declined.', 'ግንኙነቱ አልተፈቀደም።')))
        return
      }
      if (!paired) {
        if (data.type !== 'connected') return
        clearTimeout(deadline)
        signal.removeEventListener('abort', abort)
        paired = true
        active = link
        resolve(pcStatus(true))
        return
      }
      const entry = waiting.get(data.key)
      if (!entry) return
      if (data.type === 'progress' && Number.isSafeInteger(data.count)) entry.progress?.(data.count)
      if (data.type === 'result') entry.finish(data.result, data.error ? Error(data.error) : undefined)
    }
    port1.onmessageerror = () => close(Error(ended))
    window.addEventListener('message', handshake)
    window.addEventListener('pagehide', leave)
    signal.addEventListener('abort', abort, { once: true })
  })
}
