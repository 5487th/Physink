import { part, connect, type Assembly } from './assembly.ts'
import { paper, water } from './environment.ts'
import { make, type Kind } from './schema.ts'
import { translate } from './language.ts'

// Editable lab configurations, with no prerecorded motion. Opening a lab
// creates a new local document and the solver computes every frame.
export function labExamples(am = false) {
  const t = translate(am)
  const lab = (
    kind: Kind,
    name: string,
    topic: string,
    level: string,
    desc: string,
    goal: string,
    assembly: Assembly,
  ) => {
    const project = { ...make(kind, { g: 9.81 }, name), draft: false, assembly, note: goal }
    return { project, level: t(level), topic, desc, goal }
  }
  const tank: Assembly = {
    ...paper(696, 500),
    duration: 4,
    parts: [
      part('wood', {
        name: t('Wood', 'እንጨት'),
        shape: 'box',
        x: 4,
        y: 4.25,
        mass: 6,
        density: 600,
        bounce: 0.08,
        color: '#F9B14D',
        supplied: ['mass'],
      }),
      part('metal', {
        name: t('Aluminium', 'አሉሚኒየም'),
        shape: 'box',
        x: 8,
        y: 4.25,
        mass: 27,
        density: 2700,
        bounce: 0.08,
        color: '#A697FF',
        supplied: ['mass'],
      }),
    ],
    links: [],
    waters: [
      water({
        id: 'tank',
        name: t('Water tank', 'የውሃ ገንዳ'),
        model: 'particles',
        quality: 'standard',
        tank: true,
        x: 6,
        y: 0,
        width: 8,
        height: 4,
        fill: 0.65,
        drag: 3.5,
        density: 1000,
      }),
    ],
  }
  const suspension: Assembly = {
    ...paper(696, 500),
    duration: 6,
    parts: [
      part('load', {
        name: t('Suspended load', 'የተንጠለጠለ ሸክም'),
        shape: 'box',
        x: 6,
        y: 5.45,
        width: 1.6,
        height: 1.05,
        mass: 2,
        color: '#F9B14D',
        supplied: ['mass'],
      }),
    ],
    links: [],
  }
  suspension.links = [2.8, 9.2].map((x, i) => ({
    ...connect(suspension, 'load', 'rope', null, { x, y: 7 }),
    name: i ? t('Right rope', 'ቀኝ ገመድ') : t('Left rope', 'ግራ ገመድ'),
    id: 'support-' + i,
    length: 4,
    segments: 10,
    offsetB: { x: i ? 0.7 : -0.7, y: 0.45 },
    ropeMass: 0.06,
    ropeCollision: true,
    damping: 0.08,
  }))
  const springs: Assembly = {
    ...paper(696, 500),
    duration: 7,
    parts: [
      part('light', {
        name: t('Light damping', 'ትንሽ ቅነሳ'),
        x: 3.6,
        y: 2.4,
        mass: 1.75,
        color: '#A697FF',
        supplied: ['mass'],
      }),
      part('heavy', {
        name: t('Strong damping', 'ከፍተኛ ቅነሳ'),
        x: 8.4,
        y: 2.4,
        mass: 1.75,
        color: '#38DCC5',
        supplied: ['mass'],
      }),
    ],
    links: [],
  }
  springs.links = springs.parts.map((o, i) => ({
    ...connect(springs, o.id, 'spring', null, { x: o.x, y: 6.85 }),
    id: 'spring-' + i,
    length: 2.2,
    k: 16,
    damping: i ? 0.35 : 0.02,
    coils: 10,
    law: 'both',
    color: o.color,
  }))
  return [
    lab(
      'fall',
      t('Float or sink?', 'ይንሳፈፋል ወይስ ይሰጥማል?'),
      t('Buoyancy', 'የማንሳፈፍ ኃይል'),
      'Beginner',
      t(
        'Drop 10 litres each of wood and aluminium into water.',
        'እያንዳንዳቸው 10 ሊትር ይዘት ያላቸውን እንጨትና አሉሚኒየም ውሃ ውስጥ ይጣሉ።',
      ),
      t('Predict which floats, then change its density in Live.', 'የትኛው እንደሚንሳፈፍ ይገምቱ። ከዚያ እፍጋቱን ይቀይሩ።'),
      tank,
    ),
    lab(
      'pendulum',
      t('Two ropes, one load', 'ሁለት ገመዶች፣ አንድ ሸክም'),
      t('Tension', 'ውጥረት'),
      'Advanced',
      t('Release a load on two slack ropes.', 'በሁለት የላሉ ገመዶች የታሰረ ሸክም ይልቀቁ።'),
      t(
        'Watch the ropes tighten. Cut one in Live and follow the swing.',
        'ገመዶቹ ሲወጠሩ ይመልከቱ። አንዱን ቆርጠው እንቅስቃሴውን ይከታተሉ።',
      ),
      suspension,
    ),
    lab(
      'spring',
      t('Which settles first?', 'የትኛው ቀድሞ ይረጋጋል?'),
      t('Damping', 'የንዝረት ቅነሳ'),
      'Intermediate',
      t(
        'Two identical masses hang from springs with different damping.',
        'እኩል መጠነ ቁስ ያላቸው ኳሶች በሁለት ስፕሪንጎች ተንጠልጥለዋል።',
      ),
      t('Compare their height graphs and energy loss.', 'የቁመታቸውን ግራፍና የኃይል ቅነሳውን ያወዳድሩ።'),
      springs,
    ),
  ]
}
