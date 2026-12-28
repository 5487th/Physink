import type { Body, Frame, Run } from './physics.ts'
import { frameAt } from './physics.ts'
import { round } from './schema.ts'

// A collision may be shorter than a display pixel. Sampling every Nth frame
// can hide the entire impulse. Keep measured min/max samples in time order
// for both visible objects and include the start and end of each interval.
export function chartSamples(
  run: Run,
  time: number,
  metric: keyof Body,
  first: number,
  second: number,
  limit = 600,
) {
  const frames = run.frames
  if (!frames[0]?.b[first]) return []
  const end = frames.indexOf(frameAt(run, time))
  const withSecond = !!frames[0].b[second]
  const row = (f: Frame) => ({
    t: round(f.t, 5),
    A: round(f.b[first][metric], 5),
    B: withSecond ? round(f.b[second][metric], 5) : undefined,
  })
  if (end + 1 <= limit) return frames.slice(0, end + 1).map(row)
  const bins = Math.max(1, Math.floor(limit / (withSecond ? 6 : 4)))
  const width = Math.ceil((end + 1) / bins)
  const points: ReturnType<typeof row>[] = []
  for (let begin = 0; begin <= end; begin += width) {
    const last = Math.min(begin + width - 1, end)
    let minA = begin,
      maxA = begin,
      minB = begin,
      maxB = begin
    for (let i = begin + 1; i <= last; i++) {
      const a = frames[i].b[first][metric]
      if (a < frames[minA].b[first][metric]) minA = i
      if (a > frames[maxA].b[first][metric]) maxA = i
      if (withSecond) {
        const b = frames[i].b[second][metric]
        if (b < frames[minB].b[second][metric]) minB = i
        if (b > frames[maxB].b[second][metric]) maxB = i
      }
    }
    for (const i of [...new Set([begin, minA, maxA, minB, maxB, last])].sort((a, b) => a - b))
      points.push(row(frames[i]))
  }
  return points
}
export function graphWindow(run: Run): [number, number] {
  const first = run.frames[0]?.t ?? 0
  return [first, run.duration > first ? run.duration : first + 1]
}
export function axisValue(n: number) {
  return n !== 0 && (Math.abs(n) < 0.001 || Math.abs(n) >= 1e4)
    ? n.toExponential(1)
    : String(round(n, 3))
}
