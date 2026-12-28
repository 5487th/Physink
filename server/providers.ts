import { z } from 'zod'
import {
  cloudIds,
  profiles,
  type Remote,
  type Availability,
  type ModelCapabilities,
} from '../src/providers.ts'
import { Failure, type infer } from './engine.ts'
import { schoolEngine } from './school.ts'
import { studentEngine } from './student.ts'

export type Connection = {
  kind: Remote
  model: string
  capabilities: ModelCapabilities
  complete: typeof infer
  changeModel?: (model: string, signal: AbortSignal) => Promise<Connection>
}
type Adapter = {
  available: boolean
  models: typeof profiles.club.models
  open: (body: unknown, signal: AbortSignal) => Promise<Omit<Connection, 'kind'>>
}

export function createProviders(config: Record<string, string | undefined>, send: typeof fetch = fetch) {
  const school = schoolEngine(config, send)
  const adapters: Partial<Record<Remote, Adapter>> = {
    club: {
      available: true,
      models: profiles.club.models,
      open: (body, signal) => studentEngine(body, signal, send),
    },
    school: {
      available: school.available,
      models: profiles.school.models,
      open: async (body, signal) => {
        z.strictObject({ model: z.literal(school.model).optional() }).parse(body)
        await school.verify(signal)
        return { model: school.model, capabilities: school.capabilities, complete: school.complete }
      },
    },
  }
  const providers: Availability = {}
  for (const id of cloudIds) {
    const adapter = adapters[id]
    const available = adapter?.available === true
    providers[id] = { available, models: available ? adapter!.models : profiles[id].models }
  }
  async function open(kind: Remote, body: unknown, signal: AbortSignal): Promise<Connection> {
    const adapter = adapters[kind]
    if (!adapter || !providers[kind]?.available)
      throw new Failure(403, 'This connection is unavailable.')
    signal.throwIfAborted()
    const connection = await adapter.open(body, signal)
    signal.throwIfAborted()
    const complete: typeof infer = async (system, user, image, schema, signal, max) => {
      signal.throwIfAborted()
      if (image && !connection.capabilities.vision)
        throw new Failure(422, 'This model only accepts text. No image was sent.')
      return connection.complete(system, user, image, schema, signal, max)
    }
    // Re-check the new model with the same service. A switch can only reuse
    // credentials inside this session and can never select a different host.
    const key = kind === 'club' ? z.object({ key: z.string() }).parse(body).key : undefined
    const changeModel =
      adapter.models.length > 1
        ? (model: string, signal: AbortSignal) => open(kind, key ? { key, model } : { model }, signal)
        : undefined
    return { kind, ...connection, complete, changeModel }
  }
  return { providers, open }
}
