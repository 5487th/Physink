import type { Assembly } from './assembly.ts'
import type { LiveState } from './dynamics.ts'
import type { Motor } from './motor.ts'
import type { Frame } from './physics.ts'

export type LiveRequest = {
  start?: { a: Assembly; g: number; prior?: LiveState }
  steps: number
}

// The first forward difference gives the initial frame its acceleration.
// Send that correction once, along with the newly computed samples.
export function liveBatch(motor: Motor, steps: number) {
  const start = motor.frame()
  const frames: Frame[] = []
  for (let i = 0; i < steps; i++) frames.push(motor.advance())
  return {
    frames,
    initial: start.t === 0 ? start.b : undefined,
    impact: motor.impact(),
    floorTimes: motor.floorTimes.slice(),
  }
}
export type LiveBatch = ReturnType<typeof liveBatch>
