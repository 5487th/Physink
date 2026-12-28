import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { profiles } from '../src/providers.ts'
import { clubModel, personalKey, studentEngine, verifiedClubSession } from './student.ts'
import { Failure } from './failure.ts'
import { handle } from './operations.ts'

// No filesystem, local model manager, shared account or configurable upstream on the web.
const lifetime = 900
const session = z.strictObject({ key: personalKey, model: clubModel, until: z.number() })
type Session = z.infer<typeof session>
const cookie = (tab: string) => '__Secure-physink-' + tab + '='
function secret() {
  const value = process.env.PHYSINK_SESSION_SECRET?.trim()
  return value && /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : undefined
}
function writeSession(tab: string, value?: Session) {
  let sealed = ''
  if (value) {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', secret()!, iv)
    cipher.setAAD(Buffer.from(tab))
    const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
    sealed = Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
  }
  return cookie(tab) + sealed + '; Secure; HttpOnly; SameSite=Strict; Path=/api; Max-Age=' + (value ? lifetime : 0)
}
function readSession(req: Request, tab: string) {
  const prefix = cookie(tab)
  const stored = req.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(prefix))
  if (!stored || stored.length > 1024 || !secret()) return
  try {
    const bytes = Buffer.from(stored.slice(prefix.length), 'base64url')
    const cipher = createDecipheriv('aes-256-gcm', secret()!, bytes.subarray(0, 12))
    cipher.setAuthTag(bytes.subarray(12, 28))
    cipher.setAAD(Buffer.from(tab))
    const raw = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString()
    const value = session.parse(JSON.parse(raw))
    if (value.until > Date.now()) return value
  } catch {
    // Treat expired, damaged or cross-tab credentials as disconnected.
  }
}
const describe = (item?: Session) => ({
  app: 'Physink', engineVersion: 3, ready: false, installed: false,
  school: false, student: !!secret(),
  providers: { club: { available: !!secret(), models: profiles.club.models } },
  clubReady: !!item,
  remoteProvider: item ? 'club' : undefined,
  remoteModel: item?.model,
  capabilities: item ? { vision: true, streaming: false, structured: true } : undefined,
})
const reply = (body: unknown, status = 200, setCookie?: string) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(setCookie ? { 'Set-Cookie': setCookie } : {}),
  },
})
export function GET(req: Request) {
  if (new URL(req.url).pathname !== '/api/status') return reply({ error: 'Unknown operation.' }, 404)
  const tab = z.uuid().safeParse(req.headers.get('x-physink-tab')).data
  return reply(describe(tab ? readSession(req, tab) : undefined))
}
export async function POST(req: Request) {
  const url = new URL(req.url)
  const tab = z.uuid().safeParse(req.headers.get('x-physink-tab')).data
  if (!tab || req.headers.get('origin') !== url.origin ||
      req.headers.get('x-physink-provider') !== 'club' ||
      req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return reply({ error: 'This request requires a same-site Hack Club session.' }, 403)
  const path = url.pathname.slice(5)
  if (!url.pathname.startsWith('/api/') || !['connect', 'disconnect', 'change-model', 'interpret', 'edit', 'tutor'].includes(path))
    return reply({ error: 'Unknown operation.' }, 404)
  if (path === 'disconnect') return reply(describe(), 200, writeSession(tab))
  if (!secret()) return reply({error: 'Online sessions are unavailable. You can still draw and simulate.'}, 503)
  const limit = AbortSignal.timeout(68000)
  const signal = AbortSignal.any([req.signal, limit])
  try {
    const bytes = await req.arrayBuffer()
    if (bytes.byteLength > 3 * 1024 * 1024) throw new Failure(413, 'Request too large.')
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
    const old = readSession(req, tab)
    if (path !== 'connect' && !old) throw new Failure(403, 'Session expired. Reconnect in Settings.')
    const expiry = () => Date.now() + lifetime * 1000
    if (path === 'connect' || path === 'change-model') {
      const credentials = path === 'connect'
        ? z.strictObject({key: personalKey, model: clubModel}).parse(body)
        : { key: old!.key, ...z.strictObject({model: clubModel}).parse(body) }
      const checked = await studentEngine(credentials, signal)
      signal.throwIfAborted()
      const live = { ...credentials, model: checked.model, until: expiry() }
      return reply(describe(live), 200, writeSession(tab, live))
    }
    const connection = verifiedClubSession(old!.key, old!.model)
    const result = await handle(path, body, signal, connection.complete)
    signal.throwIfAborted()
    return reply(result, 200, writeSession(tab, { ...old!, until: expiry() }))
  } catch (e) {
    const error = signal.aborted ? new Failure(408, 'Request timed out. Try again.')
      : e instanceof Failure ? e
      : e instanceof z.ZodError || e instanceof SyntaxError ? new Failure(400, 'Check your key, model and request format.')
      : new Failure(503, 'The online connection is unavailable. Please try again.')
    return reply({error: error.message}, error.code, [401,403].includes(error.code) ? writeSession(tab) : undefined)
  }
}
