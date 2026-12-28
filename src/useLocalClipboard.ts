import { useEffect, useRef } from 'react'
import type { SelectionBundle } from './editor'
import type { Editor } from './useEditor'
import { useLang } from './language'

export function useLocalClipboard(editor: Editor, enabled: boolean, notice: (s: string) => void) {
  const { t } = useLang()
  const slot = useRef<{ token: string; bundle: SelectionBundle; cut: boolean } | undefined>(undefined)
  useEffect(() => {
    if (!enabled) return
    function editable(ev: ClipboardEvent) {
      return (
        (ev.target instanceof Element &&
          !!ev.target.closest('input,select,textarea,dialog,[contenteditable=true]')) ||
        !!document.querySelector('dialog[open]')
      )
    }
    function copy(ev: ClipboardEvent) {
      if (editable(ev) || !ev.clipboardData || window.getSelection()?.toString()) return
      const bundle = editor.take()
      if (!bundle) return
      const cut = ev.type === 'cut'
      const token = 'Physink selection · ' + crypto.randomUUID()
      ev.clipboardData.setData('text/plain', token)
      ev.preventDefault()
      slot.current = { token, bundle, cut }
      if (cut) editor.remove()
      notice(
        cut
          ? t('Cut · Ctrl+V to paste', 'ተቆርጧል · Ctrl+V ለመለጠፍ')
          : t('Copied · Ctrl+V to paste', 'ተቀድቷል · Ctrl+V ለመለጠፍ'),
      )
    }
    function paste(ev: ClipboardEvent) {
      const saved = slot.current
      if (
        editable(ev) ||
        !saved ||
        !ev.clipboardData ||
        ev.clipboardData.files.length ||
        ev.clipboardData.getData('text/plain') !== saved.token
      )
        return
      ev.preventDefault()
      if (editor.paste(saved.bundle, saved.cut)) saved.cut = false
    }
    window.addEventListener('copy', copy)
    window.addEventListener('cut', copy)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('copy', copy)
      window.removeEventListener('cut', copy)
      window.removeEventListener('paste', paste)
    }
  })
}
