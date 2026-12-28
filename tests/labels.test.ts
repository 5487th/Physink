import { test } from 'node:test'
import assert from 'node:assert/strict'
import { part, type Assembly } from '../src/assembly.ts'
import { applyInkLabel, combineInk, assignLabel, clearReading } from '../src/labelBinding.ts'
import { rampInfo } from '../src/inclination.ts'
import { type InkLabel, type InkUnit } from '../src/labelOCR.ts'
import { make, type Reading } from '../src/schema.ts'
import { assemble } from '../src/compose.ts'
import { path } from '../src/outline.ts'
function label(unit: InkUnit, value: number, x = 200, y = 100): InkLabel {
  return { x, y, width: 50, height: 28, unit, value }
}
const create = (): Assembly => ({
  parts: [part('a', { x: 2, y: 4 }), part('b', { x: 4, y: 4 })],
  origin: { x: 0, y: 500 },
  pixelsPerMeter: 100,
  links: [],
  floor: true,
  duration: 8,
})
test('local values attach to the right body, retaining their estimated status until reviewed', () => {
  const original = create()
  const { scene, uses } = combineInk(original, [label('kg', 3.5, 401), label('kg', 7, 211)], [])
  assert.deepEqual(
    scene.parts.map((p) => p.mass),
    [7, 3.5],
  )
  assert.deepEqual(
    scene.parts.map((p) => p.supplied),
    [[], []],
  )
  assert.deepEqual(
    original.parts.map((p) => p.mass),
    [1, 1],
  )
  const manual = applyInkLabel(scene, { ...uses[0], label: label('kg', 6) }, true)!
  assert.deepEqual(
    manual.parts.map((p) => p.mass),
    [7, 6],
  )
  assert.deepEqual(manual.parts[1].supplied, ['mass'])
  const second = combineInk(manual, [label('kg', 10, 395)], [])
  assert.equal(second.scene.parts[1].mass, 6)
  assert.equal(second.uses[0].status, 'supplied')
})
test('reject no target, conflicting, ambiguous and out-of-range estimates without losing the scene', () => {
  const original = create()
  for (const [val, reason] of [
    [label('kg', 5, 300), 'ambiguous'],
    [label('kg', 5, 790), 'unassigned'],
    [label('°', 30), 'unassigned'],
    [label('kg', 101), 'range'],
  ] as const) {
    const { scene, uses } = combineInk(original, [val], [])
    assert.deepEqual(scene, original)
    assert.equal(uses[0].status, reason)
  }
  const duplicate = combineInk(original, [label('kg', 4), label('kg', 7)], [])
  assert.deepEqual(duplicate.scene, original)
  assert.ok(duplicate.uses.every((u) => u.status === 'ambiguous'))
  const reading: Reading = {
    kind: 'fall',
    measurements: [{ key: 'm', value: 8 }],
    design: [],
    labels: '8 kg',
    observation: 'object',
    confidence: 'low',
    question: '',
  }
  const { uses } = combineInk({ ...original, parts: [original.parts[0]] }, [label('kg', 5)], [], reading)
  assert.equal(uses[0].status, 'conflict')
})
test('measured force follows the drawn arrow and avoids introducing a second initial velocity', () => {
  const origin = { x: 210, y: 210 }
  const p = {
    ...make('ramp'),
    sheet: { origin, pixelsPerMeter: 48, floor: true },
    draft: true,
    marks: [],
  }
  const outlines = [
    { type: 'disk' as const, width: 48, height: 48, angle: 0, points: [], center: { x: 300, y: 120 } },
    path('arrow', [
      { x: 300, y: 120 },
      { x: 360, y: 40 },
    ]),
  ]
  const info = {
    engine: 'Ink' as const,
    angle: 0,
    rules: 0,
    perspective: false,
    initMs: 0,
    elapsedMs: 0,
  }
  for (const unit of ['N', 'm/s'] as const) {
    const build = assemble(p, outlines, undefined, false, false, [
      { ...info, labels: [label(unit, 10, 352, 73)] },
    ])
    const body = build.scene!.assembly!.parts[0]
    assert.deepEqual([body.fx, body.fy, body.vx, body.vy], unit === 'N' ? [6, 8, 0, 0] : [0, 0, 6, 8])
  }
})
test('an explicit ramp angle wins over a conflicting scanned angle, with source preserved', () => {
  const p = { ...make('ramp'), draft: true, marks: [], instructions: 'Incline 25°' }
  const t = path('polygon', [
    { x: 0, y: 0 },
    { x: 0, y: 200 },
    { x: 450, y: 200 },
  ])
  const build = assemble(p, [t], undefined, false, false, [
    {
      engine: 'OpenCV',
      angle: 0,
      rules: 0,
      perspective: false,
      initMs: 0,
      elapsedMs: 0,
      labels: [label('°', 40)],
    },
  ])
  assert.equal(build.inkUses?.[0].status, 'supplied')
  const angle = rampInfo(build.scene!.assembly!.parts[0])!.angle
  assert.ok(Math.abs(angle - 25) < 0.05)
})

test('move and dismiss an OCR estimate without overwriting unrelated body edits', () => {
  const a = create()
  a.parts[0].inkId = 'mark-1'
  const { scene, uses } = combineInk(a, [label('kg', 4)], [])
  const modified = { ...scene, parts: scene.parts.map((p) => ({ ...p, bounce: 0.6 })) }
  const b = assignLabel(modified, { ...uses[0], id: 'b' })!
  assert.deepEqual(
    b.scene.parts.map((o) => [o.mass, o.bounce]),
    [
      [1, 0.6],
      [4, 0.6],
    ],
  )
  const corrected = assignLabel(b.scene, { ...b.use, label: label('kg', 9) })!
  assert.equal(corrected.scene.parts[1].mass, 9)
  const undone = clearReading(corrected.scene, corrected.use)
  assert.deepEqual(
    undone.parts.map((o) => o.mass),
    [1, 1],
  )
  assert.deepEqual(undone.parts[1].supplied, [])
  const manual = { ...scene, parts: scene.parts.map((p) => ({ ...p, mass: 8 })) }
  assert.equal(clearReading(manual, uses[0]), manual)
})
test('a directionless vector is held for review until an explicit direction is chosen', () => {
  for (const unit of ['m/s', 'N'] as const) {
    const a = create()
    const { scene, uses } = combineInk(a, [label(unit, 8)], [])
    assert.equal(uses[0].status, 'direction')
    assert.deepEqual(scene, a)
    const upward = assignLabel(a, { ...uses[0], axis: { x: 0, y: 1 } })!
    const p = upward.scene.parts[0]
    assert.equal(unit === 'm/s' ? p.vy : p.fy, 8)
    assert.deepEqual(clearReading(upward.scene, upward.use), a)
  }
})
test('a dismissed ramp reading restores the initial angle and preserves unrelated objects', () => {
  const a = create()
  a.parts[0] = part('a', {
    shape: 'polygon',
    fixed: true,
    width: 4,
    height: 2,
    vertices: [
      { x: -4 / 3, y: -2 / 3 },
      { x: 8 / 3, y: -2 / 3 },
      { x: -4 / 3, y: 4 / 3 },
    ],
  })
  a.parts[1].x = 6
  const { scene, uses } = combineInk(a, [label('°', 45)], [])
  assert.ok(Math.abs(rampInfo(scene.parts[0])!.angle - 45) < 1e-5)
  const rollback = clearReading(scene, uses[0])
  assert.ok(Math.abs(rampInfo(rollback.parts[0])!.angle - rampInfo(a.parts[0])!.angle) < 1e-5)
  assert.deepEqual(rollback.parts[1], a.parts[1])
})

test('review flags a reading on protected ink without silently assigning it to a more distant object', () => {
  const scene = create()
  scene.parts[0].locked = true
  const result = combineInk(scene, [label('kg', 3)], [])
  assert.equal(result.uses[0].status, 'locked')
  assert.deepEqual(result.scene, scene)
  assert.equal(assignLabel(scene, result.uses[0]), undefined)
  assert.equal(assignLabel(scene, { ...result.uses[0], id: 'b' })?.scene.parts[1].mass, 3)
})
