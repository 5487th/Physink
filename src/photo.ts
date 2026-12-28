import { box, coordinate, path, type Outline } from './outline.ts'
import { photoOutlines } from './inkTrace.ts'
import type { Mark } from './schema.ts'
import type { Point } from './assembly.ts'
import type { ScanInfo, ScanInput, ScanResult } from './photoScan.ts'
export { photoOutlines }

let idle: Worker | undefined
let cleanup: ReturnType<typeof setTimeout> | undefined
function analyze(input: ScanInput, signal?: AbortSignal): Promise<ScanResult> {
  signal?.throwIfAborted()
  const fallback = (): ScanResult => {
    const start = performance.now()
    const outlines = input.pen ? [] : photoOutlines(input.rgba, input.w, input.h)
    return {
      outlines,
      info: {
        engine: 'TypeScript',
        angle: 0,
        rules: 0,
        perspective: false,
        initMs: 0,
        elapsedMs: performance.now() - start,
      },
    }
  }
  let worker: Worker
  try {
    clearTimeout(cleanup)
    worker =
      idle ??
      new Worker(new URL('./photo.worker.ts', import.meta.url), {
        type: 'module',
        name: 'Physink notebook',
      })
    idle = undefined
  } catch {
    return Promise.resolve(fallback())
  }
  return new Promise((resolve, reject) => {
    const limit = setTimeout(failed, 18000)
    function stop() {
      clearTimeout(limit)
      signal?.removeEventListener('abort', cancel)
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
    }
    function cancel() {
      stop()
      worker.terminate()
      reject(signal?.reason)
    }
    function failed() {
      stop()
      worker.terminate()
      try {
        resolve(fallback())
      } catch (e) {
        reject(e)
      }
    }
    worker.onerror = (e) => {
      e.preventDefault()
      failed()
    }
    worker.onmessageerror = failed
    worker.onmessage = (event: MessageEvent<ScanResult | null>) => {
      if (!event.data) return failed()
      stop()
      // Reuse the initialized runtime for a short series of pages. Deleting
      // Mat allocations is immediate. Termination frees the entire WASM heap.
      if (idle) worker.terminate()
      else {
        idle = worker
        cleanup = setTimeout(() => {
          if (idle === worker) {
            idle.terminate()
            idle = undefined
          }
        }, 30000)
      }
      resolve(event.data)
    }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      worker.postMessage(input)
    } catch {
      failed()
    }
  })
}
export async function readPhoto(
  m: Mark,
  signal?: AbortSignal,
  onScan?: (info: ScanInfo) => void,
): Promise<Outline[]> {
  const img = new Image()
  img.src = m.src!
  await img.decode()
  signal?.throwIfAborted()
  const s = Math.min(1, 1050 / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.max(1, Math.round(img.naturalWidth * s))),
    h = (canvas.height = Math.max(1, Math.round(img.naturalHeight * s)))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const rgba = ctx.getImageData(0, 0, w, h).data
  canvas.width = canvas.height = 0
  const { outlines, info } = await analyze({ rgba, w, h }, signal)
  signal?.throwIfAborted()
  const transform = (p: Point) => coordinate(m, (p.x * m.w) / w, (p.y * m.h) / h)
  onScan?.({
    ...info,
    labels: info.labels?.map((l) => ({
      ...l,
      ...transform(l),
      width: Math.abs((l.width * m.w) / w),
      height: Math.abs((l.height * m.h) / h),
    })),
  })
  return outlines.map((o) =>
    o.points.length
      ? path(o.type, o.points.map(transform))
      : {
          ...o,
          center: transform(o.center),
          width: Math.abs((o.width * m.w) / w),
          height: Math.abs((o.height * m.h) / h),
          angle: o.angle - m.rotation,
        },
  )
}

// Read freehand numeric labels only on an explicit interpretation request.
// The separate alpha raster is thrown away. The drawing keeps the original
// points, stroke IDs and editable shapes. No model or OpenCV is loaded here.
export async function penLabels(marks: Mark[], signal?: AbortSignal): Promise<ScanInfo | undefined> {
  if (typeof Worker === 'undefined' || typeof document === 'undefined') return
  const strokes = marks.filter(
    (m) => m.type === 'pencil' && !m.annotation && !m.joinedInto && !m.closed && m.points,
  )
  if (
    strokes.length < 2 ||
    strokes.length > 480 ||
    strokes.reduce((n, m) => n + m.points!.length, 0) > 400000
  )
    return
  const sets = strokes.map((m) => {
    const p: Point[] = []
    for (let i = 0; i < m.points!.length; i += 2) p.push(coordinate(m, m.points![i], m.points![i + 1]))
    return p
  })
  const frame = box(sets.flat())
  const scale = Math.min(2, 1048 / (Math.max(frame.width, frame.height) + 24))
  if (scale < 0.22) return
  const left = frame.left - 12,
    top = frame.top - 12
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.ceil((frame.width + 24) * scale)),
    h = (canvas.height = Math.ceil((frame.height + 24) * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (let i = 0; i < sets.length; i++) {
    ctx.lineWidth = strokes[i].stroke
    ctx.beginPath()
    for (const p of sets[i]) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  const rgba = ctx.getImageData(0, 0, w, h).data
  canvas.width = canvas.height = 0
  const { info } = await analyze({ rgba, w, h, pen: true }, signal)
  signal?.throwIfAborted()
  if (!info.labels?.length) return
  return {
    ...info,
    labels: info.labels.map((l) => ({
      ...l,
      x: left + l.x / scale,
      y: top + l.y / scale,
      width: l.width / scale,
      height: l.height / scale,
    })),
  }
}
