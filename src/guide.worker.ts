import { calculate, type GuideInput } from './guide.ts'
self.onmessage = ({ data }: MessageEvent<GuideInput>) => {
  try {
    self.postMessage({ value: calculate(data) })
  } catch {
    self.postMessage({ error: true })
  }
}
