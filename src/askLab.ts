import { readings, subjectIndex } from './discussion'
import { guide } from './localGuide'
import type { EditInput } from './editSchema'
import { api, type Provider } from './api'
import { tutorSchema, type Setup } from './schema'
import type { Frame } from './physics'

export type Explanation = { question: string; answer: string; byEngine: boolean }
export function tutorContext(d: EditInput, frame?: Frame, comparison?: Setup, focus?: number) {
  return {
    question: d.instruction.slice(0, 600),
    a: d.setup,
    b: comparison,
    focus: subjectIndex(d, focus),
    time: d.time,
    am: d.am,
    live:
      d.live && frame && d.setup.assembly ? { t: frame.t, b: frame.b, theta: frame.theta } : undefined,
    history: d.history.join('\n').slice(-900),
    context: d,
  }
}
export async function askLab(
  d: EditInput,
  frame: Frame | undefined,
  variant: Setup | undefined,
  calculation: boolean,
  online: boolean,
  provider: Provider,
  signal: AbortSignal,
  progress?: (characters: number) => void,
): Promise<Explanation> {
  const q = d.instruction
  const r = readings(d)
  const diagnostic = /diagnos|check (?:my |the )?(?:scene|setup)|not moving|stuck|frozen|ምርመራ|ችግር/i.test(
    q,
  )
  if ((calculation || diagnostic) && r) return { question: q, answer: r, byEngine: true }
  const payload = tutorContext(d, frame, variant)
  const normalized = q.replace(/@[\p{N}\p{L}_-]+/gu, 'the object')
  const asking =
    calculation &&
    /measurement|values?|speed|velocity|height|energy|acceleration|forces?|መለኪያ|ኢነርጂ|ኃይል|ፍጥነት/i.test(q)
      ? 'Show measurements'
      : normalized
  const data =
    online && !calculation
      ? await api('tutor', payload, signal, provider, progress)
      : d.canvas
        ? undefined
        : await guide({ ...payload, question: asking }, signal)
  if (!data && r) return { question: q, answer: r, byEngine: true }
  if (!data) throw Error(calculation ? 'measure' : 'explanation')
  const parsed = tutorSchema.parse({ answer: data.answer, changes: data.changes })
  return { question: q, answer: parsed.answer, byEngine: !!data.calculated }
}
