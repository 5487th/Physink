import { hosted } from './runtime'
import { disconnectPC, linked, requestPC } from './pcLink'
import type { Provider } from './providers'
export type { Provider } from './providers'
const tab = crypto.randomUUID()

class ConnectionError extends Error {
  status: number
  op: string
  constructor(message: string, status: number, op: string) {
    super(message)
    this.status = status
    this.op = op
  }
}
export function messageFor(error: unknown, am: boolean) {
  const msg = error instanceof Error ? error.message : 'Request failed.'
  if (!am || !(error instanceof ConnectionError)) return msg
  switch (error.status) {
    case 0:
      if (hosted) return 'አገልጋዩ አይገኝም። ኢንተርኔት ያረጋግጡ ወይም ያለ AI ይቀጥሉ።'
      return 'የፊዚክስ ሰርቨሩ አይገኝም። Start Physink.bat ያስጀምሩ ወይም ያለ AI ይቀጥሉ።'
    case 400:
      return error.op === 'connect' ? 'የራስዎን ትክክለኛ የHack Club AI ቁልፍ ያስገቡ።' : 'የግብዓቱን መጠንና ቅርጽ ያረጋግጡ።'
    case 401:
      return 'የHack Club AI ቁልፉ ትክክል አይደለም ወይም ተሰርዟል። ቁልፉን ያረጋግጡ።'
    case 402:
      return 'የዛሬው ነፃ የአጠቃቀም ገደብ ተሟልቷል። ነገ ይሞክሩ ወይም ያለ AI ይቀጥሉ።'
    case 403:
      return error.op === 'connect'
        ? 'የመግቢያ ፈቃድ አልተሰጠም። መለያዎንና ፈቃድዎን ያረጋግጡ።'
        : 'ግንኙነቱ ተቋርጧል። በቅንብሮች ውስጥ እንደገና ያገናኙ።'
    case 408:
      return 'ጥያቄው ብዙ ጊዜ ወስዷል። እንደገና ይሞክሩ ወይም ያለ AI ይቀጥሉ።'
    case 413:
      return 'የምስሉ መጠን ትልቅ ነው። ትንሽ ምስል ይምረጡ።'
    case 404:
    case 422:
      return error.op === 'connect'
        ? 'ተስማሚ የምስል ሞዴል አልተገኘም። ያለ AI መቀጠል ይችላሉ።'
        : 'የAI ምላሽ አልተሟላም። እንደገና ይሞክሩ።'
    case 429:
      return 'የጥያቄ ገደቡ ላይ ደርሰዋል። ትንሽ ቆይተው ይሞክሩ።'
    case 503:
      return 'የAI አገልግሎቱ አልተገኘም። ግንኙነቱን ያረጋግጡ ወይም ያለ AI ይቀጥሉ።'
    default:
      return msg
  }
}
export function forgetConnection(provider: Provider) {
  if (provider === 'local') {
    if (hosted) disconnectPC()
    return
  }
  void fetch('/api/disconnect', {
    method: 'POST',
    keepalive: true,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Physink-Tab': tab,
      'X-Physink-Provider': provider,
    },
    body: '{}',
  }).catch(() => {})
}
export async function api(
  op: string,
  body?: unknown,
  signal?: AbortSignal,
  provider: Provider = 'local',
  progress?: (characters: number) => void,
) {
  const timeout = AbortSignal.timeout(op === 'status' ? 5000 : provider === 'local' ? 125000 : 72000)
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  // Initial status comes from the site. Once paired, a local request must
  // either reach the approved window or fail without a network fallback.
  if (hosted && provider === 'local' && (op !== 'status' || linked())) {
    if (op === 'disconnect') return disconnectPC()
    return requestPC(op, body, requestSignal, progress)
  }
  let response: Response
  try {
    response = await fetch('/api/' + op, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        ...(progress ? { Accept: 'application/x-ndjson' } : {}),
        'X-Physink-Tab': tab,
        ...(body ? { 'Content-Type': 'application/json', 'X-Physink-Provider': provider } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: requestSignal,
    })
  } catch {
    throw new ConnectionError(
      timeout.aborted
        ? 'Request timed out. Try again or continue without AI.'
        : hosted
          ? 'The online connection is unavailable. Check your network and try again or continue in the lab.'
          : 'Physink server unavailable. Run Start Physink.bat or continue without AI.',
      timeout.aborted ? 408 : 0,
      op,
    )
  }
  if (op === 'status' && !response.ok)
    throw Error('Connection check returned HTTP ' + response.status + '.')
  const streamed = response.headers.get('content-type')?.includes('application/x-ndjson')
  const data = await (streamed ? readStream(response, progress) : response.json()).catch(() => {
    throw Error('Unexpected server response. Refresh Physink and try again.')
  })
  if (!response.ok || (streamed && data.error)) {
    const code = streamed ? data.status : response.status
    if (provider !== 'local' && op !== 'connect' && [401, 403].includes(code))
      window.dispatchEvent(new CustomEvent('physink-expired', { detail: provider }))
    throw new ConnectionError(data.error || 'Request failed.', code, op)
  }
  return streamed ? data.result : data
}
async function readStream(response: Response, progress?: (characters: number) => void) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  let finished
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) {
        if (!finished || pending.trim()) throw Error('Incomplete stream')
        return finished
      }
      pending += value
      if (pending.length > 2 * 1024 * 1024) throw Error('Oversized stream')
      const lines = pending.split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        const event = JSON.parse(line)
        if (finished) throw Error('Unexpected stream trailer')
        if ('result' in event || event.error) finished = event
        else if (Number.isSafeInteger(event.characters)) progress?.(event.characters)
      }
    }
  } catch (error) {
    void reader.cancel().catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
}
