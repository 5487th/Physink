import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { Failure, modelFiles } from './engine.ts'
import { wantsStream } from './stream.ts'
import { remoteReply } from './remoteReply.ts'
const [binary, model, vision] = modelFiles
let child: ChildProcess | undefined,
  endpoint = '',
  token = '',
  ready = false
const host = '127.0.0.1'
export function isReady() {
  return ready
}
export function stop() {
  const c = child
  child = undefined
  ready = false
  token = ''
  endpoint = ''
  if (c) c.kill()
}
process.once('exit', stop)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.once(sig, () => {
    stop()
    process.exit(0)
  })
function port(): Promise<number> {
  return new Promise((res, rej) => {
    const sock = createServer()
    sock.once('error', rej)
    sock.listen(0, host, () => {
      const a = sock.address()
      sock.close(() => (a && typeof a !== 'string' ? res(a.port) : rej()))
    })
  })
}
export async function connect(signal: AbortSignal) {
  if (ready) return
  const n = await port()
  signal.throwIfAborted()
  endpoint = 'http://' + host + ':' + n
  token = randomBytes(32).toString('hex')
  const c = spawn(
    binary,
    [
      '-m',
      model,
      '--mmproj',
      vision,
      '--offline',
      '--no-webui',
      '--host',
      host,
      '--port',
      String(n),
      '-t',
      '5',
      '-tb',
      '6',
      '-c',
      '4096',
      '-np',
      '1',
      '--reasoning',
      'off',
      '--image-max-tokens',
      '192',
      '--no-warmup',
      '--log-disable',
      '--no-cache-prompt',
    ],
    {
      windowsHide: true,
      stdio: 'ignore',
      env: {
        SystemRoot: process.env.SystemRoot,
        PATH: process.env.PATH,
        TEMP: process.env.TEMP,
        LLAMA_API_KEY: token,
      },
    },
  )
  child = c
  function gone() {
    if (child === c) {
      ready = false
      child = undefined
      token = ''
    }
  }
  c.once('exit', gone)
  c.once('error', gone)
  try {
    while (child === c) {
      signal.throwIfAborted()
      const resp = await fetch(endpoint + '/v1/models', {
        headers: { Authorization: 'Bearer ' + token },
        signal,
      }).catch(() => null)
      if (resp?.ok && child === c) {
        ready = true
        return
      }
      await delay(250, undefined, { signal })
    }
    throw new Failure(503, 'Could not load the local model. Check available memory and the model files.')
  } catch (e) {
    if (child === c) stop()
    throw e
  }
}
export async function infer(
  system: string,
  user: string,
  image: string | undefined,
  schema: unknown,
  signal: AbortSignal,
  maxTokens = 440,
) {
  if (!ready) throw new Failure(503, 'Local AI is disconnected. Reconnect in Settings.')
  const content: unknown[] = []
  if (image) content.push({ type: 'image_url', image_url: { url: image } })
  content.push({ type: 'text', text: user })
  const resp = await fetch(endpoint + '/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      model: 'local',
      temperature: 0.1,
      max_tokens: maxTokens,
      seed: 12,
      stream: wantsStream(),
      chat_template_kwargs: { enable_thinking: false },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } },
    }),
  })
  if (!resp.ok)
    throw new Failure(
      502,
      'Local model could not process this request. Try a smaller sketch or shorter text.',
    )
  const data = (await remoteReply(resp, 2 * 1024 * 1024, token)) as {
    choices: { message: { content: string } }[]
  }
  try {
    return JSON.parse(data.choices[0].message.content) as unknown
  } catch {
    throw new Failure(422, 'Incomplete response. Try a simpler description.')
  }
}
