import { remoteReply } from './remoteReply.ts'
import { wantsStream } from './stream.ts'
import { profiles } from '../src/providers.ts'
import { z } from 'zod'
import type { infer } from './engine.ts'
import { Failure } from './failure.ts'

// Hack Club AI is a personal service. Each eligible participant supplies
// their own key. Never use it as a shared school credential or general proxy.
const origin = 'https://ai.hackclub.com/proxy/v1/'
const allowed = profiles.club.models.map((m) => m.id)
export const personalKey = z.string().trim().regex(/^sk-hc-[A-Za-z0-9._~-]{16,220}$/)
export const clubModel = z.enum(allowed)
type Model = (typeof allowed)[number]
const entry = z.object({
  id: z.string(),
  architecture: z.object({
    input_modalities: z.array(z.string()),
    output_modalities: z.array(z.string()),
  }),
  supported_parameters: z.array(z.string()),
})
export function selectModel(raw: unknown, requested?: string): Model {
  const record = z.object({ data: z.array(z.unknown()).max(10000) }).safeParse(raw)
  if (!record.success) throw new Failure(422, 'Hack Club AI returned an incomplete model list.')
  const candidates = new Set<string>()
  for (const item of record.data.data) {
    const value = entry.safeParse(item)
    if (!value.success) continue
    const { id, architecture: a, supported_parameters: params } = value.data
    if (
      a.input_modalities.includes('image') &&
      a.input_modalities.includes('text') &&
      a.output_modalities.includes('text') &&
      (params.includes('structured_outputs') || params.includes('response_format'))
    )
      candidates.add(id)
  }
  const choice = allowed.find((id) => (!requested || requested === id) && candidates.has(id))
  if (!choice)
    throw new Failure(
      422,
      'No compatible online model with image and structured output support is available. You can still trace the sketch.',
    )
  return choice
}
function rejectStatus(code: number): never {
  const faults: Record<number, string> = {
    400: 'The online model could not read this input. Try a smaller diagram.',
    401: 'Invalid or revoked Hack Club AI key. Check your key and reconnect.',
    402: 'Your free daily allowance is used up. Try after the daily reset or continue without AI.',
    403: 'Hack Club AI declined access. Check your account eligibility and verification.',
    404: 'The selected online model is unavailable. Reconnect to refresh the model list.',
    413: 'The image is too large. Try low-bandwidth mode or a smaller photo.',
    422: 'The online model could not interpret this diagram. You can still review the traced shapes.',
    429: 'Hack Club AI rate limit reached. Wait a moment or continue without AI.',
  }
  if (faults[code]) throw new Failure(code, faults[code])
  throw new Failure(
    503,
    'Hack Club AI is temporarily unavailable. Try again later or continue without AI.',
  )
}
const malformed = () =>
  new Failure(422, 'The online service returned incomplete data. Please try again.')
// Only fixed routes are permitted. Never forward credentials on redirects,
// include a key in the request payload, or pass a remote error through to UI.
async function request(
  send: typeof fetch,
  path: 'stats' | 'models' | 'chat/completions',
  key: string,
  signal: AbortSignal,
  payload?: unknown,
) {
  const auth = path !== 'models'
  const timeout = AbortSignal.timeout(path === 'chat/completions' ? 65000 : 15000)
  const headers: Record<string, string> = {
    Accept: payload && wantsStream() ? 'text/event-stream' : 'application/json',
  }
  if (auth) headers.Authorization = 'Bearer ' + key
  if (payload) headers['Content-Type'] = 'application/json'
  const body = payload ? JSON.stringify(payload) : undefined
  if (body?.includes(key))
    throw new Failure(400, 'Remove the private key from the content before continuing.')
  try {
    const res = await send(origin + path, {
      method: payload ? 'POST' : 'GET',
      headers,
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.any([signal, timeout]),
    })
    if (!res.ok) {
      void res.body?.cancel().catch(() => {})
      rejectStatus(res.status)
    }
    const max = path === 'models' ? 16 * 1024 * 1024 : 384 * 1024
    return await remoteReply(res, max, key)
  } catch (e) {
    if (e instanceof Failure) throw e
    if (signal.aborted || timeout.aborted)
      throw new Failure(
        408,
        'The online request timed out or was cancelled. Retry when you have a connection.',
      )
    if (e instanceof SyntaxError) throw malformed()
    throw new Failure(
      503,
      'Could not reach Hack Club AI. Check your internet connection or continue without AI.',
    )
  }
}
const stats = z.object({
  totalRequests: z.union([z.number().nonnegative(), z.string().regex(/^\d+$/)]),
  totalTokens: z.union([z.number().nonnegative(), z.string().regex(/^\d+$/)]).optional(),
})
export async function studentEngine(input: unknown, signal: AbortSignal, send: typeof fetch = fetch) {
  const parsed = z
    .strictObject({
      model: clubModel.optional(),
      key: personalKey,
    })
    .safeParse(input)
  if (!parsed.success)
    throw new Failure(
      400,
      'Use a valid personal Hack Club AI key. Other providers’ keys are not accepted.',
    )
  const key = parsed.data.key
  // Validate using account metadata only. No diagram or test prompt is sent.
  const summary = await request(send, 'stats', key, signal)
  if (!stats.safeParse(summary).success) throw malformed()
  const model = selectModel(await request(send, 'models', key, signal), parsed.data.model)
  return verifiedClubSession(key, model, send)
}

// Only resume a previously checked personal connection from a sealed session.
export function verifiedClubSession(key: string, model: string, send: typeof fetch = fetch) {
  personalKey.parse(key)
  clubModel.parse(model)
  const complete: typeof infer = async (system, user, image, schema, signal, max = 600) => {
    const content: unknown[] = [{ type: 'text', text: user }]
    if (image) content.push({ type: 'image_url', image_url: { url: image } })
    const result = await request(send, 'chat/completions', key, signal, {
      model,
      temperature: 0,
      max_tokens: max >= 900 ? 3600 : max,
      stream: wantsStream(),
      provider: { require_parameters: true },
      messages: [
        { role: 'system', content: system + ' Return only the requested JSON object.' },
        { role: 'user', content },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'physink_result', strict: true, schema },
      },
    })
    const parsed = z
      .object({
        choices: z
          .array(
            z.object({
              finish_reason: z.string().nullish(),
              message: z.object({ content: z.string() }),
            }),
          )
          .min(1),
      })
      .safeParse(result)
    if (!parsed.success) throw malformed()
    const choice = parsed.data.choices[0]
    if (choice.finish_reason && choice.finish_reason !== 'stop') throw malformed()
    try {
      const data: unknown = JSON.parse(choice.message.content)
      if (JSON.stringify(data).includes(key)) throw malformed()
      return data
    } catch {
      throw malformed()
    }
  }
  return { model, complete, capabilities: { vision: true, streaming: true, structured: true } }
}
