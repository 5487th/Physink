import { assemblySchema, connect, part, type Assembly } from './assembly.ts'
import { surface } from './environment.ts'
import { measurements, unitText } from './measurements.ts'
import type { Project } from './schema.ts'

// "Double" in the name describes the topology. It is a multiplier in
// "double the pendulum length", which belongs to the ordinary editor.
export function doublePendulumRequest(text: string): 'new' | 'add' | undefined {
  const q = text
    .trim()
    .toLowerCase()
    .replace(/[‐‑–—-]+(?=[a-z])/g, ' ')
    .replace(/\s+/g, ' ')
  const match =
    /\b(?:double|(?:two|2) (?:link|stage|arm))\s*(?:chaotic )?pen(?:in|i)?d[uea]l[uaoei]mn?s?\b|(?:ድርብ|ባለ ሁለት ክፍል) (?:ፔንዱለም|ዥዋዥዌ)/.exec(
      q,
    )
  if (!match || q.includes('@')) return
  const before = q.slice(0, match.index).trim()
  const after = q.slice(match.index + match[0].length).trim()
  if (
    /^(?:what|why|how|explain|describe|calculate|compare|measure|remove|delete|change|set(?! up)|double|increase|decrease|move|rotate|pause|stop|shorten|lengthen)\b/.test(
      before,
    )
  )
    return
  if (
    /\b(?:energy|period|speed|velocity|force|path|trajectory|mass|length|angle|motion|properties|equations?)\s+(?:of|on|for)\b/.test(
      before,
    )
  )
    return
  if (
    /^(?:length|mass|angle|speed|period|heavier|lighter|longer|shorter|faster|slower|swing faster|swing slower|equations?)\b/.test(
      after,
    )
  )
    return
  if (
    before &&
    !/\b(?:create|make|build|generate|give|draw|simulate|design|model|run|start|set up|setup|show|want|need|add|insert|place|include|put|new|replace|instead|try)\b/.test(
      before,
    ) &&
    !/^(?:(?:a|an|the|please|chaotic|simple|classic|physical|realistic|planar|coupled|2d|ideal|working|another|inverted|simulation of)\s*)+$/.test(
      before,
    )
  )
    return
  return /\b(?:add|another|insert|place|include|put)\b|ጨምር/.test(before) ? 'add' : 'new'
}

function pair(text: string, units: RegExp, defaults: [number, number], repeat = true) {
  const values = Array.from(text.matchAll(units), (m) => Number(m[1]))
  return [values[0] ?? defaults[0], values[1] ?? (repeat ? values[0] : undefined) ?? defaults[1]]
}

export function doublePendulum(text: string, am: boolean, base?: Assembly): Assembly {
  const q = unitText(text)
    .toLowerCase()
    .replace(
      /(\d+(?:\.\d+)?)\s*(?:and|,)\s*(-?\d+(?:\.\d+)?)\s*(kg\b|m\b(?!\/)|°|degrees?\b)/g,
      '$1 $3 and $2 $3',
    )
  const lengths = pair(q, /([+-]?\d*\.?\d+)\s*-?\s*m\b(?!\s*\/)/g, [2, 2])
  const masses = pair(q, /([+-]?\d*\.?\d+)\s*-?\s*kg\b(?!\s*\/)/g, [1, 1])
  const angles = pair(q, /([+-]?\d*\.?\d+)\s*(?:°|deg(?:rees?)?\b)/g, [75, -35], false)
  if (
    lengths.some((n) => n < 0.2 || n > 40) ||
    masses.some((n) => n < 0.1 || n > 100) ||
    angles.some((n) => Math.abs(n) > 360)
  )
    throw Error('range')
  const reach = lengths[0] + lengths[1]
  const size = Math.max(0.08, Math.min(0.5, ...lengths.map((l) => l * 0.26)))
  const a: Assembly = base
    ? { ...base, parts: [...base.parts], links: [...base.links] }
    : { parts: [], links: [], floor: true, pixelsPerMeter: 48, duration: 12 }
  const floor = surface(a)
  // Leave the entire swing clear of the floor. When adding to a scene,
  // leave room for the rods to swing past existing bodies and tanks.
  const right = Math.max(
    ...a.parts.map((b) => b.x + Math.hypot(b.width, b.height)),
    ...(a.waters ?? []).map((w) => w.x + w.width / 2),
    ...a.links.filter((l) => !l.a).map((l) => l.x),
  )
  const pivot = {
    x: Number.isFinite(right) ? right + reach + 1 : floor.x,
    y: floor.y + reach + Math.max(0.6, size * 2),
  }
  if (
    pivot.x + reach > 200 ||
    pivot.y + reach > 200 ||
    (a.walls?.enabled &&
      (pivot.x + reach > a.walls.x + a.walls.width / 2 || pivot.y > a.walls.y + a.walls.height))
  )
    throw Error('space')
  if (!base) a.origin = { x: 40, y: Math.ceil(70 + pivot.y * a.pixelsPerMeter) }
  let from = pivot
  for (let i = 0; i < 2; i++) {
    const theta = (angles[i] * Math.PI) / 180
    const bob = part(crypto.randomUUID(), {
      name: am ? (i ? 'ሁለተኛ ኳስ' : 'የመጀመሪያ ኳስ') : i ? 'Lower bob' : 'Upper bob',
      x: from.x + lengths[i] * Math.sin(theta),
      y: from.y - lengths[i] * Math.cos(theta),
      mass: masses[i],
      width: size,
      height: size,
      supplied: /\bkg\b|\dkg\b/.test(q) ? ['mass'] : [],
    })
    a.parts.push(bob)
    const parent = i === 0 ? null : a.parts.at(-2)!.id
    a.links.push({ ...connect(a, bob.id, 'rod', parent, from), length: lengths[i] })
    from = bob
  }
  return assemblySchema.parse(a)
}

export function pendulumProject(p: Project, am: boolean): Project {
  const assembly = doublePendulum(p.instructions, am)
  const [first, second] = assembly.parts
  const input = measurements(p.instructions, 'pendulum')
  return {
    ...p,
    kind: 'pendulum',
    name: am ? 'ድርብ ፔንዱለም' : 'Double pendulum',
    p: {
      ...p.p,
      m: first.mass,
      m2: second.mass,
      l: assembly.links[0].length,
      g: input.g ?? p.p.g,
      angle: input.angle ?? 75,
    },
    assembly,
    sheet: undefined,
    recognition: undefined,
    art: undefined,
    source: 'Sketch',
    draft: false,
    rolling: false,
    note: am
      ? 'ሁለት ኳሶችና ሁለት ዘንጎች። ሁለተኛው ዘንግ ከመጀመሪያው ኳስ ጋር ይንቀሳቀሳል።'
      : 'The upper bob swings from a fixed pivot. The lower bob swings from the upper bob.',
  }
}
