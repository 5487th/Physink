import type { ParticleSet } from './fluidBoundary.ts'

// Incompressibility from a position-based density constraint. Hashing
// only touches cells adjacent to the kernel support. Pair corrections
// cancel, so internal pressure and viscosity conserve linear momentum.
export function pressureGrid(capacity: number, spacing: number) {
  const h = spacing * 2.1,
    h2 = h * h
  const kernel = (distance: number) => Math.max(0, 1 - distance / h) ** 2
  const target = 6 * (kernel(spacing) + kernel(Math.sqrt(3) * spacing) + kernel(2 * spacing))
  const head = new Int32Array(4096),
    next = new Int32Array(capacity)
  const cell = (i: number, j: number) => ((i * 73856093) ^ (j * 19349663)) & 4095
  const count = capacity * 26
  const from = new Uint16Array(count),
    to = new Uint16Array(count)
  const ux = new Float32Array(count),
    uy = new Float32Array(count),
    length = new Float32Array(count)
  const tempX = new Float64Array(capacity),
    tempY = new Float64Array(capacity)
  const rho = new Float64Array(capacity),
    grad2 = new Float64Array(capacity),
    lambda = new Float64Array(capacity)
  let pairs = 0
  function find({ x, y, count: n }: ParticleSet) {
    head.fill(-1)
    pairs = 0
    for (let i = 0; i < n; i++) {
      const a = Math.floor(x[i] / h),
        b = Math.floor(y[i] / h)
      for (let u = a - 1; u <= a + 1; u++)
        for (let v = b - 1; v <= b + 1; v++) {
          for (let j = head[cell(u, v)]; j !== -1; j = next[j]) {
            const dx = x[i] - x[j],
              dy = y[i] - y[j],
              r2 = dx * dx + dy * dy
            if (r2 >= h2 || pairs >= count) continue
            if (Math.floor(x[j] / h) !== u || Math.floor(y[j] / h) !== v) continue
            from[pairs] = i
            to[pairs] = j
            pairs++
          }
        }
      const bucket = cell(a, b)
      next[i] = head[bucket]
      head[bucket] = i
    }
  }
  const peers = new Uint16Array(capacity),
    below = new Uint16Array(capacity)
  // Surface particles in a bath have close neighbours, including a lower
  // row. Loose spray and a thin film carried on top of a moving block
  // cannot set the hydrostatic level of the pool beneath that block.
  function liquidSupport(set: ParticleSet) {
    find(set)
    const { x, y, count: n } = set
    peers.fill(0, 0, n)
    below.fill(0, 0, n)
    const range2 = (1.55 * spacing) ** 2
    const drop = 0.36 * spacing
    for (let k = 0; k < pairs; k++) {
      const a = from[k],
        b = to[k],
        dy = y[a] - y[b]
      if ((x[a] - x[b]) ** 2 + dy * dy >= range2) continue
      peers[a]++
      peers[b]++
      if (dy > drop) below[a]++
      if (dy < -drop) below[b]++
    }
    return { peers, below }
  }
  function project({ x, y, count: n }: ParticleSet) {
    tempX.fill(0, 0, n)
    tempY.fill(0, 0, n)
    rho.fill(0, 0, n)
    grad2.fill(0, 0, n)
    for (let k = 0; k < pairs; k++) {
      const i = from[k],
        j = to[k],
        dx = x[i] - x[j],
        dy = y[i] - y[j]
      const d = Math.sqrt(dx * dx + dy * dy)
      const q = Math.max(0, 1 - d / h)
      const gx = d > 1e-9 ? dx / d : 1,
        gy = d > 1e-9 ? dy / d : 0
      length[k] = d
      ux[k] = gx
      uy[k] = gy
      const q2 = q * q
      rho[i] += q2
      rho[j] += q2
      tempX[i] += gx * q
      tempX[j] -= gx * q
      tempY[i] += gy * q
      tempY[j] -= gy * q
      grad2[i] += q2
      grad2[j] += q2
    }
    for (let k = 0; k < n; k++) {
      const d = grad2[k] + tempX[k] * tempX[k] + tempY[k] * tempY[k]
      lambda[k] = (Math.max(0, rho[k] - target) * 0.33 * h) / (d + 0.03)
      tempX[k] = 0
      tempY[k] = 0
    }
    for (let k = 0; k < pairs; k++) {
      const i = from[k],
        j = to[k],
        d = length[k]
      const u = (lambda[i] + lambda[j]) * Math.max(0, 1 - d / h) + 0.4 * Math.max(0, spacing * 0.77 - d)
      const dx = u * ux[k],
        dy = u * uy[k]
      tempX[i] += dx
      tempX[j] -= dx
      tempY[i] += dy
      tempY[j] -= dy
    }
    for (let i = 0; i < n; i++) {
      const d = tempX[i] * tempX[i] + tempY[i] * tempY[i]
      const m = d > 0.0625 * spacing * spacing ? (0.25 * spacing) / Math.sqrt(d) : 1
      x[i] += m * tempX[i]
      y[i] += m * tempY[i]
    }
  }
  function diffuse(vx: Float64Array, vy: Float64Array, viscosity: number, dt: number) {
    const amount = -Math.expm1(-viscosity * dt * 8)
    for (let k = 0; k < pairs; k++) {
      const i = from[k],
        j = to[k]
      const q = Math.max(0, 1 - length[k] / h)
      const m = Math.min(0.25, amount * q * q)
      const dx = (vx[j] - vx[i]) * m,
        dy = (vy[j] - vy[i]) * m
      vx[i] += dx
      vx[j] -= dx
      vy[i] += dy
      vy[j] -= dy
    }
  }
  return { find, project, diffuse, liquidSupport }
}
