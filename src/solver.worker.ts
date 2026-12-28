import { pack, type Work } from './timeline.ts'
import { simulateAssembly } from './world.ts'

self.onmessage = ({ data }: MessageEvent<Work>) => {
  try {
    const result = pack(simulateAssembly(data.assembly, data.g))
    self.postMessage(result, {
      transfer: [
        result.values.buffer,
        ...(result.fluids?.flatMap((r) => r?.map((s) => s.values.buffer) ?? []) ?? []),
      ],
    })
  } catch {
    self.postMessage({ error: true })
  }
}
