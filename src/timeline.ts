import type { Run, Frame, Body } from './physics.ts'
import type { Assembly } from './assembly.ts'

// Transfer one dense numeric buffer instead of cloning tens of thousands of
// nested JS objects between the worker and the browser for every parameter edit.
type Packed = {
  meta: Omit<Run, 'assembly' | 'frames'>
  values: Float64Array
  fluids?: Frame['fluids'][]
  ropes?: { id: string; count: number }[]
  joints?: string[]
  sensors?: [number, [string, string][]][]
}
export type Work = { assembly: Assembly; g: number }
export type ResponseData = Packed | { error: true }
const stride = 14
export function pack(run: Run): Packed {
  const { frames, assembly, ...meta } = run
  const count = assembly!.parts.length
  const ropes = frames[0]?.cables?.map((c) => ({ id: c.id, count: c.nodes.length }))
  const cableWidth = ropes?.reduce((n, r) => n + 4 * r.count, 0) ?? 0
  const joints = frames[0]?.joints?.map((l) => l.id)
  const sensors: [number, [string, string][]][] = []
  const values = new Float64Array(
    frames.length * (stride * count + 2 + cableWidth + 5 * (joints?.length ?? 0)),
  )
  let n = 0
  for (const [i, f] of frames.entries()) {
    values[n++] = f.t
    values[n++] = f.theta
    for (const o of f.b) {
      values[n++] = o.m
      values[n++] = o.x
      values[n++] = o.y
      values[n++] = o.vx
      values[n++] = o.vy
      values[n++] = o.ax
      values[n++] = o.ay
      values[n++] = o.angle
      values[n++] = o.spin
      values[n++] = o.speed
      values[n++] = o.acc
      values[n++] = o.ke
      values[n++] = o.pe
      values[n++] = o.energy
    }
    if (f.joints)
      for (const j of f.joints) {
        values[n++] = j.force
        values[n++] = j.torque
        values[n++] = j.travel
        values[n++] = j.energy
        values[n++] = j.broken
      }
    if (f.overlaps) sensors.push([i, f.overlaps])
    if (f.cables)
      for (const c of f.cables)
        for (const p of c.nodes) {
          values[n++] = p.x
          values[n++] = p.y
          values[n++] = p.vx
          values[n++] = p.vy
        }
  }
  return {
    values,
    meta,
    ropes,
    sensors,
    joints,
    fluids: frames[0]?.fluids ? frames.map((f) => f.fluids) : undefined,
  }
}
export function unpack(
  { meta, values: v, ropes, sensors, joints, fluids }: Packed,
  assembly: Assembly,
): Run {
  const count = assembly.parts.length
  const overlaps = new Map(sensors)
  const cableWidth = ropes?.reduce((n, r) => n + 4 * r.count, 0) ?? 0
  if (v.length % (count * stride + 2 + cableWidth + 5 * (joints?.length ?? 0)))
    throw Error('Unexpected timeline size')
  const frames: Frame[] = []
  let n = 0
  while (n < v.length) {
    const t = v[n++],
      theta = v[n++],
      b: Body[] = []
    for (let i = 0; i < count; i++)
      b.push({
        m: v[n++],
        x: v[n++],
        y: v[n++],
        vx: v[n++],
        vy: v[n++],
        ax: v[n++],
        ay: v[n++],
        angle: v[n++],
        spin: v[n++],
        speed: v[n++],
        acc: v[n++],
        ke: v[n++],
        pe: v[n++],
        energy: v[n++],
      })
    const f: Frame = { t, b, theta }
    if (fluids) f.fluids = fluids[frames.length]
    if (joints)
      f.joints = joints.map((id) => ({
        id,
        force: v[n++],
        torque: v[n++],
        travel: v[n++],
        energy: v[n++],
        broken: v[n++],
      }))
    if (overlaps.has(frames.length)) f.overlaps = overlaps.get(frames.length)
    if (ropes)
      f.cables = ropes.map((r) => ({
        id: r.id,
        nodes: Array.from({ length: r.count }, () => ({ x: v[n++], y: v[n++], vx: v[n++], vy: v[n++] })),
      }))
    frames.push(f)
  }
  return { ...meta, frames, assembly }
}
