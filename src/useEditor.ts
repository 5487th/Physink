import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  active,
  aboveGround,
  maxLinks,
  maxParts,
  part,
  replacePart,
  type Assembly,
  type Part,
  type Link,
  type Point,
} from './assembly'
import {
  GROUND,
  WORLD,
  changeAssembly,
  chooseIds,
  duplicateSelection,
  takeSelection,
  putSelection,
  type SelectionBundle,
  emptyAssembly,
  entity,
  eraseSelection,
  protectsEndpoint,
  fromProxy,
  inkChanged,
  joinInk,
  keyOf,
  linkFor,
  mergeParts,
  newPlatform,
  partFor,
  previewInk,
  replaceStyle,
  uid,
  unjoin,
  withAssembly,
  withSheet,
} from './editor'
import {
  baseLayer,
  frozen,
  layersOf,
  paper,
  sheetOf,
  surface,
  water,
  type Sheet,
  type Decor,
} from './environment'
import { projectSchema, type Mark, type Project } from './schema'
import { makeJoint, jointAdvice } from './connections'
import { useLang } from './language'
import type { Frame } from './physics'
import { freeSlot, measuredParts, place, placeNew } from './placement'

export type Editor = ReturnType<typeof useEditor>
type Options = {
  p: Project
  commit: (next: Project, group?: boolean) => void
  focus: (id: string) => void
  disclose: () => void
  notify: (s: string) => void
  live: boolean
  frame?: Frame
  impulse: (id: string, j: Point) => void
  disturb: (id: string, type: import('./liquid').WaterAction, point?: Point) => void
  stopGrip: () => void
  lite: boolean
}
export function useEditor({
  p,
  commit,
  focus,
  disclose,
  notify,
  live,
  frame,
  impulse,
  disturb,
  stopGrip,
  lite,
}: Options) {
  const { t, am } = useLang()
  const [chosen, pick] = useState<string[]>([])
  const [points, vertices] = useState(false)
  const [currentLayer, drawOn] = useState('main')
  const [auto, autoSize] = useState(() => paper(800, 500))
  const resize = useCallback((w: number, h: number) => {
    if (w < 80 || h < 86) return
    const next = paper(w, h)
    autoSize((prev) => {
      // Selection chips occupy one small line below the drawing. Keep the
      // metre origin stable if that line opens during the very first drag.
      if (
        prev.pixelsPerMeter === next.pixelsPerMeter &&
        prev.ground?.width === next.ground?.width &&
        Math.abs((prev.origin?.y ?? 0) - (next.origin?.y ?? 0)) <= 40
      )
        return prev
      return next
    })
  }, [])
  useEffect(() => {
    pick([])
    vertices(false)
    drawOn('main')
  }, [p.id])
  const source = useMemo<Sheet>(
    () =>
      p.assembly
        ? { ...sheetOf(p.assembly), origin: p.assembly.origin ?? auto.origin }
        : (p.sheet ?? auto),
    [p.assembly, p.sheet, auto],
  )
  const doc = useMemo(() => previewInk(p, am), [p, am])
  const a = doc.assembly
  const sheet = useMemo<Sheet>(
    () => (a ? { ...sheetOf(a), origin: a.origin ?? source.origin } : source),
    [a, source],
  )
  const layer = layersOf(sheet).find((l) => l.id === currentLayer) ?? layersOf(sheet)[0]
  const ids = useMemo(
    () => chosen.filter((k) => k === WORLD || k === GROUND || !!entity(doc, sheet, k)),
    [chosen, doc, sheet],
  )
  const id = ids.at(-1) ?? ''
  const selected = partFor(a, id)
  const joint = linkFor(a, id)
  const objects = useMemo(
    () => [...new Set(ids.map((k) => partFor(a, k)).filter((o): o is Part => !!o))],
    [ids, a],
  )
  const locked = (k: string) => frozen(sheet, entity(doc, sheet, k) ?? {})
  const warn = () =>
    notify(
      t(
        'This edit would create invalid geometry or exceed a scene limit.',
        'የቅርጹን መጠንና የቁሶቹን ብዛት ያረጋግጡ።',
      ),
    )
  function send(next: Project | undefined, group = false) {
    if (!next || !projectSchema.safeParse(next).success) {
      warn()
      return false
    }
    commit(next, group)
    return true
  }
  function select(list: string[], reveal = true) {
    const next = [...new Set(list)]
    pick(next)
    vertices(false)
    const q = partFor(a, next.at(-1) ?? '')
    if (q) focus(q.id)
    if (reveal && next.length) disclose()
  }
  function choose(id: string, shift = false, individual = false) {
    const list = chooseIds(doc, sheet, ids, id, shift, individual)
    select(list)
  }
  function changeInk(marks: Mark[]) {
    try {
      let next = inkChanged(p, marks, sheet, am, live)
      if (next.assembly && marks.length > p.marks.length)
        next = changeAssembly(next, placeNew(next.assembly, p.assembly, frame))
      if (
        live &&
        next.assembly &&
        next.assembly.parts.length === maxParts &&
        marks.length > p.marks.length
      )
        notify(t('At the body limit. Extra strokes stay as ink.', 'ተጨማሪ ስዕሎች ሳይንቀሳቀሱ ይቀራሉ።'))
      return send(next)
    } catch {
      warn()
      return false
    }
  }
  function transform(transforms: Mark[]) {
    const input = transforms.filter((m) => !locked(m.id))
    const byId = new Map(input.map((m) => [m.id, m]))
    const hasInk = p.marks.some((m) => byId.has(m.id))
    try {
      let next = hasInk
        ? inkChanged(
            p,
            p.marks.map((m) => byId.get(m.id) ?? m),
            sheet,
            am,
            live,
          )
        : p
      const model = next.assembly
      if (model) {
        const parts = model.parts.map((o) => {
          const proxy = byId.get(keyOf(o))
          return proxy && !p.marks.some((m) => m.id === proxy.id) ? fromProxy(o, proxy, sheet) : o
        })
        next = withAssembly(next, { ...model, parts })
      }
      send(next)
    } catch {
      warn()
    }
  }
  function setAssembly(next: Assembly, coalesce = false) {
    return send(changeAssembly(doc, { ...next, origin: next.origin ?? sheet.origin }), coalesce)
  }
  function updatePart(o: Part, coalesce = false) {
    if (!a || locked(keyOf(o))) return
    setAssembly(replacePart(a, o), coalesce)
  }
  function updateLink(l: Link) {
    if (!a || locked(keyOf(l))) return
    setAssembly({ ...a, links: a.links.map((q) => (q.id === l.id ? l : q)) })
  }
  function world(patch: Partial<Sheet>, coalesce = false) {
    let next = withSheet(p, { ...sheet, ...patch })
    if (patch.floor || patch.ground) {
      if (next.assembly) {
        const a = next.assembly
        next = changeAssembly(next, { ...a, parts: a.parts.map((o) => aboveGround(a, o)) })
      }
    }
    send(next, coalesce)
  }
  function style(values: Decor & { name?: string }, items = ids, coalesce = false) {
    const keys = values.locked !== undefined ? items : items.filter((k) => !locked(k))
    if (keys.length) send(replaceStyle(p, sheet, keys, values), coalesce)
  }
  function remove(list = ids) {
    if (!list.length) return
    if (list.some((k) => protectsEndpoint(p.assembly, k)))
      return notify(
        t(
          'Unlock the attached connection or its layer before deleting its endpoint.',
          'ቁሱን ከመሰረዝዎ በፊት የግንኙነቱን ወይም የንብርብሩን መቆለፊያ ይክፈቱ።',
        ),
      )
    try {
      if (send(eraseSelection(p, sheet, list, am))) select([])
    } catch {
      warn()
    }
  }
  function copy() {
    const copied = duplicateSelection(doc, sheet, ids, frame, layer.id)
    if (!copied) return warn()
    if (send(copied.result)) select(copied.ids)
  }
  function take() {
    if (!ids.length || ids.some(locked)) return
    return takeSelection(doc, sheet, ids, frame)
  }
  function paste(bundle: SelectionBundle, cut = false) {
    const next = putSelection(doc, sheet, bundle, frame, layer.id, cut)
    if (!next) {
      notify(
        t(
          'Could not paste. Check limits, layers and joint endpoints.',
          'መለጠፍ አልተቻለም። ንብርብሮችንና ግንኙነቶችን ይመልከቱ።',
        ),
      )
      return false
    }
    if (!send(next.result)) return false
    select(next.ids)
    return true
  }
  function group(undo = false) {
    style({ group: undo ? undefined : uid() })
  }
  function join(undo = false) {
    if (ids.some(locked)) return
    if (undo) {
      const rest = unjoin(p.marks, id)
      if (rest && changeInk(rest.marks)) select(rest.ids)
      return
    }
    const united = joinInk(p.marks, ids)
    if (!united)
      return notify(
        t('Choose open strokes that form a single, non-crossing outline.', 'የማይቋረጡ ክፍት መስመሮችን ይምረጡ።'),
      )
    if (changeInk(united.marks)) select([united.id])
  }
  function merge(undo = false) {
    if (!objects.length || ids.some(locked)) return
    const result = mergeParts(doc, ids, undo)
    if (!result)
      return notify(t('Choose two solid shapes to make one rigid body.', 'ሁለት ዝግ ቅርጾችን ይምረጡ።'))
    send(result)
  }
  function add(
    type: 'platform' | 'water' | 'disk' | 'box',
    pos?: Point,
    tank?: { width: number; height: number },
  ) {
    if (layer.locked || !layer.visible)
      return notify(t('Choose an unlocked, visible layer.', 'ክፍት እና የሚታይ ንብርብር ይምረጡ።'))
    const floor = surface(sheet)
    const id = uid()
    if (type === 'water') {
      if ((sheet.waters?.length ?? 0) >= 8) return warn()
      const w = water({
        id,
        layer: layer.id,
        name: t('Water', 'ውሃ') + ' ' + ((sheet.waters?.length ?? 0) + 1),
        x: floor.x,
        y: floor.y,
        width: Math.max(2, floor.width * 0.62),
        height: 3,
        fill: 0.72,
        model: 'particles',
        tank: true,
        quality: lite ? 'eco' : 'standard',
        ...pos,
        ...tank,
      })
      world({ waters: [...(sheet.waters ?? []), w] })
    } else {
      const scene = a ?? emptyAssembly(sheet)
      if (scene.parts.length >= maxParts) return warn()
      const x = floor.x + ((scene.parts.length % 4) - 1.5) * 1.22,
        y = floor.y + Math.min(4, ((sheet.origin?.y ?? 260) / sheet.pixelsPerMeter) * 0.64)
      const n = scene.parts.filter((o) => o.shape === (type === 'disk' ? 'disk' : 'box')).length + 1
      const o =
        type === 'platform'
          ? newPlatform(sheet, { id, name: t('Platform', 'መድረክ') + ' ' + n, layer: layer.id, ...pos })
          : aboveGround(
              sheet,
              part(id, {
                x,
                y,
                layer: layer.id,
                shape: type,
                name: (type === 'disk' ? t('Ball', 'ኳስ') : t('Block', 'ሳጥን')) + ' ' + n,
                ...pos,
              }),
            )
      const others = measuredParts(scene, frame)
      const placed = pos ? place(sheet, o, others) : freeSlot(sheet, o, others)
      if (!setAssembly({ ...scene, parts: [...scene.parts, placed] })) return
    }
    select([id])
    if (type !== 'water') focus(id)
  }
  function attach(type: Link['type'], law?: Link['law']) {
    if (!a || !objects.length || a.links.length >= maxLinks || objects.some((o) => locked(keyOf(o))))
      return warn()
    const b = objects.find((o) => !o.fixed) ?? objects.at(-1)!
    const start = objects.find((o) => o !== b)
    if ((!start && b.fixed) || (start?.compound && start.compound === b.compound)) return warn()
    const l = makeJoint(a, b.id, type, start?.id ?? null, frame)
    if (type === 'spring') l.law = law ?? 'both'
    const reason = jointAdvice(a, l, t)
    if (reason) return notify(reason)
    l.layer = layer.id
    if (setAssembly({ ...a, links: [...a.links, l] })) select([l.id])
  }
  function newLayer() {
    const layers = layersOf(sheet)
    if (layers.length >= 16) return warn()
    const id = uid()
    world({
      layers: [...layers, { ...baseLayer, id, name: t('Layer', 'ንብርብር') + ' ' + (layers.length + 1) }],
    })
    drawOn(id)
  }
  return {
    doc,
    p,
    sheet,
    a,
    ids,
    id,
    layer,
    drawOn,
    resize,
    select,
    choose,
    selected,
    objects,
    joint,
    current: a ? a.parts[active(a, selected?.id)] : undefined,
    locked,
    points,
    vertices,
    changeInk,
    transform,
    send,
    setAssembly,
    updatePart,
    updateLink,
    world,
    style,
    remove,
    copy,
    take,
    paste,
    group,
    join,
    merge,
    add,
    attach,
    newLayer,
    frame,
    impulse,
    disturb,
    stopGrip,
    live,
  }
}
