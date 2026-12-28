import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  Stage,
  Layer,
  Line,
  Rect,
  Ellipse,
  Arrow,
  Text,
  Image as Bitmap,
  Transformer,
  Group,
} from 'react-konva'
import type Konva from 'konva'
import {
  MousePointer2,
  Pencil,
  Minus,
  Square,
  Circle,
  Triangle,
  MoveUpRight,
  Type,
  Eraser,
  ImagePlus,
  Hand,
  Plus,
  Magnet,
  Trash2,
  Scan,
  Tangent,
  AudioWaveform,
  Palette,
  Check,
  ClipboardCopy,
  Waves,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useSize, Button, Modal } from './ui'
import { useLang } from './language'
import type { Mark } from './schema'
import type { Frame } from './physics'
import type { Overlay } from './Scene'
import { PaperWorld, LiveVectors, JointHandles } from './PaperWorld'
import {
  displayedInk,
  partFor,
  keyOf,
  markPoints,
  physicalMark,
  related,
  resizeMark,
  GROUND,
} from './editor'
import { depth, toWorld, shown, surface, hasFloor, toPaper } from './environment'
import { box, coordinate } from './outline'
import { jointPaths } from './cables'
import type { Editor } from './useEditor'
const tools = [
  ['select', MousePointer2, 'Select', 'V'],
  ['pencil', Pencil, 'Pencil', 'P'],
  ['line', Minus, 'Line', 'L'],
  ['rectangle', Square, 'Rectangle', 'R'],
  ['circle', Circle, 'Circle', 'C'],
  ['triangle', Triangle, 'Triangle', 'G'],
  ['arrow', MoveUpRight, 'Arrow', 'A'],
  ['spring', AudioWaveform, 'Spring', 'S'],
  ['rope', Tangent, 'Rope', 'O'],
  ['water', Waves, 'Water', 'W'],
  ['text', Type, 'Text', 'T'],
  ['eraser', Eraser, 'Eraser', 'E'],
  ['image', ImagePlus, 'Upload image', 'I'],
  ['pan', Hand, 'Pan', 'H'],
] as const
type Tool = (typeof tools)[number][0]
export type Pad = {
  capture: (ai?: boolean) => string | undefined
  upload: (file: File) => Promise<void>
}
type Props = {
  marks: Mark[]
  editor: Editor
  grip?: import('./useLive').Grip
  frame?: Frame
  overlay: Overlay
  hold: (v: boolean) => void
  dark: boolean
  lite: boolean
  notify: (s: string) => void
}
const colors = ['#ebedf7', '#a894ff', '#41d6c4', '#ffb553', '#f58ca9', '#669bff', '#20253c']
function Photo({ mark }: { mark: Mark }) {
  const [img, set] = useState<HTMLImageElement>()
  useEffect(() => {
    const photo = new Image()
    photo.onload = () => set(photo)
    photo.src = mark.src || ''
    return () => {
      photo.onload = null
    }
  }, [mark.src])
  return <Bitmap image={img} width={mark.w} height={mark.h} />
}
function Ink({ m, dark }: { m: Mark; dark: boolean }) {
  const { w, h, stroke } = m
  const color =
    m.color === colors[0] && !dark ? colors[6] : m.color === colors[6] && dark ? colors[0] : m.color
  const attr = {
    stroke: color,
    strokeWidth: stroke,
    lineCap: 'round' as const,
    lineJoin: 'round' as const,
    hitStrokeWidth: Math.max(14, stroke),
  }
  const n = Math.max(3, Math.min(16, Math.floor(Math.hypot(w, h) / 20)))
  switch (m.type) {
    case 'pencil':
      return (
        <Line
          {...attr}
          points={m.points}
          closed={!!m.closed}
          fill={m.closed ? 'rgba(0,0,0,.001)' : undefined}
          tension={m.closed ? 0 : 0.35}
        />
      )
    case 'line':
      return <Line {...attr} points={[0, 0, w, h]} />
    case 'rectangle':
      return <Rect {...attr} width={w} height={h} cornerRadius={3} fill="rgba(0,0,0,.001)" />
    case 'circle':
      return (
        <Ellipse
          {...attr}
          x={w / 2}
          y={h / 2}
          radiusX={Math.abs(w / 2)}
          radiusY={Math.abs(h / 2)}
          fill="rgba(0,0,0,.001)"
        />
      )
    case 'triangle':
      return <Line {...attr} points={[0, 0, 0, h, w, h]} closed fill="rgba(0,0,0,.001)" />
    case 'arrow':
      return (
        <Arrow
          {...attr}
          fill={color}
          points={[0, 0, w, h]}
          pointerLength={10 + stroke}
          pointerWidth={9 + stroke}
        />
      )
    case 'spring':
      return (
        <Line
          {...attr}
          rotation={(Math.atan2(h, w) * 180) / Math.PI}
          points={Array.from({ length: n * 2 + 2 }, (_, i) => [
            (Math.hypot(w, h) * i) / (n * 2 + 1),
            i === 0 || i === n * 2 + 1 ? 0 : i % 2 ? 12 : -12,
          ]).flat()}
        />
      )
    case 'rope':
      return (
        <Line {...attr} points={[0, 0, w / 2, h / 2 + Math.hypot(w, h) * 0.16, w, h]} tension={0.65} />
      )
    case 'text':
      return (
        <Text
          text={m.text}
          fontSize={Math.max(12, Math.abs(h))}
          fontFamily="Inter Variable, Noto Sans Ethiopic Variable, sans-serif"
          fill={color}
        />
      )
    case 'image':
      return <Photo mark={m} />
  }
}
export async function photoData(file: File, lite: boolean) {
  if (
    !['image/png', 'image/jpeg', 'image/webp', 'image/bmp'].includes(file.type) ||
    file.size > 20000000
  )
    throw Error('Use a PNG, JPEG, WebP or BMP up to 20 MB.')
  const bitmap = await createImageBitmap(file)
  const ratio = Math.min(1, (lite ? 960 : 1800) / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.floor(bitmap.height * ratio))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { src: canvas.toDataURL('image/jpeg', 0.9), w: canvas.width, h: canvas.height }
}
export const Drawing = forwardRef<Pad, Props>(function Drawing(
  { marks, editor, frame, overlay, hold, dark, lite, notify, grip },
  handle,
) {
  const { t } = useLang()
  const { ref, width, height } = useSize()
  const stage = useRef<Konva.Stage>(null),
    layer = useRef<Konva.Layer>(null),
    tr = useRef<Konva.Transformer>(null),
    input = useRef<HTMLInputElement>(null)
  const [tool, setTool] = useState<Tool>('pencil'),
    [color, setColor] = useState(colors[0]),
    [stroke, setStroke] = useState(3),
    [snap, setSnap] = useState(false),
    [style, setStyle] = useState(false)
  const [view, setView] = useState({ x: 0, y: 0, z: 1 }),
    [boxSelect, marquee] = useState<{
      a: { x: number; y: number }
      b: { x: number; y: number }
      extend: boolean
    }>(),
    [draft, setDraft] = useState<Mark>(),
    [clear, confirm] = useState(false)
  const drawing = useRef<Mark | undefined>(undefined),
    space = useRef(false),
    erase = useRef<Set<string> | null>(null)
  const [text, edit] = useState<Mark>(),
    [caption, setCaption] = useState('')
  const selected = editor.id,
    selectedKeys = editor.ids.join('|'),
    change = editor.changeInk
  const select = (id: string) => editor.select(id ? [id] : [])
  const { sheet, a } = editor
  const rendered = marks
    .filter(
      (m) => !m.joinedInto && shown(sheet, m) && (!frame || !a?.links.some((l) => l.inkId === m.id)),
    )
    .map((m) => displayedInk(m, sheet, a, frame))
  const proxies = new Set<string>()
  if (editor.p.assembly)
    for (const [i, o] of editor.p.assembly.parts.entries()) {
      if (shown(sheet, o) && !marks.some((m) => m.id === o.inkId)) {
        rendered.push(physicalMark(o, sheet, frame?.b[i]))
        proxies.add(keyOf(o))
      }
    }
  rendered.sort((a, b) => depth(sheet, a) - depth(sheet, b))
  const current = rendered.find((m) => m.id === selected)
  const selection = rendered.filter((m) => editor.ids.includes(m.id) && !editor.locked(m.id))
  const activePoints =
    editor.points && current && selection.length === 1 && !proxies.has(current.id)
      ? markPoints(current)
      : []
  const hasSelected = !!editor.ids.length && selected !== ':world'
  useEffect(() => editor.resize(width, height), [width, height, editor.resize])
  useEffect(() => {
    if (editor.points) setTool('select')
  }, [editor.points])
  const dragCommit = useRef(false)
  function commitTransform() {
    if (dragCommit.current) return
    dragCommit.current = true
    queueMicrotask(() => (dragCommit.current = false))
    hold(false)
    const changes: Mark[] = []
    for (const g of tr.current?.nodes() ?? []) {
      const m = rendered.find((item) => item.id === g.id())
      if (!m) continue
      const sx = g.scaleX(),
        sy = g.scaleY()
      g.scale({ x: 1, y: 1 })
      g.position({ x: grid(g.x()), y: grid(g.y()) })
      changes.push({ ...resizeMark(m, sx, sy), x: g.x(), y: g.y(), rotation: g.rotation() })
    }
    if (changes.length) editor.transform(changes)
  }
  const xy = (x: number, y: number) => ({ x: (x - view.x) / view.z, y: (y - view.y) / view.z })
  function zoom(z: number, x = width / 2, y = height / 2) {
    const pos = xy(x, y)
    z = Math.min(5, Math.max(0.15, z))
    setView({ x: x - pos.x * z, y: y - pos.y * z, z })
  }
  function fit() {
    if ((!rendered.length && !sheet.waters?.length) || !layer.current) {
      setView({ x: 0, y: 0, z: 1 })
      return
    }
    const box = layer.current.getClientRect({ skipTransform: true })
    if (!rendered.length && sheet.waters?.length) {
      const at = toPaper(sheet, sheet.waters[0])
      Object.assign(box, { ...at, width: 0, height: 0 })
    }
    const include = (p: { x: number; y: number }) => {
      const x = Math.min(box.x, p.x),
        y = Math.min(box.y, p.y)
      box.width = Math.max(box.x + box.width, p.x) - x
      box.height = Math.max(box.y + box.height, p.y) - y
      box.x = x
      box.y = y
    }
    if (editor.p.assembly)
      for (const l of editor.p.assembly.links.filter((l) => shown(sheet, l))) {
        const path = jointPaths(editor.p.assembly, l, frame, (p) => toPaper(sheet, p))
        for (const v of path.path) include(v)
      }
    if (sheet.walls?.enabled) {
      const b = sheet.walls
      include(toPaper(sheet, { x: b.x - b.width / 2, y: b.y + b.height }))
      include(toPaper(sheet, { x: b.x + b.width / 2, y: b.y }))
    }
    if (hasFloor(sheet)) {
      const floor = surface(sheet)
      const at = toPaper(sheet, floor)
      include({ x: floor.infinite ? box.x : at.x, y: at.y })
      if (!floor.infinite) {
        include({ ...at, x: at.x - (floor.width * sheet.pixelsPerMeter) / 2 })
        include({ ...at, x: at.x + (floor.width * sheet.pixelsPerMeter) / 2 })
      }
    }
    for (const w of sheet.waters?.filter((w) => shown(sheet, w)) ?? []) {
      const at = toPaper(sheet, w),
        half = (w.width * sheet.pixelsPerMeter) / 2
      const from = Math.min(box.x, at.x - half),
        top = Math.min(box.y, at.y - w.height * sheet.pixelsPerMeter)
      box.width = Math.max(box.x + box.width, at.x + half) - from
      box.height = Math.max(box.y + box.height, at.y) - top
      box.x = from
      box.y = top
    }
    const narrow = window.innerWidth <= 740
    const short = window.innerWidth > 540 && window.innerHeight <= 470
    const split = !!stage.current?.container().closest('.split')
    const sideDock = short ? split : !narrow
    const top = short
      ? split
        ? 10
        : Math.min(44, height * 0.24)
      : Math.min(narrow ? 65 : 84, height * 0.23)
    const bottom = short
      ? split
        ? 10
        : Math.min(45, height * 0.26)
      : Math.min(narrow ? 95 : 94, height * 0.31)
    const z = Math.max(
      0.05,
      Math.min(
        2,
        (width - (sideDock ? Math.min(135, width * 0.45) : 40)) / Math.max(1, box.width),
        (height - top - bottom) / Math.max(1, box.height),
      ),
    )
    setView({
      x: (width - box.width * z) / 2 - box.x * z + (sideDock ? 36 : 0),
      y: (height - box.height * z + top - bottom) / 2 - box.y * z,
      z,
    })
  }
  const viewport = useRef({ width: 0, height: 0 })
  const linkId = editor.joint?.id,
    linkType = editor.joint?.type
  useEffect(() => {
    if (!linkId || !editor.joint || !a || width < 120 || height < 120) return
    const path = jointPaths(a, editor.joint, frame, (p) => toPaper(sheet, p))
    if (
      path.path.some((p) => {
        const x = p.x * view.z + view.x,
          y = p.y * view.z + view.y
        return x < 65 || x > width - 20 || y < 80 || y > height - 50
      })
    )
      fit()
  }, [linkId, linkType])
  useEffect(() => {
    if (width <= 112 || height <= 72) return
    const prev = viewport.current
    if (width !== prev.width || Math.abs(height - prev.height) > 53) {
      viewport.current = { width, height }
      if (rendered.length || sheet.waters?.length) fit()
    }
  }, [width, height])
  useEffect(() => {
    const nodes = editor.ids
      .map((id) => layer.current?.findOne('#' + id))
      .filter((n): n is Konva.Node => !!n && !editor.locked(n.id()))
    if (tr.current) {
      tr.current.nodes(!grip && tool === 'select' && !editor.points ? nodes : [])
      tr.current.getLayer()?.batchDraw()
    }
  }, [selectedKeys, marks, tool, editor.points, editor.p.assembly, !!grip])
  function update(m: Mark) {
    const changes = selection.length
      ? selection.map((q) => ({ ...q, color: m.color, stroke: m.stroke }))
      : [m]
    if (m.type === 'text' && m.text !== current?.text) return editor.transform([m])
    if (changes.some((v) => proxies.has(v.id))) editor.style({ color: m.color })
    else editor.transform(changes)
  }
  function remove() {
    editor.remove()
  }
  function copy() {
    editor.copy()
  }
  function canDraw() {
    if (!editor.layer.locked && editor.layer.visible) return true
    notify(t('Choose a visible, unlocked layer to draw.', 'ለመሳል ክፍት ንብርብር ይምረጡ።'))
    return false
  }
  function choose(k: Tool) {
    if (grip) editor.stopGrip()
    if (k === 'image') return input.current?.click()
    setTool(k)
    if (k !== 'select') select('')
    setStyle(false)
  }
  function base(): Mark {
    return {
      id: crypto.randomUUID(),
      type: 'pencil',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      rotation: 0,
      color,
      stroke,
      layer: editor.layer.id,
    }
  }
  async function upload(file: File) {
    try {
      if (!canDraw()) return
      const data = await photoData(file, lite)
      const f =
        Math.min(Math.max(80, width - 100) / data.w, Math.max(74, height - 110) / data.h) / view.z
      const w = data.w * f,
        h = data.h * f
      const photo: Mark = {
        ...base(),
        type: 'image',
        src: data.src,
        ...xy(width / 2 + 16, height / 2),
        w,
        h,
      }
      photo.x -= w / 2
      photo.y -= h / 2
      change([photo, ...marks])
      choose('select')
      select(photo.id)
    } catch {
      notify(
        t(
          'Could not read image. Use PNG, JPEG, BMP or WebP up to 20 MB.',
          'ምስሉ አልተከፈተም። PNG ወይም JPEG ይጠቀሙ።',
        ),
      )
    }
  }
  useImperativeHandle(handle, () => ({
    upload,
    capture(ai = false) {
      const ink = layer.current
      if (!ink || !marks.length) return
      const proxies = ai ? ink.find('.proxy').filter((n) => n.visible()) : []
      proxies.forEach((n) => n.hide())
      try {
        if (ai && !ink.find('.ink-item').some((n) => n.visible())) return
        const box = ink.getClientRect({ skipTransform: true })
        const scale =
          Math.min(ai ? (lite ? 400 : 590) : 2200, Math.max(box.width, box.height) * 2 + 60) /
          (Math.max(box.width, box.height) + 60)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, (box.width + 60) * scale)
        canvas.height = Math.max(1, (box.height + 60) * scale)
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = dark ? '#12151c' : '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        const img = ink.toCanvas({
          x: (box.x - 30) * view.z + view.x,
          y: (box.y - 30) * view.z + view.y,
          width: (box.width + 60) * view.z,
          height: (box.height + 60) * view.z,
          pixelRatio: scale / view.z,
        })
        ctx.drawImage(img, 0, 0)
        return ai ? canvas.toDataURL('image/jpeg', 0.9) : canvas.toDataURL()
      } finally {
        proxies.forEach((n) => n.show())
      }
    },
  }))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.target instanceof Element && e.target.closest('input,textarea,select,dialog')) ||
        document.querySelector('dialog[open]')
      )
        return
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (k === 'a') {
          e.preventDefault()
          setTool('select')
          editor.select(rendered.filter((m) => !editor.locked(m.id)).map((m) => m.id))
          return
        }
        if (k === 'g' && hasSelected) {
          e.preventDefault()
          editor.group(e.shiftKey)
          return
        }
        if (k === 'j' && hasSelected) {
          e.preventDefault()
          editor.join(e.shiftKey)
          return
        }
        if (k === 'd' && hasSelected) {
          e.preventDefault()
          copy()
        }
        return
      }
      if (e.code === 'Space') {
        space.current = true
        return
      }
      if (k === 'escape') {
        select('')
        setStyle(false)
        drawing.current = undefined
        setDraft(undefined)
        marquee(undefined)
        hold(false)
      }
      if ((k === 'delete' || k === 'backspace') && hasSelected) {
        e.preventDefault()
        remove()
      }
      const match = tools.find((o) => o[3].toLowerCase() === k)
      if (match) choose(match[0])
      if (k === '+' || k === '=') zoom(view.z * 1.2)
      if (k === '-') zoom(view.z / 1.2)
      if (k === '0') fit()
      if (selection.length && k.startsWith('arrow')) {
        e.preventDefault()
        const d = e.shiftKey ? 10 : 1
        editor.transform(
          selection.map((m) => ({
            ...m,
            x: m.x + d * (Number(k === 'arrowright') - Number(k === 'arrowleft')),
            y: m.y + d * (Number(k === 'arrowdown') - Number(k === 'arrowup')),
          })),
        )
      }
    }
    const up = () => {
      space.current = false
    }
    const paste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input,textarea,dialog')) return
      const f = e.clipboardData?.files[0]
      if (f) {
        e.preventDefault()
        void upload(f)
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
      window.removeEventListener('paste', paste)
    }
  })
  const pan = useRef<{ x: number; y: number } | null>(null)
  const grid = (n: number) => (snap ? Math.round(n / 20) * 20 : n)
  function pointer() {
    const p = stage.current!.getPointerPosition()!
    const pos = xy(p.x, p.y)
    return { x: grid(pos.x), y: grid(pos.y) }
  }
  function start(e: Konva.KonvaEventObject<PointerEvent>) {
    setStyle(false)
    if (e.evt.button === 2) return
    const pos = stage.current!.getPointerPosition()!
    if (tool === 'pan' || space.current || e.evt.button === 1) {
      pan.current = { x: pos.x - view.x, y: pos.y - view.y }
      return
    }
    const group = e.target.findAncestor('.ink-item') ?? e.target.findAncestor('.environment')
    const id = group?.id()
    if (grip) {
      const o = id && partFor(a, id)
      if (o && id) {
        editor.choose(id)
        if (!grip.grab(o.id, toWorld(sheet, xy(pos.x, pos.y))))
          notify(t('Select an unlocked dynamic body with grabbing enabled.', 'ሊያዝ የሚችል ተንቀሳቃሽ ቁስ ይምረጡ።'))
      }
      return
    }
    if (tool === 'select') {
      if (e.target === stage.current) {
        const q = pointer()
        if (!e.evt.shiftKey) select('')
        marquee({ a: q, b: q, extend: e.evt.shiftKey })
      } else if (id) {
        if (e.evt.shiftKey || e.evt.altKey || !editor.ids.includes(id))
          editor.choose(id, e.evt.shiftKey, e.evt.altKey)
        if (!editor.locked(id)) hold(true)
      }
      return
    }
    if (tool === 'eraser') {
      erase.current = new Set()
      if (id && id !== GROUND && !editor.locked(id)) {
        erase.current.add(id)
        group?.hide()
      }
      return
    }
    if (!canDraw()) return
    const p = pointer()
    if (tool === 'image') return
    const m: Mark = { ...base(), type: tool === 'water' ? 'rectangle' : tool, ...p }
    if (tool === 'text') {
      edit({ ...m, h: 21 + stroke })
      setCaption('')
      return
    }
    if (tool === 'pencil') m.points = [0, 0, 0.01, 0.01]
    drawing.current = m
    setDraft(m)
  }
  function move(e: Konva.KonvaEventObject<PointerEvent>) {
    if (grip && !pan.current) {
      const pos = stage.current!.getPointerPosition()!
      grip.aim(toWorld(sheet, xy(pos.x, pos.y)))
      return
    }
    if (pan.current) {
      const p = stage.current!.getPointerPosition()!
      setView({ ...view, x: p.x - pan.current.x, y: p.y - pan.current.y })
      return
    }
    if (boxSelect) {
      marquee({ ...boxSelect, b: pointer() })
      return
    }
    if (erase.current) {
      const g = e.target.findAncestor('.ink-item') ?? e.target.findAncestor('.environment')
      if (g?.id() && g.id() !== GROUND && !editor.locked(g.id())) {
        erase.current.add(g.id())
        g.hide()
      }
      return
    }
    const d = drawing.current
    if (!d) return
    const p = pointer()
    let w = p.x - d.x,
      h = p.y - d.y
    if (e.evt.shiftKey && ['rectangle', 'circle', 'triangle'].includes(d.type))
      h = Math.sign(h || 1) * Math.abs(w)
    if (d.points && d.points.length >= 39998) return
    const m = { ...d, w, h, points: d.points ? [...d.points, w, h] : undefined }
    drawing.current = m
    setDraft(m)
  }
  function finish() {
    pan.current = null
    grip?.release()
    hold(false)
    if (boxSelect) {
      const { a, b, extend } = boxSelect
      marquee(undefined)
      if (Math.hypot(a.x - b.x, a.y - b.y) > 3 / view.z) {
        const selected = new Set(extend ? editor.ids : [])
        const x0 = Math.min(a.x, b.x),
          x1 = Math.max(a.x, b.x),
          y0 = Math.min(a.y, b.y),
          y1 = Math.max(a.y, b.y)
        for (const m of rendered) {
          const node = layer.current?.findOne('#' + m.id)
          if (!node || editor.locked(m.id)) continue
          const r = node.getClientRect({ relativeTo: layer.current! })
          if (r.x <= x1 && r.y <= y1 && r.x + r.width >= x0 && r.y + r.height >= y0)
            for (const k of related(editor.doc, sheet, m.id)) selected.add(k)
        }
        editor.select([...selected])
      }
    }
    if (erase.current) {
      const ids = erase.current
      erase.current = null
      if (ids.size) {
        editor.remove([...ids])
        for (const k of ids) stage.current?.findOne('#' + k)?.show()
      }
    }
    const d = drawing.current
    if (!d) return
    drawing.current = undefined
    setDraft(undefined)
    if (tool === 'water') {
      const u = toWorld(sheet, d)
      if (Math.min(Math.abs(d.w), Math.abs(d.h)) < 8 / view.z) {
        if (editor.live) {
          const w = sheet.waters?.find(
            (w) =>
              w.model === 'particles' &&
              shown(sheet, w) &&
              !editor.locked(w.id) &&
              Math.abs(u.x - w.x) <= w.width / 2 &&
              u.y >= w.y &&
              u.y <= w.y + w.height + 1,
          )
          if (w) {
            editor.disturb(w.id, 'splash', u)
            editor.select([w.id])
            return
          }
        }
        notify(
          t(
            'Drag a rectangle to fill a tank. In Live, tap water to splash.',
            'ውሃ ለመሙላት አራት ማዕዘን ይሳሉ። በቀጥታ ውሃውን ይንኩ።',
          ),
        )
        return
      }
      const v = toWorld(sheet, { x: d.x + d.w, y: d.y + d.h })
      const y = Math.min(u.y, v.y)
      const floor = surface(sheet)
      const bottom =
        hasFloor(sheet) && (floor.infinite || Math.abs((u.x + v.x) / 2 - floor.x) < floor.width / 2)
          ? Math.max(y, floor.y)
          : y
      editor.add(
        'water',
        { x: (u.x + v.x) / 2, y: bottom },
        {
          width: Math.max(0.08, Math.abs(u.x - v.x)),
          height: Math.max(0.08, Math.max(u.y, v.y) - bottom),
        },
      )
      return
    }
    if (d.points || Math.hypot(d.w, d.h) > 3) {
      if (hasFloor(sheet) && ['rectangle', 'circle', 'triangle'].includes(d.type)) {
        const g = surface(sheet),
          floor = toPaper(sheet, g),
          bounds = box(markPoints(d))
        if (
          (g.infinite || Math.abs(bounds.center.x - floor.x) < (g.width * sheet.pixelsPerMeter) / 2) &&
          bounds.bottom > floor.y
        )
          d.y -= bounds.bottom - floor.y
      }
      change([...marks, d])
    }
  }
  function pointChange(index: number, q: { x: number; y: number }) {
    hold(false)
    if (!current) return
    const path = activePoints.map((p, i) => (i === index ? q : p)),
      start = path[0],
      end = path.at(-1)!
    const m = { ...current, x: start.x, y: start.y, rotation: 0, w: end.x - start.x, h: end.y - start.y }
    if (current.type === 'pencil' || current.type === 'triangle' || current.type === 'rectangle') {
      const bounds = box(path)
      m.type = 'pencil'
      m.points = path.flatMap((p) => [p.x - start.x, p.y - start.y])
      m.closed = current.closed || current.type !== 'pencil'
      m.w = bounds.width
      m.h = bounds.height
    }
    editor.transform([m])
  }
  const inkColor = color === colors[0] && !dark ? colors[6] : color
  return (
    <div
      className="pad"
      data-images={marks.filter((m) => m.type === 'image').length}
      ref={ref}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer.files[0]
        if (f) void upload(f)
      }}
      style={{
        backgroundSize: 20 * view.z + 'px ' + 20 * view.z + 'px',
        backgroundPosition: view.x - 10 * view.z + 'px ' + (view.y - 10 * view.z) + 'px',
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void upload(f)
          e.target.value = ''
        }}
      />
      <Stage
        ref={stage}
        width={width}
        height={height}
        x={view.x}
        y={view.y}
        scaleX={view.z}
        scaleY={view.z}
        style={{
          cursor:
            grip || tool === 'pan'
              ? 'grab'
              : tool === 'select'
                ? 'default'
                : tool === 'text'
                  ? 'text'
                  : 'crosshair',
          touchAction: 'none',
        }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerLeave={finish}
        onPointerCancel={finish}
        onWheel={(e) => {
          e.evt.preventDefault()
          const p = stage.current!.getPointerPosition()!
          zoom(view.z * (e.evt.deltaY < 0 ? 1.1 : 1 / 1.1), p.x, p.y)
        }}
      >
        <Layer>
          <PaperWorld
            editor={editor}
            frame={frame}
            view={view}
            dark={dark}
            width={width}
            height={height}
            interactive={!grip && (tool === 'select' || tool === 'eraser')}
          />
        </Layer>
        <Layer ref={layer}>
          {rendered.map((m) => (
            <Group
              key={m.id}
              id={m.id}
              name={'ink-item' + (proxies.has(m.id) ? ' proxy' : '')}
              x={m.x}
              y={m.y}
              rotation={m.rotation}
              opacity={m.opacity ?? 1}
              draggable={!grip && tool === 'select' && !editor.locked(m.id) && !editor.points}
              onDblClick={() => {
                if (editor.locked(m.id)) return
                if (m.type === 'text') {
                  edit(m)
                  setCaption(m.text || '')
                } else if (!proxies.has(m.id) && !['circle', 'image'].includes(m.type)) {
                  editor.select([m.id])
                  editor.vertices(!editor.points)
                }
              }}
              onDragStart={() => hold(true)}
              onDragEnd={commitTransform}
            >
              <Ink m={m} dark={dark} />
            </Group>
          ))}
        </Layer>
        <Layer>
          {draft && (
            <Group x={draft.x} y={draft.y} listening={false}>
              {tool === 'water' ? (
                <Rect
                  width={draft.w}
                  height={draft.h}
                  fill="#41c1ed33"
                  stroke="#41c1ed"
                  strokeWidth={1.6 / view.z}
                  dash={[5 / view.z, 3 / view.z]}
                />
              ) : (
                <Ink m={draft} dark={dark} />
              )}
            </Group>
          )}
          {frame && <LiveVectors e={editor} frame={frame} overlay={overlay} z={view.z} />}
          {boxSelect && (
            <Rect
              listening={false}
              x={boxSelect.a.x}
              y={boxSelect.a.y}
              width={boxSelect.b.x - boxSelect.a.x}
              height={boxSelect.b.y - boxSelect.a.y}
              stroke="#9382ff"
              fill="#9888ff20"
              strokeWidth={1 / view.z}
              dash={[4 / view.z, 3 / view.z]}
            />
          )}
          {activePoints.map(
            (p, i) =>
              i % Math.max(1, Math.ceil(activePoints.length / 240)) === 0 && (
                <Ellipse
                  key={i}
                  x={p.x}
                  y={p.y}
                  radiusX={4.5 / view.z}
                  radiusY={4.5 / view.z}
                  stroke="#8262ef"
                  strokeWidth={1.8 / view.z}
                  fill="#f9f8ff"
                  draggable
                  onPointerDown={(ev) => {
                    ev.cancelBubble = true
                    hold(true)
                  }}
                  onDragEnd={(ev) => pointChange(i, { x: grid(ev.target.x()), y: grid(ev.target.y()) })}
                />
              ),
          )}
          {!grip && editor.joint && <JointHandles e={editor} z={view.z} hold={hold} />}
          <Transformer
            ref={tr}
            onTransformStart={() => hold(true)}
            onTransformEnd={commitTransform}
            flipEnabled={false}
            borderStroke="#9888ff"
            anchorStroke="#9d8dff"
            anchorCornerRadius={3}
            anchorSize={9}
            rotateAnchorOffset={25}
            enabledAnchors={
              current?.type === 'text'
                ? ['top-left', 'top-right', 'bottom-left', 'bottom-right']
                : undefined
            }
            boundBoxFunc={(old, next) =>
              Math.max(Math.abs(next.width), Math.abs(next.height)) > 5000 ? old : next
            }
          />
        </Layer>
      </Stage>
      {!rendered.length && !draft && !sheet.waters?.length && (
        <div className="empty">
          <Pencil />
          <strong>{t('Sketch an experiment', 'ሙከራ ይሳሉ')}</strong>
          <span>{t('Draw, paste or drop a notebook photo', 'ይሳሉ ወይም ፎቶ ያስገቡ')}</span>
        </div>
      )}
      <div className="tools floater">
        {tools.map(([id, Icon, name, key]) => (
          <Button
            key={id}
            title={(id === 'water' ? t('Water', 'ውሃ') : t(name)) + ' (' + key + ')'}
            className={!grip && tool === id ? 'active' : ''}
            onClick={() => choose(id)}
          >
            <Icon />
          </Button>
        ))}
      </div>
      <div className="stylebar floater">
        <Button title={t('Brush style', 'የብዕር ቅንብር')} onClick={() => setStyle(!style)}>
          <i className="swatch" style={{ background: current?.color || inkColor }} />
          <Palette />
        </Button>
        <Button
          title={t('Snap to grid', 'መስመር ያስተካክሉ')}
          className={snap ? 'active' : ''}
          onClick={() => setSnap(!snap)}
        >
          <Magnet />
        </Button>
        {hasSelected && selected !== GROUND && (
          <Button title={t('Duplicate')} onClick={copy}>
            <ClipboardCopy />
          </Button>
        )}
        <Button
          title={hasSelected ? t('Delete') : t('Clear canvas')}
          disabled={!hasSelected && !rendered.length && !sheet.waters?.length}
          onClick={() => (hasSelected ? remove() : confirm(true))}
        >
          <Trash2 />
        </Button>
      </div>
      {style && (
        <div className="stylepop floater">
          <div className="flex gap-2">
            {colors.slice(0, -1).map((c) => (
              <button
                key={c}
                className="swatch"
                aria-label={c}
                style={{ background: c === colors[0] ? (dark ? c : colors[6]) : c }}
                onClick={() => {
                  setColor(c)
                  if (current) update({ ...current, color: c })
                }}
              >
                {(current?.color || color) === c && <Check />}
              </button>
            ))}
          </div>
          <label>
            {t('Thickness', 'ውፍረት')} · {current?.stroke || stroke}px
            <input
              type="range"
              min="1"
              max="16"
              value={current?.stroke || stroke}
              onChange={(e) => {
                const val = +e.target.value
                setStroke(val)
                if (current) update({ ...current, stroke: val })
              }}
            />
          </label>
        </div>
      )}
      <div className="zoom floater">
        <Button title={t('Zoom out', 'አሳንስ')} onClick={() => zoom(view.z / 1.25)}>
          <Minus />
        </Button>
        <button onClick={() => zoom(1)}>{Math.round(view.z * 100)}%</button>
        <Button title={t('Zoom in', 'አጉላ')} onClick={() => zoom(view.z * 1.25)}>
          <Plus />
        </Button>
        <Button title={t('Fit drawing', 'ስዕል አስተካክል')} onClick={fit}>
          <Scan />
        </Button>
      </div>
      {clear && (
        <Modal title={t('Clear canvas')} onClose={() => confirm(false)}>
          <p>
            {t('Remove every stroke and image? You can undo this change.', 'ሁሉንም ያጥፉ? ለውጡን መመለስ ይችላሉ።')}
          </p>
          <Button
            className="danger big"
            onClick={() => {
              editor.remove([
                ...rendered.map((m) => m.id),
                ...(sheet.waters?.map((w) => w.id) ?? []),
                ...(a?.links.map(keyOf) ?? []),
              ])
              confirm(false)
              setView({ x: 0, y: 0, z: 1 })
            }}
          >
            {t('Clear canvas')}
          </Button>
        </Modal>
      )}
      {text && (
        <Modal title={t('Text')} onClose={() => edit(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!caption.trim()) return
              const m = { ...text, text: caption }
              if (marks.some((i) => i.id === m.id)) update(m)
              else change([...marks, m])
              edit(undefined)
            }}
          >
            <input
              autoFocus
              maxLength={200}
              value={caption}
              placeholder="5 kg · 30°"
              onChange={(e) => setCaption(e.target.value)}
            />
            <button className="btn primary big" type="submit" disabled={!caption.trim()}>
              {t('Apply')}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
})

// Read the original marks again rather than taking a screenshot of a moving
// canvas. The preview cannot alter stroke coordinates or create a submission.
export function SourcePreview({ marks }: { marks: Mark[] }) {
  const { ref, width, height } = useSize()
  const { t } = useLang()
  const [lens, magnify] = useState<{ x: number; y: number }>()
  const region = useMemo(() => {
    const frames = marks.map((m) => {
      const corners = markPoints(m)
      if (!m.points) corners.push(coordinate(m, m.w, 0), coordinate(m, 0, m.h))
      const b = box(corners)
      return [
        { x: b.left - 14, y: b.top - 14 },
        { x: b.left + b.width + 14, y: b.top + b.height + 14 },
      ]
    })
    return box(frames.flat())
  }, [marks])
  const scale = Math.max(0.00001, Math.min(width / region.width, height / region.height, 3))
  const z = lens ? scale * 2.6 : scale
  const aim = (x: number, y: number) =>
    magnify({ x: Math.max(-0.5, Math.min(0.5, x)), y: Math.max(-0.5, Math.min(0.5, y)) })
  const offset = (v: number, extent: number, size: number) => v * Math.max(0, extent * z - size)
  const x = width / 2 - region.center.x * z - offset(lens?.x ?? 0, region.width, width)
  const y = height / 2 - region.center.y * z - offset(lens?.y ?? 0, region.height, height)
  const dark = document.documentElement.dataset.theme !== 'light'
  const point = (e: React.MouseEvent<HTMLButtonElement> | React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    aim((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5)
  }
  return (
    <div className="source-lens" ref={ref}>
      {width > 0 && height > 0 && (
        <Stage width={width} height={height} listening={false}>
          <Layer listening={false} x={x} y={y} scaleX={z} scaleY={z}>
            {marks.map((m) => (
              <Group key={m.id} x={m.x} y={m.y} rotation={m.rotation} opacity={m.opacity ?? 1}>
                <Ink m={m} dark={dark} />
              </Group>
            ))}
          </Layer>
        </Stage>
      )}
      <button
        type="button"
        aria-pressed={!!lens}
        title={t('Magnify original', 'ስዕሉን አጉላ')}
        aria-label={t('Magnify original', 'ስዕሉን አጉላ')}
        onClick={(e) => (lens ? magnify(undefined) : e.detail ? point(e) : aim(0, 0))}
        onPointerMove={(e) => {
          if (lens) point(e)
        }}
        onKeyDown={(e) => {
          if (!lens || !e.key.startsWith('Arrow')) return
          e.preventDefault()
          aim(
            lens.x + (e.key === 'ArrowRight' ? 0.12 : e.key === 'ArrowLeft' ? -0.12 : 0),
            lens.y + (e.key === 'ArrowDown' ? 0.12 : e.key === 'ArrowUp' ? -0.12 : 0),
          )
        }}
      >
        {lens ? <ZoomOut /> : <ZoomIn />}
      </button>
    </div>
  )
}
