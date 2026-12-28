import type { Assembly } from './assembly.ts'
import type { LiveState } from './dynamics.ts'
import type { LiveBatch, LiveRequest } from './liveBatch.ts'
import { createMotor, type Motor } from './motor.ts'
import type { Frame } from './physics.ts'

// One short batch in flight, at most two in memory. Only the display clock
// consumes samples. A worker reply can never advance a paused experiment.
const batchSize = 12
const startWorker = () =>
  new Worker(new URL('./live.worker.ts', import.meta.url), {
    type: 'module',
    name: 'Physink live water',
  })

export function liveMotor(a: Assembly, g: number, prior?: LiveState, spawn = startWorker) {
  let local: Motor | undefined = createMotor(a, g, prior)
  let frame = local.frame()
  let impact: number | null = null
  const floorTimes = local.floorTimes.slice()
  const queue: Frame[] = []
  let latest: LiveBatch | undefined
  let worker: Worker | undefined
  let enabled = !!frame.fluids?.length
  let pending: number | undefined
  let held = false
  let original = true
  const restore = (): LiveState => ({ assembly: a, frame })
  function dispose() {
    worker?.terminate()
    worker = undefined
    pending = undefined
    queue.length = 0
    latest = undefined
  }
  function fallback() {
    enabled = false
    dispose()
  }
  function request() {
    if (!enabled || held || pending !== undefined || queue.length > batchSize) return
    try {
      const message: LiveRequest = { steps: batchSize }
      if (!worker) {
        const w = spawn()
        worker = w
        message.start = { a, g, prior: original ? prior : restore() }
        w.onmessage = ({ data }: MessageEvent<LiveBatch | { error: true }>) => {
          if (w !== worker) return
          if ('error' in data) return fallback()
          pending = undefined
          queue.push(...data.frames)
          latest = data
        }
        w.onmessageerror = w.onerror = (event: Event) => {
          event.preventDefault()
          if (w === worker) fallback()
        }
      }
      pending = performance.now()
      worker.postMessage(message)
    } catch {
      fallback()
    }
  }
  function foreground() {
    // A user action branches from the displayed sample, never a future pose.
    if (worker) dispose()
    original = false
    return (local ??= createMotor(a, g, restore()))
  }
  function advance(frames: Frame[], count: number, automatic: boolean) {
    if (count < 1) return 0
    const start = performance.now()
    if (automatic) {
      if (pending !== undefined && start - pending > 2500) fallback()
      request()
      if (worker && !queue.length) return 0
    }
    if (queue.length && latest) {
      if (frame.t === 0 && latest.initial) frame.b = latest.initial
      const n = Math.min(count, queue.length)
      frames.push(...queue.splice(0, n))
      frame = frames.at(-1)!
      original = false
      local = undefined
      // A future collision must not be visible in the current readings.
      if (latest.impact !== null && latest.impact <= frame.t) impact ??= latest.impact
      latest.floorTimes.forEach((t, i) => {
        if (t !== null && t <= frame.t) floorTimes[i] ??= t
      })
      if (automatic) request()
      return n
    }
    const motor = foreground()
    let n = 0
    do {
      frame = motor.advance()
      frames.push(frame)
      n++
      // Keep input responsive while dragging or when workers are unavailable.
    } while (n < count && (!automatic || performance.now() - start < 8))
    impact ??= motor.impact()
    motor.floorTimes.forEach((t, i) => (floorTimes[i] ??= t))
    return n
  }
  return {
    advance,
    dispose,
    restore,
    frame: () => frame,
    floorTimes,
    impact: () => impact,
    grab(...args: Parameters<Motor['grab']>) {
      held = foreground().grab(...args)
      return held
    },
    aim(...args: Parameters<Motor['aim']>) {
      local?.aim(...args)
    },
    release() {
      held = false
      local?.release()
    },
    impulse(...args: Parameters<Motor['impulse']>) {
      const m = foreground()
      if (!m.impulse(...args)) return false
      frame = m.frame()
      return true
    },
    disturb(...args: Parameters<Motor['disturb']>) {
      const m = foreground()
      if (!m.disturb(...args)) return false
      frame = m.frame()
      return true
    },
  }
}
