import { constrain, type Assembly, type Point } from './assembly.ts'
import { inverseInertia, type Dynamics, type LiveState } from './dynamics.ts'
import type { Water } from './environment.ts'
import { displacedForce, immersion } from './hydro.ts'
import type { FluidFrame } from './physics.ts'
import { fluidBoundary } from './fluidBoundary.ts'
import { pressureGrid } from './pressure.ts'

export type WaterAction = 'splash' | 'pour' | 'drain'
const budgets = { eco: 138, standard: 320, fine: 640 } as const
const slabDepth = 0.01 // mass carried by water particles in a 1 cm model slice
const rowHeight = Math.sqrt(3) / 2
export function tankDimensions(w: Water, n: number) {
  const target = Math.min(Math.max(48, Math.floor(1024 / n)), budgets[w.quality ?? 'standard'])
  const step = Math.sqrt((w.width * w.height) / (rowHeight * target))
  // Constrain skinny containers. More particles would buy length rather
  // than a meaningful two-dimensional field in a sub-cell-wide channel.
  const cols = Math.max(1, Math.round(w.width / step - 0.5))
  const spacing = w.width / (cols + 0.5)
  const capacity = Math.min(1024, Math.max(64, Math.ceil(target * 1.5)))
  return { step: spacing, cols, capacity }
}
export function waterEngine(a: Assembly, d: Dynamics, g: number, prior?: LiveState) {
  const bounds = fluidBoundary(a, d)
  function create(w: Water) {
    const { capacity, cols, step } = tankDimensions(w, d.liquids.length)
    const cell = step * step * rowHeight
    const mass = Math.max(0.0001, w.density * cell * slabDepth)
    const left = w.x - w.width / 2
    const grid = pressureGrid(capacity, step)
    const buf = () => new Float64Array(capacity)
    const x = buf(),
      y = buf(),
      vx = buf(),
      vy = buf(),
      oldX = buf(),
      oldY = buf()
    const set = { x, y, oldX, oldY, radius: step * 0.44, count: 0 }
    let feed = 0,
      sink = 0,
      seed = 0
    function add(u: number, v: number, dx: number, dy: number) {
      if (set.count >= capacity) return false
      const k = set.count++
      x[k] = u
      y[k] = v
      vx[k] = dx
      vy[k] = dy
      return true
    }
    function remove(k: number) {
      const last = --set.count
      if (k === last) return
      x[k] = x[last]
      y[k] = y[last]
      vx[k] = vx[last]
      vy[k] = vy[last]
    }
    const before = prior?.assembly.waters?.find((q) => q.id === w.id)
    const resume =
      !!before &&
      before.width === w.width &&
      before.height === w.height &&
      before.fill === w.fill &&
      before.quality === w.quality
    const old = resume ? prior?.frame.fluids?.find((q) => q.id === w.id) : undefined
    const saved = old ?? w.initialFluid
    if (saved && Math.abs(saved.step - step) < 0.0001) {
      feed = saved.feed
      sink = saved.sink
      seed = saved.seed
      const points = saved.values
      for (let i = 0; i < points.length; i += 4) {
        const u = points[i] + (old && before ? w.x - before.x : 0),
          v = points[i + 1] + (old && before ? w.y - before.y : 0)
        add(u, v, points[i + 2], points[i + 3])
      }
    } else {
      const initial = Math.min(capacity, Math.round((w.fill * w.width * w.height) / cell))
      for (let i = 0; i < initial; i++) {
        const r = Math.floor(i / cols)
        add(
          left + ((i % cols) + 0.5 + (r % 2) * 0.5) * step,
          w.y + (0.5 + r * rowHeight) * step,
          w.flowX,
          w.flowY,
        )
      }
    }
    const spout = () => left + w.width * (w.spout ?? 0.5)
    const outlet = () => left + w.width * (w.outlet ?? 0.5)
    function pour(n: number, at?: Point) {
      let count = 0
      for (let i = 0; i < n && set.count < capacity; i++) {
        seed = (seed + 1) % 1000000000
        const e = ((seed * 0.61803398875) % 1) - 0.5
        const u = (at?.x ?? spout()) + (n <= 1 ? e * 1.8 : (i % 5) - 2) * step
        const v =
          (at?.y ?? w.y + w.height + step * 0.65) + step * (Math.floor(i / 5) + 0.08 * Math.cos(seed))
        if (add(u, v, w.jetX ?? 0, w.jetY ?? -1.5)) count++
      }
      return count
    }
    function drain(n: number, p?: Point) {
      let count = 0
      for (let k = 0; k < n && set.count; k++) {
        let best = -1,
          m = p ? Infinity : (step * 2.5) ** 2
        for (let i = 0; i < set.count; i++) {
          const r = (x[i] - (p?.x ?? outlet())) ** 2 + (y[i] - (p?.y ?? w.y)) ** 2
          if (r < m) {
            best = i
            m = r
          }
        }
        if (best < 0) break
        remove(best)
        count++
      }
      return count
    }
    function disturb(type: WaterAction, p?: Point) {
      const amount = Math.max(4, Math.min(16, Math.round(0.04 * capacity)))
      if (type === 'pour') return pour(amount, p) > 0
      if (type === 'drain') return drain(amount, p ?? { x: outlet(), y: w.y }) > 0
      if (!set.count) return false
      const u = p?.x ?? w.x
      let v = p?.y
      if (v === undefined) {
        v = -Infinity
        for (let i = 0; i < set.count; i++) if (Math.abs(x[i] - u) < step * 3) v = Math.max(v, y[i])
        if (!Number.isFinite(v)) return false
      }
      const r = Math.max(step * 4, 0.6)
      let touched = false
      for (let i = 0; i < set.count; i++) {
        const dx = x[i] - u,
          dy = y[i] - v
        const f = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / r)
        if (!f) continue
        vx[i] += (dx / r) * 12 * f
        vy[i] += 5.5 * f
        touched = true
      }
      return touched
    }
    const neighbors = new Uint16Array(capacity)
    // Estimate the local wetted cap from particles around each solid.
    // Clip each convex piece at that cap for hydrostatic buoyancy. The same
    // impulse acts with opposite signs on the body and nearby water mass.
    function couple(i: number, dt: number, support: ReturnType<typeof grid.liquidSupport>) {
      const b = d.bodies[i],
        o = a.parts[i]
      if (!b.isDynamic() || o.fluid === false || !set.count) return
      const at = d.center(i),
        outline = d.outlines[i],
        r = outline.radius + 2.3 * step
      let hi = -Infinity,
        top = -Infinity,
        lower = Infinity,
        minX = Infinity,
        maxX = -Infinity
      let count = 0,
        ux = 0,
        uy = 0
      for (let k = 0; k < set.count; k++) {
        const dx = x[k] - at.x,
          dy = y[k] - at.y
        if (dx * dx + dy * dy > r * r) continue
        if (support.peers[k] < 2) continue
        neighbors[count++] = k
        ux += vx[k]
        uy += vy[k]
        if (support.peers[k] >= 3 && (support.below[k] || support.peers[k] >= 5)) {
          if (y[k] > hi) {
            top = hi
            hi = y[k]
          } else if (y[k] > top) top = y[k]
        }
        lower = Math.min(lower, y[k])
        minX = Math.min(minX, x[k])
        maxX = Math.max(maxX, x[k])
      }
      if (count < 2 || !Number.isFinite(top)) return
      const level = top + step * 0.48
      const h = lower - step * 0.52
      const box = {
        ...w,
        x: (minX + maxX) / 2,
        width: maxX - minX + step,
        y: h,
        height: level - h,
        fill: 1,
      }
      const result = immersion(outline, at, d.angle(i), box)
      if (!result) return
      const { fraction, center: q } = result
      const velocity = b.getLinearVelocityFromWorldPoint(q)
      const center = b.getWorldCenter()
      const fluidMass = mass * count
      const inverse =
        1 / b.getMass() +
        1 / fluidMass +
        inverseInertia(b) * ((q.x - center.x) ** 2 + (q.y - center.y) ** 2)
      const gain = -Math.expm1(-w.drag * fraction * dt) / inverse
      const lift = displacedForce(o, w, g, fraction)
      const jx = (ux / count - velocity.x) * gain
      const jy = (uy / count - velocity.y) * gain + lift * dt
      if (!Number.isFinite(jx + jy)) throw Error('Invalid liquid impulse')
      b.applyLinearImpulse({ x: jx, y: jy }, q, true)
      for (let k = 0; k < count; k++) {
        vx[neighbors[k]] -= jx / fluidMass
        vy[neighbors[k]] -= jy / fluidMass
      }
    }
    const passes = w.quality === 'eco' ? 2 : w.quality === 'fine' ? 4 : 3
    function advance(dt: number) {
      if (w.emit) {
        feed += (w.emit * dt) / cell
        const n = Math.floor(feed)
        feed -= n
        if (n) pour(Math.min(n, capacity))
      }
      if (w.drain) {
        sink += (w.drain * dt) / cell
        const n = Math.floor(sink)
        sink -= n
        if (n) drain(Math.min(n, capacity))
      }
      if (!set.count) return
      if (a.parts.length) {
        const support = grid.liquidSupport(set)
        for (let i = 0; i < a.parts.length; i++) couple(i, dt, support)
      }
      const wind = w.flowX || w.flowY ? 1 - Math.exp(-dt * 1.65) : 0
      // A CFL speed cap limits tunnelling across thin walls, particularly
      // when the user changes density by several orders of magnitude.
      const maxSpeed = Math.min(48, (0.78 * step) / dt)
      for (let i = 0; i < set.count; i++) {
        oldX[i] = x[i]
        oldY[i] = y[i]
        vx[i] += (w.flowX - vx[i]) * wind
        vy[i] += (w.flowY - vy[i]) * wind - g * dt
        const speed2 = vx[i] * vx[i] + vy[i] * vy[i]
        const f = speed2 > maxSpeed * maxSpeed ? maxSpeed / Math.sqrt(speed2) : 1
        x[i] += vx[i] * dt * f
        y[i] += vy[i] * dt * f
      }
      bounds.project(set)
      grid.find(set)
      for (let i = 0; i < passes; i++) {
        grid.project(set)
        bounds.project(set)
      }
      for (let i = set.count - 1; i >= 0; i--) {
        if (!Number.isFinite(x[i] + y[i])) throw Error('Invalid particle position')
        if (Math.abs(x[i]) > 450 || Math.abs(y[i]) > 450) {
          remove(i)
          continue
        }
        vx[i] = constrain((x[i] - oldX[i]) / dt, -maxSpeed, maxSpeed)
        vy[i] = constrain((y[i] - oldY[i]) / dt, -maxSpeed, maxSpeed)
      }
      if (w.viscosity !== 0) grid.diffuse(vx, vy, w.viscosity ?? 1.35, dt)
    }
    function sample(): FluidFrame {
      const values = new Float32Array(set.count * 4)
      for (let k = 0; k < set.count; k++) {
        values[4 * k] = x[k]
        values[4 * k + 1] = y[k]
        values[4 * k + 2] = vx[k]
        values[4 * k + 3] = vy[k]
      }
      return { id: w.id, step, values, sink, feed, seed }
    }
    return { id: w.id, advance, disturb, sample }
  }
  const batches = d.liquids.map(create)
  return {
    step(dt: number) {
      bounds.prepare()
      for (const water of batches) water.advance(dt)
    },
    disturb(id: string, type: WaterAction, p?: Point) {
      return batches.find((q) => q.id === id)?.disturb(type, p) ?? false
    },
    sample() {
      return batches.map((b) => b.sample())
    },
    active: batches.length > 0,
  }
}
