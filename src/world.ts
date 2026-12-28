import { hz, type Frame, type Run } from './physics.ts'
import { active, distance, type Assembly } from './assembly.ts'
import { createMotor } from './motor.ts'
const runs = new WeakMap<Assembly, Map<number, Run>>()
const recent: Assembly[] = []
export function simulateAssembly(a: Assembly, g: number): Run {
  const cached = runs.get(a)?.get(g)
  if (cached) return cached
  const motor = createMotor(a, g)
  const frames: Frame[] = []
  const focus = active(a)
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    maxHeight = -Infinity,
    travel = 0
  for (let step = 0; step <= a.duration * hz; step++) {
    const frame = step ? motor.advance() : motor.frame()
    for (const b of frame.b) {
      minX = Math.min(minX, b.x)
      maxX = Math.max(maxX, b.x)
      minY = Math.min(minY, b.y)
      maxY = Math.max(maxY, b.y)
    }
    if (step) travel += distance(frames[step - 1].b[focus], frame.b[focus])
    maxHeight = Math.max(maxHeight, frame.b[focus].y)
    frames.push(frame)
  }
  const floorTimes = motor.floorTimes,
    impact = motor.impact(),
    floorHit = floorTimes[focus]
  const result: Run = {
    frames,
    floorTimes,
    assembly: a,
    duration: a.duration,
    minX,
    maxX,
    minY,
    maxY,
    maxHeight,
    distance: travel,
    flightTime: floorHit,
    range: frames.at(-1)!.b[focus].x - frames[0].b[focus].x,
    impact,
  }
  storeRun(a, g, result)
  return result
}
export function cachedRun(a: Assembly, g: number) {
  return runs.get(a)?.get(g)
}
export function storeRun(a: Assembly, g: number, result: Run) {
  const memo = runs.get(a) ?? new Map<number, Run>()
  if (memo.size >= 2 && !memo.has(g)) memo.delete(memo.keys().next().value!)
  memo.set(g, result)
  runs.set(a, memo)
  if (!recent.includes(a)) recent.push(a)
  if (recent.length > 4) runs.delete(recent.shift()!)
}
