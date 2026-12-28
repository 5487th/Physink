import { controls, keys, valueSchema } from './schema.ts'
import { frozen } from './environment.ts'
import type { Setup, Key } from './schema.ts'
import { edited, replacePart, type MaterialKey } from './assembly.ts'
const mapping: Partial<Record<Key, MaterialKey>> = {
  m: 'mass',
  mu: 'friction',
  e: 'bounce',
  force: 'fx',
  drag: 'drag',
}
export const possible = (s: Setup, index = 0): Key[] =>
  s.assembly
    ? !s.assembly.parts[index] || frozen(s.assembly, s.assembly.parts[index])
      ? []
      : s.assembly.parts[index].fixed
        ? ['mu', 'e']
        : (Object.keys(mapping) as Key[])
    : controls[s.kind]
export function parameters(s: Setup, index = 0) {
  if (!s.assembly) return s.p
  const o = s.assembly.parts[index]
  return { ...s.p, m: o.mass, mu: o.friction, e: o.bounce, force: o.fx, drag: o.drag }
}
export function applyChanges(s: Setup, changes: { key: Key; value: number }[], index = 0): Setup {
  const p = { ...s.p }
  let a = s.assembly
  for (const v of changes) {
    const k = mapping[v.key]
    if (a && k && possible(s, index).includes(v.key))
      a = replacePart(a, edited(a.parts[index], k, v.value))
    else if (v.key === 'g' || !a) p[v.key] = v.value
  }
  return { ...s, p, assembly: a }
}
const names: Record<Key, RegExp> = {
  m: /\bmass\b|መጠነ ቁስ/i,
  m2: /second mass|mass b/i,
  g: /gravity|ስበት/i,
  v: /speed|velocity|ፍጥነት/i,
  v2: /velocity b/i,
  h: /height|ቁመት/i,
  angle: /angle|slope|inclination|ማዕዘን/i,
  mu: /friction|ሰበቃ/i,
  e: /restitution|elasticity/i,
  k: /spring constant|stiffness/i,
  d: /displacement/i,
  force: /force|ኃይል/i,
  l: /length|radius|gap|ርዝመት/i,
  drag: /drag|air resistance/i,
  arm: /right arm/i,
}
export function command(question: string, s: Setup, index = 0) {
  const text = question.trim()
  if (
    !/^(please |can you |could you )?(make|set|change|switch|double|halve|triple|increase|reduce|decrease|use|move|turn)\b/i.test(
      text,
    ) &&
    !/ቀይር|አድርግ|እጥፍ|ግማሽ/.test(text)
  )
    return
  if (/moon|ጨረቃ/i.test(text)) return { key: 'g' as const, value: 1.62 }
  if (/mars|ማርስ/i.test(text)) return { key: 'g' as const, value: 3.71 }
  if (/earth|ምድር/i.test(text)) return { key: 'g' as const, value: 9.81 }
  const key = [...keys]
    .reverse()
    .find((k) => (k === 'g' || possible(s, index).includes(k)) && names[k].test(text))
  if (!key) return
  const n = text.match(/-?\d+\.?\d*/)?.[0]
  const factor = /half|halve|ግማሽ/i.test(text)
    ? 0.5
    : /double|twice|እጥፍ/i.test(text)
      ? 2
      : /triple/i.test(text)
        ? 3
        : null
  const value = factor
    ? parameters(s, index)[key] * factor
    : /zero| off/i.test(text)
      ? 0
      : n
        ? Number(n)
        : NaN
  const result = valueSchema.safeParse({ key, value: Number(value.toFixed(5)) })
  return result.success ? result.data : undefined
}
