import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assemble } from '../src/compose.ts'
import { make, projectSchema } from '../src/schema.ts'
import { measurements } from '../src/measurements.ts'
import { solve, frameAt } from '../src/physics.ts'

function fromText(instructions: string, am = false) {
  const build = assemble({ ...make('fall'), instructions }, [], undefined, am)
  assert.equal(build.from, 'description')
  const project = projectSchema.parse(build.scene)
  assert.equal(project.instructions, instructions)
  assert.ok(project.assembly)
  return { project, scene: project.assembly }
}

test('all three offline suggestions in both languages make the same physical setup', () => {
  for (const [en, am] of [
    ['Drop a 2 kg ball from 15 m.', '2 ኪግ ኳስ ከ15 ሜትር ጣል።'],
    ['Two balls connected by a spring.', 'በስፕሪንግ የተገናኙ ሁለት ኳሶች።'],
    ['Make a ball roll down a 30° ramp.', 'በ30 ዲግሪ ተዳፋት ላይ ኳስ አንከባልል።'],
  ]) {
    const x = fromText(en)
    const y = fromText(am, true)
    // Amharic names the ramp first. IDs follow mention order.
    assert.deepEqual(y.scene.parts.map(({ name, id, ...o }) => o), x.scene.parts.map(({ name, id, ...o }) => o))
    assert.deepEqual(y.scene.links.map(({ id, ...l }) => l), x.scene.links.map(({ id, ...l }) => l))
    assert.deepEqual(frameAt(solve(y.project), 0.5).b, frameAt(solve(x.project), 0.5).b)
  }
})

test('grouped masses follow their own shapes, including a shared release height', () => {
  for (const prompt of [
    'Drop two 3 kg balls and a 5 kg block from 12 metres on the Moon.',
    'ሁለት 3 ኪግ ኳሶች እና አንድ 5 ኪግ ሳጥን ከ12 ሜትር በጨረቃ ላይ ጣል።',
  ]) {
    const { project, scene } = fromText(prompt)
    assert.equal(project.p.g, 1.62)
    assert.deepEqual(scene.parts.map((o) => [o.shape, o.mass, o.y - o.height / 2]), [
      ['disk', 3, 12], ['disk', 3, 12], ['box', 5, 12],
    ])
    for (const o of scene.parts) assert.ok(o.supplied.includes('mass') && o.supplied.includes('y'))
  }
  const mixed = fromText('Two 3 kg balls and a block').scene.parts
  assert.deepEqual(mixed.map((o) => o.mass), [3, 3, 1])
  assert.equal(mixed[2].supplied.includes('mass'), false)
  const last = fromText('A ball and a 2.5 kg box').scene.parts
  assert.deepEqual(last.map((o) => o.mass), [1, 2.5])
})

test('spelled-out lengths, velocity and acceleration keep different units', () => {
  for (const text of [
    '2 kilograms, 7 meters, 3 metres per second, 9.81 m/s²',
    '2 ኪሎግራም፣ 7 ሜትር፣ 3 ሜ/ሰ፣ 9.81 ሜ/ሰ²',
  ]) assert.deepEqual(measurements(text, 'fall'), { m: 2, h: 7, v: 3, g: 9.81 })
  for (const q of ['A ball moving up at 3 m/s', 'ኳስ ወደ ላይ በ3 ሜ/ሰ']) {
    const body = fromText(q).scene.parts[0]
    assert.equal(body.vx, 0)
    assert.equal(body.vy, 3)
  }
})
