import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { make, projectSchema, type Mark } from '../src/schema.ts'
import { paper, surface, water, toPaper, toWorld } from '../src/environment.ts'
import { importProject } from '../src/library.ts'
import {
  markPoints,
  inkChanged,
  joinInk,
  unjoin,
  mergeParts,
  eraseSelection,
  partFor,
  duplicateSelection,
  takeSelection,
  putSelection,
  replaceStyle,
  chooseIds,
  withSheet,
  previewInk,
  changeAssembly,
  displayedInk,
} from '../src/editor.ts'
import { connect, edited, replacePart } from '../src/assembly.ts'
import { rescale } from '../src/inclination.ts'
import { createMotor } from '../src/motor.ts'
const s = paper(840, 520)
const draw = (type: Mark['type'], x: number, y: number, w: number, h: number): Mark => ({
  id: crypto.randomUUID(),
  type,
  x,
  y,
  w,
  h,
  stroke: 3,
  rotation: 0,
  color: '#ebedf7',
})
const lines = [
  draw('line', 140, 50, 0, 170),
  draw('line', 330, 220, -190, 0),
  draw('line', 330, 220, -190, -170),
]
const ball = draw('circle', 200, 30, 60, 60),
  block = draw('rectangle', 390, 20, 52, 40)
const scene = () => inkChanged(make('fall'), [ball, block], s, false, true)
test('manual stroke join is closed, reversible and references its original vertices', () => {
  const joined = joinInk(
    lines,
    lines.map((m) => m.id),
  )!
  assert.equal(joined.marks.length, 4)
  const p = inkChanged(make('ramp'), joined.marks, s, false, true)
  assert.equal(p.assembly!.parts.length, 1)
  assert.equal(p.assembly!.parts[0].shape, 'polygon')
  assert.equal(p.assembly!.parts[0].inkId, joined.id)
  const split = unjoin(p.marks, joined.id)!
  assert.deepEqual(split.marks.map(markPoints), lines.map(markPoints))
  assert.deepEqual(
    split.ids,
    lines.map((m) => m.id),
  )
  assert.ok(projectSchema.safeParse(p).success)
})
test('moving and deleting a sketch preserves unrelated manual settings, linked body and water', () => {
  const p = scene(),
    a = p.assembly!,
    o = partFor(a, ball.id)!,
    other = partFor(a, block.id)!
  const l = connect(a, o.id, 'rope', other.id)
  const patch = changeAssembly(p, {
    ...replacePart(a, edited(o, 'mass', 7)),
    links: [l],
    waters: [water()],
  })
  const moved = inkChanged(patch, [ball, { ...block, x: 420 }], s)
  assert.equal(partFor(moved.assembly, ball.id)!.mass, 7)
  assert.equal(partFor(moved.assembly, block.id)!.id, other.id)
  assert.equal(moved.assembly!.links[0].id, l.id)
  const erased = eraseSelection(moved, moved.assembly!, [block.id])
  assert.equal(erased.assembly!.links.length, 0)
  assert.equal(erased.assembly!.parts.length, 1)
  assert.equal(erased.assembly!.parts[0].mass, 7)
  assert.equal(erased.assembly!.waters!.length, 1)
})
test('group, multi-select, merge, duplicate, lock and undo-safe updates preserve independent objects', () => {
  const p = scene(),
    a = p.assembly!,
    ids = [ball.id, block.id]
  const grouped = replaceStyle(p, a, ids, { group: 'group1' })
  assert.deepEqual(chooseIds(grouped, a, [], ball.id), ids)
  const merged = mergeParts(grouped, ids)!
  assert.ok(merged.assembly!.parts.every((o) => o.compound))
  const copied = duplicateSelection(merged, merged.assembly!, ids)!
  assert.equal(copied.ids.length, 2)
  assert.equal(copied.result.assembly!.parts.length, 4)
  assert.equal(new Set(copied.result.assembly!.parts.map((o) => o.compound)).size, 2)
  const locked = replaceStyle(copied.result, copied.result.assembly!, ids, { locked: true })
  assert.equal(eraseSelection(locked, locked.assembly!, ids).marks.length, 4)
  assert.ok(projectSchema.safeParse(locked).success)
  assert.equal(p.marks.length, 2)
  assert.equal(p.assembly!.parts[0].compound, undefined)
})
test('previewing a sketch and showing its live pose never mutate the source stroke', () => {
  const p = withSheet({ ...make('fall'), marks: [ball] }, s)
  const prev = previewInk(p)
  const engine = createMotor(prev.assembly!, 9.81)
  for (let n = 0; n < 36; n++) engine.advance()
  const mark = displayedInk(ball, s, prev.assembly!, engine.frame())
  assert.ok(mark.y > ball.y + 20)
  assert.equal(p.assembly, undefined)
  assert.equal(p.marks[0].y, 30)
})

test('marble sketch, review and legacy ink agree on the floor and respect moved ground', () => {
  const load = (name: string) =>
    importProject(readFileSync(new URL('../docs/' + name + '.json', import.meta.url), 'utf8'))
  const p = load('Marble cascade sketch')
  const rail = p.marks.find((m) => m.type === 'line')!
  const drawn = p.marks.filter((m) => m.type === 'rectangle')
  assert.equal(drawn.length, 5)
  for (const mark of drawn) assert.equal(mark.y + mark.h, rail.y)
  for (const experiment of [p, load('Marble cascade'), { ...p, sheet: undefined }]) {
    const a = previewInk(experiment).assembly!
    assert.equal(toPaper(a, surface(a)).y, rail.y)
    assert.equal(a.parts.find((o) => o.inkId === rail.id)?.y, 0)
    const ramp = a.parts.find((o) => o.name === 'Ramp 1')!
    assert.equal(ramp.vertices.filter((v) => Math.abs(ramp.y + v.y) < 1e-9).length, 2)
    for (const m of drawn) {
      const part = a.parts.find((o) => o.inkId === m.id)!
      assert.ok(Math.abs(part.y - part.height / 2) < 1e-9)
    }
  }
  const sheet = p.sheet!
  const moved = previewInk({ ...p, sheet: { ...sheet, ground: { ...surface(sheet), y: -1 } } }).assembly!
  assert.equal(toPaper(moved, surface(moved)).y, rail.y + sheet.pixelsPerMeter)
})

test('local clipboard makes disjoint copies of bodies, source ink and connections even between scales', () => {
  const p = scene(),
    a = p.assembly!,
    [first, second] = a.parts
  a.links.push(connect(a, first.id, 'rope', second.id))
  const bundle = takeSelection(p, s, [ball.id, block.id])!
  assert.equal(bundle.links.length, 1)
  const next = putSelection(p, s, bundle)!
  assert.ok(projectSchema.safeParse(next.result).success)
  const all = next.result.assembly!
  assert.equal(all.links.length, 2)
  assert.equal(all.links[1].b, all.parts[2].id)
  assert.equal(all.links[1].a, all.parts[3].id)
  assert.notEqual(all.links[1].id, all.links[0].id)
  for (const o of all.parts.slice(2)) {
    for (const b of a.parts) {
      const dx = Math.abs(o.x - b.x),
        dy = Math.abs(o.y - b.y)
      const disk = o.shape === 'disk' ? o : b,
        box = disk === o ? b : o
      const clear =
        o.shape === 'disk' && b.shape === 'disk'
          ? Math.hypot(dx, dy) >= (o.width + b.width) * 0.5 - 1e-6
          : disk.shape === 'disk'
            ? Math.hypot(Math.max(dx - box.width / 2, 0), Math.max(dy - box.height / 2, 0)) >=
              disk.width * 0.5 - 1e-6
            : dx >= (o.width + b.width) * 0.5 - 1e-6 || dy >= (o.height + b.height) * 0.5 - 1e-6
      assert.ok(
        clear,
        JSON.stringify([o, b].map(({ x, y, width, height, shape }) => [x, y, width, height, shape])),
      )
    }
  }
  assert.ok(Math.abs(all.parts[3].x - all.parts[2].x - (second.x - first.x)) < 1e-7)
  const other = paper(365, 490)
  const copy = putSelection(make('ramp'), other, bundle)!
  const project = copy.result
  assert.ok(projectSchema.safeParse(project).success)
  const o = project.assembly!.parts[0]
  assert.equal(o.width, first.width)
  const stroke = project.marks.find((m) => m.id === o.inkId)!
  const offsetA = toWorld(s, ball),
    offsetB = toWorld(other, stroke)
  assert.ok(Math.abs(offsetB.x - o.x - (offsetA.x - first.x)) < 1e-5)
  assert.ok(Math.abs(stroke.w / other.pixelsPerMeter - ball.w / s.pixelsPerMeter) < 1e-6)
  assert.equal('instructions' in bundle, false)
})
test('a pasted cutout cannot reference endpoints in a different document', () => {
  const p = scene(),
    a = p.assembly!
  const l = connect(a, a.parts[0].id, 'rod', a.parts[1].id)
  a.links.push(l)
  const bundle = takeSelection(p, s, [l.id])!
  assert.equal(putSelection(make('fall'), s, bundle), undefined)
  assert.ok(putSelection(p, s, bundle))
  const lock = { ...p, assembly: { ...a, parts: a.parts.map((b) => ({ ...b, locked: true })) } }
  assert.equal(takeSelection(lock, s, [ball.id, block.id]), undefined)
})

test('calibration preserves authored ink exactly and can be combined with a real displacement', () => {
  const p = scene()
  const a = p.assembly!
  const scaled = rescale(a, a.pixelsPerMeter * 2)
  const corrected = changeAssembly(p, scaled)
  assert.equal(corrected.marks, p.marks)
  assert.deepEqual(corrected.marks, [ball, block])
  const moved = partFor(scaled, ball.id)!
  const together = changeAssembly(p, replacePart(scaled, { ...moved, x: moved.x + 0.5 }))
  assert.equal(together.marks[0].w, ball.w)
  assert.equal(together.marks[0].x, ball.x + 0.5 * scaled.pixelsPerMeter)
  assert.equal(together.marks[1], block)
  assert.deepEqual(projectSchema.parse(together).marks, together.marks)
})
test('deleting an endpoint does not silently delete a protected link, including selection through its ink', () => {
  const p = scene()
  const a = p.assembly!,
    o = partFor(a, ball.id)!,
    other = partFor(a, block.id)!
  const link = { ...connect(a, o.id, 'rope', other.id), locked: true }
  const next = changeAssembly(p, { ...a, links: [link] })
  for (const k of [o.id, ball.id, other.id, block.id, link.id])
    assert.equal(eraseSelection(next, next.assembly!, [k]), next)
  const ready = changeAssembly(p, { ...a, links: [{ ...link, locked: false }] })
  const after = eraseSelection(ready, ready.assembly!, [o.id])
  assert.equal(after.assembly!.parts.length, 1)
  assert.equal(after.assembly!.links.length, 0)
  assert.deepEqual(after.marks, [block])
})

test('a drawing over the floor is preserved, while Live ink, checkpoint, clipboard and export follow the corrected body', () => {
  const original = draw('circle', 245, s.origin!.y - 32, 70, 70)
  const p = inkChanged(make('fall'), [original], s, false, true)
  const a = p.assembly!,
    o = a.parts[0]
  assert.ok(o.inkPose && o.inkPose.y < 0)
  assert.equal(p.marks[0].y, s.origin!.y - 32)
  assert.equal(o.y, o.height / 2)
  for (const doc of [
    p,
    projectSchema.parse(JSON.parse(JSON.stringify(p))),
    changeAssembly(p, rescale(a, 2 * a.pixelsPerMeter)),
  ]) {
    const scene = doc.assembly!,
      object = scene.parts[0]
    const sim = createMotor(scene, 9.81)
    for (let i = 0; i < 14; i++) sim.advance()
    const f = sim.frame(),
      mark = displayedInk(original, scene, scene, f)
    assert.ok(Math.abs(mark.y + mark.h - s.origin!.y) < 1)
    const packageInk = takeSelection(doc, scene, [original.id], f)!
    assert.deepEqual(packageInk.marks[0], mark)
    assert.equal(packageInk.parts[0].inkPose, undefined)
    const copied = putSelection(doc, scene, packageInk, f)!
    assert.ok(projectSchema.safeParse(copied.result).success)
    const moved = changeAssembly(
      doc,
      replacePart(scene, { ...object, x: object.x + 1, y: object.y + 2 }),
    )
    assert.ok(
      Math.abs(moved.marks[0].y + moved.marks[0].h - s.origin!.y + 2 * scene.pixelsPerMeter) < 1e-6,
    )
    assert.equal(moved.assembly!.parts[0].inkPose, undefined)
  }
})
