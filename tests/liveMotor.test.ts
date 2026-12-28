import { test } from 'node:test'
import assert from 'node:assert/strict'
import { labExamples } from '../src/labExamples.ts'
import { liveBatch, type LiveBatch, type LiveRequest } from '../src/liveBatch.ts'
import { liveMotor } from '../src/liveMotor.ts'
import { createMotor, type Motor } from '../src/motor.ts'

const { assembly: a, p } = labExamples()[0].project
// Run the actual solver, but allow the test to deliver worker replies in a
// controlled order, including after an edit has superseded a request.
function workers() {
  const pending: (() => void)[] = []
  const started: Worker[] = []
  const terminated: Worker[] = []
  function spawn() {
    let engine: Motor
    const w = {
      terminate() {
        terminated.push(w)
      },
      postMessage(request: LiveRequest) {
        const { start, steps } = structuredClone(request)
        if (start) engine = createMotor(start.a, start.g, start.prior)
        const batch = liveBatch(engine, steps)
        const data = structuredClone(batch, {
          transfer: batch.frames.flatMap((f) => f.fluids!.map((water) => water.values.buffer)),
        })
        pending.push(() => w.onmessage!({ data } as MessageEvent<LiveBatch>))
      },
    } as unknown as Worker
    started.push(w)
    return w
  }
  return { spawn, pending, started, terminated }
}

test('buffered water agrees with every reference sample and never reports a future contact', () => {
  const w = workers()
  const m = liveMotor(a, p.g, undefined, w.spawn)
  const direct = createMotor(a, p.g)
  const history = [m.frame()]
  const samples = [direct.frame()]
  assert.equal(m.advance(history, 2, true), 0)
  assert.equal(m.advance(history, 9, true), 0)
  assert.equal(w.pending.length, 1)
  for (let i = 0; i < 200; i++) {
    w.pending.shift()?.()
    assert.equal(m.frame().t, i / 120, 'a reply alone cannot move the playhead')
    assert.equal(m.advance(history, 1, true), 1)
    samples.push(direct.advance())
    assert.deepEqual(m.frame(), direct.frame())
    assert.equal(m.impact(), direct.impact())
    assert.deepEqual(m.floorTimes, direct.floorTimes)
    assert.ok(w.pending.length <= 1)
  }
  assert.ok(m.floorTimes.some((t) => t !== null))
  assert.deepEqual(history, samples)
  assert.equal(w.started.length, 1)
  m.dispose()
  assert.deepEqual(w.terminated, w.started)
})

test('an edit discards speculative water and late responses without moving the displayed clock', () => {
  const w = workers()
  const m = liveMotor(a, p.g, undefined, w.spawn)
  const history = [m.frame()]
  m.advance(history, 8, true)
  w.pending.shift()!()
  assert.equal(m.advance(history, 8, true), 8)
  const before = m.restore()
  assert.equal(m.disturb('tank', 'pour'), true)
  assert.equal(m.frame().t, before.frame.t)
  assert.ok(m.frame().fluids![0].values.length > before.frame.fluids![0].values.length)
  assert.equal(w.terminated.length, 1)
  const after = m.restore()
  assert.equal(m.advance(history, 3, true), 0)
  w.pending.shift()!() // Previous solve finishes after the new one started.
  assert.equal(m.advance(history, 3, true), 0)
  assert.equal(m.frame(), after.frame)
  w.pending.shift()!()
  assert.equal(m.advance(history, 1, false), 1)
  assert.deepEqual(m.frame(), createMotor(a, p.g, after).advance())
  const old = m.frame()
  assert.ok(m.impulse('wood', { x: 6, y: 0 }))
  assert.equal(m.frame().t, old.t)
  assert.ok(Math.abs(m.frame().b[0].vx - old.b[0].vx - 1) < 1e-8)
  assert.equal(w.terminated.length, 2)
  m.dispose()
})

test('grabbing stays interactive and a blocked worker falls back without losing steps', () => {
  const w = workers()
  const m = liveMotor(a, p.g, undefined, w.spawn)
  const history = [m.frame()]
  assert.ok(m.grab('wood', a.parts[0]))
  m.aim({ x: 5, y: 4.25 })
  assert.equal(m.advance(history, 1, true), 1)
  assert.equal(w.started.length, 0)
  m.release()
  assert.equal(m.advance(history, 1, true), 0)
  w.started[0].onerror!(new Event('error') as ErrorEvent)
  assert.equal(m.advance(history, 1, true), 1)
  assert.equal(m.advance(history, 1, false), 1)
  assert.equal(w.started.length, 1)
  assert.deepEqual(history.map((f) => f.t), [0, 1 / 120, 2 / 120, 3 / 120])
  m.dispose()
  const blocked = liveMotor(a, p.g, undefined, () => {
    throw Error('Workers disabled')
  })
  const frames = [blocked.frame()]
  assert.equal(blocked.advance(frames, 1, true), 1)
  assert.deepEqual(frames[1], createMotor(a, p.g).advance())
})
