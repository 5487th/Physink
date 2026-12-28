// Test data only. Neither the app nor the packaged editions import this file.
import { createHash } from 'node:crypto'
import { zipSync } from 'fflate'
import type { ComponentPin } from '../server/modelPins.ts'
import { setTimeout as delay } from 'node:timers/promises'
export const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
export function fixture(wait = 1) {
  const server = Buffer.from('fixture only, never execute')
  const archive = zipSync({ 'llama-server.exe': server, 'other.txt': Buffer.from('skip me') })
  const bytes = [
    new Uint8Array(4 * 1024 * 1024).fill(123),
    new Uint8Array(1024 * 1024).fill(92),
    archive,
  ]
  const urls = [
    'https://huggingface.co/fixture/weights',
    'https://huggingface.co/fixture/projector',
    'https://github.com/fixture/runtime',
  ]
  const files = [
    'models/Qwen3.5-2B-Q4_K_M.gguf',
    'models/mmproj-F16.gguf',
    'tools/llama/llama-server.exe',
  ]
  const list: ComponentPin[] = bytes.map((d, i) => {
    const emitted = i === 2 ? server : d
    return {
      role: i === 0 ? 'weights' : i === 1 ? 'projector' : 'runtime',
      sha: sha(d),
      url: urls[i],
      size: d.length,
      files: [{ file: files[i], sha: sha(emitted), size: emitted.length }],
    }
  })
  const state = { behavior: 'normal', requests: [] as { index: number; start: number }[], delay: wait }
  const request: typeof fetch = async (url, init) => {
    const i = urls.indexOf(String(url))
    if (
      i < 0 ||
      !init ||
      init.redirect !== 'manual' ||
      init.method !== 'GET' ||
      init.credentials !== 'omit'
    )
      throw Error('unexpected fixture request')
    const headers = new Headers(init.headers)
    if (headers.has('Authorization') || headers.has('Cookie')) throw Error('fixture secrets')
    const start = Number(headers.get('range')?.match(/bytes=(\d+)-$/)?.[1] ?? 0)
    const expected = bytes[i]
    state.requests.push({ index: i, start })
    const behavior = state.behavior
    if (behavior === 'outage') throw Error('do not expose provider detail')
    if (behavior === 'redirect')
      return new Response(null, { status: 302, headers: { location: 'http://localhost/not-allowed' } })
    if (behavior === 'wrong-range')
      return new Response('test', { status: 206, headers: { 'content-range': 'bytes 1-99/100' } })
    if (behavior === 'wrong-size') return new Response('tiny', { headers: { 'content-length': '4' } })
    const data = expected.slice()
    if (behavior === 'bad-hash') data[10] ^= 1
    const offset = behavior === 'ignore-range' ? 0 : start
    let pointer = offset
    const stream = new ReadableStream<Uint8Array>({
      async pull(c) {
        if (state.delay) await delay(state.delay)
        if (init.signal?.aborted) {
          c.error(init.signal.reason)
          return
        }
        if (pointer >= data.length) {
          c.close()
          return
        }
        if (behavior === 'interrupt' && pointer > 150000) {
          c.error(Error('fixture timeout'))
          return
        }
        const end = Math.min(pointer + 65536, data.length)
        c.enqueue(data.subarray(pointer, end))
        pointer = end
      },
    })
    return new Response(stream, {
      status: offset ? 206 : 200,
      headers: {
        'Content-Length': String(data.length - offset),
        ...(offset
          ? { 'Content-Range': 'bytes ' + offset + '-' + (data.length - 1) + '/' + data.length }
          : {}),
      },
    })
  }
  return { state, files, bytes, settings: { list, request, optional: [] } }
}
