import { existsSync } from 'node:fs'
import { installer } from './installer.ts'
import type { ModelAction, ModelState } from '../src/modelState.ts'
import { fileURLToPath } from 'node:url'

import { Failure } from './failure.ts'
export { Failure } from './failure.ts'

// The light distribution can use the same driver when the optional binaries
// and weights are installed. Starting the web app never loads either.
export const modelFiles = [
  '../tools/llama/llama-server.exe',
  '../models/Qwen3.5-2B-Q4_K_M.gguf',
  '../models/mmproj-F16.gguf',
].map((f) => fileURLToPath(new URL(f, import.meta.url)))
function installed() {
  return (
    process.env.PHYSINK_DISABLE_LOCAL_AI !== '1' &&
    existsSync(new URL('./onDevice.ts', import.meta.url)) &&
    installer.available()
  )
}
let local: typeof import('./onDevice.ts') | undefined
let busy = false
let testing: AbortController | undefined
let inference: ModelState['inference']
let warmed = false
let idle: NodeJS.Timeout | undefined
export function status() {
  return { installed: installed(), ready: local?.isReady() ?? false, busy }
}
export function stop() {
  testing?.abort()
  warmed = false
  clearTimeout(idle)
  local?.stop()
}
export async function exclusive<T>(fn: () => Promise<T>) {
  if (busy) throw new Failure(429, 'A local calculation is in progress. Try again shortly.')
  busy = true
  clearTimeout(idle)
  try {
    return await fn()
  } finally {
    busy = false
    if (local?.isReady()) idle = setTimeout(stop, 15 * 60_000).unref()
  }
}
export async function connect(signal: AbortSignal) {
  if (!installed())
    throw new Failure(
      503,
      'On-device AI is optional and unavailable here. Choose online AI or continue without AI.',
    )
  if (!(await installer.validateBeforeUse(signal, modelFiles)))
    throw new Failure(503, 'Local AI files did not pass verification. Choose Repair in Settings.')
  local ??= await import('./onDevice.ts')
  signal.throwIfAborted()
  warmed = false
  try {
    await local.connect(signal)
    const answer = await local.infer(
      'Return only the requested JSON.',
      'Set ok to true.',
      undefined,
      {
        type: 'object',
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
        additionalProperties: false,
      },
      signal,
      32,
    )
    if (!answer || typeof answer !== 'object' || !('ok' in answer) || answer.ok !== true)
      throw new Failure(
        502,
        'Qwen started but could not complete its inference check. Retry or repair the installation.',
      )
    signal.throwIfAborted()
    inference = 'passed'
  } catch (error) {
    if (!signal.aborted) inference = 'failed'
    local.stop()
    throw error
  }
  return status()
}
export function modelState(): ModelState {
  const value = installer.state()
  if (testing) return { ...value, phase: 'testing', installed: false }
  return value.installed ? { ...value, inference, warmed: warmed && !!local?.isReady() } : value
}
// One post-install job per explicit action. It outlives the panel or tab,
// never selects a remote provider and never starts a transfer by itself.
export function manageModel(action: ModelAction) {
  if (testing && action === 'cancel') {
    testing.abort()
    return modelState()
  }
  if (busy || testing || (local?.isReady() && !warmed))
    throw new Failure(409, 'Disconnect local AI before managing its files.')
  if (warmed) stop()
  const value = installer.execute(action)
  inference = undefined
  if (action === 'start' || action === 'resume' || action === 'repair') {
    void installer.settled().then(async () => {
      if (installer.state().phase !== 'ready') return
      const check = new AbortController()
      testing = check
      try {
        await exclusive(() => connect(AbortSignal.any([check.signal, AbortSignal.timeout(120000)])))
        warmed = true
      } catch {
        if (!check.signal.aborted) inference = 'failed'
      } finally {
        testing = undefined
      }
    })
  }
  return value
}
export async function infer(
  system: string,
  user: string,
  image: string | undefined,
  schema: unknown,
  signal: AbortSignal,
  maxTokens = 440,
): Promise<unknown> {
  if (!local?.isReady())
    throw new Failure(503, 'On-device AI is disconnected. Open Settings to choose a connection.')
  return local.infer(system, user, image, schema, signal, maxTokens)
}
