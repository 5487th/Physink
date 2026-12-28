import { controls, round, fields, label, titles, type Setup, type Kind, type Key } from './schema.ts'
import { active, modeOf } from './assembly.ts'
import { solve, frameAt, motionMetrics, hz, type Frame } from './physics.ts'
export const explanation: Record<Kind, [string, string]> = {
  projectile: [
    'Gravity changes the vertical velocity every second. With no drag, horizontal velocity stays constant. The ball keeps moving horizontally even at the top.',
    'ስበት የኳሱን ቁመታዊ ፍጥነት በየሰከንዱ ይቀይራል። የአየር ተቃውሞ ከሌለ አግድማዊ ፍጥነቱ ቋሚ ነው። ኳሱ ከፍተኛ ቦታ ላይም ወደ ፊት ይጓዛል።',
  ],
  fall: [
    'A falling object speeds up as gravity pulls it down. Drag opposes that motion. In a vacuum every mass has the same gravitational acceleration.',
    'ስበት ቁሱን ወደ ታች ይስባል። የአየር ተቃውሞ መውደቁን ያዘገያል። አየር በሌለበት የስበት ፍጥነት ለውጥ ለሁሉም እኩል ነው።',
  ],
  ramp: [
    'Only the component of weight parallel to the slope pulls the object downhill. Friction can hold a sliding block still. A rolling ball also stores energy in rotation.',
    'በተዳፋቱ ትይዩ ያለው የክብደት ክፍል ቁሱን ወደ ታች ይስባል። ሰበቃ ቁሱን ሊያቆመው ይችላል። የሚንከባለል ኳስ በዙሪያው ጉልበት ይይዛል።',
  ],
  pendulum: [
    'Gravity pulls the bob back toward the lowest point. It slows on the way up as kinetic energy becomes gravitational potential energy. Drag reduces the amplitude on successive swings.',
    'ስበት ተንጠልጣዩን ወደ ዝቅተኛው ቦታ ይመልሰዋል። ወደ ላይ ሲወጣ የእንቅስቃሴ ጉልበት ወደ ድብቅ ጉልበት ይለወጣል። የአየር ተቃውሞ የዥዋዥዌውን ስፋት ይቀንሳል።',
  ],
  spring: [
    'The spring pulls back toward equilibrium. A larger displacement gives a stronger restoring force. A heavier object responds more slowly to the same force.',
    'ስፕሪንጉ ወደ ሚዛን ቦታው ይስባል። በብዛት ሲለጠጥ የሚመልሰው ኃይል ይጨምራል። መጠነ ቁሱ ከጨመረ ንዝረቱ ይዘገያል።',
  ],
  collision: [
    'Each mass experiences an equal and opposite impulse during impact. Total momentum stays constant. Restitution determines how much relative speed remains.',
    'በግጭት ጊዜ ሁለቱ ቁሶች ተመጣጣኝና ተቃራኒ ኃይል ይለዋወጣሉ። ጠቅላላ ሞመንተም ቋሚ ነው።',
  ],
  push: [
    'The applied force and friction combine to give the net force. Divide it by the mass to find acceleration. Static friction may prevent any motion.',
    'የተተገበረው ኃይልና ሰበቃ ሲደመሩ ድምር ኃይል ይሰጣሉ። የፍጥነት ለውጥን ለማግኘት በመጠነ ቁስ ይካፈሉ።',
  ],
  pulley: [
    'The two weights pull in opposite directions. Their difference accelerates both masses together through the rope. Equal masses balance.',
    'ሁለቱ ክብደቶች ወደ ተቃራኒ አቅጣጫ ይስባሉ። ልዩነታቸው በገመድ የተያያዙትን ቁሶች ያንቀሳቅሳል።',
  ],
  circle: [
    'Velocity has a direction as well as a size. A force toward the center changes the direction while the speed stays constant.',
    'ፍጥነት መጠንና አቅጣጫ አለው። ወደ ማዕከል የሚያቀና ኃይል መጠኑን ሳይቀይር አቅጣጫውን ይቀይራል።',
  ],
  torque: [
    'Weight acts through a lever arm. Equal opposing torques balance the beam. Increasing the distance to the pivot increases the turning effect.',
    'ክብደት በምሰሶው ክንድ ላይ ይሠራል። ተቃራኒ ቶርኮች እኩል ሲሆኑ ምሰሶው ይመዛዘናል።',
  ],
}
const symbols: Record<Key, string> = {
  m: 'm₁',
  m2: 'm₂',
  g: 'g',
  angle: 'θ',
  mu: 'μ',
  v: 'v₀',
  v2: 'v₂',
  e: 'e',
  drag: 'b',
  force: 'F',
  l: 'L',
  arm: 'R',
  k: 'k',
  d: 'x₀',
  h: 'h₀',
}
export function compareExplanation(a: Setup, b: Setup, am: boolean, index = 0) {
  if (a.assembly && b.assembly) {
    const r = motionMetrics(solve(a), index),
      v = motionMetrics(solve(b), active(b.assembly, a.assembly.parts[index].id))
    const g =
      a.p.g === b.p.g
        ? am
          ? 'ስበት በሁለቱም ተመሳሳይ ነው። የቁሶቹን ባህሪያት ያወዳድሩ።'
          : 'Gravity is the same in both scenes. Check initial velocities, material properties and constraints.'
        : am
          ? 'ስበት ሲቀየር የመውደቅ ፍጥነትና የግጭት ጊዜ ሊለወጥ ይችላል።'
          : 'Gravity changes the vertical velocity of each free body. This can change when it reaches a surface and how hard it hits.'
    return [
      g,
      'g   ' + a.p.g + ' → ' + b.p.g + ' m/s²',
      (am ? 'ርቀት' : 'Selected body path') + '   ' + round(r.distance) + ' → ' + round(v.distance) + ' m',
      (am ? 'ከፍታ' : 'Peak height') + '   ' + round(r.maxHeight) + ' → ' + round(v.maxHeight) + ' m',
    ].join('\n')
  }
  const changes = ([...controls[a.kind], 'g'] as Key[]).filter((k) => a.p[k] !== b.p[k])
  const list = changes.map(
    (k) => (am ? symbols[k] : label(a.kind, k)) + ' ' + a.p[k] + ' → ' + b.p[k] + ' ' + fields[k][1],
  )
  if (a.rolling !== b.rolling) list.push(am ? 'የመንቀሳቀስ ዘዴ' : 'Rolling constraint')
  if (!list.length)
    return am
      ? 'ሁለቱም ሞዴሎች ተመሳሳይ ናቸው። አንድ መለኪያ ይቀይሩ።'
      : 'Both setups are identical. Try changing just one value in B.'
  const run = solve(a),
    variant = solve(b)
  const delta = (v: number, w: number, unit: string) => round(v) + ' → ' + round(w) + ' ' + unit
  const flight = a.kind === 'projectile' && run.flightTime !== null && variant.flightTime !== null
  const result = flight
    ? (am ? 'የበረራ ጊዜ' : 'Flight time') +
      ' ' +
      delta(run.duration, variant.duration, 's') +
      '\n' +
      (am ? 'አግድም ርቀት' : 'Range') +
      ' ' +
      delta(run.range, variant.range, 'm')
    : (am ? 'የጉዞ ርቀት' : 'Path length') +
      ' ' +
      delta(run.distance, variant.distance, 'm') +
      '\n' +
      (am ? 'የሙከራ ጊዜ' : 'Run time') +
      ' ' +
      delta(run.duration, variant.duration, 's')
  let why = explanation[a.kind][am ? 1 : 0]
  if (
    list.length === 1 &&
    changes[0] === 'g' &&
    flight &&
    !a.p.drag &&
    !a.p.h &&
    a.p.g &&
    b.p.g &&
    a.p.v &&
    a.p.angle
  ) {
    const factor = round(a.p.g / b.p.g)
    why = am
      ? 'ስበት ሲቀንስ ኳሱ በአየር ላይ ረዘም ያለ ጊዜ ይቆያል። አግድማዊ ፍጥነቱ ቋሚ በመሆኑ የበረራ ጊዜና ርቀት በተመሳሳይ መጠን ይለወጣሉ።'
      : 'Only gravity changed. Weaker gravity takes longer to reverse the upward motion. Horizontal speed stays constant, so flight time and range in B are both ' +
        factor +
        ' times those in A. Both runs start and land at ground level with no drag.'
  }
  if (list.length === 1 && changes[0] === 'g' && ['spring', 'collision', 'circle'].includes(a.kind))
    why = am
      ? 'የመሬቱ ድጋፍ የስበት ኃይልን ያመጣጥናል። ስበት ቢቀየርም አግድማዊ እንቅስቃሴው አይቀየርም።'
      : 'The surface supports the weight. Gravity does not enter the horizontal motion equation for this model, so the two paths match.'
  return [list.join(' · '), result, why].join('\n\n')
}
export function teachingAnswer(s: Setup, time: number, am: boolean, practice = false, index = 0, live?: Frame) {
  const run = live ? undefined : solve(s),
    frame = live ?? frameAt(run!, time),
    body = frame.b[index]
  if (s.assembly && modeOf(s.assembly.parts[index]) === 'kinematic')
    return am ? 'የዚህ ቁስ ፍጥነት በቀጥታ ይወሰናል። ኃይል ፍጥነቱን አይቀይርም።' : 'This object follows a prescribed velocity. Forces cannot change its motion. Select a dynamic object to measure its response.'
  if (s.assembly && !body.m)
    return am
      ? 'ቋሚ ቁስ ተመርጧል። ተንቀሳቃሽ ቁስ ይምረጡ።'
      : 'This body is fixed. Select a moving object to investigate its forces.'
  if (practice)
    return am
      ? 'የ ' +
          body.m +
          ' kg ቁስ የፍጥነት ለውጥ ' +
          round(body.acc) +
          ' m/s² ነው። ድምር ኃይሉ ስንት ነው? መልስዎን በቀመሮች ያረጋግጡ።'
      : (s.assembly ? s.assembly.parts[index].name : 'Body A') +
          ' has mass ' +
          body.m +
          ' kg and acceleration magnitude ' +
          round(body.acc, 3) +
          ' m/s². Predict the net force in newtons, then check the Equations tab.'
  if (s.assembly) {
    const o = s.assembly.parts[index]
    const start = run ? frameAt(run, Math.max(0, frame.t - 1 / hz)).b[index] :
      { vx: body.vx - body.ax / hz, vy: body.vy - body.ay / hz }
    const gravity = s.p.g * (o.gravityScale ?? 1)
    const x = body.m * body.ax,
      y = body.m * body.ay
    const weight = o.mass * gravity,
      dragX = -o.drag * start.vx,
      dragY = -o.drag * start.vy
    const leftX = x - o.fx - dragX,
      leftY = y + weight - o.fy - dragY
    const other = Math.hypot(leftX, leftY) > Math.max(0.01, 0.0005 * body.m * body.acc)
    const vector = (x: number, y: number) => '(' + round(x, 3) + ', ' + round(y, 3) + ') N'
    const net = body.m * body.acc
    const why =
      net < 0.005
        ? am
          ? 'ድምር ኃይሉ ዜሮ ነው። ፍጥነቱ በዚህ ቅጽበት አይቀየርም።'
          : 'The forces balance. The velocity stays constant during this step.'
        : other && s.assembly.waters?.length
          ? am ? 'ተጨማሪ ኃይሎች አሉ። በውሃ ውስጥ የማንሳፈፍ ኃይልና የውሃ ተቃውሞ ያስቡ።' : 'Other forces contribute. Check contacts and connections. In water, buoyancy pushes upward and drag acts against motion relative to the current.'
        : other
          ? am
            ? 'ግጭት ወይም ግንኙነት ፍጥነቱን ይቀይራል።'
            : 'Contact or a connection contributes to the acceleration. During a collision a short impulse can change velocity sharply.'
          : o.fx || o.fy || o.drag
            ? am
              ? 'የፍጥነቱ ለውጥ አቅጣጫ ከድምር ኃይሉ አቅጣጫ ጋር አንድ ነው።'
              : 'Acceleration points in the direction of the net force. Divide each component by mass to get acceleration.'
            : am
              ? 'በዚህ ቅጽበት ስበት ብቻ ወደ ታች ይስበዋል።'
              : 'Gravity alone explains this step. Vertical velocity decreases by ' +
                round(gravity, 3) +
                ' m/s each second in free flight.'
    return [
      o.name + ' · t = ' + round(frame.t, 3) + ' s',
      why,
      am ? 'ኃይል (ቀኝ፣ ላይ)' : 'Forces (right, up)',
      (am ? 'ክብደት ' : 'Weight ') + vector(0, -weight),
      o.fx || o.fy ? (am ? 'የተተገበረ ኃይል ' : 'Applied ') + vector(o.fx, o.fy) : '',
      o.drag ? (am ? 'የአየር ተቃውሞ ≈ ' : 'Drag ≈ ') + vector(dragX, dragY) : '',
      other ? (am ? 'ሌሎች ኃይሎች ≈ ' : 'Other forces ≈ ') + vector(leftX, leftY) : '',
      'ΣF ≈ ' + vector(x, y),
      '|F| = m|a| ≈ ' + round(net, 3) + ' N',
      'K + U ≈ ' + round(body.energy) + ' J',
    ]
      .filter(Boolean)
      .join('\n')
  }
  return (
    (am ? 'በዚህ ሙከራ' : titles[s.kind]) +
    ' · t = ' +
    round(frame.t) +
    ' s\n' +
    explanation[s.kind][am ? 1 : 0] +
    '\n\n|F| = m|a| ≈ ' +
    body.m +
    ' × ' +
    round(body.acc, 3) +
    ' ≈ ' +
    round(body.m * body.acc) +
    ' N'
  )
}
