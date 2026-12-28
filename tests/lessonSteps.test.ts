import { test } from 'node:test'
import assert from 'node:assert/strict'
import katex from 'katex'
import { connect, part, type Assembly } from '../src/assembly.ts'
import { paper, water } from '../src/environment.ts'
import { relatedSteps } from '../src/lessonSteps.ts'
import { createMotor } from '../src/motor.ts'
const lab = (): Assembly => ({
  ...paper(800, 560),
  duration: 3,
  parts: [part('bob', { x: 4, y: 4, mass: 2, density: 500 })],
  links: [],
})
function check(a: Assembly) {
  const f = createMotor(a, 10).frame()
  const eq = relatedSteps(a, f, 0, 10, (en) => en)
  const am = relatedSteps(a, f, 0, 10, (_en, am) => am)
  assert.equal(eq.length, am.length)
  for (const [desc, formula, numeric] of am) {
    assert.match(desc, /[\u1200-\u137f]/)
    for (const tex of [formula, numeric]) {
      assert.doesNotMatch(tex, /NaN|undefined|Infinity/)
      katex.renderToString(tex, { throwOnError: true, trust: false })
    }
  }
  return eq
}
test('spring derivations use signed deflection, preload and unilateral limits from the selected link', () => {
  const a = lab()
  const l = { ...connect(a, 'bob', 'spring', null, { x: 4, y: 7 }), length: 2, k: 20, preload: 4 }
  a.links = [l]
  const active = check(a)
  assert.equal(active.length, 3)
  assert.match(active[1][2], /-24/)
  assert.match(active[2][2], /14\.4/)
  a.links = [{ ...l, law: 'compression' }]
  assert.match(check(a)[2][2], /approx 0/)
  a.links = [{ ...l, type: 'torsion', restAngle: 90, preload: 0 }]
  const twist = check(a)
  assert.match(twist[1][2], /31\.416/)
  assert.match(twist[2][2], /24\.674/)
})
test('predictions use the actual geometry of a ramp or the local density of a liquid and respect active layers', () => {
  const a = lab()
  a.waters = [water({ density: 1000 })]
  assert.match(check(a)[1][2], /approx 40/)
  a.parts[0].fluid = false
  assert.equal(check(a).length, 0)
  a.parts = [
    part('slope', {
      shape: 'polygon',
      fixed: true,
      x: 2,
      y: 3,
      width: 3,
      height: 3,
      vertices: [
        { x: -1, y: 2 },
        { x: -1, y: -1 },
        { x: 2, y: -1 },
      ],
    }),
  ]
  const slope = check(a)
  assert.match(slope[0][2], /approx 45/)
  assert.match(slope[1][2], /7\.071/)
  a.layers = [{ name: 'Base', id: 'main', locked: false, visible: true, simulated: false }]
  assert.equal(check(a).length, 0)
})

test('static two-rope reference is offered only for appropriate symmetric attachments', () => {
  const a = lab()
  a.links = [1, 7].map((x) => ({
    ...connect(a, 'bob', 'rope', null, { x, y: 8 }),
    length: 5,
    segments: 8,
  }))
  const eq = check(a)
  assert.equal(eq.length, 3)
  assert.match(eq[1][2], /12\.5/)
  a.links[0].length = 5.3
  assert.equal(check(a).length, 2)
  a.links[0].length = 5
  a.links[0].cutAt = 2
  assert.equal(check(a).length, 2)
  a.links[1].cutAt = 3
  assert.equal(check(a).length, 0)
})
