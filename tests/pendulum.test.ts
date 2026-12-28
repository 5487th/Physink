import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assemble, describedShapes } from '../src/compose.ts'
import { connect, distance, part, type Assembly } from '../src/assembly.ts'
import { paper, water } from '../src/environment.ts'
import { blank, importProject, exportProject } from '../src/library.ts'
import { doublePendulum, doublePendulumRequest } from '../src/pendulum.ts'
import { editInput, op } from '../src/editSchema.ts'
import { localEdit } from '../src/offlineEdits.ts'
import { applyPlan } from '../src/patch.ts'
import { createMotor } from '../src/motor.ts'
import { hz } from '../src/physics.ts'
import { planEdit } from '../server/editor.ts'
import { validateSketch } from '../server/vision.ts'

const wrong = validateSketch(
  {
    labels: '',
    observation: 'Ramp and platform.',
    confidence: 'high',
    design: [
      { shape: 'ramp-right', x1: 10, y1: 10, x2: 500, y2: 440, label: '' },
      { shape: 'platform', x1: 550, y1: 460, x2: 940, y2: 490, label: '' },
    ],
  },
  '',
  false,
)

function chain(a: Assembly) {
  const [upper, lower] = a.parts.slice(-2)
  const [p, q] = a.links.slice(-2)
  assert.ok(!upper.fixed && !lower.fixed)
  assert.deepEqual([upper.shape, lower.shape], ['disk', 'disk'])
  assert.deepEqual([p.type, p.a, p.b], ['rod', null, upper.id])
  assert.deepEqual([q.type, q.a, q.b], ['rod', upper.id, lower.id])
  assert.ok(Math.abs(distance(p, upper) - p.length) < 1e-10)
  assert.ok(Math.abs(distance(upper, lower) - q.length) < 1e-10)
}

test('a double pendulum always has one pivot, two disks and two connected rods even with a wrong AI layout', () => {
  for (const instructions of [
    'a double pendulum',
    'make me a double penindulum',
    'Create a double-pendulum',
    'simulate a two-link pendulum',
    'set up a double pendulum',
    'ድርብ ፔንዱለም',
  ]) {
    assert.equal(doublePendulumRequest(instructions), 'new')
    assert.deepEqual(
      describedShapes(instructions).map((o) => o.type),
      ['disk', 'disk', 'rod', 'rod'],
    )
    const result = assemble({ ...blank(false), instructions }, [], wrong)
    const scene = importProject(exportProject(result.scene!))
    assert.equal(scene.kind, 'pendulum')
    assert.equal(scene.assembly?.parts.length, 2)
    assert.equal(scene.assembly.links.length, 2)
    assert.equal(scene.assembly.waters, undefined)
    assert.equal(result.model, undefined)
    chain(scene.assembly)
  }
})

test('two real moving masses retain rod lengths and clear the floor for the whole experiment', () => {
  const a = doublePendulum('double pendulum', false)
  const motor = createMotor(a, 9.81)
  const moved = [0, 0]
  for (let tick = 0; tick < a.duration * hz; tick++) {
    motor.advance()
    const { b } = motor.frame()
    for (let i = 0; i < 2; i++) {
      const start = i ? b[0] : a.links[0]
      assert.ok(Math.abs(distance(start, b[i]) - a.links[i].length) < 0.005)
      assert.ok(b[i].y > a.parts[i].height / 2)
      moved[i] = Math.max(moved[i], distance(b[i], a.parts[i]))
    }
  }
  assert.ok(moved.every((v) => v > 1))
})

test('dimensions and angles are respected and editing or explaining a pendulum does not create one', () => {
  const a = doublePendulum(
    'double pendulum with 1.2 and 1.6 m rods, 2 and 4 kg bobs at 40° and -20°',
    false,
  )
  chain(a)
  assert.deepEqual(
    a.parts.map((b) => b.mass),
    [2, 4],
  )
  assert.deepEqual(
    a.links.map((l) => l.length),
    [1.2, 1.6],
  )
  assert.ok(a.parts[0].x > a.links[0].x && a.parts[1].x < a.parts[0].x)
  for (const q of [
    'double the pendulum length',
    'explain a double pendulum',
    'set the double pendulum mass',
    'what is a double pendulum?',
    'show the energy of the double pendulum',
    'remove the double pendulum',
    'make the double pendulum heavier',
    'double the mass of @B1',
    'a simple pendulum',
  ])
    assert.equal(doublePendulumRequest(q), undefined)
  assert.throws(() => doublePendulum('double pendulum with a -1 m rod', false))
  assert.throws(() => doublePendulum('double pendulum with 500 kg masses', false))
  assert.equal(
    assemble({ ...blank(false), instructions: 'a simple pendulum' }, []).scene?.assembly?.parts.length,
    1,
  )
})

test('explicit add preserves existing objects and rejects unrelated AI additions', async () => {
  const base: Assembly = {
    ...paper(840, 560),
    parts: [part('old', { name: 'Ball', x: 2, y: 4 })],
    links: [],
    duration: 8,
    waters: [water()],
  }
  base.links.push(connect(base, 'old', 'rod'))
  const { kind, p, rolling } = blank(false)
  const d = editInput.parse({
    setup: { kind, p, rolling, assembly: base },
    instruction: 'add a double pendulum',
    selected: ['B1'],
    mentioned: [],
    recent: [],
    history: [],
    vectors: '',
    time: 0,
    samples: [],
    playing: false,
    live: false,
    am: false,
  })
  const built = localEdit(d)
  assert.deepEqual(
    built,
    await planEdit(
      d,
      new AbortController().signal,
      async () => {
        throw new Error('unexpected AI call')
      },
      true,
    ),
  )
  const result = applyPlan(d, built).setup.assembly!
  chain(result)
  assert.equal(base.parts.length, 1)
  assert.equal(result.parts.length, 3)
  assert.deepEqual(result.parts[0], base.parts[0])
  assert.deepEqual(result.links[0], base.links[0])
  assert.deepEqual(result.waters, base.waters)
  for (const kind of ['ramp', 'platform', 'water'])
    assert.throws(() => applyPlan(d, { note: '', edits: [op('add', [], kind)] }))
  assert.throws(() => applyPlan({ ...d, instruction: 'Add a block' }, built))
})
