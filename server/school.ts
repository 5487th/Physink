import { z } from 'zod'
import { remoteReply } from './remoteReply.ts'
import { wantsStream } from './stream.ts'
import { Failure, type infer } from './engine.ts'

// An institution may offer consented end users an approved Mistral Studio
// Free mode evaluation. Personal API keys and browser-provided keys are never
// accepted. The institution controls account mode and the data agreement.
const model = 'mistral-small-latest'
const endpoint = 'https://api.mistral.ai/v1/'
export function schoolEngine(config: Record<string, string | undefined>, send: typeof fetch = fetch) {
  const key = config.PHYSINK_SCHOOL_TOKEN?.trim()
  const available =
    !!key &&
    config.PHYSINK_SCHOOL_ACCESS === 'approved-free-mode' &&
    config.PHYSINK_GUARDIAN_CONSENT === 'verified'
  async function request(path: string, signal: AbortSignal, data?: unknown) {
    if (!available || !key)
      throw new Failure(403, 'Online inference requires an approved school connection.')
    const limit = AbortSignal.timeout(60000)
    const body = data ? JSON.stringify(data) : undefined
    if (body?.includes(key)) throw new Failure(400, 'Remove private credentials from the content.')
    try {
      const r = await send(endpoint + path, {
        method: data ? 'POST' : 'GET',
        signal: AbortSignal.any([signal, limit]),
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        cache: 'no-store',
        body,
      })
      if (!r.ok) void r.body?.cancel().catch(() => {})
      if (r.status === 401 || r.status === 403)
        throw new Failure(
          403,
          'The school connection is unauthorized. Continue without AI or contact the school administrator.',
        )
      if (r.status === 429 || r.status === 402)
        throw new Failure(
          429,
          'The online quota or rate limit was reached. Try later or continue without AI.',
        )
      if (r.status === 404 || r.status === 400 || r.status === 422)
        throw new Failure(
          422,
          'The online vision model or requested format is unavailable. Review the traced shapes.',
        )
      if (!r.ok) throw new Failure(503, 'The online AI service is unavailable. Try again later.')
      return await remoteReply(r, 350000, key)
    } catch (e) {
      if (e instanceof Failure) throw e
      if (limit.aborted || signal.aborted)
        throw new Failure(408, 'The online request timed out or was cancelled.')
      if (e instanceof SyntaxError) throw new Failure(422, 'Incomplete online response.')
      throw new Failure(503, 'Could not reach online AI. Check your connection or continue without AI.')
    }
  }
  async function verify(signal: AbortSignal) {
    const modelInfo = z
      .object({ id: z.string().min(1), capabilities: z.object({ vision: z.literal(true) }) })
      .safeParse(await request('models/' + model, signal))
    if (!modelInfo.success)
      throw new Failure(503, 'The school model does not offer image understanding.')
  }
  const complete: typeof infer = async (system, user, image, schema, signal, max = 620) => {
    const content: unknown[] = [{ type: 'text', text: user }]
    if (image) content.push({ type: 'image_url', image_url: image })
    const result = await request('chat/completions', signal, {
      model,
      temperature: 0,
      max_tokens: max >= 900 ? 3500 : max,
      stream: wantsStream(),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'result', schema, strict: true } },
    })
    try {
      const raw = z
        .object({
          choices: z
            .array(
              z.object({
                finish_reason: z.literal('stop').nullish(),
                message: z.object({ content: z.string() }),
              }),
            )
            .min(1),
        })
        .parse(result).choices[0].message.content
      const value = JSON.parse(raw)
      if (key && JSON.stringify(value).includes(key)) throw Error()
      return value as unknown
    } catch {
      throw new Failure(422, 'The online model returned an incomplete response.')
    }
  }
  return {
    available,
    verify,
    complete,
    model,
    capabilities: { vision: true, streaming: true, structured: true },
  }
}
