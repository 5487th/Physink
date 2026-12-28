import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { Failure, type infer } from './engine.ts'

import type { Remote, ModelCapabilities } from '../src/providers.ts'
import type { Connection as VerifiedConnection } from './providers.ts'
type Connection = {
  kind: Remote
  model: string
  complete: typeof infer
  capabilities?: ModelCapabilities
  changeModel?: VerifiedConnection['changeModel']
}
type Live = Connection & { ticket: string; stop: AbortController; expires: number; pending: boolean }
const ttl = 15 * 60 * 1000
const cookie = { httpOnly: true, sameSite: 'strict' as const, path: '/api' }
const channel = (req: Request) => z.uuid().safeParse(req.get('X-Physink-Tab')).data
const cookieName = (id: string) => 'physink_' + id

// A tab has an in-memory identifier AND a matching HttpOnly session cookie.
// Neither alone can reuse a student's connection. Status polls never extend it.
export function createSessions(now: () => number = Date.now) {
  const entries = new Map<string, Live>()
  function discard(id: string) {
    const v = entries.get(id)
    entries.delete(id)
    v?.stop.abort()
  }
  function expire() {
    for (const [id, s] of entries) if (now() >= s.expires) discard(id)
  }
  function find(req: Request) {
    expire()
    const id = channel(req)
    if (!id) return
    const v = entries.get(id)
    if (v && req.headers.cookie?.split(/;\s*/).includes(cookieName(id) + '=' + v.ticket)) return v
  }
  function describe(req: Request) {
    const v = find(req)
    return {
      clubReady: v?.kind === 'club',
      schoolReady: v?.kind === 'school',
      remoteModel: v?.model,
      remoteProvider: v?.kind,
      capabilities: v?.capabilities,
    }
  }
  function disconnect(req: Request, res: Response) {
    const id = channel(req)
    if (!id) return
    if (find(req)) discard(id)
    if (!res.headersSent) res.clearCookie(cookieName(id), cookie)
  }
  function connect(req: Request, res: Response, connection: Connection) {
    expire()
    const id = channel(req)
    if (!id) throw new Failure(403, 'Reload Physink to open a private session.')
    if (entries.has(id) && !find(req)) throw new Failure(403, 'Reload this tab to start a new session.')
    if (entries.size >= 8 && !entries.has(id))
      throw new Failure(429, 'Disconnect an unused online session before opening another.')
    discard(id)
    const ticket = randomUUID()
    entries.set(id, {
      ...connection,
      ticket,
      pending: false,
      stop: new AbortController(),
      expires: now() + ttl,
    })
    res.cookie(cookieName(id), ticket, cookie)
    return {
      clubReady: connection.kind === 'club',
      schoolReady: connection.kind === 'school',
      remoteModel: connection.model,
      remoteProvider: connection.kind,
      capabilities: connection.capabilities,
    }
  }
  async function withSession<T>(
    req: Request,
    res: Response,
    kind: Remote,
    signal: AbortSignal,
    fn: (run: typeof infer, signal: AbortSignal) => Promise<T>,
  ) {
    const v = find(req)
    if (!v || v.kind !== kind)
      throw new Failure(403, 'Online session expired. Reconnect in Settings or continue without AI.')
    if (v.pending) throw new Failure(429, 'A request is already running in this tab.')
    v.pending = true
    v.expires = now() + ttl
    const combined = AbortSignal.any([signal, v.stop.signal])
    try {
      const result = await fn(v.complete, combined)
      combined.throwIfAborted()
      return result
    } catch (e) {
      if (e instanceof Failure && (e.code === 401 || e.code === 403) && find(req) === v)
        disconnect(req, res)
      throw e
    } finally {
      v.pending = false
    }
  }
  async function changeModel(
    req: Request,
    res: Response,
    kind: Remote,
    model: string,
    signal: AbortSignal,
  ) {
    return withSession(req, res, kind, signal, async (_, combined) => {
      const session = find(req)
      if (!session?.changeModel) throw new Failure(422, 'This connection has only one model.')
      const next = await session.changeModel(model, combined)
      combined.throwIfAborted()
      if (find(req) !== session || next.kind !== kind || next.model !== model)
        throw new Failure(409, 'Connection changed. Open the engine selector again.')
      Object.assign(session, next)
    })
  }
  return { connect, disconnect, describe, withSession, changeModel, expire }
}
