import { openDB, type DBSchema } from 'idb'
import { make, projectSchema, controls, titles, defaults } from './schema.ts'
import type { Project, Kind, Mark, Key, Params, Reading, Setup } from './schema.ts'
import { frameAt, solve, descriptions } from './physics.ts'
import { geometry } from './recognition.ts'
import { depth, shown, type Sheet } from './environment.ts'
import { box, vectorOutlines, type Outline } from './outline.ts'
import { translate } from './language.ts'
interface Store extends DBSchema {
  projects: { key: string; value: Project }
}
const db = () =>
  openDB<Store>('physink', 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' })
    },
  })
const handle = typeof indexedDB !== 'undefined' ? db() : null
export async function save(p: Project) {
  return (await handle)!.put('projects', projectSchema.parse({ ...p, updated: Date.now() }))
}
export async function saved() {
  return (await (await handle)!.getAll('projects'))
    .filter((p) => projectSchema.safeParse(p).success)
    .sort((a, b) => b.updated - a.updated)
}
export async function remove(id: string) {
  return (await handle)!.delete('projects', id)
}
export function download(data: Blob, name: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(data)
  a.href = url
  a.download = name.replace(/[<>:"/\\|?*]/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function experiments(am: boolean) {
  const t = translate(am)
  function item(
    kind: Kind,
    name: string,
    level: string,
    desc: string,
    goal: string,
    p: Partial<Params> = {},
  ) {
    const project = make(kind, p, name)
    project.art =
      kind === 'ramp'
        ? p.m === 60
          ? 'bicycle'
          : 'cart'
        : kind === 'projectile'
          ? 'football'
          : kind === 'push'
            ? 'crate'
            : kind === 'pendulum'
              ? 'swing'
              : kind === 'pulley'
                ? 'bucket'
                : undefined
    return { project, level: t(level), desc, goal }
  }
  return [
    item(
      'projectile',
      t('Schoolyard free kick', 'የትምህርት ቤት ኳስ ሜዳ'),
      'Beginner',
      t('Kick a football across the school field.', 'በትምህርት ቤት ሜዳ ኳስ ይምቱ።'),
      t('Find the angle that maximizes range.', 'ረጅም ርቀት የሚያስኬድ ማዕዘን ያግኙ።'),
    ),
    item(
      'ramp',
      t('Hillside cart', 'የተዳፋት ጋሪ'),
      'Beginner',
      t('Slide a loaded cart down a hillside.', 'ጋሪውን ከዳገት ያንሸራቱ።'),
      t('Relate slope to acceleration.', 'ዝንባሌን ከፍጥነት ለውጥ ጋር ያዛምዱ።'),
    ),
    item(
      'pendulum',
      t('Playground swing', 'የልጆች ዥዋዥዌ'),
      'Beginner',
      t('Release a swing from rest.', 'ዥዋዥዌውን ከእረፍት ይልቀቁ።'),
      t('Compare periods at different lengths.', 'በተለያየ ርዝመት የዙር ጊዜን ያነጻጽሩ።'),
    ),
    item(
      'pulley',
      t('Water from the well', 'ውሃ ከጉድጓድ'),
      'Intermediate',
      t('Use a counterweight to lift a bucket.', 'በተቃራኒ ክብደት ባልዲ ያንሱ።'),
      t('Balance the two hanging masses.', 'ሁለቱን ተንጠልጣዮች ያመዛዝኑ።'),
    ),
    item(
      'fall',
      t('The rooftop drop', 'ከጣሪያ የሚወድቅ ኳስ'),
      'Beginner',
      t('Drop a ball from a building.', 'ከሕንፃ ኳስ ይጣሉ።'),
      t('Check whether mass affects fall time.', 'መጠነ ቁስ የውድቀት ጊዜን ይቀይራል?'),
    ),
    item(
      'spring',
      t('Spring balance', 'የስፕሪንግ ሚዛን'),
      'Intermediate',
      t('Stretch a spring horizontally.', 'ስፕሪንግ በአግድም ይሳቡ።'),
      t('Track energy as the mass oscillates.', 'የኃይል ለውጡን ይከታተሉ።'),
    ),
    item(
      'collision',
      t('Two carts collide', 'የሁለት ጋሪዎች ግጭት'),
      'Intermediate',
      t('Send two carts toward each other.', 'ሁለት ጋሪዎችን ያጋጩ።'),
      t('Test momentum conservation.', 'የሞመንተም ጥበቃን ይፈትሹ።'),
    ),
    item(
      'push',
      t('Sliding crate', 'የሚንሸራተት ሳጥን'),
      'Beginner',
      t('Push a crate on rough ground.', 'ሳጥንን በሻካራ መሬት ይግፉ።'),
      t('Find the force that overcomes friction.', 'ሰበቃን የሚያሸንፍ ኃይል ያግኙ።'),
    ),
    item(
      'ramp',
      t('Downhill bicycle', 'ቁልቁል ብስክሌት'),
      'Intermediate',
      t('Model a bicycle as a sliding mass with effective resistance.', 'ብስክሌትን እንደ ተንሸራታች ቁስ ይፈትሹ።'),
      t('Estimate speed at the foot of the hill.', 'ከታች ያለውን ፍጥነት ይገምቱ።'),
      { m: 60, l: 36, v: 2, angle: 12, mu: 0.035 },
    ),
    item(
      'circle',
      t('Running the bend', 'የክብ መሮጫ መንገድ'),
      'Intermediate',
      t('Follow a runner at constant speed.', 'በቋሚ ፍጥነት ሯጭ ይከተሉ።'),
      t('Explore centripetal force.', 'ወደ ማዕከል የሚያቀና ኃይል ይመርምሩ።'),
      { m: 55, l: 6 },
    ),
    item(
      'torque',
      t('Balance the seesaw', 'ሚዛኑን ያስተካክሉ'),
      'Advanced',
      t('Change the arms of a rotating beam.', 'የሚዞር ምሰሶ ክንዶችን ይቀይሩ።'),
      t('Find where the torques cancel.', 'ቶርኮች የሚመጣጠኑበትን ያግኙ።'),
    ),
    item(
      'collision',
      t('Stick together', 'የሚጣበቁ ጋሪዎች'),
      'Advanced',
      t('Watch two masses lock on impact.', 'ሁለት ቁሶች ሲጋጩ ይጣበቃሉ።'),
      t('Measure the loss of kinetic energy.', 'የእንቅስቃሴ ኃይል ብክነትን ይለኩ።'),
      { e: 0 },
    ),
  ]
}
export function blank(am: boolean): Project {
  return {
    ...make('ramp', {}, translate(am)('Untitled experiment', 'ስም የሌለው ሙከራ')),
    source: 'Manual',
    draft: true,
  }
}
export function bodies(s: Setup) {
  if (s.assembly) return s.assembly.parts.map((o) => o.name)
  const names: Record<Kind, string[]> = {
    projectile: ['Ball', 'Ground'],
    fall: ['Ball', 'Ground'],
    ramp: [s.rolling ? 'Ball' : 'Block', 'Ramp'],
    circle: ['Ball', 'Pivot'],
    pendulum: ['Bob', 'Pivot', 'Rod'],
    pulley: ['Block', 'Block', 'Pulley', 'Rope'],
    collision: ['Block', 'Block', 'Ground'],
    push: ['Block', 'Ground'],
    spring: ['Block', 'Spring'],
    torque: ['Block', 'Block', 'Beam', 'Pivot'],
  }
  return names[s.kind]
}
export function scene(p: Project) {
  if (p.draft && !p.assembly) return null
  if (p.assembly)
    return {
      type: 'assembly',
      units: 'SI',
      angleUnits: 'degree',
      spinUnits: 'rad/s',
      gravity: [0, -p.p.g],
      unitsPerPixel: 1 / p.assembly.pixelsPerMeter,
      groundY: p.assembly.floor ? 0 : null,
      duration: p.assembly.duration,
      objects: p.assembly.parts,
      constraints: p.assembly.links,
      confidence: p.recognition?.confidence ?? null,
      assumptions: [
        'Planar rigid bodies. Polygon vertices are local to each object. Unmarked values are inferred or defaults.',
        p.note,
      ].filter(Boolean),
    }
  const run = solve(p),
    initial = frameAt(run, 0)
  const { l, arm, k, h, angle, drag, force, e, mu } = p.p,
    theta = (angle * Math.PI) / 180
  const constraints: Record<Kind, object> = {
    projectile: { groundY: 0, launchHeight: h, launchDegrees: angle, linearDrag: drag },
    fall: { groundY: 0, launchHeight: h, linearDrag: drag },
    pendulum: { pivot: [0, l], length: l, releaseDegrees: angle, rigid: true, linearDrag: drag },
    circle: { center: [0, 0], radius: l, plane: 'horizontal' },
    ramp: {
      start: [0, l * Math.sin(theta)],
      end: [l * Math.cos(theta), 0],
      length: l,
      angleDegrees: angle,
      contact: p.rolling ? 'no-slip solid sphere' : 'sliding point mass',
      frictionCoefficient: p.rolling ? null : mu,
    },
    spring: { equilibrium: [0, 0], stiffness: k, linearDrag: drag },
    collision: { axis: 'x', restitution: e, initialGap: l },
    push: { axis: 'x', appliedForce: [force, 0], frictionCoefficient: mu },
    pulley: { axle: [0, 2 * l], masslessRope: true, travelLimit: l },
    torque: { pivot: [0, 0], leftLength: l, rightLength: arm, beamMass: 0 },
  }
  return {
    constraints: constraints[p.kind],
    concepts: [titles[p.kind], 'Forces', 'Energy'],
    confidence: p.recognition?.confidence ?? null,
    units: 'SI',
    angleUnits: 'degree',
    type: p.kind,
    gravity: [0, -p.p.g],
    objects: bodies(p).map((name, i) => {
      const b = initial.b[i]
      return b
        ? {
            id: 'body-' + i,
            name,
            geometry: 'point',
            symbol: name,
            dimensions: 'idealized point at center of mass',
            mass: b.m,
            position: [b.x, b.y],
            velocity: [b.vx, b.vy],
            netForce: [b.ax * b.m, b.ay * b.m],
            fixed: false,
          }
        : { id: 'constraint-' + i, name, fixed: !['Rod', 'Rope', 'Beam', 'Spring'].includes(name) }
    }),
    parameters: Object.fromEntries([...controls[p.kind], 'g' as const].map((k) => [k, p.p[k]])),
    assumptions: [descriptions[p.kind], p.note].filter(Boolean),
    given: p.explicit,
    missing: p.source === 'Starter' ? [] : controls[p.kind].filter((k) => !p.explicit.includes(k)),
  }
}
export function exportProject(p: Project) {
  return JSON.stringify({ project: projectSchema.parse(p), scene: scene(p) }, null, 2)
}
export function importProject(text: string) {
  const data = JSON.parse(text)
  const p = projectSchema.parse(data.project)
  return { ...p, id: crypto.randomUUID(), updated: Date.now() }
}
import { measurements } from './measurements.ts'
export { measurements }
export function sketchText(p: Project) {
  return [p.instructions, ...p.marks.map((m) => m.text)].filter(Boolean).join(' ')
}
// The visible, original strokes are the only source of free-form text and
// ink hints sent for visual interpretation. Preserve hidden physical objects
// in the local experiment. Their visibility is independent of mechanics.
export function referenceMarks(marks: Mark[], sheet?: Sheet) {
  const visible = marks.filter(
    (m) => !m.joinedInto && m.opacity !== 0 && (sheet ? shown(sheet, m) : m.visible !== false),
  )
  return sheet ? visible.sort((a, b) => depth(sheet, a) - depth(sheet, b)) : visible
}
export function diagramHints(
  p: Project,
  outlines: Outline[],
  labels: import('./labelOCR.ts').InkLabel[],
) {
  const visible = referenceMarks(p.marks, p.assembly ?? p.sheet)
  const privateLayer = visible.length !== p.marks.filter((m) => !m.joinedInto).length
  const hints=vectors(visible, privateLayer ? vectorOutlines(visible) : outlines, privateLayer ? [] : labels)
  // A steep stroke ending in a bob is an attachment in the physics engine.
  // Pass the same cue to the model without exposing hidden drawing layers.
  if(geometry(visible)==='pendulum'){
    const link=visible.some(mark=>mark.type==='rope')?'rope':'rod'
    return ('Pendulum cue: a suspended disc. Treat its hanging line as a '+link+' from a fixed pivot to the disc, not a rail.\n'+hints).slice(0,2000)
  }
  return hints
}

export function vectors(
  marks: Mark[],
  outlines?: Outline[],
  weakLabels: import('./labelOCR.ts').InkLabel[] = [],
) {
  if (outlines?.length) {
    const bounds = (o: Outline) =>
      o.points.length
        ? o.points
        : [
            { x: o.center.x - o.width / 2, y: o.center.y - o.height / 2 },
            { x: o.center.x + o.width / 2, y: o.center.y + o.height / 2 },
          ]
    const area = box(outlines.flatMap(bounds))
    const result = outlines.map((o) => {
      const corners = box(bounds(o))
      const endpoints =
        o.type === 'track' ||
        o.type === 'rope' ||
        o.type === 'arrow' ||
        o.type === 'spring' ||
        o.type === 'rod'
      const a = endpoints ? o.points[0] : { x: corners.left, y: corners.top }
      const b = endpoints ? o.points.at(-1)! : { x: corners.right, y: corners.bottom }
      const coords = [
        (a.x - area.left) / (area.width || 1),
        (a.y - area.top) / (area.height || 1),
        (b.x - area.left) / (area.width || 1),
        (b.y - area.top) / (area.height || 1),
      ].map((v) => Math.round(50 + 900 * v))
      const name =
        o.type === 'disk'
          ? 'disc'
          : o.type === 'box'
            ? o.width > 5 * o.height
              ? 'platform'
              : 'block'
            : o.type === 'track'
              ? 'rail'
              : o.type === 'polygon' && o.points.length === 3
                ? 'triangle ramp'
                : o.type
      return name + ' ' + coords.join(' ')
    })
    return [
      'Approximate traced shapes (' + outlines.length + ') x1 y1 x2 y2',
      ...marks.filter((m) => m.text).map((m) => 'label ' + m.text),
      ...(weakLabels.length
        ? [
            'Unconfirmed local OCR estimates ' +
              weakLabels
                .slice(0, 12)
                .map((l) => l.value + l.unit)
                .join(' '),
          ]
        : []),
      ...result,
    ]
      .join('\n')
      .slice(0, 2000)
  }
  return marks
    .slice(-45)
    .map((m) => {
      if (m.text) return 'label: ' + m.text
      return [m.type, ...[m.x, m.y, m.w, m.h, m.rotation].map(Math.round)].join(' ')
    })
    .filter(Boolean)
    .join(' ')
    .slice(0, 2000)
}
export function guess(p: Project): Kind | null {
  const text = sketchText(p).toLowerCase()
  const names: [Kind, RegExp][] = [
    ['pulley', /pulley|atwood|well|መዘውር/],
    ['pendulum', /pendulum|swing|ዥዋዥዌ/],
    ['ramp', /incline|slope|ramp|hill|ተዳፋት/],
    ['spring', /spring|oscillat|ስፕሪንግ/],
    ['circle', /circular|centripetal/],
    ['collision', /colli|impact|elastic|ግጭት/],
    ['projectile', /kick|throw|thrown|projectile|launch|football|ውርወራ/],
    ['fall', /fall|drop|ውድቀት/],
    ['push', /push|pull|friction|ሰበቃ/],
    ['torque', /torque|seesaw/],
  ]
  for (const [kind, re] of names) if (re.test(text)) return kind
  const shape = geometry(p.marks)
  if (shape) return shape
  const has = (type: string) => p.marks.some((m) => m.type === type)
  if (has('spring')) return 'spring'
  if (has('triangle')) return 'ramp'
  if (has('rope')) return 'pendulum'
  if (p.marks.filter((m) => ['circle', 'rectangle'].includes(m.type)).length === 2) return 'collision'
  if (has('rectangle')) return 'push'
  if (has('arrow') && has('circle'))
    return p.marks.some((m) => m.type === 'arrow' && Math.abs(m.w) > 15) ? 'projectile' : 'fall'
  for (const m of p.marks) {
    if (m.type !== 'pencil' || !m.points) continue
    const xs = m.points.filter((_, i) => i % 2 === 0),
      ys = m.points.filter((_, i) => i % 2)
    const width = Math.max(...xs) - Math.min(...xs),
      height = Math.max(...ys) - Math.min(...ys)
    if (width < 80 || height < 30) continue
    const diag =
      xs.some(
        (x, i) => Math.abs(x - Math.min(...xs)) < width * 0.15 && ys[i] < Math.min(...ys) + height * 0.2,
      ) &&
      xs.some((x, i) => x > Math.max(...xs) - width * 0.15 && ys[i] > Math.max(...ys) - height * 0.2)
    if (diag && width > height * 0.9) return 'ramp'
    if (
      ys[0] > Math.min(...ys) + height * 0.6 &&
      ys.at(-1)! > Math.min(...ys) + height * 0.6 &&
      width > height * 1.5
    )
      return 'projectile'
  }
  return null
}
export function proposal(p: Project, reading?: Reading, override?: Kind): Project {
  const kind = override || reading?.kind || guess(p) || p.kind
  const text = sketchText(p),
    typed = measurements(text, kind),
    read =
      reading?.kind === kind ? Object.fromEntries(reading.measurements.map((m) => [m.key, m.value])) : {}
  const original = kind === p.kind && p.source !== 'Manual' && !p.draft
  const start = make(kind)
  return {
    ...p,
    kind,
    assembly: undefined,
    draft: false,
    recognition: reading,
    art: original && !p.draft ? p.art : undefined,
    name: /^(Untitled experiment|ስም የሌለው ሙከራ)$/.test(p.name) ? titles[kind] : p.name,
    p: { ...defaults, ...(original ? p.p : start.p), ...read, ...typed },
    rolling: kind === 'ramp' && (/\broll(?:ing)?\b/i.test(text) || (original && p.rolling)),
    source: reading ? 'Local AI' : guess(p) ? 'Sketch' : 'Manual',
    explicit: Object.keys(typed) as Key[],
    note: reading ? [reading.observation, reading.question].join(' ').trim() : '',
  }
}
