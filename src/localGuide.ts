import { calculate, type GuideResult, type GuideInput } from './guide.ts'
export function guide(data: GuideInput, signal: AbortSignal): Promise<GuideResult> {
  if (!data.a.assembly || typeof Worker === 'undefined') return Promise.resolve(calculate(data))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./guide.worker.ts', import.meta.url), {
      type: 'module',
      name: 'Physink comparison',
    })
    const end = () => {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
    }
    function cancel() {
      end()
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: { data: { value?: GuideResult; error?: boolean } }) => {
      end()
      if (data.error) reject(new Error('Check the selected body and try a smaller change.'))
      else resolve(data.value)
    }
    worker.onerror = (e) => {
      e.preventDefault()
      end()
      try {
        resolve(calculate(data))
      } catch (err) {
        reject(err)
      }
    }
    worker.postMessage(data)
  })
}
