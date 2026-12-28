import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { liveMotor } from './liveMotor'
import type { LiveState } from './dynamics'
import type { Assembly, Point } from './assembly'
export type Grip = {
  grab: (id: string, p: Point) => boolean
  aim: (p: Point) => void
  release: () => void
}
import { hz, type Frame, type Run } from './physics'

const windowSize = 20 * hz
type LiveOptions = {
  enabled: boolean
  a?: Assembly
  g: number
  speed: number
  playing: boolean
  lite: boolean
  seed: RefObject<LiveState | undefined>
}
type Active = { motor: ReturnType<typeof liveMotor>; a: Assembly; g: number; frames: Frame[] }
function reading({ a, frames, motor }: Active): Run {
  const f = frames.at(-1)!
  const points = f.b.length ? f.b : [{ x: a.waters?.[0]?.x ?? 0, y: a.waters?.[0]?.y ?? 0 }]
  // Only sampled data goes to the live graph. Extrema for What If are
  // computed separately over both complete, reproducible recorded runs.
  return {
    assembly: a,
    frames,
    duration: f.t,
    impact: motor.impact(),
    floorTimes: motor.floorTimes,
    flightTime: null,
    minX: Math.min(...points.map((b) => b.x)),
    maxX: Math.max(...points.map((b) => b.x)),
    minY: Math.min(...points.map((b) => b.y)),
    maxY: Math.max(...points.map((b) => b.y)),
    maxHeight: Math.max(...points.map((b) => b.y)),
    distance: 0,
    range: 0,
  }
}
export function useLive({ enabled, a, g, speed, playing, lite, seed }: LiveOptions) {
  const session = useRef<Active | undefined>(undefined)
  const [result, setResult] = useState<Run>()
  const [failed, fail] = useState(false)
  useLayoutEffect(() => () => session.current?.motor.dispose(), [])
  const publish = useCallback((current: Active) => {
    session.current = current
    setResult(reading(current))
    fail(false)
  }, [])
  const begin = useCallback(
    (prior?: LiveState, history?: Frame[]) => {
      session.current?.motor.dispose()
      if (!enabled || !a || (!a.parts.length && !a.waters?.some((w) => w.model === 'particles'))) {
        session.current = undefined
        setResult(undefined)
        fail(false)
        return
      }
      try {
        const motor = liveMotor(a, g, prior)
        publish({ motor, a, g, frames: history ? [...history, motor.frame()] : [motor.frame()] })
      } catch {
        session.current = undefined
        setResult(undefined)
        fail(true)
      }
    },
    [enabled, a, g, publish],
  )
  useLayoutEffect(() => {
    const current = session.current
    if (!seed.current && current && current.a === a && current.g === g && enabled) return
    const previous = seed.current ?? current?.motor.restore()
    seed.current = undefined
    begin(previous)
  }, [begin, seed])
  const advance = useCallback(
    (steps = 1, automatic = false) => {
      const current = session.current
      if (!current) return 0
      try {
        const completed = current.motor.advance(current.frames, steps, automatic)
        if (!completed) return 0
        if (current.frames.length > windowSize + 1)
          current.frames.splice(0, current.frames.length - windowSize - 1)
        publish(current)
        return completed
      } catch {
        current.motor.dispose()
        fail(true)
        session.current = undefined
        return 0
      }
    },
    [publish],
  )
  const seek = useCallback(
    (time: number) => {
      const cur = session.current
      if (!cur) return
      const i = Math.max(0, Math.min(cur.frames.length - 1, Math.round((time - cur.frames[0].t) * hz)))
      begin({ assembly: cur.a, frame: cur.frames[i] }, cur.frames.slice(0, i))
    },
    [begin],
  )
  useLayoutEffect(() => {
    if (!enabled || !playing || !a || failed) return
    let previous = performance.now(),
      spare = 0,
      id = 0
    function tick(now: number) {
      if (now > previous && (!lite || now - previous >= 32)) {
        // Carry fractional and unfinished steps across repaints. Bound the
        // backlog after a hidden tab or a slow device, without skipping samples.
        spare = Math.min(spare + ((now - previous) / 1000) * hz * speed, 1 + 0.08 * hz * speed)
        previous = now
        const steps = Math.floor(spare)
        if (steps) spare -= advance(steps, true)
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, enabled, speed, lite, advance, a, failed])
  const release = useCallback(() => session.current?.motor.release(), [])
  useEffect(() => {
    if (!playing) release()
    window.addEventListener('blur', release)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('blur', release)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      release()
    }
  }, [playing, release])
  const grip: Grip = {
    grab: (id, p) => session.current?.motor.grab(id, p) ?? false,
    aim: (p) => session.current?.motor.aim(p),
    release,
  }
  function impulse(id: string, j: Point) {
    const cur = session.current
    if (!cur || !cur.motor.impulse(id, j)) return false
    cur.frames[cur.frames.length - 1] = cur.motor.frame()
    publish(cur)
    return true
  }
  function disturb(...args: Parameters<Active['motor']['disturb']>) {
    const cur = session.current
    if (!cur || !cur.motor.disturb(...args)) return false
    cur.frames[cur.frames.length - 1] = cur.motor.frame()
    publish(cur)
    return true
  }
  return {
    grip,
    impulse,
    disturb,
    snapshot: () => session.current?.motor.restore(),
    run: result?.assembly === a ? result : undefined,
    failed,
    advance,
    seek,
    restart: () => begin(),
  }
}
