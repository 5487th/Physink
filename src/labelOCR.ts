import { fragments, matchGlyph, type Glyph } from './glyphs.ts'

export type InkUnit = 'kg' | '°' | 'N' | 'm/s'
export type InkLabel = {
  value: number
  unit: InkUnit
  x: number
  y: number
  width: number
  height: number
}
export const inkText = (label: InkLabel) =>
  String(label.value) + (label.unit === '°' ? '' : ' ') + label.unit
const right = (g: Glyph) => g.left + g.width
const bottom = (g: Glyph) => g.top + g.height
const middle = (g: Glyph) => g.top + g.height / 2
const digits = '0123456789'.split('')
const inRange = (v: number, lo: number, hi: number) => v >= lo && v <= hi

// Local, deterministic OCR. Only accept a compact number plus a supported
// unit. No free text, guessed units, calibration constants or special values.
export function readLabels(data: Uint8Array, w: number, h: number, consume = false): InkLabel[] {
  if (w * h !== data.length || typeof OffscreenCanvas === 'undefined') return []
  const all = fragments(data, w, h)
  if (all.length < 2) return []
  const candidates = all.filter((g) => g.height >= Math.max(9, Math.max(w, h) / 120))
  if (candidates.length > 130) return []
  const cached = new Map<Glyph, Record<string, number>>()
  const scores = (g: Glyph) => {
    let value = cached.get(g)
    if (!value) {
      value = matchGlyph(g)
      cached.set(g, value)
    }
    return value
  }
  function digit(g: Glyph) {
    if (!inRange(g.width / g.height, 0.095, 1.08) || g.pixels.length < 13) return
    const table = scores(g)
    const [a, b] = [...digits].sort((a, b) => table[a] - table[b])
    if (
      // Discs and balls are usually wider than printed or written zeroes.
      (a === '0' && g.width / g.height > 0.9 && g.height > 34) ||
      table[a] > 1.28 ||
      table[b] - table[a] < (table[a] < 0.21 ? 0.023 : 0.055) ||
      table[a] > Math.min(table.m, table.k, table.N, table.g, table['/']) + 0.07
    )
      return
    return a
  }
  function looks(g: Glyph, ch: string) {
    const table = scores(g)
    return table[ch] < 1.17 && table[ch] <= Math.min(...Object.values(table)) + 0.22
  }
  const out: InkLabel[] = []
  const used = new Set<Glyph>()
  for (const first of candidates) {
    if (used.has(first) || out.length >= 20) continue
    const size = first.height,
      base = first.top
    const before = all.some(
      (g) =>
        g !== first &&
        inRange(first.left - right(g), -0.03 * size, 0.28 * size) &&
        inRange(g.height / size, 0.52, 1.48) &&
        Math.abs(middle(g) - middle(first)) < size * 0.28,
    )
    if (before) continue
    const following = (last: Glyph, gap: number) =>
      all.find(
        (g) =>
          g !== last &&
          g.left > last.left + last.width * 0.47 &&
          g.left >= right(last) - size * 0.14 &&
          g.left <= right(last) + size * gap &&
          inRange(middle(g) - base, -0.18 * size, 1.15 * size) &&
          inRange(g.height / size, 0.075, 1.5) &&
          g.width > size * 0.04 &&
          g.width <= size * 2.7,
      )
    if (!following(first, 1.03)) continue
    const firstDigit = digit(first)
    if (!firstDigit) continue
    let number = firstDigit,
      unit: InkUnit | undefined
    const group = [first]
    for (let i = 0; i < 6; i++) {
      const last = group.at(-1)!
      const next = following(last, 1.03)
      if (!next) break
      const u = next.height / size,
        v = (middle(next) - base) / size,
        gap = (next.left - right(last)) / size
      if (
        inRange(u, 0.145, 0.57) &&
        inRange(v, -0.14, 0.34) &&
        gap < 0.48 &&
        inRange(next.width / next.height, 0.53, 1.7) &&
        next.pixels.length >= 9 &&
        next.pixels.length / (next.height * next.width) < 0.91 &&
        scores(next)['0'] < 1.46
      ) {
        unit = '°'
        group.push(next)
        break
      }
      if (!number.includes('.') && u < 0.34 && v > 0.68 && next.width < 0.34 * size && gap < 0.36) {
        number += '.'
        group.push(next)
        continue
      }
      if (!inRange(u, 0.48, 1.47) || !inRange(v, 0.22, 0.9)) break
      // At smaller sizes antialiasing may close the kerning gap. Test a
      // joined unit only when wider than a digit and close to its template.
      const combined = (g: Glyph, name: string) =>
        g.width > g.height * 1.03 && scores(g)[name] < 0.57 && looks(g, name)
      if (combined(next, 'kg')) {
        unit = 'kg'
        group.push(next)
        break
      }
      if (combined(next, 'm/s')) {
        unit = 'm/s'
        group.push(next)
        break
      }
      if (combined(next, 'm/')) {
        const sec = following(next, 0.34)
        if (sec && looks(sec, 's')) {
          unit = 'm/s'
          group.push(next, sec)
          break
        }
      }
      if (inRange(u, 0.68, 1.39) && looks(next, 'k')) {
        const g = following(next, 0.45)
        if (
          g &&
          inRange(g.height / size, 0.55, 1.45) &&
          inRange((middle(g) - base) / size, 0.4, 1.01) &&
          looks(g, 'g')
        ) {
          unit = 'kg'
          group.push(next, g)
          break
        }
      }
      if (inRange(u, 0.69, 1.33) && looks(next, 'N') && scores(next).N < 0.92) {
        unit = 'N'
        group.push(next)
        break
      }
      if (looks(next, 'm')) {
        const slash = following(next, 0.34)
        if (slash && looks(slash, '/s') && scores(slash)['/s'] < 0.6) {
          unit = 'm/s'
          group.push(next, slash)
          break
        }
        const sec = slash && following(slash, 0.34)
        if (slash && sec && looks(slash, '/') && looks(sec, 's')) {
          unit = 'm/s'
          group.push(next, slash, sec)
          break
        }
      }
      if (!inRange(u, 0.69, 1.38) || gap > 0.4 || Math.abs(v - 0.5) > 0.25) break
      const n = digit(next)
      if (!n) break
      number += n
      group.push(next)
    }
    if (!unit || number.endsWith('.') || /^0\d/.test(number)) continue
    const previous = all.find(
      (g) =>
        inRange(first.left - right(g), 0, 0.4 * size) &&
        inRange(g.width / size, 0.21, 0.86) &&
        g.height < size * 0.23 &&
        Math.abs(middle(g) - middle(first)) < size * 0.26,
    )
    const value = Number(number) * (previous ? -1 : 1)
    if (
      !Number.isFinite(value) ||
      Math.abs(value) > 9999 ||
      (unit === 'kg' && value <= 0) ||
      (unit === '°' && !inRange(value, 1, 360))
    )
      continue
    if (previous) group.unshift(previous)
    const left = group[0].left,
      wide = right(group.at(-1)!) - left
    const top = Math.min(...group.map((g) => g.top)),
      high = Math.max(...group.map(bottom)) - top
    out.push({ value, unit, x: left + wide / 2, y: top + high / 2, width: wide, height: high })
    group.forEach((g) => used.add(g))
  }
  // Clear only the identified glyph pixels in a throwaway threshold mask,
  // before Canny edges and contour closing could merge a neighbouring digit
  // with a real body. Never alter pixels in the input photograph.
  if (consume) for (const glyph of used) for (const i of glyph.pixels) data[i] = 0
  return out
}
export function coversLabel(
  labels: InkLabel[],
  o: { center: { x: number; y: number }; width: number; height: number },
) {
  return labels.some(
    (l) =>
      Math.abs(l.x - o.center.x) + o.width / 2 < l.width / 2 + l.height * 0.17 &&
      Math.abs(l.y - o.center.y) + o.height / 2 < l.height * 0.67,
  )
}
