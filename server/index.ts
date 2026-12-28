import { handle } from './operations.ts'
import { InstallFault } from './modelIO.ts'
import { createProviders } from './providers.ts'
import { isRemote } from '../src/providers.ts'
import { outputProgress } from './stream.ts'
import { createSessions } from './sessions.ts'
import express from 'express'
import { z } from 'zod'
import { status, stop, connect, exclusive, infer, Failure, modelState, manageModel } from './engine.ts'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const qa = process.env.PHYSINK_QA === '1'
const host = '127.0.0.1'
let port = qa ? 4318 : 4317
let origin = 'http://' + host + ':' + port
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'" +
      (/^\/assets\/photo\.worker-[a-z0-9_-]+\.js$/i.test(req.path) ? " 'wasm-unsafe-eval'" : '') +
      "; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'no-store',
  })
  if (
    req.headers.host !== host + ':' + port ||
    (req.headers.origin && req.headers.origin !== origin) ||
    (req.method === 'POST' && (req.headers.origin !== origin || !req.is('application/json')))
  ) {
    res.sendStatus(403)
    return
  }
  next()
})
app.use(express.json({ limit: '3mb', strict: true }))
const registry = createProviders(process.env)
delete process.env.PHYSINK_SCHOOL_TOKEN
const sessions = createSessions()
setInterval(sessions.expire, 15000).unref()
const installable = process.env.PHYSINK_DISABLE_LOCAL_AI !== '1'
const state = (req: express.Request) => ({
  model: installable ? modelState() : undefined,
  ...status(),
  app: 'Physink',
  school: registry.providers.school?.available,
  providers: registry.providers,
  engineVersion: 3,
  student: true,
  ...sessions.describe(req),
})
app.get('/api/status', (req, res) => res.json(state(req)))
// No file name, URL or arbitrary command can enter the download manager.
app.get('/api/model', (_req, res) => {
  if (!installable) {
    res.status(404).json({ error: 'Not available.' })
    return
  }
  res.json(modelState())
})
const action = z.union([
  z.strictObject({ action: z.enum(['start', 'resume', 'repair', 'pause', 'cancel']) }),
  z.strictObject({ action: z.literal('remove'), confirm: z.literal(true) }),
])
app.post('/api/model', (req, res) => {
  if (!installable || !z.uuid().safeParse(req.get('X-Physink-Tab')).success) {
    res.status(403).json({ error: 'Use the local app to manage files.' })
    return
  }
  const parsed = action.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid installer action.' })
    return
  }
  try {
    res.json(manageModel(parsed.data.action))
  } catch (error) {
    if (error instanceof Failure) {
      res.status(error.code).json({ error: error.message })
      return
    }
    const conflict = error instanceof InstallFault && error.tag === 'inuse'
    res.status(conflict ? 409 : 503).json({
      error: conflict ? 'The installer is already working.' : 'Could not access the local AI folder.',
    })
  }
})
app.post('/api/:op', async (req, res) => {
  const abort = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) abort.abort()
  })
  const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(120000)])
  try {
    const provider = req.get('X-Physink-Provider') ?? 'local'
    if (provider !== 'local' && !isRemote(provider)) throw new Failure(400, 'Unknown AI provider.')
    const path = String(req.params.op)
    if (!['interpret', 'edit', 'tutor', 'connect', 'disconnect', 'change-model'].includes(path))
      throw new Failure(404, 'Unknown operation.')
    if (path === 'disconnect') {
      if (provider === 'local') stop()
      else sessions.disconnect(req, res)
      res.json({
        ...state(req),
        ...(provider === 'local'
          ? {}
          : { clubReady: false, schoolReady: false, remoteModel: undefined }),
      })
      return
    }
    if (provider !== 'local') {
      if (path === 'change-model') {
        const { model } = z.strictObject({ model: z.string().min(1).max(193) }).parse(req.body)
        await sessions.changeModel(req, res, provider, model, signal)
        res.json(state(req))
        return
      }
      if (path === 'connect') {
        if (!z.uuid().safeParse(req.get('X-Physink-Tab')).success)
          throw new Failure(403, 'Reload Physink to start a private session.')
        // Transfer the submitted key into a single private session. Credentials
        // never enter project validation, inference payloads or public state.
        const pending = registry.open(provider, req.body, signal)
        req.body = undefined
        const connection = await pending
        signal.throwIfAborted()
        const attached = sessions.connect(req, res, connection)
        res.json({ ...state(req), ...attached })
        return
      }
    } else if (path === 'connect') {
      z.strictObject({}).parse(req.body)
      await exclusive(() => connect(signal))
      res.json(state(req))
      return
    }
    const execute = () =>
      provider === 'local'
        ? exclusive(() => handle(path, req.body, signal, infer, true))
        : sessions.withSession(req, res, provider, signal, (run, sessionSignal) =>
            handle(path, req.body, sessionSignal, run),
          )
    if (req.get('Accept') !== 'application/x-ndjson') {
      res.json(await execute())
      return
    }
    const result = await outputProgress.run((characters) => {
      if (res.destroyed || signal.aborted) return
      if (!res.headersSent) res.type('application/x-ndjson')
      res.write(JSON.stringify({ characters }) + '\n')
    }, execute)
    if (res.headersSent) res.end(JSON.stringify({ result }) + '\n')
    else res.json(result)
  } catch (e) {
    const failure = signal.aborted
      ? new Failure(408, 'Inference timed out. Retry with a simpler sketch.')
      : e instanceof Failure
        ? e
        : e instanceof z.ZodError
          ? new Failure(400, 'Check your input size and format.')
          : new Failure(503, 'Local engine unavailable. Reconnect in Settings.')
    if (!res.destroyed) {
      if (res.headersSent)
        res.end(JSON.stringify({ error: failure.message, status: failure.code }) + '\n')
      else res.status(failure.code).json({ error: failure.message })
    }
  }
})
app.use(
  express.static(resolve(qa && existsSync('dist-qa/index.html') ? 'dist-qa' : 'dist'), {
    index: 'index.html',
  }),
)
const invalid: express.ErrorRequestHandler = (_e, _req, res, _next) => {
  res.status(400).json({ error: 'Invalid or oversized request.' })
}
app.use(invalid)
function open() {
  if (process.argv.includes('--open'))
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', origin], {
      stdio: 'ignore',
      windowsHide: true,
    }).unref()
}
function listen() {
  app
    .listen(port, host)
    .once('listening', () => {
      console.log('Physink is running at ' + origin + '  |  Press Ctrl+C to stop.')
      open()
    })
    .on('error', async () => {
      const running = await fetch(origin + '/api/status', {
        signal: AbortSignal.timeout(2000),
        redirect: 'error',
      })
        .then((r) => r.json())
        .catch(() => null)
      if (port === 4317 && running?.app === 'Physink' && running.engineVersion !== 3) {
        console.log(
          'Earlier Physink session detected. Starting on port 4319. Browser saves are separate for each port.',
        )
        port = 4319
        origin = 'http://' + host + ':' + port
        listen()
        return
      }
      if (running?.app === 'Physink' && running.engineVersion === 3) {
        open()
        process.exit(0)
      }
      console.error('Local port ' + port + ' is unavailable. Close the other program and try again.')
      process.exit(1)
    })
}
listen()
