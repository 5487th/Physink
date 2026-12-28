import { AsyncLocalStorage } from 'node:async_hooks'
import { Failure } from './failure.ts'

// Only the validated result may cross the browser boundary. Report progress
// from the actual provider deltas while the JSON is still incomplete.
export const outputProgress = new AsyncLocalStorage<(characters: number) => void>()
export const wantsStream = () => !!outputProgress.getStore()

export async function readEvents(response: Response, limit: number, secret: string) {
  const fail = () => new Failure(422, 'The model stream ended without a complete response.')
  const reader = response.body?.getReader()
  if (!reader) throw fail()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    buffer = '',
    text = '',
    finished = false,
    stopped = false
  let reported = 0
  function event(block: string) {
    const data = block
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trimStart())
      .join('\n')
    if (!data.trim()) return
    if (finished) throw fail()
    if (data.trim() === '[DONE]') {
      if (!stopped) throw fail()
      finished = true
      return
    }
    const item = JSON.parse(data)
    if (!item || item.error || item.type === 'error') throw fail()
    let delta: unknown
    if (Array.isArray(item.choices)) {
      if (item.choices.length > 1) throw fail()
      const choice = item.choices[0]
      if (!choice) return
      if (
        choice.delta?.refusal ||
        choice.delta?.tool_calls ||
        (choice.finish_reason && choice.finish_reason !== 'stop')
      )
        throw fail()
      delta = choice.delta?.content
      if (choice.finish_reason === 'stop') stopped = true
    } else throw fail()
    if (delta != null) {
      if (typeof delta !== 'string') throw fail()
      text += delta
      if (!reported || text.length - reported >= 48) {
        reported = text.length
        outputProgress.getStore()?.(reported)
      }
    }
  }
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > limit) throw fail()
      buffer += decoder.decode(part.value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop()!
      for (const block of blocks) event(block)
    }
    event(buffer + decoder.decode())
    if (!finished || !text || (secret && text.includes(secret))) throw fail()
    return { choices: [{ message: { content: text }, finish_reason: 'stop' }] }
  } catch {
    void reader.cancel().catch(() => {})
    throw fail()
  } finally {
    reader.releaseLock()
  }
}
