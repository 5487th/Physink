import {
  aboveGround,
  assemblySchema,
  constrain,
  distance,
  edited,
  limit,
  maxLinks,
  maxParts,
  modeOf,
  ordered,
  part,
  partSchema,
  rotate,
  simple,
  withMode,
  type Part,
  type Assembly,
  type Link,
  type Point,
} from './assembly.ts'
import { rescale } from './inclination.ts'
import { measuredParts, groupOffset } from './placement.ts'
import { compile } from './compose.ts'
import {
  frozen,
  layersOf,
  sheetOf,
  surface,
  toPaper,
  toWorld,
  type Decor,
  type Sheet,
  type Water,
} from './environment.ts'
import { box, coordinate, thin, vectorOutlines } from './outline.ts'
import type { Frame } from './physics.ts'
import type { Mark, Project } from './schema.ts'

export const GROUND = ':ground',
  WORLD = ':world'
export const uid = () => crypto.randomUUID()
export const keyOf = (o: { id: string; inkId?: string }) => o.inkId ?? o.id
export const inkOf = (o: Part) => o.inkIds ?? (o.inkId ? [o.inkId] : [])
export function partFor(a: Assembly | undefined, id: string) {
  return a?.parts.find((o) => o.id === id || o.inkId === id || o.inkIds?.includes(id))
}
export const linkFor = (a: Assembly | undefined, id: string) =>
  a?.links.find((o) => o.id === id || o.inkId === id)
export const waterFor = (s: Sheet, id: string) => s.waters?.find((w) => w.id === id)
export function entity(p: Project, s: Sheet, id: string) {
  return id === GROUND
    ? surface(s)
    : (partFor(p.assembly, id) ??
        linkFor(p.assembly, id) ??
        waterFor(s, id) ??
        p.marks.find((m) => m.id === id))
}
export function selectable(p: Project, s: Sheet) {
  const all = p.marks.filter((m) => !m.joinedInto).map((m) => m.id)
  for (const b of [...(p.assembly?.parts ?? []), ...(p.assembly?.links ?? [])])
    if (!all.includes(keyOf(b))) all.push(keyOf(b))
  return all.concat(s.waters?.map((w) => w.id) ?? [])
}
export function related(p: Project, s: Sheet, id: string, individual = false) {
  const item = entity(p, s, id)
  if (!item || individual) return [id]
  const o = partFor(p.assembly, id)
  return selectable(p, s).filter((k) => {
    const q = entity(p, s, k)
    return (
      k === id ||
      (!!item.group && item.group === q?.group) ||
      (!!o?.compound && o.compound === partFor(p.assembly, k)?.compound)
    )
  })
}
export function chooseIds(
  p: Project,
  s: Sheet,
  selection: string[],
  id: string,
  extend = false,
  individual = false,
) {
  if (!id) return []
  const list = related(p, s, id, individual)
  if (!extend) return list.length ? list : [id]
  return selection.includes(id)
    ? selection.filter((k) => !list.includes(k))
    : [...new Set([...selection, ...list])]
}
export function withSheet(p: Project, s: Sheet): Project {
  const sheet = sheetOf(s)
  return p.assembly ? { ...p, assembly: { ...p.assembly, ...sheet }, sheet: undefined } : { ...p, sheet }
}
export function withAssembly(p: Project, a: Assembly): Project {
  if (!a.parts.length) return { ...p, assembly: undefined, sheet: sheetOf(a), draft: true }
  return { ...p, assembly: a, sheet: undefined, draft: false }
}
export function emptyAssembly(s: Sheet): Assembly {
  return { ...sheetOf(s), parts: [], links: [], duration: 8 }
}

// Compute a reversible candidate for the inspector. Looking at a sketch
// never commits an interpretation or overwrites the student's instructions.
export function previewInk(p: Project, am = false): Project {
  if (p.assembly || !p.marks.length) return p
  // Older sketches have no saved sheet. Let the same geometry as Simulate
  // establish their floor instead of anchoring it to the current viewport.
  const a = compile(p, vectorOutlines(p.marks), undefined, am)?.scene.assembly
  return a ? { ...p, assembly: a } : p
}
export function shapeChanged(a: Mark | undefined, b: Mark | undefined) {
  return (
    !a ||
    !b ||
    a.type !== b.type ||
    a.x !== b.x ||
    a.y !== b.y ||
    a.w !== b.w ||
    a.h !== b.h ||
    a.rotation !== b.rotation ||
    a.points !== b.points ||
    a.closed !== b.closed ||
    a.joinedInto !== b.joinedInto ||
    a.annotation !== b.annotation
  )
}
export const appearanceKeys = [
  'visible',
  'locked',
  'layer',
  'group',
  'order',
  'opacity',
  'name',
  'color',
] as const
function copyStyle<T extends Decor>(from: Mark, to: T, old?: Mark) {
  const patch: Record<string, unknown> = {}
  for (const k of appearanceKeys)
    if (from[k] !== old?.[k] && (k !== 'name' || from[k])) patch[k] = from[k]
  return { ...to, ...patch }
}
function geometryOf(o: Part) {
  const { x, y, width, height, vertices, angle, shape, inkIds, inkId, inkPose } = o
  return { x, y, width, height, vertices, angle, shape, inkId, inkIds, inkPose }
}
export function inkChanged(p: Project, marks: Mark[], sheet: Sheet, am = false, force = false): Project {
  const next = { ...p, marks, sheet: sheetOf(sheet), draft: true }
  const a = p.assembly
  if (!a && !force) return next
  const oldInk = new Map(p.marks.map((m) => [m.id, m])),
    newInk = new Map(marks.map((m) => [m.id, m]))
  const changed = (key: string) => shapeChanged(oldInk.get(key), newInk.get(key))
  const compiled = compile(next, vectorOutlines(marks), undefined, am)?.scene
  if (!a)
    return compiled
      ? { ...next, assembly: compiled.assembly, p: compiled.p, sheet: undefined, draft: false }
      : next
  const fresh = compiled?.assembly
  const previous = new Map(a.parts.filter((o) => o.inkId).map((o) => [o.inkId!, o]))
  const ids = new Map<string, string>()
  const occupied = new Set([...a.parts, ...a.links, ...(a.waters ?? [])].map((o) => o.id))
  const labels = marks.some((m) => m.type === 'text' && oldInk.get(m.id) !== m)
  const arrow = marks.some((m) => m.type === 'arrow' && changed(m.id))
  const parts: Part[] = []
  for (const raw of fresh?.parts ?? []) {
    if (!raw.inkId) continue
    const old = previous.get(raw.inkId)
    const mark = newInk.get(raw.inkId)!
    const id = old?.id ?? (occupied.has(raw.id) ? uid() : raw.id)
    ids.set(raw.id, id)
    occupied.add(id)
    if (!old) {
      if (!changed(raw.inkId) && !inkOf(raw).some(changed)) continue
      parts.push({ ...raw, id })
      continue
    }
    let o = old
    if (inkOf(raw).some(changed) || inkOf(old).some(changed)) {
      o = { ...old, ...geometryOf(raw) }
      if (o.shape === 'track' || (o.shape !== old.shape && !old.motion))
        o = { ...o, fixed: raw.fixed, motion: undefined, compound: undefined }
      if (!partSchema.safeParse(o).success) o = { ...raw, id }
    }
    if (labels && !frozen(sheet, old))
      for (const k of raw.supplied)
        if (!['x', 'y', 'width', 'height', 'angle'].includes(k)) o = edited(o, k, raw[k])
    if (arrow && !frozen(sheet, old))
      for (const k of ['vx', 'vy', 'fx', 'fy'] as const) if (raw[k] !== 0) o = { ...o, [k]: raw[k] }
    parts.push(copyStyle(mark, o, oldInk.get(mark.id)))
    previous.delete(raw.inkId)
  }
  const keep = a.parts.filter((o) => !o.inkId || (previous.has(o.inkId) && !inkOf(o).some(changed)))
  const all = [...keep, ...parts].slice(0, maxParts)
  const existing = new Set(all.map((o) => o.id))
  const links = a.links
    .filter((l) => existing.has(l.b) && (!l.a || existing.has(l.a)) && (!l.inkId || !changed(l.inkId)))
    .map((l) =>
      l.inkId && newInk.has(l.inkId) ? copyStyle(newInk.get(l.inkId)!, l, oldInk.get(l.inkId)) : l,
    )
  for (const l of fresh?.links ?? []) {
    if (!l.inkId || !changed(l.inkId) || links.length >= maxLinks) continue
    const old = a.links.find((q) => q.inkId === l.inkId)
    const from = l.a ? ids.get(l.a) : null,
      b = ids.get(l.b)
    if (b && existing.has(b) && (!from || existing.has(from)))
      links.push({ ...old, ...l, id: old?.id ?? l.id, a: from ?? null, b })
  }
  const merged = ordered({ ...a, parts: all, links })
  if (!all.length) return withAssembly(next, merged)
  if (!assemblySchema.safeParse(merged).success) throw Error('Invalid scene after updating ink')
  return withAssembly(next, merged)
}

export function markPoints(m: Mark) {
  const pts: Point[] = []
  if (m.points)
    for (let i = 0; i < m.points.length; i += 2) pts.push(coordinate(m, m.points[i], m.points[i + 1]))
  else {
    pts.push(coordinate(m, 0, 0))
    if (m.type === 'triangle' || m.type === 'rectangle') pts.push(coordinate(m, 0, m.h))
    pts.push(coordinate(m, m.w, m.h))
    if (m.type === 'rectangle') pts.push(coordinate(m, m.w, 0))
  }
  return pts
}
export function resizeMark(m: Mark, sx: number, sy: number): Mark {
  return { ...m, w: m.w * sx, h: m.h * sy, points: m.points?.map((v, i) => v * (i % 2 ? sy : sx)) }
}
export function joinInk(marks: Mark[], chosen: string[]) {
  const items = marks.filter((m) => chosen.includes(m.id) && !m.joinedInto)
  if (!items.length || items.length > 64 || items.some((m) => !['pencil', 'line'].includes(m.type)))
    return
  const paths = items.map(markPoints)
  const pts = paths.shift()!
  while (paths.length) {
    const q = pts.at(-1)!
    let best = Infinity,
      index = 0,
      reverse = false
    for (let i = 0; i < paths.length; i++) {
      const u = paths[i],
        a = distance(q, u[0]),
        b = distance(q, u.at(-1)!)
      if (Math.min(a, b) < best) {
        index = i
        best = Math.min(a, b)
        reverse = b < a
      }
    }
    const [path] = paths.splice(index, 1)
    if (reverse) path.reverse()
    pts.push(...path.slice(best < 3 ? 1 : 0))
  }
  const size = box(pts)
  if (Math.max(size.width, size.height) < 12) return
  if (distance(pts.at(-1)!, pts[0]) < 3) pts.pop()
  const vertices = thin(pts, Math.max(0.8, Math.max(size.width, size.height) * 0.009))
  if (vertices.length < 3 || vertices.length > 32 || !simple(vertices)) return
  const { x, y } = vertices[0],
    id = uid()
  const combined: Mark = {
    ...items[0],
    id,
    type: 'pencil',
    name: undefined,
    x,
    y,
    rotation: 0,
    w: size.width,
    h: size.height,
    closed: true,
    points: vertices.flatMap((p) => [p.x - x, p.y - y]),
  }
  return {
    id,
    marks: [...marks.map((m) => (chosen.includes(m.id) ? { ...m, joinedInto: id } : m)), combined],
  }
}
export function unjoin(marks: Mark[], id: string) {
  const ids = marks.filter((m) => m.joinedInto === id).map((m) => m.id)
  if (!ids.length) return
  return {
    ids,
    marks: marks
      .filter((m) => m.id !== id)
      .map((m) => (m.joinedInto === id ? { ...m, joinedInto: undefined } : m)),
  }
}

// Transform an editable stroke in body coordinates. Negative screen rotation
// follows from the down-positive drawing surface and up-positive SI world.
export function projectMark(
  m: Mark,
  s: Sheet,
  o: NonNullable<Part['inkPose']>,
  destination: Point & { angle: number },
  sx = 1,
  sy = 1,
): Mark {
  const c = toPaper(s, o),
    b = toPaper(s, destination)
  const u = rotate({ x: m.x - c.x, y: m.y - c.y }, (o.angle * Math.PI) / 180)
  const v = rotate({ x: u.x * sx, y: u.y * sy }, -destination.angle)
  const next = sx === 1 && sy === 1 ? m : resizeMark(m, sx, sy)
  return {
    ...next,
    x: b.x + v.x,
    y: b.y + v.y,
    rotation: m.rotation + o.angle - (destination.angle * 180) / Math.PI,
  }
}
export function displayedInk(m: Mark, s: Sheet, a?: Assembly, f?: Frame) {
  if (!a || !f) return m
  const i = a.parts.findIndex((o) => o.inkId === m.id || o.inkIds?.includes(m.id))
  if (i < 0 || !f.b[i]) return m
  const o = a.parts[i],
    source = o.inkPose ?? o
  return projectMark(m, s, source, f.b[i], o.width / source.width, o.height / source.height)
}
export function changeAssembly(p: Project, a: Assembly, adjust = true): Project {
  if (!p.assembly || !adjust) return withAssembly(p, a)
  // Recalibrating changes the world units represented by a pixel. Compare
  // poses at the same calibration so only actual edits transform the ink.
  const prev =
    p.assembly.pixelsPerMeter === a.pixelsPerMeter ? p.assembly : rescale(p.assembly, a.pixelsPerMeter)
  let changed = false
  const rewrote = new Set<string>()
  const marks = p.marks.map((m) => {
    const old = partFor(prev, m.id),
      q = partFor(a, m.id)
    const l = linkFor(a, m.id)
    if (!q && !l) return m
    let out = m
    if (
      q &&
      old &&
      (old.x !== q.x ||
        old.y !== q.y ||
        old.angle !== q.angle ||
        old.width !== q.width ||
        old.height !== q.height)
    ) {
      const basis = old.inkPose ?? old
      out = projectMark(
        m,
        a,
        basis,
        { x: q.x, y: q.y, angle: (q.angle * Math.PI) / 180 },
        q.width / basis.width,
        q.height / basis.height,
      )
      if (q.inkPose) rewrote.add(q.id)
    }
    const source = q ?? l!,
      before = old ?? linkFor(prev, m.id)
    const patch: Record<string, unknown> = {}
    for (const k of appearanceKeys)
      if (before?.[k] !== source[k] && (k !== 'color' || source[k])) patch[k] = source[k]
    if (Object.keys(patch).length) out = { ...out, ...patch }
    if (out !== m) changed = true
    return out
  })
  const aligned = rewrote.size
    ? { ...a, parts: a.parts.map((q) => (rewrote.has(q.id) ? { ...q, inkPose: undefined } : q)) }
    : a
  return withAssembly(changed ? { ...p, marks } : p, aligned)
}
export function replaceStyle(
  p: Project,
  s: Sheet,
  ids: string[],
  style: Decor & { name?: string },
): Project {
  const a = p.assembly
  const keys = new Set(ids)
  const match = (o: Link | Part) => keys.has(o.id) || keys.has(keyOf(o))
  const patch = (o: Part | Link) => match(o) || ('inkIds' in o && o.inkIds?.some((k) => keys.has(k)))
  const next = { ...p, marks: p.marks.map((m) => (keys.has(m.id) ? { ...m, ...style } : m)) }
  const env = {
    ...sheetOf(s),
    ...(ids.includes(GROUND) ? { ground: { ...surface(s), ...style } } : {}),
    waters: s.waters?.map((w) => (keys.has(w.id) ? { ...w, ...style } : w)),
  }
  if (!a) return withSheet(next, env)
  return changeAssembly(next, {
    ...a,
    ...env,
    parts: a.parts.map((o) => (patch(o) ? { ...o, ...style } : o)),
    links: a.links.map((l) => (patch(l) ? { ...l, ...style } : l)),
  })
}
export function protectsEndpoint(a: Assembly | undefined, id: string) {
  const part = partFor(a, id)
  return !!part && !!a?.links.some((l) => (l.a === part.id || l.b === part.id) && frozen(a, l))
}
export function eraseSelection(p: Project, s: Sheet, selection: string[], am = false): Project {
  const ids = new Set(
    selection.filter((id) => !frozen(s, entity(p, s, id) ?? {}) && !protectsEndpoint(p.assembly, id)),
  )
  if (!ids.size) return p
  for (let pass = 0; pass < 24; pass++) {
    let found = false
    for (const m of p.marks)
      if (m.joinedInto && ids.has(m.joinedInto) && !ids.has(m.id)) {
        ids.add(m.id)
        found = true
      }
    if (!found) break
  }
  const a = p.assembly
  if (a) {
    for (const o of a.parts) if (ids.has(o.id)) for (const k of inkOf(o)) ids.add(k)
    for (const l of a.links) if (ids.has(l.id) && l.inkId) ids.add(l.inkId)
  }
  const marks = p.marks.filter((m) => !ids.has(m.id))
  let next = marks.length === p.marks.length ? p : inkChanged(p, marks, s, am)
  if (next.assembly) {
    const a = next.assembly
    const parts = a.parts.filter((o) => !ids.has(o.id) && !ids.has(keyOf(o)))
    const kept = new Set(parts.map((o) => o.id))
    const links = a.links.filter(
      (l) => !ids.has(l.id) && !ids.has(keyOf(l)) && kept.has(l.b) && (!l.a || kept.has(l.a)),
    )
    next = withAssembly(next, { ...a, parts, links })
  }
  const env = sheetOf(next.assembly ?? next.sheet ?? s)
  if (ids.has(GROUND)) {
    env.floor = false
    env.ground = { ...surface(env), deleted: true }
  }
  if (env.waters) env.waters = env.waters.filter((w) => !ids.has(w.id))
  return withSheet(next, env)
}
export function takeSelection(p: Project, s: Sheet, selection: string[], f?: Frame) {
  const a = p.assembly
  const targets = new Set(
    selection.filter((id) => ![WORLD, GROUND].includes(id) && !frozen(s, entity(p, s, id) ?? {})),
  )
  const parts = a
    ? measuredParts(a, f)
        .filter((o) => targets.has(o.id) || targets.has(keyOf(o)))
        .map((o) => (f && o.inkPose ? { ...o, inkPose: undefined } : o))
    : []
  const bodyIds = new Set(parts.map((o) => o.id))
  for (const o of parts) for (const id of inkOf(o)) targets.add(id)
  const links = (a?.links ?? []).filter(
    (l) =>
      !frozen(s, l) &&
      (targets.has(keyOf(l)) || targets.has(l.id) || (bodyIds.has(l.b) && (!l.a || bodyIds.has(l.a)))),
  )
  for (const l of links) if (l.inkId) targets.add(l.inkId)
  for (let n = 0; n < 24; n++) {
    const count = targets.size
    for (const mark of p.marks) if (mark.joinedInto && targets.has(mark.joinedInto)) targets.add(mark.id)
    if (targets.size === count) break
  }
  const marks = p.marks.filter((m) => targets.has(m.id)).map((m) => displayedInk(m, s, a, f))
  const waters = (s.waters ?? []).filter((w) => targets.has(w.id))
  if (!marks.length && !parts.length && !links.length && !waters.length) return
  return {
    project: p.id,
    source: { ...sheetOf(s), waters: undefined },
    parts,
    links,
    marks,
    waters,
    committed: !!a && !p.draft,
  }
}
export type SelectionBundle = NonNullable<ReturnType<typeof takeSelection>>
// Only a per-tab random handle reaches the OS clipboard. The actual bundle
// stays local to this studio and contains neither chat nor connection data.
export function putSelection(
  p: Project,
  s: Sheet,
  bundle: SelectionBundle,
  f?: Frame,
  layer?: string,
  cut = false,
) {
  const a = p.assembly
  const sibling = p.id === bundle.project
  const { source, parts, links, marks, waters } = bundle
  if (
    parts.length + (a?.parts.length ?? 0) > maxParts ||
    links.length + (a?.links.length ?? 0) > maxLinks ||
    waters.length + (s.waters?.length ?? 0) > 8 ||
    marks.length + p.marks.length > 1500
  )
    return
  const mapping = new Map<string, string>()
  function mapped(k: string) {
    if (!mapping.has(k)) mapping.set(k, uid())
    return mapping.get(k)!
  }
  const name = (n: string) => (cut ? n : n.slice(0, 38) + ' copy')
  function layerId(item: Decor) {
    if (sibling) {
      const retained = layersOf(s).find((l) => l.id === (item.layer ?? 'main'))
      if (retained && !retained.locked && retained.visible) return retained.id
    }
    return (
      layersOf(s).find((l) => l.id === layer && !l.locked && l.visible)?.id ??
      layersOf(s).find((l) => !l.locked && l.visible)?.id
    )
  }
  if (!layersOf(s).some((l) => !l.locked && l.visible)) return
  const copyStyle = (o: Decor) => ({ layer: layerId(o), group: o.group ? mapped(o.group) : undefined })
  const copies = parts.map((o) => ({
    ...o,
    ...copyStyle(o),
    id: mapped(o.id),
    name: name(o.name),
    inkId: o.inkId ? mapped(o.inkId) : undefined,
    inkIds: o.inkIds?.map(mapped),
    compound: o.compound ? mapped(o.compound) : undefined,
  }))
  const shift = cut || !sibling ? 0 : 18 / s.pixelsPerMeter
  const destination = surface(s)
  const center = parts.length ? parts.reduce((n, o) => n + o.x, 0) / parts.length : surface(source).x
  const preferred = {
    x: sibling ? shift : destination.x - center,
    y: sibling ? (waters.length ? 0 : -shift) : destination.y - surface(source).y,
  }
  const offset = groupOffset(s, copies, a ? measuredParts(a, f) : [], preferred)
  if (!offset) return
  const { x: dx, y: dy } = offset
  const move = (o: Point) => ({ x: o.x + dx, y: o.y + dy })
  const moved = copies.map((o) => ({
    ...o,
    ...move(o),
    inkPose: o.inkPose && { ...o.inkPose, ...move(o.inkPose) },
  }))
  const target = (id: string) =>
    mapping.get(id) ?? (sibling && a?.parts.some((o) => o.id === id) ? id : undefined)
  const connections: Link[] = []
  for (const l of links) {
    const first = l.a ? target(l.a) : null
    const last = target(l.b)
    if (!last || first === undefined) return
    const shiftLink = mapping.has(l.b) || !l.a
    connections.push({
      ...l,
      ...copyStyle(l),
      id: mapped(l.id),
      inkId: l.inkId ? mapped(l.inkId) : undefined,
      a: first,
      b: last,
      name: l.name ? name(l.name) : undefined,
      ...(shiftLink ? move(l) : {}),
      groundA: l.groundA && shiftLink ? move(l.groundA) : l.groundA,
      groundB: l.groundB && shiftLink ? move(l.groundB) : l.groundB,
      initialNodes: l.initialNodes?.map((n) => ({ ...n, ...move(n) })),
    })
  }
  const scale = s.pixelsPerMeter / source.pixelsPerMeter
  const ink = marks.map((m) => ({
    ...resizeMark(m, scale, scale),
    ...copyStyle(m),
    id: mapped(m.id),
    name: m.name ? name(m.name) : undefined,
    ...toPaper(s, move(toWorld(source, m))),
    joinedInto: m.joinedInto ? mapped(m.joinedInto) : undefined,
  }))
  const liquid = waters.map((w) => ({
    ...w,
    ...move(w),
    ...copyStyle(w),
    id: mapped(w.id),
    name: name(w.name),
    initialFluid: w.initialFluid
      ? {
          ...w.initialFluid,
          values: w.initialFluid.values.map((v, i) => v + (i % 4 === 0 ? dx : i % 4 === 1 ? dy : 0)),
        }
      : undefined,
  }))
  const joined = { ...p, marks: [...p.marks, ...ink] }
  const sheet = { ...sheetOf(s), waters: [...(s.waters ?? []), ...liquid] }
  const model = a ?? emptyAssembly(sheet)
  const raw = (!a || p.draft) && !bundle.committed
  const result = raw
    ? { ...joined, sheet, assembly: undefined, draft: true }
    : withAssembly(joined, {
        ...model,
        ...sheet,
        parts: [...model.parts, ...moved],
        links: [...model.links, ...connections],
      })
  const ids = [
    ...new Set([
      ...ink.filter((m) => !m.joinedInto).map((m) => m.id),
      ...moved.map(keyOf),
      ...liquid.map((w) => w.id),
      ...connections.filter(() => !moved.length).map(keyOf),
    ]),
  ]
  return ids.length ? { result, ids } : undefined
}
export function duplicateSelection(
  p: Project,
  s: Sheet,
  selection: string[],
  frame?: Frame,
  layer?: string,
) {
  const bundle = takeSelection(p, s, selection, frame)
  return bundle ? putSelection(p, s, bundle, frame, layer) : undefined
}

export function mergeParts(p: Project, selection: string[], unmerge = false) {
  if (!p.assembly) return
  const a = p.assembly
  const chosen = new Set(selection.map((k) => partFor(a, k)?.id))
  const items = a.parts.filter((o) => chosen.has(o.id) && !frozen(a, o))
  if (!items.length || (!unmerge && (items.length < 2 || items.some((o) => o.shape === 'track')))) return
  const existing = new Set(items.map((o) => o.compound).filter(Boolean))
  const compound = unmerge ? undefined : uid(),
    motion = modeOf(items.find((o) => modeOf(o) === 'dynamic') ?? items[0])
  const parts = a.parts.map((o) =>
    items.includes(o) || (o.compound && existing.has(o.compound))
      ? { ...(unmerge ? o : withMode(o, motion)), compound }
      : o,
  )
  return withAssembly(p, { ...a, parts })
}
export function newPlatform(s: Sheet, patch: Partial<Part> = {}) {
  const g = surface(s)
  return aboveGround(
    s,
    part(uid(), {
      shape: 'box',
      fixed: true,
      name: 'Platform',
      width: constrain(g.width / 3, 1.6, 6),
      height: 0.28,
      x: g.x,
      y: limit('y', g.y + 2.3),
      ...patch,
    }),
  )
}
export function physicalMark(o: Part, s: Sheet, pose?: Point & { angle: number }): Mark {
  const r = pose?.angle ?? (o.angle * Math.PI) / 180,
    p = toPaper(s, pose ?? o),
    w = o.width * s.pixelsPerMeter,
    h = o.height * s.pixelsPerMeter,
    polygon = o.shape === 'polygon' || o.shape === 'track'
  const offset = polygon ? { x: 0, y: 0 } : rotate({ x: -w / 2, y: -h / 2 }, -r)
  return {
    id: keyOf(o),
    type: o.shape === 'disk' ? 'circle' : o.shape === 'box' ? 'rectangle' : 'pencil',
    x: p.x + offset.x,
    y: p.y + offset.y,
    rotation: (-r * 180) / Math.PI,
    w,
    h,
    closed: o.shape === 'polygon',
    points: polygon
      ? o.vertices.flatMap((v) => [v.x * s.pixelsPerMeter, -v.y * s.pixelsPerMeter])
      : undefined,
    stroke: 2.5,
    color: o.color ?? (o.fixed ? '#8b9aaa' : '#9d8afe'),
    opacity: o.opacity,
    visible: o.visible,
    layer: o.layer,
    order: o.order,
    locked: o.locked,
  }
}
export function fromProxy(o: Part, m: Mark, s: Sheet) {
  const polygon = o.shape === 'polygon' || o.shape === 'track'
  const p = toWorld(s, polygon ? m : coordinate(m, m.w / 2, m.h / 2))
  const sized = edited(
    edited(o, 'width', Math.abs(m.w) / s.pixelsPerMeter),
    'height',
    Math.abs(m.h) / s.pixelsPerMeter,
  )
  return aboveGround(s, {
    ...sized,
    x: limit('x', p.x),
    y: limit('y', p.y),
    angle: limit('angle', -m.rotation % 360),
  })
}
export function waterPatch(s: Sheet, id: string, patch: Partial<Water>): Sheet {
  const reset = ['width', 'height', 'fill', 'quality', 'model'].some((key) => key in patch)
  return {
    ...sheetOf(s),
    waters: s.waters?.map((w) => {
      if (w.id !== id) return w
      if (reset) return { ...w, ...patch, initialFluid: undefined }
      const initial = w.initialFluid
      if (initial && (patch.x !== undefined || patch.y !== undefined)) {
        const dx = (patch.x ?? w.x) - w.x,
          dy = (patch.y ?? w.y) - w.y
        return {
          ...w,
          ...patch,
          initialFluid: {
            ...initial,
            values: initial.values.map((v, k) => v + (k % 4 === 0 ? dx : k % 4 === 1 ? dy : 0)),
          },
        }
      }
      return { ...w, ...patch }
    }),
  }
}
