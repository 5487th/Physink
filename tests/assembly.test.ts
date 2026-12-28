import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import {
  connect,
  part,
  type Part,
  type Assembly,
  assemblySchema,
  distance,
  edited,
} from '../src/assembly.ts'
import { compile, trace, assemble, describedShapes } from '../src/compose.ts'
import { photoOutlines } from '../src/photo.ts'
import { vectorOutlines } from '../src/outline.ts'
import { make, projectSchema, readingSchema, type Mark } from '../src/schema.ts'
import { diagramHints, referenceMarks, exportProject, importProject } from '../src/library.ts'
import { applyChanges, command } from '../src/commands.ts'
import { simulateAssembly } from '../src/world.ts'
import { pack, unpack } from '../src/timeline.ts'
import { teachingAnswer } from '../src/teaching.ts'
import { frameAt, solve } from '../src/physics.ts'
import { validateSketch } from '../server/vision.ts'
import { schoolEngine } from '../server/school.ts'

const close = (value: number, target: number, tolerance = 0.0001) =>
  assert.ok(Math.abs(value - target) <= tolerance, value + ' vs ' + target + ' +/- ' + tolerance)
const setup = (...parts: Part[]): Assembly => ({
  parts,
  links: [],
  floor: false,
  pixelsPerMeter: 48,
  duration: 3,
})
function mark(
  type: Mark['type'],
  x: number,
  y: number,
  w: number,
  h: number,
  data: Partial<Mark> = {},
): Mark {
  return { id: crypto.randomUUID(), color: '#aeaeae', stroke: 3, rotation: 0, type, x, y, w, h, ...data }
}
test('independent, multi-body free flight agrees with analytical values within one fixed step', () => {
  const a = setup(
    part('u', { x: -3, y: 15, vx: 3, mass: 2 }),
    part('v', { x: 4, y: 8, vy: 5, vx: 1 }),
    part('p', { shape: 'box', fixed: true, y: 100 }),
  )
  const run = simulateAssembly(a, 9.81)
  const [f, p, fixed] = frameAt(run, 1).b
  close(f.vy, -9.81)
  close(f.y, 15 - 9.81 / 2, 0.042)
  close(f.x, 0)
  close(p.y, 8 + 5 - 9.81 / 2, 0.042)
  close(p.vy, 5 - 9.81)
  close(p.x, 5)
  assert.equal(fixed.energy, 0)
  assert.equal(fixed.y, 100)
  assert.equal(run.frames.length, 361)
  assert.deepEqual(run.frames, simulateAssembly(structuredClone(a), 9.81).frames)
})
test('discs exchange momentum in an elastic collision and lose energy with restitution zero', () => {
  for (const e of [1, 0, 0.25]) {
    const a = setup(
      part('a', { x: 0, y: 2, vx: 5, mass: 2, bounce: e }),
      part('b', { x: 3, y: 2, vx: -1, mass: 3, bounce: e }),
    )
    const run = simulateAssembly(a, 0)
    const [a1, b1] = frameAt(run, 1).b
    close(2 * a1.vx + 3 * b1.vx, 7)
    close(b1.vx - a1.vx, 6 * e)
    if (e === 1) close(a1.ke + b1.ke, 26.5)
    else assert.ok(a1.ke + b1.ke < 26.5)
    close(run.impact!, 1 / 3, 0.02)
  }
})
test('spring reproduces analytic displacement, conserves energy and applies equal impulses', () => {
  const a = setup(part('bob', { x: 3, y: 1 }))
  a.duration = 4
  a.links = [{ ...connect(a, 'bob', 'spring', null, { x: 0, y: 1 }), k: 4, length: 2, damping: 0 }]
  const run = simulateAssembly(a, 0)
  for (const f of run.frames) {
    close(f.b[0].x, 2 + Math.cos(2 * f.t), 0.00015)
    close(f.b[0].energy, 2, 0.00016)
  }
  const both = setup(part('u', { x: 0 }), part('v', { x: 4, mass: 2 }))
  both.links = [{ ...connect(both, 'v', 'spring', 'u'), k: 50, length: 2, damping: 0.1 }]
  const [u, v] = frameAt(simulateAssembly(both, 0), 0.25).b
  close(u.vx + 2 * v.vx, 0)
  assert.ok(u.x > 0 && v.x < 4)
})
test('rope, rigid rod, pivot, oblique contact and circular inertia', () => {
  const pivot = { x: 0, y: 8 }
  for (const type of ['rope', 'rod'] as const) {
    const a = setup(part('bob', { x: 1.8, y: 5.6 }))
    a.links = [connect(a, 'bob', type, null, pivot)]
    const r = simulateAssembly(a, 9.81)
    for (const f of r.frames) close(distance(f.b[0], pivot), 3, 0.02)
    assert.ok(frameAt(r, 1).b[0].x < 0)
  }
  const beam = setup(part('beam', { shape: 'box', x: 1, y: 8, width: 3, height: 0.2 }))
  beam.links = [connect(beam, 'beam', 'pin', null, pivot)]
  const point = frameAt(simulateAssembly(beam, 9.81), 0.4).b[0]
  assert.ok(point.angle < -0.1)
  close(distance(point, pivot), 1, 0.004)
  const disc = part('roll', { spin: 3, mass: 4, width: 2, height: 2 })
  close(simulateAssembly(setup(disc), 0).frames[0].b[0].ke, 9)
})
test('freehand concave shape keeps its cutout, fixed rail catches a falling disc', () => {
  const arm = mark('pencil', 50, 60, 0, 0, {
    points: [0, 0, 200, 0, 200, 70, 60, 70, 60, 195, 0, 195, 0, 0],
  })
  const rail = mark('line', 0, 400, 550, 0)
  const ball = mark('circle', 350, 50, 42, 42)
  const p = make('fall')
  const board = compile(p, vectorOutlines([arm, rail, ball]))!.scene
  const a = board.assembly!
  assert.equal(a.parts.length, 3)
  assert.equal(a.parts[0].vertices.length, 6)
  assert.equal(a.parts[2].shape, 'track')
  a.floor = false
  const r = solve(board)
  assert.ok(r.frames.at(-1)!.b[1].y > 0.42)
  assert.ok(r.frames.every((f) => f.b.every((b) => Number.isFinite(b.energy))))
})
test('handwriting stays annotation, notebook image and stylus versions agree on contact geometry', async () => {
  const project = JSON.parse(readFileSync('docs/Notebook ramp.json', 'utf8')).project
  const png = PNG.sync.read(readFileSync('docs/Notebook ramp.png'))
  const photo = photoOutlines(new Uint8ClampedArray(png.data), png.width, png.height)
  for (const outlines of [photo, await trace(project.marks)]) {
    const p = compile(project, outlines)!.scene
    assert.equal(p.assembly!.parts.length, 2)
    const [disc, ramp] = p.assembly!.parts
    assert.equal(disc.shape, 'disk')
    assert.equal(ramp.vertices.length, 3)
    assert.ok(ramp.fixed && !disc.fixed)
    const r = solve(p),
      b = frameAt(r, 1).b[0]
    assert.ok(b.x > disc.x + 1 && b.spin < 0)
    assert.ok(Math.abs(b.energy - r.frames[0].b[0].energy) < 0.5)
  }
})
test('four-stroke rectangle, rotated primitive and several typed mass labels', () => {
  const items = vectorOutlines([
    mark('line', 100, 100, 90, 0),
    mark('line', 190, 100, 0, 96),
    mark('line', 190, 196, -90, 0),
    mark('line', 100, 196, 0, -96),
    mark('rectangle', 300, 100, 90, 90, { rotation: 25 }),
    mark('circle', 500, 100, 60, 60),
  ])
  assert.equal(items.filter((o) => o.type === 'box').length, 2)
  const p = make('ramp')
  p.marks = [
    mark('text', 150, 110, 40, 16, { text: '3 kg' }),
    mark('text', 520, 100, 35, 17, { text: '7 kg' }),
  ]
  const a = compile(p, items)!.scene.assembly!
  assert.equal(a.parts.find((o) => o.shape === 'disk')!.mass, 7)
  assert.equal(a.parts.find((o) => o.angle === -25)!.shape, 'box')
  assert.ok(a.parts.some((o) => o.mass === 3))
})
test('mass, force arrow, drag, spring and connection endpoints derive from vectors', () => {
  const p = make('fall')
  p.marks = [
    mark('circle', 40, 30, 60, 60),
    mark('rectangle', 260, 30, 60, 60),
    mark('arrow', 80, 60, 75, 0),
    mark('text', 120, 25, 12, 10, { text: '12 N' }),
    mark('spring', 95, 60, 170, 0),
  ]
  const scene = compile(p, vectorOutlines(p.marks))!.scene
  const a = scene.assembly!
  assert.equal(a.parts[0].fx, 12)
  assert.equal(a.links[0].type, 'spring')
  assert.ok(a.links[0].a && a.links[0].b !== a.links[0].a)
  const first = solve(scene).frames[1].b
  assert.ok(first[0].vx > 0)
})
test('project save, shape validation, isolated parameter changes and energy arrays', () => {
  const p = make('circle')
  const a = setup(part('a', { x: 0, mass: 4 }), part('b', { x: 2 }))
  p.assembly = a
  const parsed = importProject(exportProject(p))
  assert.deepEqual(parsed.assembly, a)
  assert.ok(!projectSchema.safeParse({ ...parsed, assembly: { ...a, secret: 'value' } }).success)
  assert.ok(!assemblySchema.safeParse({ ...a, parts: [...a.parts, a.parts[0]] }).success)
  assert.ok(!assemblySchema.safeParse({ ...a, links: [{ ...connect(a, 'b'), a: 'bad-id' }] }).success)
  const changed = applyChanges(p, [command('double the mass', p)!])
  assert.equal(changed.assembly!.parts[0].mass, 8)
  assert.equal(changed.assembly!.parts[1].mass, 1)
  assert.equal(a.parts[0].mass, 4)
  assert.equal(edited(a.parts[0], 'width', 2).height, 2)
  assert.ok(!/authorization|credential|password|token|apikey/i.test(exportProject(p)))
})
test('development vision fixtures reject missing, nonfinite, unexpected and script properties', () => {
  const glyph = { shape: 'block', x1: 120, y1: 140, x2: 300, y2: 340, label: '5 kg' }
  const fixture = {
    labels: '5 kg',
    observation: 'A wooden block',
    confidence: 'medium',
    design: [glyph],
  }
  const r = validateSketch(fixture, '', false)
  assert.equal(r.design?.length, 1)
  for (const d of [
    undefined,
    {},
    [{ ...glyph, x2: -1 }],
    [{ ...glyph, y1: Infinity }],
    [{ ...glyph, script: 'alert(1)' }],
    [{ ...glyph, shape: 'script' }],
    new Array(33).fill(glyph),
  ]) {
    assert.throws(() => validateSketch({ ...fixture, design: d }, '', false))
    assert.equal(readingSchema.safeParse({ ...r, design: d === undefined ? null : d }).success, false)
  }
  const p = make('fall')
  p.instructions =
    'Two balls and a wooden block above a 30 degree ramp, with a flat platform below. Label the first ball 5 kg.'
  const result = assemble(p, [], r)
  assert.equal(result.scene!.assembly!.parts.length, 5)
  assert.equal(result.scene!.assembly!.parts.filter((o) => o.shape === 'disk').length, 2)
  assert.equal(result.model!.assembly!.parts.length, 1)
  assert.equal(describedShapes('Four boxes and three balls').length, 7)
})
test('school provider fixtures check approval, consent, no redirects, quotas and secret filtering', async () => {
  const key = crypto.randomUUID(),
    signal = new AbortController().signal
  const settings = {
    PHYSINK_SCHOOL_TOKEN: key,
    PHYSINK_SCHOOL_ACCESS: 'approved-free-mode',
    PHYSINK_GUARDIAN_CONSENT: 'verified',
  }
  let calls = 0
  const send: typeof fetch = async (url, init) => {
    calls++
    assert.ok(String(url).startsWith('https://api.mistral.ai/v1/'))
    assert.equal(init?.redirect, 'error')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + key)
    if (init?.method === 'GET')
      return Response.json({ id: 'school-evaluation', capabilities: { vision: true } })
    const request = JSON.parse(String(init?.body))
    assert.ok(!JSON.stringify(request).includes(key))
    assert.equal(request.response_format.type, 'json_schema')
    return Response.json({ choices: [{ message: { content: '{"answer":"example fixture"}' } }] })
  }
  const denied = schoolEngine({ ...settings, PHYSINK_GUARDIAN_CONSENT: undefined }, send)
  await assert.rejects(() => denied.verify(signal), { code: 403 })
  assert.equal(calls, 0)
  const ok = schoolEngine(settings, send)
  await ok.verify(signal)
  assert.deepEqual(await ok.complete('system', 'user', undefined, {}, signal), {
    answer: 'example fixture',
  })
  assert.equal(calls, 2)
  for (const status of [200, 401, 403, 404, 429, 503]) {
    const bad = schoolEngine(settings, async () => Response.json({ error: key }, { status }))
    await assert.rejects(
      () => bad.verify(signal),
      (e) =>
        e instanceof Error &&
        !e.message.includes(key) &&
        (status !== 429 || ('code' in e && e.code === 429)),
    )
  }
})
test('transferring the solver timeline preserves every sample, impact, spin and energy', () => {
  const a = setup(
    part('drop', { y: 6, spin: 1.37, mass: 0.5 }),
    part('block', { shape: 'box', x: 6, y: 3, angle: 38, spin: 0.8 }),
  )
  a.floor = true
  const expected = simulateAssembly(a, 9.81)
  assert.ok(expected.floorTimes!.every((t) => t !== null))
  const packed = pack(expected)
  assert.ok(packed.values.byteLength > 0)
  const sent = structuredClone(packed, { transfer: [packed.values.buffer] })
  assert.equal(packed.values.byteLength, 0)
  assert.deepEqual(unpack(sent, a), expected)
  assert.throws(() => unpack({ ...sent, values: sent.values.subarray(1) }, a))
})

test('a fixed platform stays fixed without freezing a falling object, quantities keep their units', () => {
  const p = make('ramp')
  p.instructions = 'A ball of mass 2 kg falls onto a fixed platform with drag 0.4 kg/s'
  const a = assemble(p, []).scene!.assembly!
  assert.equal(a.parts.length, 2)
  assert.deepEqual(
    a.parts.map((o) => o.fixed),
    [false, true],
  )
  close(a.parts[0].drag, 0.4)
  close(a.parts[0].mass, 2)
  p.instructions =
    'Two 3 kg balls colliding on a fixed platform. One travels right at 4 m/s and the other travels left at 2 m/s. Each has drag 0.1 kg/s'
  const b = assemble(p, []).scene!.assembly!
  assert.deepEqual(
    b.parts.map((o) => o.shape),
    ['disk', 'disk', 'box'],
  )
  assert.deepEqual(
    b.parts.slice(0, 2).map((o) => [o.mass, o.vx]),
    [
      [3, 4],
      [3, -2],
    ],
  )
  close(b.parts[1].drag, 0.1)
  assert.ok(b.parts[0].y - b.parts[0].height / 2 > b.parts[2].y + b.parts[2].height / 2)
})
test('two model mass labels remain attached by position even with reversed drawing order', () => {
  const p = make('ramp')
  p.marks = [mark('circle', 410, 10, 44, 44), mark('circle', 40, 10, 42, 42)]
  const reading = validateSketch(
    {
      confidence: 'medium',
      labels: '2 kg 6 kg',
      observation: 'Two balls',
      design: [
        { shape: 'disc', x1: 20, y1: 350, x2: 150, y2: 480, label: '2 kg' },
        { shape: 'disc', x1: 830, y1: 350, x2: 960, y2: 480, label: '6 kg' },
      ],
    },
    '',
    false,
  )
  const build = () => assemble(p, vectorOutlines(p.marks), reading).scene!.assembly!
  const a = build()
  assert.deepEqual(
    a.parts.map((o) => o.mass),
    [6, 2],
  )
  assert.ok(a.parts.every((o) => !o.supplied.includes('mass')))
  p.marks.push(mark('text', 398, 8, 54, 16, { text: '4 kg' }))
  const b = build()
  assert.deepEqual(
    b.parts.map((o) => o.mass),
    [4, 2],
  )
  assert.ok(b.parts[0].supplied.includes('mass'))
})
test('the selected-body guide distinguishes free flight, forces and resting support', () => {
  const s = make('ramp')
  s.assembly = setup(
    part('disc', { mass: 2, y: 2, bounce: 0 }),
    part('throw', { x: 10, fx: 8, mass: 4 }),
  )
  s.assembly.floor = true
  assert.match(teachingAnswer(s, 0.2, false), /Gravity alone/)
  assert.match(teachingAnswer(s, 1.9, false), /forces balance/)
  assert.match(teachingAnswer(s, 1.9, false), /Other forces ≈ \(0, 19.62\) N/)
  assert.match(teachingAnswer(s, 0.2, false, false, 1), /Applied \(8, 0\) N/)
})

test('rolling disc and frictionless slider on a drawn incline have distinct accelerations', () => {
  const angle = Math.PI / 6,
    slope = -Math.tan(angle)
  const rail = part('rail', {
    shape: 'track',
    fixed: true,
    x: 0,
    y: 0,
    friction: 1,
    bounce: 0,
    width: 40,
    height: 40 * Math.abs(slope),
    vertices: [
      { x: -20, y: -20 * slope },
      { x: 20, y: 20 * slope },
    ],
  })
  for (const shape of ['disk', 'box'] as const) {
    const moving = part('body', {
      shape,
      mass: 3,
      x: 0,
      y: 0.51 / Math.cos(angle),
      angle: -30,
      friction: shape === 'disk' ? 1 : 0,
      bounce: 0,
    })
    const r = simulateAssembly(setup(moving, rail), 9.81)
    const p = frameAt(r, 1).b[0],
      q = frameAt(r, 0.5).b[0]
    const expected = 9.81 * Math.sin(angle) * (shape === 'disk' ? 2 / 3 : 1)
    close((p.speed - q.speed) * 2, expected, 0.045)
    if (shape === 'disk') close(p.speed, -p.spin * 0.5, 0.035)
    else close(p.spin, 0, 0.02)
  }
})
test('a new sketch layer keeps material edits on the original mark and accepts a fresh typed correction', () => {
  const p = make('fall')
  p.marks = [mark('circle', 100, 150, 40, 40)]
  const original = assemble(p, vectorOutlines(p.marks)).scene!
  const o = original.assembly!.parts[0]
  original.assembly!.parts[0] = edited(o, 'mass', 3.5)
  const next = importProject(exportProject(original))
  next.draft = true
  next.marks.unshift(mark('circle', 380, 140, 60, 60))
  const retrace = () => assemble(next, vectorOutlines(next.marks)).scene!.assembly!.parts
  assert.deepEqual(
    retrace().map((o) => o.mass),
    [1, 3.5],
  )
  next.marks.push(mark('text', 100, 100, 40, 24, { text: '7 kg' }))
  assert.deepEqual(
    retrace().map((o) => o.mass),
    [1, 7],
  )
})
test('a dynamic rod and disc agree with the small-angle pendulum period', () => {
  const a = setup(part('bob', { x: 3 * Math.sin(0.04), y: 5 - 3 * Math.cos(0.04) }))
  a.duration = 5
  a.links = [connect(a, 'bob', 'rod', null, { x: 0, y: 5 })]
  const run = simulateAssembly(a, 9.81)
  const f = run.frames.find((f, i) => i > 0 && f.b[0].x <= 0)
  assert.ok(f)
  close(f.t, (Math.PI / 2) * Math.sqrt(3 / 9.81), 0.009)
})

test('review and AI hints exclude hidden layers, transparent and joined source labels', () => {
  const p = make('ramp')
  const label = (id: string, patch: Partial<Mark> = {}): Mark => ({
    id,
    x: 1,
    y: 2,
    w: 20,
    h: 20,
    color: '#772387',
    stroke: 3,
    type: 'text',
    rotation: 0,
    text: id,
    ...patch,
  })
  p.marks = [
    label('visible'),
    label('occluded', { visible: false }),
    label('transparent', { opacity: 0 }),
    label('merged', { joinedInto: 'visible' }),
    label('private', { layer: 'notes' }),
  ]
  p.sheet = {
    floor: true,
    pixelsPerMeter: 48,
    layers: [
      { id: 'main', name: 'Main', visible: true, locked: false, simulated: true },
      { id: 'notes', name: 'Notes', visible: false, locked: false, simulated: true },
    ],
  }
  const hints = diagramHints(p, [], [{ x: 1, y: 0, width: 5, height: 5, unit: 'kg', value: 77 }])
  assert.deepEqual(
    referenceMarks(p.marks, p.sheet).map((m) => m.id),
    ['visible'],
  )
  assert.equal(hints, 'label: visible')
  assert.equal(p.marks.length, 5)
})
