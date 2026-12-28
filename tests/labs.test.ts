import { test } from 'node:test'
import assert from 'node:assert/strict'
import { labExamples } from '../src/labExamples.ts'
import { exportProject, importProject } from '../src/library.ts'
import { solve, frameAt, hz } from '../src/physics.ts'
import { createMotor } from '../src/motor.ts'
import { projectSchema } from '../src/schema.ts'

const [water, ropes, springs] = labExamples().map((x) => x.project)

test('the three bilingual labs are separate projects and round-trip as editable geometry', () => {
  const en = labExamples(),
    am = labExamples(true)
  const ids = new Set()
  for (const [i, { project }] of [...en, ...am].entries()) {
    ids.add(project.id)
    assert.equal(projectSchema.safeParse(project).success, true)
    const saved = importProject(exportProject(project))
    assert.notEqual(saved.id, project.id)
    assert.deepEqual(saved.assembly, projectSchema.parse(project).assembly)
    assert.equal(saved.note, project.note)
    assert.ok(project.note)
    if (i >= 3) assert.match(project.name, /\p{Script=Ethiopic}/u)
  }
  assert.equal(ids.size, 6)
})

test('float or sink compares equal volumes and uses simulated water particles', () => {
  const [light, heavy] = water.assembly.parts
  assert.equal(light.mass / light.density!, heavy.mass / heavy.density!)
  assert.equal(light.mass / light.density!, light.width * light.height * 0.01)
  const run = solve(water)
  const [wood, metal] = frameAt(run, run.duration).b
  assert.ok(wood.y > 2 && wood.y < 3.2)
  assert.ok(metal.y > 0.45 && metal.y < 0.65)
  assert.ok(Math.abs(metal.vy) < 0.2)
})

test('the initially slack supports tighten, then cutting one changes the load path', () => {
  const run = solve(ropes)
  assert.ok(run.frames[0].joints?.every((link) => link.force === 0))
  const last = frameAt(run, run.duration)
  // Approximate anchor load along two almost straight symmetric supports.
  const expected = ((2 + 2 * 0.06) * 9.81) / (2 * Math.sqrt(1 - (2.5 / 4) ** 2))
  assert.ok(last.joints?.every((link) => Math.abs(link.force - expected) < 0.35))
  assert.ok(Math.abs(last.b[0].x - 6) < 0.05)
  const cut = structuredClone(ropes)
  cut.assembly.links[0].cutAt = 5
  const swing = solve(cut)
  assert.ok(Math.max(...swing.frames.map((f) => f.b[0].x)) > 7.5)
  assert.ok(swing.frames.every((f) => Number.isFinite(f.b[0].speed)))
})

test('stronger damping sheds more energy and converges to the predicted equilibrium', () => {
  const run = solve(springs)
  const end = frameAt(run, run.duration)
  const [light, strong] = end.b
  const equilibrium = 6.85 - 2.2 - (1.75 * 9.81) / 16
  assert.ok(Math.abs(strong.y - equilibrium) < 0.04)
  assert.ok(Math.abs(light.y - equilibrium) > 0.3)
  assert.ok(strong.energy < light.energy)
  assert.ok(Math.abs((run.frames[0].joints?.[0].energy ?? 0) - 40.5) < 1e-10)
})

test('spray carried by the resurfacing block cannot continue to accelerate it above the tank', () => {
  const lab = water.assembly,
    initial = frameAt(solve(water), 2)
  const setup = structuredClone(lab)
  setup.parts[1].density = 500
  const engine = createMotor(setup, water.p.g, { assembly: lab, frame: initial })
  let peak = 0,
    highSpeed = 0
  const settled = []
  for (let i = 0; i < hz * 7; i++) {
    const b = engine.advance().b[1]
    peak = Math.max(peak, b.y)
    highSpeed = Math.max(highSpeed, b.speed)
    if (i >= hz * 5) settled.push(b.y)
  }
  // Plenty of room for a real overshoot. A pair of isolated droplets used
  // to masquerade as a whole body of water, launching the block past 9 m.
  assert.ok(peak > 2.6 && peak < 5.4, 'maximum height ' + peak)
  assert.ok(highSpeed < 7)
  assert.ok(Math.min(...settled) > 1.8 && Math.max(...settled) < 3.1)
})
