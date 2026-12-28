import { useState, useMemo, useEffect, useRef } from 'react'
import { solve, type Run } from './physics'
import { cachedRun, storeRun } from './world'
import { unpack, type ResponseData } from './timeline'
import type { Setup } from './schema'

export function useTimeline(s?: Setup) {
  const worker = useRef<Worker | null>(null)
  const [done, finish] = useState<{ source: Setup; run?: Run }>()
  const immediate = useMemo(() => {
    if (!s) return
    if (!s.assembly) return solve(s)
    return cachedRun(s.assembly, s.p.g)
  }, [s])
  const run = immediate ?? (done?.source === s ? done?.run : undefined)
  const failed = !!s && !run && done?.source === s
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  useEffect(() => {
    if (!s?.assembly) {
      worker.current?.terminate()
      worker.current = null
      finish(undefined)
      return
    }
    if (run || failed) return
    const assembly = s.assembly,
      g = s.p.g
    let active = true,
      complete = false
    function fallback() {
      worker.current?.terminate()
      worker.current = null
      if (!active || complete || !s) return
      complete = true
      // A browser may disable workers. Keep the same trusted solver available.
      try {
        finish({ source: s, run: solve(s) })
      } catch {
        finish({ source: s })
      }
    }
    try {
      const w =
        worker.current ??
        new Worker(new URL('./solver.worker.ts', import.meta.url), {
          type: 'module',
          name: 'Physink mechanics',
        })
      worker.current = w
      w.onmessage = ({ data }: MessageEvent<ResponseData>) => {
        if (!active || complete) return
        complete = true
        if ('error' in data) {
          finish({ source: s })
          return
        }
        try {
          const value = unpack(data, assembly)
          storeRun(assembly, g, value)
          finish({ source: s, run: value })
        } catch {
          finish({ source: s })
        }
      }
      w.onerror = (e) => {
        e.preventDefault()
        fallback()
      }
      w.onmessageerror = fallback
      w.postMessage({ assembly, g })
    } catch {
      fallback()
    }
    return () => {
      active = false
      // Stop obsolete work immediately. A new edit should never queue behind
      // a large simulation whose result will no longer be displayed.
      if (!complete) {
        worker.current?.terminate()
        worker.current = null
      } else if (worker.current) {
        worker.current.onmessage = null
        worker.current.onerror = null
        worker.current.onmessageerror = null
      }
    }
  }, [s, run, failed])
  return { run, failed }
}
