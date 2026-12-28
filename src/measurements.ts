import { controls, fields, keys, type Kind, type Params, type Key } from './schema.ts'
// Normalize the units used in the bilingual examples only in the parser.
// Keep the original description and labels for editing and export.
export function unitText(text: string) {
  return text
    .replace(/(?:ሜትር|ሜ)\s*(?:\/\s*|በ)ሰ(?:ከንድ)?/gu, 'm/s')
    .replace(/(?:met(?:er|re)s?\s+per\s+seconds?\b)/gi, 'm/s')
    .replace(/ኪሎ\s*ግራም|ኪግ|kilograms?\b/gi, 'kg')
    .replace(/ሜትር|met(?:er|re)s?\b/gi, 'm')
    .replace(/ሰበቃ/g, 'friction')
    .replace(/ስበት/g, 'gravity')
}
export function measurements(text: string, kind: Kind) {
  text = unitText(text)
  const values: Partial<Params> = {}
  const units: Record<string, Key> = {
    'kg/s': 'drag',
    kg: 'm',
    ኪግ: 'm',
    '°': 'angle',
    deg: 'angle',
    degrees: 'angle',
    degree: 'angle',
    ዲግሪ: 'angle',
    'm/s': 'v',
    'm/s²': 'g',
    'm/s2': 'g',
    n: 'force',
    'n/m': 'k',
    m: kind === 'spring' ? 'd' : ['projectile', 'fall'].includes(kind) ? 'h' : 'l',
  }
  for (const m of text
    .toLowerCase()
    .matchAll(/(-?\d+(?:\.\d+)?)\s*(m\/s²|m\/s2|m\/s|n\/m|kg\/s|kg|ኪግ|ዲግሪ|°|degrees?|deg|m\b|n\b)/gu)) {
    let k = units[m[2]]
    if (k === 'm' && values.m !== undefined) k = 'm2'
    if (k === 'v' && values.v !== undefined) k = 'v2'
    values[k] = Number(m[1])
  }
  for (const m of text
    .toLowerCase()
    .matchAll(/(friction|μ|µ|mu|drag|restitution|gravity|g\s*=)\s*(?:of|=|is|:)?\s*(\d*\.?\d+)/g))
    values[
      /gravity|g\s*=/.test(m[1]) ? 'g' : m[1] === 'drag' ? 'drag' : m[1] === 'restitution' ? 'e' : 'mu'
    ] = Number(m[2])
  if (/moon|ጨረቃ/i.test(text)) values.g = 1.62
  if (/mars|ማርስ/i.test(text)) values.g = 3.71
  return Object.fromEntries(
    keys
      .filter(
        (k) =>
          (controls[kind].includes(k) || k === 'g') &&
          values[k] !== undefined &&
          values[k]! >= fields[k][2] &&
          values[k]! <= fields[k][3],
      )
      .map((k) => [k, values[k]]),
  ) as Partial<Params>
}
