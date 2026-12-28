import type { Setup, Params, Kind } from './schema.ts'
import { simulateAssembly } from './world.ts'
export const hz = 120
export type Body = ReturnType<typeof body>
export function body(
  m: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  ax: number,
  ay: number,
  pe: number,
  extra = 0,
  angle = 0,
  spin = 0,
) {
  const speed = Math.hypot(vx, vy),
    ke = 0.5 * m * speed ** 2 + extra
  return {
    m,
    angle,
    spin,
    x,
    y,
    vx,
    vy,
    ax,
    ay,
    speed,
    acc: Math.hypot(ax, ay),
    ke,
    pe,
    energy: ke + pe,
  }
}
export type CableFrame = { id: string; nodes: { x: number; y: number; vx: number; vy: number }[] }
export type JointFrame = {
  id: string
  force: number
  torque: number
  travel: number
  energy: number
  broken: number
}
export type FluidFrame = {
  id: string
  step: number
  values: Float32Array
  feed: number
  sink: number
  seed: number
}
export type Frame = {
  fluids?: FluidFrame[]
  joints?: JointFrame[]
  t: number
  b: Body[]
  theta: number
  cables?: CableFrame[]
  overlaps?: [string, string][]
}
export type Run = ReturnType<typeof analytic> & {
  floorTimes?: (number | null)[]
  assembly?: Setup['assembly']
}
export function solve(s: Setup): Run {
  return s.assembly ? simulateAssembly(s.assembly, s.p.g) : analytic(s)
}
export const radians = (a: number) => (a * Math.PI) / 180
export function launch(p: Params, fall = false) {
  const u = fall ? 0 : p.v * Math.cos(radians(p.angle)),
    v = fall ? -p.v : p.v * Math.sin(radians(p.angle)),
    c = p.drag / p.m
  const sample = (t: number) => {
    const z = c * t
    // Use the first terms of the exponential series when t and the
    // integrated decay are too close for reliable subtraction.
    const f = z < 1e-4 ? t * (1 - z * (1 / 2 - z * (1 / 6 - z / 24))) : -Math.expm1(-z) / c
    const gravityIntegral =
      z < 1e-4 ? t * t * (1 / 2 - z * (1 / 6 - z * (1 / 24 - z / 120))) : (t - f) / c
    const vx = u * Math.exp(-c * t),
      vy = v * Math.exp(-c * t) - p.g * f
    const y = p.h + v * f - p.g * gravityIntegral
    return body(p.m, u * f, Math.max(0, y), vx, vy, -c * vx, -p.g - c * vy, p.m * p.g * Math.max(0, y))
  }
  let land = Infinity
  if (p.h === 0 && (v < 0 || (v === 0 && (p.g > 0 || u === 0)))) land = 0
  else if (!c && p.g) {
    const speed = Math.sqrt(v * v + 2 * p.g * p.h)
    land = v < 0 ? (2 * p.h) / (speed - v) : (v + speed) / p.g
  } else if (!c && v < 0) land = -p.h / v
  else if (c && (p.g > 0 || p.h + v / c < 0)) {
    let hi = 1,
      lo = 0
    while (sample(hi).y > 0 && hi < 1e7) hi *= 2
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2
      if (sample(mid).y > 0) lo = mid
      else hi = mid
    }
    land = hi
  }
  const apex = v <= 0 ? 0 : !p.g ? Infinity : c ? Math.log1p((c * v) / p.g) / c : v / p.g
  return { sample, land, apex }
}
export function incline(p: Params, roll: boolean) {
  const a = radians(p.angle)
  return roll ? (5 * p.g * Math.sin(a)) / 7 : p.g * (Math.sin(a) - p.mu * Math.cos(a))
}
export function afterImpact({ m, m2, v, v2, e }: Params) {
  return [
    (m * v + m2 * v2 - m2 * e * (v - v2)) / (m + m2),
    (m * v + m2 * v2 + m * e * (v - v2)) / (m + m2),
  ]
}
function advance(theta: number, w: number, dt: number, alpha: (t: number, w: number) => number) {
  const a1 = alpha(theta, w),
    w2 = w + (a1 * dt) / 2,
    a2 = alpha(theta + (w * dt) / 2, w2),
    w3 = w + (a2 * dt) / 2,
    a3 = alpha(theta + (w2 * dt) / 2, w3),
    w4 = w + a3 * dt,
    a4 = alpha(theta + w3 * dt, w4)
  return [theta + (dt / 6) * (w + 2 * w2 + 2 * w3 + w4), w + (dt / 6) * (a1 + 2 * a2 + 2 * a3 + a4)]
}
export function oscillator(p: Params, t: number) {
  const beta = p.drag / (2 * p.m),
    w2 = p.k / p.m,
    disc = w2 - beta ** 2,
    r = Math.sqrt(Math.abs(disc)),
    c = p.v + beta * p.d
  let x: number, v: number
  if (Math.abs(disc) < 1e-10) {
    x = (p.d + c * t) * Math.exp(-beta * t)
    v = c * Math.exp(-beta * t) - beta * x
  } else if (disc < 0) {
    const a = ((p.d + c / r) * Math.exp((-beta + r) * t)) / 2,
      b = ((p.d - c / r) * Math.exp((-beta - r) * t)) / 2
    x = a + b
    v = (-beta + r) * a + (-beta - r) * b
  } else {
    x = (p.d * Math.cos(r * t) + (c / r) * Math.sin(r * t)) * Math.exp(-beta * t)
    v = (c * Math.cos(r * t) - p.d * r * Math.sin(r * t)) * Math.exp(-beta * t) - beta * x
  }
  return body(p.m, x, 0, v, 0, -w2 * x - 2 * beta * v, 0, (p.k * x * x) / 2)
}
// Coulomb friction at rest and at reversal. Positive motion is rightward.
export function pushed(p: Params, t: number) {
  const f = p.mu * p.m * p.g
  let a = (p.force - f) / p.m,
    v = p.v,
    x = 0
  if (a < 0 && t >= -v / a) {
    const stop = -v / a
    x = (v * stop) / 2
    t -= stop
    v = 0
    a = Math.min(0, (p.force + f) / p.m)
  }
  return body(p.m, x + v * t + (a * t * t) / 2, 0, v + a * t, 0, a, 0, 0)
}
function analytic({ kind, p, rolling }: Setup) {
  const { g, m, m2, v, v2, l, arm } = p
  const a = radians(p.angle),
    sn = Math.sin(a),
    cs = Math.cos(a)
  const flight = launch(p, kind === 'fall'),
    ballistic = kind === 'projectile' || kind === 'fall'
  const slope = incline(p, rolling),
    atwood = (g * (m - m2)) / (m + m2)
  const hit = v > v2 ? l / (v - v2) : Infinity,
    [va, vb] = afterImpact(p)
  const stop = slope < 0 ? -v / slope : Infinity
  const endSpeedSq = v * v + 2 * l * slope
  const slideEnd =
    endSpeedSq >= 0 && v + Math.sqrt(endSpeedSq) > 0 ? (2 * l) / (v + Math.sqrt(endSpeedSq)) : Infinity
  const limit = ballistic
    ? flight.land
    : kind === 'ramp'
      ? Math.min(slideEnd, stop)
      : kind === 'pulley'
        ? Math.sqrt((2 * l) / Math.abs(atwood))
        : Infinity
  const duration = Math.min(
    limit,
    ballistic
      ? 90
      : kind === 'collision'
        ? Math.max(5, Math.min(30, hit + 2))
        : kind === 'push'
          ? 6
          : kind === 'ramp' || kind === 'pulley'
            ? 30
            : 12,
  )
  const total = Number.isFinite(duration) ? duration : 12
  const frames: Frame[] = []
  let theta = a,
    w = 0
  const alpha = (th: number, omega: number) =>
    kind === 'pendulum'
      ? (-g / l) * Math.sin(th) - (p.drag / m) * omega
      : (g * (m * l - m2 * arm) * Math.cos(th)) / (m * l * l + m2 * arm * arm)
  function at(t: number): Body[] {
    switch (kind) {
      case 'fall':
      case 'projectile':
        return [flight.sample(t)]
      case 'ramp': {
        const s = v * t + 0.5 * slope * t * t,
          u = v + slope * t,
          y = Math.max(0, (l - s) * sn),
          acc = t >= stop ? 0 : slope
        return [
          body(
            m,
            s * cs,
            y,
            u * cs,
            -u * sn,
            acc * cs,
            -acc * sn,
            m * g * y,
            rolling ? (m * u * u) / 5 : 0,
          ),
        ]
      }
      case 'push':
        return [pushed(p, t)]
      case 'spring':
        return [oscillator(p, t)]
      case 'collision': {
        const s = Math.min(hit, t),
          r = t - s
        return [
          body(m, v * s + va * r, 0, t < hit ? v : va, 0, 0, 0, 0),
          body(m2, l + v2 * s + vb * r, 0, t < hit ? v2 : vb, 0, 0, 0, 0),
        ]
      }
      case 'pulley':
        return [m, m2].map((mass, i) => {
          const ay = i ? atwood : -atwood,
            y = l + (ay * t * t) / 2
          return body(mass, i ? l / 2 : -l / 2, y, 0, ay * t, 0, ay, mass * g * y)
        })
      case 'circle': {
        const omega = v / l,
          th = t * omega,
          x = l * Math.cos(th),
          y = l * Math.sin(th)
        return [body(m, x, y, -omega * y, omega * x, -(omega ** 2) * x, -(omega ** 2) * y, 0)]
      }
      case 'pendulum':
      case 'torque': {
        if (t > 0) [theta, w] = advance(theta, w, t - frames.at(-1)!.t, alpha)
        const dd = alpha(theta, w)
        if (kind === 'pendulum') {
          const x = l * Math.sin(theta),
            y = -l * Math.cos(theta)
          return [
            body(m, x, y + l, -w * y, w * x, -w * w * x - dd * y, -w * w * y + dd * x, m * g * (y + l)),
          ]
        }
        return [-l, arm].map((radius, i) => {
          const x = radius * Math.cos(theta),
            y = radius * Math.sin(theta),
            mass = i ? m2 : m
          return body(mass, x, y, -w * y, w * x, -w * w * x - dd * y, -w * w * y + dd * x, mass * g * y)
        })
      }
    }
  }
  for (let i = 0; i <= Math.ceil(total * hz); i++) {
    const t = Math.min(total, i / hz),
      b = at(t)
    frames.push({ t, b, theta })
  }
  let minX = 0,
    maxX = 0,
    minY = 0,
    maxY = 0,
    distance = 0
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i],
      prev = frames[i - 1]?.b[0],
      obj = f.b[0]
    if (prev) distance += Math.hypot(obj.x - prev.x, obj.y - prev.y)
    for (const o of f.b) {
      minX = Math.min(minX, o.x)
      minY = Math.min(minY, o.y)
      maxX = Math.max(maxX, o.x)
      maxY = Math.max(maxY, o.y)
    }
  }
  if (kind === 'ramp') {
    maxX = l * cs
    maxY = l * sn
  }
  if (kind === 'pendulum') maxY = l
  if (kind === 'pulley') maxY = 2 * l
  const maxHeight = ballistic
    ? flight.sample(Math.min(total, flight.apex)).y
    : Math.max(...frames.map((f) => f.b[0].y))
  return {
    frames,
    duration: total,
    minX,
    maxX,
    minY,
    maxY,
    maxHeight,
    distance,
    flightTime: ballistic && flight.land <= total ? flight.land : null,
    range: frames.at(-1)!.b[0].x - frames[0].b[0].x,
    impact: kind === 'collision' && hit <= total ? hit : null,
  }
}
export function frameAt(run: Run, time: number) {
  return run.frames[
    Math.max(
      0,
      Math.min(
        run.frames.length - 1,
        time >= run.duration ? run.frames.length - 1 : Math.floor((time - run.frames[0].t) * hz + 1e-8),
      ),
    )
  ]
}
export const descriptions: Record<Kind, string> = {
  projectile:
    'A point mass flies until ground contact. Drag opposes velocity. The final sample is just before impact.',
  fall: 'Vertical motion with downward initial speed. The run ends at the ground or the time limit.',
  ramp: 'A sliding object has equal static and kinetic friction coefficients. A rolling solid sphere assumes enough grip for no slip, with rotational energy included.',
  pendulum:
    'A point mass on a light rigid rod swings under gravity. Linear drag acts along the tangent. The solver uses the full sine of the angle.',
  spring:
    'A mass on a horizontal spring starts to the right of equilibrium. Drag damps the motion. The spring stores potential energy.',
  collision:
    'Two point masses collide in one dimension. Momentum is conserved. The impulse is instantaneous and omitted from sampled acceleration.',
  push: 'A constant horizontal force acts on a block. Friction opposes sliding and can hold the block at rest.',
  pulley:
    'Two masses share a light rope on a frictionless pulley. The heavier side falls until the travel limit.',
  circle:
    'Top view of uniform circular motion. A radial constraint changes direction without changing speed. Gravity is balanced by the surface.',
  torque:
    'Two point masses rotate freely on a massless beam about a fixed axle. The pivot is the zero of potential energy. There are no stops.',
}

export function motionMetrics(run: Run, index = 0) {
  // A live insertion may put a fixed platform before the measured body.
  // Whole-run assembly summaries refer to the first moving body in the solver.
  if (!run.assembly && index === 0)
    return {
      maxHeight: run.maxHeight,
      distance: run.distance,
      flightTime: run.flightTime,
      range: run.range,
    }
  const first = run.frames[0].b[index]
  let maxHeight = -Infinity,
    distance = 0,
    last = first
  for (const f of run.frames) {
    const body = f.b[index]
    maxHeight = Math.max(maxHeight, body.y)
    distance += Math.hypot(body.x - last.x, body.y - last.y)
    last = body
  }
  return { maxHeight, distance, range: last.x - first.x, flightTime: run.floorTimes?.[index] ?? null }
}
