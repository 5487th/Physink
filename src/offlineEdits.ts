import { modeOf, type Part } from './assembly.ts'
import { command } from './commands.ts'
import { aliases, op, references, type EditInput, type Operation, type Plan } from './editSchema.ts'
import { surface } from './environment.ts'
import { emptyAssembly } from './editor.ts'
import { doublePendulumRequest } from './pendulum.ts'

export const isComparison = (q: string) =>
  /^(?:what (?:would happen )?if|what happens if|compare(?! a and b))\b|ምን ይሆናል|አወዳድር|አነጻጽር/i.test(
    q.trim(),
  )
export type RequestKind = 'auto' | 'explain' | 'calculate' | 'edit'
export function requestKind(input: string): Exclude<RequestKind, 'auto'> {
  const q = input.trim()
  if (isComparison(q)) return 'edit'
  if (/^(?:diagnose|check (?:my |the )?(?:setup|scene))|ምርመራ|ችግር/i.test(q)) return 'calculate'
  if (
    /^(?:calculate|measure|find|how (?:fast|far|high|long|much)|what(?:'s| is| are) (?:its|the|my|@)|show (?:my |the )?(?:measurements|values)|measurements)\b|አስላ|ስንት|መለኪያዎች/i.test(
      q,
    )
  )
    return 'calculate'
  if (
    /^(?:why|how|what|explain|describe|can you explain|give me a practice|teach|does|where|which|when|is it|will)\b|ለምን|ግለጽ|አስረዳ|ምንድን|የልምምድ/i.test(
      q,
    )
  )
    return 'explain'
  return 'edit'
}
export function editIntent(text: string) {
  return /(?:^|\s)(?:play|pause|resume|step|advance|restart|reset|run|slow motion|compare|cut|reconnect|weld|enable|disable|start|drain|display|add|duplicate|another|copy|make|show|hide|turn|set|connect|tie|attach|suspend|remove|delete|reduce|increase|double|halve|triple|change|use|move|rotate|fill|float|raise|lower|place|switch|give|join|push|pull|stop|drop|lengthen|shorten|no friction|now|link|freeze|unfreeze|slow|speed up)\b|@|አጫውት|አቁም|ጀምር|አወዳድር|አነጻጽር|ቁረጥ|አድርግ|ቀይር|ጨምር|አገናኝ|አሳይ|አስወግድ|እጥፍ|ግማሽ|አንቀሳቅስ|አንሳ|ቀንስ|ሰርዝ|ሙላ|ተጠቀም|ደብቅ|ያንሳፍፍ/i.test(
    text,
  )
}
export const asksDelete = (q: string) => /\b(remove|delete|erase|discard)\b|አስወግድ|ሰርዝ|አጥፋ/i.test(q)
export function looksLikeChange(q: string) {
  return (
    editIntent(q) &&
    !/(?:^(?:why|what if|what happens if|explain|how would)\b|ለምን|ምን ይሆናል)/i.test(q.trim())
  )
}
export function objectScope(d: EditInput, q: string) {
  const a = d.setup.assembly!
  const all = a.parts.map((o, i) => ({ o, k: 'B' + (i + 1), pos: d.samples[i] ?? o }))
  const choose = (names: string[]) => names.map((k) => all.find((v) => v.k === k)).filter((x) => !!x)
  const mentions = choose(d.mentioned),
    selected = choose(d.selected),
    recent = choose(d.recent)
  if (mentions.length) return mentions
  let filter: ((o: Part) => boolean) | undefined
  if (/\b(?:dis[ck]s?|balls?|circles?|spheres?|marbles?)\b|ኳስ|ኳሶች|ክብ/i.test(q))
    filter = (o) => o.shape === 'disk'
  else if (/\b(?:ramps?|slopes?|inclines?)\b|ተዳፋት|ተዳፍ/i.test(q))
    filter = (o) => (o.shape === 'polygon' && o.vertices.length === 3) || o.shape === 'track'
  else if (/\b(?:blocks?|crates?|boxes|box|rectangles?)\b|ሳጥን|ብሎክ/i.test(q))
    filter = (o) => o.shape === 'box' && !o.fixed
  else if (/\b(?:platforms?|rails?)\b|መድረክ/i.test(q)) filter = (o) => o.fixed
  const qualified = filter ? all.filter((v) => filter!(v.o)) : all
  if (/(?:inside|within|ውስጥ)/i.test(q) && selected.length) {
    const container = selected[0]
    return all.filter(
      ({ o, pos }) =>
        o !== container.o &&
        Math.abs(pos.x - container.pos.x) < container.o.width / 2 &&
        Math.abs(pos.y - container.pos.y) < container.o.height / 2,
    )
  }
  if (/(?:heavie[rs]|most massive|ከባድ)/i.test(q) && !/twice|times|እጥፍ/.test(q))
    return qualified.sort((a, b) => b.o.mass - a.o.mass).slice(0, 1)
  if (/lightest|lighter one|ቀላል/.test(q))
    return qualified.sort((a, b) => a.o.mass - b.o.mass).slice(0, 1)
  if (/(?:leftmost|far left|left one|በግራ)/i.test(q))
    return qualified.sort((a, b) => a.pos.x - b.pos.x).slice(0, 1)
  if (/(?:rightmost|far right|right one|በቀኝ)/i.test(q))
    return qualified.sort((a, b) => b.pos.x - a.pos.x).slice(0, 1)
  const many = /\ball\b|\bevery\b|ሁሉ/i.test(q)
  const two = /\bboth\b|\btwo\b|ሁለቱ|ሁለት|these objects/.test(q)
  if (many) return qualified
  const selection = selected.filter((v) => !filter || filter(v.o))
  if (two) {
    if (selection.length === 2) return selection
    const pair = qualified.filter((v) => !v.o.fixed)
    return pair.length === 2 ? pair : qualified.length === 2 ? qualified : []
  }
  if (selection.length) return selection
  const matches = qualified.filter((v) => q.includes(v.o.name.toLowerCase()))
  if (matches.length) return matches
  const recentMatch = recent.filter((v) => !filter || filter(v.o))
  if (recentMatch.length) return recentMatch
  if (qualified.length === 1) return qualified
  const moving = qualified.filter((v) => !v.o.fixed)
  return moving.length === 1 ? moving : []
}
const materialTerms = [
  ['wood', /wood|timber|እንጨት/],
  ['steel', /steel|metal|iron|ብረት/],
  ['rubber', /rubber|ጎማ/],
  ['glass', /glass|ብርጭቆ/],
  ['cork', /cork|ቡሽ/],
  ['ice', /\bice\b|በረዶ/],
] as const

// The offline grammar is deliberately bounded and labelled "Local controls".
// It returns declarative proposals only, never generated tutor prose.
export function localEdit(d: EditInput): Plan | undefined {
  if (doublePendulumRequest(d.instruction) && (d.setup.assembly || d.canvas))
    return { note: '', edits: [op('add', [], 'doublePendulum')] }
  if (isComparison(d.instruction)) {
    const phrase = d.instruction
      .trim()
      .replace(
        /^(?:what (?:would happen )?if|compare|what happens if)\s*(?:this|it|these|the experiment)?\s*(?:with|to|on|if)?/i,
        '',
      )
      .replace(/ምን ይሆናል|አነጻጽር|አወዳድር/g, '')
    const plan = directEdit({ ...d, instruction: 'Change ' + phrase })
    if (!plan || plan.edits.some((o) => ['remove', 'playback', 'compare'].includes(o.action))) return
    return { note: plan.note, edits: [op('compare'), ...plan.edits] }
  }
  return directEdit(d)
}
function directEdit(d: EditInput): Plan | undefined {
  const { setup: s } = d,
    a = s.assembly ?? (d.canvas ? emptyAssembly(d.canvas) : undefined)
  if (d.canvas && a) d = { ...d, setup: { ...d.setup, assembly: a } }
  const q = references(d.instruction, aliases(a, d.canvas))
    .clean.trim()
    .toLowerCase()
    .replace(/\b[bjw]\d+\b/g, ' ')
  if (!looksLikeChange(d.instruction)) return
  const plan = (...edits: Operation[]): Plan => ({ edits, note: '' })
  const factor = /\bhalf\b|halve|ግማሽ/.test(q)
    ? 0.5
    : /double|twice|እጥፍ/.test(q)
      ? 2
      : /triple|three times/.test(q)
        ? 3
        : /(\d+(?:\.\d+)?)\s*(?:times|x\b)/.test(q)
          ? Number(RegExp.$1)
          : 0
  const n = Number(q.match(/[+-]?(?:\d*\.)?\d+/)?.[0])
  const scale = (target: string[], property: string, defaultValue = NaN) =>
    factor
      ? op('scale', target, property, factor)
      : op('set', target, property, Number.isFinite(n) ? n : defaultValue)
  const zero = /zero|no\s+|without|off\b|ዜሮ/.test(q) || asksDelete(q)
  const grav = /gravity|ስበት/.test(q),
    moon = /moon|ጨረቃ/.test(q),
    mars = /mars|ማርስ/.test(q),
    earth = /earth|ምድር/.test(q)
  if (/^(?:pause|stop playback|stop simulation|አቁም|ለአፍታ አቁም)/i.test(q))
    return plan(op('playback', [], 'pause'))
  if (/^(?:play|resume|start the simulation|አጫውት|ጀምር)\s*[!።.]*$/i.test(q))
    return plan(op('playback', [], 'play'))
  if (/^(?:restart|reset|start over|እንደገና ጀምር)/i.test(q)) return plan(op('playback', [], 'restart'))
  if (/^(?:step|advance one|አንድ እርምጃ)/i.test(q)) return plan(op('playback', [], 'step'))
  if (/playback speed|(?:play|run) (?:at|speed)|slow motion|[0-9]x playback|የማጫወቻ ፍጥነት/i.test(q))
    return plan(op('playback', [], 'speed', /half|slow|ግማሽ/i.test(q) ? 0.5 : factor || n))
  if (
    a &&
    /rulers?|world bound|walls|gravity (?:arrow|indicator)|መለኪያ መስመር|የዓለም ገደብ/.test(q) &&
    !/tank/.test(q)
  ) {
    const property = /ruler|መለኪያ/.test(q) ? 'ruler' : /gravity/.test(q) ? 'gravityArrow' : 'walls'
    return plan(op('set', ['world'], property, /off|hide|disable|ደብቅ/.test(q) ? 0 : 1))
  }
  if (a && /duration|record for/.test(q) && Number.isFinite(n))
    return plan(op('set', ['world'], 'duration', n))
  if (moon || mars || earth || (grav && !/gravity scale/.test(q))) {
    const g = moon ? 1.62 : mars ? 3.71 : earth ? 9.81 : zero ? 0 : NaN
    if (Number.isFinite(g)) return plan(op('set', ['world'], 'g', g))
    if (factor || Number.isFinite(n)) return plan(scale(['world'], 'g'))
  }
  const view = /show|display|hide|turn on|turn off|አሳይ|ደብቅ/.test(q)
  const layer = /forces?|ኃይል/.test(q)
    ? 'force'
    : /velocit|speed|ፍጥነት/.test(q)
      ? 'velocity'
      : /acceleration/.test(q)
        ? 'acceleration'
        : /trails?/.test(q)
          ? 'trail'
          : /axes|ዘንጎች/.test(q)
            ? 'axes'
            : /trajector|prediction/.test(q)
              ? 'path'
              : /measurements|distances|መለኪያዎች/.test(q)
                ? 'measure'
                : /center of mass/.test(q)
                  ? 'center'
                  : ''
  if (view && layer)
    return plan(
      op(/hide|off|ደብቅ/.test(q) ? 'hide' : 'show', a ? objectScope(d, q).map((v) => v.k) : [], layer),
    )
  if (!a) {
    const c = command(q, s)
    if (c) return plan(op('set', ['world'], c.key, c.value))
    return
  }
  const picked = objectScope(d, q),
    targets = picked.map((v) => v.k)
  const chosen = [...d.mentioned, ...d.selected, ...d.recent]
  const add = /\b(?:add|new|create|another|duplicate|copy|place)\b|ጨምር|ሌላ/.test(q)
  const water = /water|fluid|pool|ውሃ/.test(q) || d.mentioned.some((k) => k.startsWith('W'))
  const fill = /half(?:way)?|ግማሽ/.test(q) ? 0.5 : Number.isFinite(n) && /%/.test(q) ? n / 100 : 1
  const needsWater = /fill|ሙላ/.test(q)
  const liquid = chosen.find((k) => k[0] === 'W') ?? (a.waters?.length === 1 ? 'W1' : '')
  const on = !/off|hide|disable|without|ደብቅ/.test(q)
  if (
    liquid &&
    /viscos|emitter|inflow|drain|tank wall|particle|resolution|still water|የውሃ ውፍረት|ቅንጣት|ውሃ መግቢያ|አፍሳሽ/.test(
      q,
    )
  ) {
    if (/resolution|still water/.test(q))
      return plan(
        op(
          'fluid',
          [liquid],
          /still/.test(q)
            ? 'bath'
            : /fine|detail|high/.test(q)
              ? 'fine'
              : /low|fast|eco/.test(q)
                ? 'eco'
                : 'standard',
        ),
      )
    if (/particle|ቅንጣት|tank wall/.test(q))
      return plan(op('set', [liquid], /tank/.test(q) ? 'tank' : 'dots', on ? 1 : 0))
    const prop = /viscos|ውፍረት/.test(q) ? 'viscosity' : /drain|አፍሳሽ/.test(q) ? 'drain' : 'emit'
    return plan(scale([liquid], prop, zero || !on ? 0 : 1))
  }
  if (((water && add) || (needsWater && !liquid)) && !asksDelete(q))
    return plan(op('add', needsWater ? targets.slice(0, 1) : [], 'water', fill))
  if ((water || needsWater || /flow|ፍሰት/.test(q)) && liquid) {
    if (asksDelete(q)) return plan(op('remove', [liquid]))
    if (needsWater || /level/.test(q)) return plan(op('set', [liquid], 'fill', fill))
    if (/flow|ፍሰት/.test(q))
      return plan(
        op(
          'set',
          [liquid],
          /up|down|vertical/.test(q) ? 'flowY' : 'flowX',
          (/left|down|ግራ/.test(q) ? -1 : 1) * (Math.abs(n) || 1),
        ),
      )
    if (/density|እፍጋት/.test(q)) return plan(scale([liquid], 'density'))
    if (/drag/.test(q)) return plan(scale([liquid], 'drag'))
  }
  if ((/ground|floor|መሬት/.test(q) || d.mentioned.includes('ground')) && !water) {
    if (/friction|ሰበቃ/.test(q)) return plan(scale(['ground'], 'friction', zero ? 0 : NaN))
    if (/width|wide|ስፋት/.test(q)) return plan(scale(['ground'], 'width'))
    if (/elastic|bounce|restitution/.test(q)) return plan(scale(['ground'], 'bounce'))
    if (/raise|lower|move|height|position|ከፍታ/.test(q)) {
      const key = /left|right|horizontal/.test(q) ? 'x' : 'y'
      const relative = /raise|lower|by |left|right|up|down/.test(q) && !/(?:to |at )-?\d/.test(q)
      return plan(
        op(
          'set',
          ['ground'],
          key,
          relative
            ? surface(a)[key] + (/lower|left|down/.test(q) ? -1 : 1) * (Number.isFinite(n) ? n : 1)
            : n,
        ),
      )
    }
    return plan(op('set', ['ground'], 'enabled', /disable|hide|off|remove|delete|አስወግድ/.test(q) ? 0 : 1))
  }
  const joint = /pulley|መዘውር/.test(q)
    ? 'pulley'
    : /weld|ብየዳ/.test(q)
      ? 'weld'
      : /slider|prismatic|ተንሸራታች/.test(q)
        ? 'slider'
        : /motor|ሞተር/.test(q)
          ? 'motor'
          : /distance (?:link|joint|constraint)/.test(q)
            ? 'distance'
            : /torsion|rotational spring|መጠምዘዝ/.test(q)
              ? 'torsion'
              : /rope|cord|cable|string|ገመድ/.test(q)
                ? 'rope'
                : /spring|coil|ስፕሪንግ/.test(q)
                  ? 'spring'
                  : /rod|ዘንግ/.test(q)
                    ? 'rod'
                    : /pivot|pin\b|ማጠንጠኛ|መዞሪያ/.test(q)
                      ? 'pin'
                      : ''
  const law = /pull|extension|stretch|የሚጎትት/.test(q)
    ? 'extension'
    : /push|compression|የሚገፋ/.test(q)
      ? 'compression'
      : 'both'
  if (
    ((joint || /pendulum|ፔንዱለም/.test(q)) &&
      /\bconnect|link|attach|tie|suspend|join|hang|pendulum|weld|አገናኝ|አንጠልጥል|ፔንዱለም/.test(q) &&
      !/reconnect|እንደገና አገናኝ/.test(q)) ||
    (add && joint)
  ) {
    if (!targets.length || targets.length > 2) return
    const kind = joint || 'rope'
    const v = Number.isFinite(n) && /\d\s*m(?![a-z/])/.test(q) ? n : 0
    const cmd = op('connect', targets, kind, v)
    return kind === 'spring' && law !== 'both' ? plan(cmd, op('law', ['last'], law)) : plan(cmd)
  }
  if (
    joint ||
    chosen.some((k) => k.startsWith('J')) ||
    /longer|shorter|length|ርዝመት|stiffer|softer/.test(q)
  ) {
    const matches = a.links
      .map((l, i) => ({ l, k: 'J' + (i + 1) }))
      .filter(({ l }) => !joint || l.type === joint)
    const link =
      matches.find(({ k }) => chosen.includes(k)) ??
      matches.find(({ l }) => picked.some((v) => v.o.id === l.a || v.o.id === l.b)) ??
      (matches.length === 1 ? matches[0] : undefined)
    if (link) {
      const t = [link.k]
      if (/\bcut\b|ቁረጥ/.test(q)) return plan(op('cut', t, 'none', Number.isFinite(n) ? n : 0))
      if (/reconnect|እንደገና አገናኝ/.test(q)) return plan(op('reconnect', t))
      if (/break (?:force|load)|መቋረጫ ኃይል/.test(q)) return plan(scale(t, 'breakForce'))
      if (/preload|ቅድመ ጫና/.test(q)) return plan(scale(t, 'preload'))
      if (/coil|ዙሮች/.test(q)) return plan(scale(t, 'coils'))
      if (/stretch|መለጠጥ/.test(q) && link.l.type === 'rope')
        return plan(op('set', t, 'stretch', /%/.test(q) ? n / 100 : n))
      if (/ratio|ሬሾ/.test(q) && link.l.type === 'pulley') return plan(scale(t, 'ratio'))
      if (/axis/.test(q) && link.l.type === 'slider') return plan(scale(t, 'axis'))
      if (/speed|rate|ፍጥነት/.test(q) && ['motor', 'slider'].includes(link.l.type))
        return plan(scale(t, 'rate'))
      if (/torque|ቶርክ/.test(q) && link.l.type === 'motor') return plan(scale(t, 'drive'))
      if (
        /mass|መጠነ ቁስ/.test(q) &&
        link.l.type === 'rope' &&
        (joint === 'rope' || d.mentioned.includes(link.k))
      )
        return plan(scale(t, 'ropeMass'))
      if (
        asksDelete(q) &&
        !/damping/.test(q) &&
        (joint || d.mentioned.includes(link.k) || !targets.length)
      )
        return plan(op('remove', t))
      if (/longer|lengthen|አርዝም/.test(q)) return plan(op('scale', t, 'length', factor || 1.25))
      if (/shorter|shorten|አሳጥር/.test(q)) return plan(op('scale', t, 'length', factor || 0.75))
      if (/damp/.test(q)) return plan(scale(t, 'damping', zero ? 0 : NaN))
      if (/stiffer|softer/.test(q)) return plan(op('scale', t, 'k', q.includes('softer') ? 0.5 : 2))
      if (/stiffness|spring constant/.test(q)) return plan(scale(t, 'k'))
      if (/segment/.test(q)) return plan(scale(t, 'segments'))
      if (law !== 'both' || /both|bidirectional/.test(q)) return plan(op('law', t, law))
      if ((Number.isFinite(n) || factor) && (joint || /length|shorter|longer|ርዝመት/.test(q)))
        return plan(scale(t, 'length'))
    }
  }
  if (add && /another|copy|duplicate|ሌላ/.test(q) && targets.length === 1) {
    const mass = !factor && Number.isFinite(n) && /kg|ኪግ/.test(q) ? n : picked[0].o.mass * (factor || 1)
    return plan(op('copy', targets, 'mass', mass))
  }
  if (add && /another|duplicate|copy|ሌላ/.test(q) && targets.length !== 1 && a.parts.length > 1) return
  if (add) {
    const type = /balls?|circle|disc|disk|ኳስ/.test(q)
      ? 'disk'
      : /platform|መድረክ/.test(q)
        ? 'platform'
        : /ramp|slope|ተዳፋት/.test(q)
          ? 'ramp'
          : /block|box|square|ሳጥን/.test(q)
            ? 'box'
            : ''
    if (type) return plan(op('add', [], type, /kg|ኪግ/.test(q) && Number.isFinite(n) ? n : 0))
  }
  if (!targets.length) return
  if (/float|buoyant|ተንሳፈፈ|ያንሳፍፍ|አንሳፍፍ/.test(q)) {
    const ops = [op('material', targets, 'wood')]
    if (picked.some(({ o }) => modeOf(o) !== 'dynamic')) ops.push(op('motion', targets, 'dynamic'))
    if (!a.waters?.length) ops.push(op('add', [], 'water', 1))
    ops.push(op('set', targets, 'afloat', 1))
    return plan(...ops)
  }
  if (/collision shape|collider|የግጭት ቅርጽ/.test(q))
    return plan(
      op(
        'collider',
        targets,
        /disk|disc|circle|ክብ/.test(q)
          ? 'disk'
          : /box|square/.test(q)
            ? 'box'
            : /none|disable/.test(q)
              ? 'none'
              : 'outline',
      ),
    )
  if (/allow grab|grabb|rotation lock|lock rotation|fluid interaction/.test(q)) {
    return plan(
      op(
        'set',
        targets,
        /grab/.test(q) ? 'grabbable' : /rotat/.test(q) ? 'fixedRotation' : 'fluid',
        on ? 1 : 0,
      ),
    )
  }
  if (/torque|ቶርክ/.test(q)) return plan(scale(targets, 'torque'))
  if (/density|እፍጋት/.test(q)) return plan(scale(targets, 'density'))
  if (/friction|ሰበቃ/.test(q)) return plan(scale(targets, 'friction', zero ? 0 : NaN))
  if (/gravity scale/.test(q)) return plan(scale(targets, 'gravityScale'))
  if (/mass|heav|weigh|kg|መጠነ ቁስ|ኪግ|ክብደት/.test(q)) return plan(scale(targets, 'mass'))
  if (/force|push|ኃይል/.test(q)) {
    const force = scale(targets, /up|down|vertical|ወደ ላይ|ወደ ታች/.test(q) ? 'fy' : 'fx', zero ? 0 : NaN)
    if (force.action === 'set' && /left|down|ግራ|ታች/.test(q)) force.value = -Math.abs(force.value)
    return plan(force)
  }
  if (/bounce|elastic|restitution/.test(q)) return plan(scale(targets, 'bounce', zero ? 0 : 0.85))
  if (/drag|resistance/.test(q)) return plan(scale(targets, 'drag', zero ? 0 : 0.12))
  if (/angle|rotate|degree|°|ማዕዘን/.test(q))
    return plan(
      scale(targets, picked[0]?.o.shape === 'polygon' && picked[0]?.o.fixed ? 'inclination' : 'angle'),
    )
  if (/speed|velocity|ፍጥነት/.test(q))
    return plan(scale(targets, /up|down|vertical/.test(q) ? 'vy' : 'vx', zero ? 0 : NaN))
  if (/move|raise|lower/.test(q) && targets.length === 1) {
    const dir = /up|down|raise|lower/.test(q) ? 'y' : 'x'
    return plan(
      op('set', targets, dir, picked[0].pos[dir] + (n || 1) * (/left|down|lower/.test(q) ? -1 : 1)),
    )
  }
  const material = materialTerms.find(([, re]) => re.test(q))?.[0]
  if (material) return plan(op('material', targets, material))
  const mode = /unfreeze|dynamic|movable|ተንቀሳቃሽ/.test(q)
    ? 'dynamic'
    : /freeze|fixed|static|ቋሚ/.test(q)
      ? 'static'
      : /kinematic/.test(q)
        ? 'kinematic'
        : /sensor|ዳሳሽ/.test(q)
          ? 'sensor'
          : /decorative/.test(q)
            ? 'decorative'
            : ''
  if (mode) return plan(op('motion', targets, mode))
  if (asksDelete(q)) return plan(op('remove', targets))
}
