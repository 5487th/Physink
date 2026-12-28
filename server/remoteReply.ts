import { Failure } from './failure.ts'
import { readEvents } from './stream.ts'

// Apply a byte limit even to streamed, compressed, or lengthless responses.
// Discard provider diagnostics. Return only the decoded response to the
// provider adapter, which still has to validate its own envelope.
export async function remoteReply(res: Response, max: number, key: string): Promise<unknown> {
  const invalid = () =>
    new Failure(422, 'The online service returned incomplete data. Please try again.')
  if (Number(res.headers.get('content-length')) > max) {
    void res.body?.cancel().catch(() => {})
    throw invalid()
  }
  if (res.headers.get('content-type')?.includes('text/event-stream')) return readEvents(res, max, key)
  const reader = res.body?.getReader()
  if (!reader) throw invalid()
  const decoder = new TextDecoder()
  let total = 0,
    raw = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      total += chunk.value.byteLength
      if (total > max) {
        void reader.cancel().catch(() => {})
        throw invalid()
      }
      raw += decoder.decode(chunk.value, { stream: true })
    }
    raw += decoder.decode()
  } finally {
    reader.releaseLock()
  }
  if (raw.includes(key)) throw invalid()
  const value: unknown = JSON.parse(raw)
  if (JSON.stringify(value).includes(key)) throw invalid()
  return value
}
