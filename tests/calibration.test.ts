import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connect, part, type Assembly, assemblySchema } from '../src/assembly.ts'
import { rescale } from '../src/inclination.ts'
import { paper, water, toPaper } from '../src/environment.ts'
import { captions } from '../src/captions.ts'

test('scene scale recalibrates all spatial data together, preserving measurements in SI and angular stops', () => {
  const scene: Assembly = {
    ...paper(800, 560),
    ground: { x: 7, y: 2, width: 16, friction: 0.4, bounce: 0.6, infinite: false },
    walls: { enabled: true, x: 4, y: 1, width: 14, height: 7 },
    waters: [
      water({
        width: 8,
        height: 2,
        x: 4,
        y: 1,
        model: 'particles',
        initialFluid: { values: [3, 2, 0.5, -0.7], step: 0.6, seed: 1, feed: 0, sink: 0 },
      }),
    ],
    parts: [
      part('a', { x: 3, y: 4, pivotX: 0.2, pivotY: -0.6, vx: 2, fy: 5, mass: 4 }),
      part('b', { x: 5, y: 5 }),
    ],
    links: [],
    duration: 8,
  }
  scene.links.push(
    {
      ...connect(scene, 'a', 'rope', 'b'),
      offsetA: { x: 0.5, y: -0.75 },
      segments: 2,
      initialNodes: [{ x: 3, y: 5, vx: 1, vy: 2 }],
    },
    {
      ...connect(scene, 'a', 'pulley', 'b'),
      ratio: 2,
      groundA: { x: 3, y: 7 },
      groundB: { x: 5, y: 7 },
    },
    { ...connect(scene, 'a', 'pin'), lower: -30, upper: 45 },
    { ...connect(scene, 'a', 'slider'), lower: -2, upper: 8 },
    { ...connect(scene, 'b', 'spring'), lower: 1, upper: 3 },
  )
  const input = structuredClone(scene)
  const scaled = assemblySchema.parse(rescale(scene, scene.pixelsPerMeter * 2))
  const [body] = scaled.parts
  assert.deepEqual(toPaper(scaled, body), toPaper(scene, scene.parts[0]))
  assert.deepEqual(toPaper(scaled, scaled.ground!), toPaper(scene, scene.ground!))
  assert.equal(scaled.ground!.width, 8)
  assert.equal(scaled.walls!.height, 3.5)
  assert.deepEqual([body.pivotX, body.pivotY, body.vx, body.fy, body.mass], [0.1, -0.3, 2, 5, 4])
  const [rope, pulley, pin, slider, spring] = scaled.links
  assert.deepEqual(rope.offsetA, { x: 0.25, y: -0.375 })
  assert.deepEqual(rope.initialNodes, [{ x: 1.5, y: 2.5, vx: 1, vy: 2 }])
  assert.deepEqual(pulley.groundB, { x: 2.5, y: 3.5 })
  assert.deepEqual(
    [pin.lower, pin.upper, slider.lower, slider.upper, spring.lower, spring.upper],
    [-30, 45, -1, 4, 0.5, 1.5],
  )
  assert.deepEqual(scaled.waters![0].initialFluid!.values, [1.5, 1, 0.5, -0.7])
  assert.equal(scaled.waters![0].initialFluid!.step, 0.3)
  assert.deepEqual(scene, input)
  assert.deepEqual(JSON.parse(JSON.stringify(rescale(scaled, scene.pixelsPerMeter))), input)
})

test('vector captions near a tank or a second measurement stay in view and clear adjacent text', () => {
  const tags = captions(224, 130)
  tags.reserve(34, 48, 130, 23)
  const anchors = [{ x: 12, y: 55 }]
  const placed = ['12 m/s', '3.7 m/s²', '112 N'].map((s) => tags.place(s, anchors))
  assert.ok(placed.every((p) => p && p.x > 23 && p.y > 10 && p.y < 130 && (p.y <= 41 || p.y >= 84)))
  for (const [i, p] of placed.entries())
    for (const next of placed.slice(i + 1))
      assert.ok(Math.abs(p!.y - next!.y) >= 19 || Math.abs(p!.x - next!.x) > 46)
})
