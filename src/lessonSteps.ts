import { modeOf, type Assembly } from './assembly.ts'
import { simulated } from './environment.ts'
import { endpoints } from './cables.ts'
import { deflection } from './elastic.ts'
import { displacedForce } from './hydro.ts'
import { rampInfo } from './inclination.ts'
import type { Frame } from './physics.ts'
import { round } from './schema.ts'

type Translate = (en: string, am: string) => string
export type LessonStep = [string, string, string]
const r = String.raw,
  n = (v: number) => round(v, 3)

// Build a short derivation only for the currently selected body. Formulas
// contain numeric substitutions and fixed notation, never user or AI markup.
export function relatedSteps(
  a: Assembly,
  frame: Frame,
  index: number,
  g: number,
  t: Translate,
): LessonStep[] {
  const o = a.parts[index]
  const b = frame.b[index]
  const steps: LessonStep[] = []
  if (!simulated(a, o)) return steps
  const slope = rampInfo(o)
  if (slope && modeOf(o) === 'static') {
    const rise = slope.top.y - slope.toe.y
    const span = Math.abs(slope.top.x - slope.toe.x)
    const rad = Math.atan2(rise, span)
    return [
      [
        t('Find the slope angle from the rise and horizontal run.', 'ከቁመትና ከአግድም ርቀት የተዳፋቱን ማዕዘን ያግኙ።'),
        r`\tan\theta=\frac{h}{d}`,
        r`\arctan\!\left(\frac{${n(rise)}}{${n(span)}}\right)\approx ${n(slope.angle)}^\circ`,
      ],
      [
        t(
          'Predict the acceleration of a frictionless slider on this ramp. Friction and rolling can change the measured acceleration.',
          'ያለ ሰበቃ የሚንሸራተት ቁስ የፍጥነት ለውጥን ያስሉ። ሰበቃና መንከባለል ውጤቱን ሊቀይሩ ይችላሉ።',
        ),
        r`a_{\parallel}=g\sin\theta`,
        r`${n(g)}\sin(${n(slope.angle)}^\circ)\approx ${n(g * Math.sin(rad))}\,\mathrm{m/s^2}`,
      ],
    ]
  }
  if (!b?.m || modeOf(o) !== 'dynamic') return steps
  const cables = a.links.filter(
    (l) =>
      l.type === 'rope' &&
      (l.a === o.id || l.b === o.id) &&
      frame.joints?.some((j) => j.id === l.id && !j.broken),
  )
  if (cables.length) {
    const states = cables.map((l) => frame.joints!.find((j) => j.id === l.id)!)
    const i = states.reduce((best, v, i) => (v.force > states[best].force ? i : best), 0)
    const cable = cables[i]
    const gap = states[i].travel
    steps.push([
      t(
        'A rope pulls but cannot push. Compare its rest length with the straight gap between its ends. Extra length can sag.',
        'ገመድ ይጎትታል እንጂ አይገፋም። የገመዱን ርዝመት ከጫፎቹ ቀጥተኛ ርቀት ጋር ያወዳድሩ።',
      ),
      r`s=\max(0,L_0-d)`,
      r`\max(0,${n(cable.length)}-${n(gap)})\approx ${n(Math.max(0, cable.length - gap))}\,\mathrm{m}`,
    ])
    if (
      cables.length === 2 &&
      cables.every((l) => l.a === null && !l.stretch) &&
      !o.fx &&
      !o.fy &&
      !o.torque &&
      !o.compound &&
      (o.gravityScale ?? 1) > 0
    ) {
      const [a1, a2] = cables.map((l) => endpoints(a, l))
      const h1 = a1.p.x - a1.q.x,
        h2 = a2.p.x - a2.q.x,
        length = cables[0].length
      if (
        Math.abs(length - cables[1].length) < 1e-5 &&
        Math.abs(h1 + h2) < 1e-5 &&
        Math.abs(h1) < length - 1e-5 &&
        Math.abs(a1.p.y - a2.p.y) < 1e-5 &&
        Math.abs(a1.q.y - a2.q.y) < 1e-5 &&
        Math.abs(a1.q.x + a2.q.x - 2 * o.x) < 1e-5
      ) {
        const theta = Math.asin(Math.abs(h1) / length),
          weight = b.m * g * (o.gravityScale ?? 1)
        steps.push([
          t(
            'Predict the tension in each of two symmetric, massless ropes supporting only the weight at rest. Measure the angle from vertical.',
            'እኩል ገመዶች ሸክሙን ሚዛን ላይ ሲይዙ የእያንዳንዱን ውጥረት ይገምቱ። የገመዱን ክብደት ችላ ይበሉ። ማዕዘኑን ከቁመት ይለኩ።',
          ),
          r`2T\cos\theta=mg`,
          r`T=\frac{${n(weight)}}{2\cos(${n((theta * 180) / Math.PI)}^\circ)}\approx ${n(weight / (2 * Math.cos(theta)))}\,\mathrm{N}`,
        ])
      }
    }
    steps.push([
      t(
        'Read the largest tension on the attached ropes now. Motion and the weight of the rope can change this force.',
        'አሁን ከተገናኙት ገመዶች ከፍተኛውን ውጥረት ያንብቡ። እንቅስቃሴና የገመዱ ክብደት ውጤቱን ይቀይራሉ።',
      ),
      r`T_{\max}\ge 0`,
      r`T_{\max}(${n(frame.t)}\,\mathrm{s})\approx ${n(states[i].force)}\,\mathrm{N}`,
    ])
  }
  const link = a.links.find(
    (l) =>
      (l.a === o.id || l.b === o.id) &&
      (l.type === 'spring' || l.type === 'torsion') &&
      frame.joints?.some((j) => j.id === l.id && !j.broken),
  )
  if (link) {
    const state = frame.joints!.find((j) => j.id === link.id)!
    const torsion = link.type === 'torsion'
    const angleOf = (id: string | null) =>
      id ? frame.b[a.parts.findIndex((p) => p.id === id)].angle : 0
    const separation = torsion ? angleOf(link.b) - angleOf(link.a) : state.travel
    const rest = torsion ? ((link.restAngle ?? 0) * Math.PI) / 180 : link.length
    const bias = (link.preload ?? 0) / link.k
    const law = torsion ? 'both' : link.law
    const x = deflection(separation - rest + bias, law)
    const sym = torsion ? r`\varphi-\varphi_0` : 'L-L_0'
    const term = sym + (bias ? r`+P/k` : '')
    const value =
      law === 'extension' ? r`\max(0,${term})` : law === 'compression' ? r`\min(0,${term})` : term
    const direction =
      law === 'extension'
        ? t('Only extension stores energy.', 'መለጠጥ ብቻ ኃይል ያከማቻል።')
        : law === 'compression'
          ? t('Only compression stores energy.', 'መጨመቅ ብቻ ኃይል ያከማቻል።')
          : t('Both directions store energy.', 'በሁለቱም አቅጣጫ ኃይል ይከማቻል።')
    steps.push(
      [
        (torsion
          ? t('Find the twist in radians.', 'የመጠምዘዝ ማዕዘንን በራዲያን ያግኙ።')
          : t('Find the spring deformation.', 'የስፕሪንጉን ርዝመት ለውጥ ያግኙ።')) +
          ' ' +
          direction +
          (bias ? ' ' + t('Preload shifts the neutral point.', 'ቅድመ ጫና የሚዛኑን ቦታ ይቀይራል።') : ''),
        r`q=${value}`,
        r`q\approx ${n(x)}\,\mathrm{${torsion ? 'rad' : 'm'}}`,
      ],
      [
        torsion
          ? t(
              'The spring torque opposes the twist. Damping adds a separate torque.',
              'የስፕሪንጉ ቶርክ መጠምዘዙን ይቃወማል።',
            )
          : t(
              'The elastic force acts to restore the spring. Damping adds a separate force.',
              'የስፕሪንጉ ኃይል ወደ ሚዛን ይመልሰዋል።',
            ),
        r`${torsion ? '\\tau' : 'F'}_s=-kq`,
        r`-${n(link.k)}(${n(x)})\approx ${n(-link.k * x)}\,\mathrm{${torsion ? 'N\\,m' : 'N'}}`,
      ],
      [
        t('This is the energy stored in the whole spring.', 'ይህ በስፕሪንጉ ውስጥ የተከማቸ ጠቅላላ ኃይል ነው።'),
        r`U_s=\tfrac12 k q^2`,
        r`\tfrac12(${n(link.k)})(${n(x)})^2\approx ${n(state.energy)}\,\mathrm{J}`,
      ],
    )
  }
  const liquid = a.waters
    ?.filter((w) => simulated(a, w))
    .sort((x, y) => Math.abs(x.x - b.x) - Math.abs(y.x - b.x))[0]
  if (liquid && o.fluid !== false) {
    const d = o.density ?? 1000
    const lift = displacedForce(o, liquid, g, 1)
    steps.push(
      [
        t('Find the volume from the mass and density.', 'ከመጠነ ቁስና ከእፍጋት ይዘቱን ያግኙ።'),
        r`V=m/\rho_{body}`,
        r`${n(b.m)}/${n(d)}\approx ${round(b.m / d, 7)}\,\mathrm{m^3}`,
      ],
      [
        t(
          'Predict the upward force if fully submerged in the nearest water region. At the surface only the submerged volume counts.',
          'ቁሱ ሙሉ በሙሉ በውሃ ውስጥ ቢገባ ወደ ላይ የሚገፋውን ኃይል ያስሉ።',
        ),
        r`F_{B,\max}=\rho_{water} g V`,
        r`${n(liquid.density)}(${n(g)})\frac{${n(b.m)}}{${n(d)}}\approx ${n(lift)}\,\mathrm{N}`,
      ],
    )
  }
  return steps
}
