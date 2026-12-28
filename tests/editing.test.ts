import { test } from 'node:test'
import assert from 'node:assert/strict'
import { make, type Setup } from '../src/schema.ts'
import { aliases, editInput, editSchema, op, references, type EditInput } from '../src/editSchema.ts'
import { part, connect } from '../src/assembly.ts'
import { localEdit } from '../src/offlineEdits.ts'
import { applyPlan } from '../src/patch.ts'
import { editContext, planEdit } from '../server/editor.ts'
function sample() {
  const { kind, p, rolling } = make('ramp')
  const setup: Setup = {
    kind,
    p,
    rolling,
    assembly: {
      floor: true,
      duration: 8,
      pixelsPerMeter: 48,
      parts: [
        part('first', { name: 'Ball 1', x: 1, y: 5, mass: 2 }),
        part('slope', {
          name: 'Ramp 1',
          x: 3,
          y: 1,
          shape: 'polygon',
          vertices: [
            { x: -2, y: -1 },
            { x: 4, y: -1 },
            { x: -2, y: 2 },
          ],
          width: 6,
          height: 3,
          fixed: true,
        }),
      ],
      links: [],
    },
  }
  const data: EditInput = {
    setup,
    selected: ['B1'],
    mentioned: [],
    recent: [],
    instruction: 'Double the mass',
    history: [],
    time: 0,
    samples: [],
    am: false,
    playing: false,
    live: false,
    vectors: 'disc 132 45',
  }
  return data
}
function edit(d: EditInput, instruction: string, selected: string[] = []) {
  const input = {
    ...d,
    instruction,
    selected,
    mentioned: references(instruction, aliases(d.setup.assembly)).mentioned,
  }
  const proposal = localEdit(input)
  assert.ok(proposal, instruction)
  const result = applyPlan(input, proposal)
  const recent = aliases(result.setup.assembly)
    .filter((t) => result.focus.includes(t.id))
    .map((t) => t.token)
  return {
    data: { ...input, setup: result.setup, recent, history: [...d.history, instruction].slice(-4) },
    a: result.setup.assembly!,
    result,
  }
}
test('compound offline edit sequence preserves the first mass, unrelated geometry and joint IDs', () => {
  const original = sample()
  const copy = edit(original, 'Add another ball that is twice as heavy.', ['B1'])
  assert.equal(copy.a.parts[2].mass, 4)
  assert.deepEqual(copy.a.parts.slice(0, 2), original.setup.assembly!.parts)
  const linked = edit(copy.data, 'Connect the two balls with a rope.')
  const rope = linked.a.links[0]
  assert.equal(rope.type, 'rope')
  assert.ok(rope.a)
  assert.equal(rope.segments, 10)
  const longer = edit(linked.data, 'Make the rope longer.')
  assert.ok(longer.a.links[0].length > rope.length)
  assert.equal(longer.a.links[0].id, rope.id)
  const slope = edit(longer.data, 'Remove friction from the ramp.')
  assert.equal(slope.a.parts[1].friction, 0)
  const water = edit(slope.data, 'Add water at the bottom.')
  assert.equal(water.a.waters!.length, 1)
  const shown = edit(water.data, 'Now show me the forces acting on both balls.')
  assert.equal(shown.result.overlays['Net force'], true)
  assert.equal(shown.result.focus.length, 2)
  assert.deepEqual(shown.a.parts[0], original.setup.assembly!.parts[0])
  const heavier = edit(water.data, 'Double the mass of the heavier ball')
  assert.equal(heavier.a.parts[2].mass, 8)
  const moved = edit(heavier.data, 'Move @Ball1 right by 2 m')
  assert.equal(moved.a.parts[0].x, 3)
  const moon = edit(moved.data, 'የጨረቃ ስበት ተጠቀም')
  assert.equal(moon.data.setup.p.g, 1.62)
})
test('explicit references disambiguate object names, override the current selection and persist across operations', () => {
  const first = edit(sample(), 'Duplicate this ball', ['B1'])
  const link = edit(first.data, 'Connect @Ball2 and @Ball1 with a pulling spring', ['B2'])
  assert.equal(link.a.links[0].law, 'extension')
  assert.equal(link.a.links[0].a, 'first')
  const strong = edit(link.data, 'Set the spring constant to 27')
  assert.equal(strong.a.links[0].k, 27)
  const edited = edit(strong.data, 'Set @Ball2 mass to 8 kg', ['B1'])
  assert.equal(edited.a.parts[2].mass, 8)
  assert.equal(edited.a.parts[0].mass, 2)
  const list = aliases(edited.a)
  assert.deepEqual(references('connect @Ball2 and @Ball1', list).mentioned, ['B3', 'B1'])
  assert.deepEqual(references('select @Missing', list).unknown, ['Missing'])
})
test('operation compiler rejects untrusted keys, impossible targets, unrelated deletes, locks and invalid ranges atomically', () => {
  const d = sample(),
    a = d.setup.assembly!
  assert.equal(
    editSchema.safeParse({ edits: [{ ...op('copy', ['B1'], 'mass', 2), script: 'bad' }], note: '' })
      .success,
    false,
  )
  assert.equal(editInput.safeParse({ ...d, selected: ['B10'] }).success, false)
  for (const bad of [
    op('set', ['B1'], 'constructor', 32),
    op('set', ['W1'], 'density', 0),
    op('set', ['J2'], 'length', 5),
    op('remove', ['B2']),
    op('set', ['world'], 'g', -3),
    op('scale', ['B1'], 'mass', 500),
    op('connect', ['B2', 'B2'], 'rope'),
    op('set', ['last'], 'x', 1),
    op('set', ['B1'], 'vx', NaN),
  ])
    assert.throws(() => applyPlan(d, { note: '', edits: [op('set', ['B1'], 'mass', 3), bad] }))
  assert.equal(a.parts[0].mass, 2)
  a.parts[0].locked = true
  assert.throws(() => applyPlan(d, { note: '', edits: [op('set', ['B1'], 'mass', 4)] }))
  assert.equal(localEdit({ ...d, instruction: 'Why does it fall?' }), undefined)
  const question = { ...d, instruction: 'What if I double the mass?' }
  const variant = localEdit(question)
  assert.equal(variant?.edits[0].action, 'compare')
  assert.throws(() => applyPlan(question, variant!), 'a locked object should stay locked in a variant')
})
test('development fixture exercises remote edit prompt context, JSON parsing and target validation', async () => {
  const d = sample(),
    a = d.setup.assembly!
  a.links = [connect(a, 'first', 'rope')]
  d.history = ['Put the ball above the ramp']
  d.instruction = 'Double the mass of @Ball1'
  d.mentioned = ['B1']
  const context = editContext(d, false)
  assert.ok(!context.includes(a.links[0].id))
  assert.match(context, /Ball 1/)
  assert.match(context, /rope/)
  assert.match(context, /above the ramp/)
  assert.match(context, /disc 132/)
  const plan = { note: 'The mass would double.', edits: [op('scale', ['B1'], 'mass', 2)] }
  const result = await planEdit(
    d,
    new AbortController().signal,
    async (system, user, image, schema) => {
      assert.ok(system.includes('proposed minimal edit'))
      assert.equal(image, undefined)
      assert.match(user, /Double the mass of B1/)
      assert.ok(JSON.stringify(schema).includes('B1'))
      return plan
    },
    false,
  )
  assert.equal(applyPlan(d, result).setup.assembly!.parts[0].mass, 4)
  await assert.rejects(
    planEdit(
      d,
      new AbortController().signal,
      async () => ({ note: '', edits: [{ action: 'set' }] }),
      true,
    ),
  )
  await assert.rejects(
    planEdit(
      d,
      new AbortController().signal,
      async () => ({ note: '', edits: [op('set', ['B6'], 'mass', 4)] }),
      false,
    ),
  )
  const unrelated = {
    note: 'Unrelated target',
    edits: [op('set', ['B1'], 'mass', 4), op('set', ['B2'], 'friction', 0)],
  }
  assert.throws(() => applyPlan(d, unrelated))
  await assert.rejects(
    planEdit(
      { ...d, instruction: 'Double the mass', mentioned: [], selected: ['B1'] },
      new AbortController().signal,
      async () => unrelated,
      false,
    ),
  )
  assert.deepEqual(
    a.parts.map((o) => o.mass),
    [2, 1],
  )
})

test('What If is isolated even when a model misses the comparison action and is never implicit for an ordinary edit', () => {
  const d = { ...sample(), instruction: 'What if I double the mass?' }
  const mass = op('scale', ['B1'], 'mass', 2)
  for (const edits of [[op('compare'), mass], [mass]]) {
    const p = applyPlan(d, { note: '', edits })
    assert.equal(p.comparison, true)
    assert.equal(p.setup.assembly!.parts[0].mass, 4)
    assert.equal(d.setup.assembly!.parts[0].mass, 2)
  }
  assert.throws(() => applyPlan(sample(), { note: '', edits: [op('compare'), mass] }))
  assert.throws(() => applyPlan(d, { note: '', edits: [op('compare'), op('playback', [], 'restart')] }))
  assert.throws(() => applyPlan(d, { note: '', edits: [mass, op('compare')] }))
  assert.equal(localEdit({ ...d, instruction: 'አነጻጽር የጨረቃ ስበት ተጠቀም' })?.edits[1]?.value, 1.62)
})
test('one approval can change materials, moments, water physics, connections and the playback rate with validation', () => {
  const d = sample()
  const plan = (...edits: ReturnType<typeof op>[]) => applyPlan(d, { note: '', edits })
  const result = plan(
    op('set', ['B1'], 'torque', 3),
    op('material', ['B1'], 'wood'),
    op('collider', ['B1'], 'disk'),
    op('add', [], 'water', 0.7),
    op('set', ['last'], 'emit', 1),
    op('connect', ['B1'], 'rope'),
    op('cut', ['last'], 'none', 5),
    op('playback', [], 'speed', 0.25),
  )
  const a = result.setup.assembly!
  assert.equal(a.parts[0].torque, 3)
  assert.equal(a.parts[0].material, 'wood')
  assert.equal(a.waters?.[0].fill, 0.7)
  assert.equal(a.waters?.[0].emit, 1)
  assert.equal(a.links[0].cutAt, 5)
  assert.equal(result.playback?.speed, 0.25)
  assert.deepEqual(a.parts[1], d.setup.assembly!.parts[1])
  assert.equal(d.setup.assembly!.waters, undefined)
  for (const bad of [
    op('set', ['B1'], '__proto__', 1),
    op('playback', ['B1'], 'play'),
    op('playback', [], 'speed', 3),
    op('connect', ['B1'], 'pulley'),
    op('collider', ['B1'], 'unknown'),
    op('set', ['B1'], 'fluid', 2),
    op('set', ['B1'], 'mass', -1),
  ])
    assert.throws(() => plan(bad))
})
test('removing an object cannot silently break a locked joint or change a different named target', () => {
  const d = sample(),
    a = d.setup.assembly!
  a.links = [{ ...connect(a, 'first', 'rope'), locked: true }]
  const withMention = { ...d, mentioned: ['B1'], instruction: 'Remove @B1' }
  for (const target of ['B1', 'B2'])
    assert.throws(() => applyPlan(withMention, { note: '', edits: [op('remove', [target])] }))
  assert.equal(a.links.length, 1)
  assert.equal(a.parts.length, 2)
})
test('measured links and fluid fields use existing typed aliases and reject unrelated or invalid samples', () => {
  const d = sample(),
    a = d.setup.assembly!
  a.links = [connect(a, 'first', 'spring')]
  const measure = { id: 'J1', force: 2, travel: 0.1, torque: 0, energy: 0.1, broken: 0 }
  const frame = { ...d, jointSamples: [measure] }
  assert.ok(editInput.safeParse(frame).success)
  for (const id of ['B1', 'J2', 'W1', 'world'])
    assert.equal(editInput.safeParse({ ...frame, jointSamples: [{ ...measure, id }] }).success, false)
  assert.equal(
    editInput.safeParse({ ...frame, waterSamples: [{ id: 'W1', speed: 1, area: 4, particles: 38 }] })
      .success,
    false,
  )
})

test('case-insensitive mentions cannot be hijacked by an object named like another target', () => {
  const d = sample()
  const a = d.setup.assembly!
  a.parts[0].name = 'b2'
  a.parts[1].name = 'Ground'
  a.parts.push(part('third', { name: 'wOrld' }))
  a.parts.push(part('fourth', { name: 'gRoUnD' }))
  const list = aliases(a)
  assert.deepEqual(references('@B2 @ground @WoRLD @b1', list).mentioned, ['B2', 'ground', 'world', 'B1'])
  assert.deepEqual(references('@b2_2 @Ground_2 @World_2 @Ground_3', list).mentioned, [
    'B1',
    'B2',
    'B3',
    'B4',
  ])
  for (const item of list) assert.deepEqual(references('@' + item.handle, list).mentioned, [item.token])
})

test('whole-scene selection retains mixed body and joint references above 32 items', () => {
  const d = sample()
  const a = d.setup.assembly!
  a.parts = Array.from({ length: 32 }, (_, i) => part('ball-' + i))
  a.links = [connect(a, 'ball-0', 'rope')]
  const selected = aliases(a).map((t) => t.token)
  const valid = editInput.parse({ ...d, selected })
  assert.equal(valid.selected.length, 35)
  assert.ok(valid.selected.includes('J1'))
  assert.ok(!editInput.safeParse({ ...valid, selected: [...selected, 'J1'] }).success)
})
