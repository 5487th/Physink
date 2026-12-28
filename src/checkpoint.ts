import { assemblySchema, rotate, minus, type Assembly, type Part, type Link } from './assembly.ts'
import { endpoints, pulleySupports } from './cables.ts'
import type { Frame } from './physics.ts'

const rad = Math.PI / 180
// Materialise otherwise implicit local hinge locations before updating the
// rest pose. A bob can move while its attachment remains in the same place.
export function explicitAnchors(a: Assembly, l: Link): Link {
  if (!['pin', 'torsion', 'weld', 'motor', 'slider'].includes(l.type)) return l
  const local = (id: string | null) => {
    const o = a.parts.find((item) => item.id === id)
    return o ? rotate(minus(l, o), -o.angle * rad) : undefined
  }
  return { ...l, offsetA: l.offsetA ?? local(l.a), offsetB: l.offsetB ?? local(l.b) }
}
export function atFrame(o: Part, b: Frame['b'][number]): Part {
  const { x, y, vx, vy, spin } = b
  return { ...o, x, y, vx, vy, spin, angle: (b.angle / rad) % 360 }
}
export function checkpoint(a: Assembly, f: Frame): Assembly | undefined {
  if (f.b.length !== a.parts.length) return
  const parts = a.parts.map((o, i) => atFrame(o, f.b[i]))
  const links = a.links.flatMap((l) => {
    const state = f.joints?.find((j) => j.id === l.id)
    if (state?.broken && l.type !== 'rope') return []
    const next = { ...explicitAnchors(a, l) }
    if (l.type === 'pulley') {
      const { groundA, groundB } = pulleySupports(a, l)
      next.groundA = groundA
      next.groundB = groundB
    }
    if (l.type === 'rope') {
      next.initialNodes = f.cables?.find((c) => c.id === l.id)?.nodes
      next.cutAt = state?.broken || l.cutAt
    }
    if (['pin', 'torsion', 'motor', 'weld', 'slider'].includes(l.type))
      next.reference =
        l.reference ??
        a.parts.find((o) => o.id === l.b)!.angle - (a.parts.find((o) => o.id === l.a)?.angle ?? 0)
    const { p } = endpoints(a, l, f)
    return l.a ? { ...next, x: p.x, y: p.y } : next
  })
  const waters = a.waters?.map((w) => {
    const state = f.fluids?.find((s) => s.id === w.id)
    return state
      ? {
          ...w,
          initialFluid: {
            step: state.step,
            feed: state.feed,
            sink: state.sink,
            seed: state.seed,
            values: Array.from(state.values),
          },
        }
      : w
  })
  if (!parts.length && waters?.length) return { ...a, parts, links, waters }
  const check = assemblySchema.safeParse({ ...a, parts, links, waters })
  return check.success ? check.data : undefined
}
