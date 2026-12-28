// A small offline character recognizer for numerical annotations. Match ink
// silhouettes in both directions to avoid rewarding a nearly empty glyph.
const columns = 19,
  rows = 25,
  cells = columns * rows
export type Glyph = {
  left: number
  top: number
  width: number
  height: number
  pixels: number[]
  stride: number
}
type Template = { mask: number[]; field: Float32Array; aspect: number }
const alphabet = [...'0123456789kgNm/s', 'm/', '/s', 'm/s', 'kg']
export function fragments(data: Uint8Array, w: number, h: number) {
  const used = new Uint8Array(data.length)
  const q = new Int32Array(data.length)
  const result: Glyph[] = []
  const maxDim = Math.max(w, h)
  // Connected components on the corrected sheet, before edge dilation.
  for (let i = 0; i < data.length; i++) {
    if (!data[i] || used[i]) continue
    let left = w,
      right = -1,
      top = h,
      bottom = -1
    let count = 1
    q[0] = i
    used[i] = 1
    for (let j = 0; j < count; j++) {
      const p = q[j],
        x = p % w,
        y = Math.floor(p / w)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) {
        const end = v * w + Math.min(w - 1, x + 1)
        for (let k = v * w + Math.max(x - 1, 0); k <= end; k++)
          if (!used[k] && data[k]) {
            q[count++] = k
            used[k] = 1
          }
      }
    }
    if (
      count < 3 ||
      bottom - top > Math.max(maxDim * 0.23, 56) ||
      right - left > Math.max(maxDim * 0.29, 88)
    )
      continue
    result.push({
      left,
      top,
      width: right - left + 1,
      height: bottom - top + 1,
      pixels: Array.from(q.subarray(0, count)),
      stride: w,
    })
    if (result.length > 600) return []
  }
  return result.sort((a, b) => a.left - b.left || a.top - b.top)
}

function template(g: Glyph): Template {
  const field = new Float32Array(cells).fill(100)
  const mask: number[] = []
  for (const p of g.pixels) {
    const x = (p % g.stride) - g.left,
      y = Math.floor(p / g.stride) - g.top
    const right = Math.max(1, Math.round(((x + 1) * columns) / g.width))
    const lower = Math.max(1, Math.round(((y + 1) * rows) / g.height))
    const left = Math.min(right - 1, Math.round((x * columns) / g.width))
    const upper = Math.min(lower - 1, Math.round((y * rows) / g.height))
    for (let j = upper; j < lower; j++)
      for (let i = left; i < right; i++) {
        const a = i + j * columns
        if (field[a]) mask.push(a)
        field[a] = 0
      }
  }
  // Two passes of an eight-neighbour chamfer distance transform.
  for (let i = 0; i < cells; i++) {
    const x = i % columns
    let d = field[i]
    if (x) d = Math.min(d, field[i - 1] + 1)
    if (i >= columns) {
      d = Math.min(d, field[i - columns] + 1)
      if (x) d = Math.min(d, field[i - columns - 1] + 1.414)
      if (x < columns - 1) d = Math.min(d, field[i - columns + 1] + 1.414)
    }
    field[i] = d
  }
  for (let i = cells - 1; i >= 0; i--) {
    const x = i % columns
    let d = field[i]
    if (x < columns - 1) d = Math.min(d, field[i + 1] + 1)
    if (i < cells - columns) {
      d = Math.min(d, field[i + columns] + 1)
      if (x) d = Math.min(d, field[i + columns - 1] + 1.414)
      if (x < columns - 1) d = Math.min(d, field[i + columns + 1] + 1.414)
    }
    field[i] = d
  }
  return { mask, field, aspect: g.width / g.height }
}
function difference(a: Template, b: Template) {
  let total = 0
  for (const p of a.mask) {
    const d = b.field[p]
    total += d * (1 + 0.1 * d)
  }
  return total / a.mask.length
}

// Original pen-style reference paths. Coordinates are in a 48 px letter cell.
// The optional system font samples are rendered in memory and never fetched.
const pen: Record<string, string[]> = {
  '0': ['M25 4C9 5 6 44 21 44 C37 44 41 4 25 4Z', 'M23 4C7 4 6 44 23 44C41 44 41 4 23 4Z'],
  '1': ['M16 13L25 4L23 44', 'M15 12L24 4L24 44M13 44H35', 'M23 4L22 44'],
  '2': ['M9 14Q14 3 24 4Q39 5 33 17Q28 26 8 43L37 42', 'M10 10Q20 0 29 6C47 17 9 34 12 43L36 44'],
  '3': [
    'M10 8Q25 0 33 7Q40 17 17 24Q38 17 34 33Q31 49 9 42',
    'M11 8Q39 -2 33 14Q31 20 16 24Q40 19 34 35Q28 49 9 41',
    'M10 5L36 4L20 22C39 15 40 39 26 43Q16 47 9 40',
  ],
  '4': ['M27 44L30 5L7 33L39 31', 'M16 4L8 29L38 27M29 8L28 44'],
  '5': [
    'M35 5L13 4L10 23C35 9 43 33 28 42Q20 48 8 40',
    'M34 6Q10 0 11 9L9 23C22 18 37 18 34 32Q30 50 8 40',
  ],
  '6': ['M31 4C14 6 3 42 21 44C40 45 41 19 24 19Q15 19 10 30'],
  '7': ['M9 5L36 5Q24 24 17 44', 'M10 4L36 5L18 44M13 24H33'],
  '8': ['M24 23C7 19 10 4 24 4C39 4 38 19 24 23C5 27 7 45 22 44C38 44 41 28 24 23Z'],
  '9': [
    'M36 15C36 1 13 0 10 15C6 32 31 27 35 16Q30 41 17 44',
    'M33 9C23 -5 5 12 11 22C16 30 29 24 34 9L29 44',
  ],
  k: ['M12 4L10 44M33 14L11 28L35 43', 'M12 6V44M35 9L12 26L35 44'],
  g: [
    'M36 10C31 -1 12 3 12 18C11 34 31 31 36 9C36 40 33 53 11 37',
    'M35 5C12 -1 4 29 18 29Q30 29 35 6L32 36Q30 50 12 39',
  ],
  N: ['M9 44L10 4L37 44L38 5'],
  m: ['M5 39L5 12L5 24C8 10 21 3 23 22L23 39L23 23C28 7 41 6 42 19L42 39'],
  '/': ['M11 44L34 4'],
  s: ['M34 10C10 -2 4 20 22 24C45 29 31 50 10 39'],
}
let library: Map<string, Template[]> | undefined
function references() {
  if (library) return library
  const set = new Map<string, Template[]>()
  const c = new OffscreenCanvas(70, 70)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const record = (name: string) => {
    const image = ctx.getImageData(0, 0, 70, 70).data
    let left = 70,
      right = 0,
      top = 70,
      bottom = 0
    const pixels: number[] = []
    for (let i = 0; i < 4900; i++)
      if (image[i * 4 + 3] > 95) {
        const x = i % 70,
          y = Math.floor(i / 70)
        pixels.push(i)
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    if (pixels.length)
      set
        .get(name)!
        .push(
          template({ pixels, stride: 70, left, top, width: right - left + 1, height: bottom - top + 1 }),
        )
    ctx.clearRect(0, 0, 70, 70)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const ch of alphabet) {
    set.set(ch, [])
    for (const data of pen[ch] ?? [])
      for (const size of [3.6, 6.7]) {
        ctx.lineWidth = size
        ctx.stroke(new Path2D(data))
        record(ch)
      }
    for (const face of [
      '48px Arial',
      'bold 48px Arial',
      '46px Segoe UI',
      'bold 46px Segoe UI',
      '48px Georgia',
      'italic 46px Times New Roman',
      '46px monospace',
    ]) {
      ctx.font = ch.length > 1 ? face.replace(/\d+px/, ch.length === 2 ? '38px' : '28px') : face
      ctx.fillText(ch, 10, 48)
      record(ch)
    }
  }
  library = set
  return set
}
export function matchGlyph(g: Glyph) {
  const a = template(g)
  const score: Record<string, number> = {}
  for (const [ch, variants] of references()) {
    let best = Infinity
    for (const b of variants) {
      const ratio = Math.abs(Math.log(a.aspect / b.aspect))
      if (ratio > 1.05) continue
      const d = 0.5 * (difference(a, b) + difference(b, a)) + 0.52 * ratio
      best = Math.min(best, d)
    }
    score[ch] = best
  }
  return score
}
