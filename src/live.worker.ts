import { liveBatch, type LiveRequest } from './liveBatch.ts'
import { createMotor, type Motor } from './motor.ts'

let motor: Motor | undefined
self.onmessage = ({ data: { start, steps } }: MessageEvent<LiveRequest>) => {
  try {
    if (start) motor = createMotor(start.a, start.g, start.prior)
    if (!motor || !Number.isInteger(steps) || steps < 1 || steps > 32) throw Error()
    const result = liveBatch(motor, steps)
    // The solver keeps its own particle arrays. These buffers belong only to
    // the rendered samples, so the worker can transfer them without copying.
    self.postMessage(result, {
      transfer: result.frames.flatMap((f) => f.fluids?.map((q) => q.values.buffer) ?? []),
    })
  } catch {
    self.postMessage({ error: true })
  }
}
