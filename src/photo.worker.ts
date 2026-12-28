import { readLabels, type InkLabel } from './labelOCR.ts'
import { photoOutlines } from './inkTrace.ts'
import { scanPage, type ScanInput, type ScanResult } from './photoScan.ts'
import type { CV } from './photoNormalize.ts'
type OpenCVLoader = { init: (bytes: ArrayBuffer) => Promise<{ cv: CV }> }
let loaded: Promise<{ cv: CV }> | undefined
const url = '/vision/opencv-4.13.0'
async function runtime() {
  // Keep all dynamic imports pinned to this app's loopback origin.
  const [module, response] = await Promise.all([
    import(/* @vite-ignore */ url + '.js') as Promise<OpenCVLoader>,
    fetch(url + '.wasm', { credentials: 'omit', redirect: 'error' }),
  ])
  if (!response.ok) throw Error('Missing OpenCV')
  return module.init(await response.arrayBuffer())
}
self.onmessage = async (message: MessageEvent<ScanInput>) => {
  const { rgba, w, h, legacy } = message.data
  if (
    !(rgba instanceof Uint8ClampedArray) ||
    ![w, h].every((n) => Number.isInteger(n) && n > 0 && n <= 1050) ||
    rgba.length !== w * h * 4
  ) {
    self.postMessage(null)
    return
  }
  const start = performance.now()
  let initMs = 0
  const report = (result: ScanResult) => self.postMessage(result)
  if (message.data.pen) {
    let labels: InkLabel[] = []
    try {
      const mask = new Uint8Array(w * h)
      for (let i = 0; i < mask.length; i++) mask[i] = rgba[4 * i + 3] > 102 ? 255 : 0
      labels = readLabels(mask, w, h)
    } catch {
      /* Optional OCR cannot block the geometry review. */
    }
    report({
      outlines: [],
      info: {
        engine: 'Ink',
        labels,
        angle: 0,
        rules: 0,
        perspective: false,
        initMs: 0,
        elapsedMs: performance.now() - start,
      },
    })
    return
  }
  if (!legacy && Math.min(w, h) > 40) {
    try {
      const { cv } = await (loaded ??= runtime())
      initMs = performance.now() - start
      const { outlines, ...info } = scanPage(cv, message.data)
      if (outlines.length) {
        report({
          outlines,
          info: { ...info, engine: 'OpenCV', initMs, elapsedMs: performance.now() - start },
        })
        return
      }
    } catch {
      // Missing assets, blocked WebAssembly or a native error. No network
      // fallback and no model call. Drop a failed instance before retrying.
      loaded = undefined
    }
  }
  try {
    const outlines = photoOutlines(rgba, w, h)
    report({
      outlines,
      info: {
        engine: 'TypeScript',
        angle: 0,
        rules: 0,
        perspective: false,
        initMs,
        elapsedMs: performance.now() - start,
      },
    })
  } catch {
    self.postMessage(null)
  }
}
