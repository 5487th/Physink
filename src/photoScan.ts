import { readLabels, type InkLabel } from './labelOCR.ts'
import type { Outline } from './outline.ts'
import { contoursOf, removeRules } from './photoContours.ts'
import {
  level,
  rectify,
  rotateInk,
  sheetCorners,
  skew,
  scope,
  type CV,
  type Mat,
} from './photoNormalize.ts'
export type ScanInfo = {
  engine: 'OpenCV' | 'TypeScript' | 'Ink'
  labels?: InkLabel[]
  angle: number
  rules: number
  perspective: boolean
  elapsedMs: number
  initMs: number
}
export type ScanResult = { outlines: Outline[]; info: ScanInfo }
export type ScanInput = {
  rgba: Uint8ClampedArray
  w: number
  h: number
  legacy?: boolean
  pen?: boolean
}

export function scanPage(cv: CV, { rgba, w, h }: ScanInput) {
  const pool = scope(),
    own = pool.own
  const mat = () => own(new cv.Mat())
  try {
    const src = own(new cv.Mat(h, w, cv.CV_8UC4)),
      gray = mat()
    src.data.set(rgba)
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    const edges = sheetCorners(cv, gray, pool)
    const paper = edges ? rectify(cv, gray, edges, pool) : gray
    if (cv.mean(paper)[0] < 116) cv.bitwise_not(paper, paper)
    const frame = mat()
    cv.GaussianBlur(paper, frame, new cv.Size(3, 3), 0.82)
    const span = Math.max(frame.cols, frame.rows)
    const d = 2 * Math.max(5, Math.round(span / 82)) + 1
    const k = own(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(d, d)))
    const dark = mat()
    // A local illumination estimate suppresses the shadows of the camera
    // and page curl without assuming that every sheet has the same white.
    cv.morphologyEx(frame, dark, cv.MORPH_BLACKHAT, k)
    const levels = level(dark)
    const angle = skew(cv, dark, levels.weak, pool)
    const ink = angle ? rotateInk(cv, dark, angle, pool) : dark
    const rules = removeRules(ink, levels.weak) + removeRules(ink, levels.weak, true)
    const binary = mat(),
      edge = mat(),
      support = mat()
    cv.threshold(ink, binary, levels.threshold, 255, cv.THRESH_BINARY)
    let labels: InkLabel[] = []
    try {
      labels = readLabels(binary.data, binary.cols, binary.rows, true)
    } catch {
      /* Outlines still work without a font renderer. */
    }
    // Limit Canny edges to the support of actual ink. A background texture
    // can otherwise create thousands of small false loops.
    cv.Canny(ink, edge, levels.threshold * 0.88, levels.threshold * 2.3, 3, true)
    const join = own(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)))
    cv.dilate(binary, support, join)
    cv.bitwise_and(edge, support, edge)
    cv.bitwise_or(binary, edge, binary)
    const bw = binary.cols,
      bh = binary.rows
    const shapes = cv.countNonZero(binary) < bw * bh * 0.36 ? contoursOf(cv, binary, pool) : []
    // Perspective interpolation can leave short, nearly parallel fragments
    // at the edge of a ruled page. Retain full-width tracks and real slopes.
    const kept = shapes.filter((o) => {
      if (!rules || o.type !== 'track') return true
      const across = o.width > o.height
      const side = across ? bw : bh,
        dim = across ? o.width : o.height,
        minor = across ? o.height : o.width
      const pos = across ? o.center.x : o.center.y
      return (
        dim >= side * 0.31 || minor > dim * 0.04 || Math.min(pos, side - pos) - dim / 2 > side * 0.022
      )
    })
    const outlines = place(kept, binary, w, h, edges).filter(
      (o) => o.center.x >= 0 && o.center.y >= 0 && o.center.x < w && o.center.y < h,
    )
    const x = (edges ? edges.reduce((n, p) => n + p.x, 0) / 4 : w / 2) - binary.cols / 2
    const y = (edges ? edges.reduce((n, p) => n + p.y, 0) / 4 : h / 2) - binary.rows / 2
    return {
      outlines,
      angle,
      rules,
      perspective: !!edges,
      labels: labels.map((l) => ({ ...l, x: l.x + x, y: l.y + y })),
    }
  } finally {
    pool.release()
  }
}
// The physical model is upright in its own frame. Recenter it on the page
// without reapplying the camera distortion or modifying the source image.
function place(shapes: Outline[], sheet: Mat, w: number, h: number, edges?: { x: number; y: number }[]) {
  const midX = edges ? edges.reduce((n, p) => n + p.x, 0) / 4 : w / 2
  const midY = edges ? edges.reduce((n, p) => n + p.y, 0) / 4 : h / 2
  const shift = (p: { x: number; y: number }) => ({
    x: p.x + midX - sheet.cols / 2,
    y: p.y + midY - sheet.rows / 2,
  })
  return shapes.map((o) => ({ ...o, center: shift(o.center), points: o.points.map(shift) }))
}
