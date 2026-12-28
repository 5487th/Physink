import { hosted } from './runtime'
import { connectPC, disconnectPC, type PcPort } from './pcLink'
import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  lazy,
  Suspense,
} from 'react'
import {
  Undo2,
  Redo2,
  Check,
  LibraryBig,
  Download,
  Settings,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Pause,
  RotateCcw,
  StepForward,
  Maximize,
  Minimize,
  ChartNoAxesCombined,
  Plus,
  PencilLine,
  Columns2,
  Orbit,
  GitCompareArrows,
  ScanLine,
  LoaderCircle,
  ChevronDown,
  Layers,
  ImageDown,
  FileJson,
  Table2,
  Save,
  BookOpen,
  Keyboard,
  X,
  FolderOpen,
  ImagePlus,
  TriangleRight,
  Shapes,
  Radio,
  ListTree,
  Hand,
  BookmarkPlus,
} from 'lucide-react'
import { checkpoint } from './checkpoint'
import { Language, useLang } from './language'
import { Logo, Button, Modal, Switches, Toggle, type Preferences } from './ui'
import { Connection, Welcome, Privacy, type EngineState, type ConnectionProps } from './Connection'
import { reconcile } from './recognition'
import { api, forgetConnection, messageFor, type Provider } from './api'
import { profiles } from './providers'
import { keys, make, readingSchema, projectSchema, titles, round, worlds } from './schema'
import type { Project, Reading, Setup } from './schema'
import { frameAt, hz } from './physics'
import { useTimeline } from './useTimeline'
import { save, download, exportProject, blank, experiments, diagramHints } from './library'
import { Inspector, Library, switchKind, Properties, DisplayOptions } from './Panels'
import { BodyControls, BuildReview, SketchReadout } from './Builder'
import { Board, symbol } from './Board'
import cascade from '../docs/Marble cascade sketch.json?raw'
import { importProject } from './library'
import { active, ordered } from './assembly'
import { useEditor } from './useEditor'
import { CommandBar, type BarHandle } from './CommandBar'
import { useLocalClipboard } from './useLocalClipboard'
import { SkillSwitch } from './ui'
import { useLive } from './useLive'
import { useInstaller } from './ModelManager'
import { pendingModel } from './modelState'
import { changeAssembly, keyOf, WORLD, withAssembly, emptyAssembly, withSheet } from './editor'
import type { LiveState } from './dynamics'
import { assemble, trace, type Build } from './compose'
import { doublePendulumRequest } from './pendulum'
import { Scene, defaultsOverlay } from './Scene'
import { csv } from './exports'

import { screenshot, downloadPNG } from './exports'
import type { Pad } from './Drawing'
const Sandbox = lazy(() => import('./Sandbox').then((m) => ({ default: m.Sandbox })))
const Stats = lazy(() => import('./Analysis').then((m) => ({ default: m.Stats })))
const Graphs = lazy(() => import('./Analysis').then((m) => ({ default: m.Graphs })))
const Equations = lazy(() => import('./Analysis').then((m) => ({ default: m.Equations })))
const Tutor = lazy(() => import('./Analysis').then((m) => ({ default: m.Tutor })))
const Drawing = lazy(() => import('./Drawing').then((m) => ({ default: m.Drawing })))
type Mode = 'draw' | 'split' | 'sim' | 'compare'
type StudioStamp = {
  mode: Mode
  alt?: Setup
  edit: boolean
  speed: number
  playing: boolean
  time: number
  live: boolean
  ids: string[]
  selection: string
}
type Dialog =
  | 'settings'
  | 'engines'
  | 'library'
  | 'saved'
  | 'export'
  | 'review'
  | 'keys'
  | 'overlays'
  | 'loading'
  | null
type Tab = 'props' | 'equations' | 'tutor'
function prefsFromDisk(): Preferences {
  const base = { dark: true, am: false, lite: false }
  try {
    const p = JSON.parse(localStorage.getItem('physink-preferences') || '{}')
    return {
      dark: p.dark !== false,
      am: p.am === true,
      lite: p.lite === true,
      advanced: p.advanced === true,
    }
  } catch {
    return base
  }
}
export default function App() {
  const [prefs, set] = useState(prefsFromDisk)
  useEffect(() => {
    document.documentElement.lang = prefs.am ? 'am' : 'en'
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
    document.documentElement.dataset.lite = String(prefs.lite)
    try {
      localStorage.setItem('physink-preferences', JSON.stringify(prefs))
    } catch {
      /* preference storage is optional */
    }
  }, [prefs])
  return (
    <Language.Provider value={prefs.am}>
      <Studio prefs={prefs} set={set} />
    </Language.Provider>
  )
}
function Studio({ prefs, set }: { prefs: Preferences; set: (p: Preferences) => void }) {
  const { am, t } = useLang()
  const [engine, status] = useState<EngineState>({ ready: false, installed: false, student: true }),
    [connected, connect] = useState(false)
  const [busy, loading] = useState(false),
    [problem, warn] = useState(''),
    [welcome, first] = useState(true)
  const [modal, show] = useState<Dialog>(null),
    [mode, view] = useState<Mode>('draw'),
    [tab, panel] = useState<Tab>('props')
  const [p, assign] = useState(() => make('ramp')),
    [alt, setAlt] = useState<Setup>(),
    [edit, setEdit] = useState(false)
  const [common, shareScale] = useState(false)
  const [selection, select] = useState(''),
    [build, setBuild] = useState<Build>(),
    [early, setEarly] = useState<Build>()
  const [overlay, setOverlay] = useState(defaultsOverlay),
    [open, expand] = useState(window.innerWidth > 900),
    [graphs, plot] = useState(false)
  const [live, setLive] = useState(false),
    [held, hold] = useState(false),
    [reviewing, setReviewing] = useState(false)
  const seed = useRef<LiveState | undefined>(undefined)
  const [grabbing, setGrabbing] = useState(false)
  const transient = useRef(new WeakMap<Project, LiveState>())
  const studioMemory = useRef(new WeakMap<Project, StudioStamp>())
  const afterEdit = useRef<'step' | 'restart' | undefined>(undefined)
  const [recordedTime, seek] = useState(0),
    [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [full, screen] = useState(false)
  const [reading, read] = useState<Reading>(),
    [stage, progress] = useState(''),
    [message, toast] = useState('')
  const [state, savedState] = useState(''),
    [dirty, modify] = useState(false)
  const [history, record] = useState<{ past: Project[]; future: Project[] }>({ past: [], future: [] })
  const destination = useRef<Mode>('sim')
  const abort = useRef<AbortController | null>(null),
    pad = useRef<Pad>(null),
    scene = useRef<HTMLDivElement>(null),
    bar = useRef<BarHandle>(null)
  const alive = useRef(0),
    timer = useRef<number>(0)
  const compare = mode === 'compare' && alt !== undefined,
    draw = mode === 'draw',
    hasPad = draw || mode === 'split'
  const s = useMemo<Setup>(
    () => ({ kind: p.kind, p: p.p, rolling: p.rolling, assembly: p.assembly }),
    [p.kind, p.p, p.rolling, p.assembly],
  )
  const focus = p.assembly ? active(p.assembly, selection) : 0,
    focusB = alt?.assembly ? active(alt.assembly, selection) : 0
  const liveMode = live && !compare
  const advancing = playing && !held && !modal && !reviewing
  const closeGraphs = useCallback(() => plot(false), [])
  // A reader can follow the slower analysis panels while the drawing itself
  // moves at display speed. Pause, edits and scrubbing always use exact data.
  const analysisInterval = advancing ? speed / (prefs.lite ? 8 : 12) : 0
  const recorded = useTimeline(liveMode ? undefined : s)
  const liveScene = useMemo(
    () =>
      p.assembly ??
      (p.sheet?.waters?.some((w) => w.model === 'particles') ? emptyAssembly(p.sheet) : undefined),
    [p.assembly, p.sheet],
  )
  const onlyFluid = liveMode && !p.assembly && !!liveScene
  const feed = useLive({
    enabled: liveMode,
    a: liveScene,
    g: p.p.g,
    speed,
    playing: advancing,
    lite: prefs.lite,
    seed,
  })
  useLayoutEffect(() => {
    const op = afterEdit.current
    if (!op) return
    afterEdit.current = undefined
    if (op === 'step') feed.advance()
    else feed.restart()
  })
  const { run, failed } = liveMode ? feed : recorded
  const grip = liveMode && grabbing && playing ? feed.grip : undefined
  useEffect(() => {
    if (!liveMode || !playing) setGrabbing(false)
  }, [liveMode, playing])
  const time = liveMode ? (run?.duration ?? 0) : recordedTime
  const { run: run2, failed: failedB } = useTimeline(compare ? alt : undefined)
  const computing = !run || !!(compare && !run2)
  const frame = run ? frameAt(run, time) : undefined
  const duration = computing ? 0 : Math.max(run?.duration ?? 0, compare && run2 ? run2.duration : 0)
  const sampleTime = compare ? Math.min(time, duration) : (frame?.t ?? 0)
  const editor = useEditor({
    p,
    focus: select,
    live: liveMode,
    frame: liveMode || (!draw && p.assembly) ? frame : undefined,
    notify: toast,
    lite: prefs.lite,
    stopGrip: () => {
      feed.grip.release()
      setGrabbing(false)
    },
    disturb: (id, type, point) => {
      const prev = feed.snapshot()
      if (!prev || !feed.disturb(id, type, point)) {
        toast(
          t('Check the water level, active layer or particle limit.', 'የውሃውን መጠን፣ ንብርብር እና ገደቡን ያረጋግጡ።'),
        )
        return
      }
      const last = { ...p, display: overlay }
      transient.current.set(last, prev)
      record((h) => ({ past: [...h.past.slice(-69), last], future: [] }))
      timer.current = 0
    },
    impulse: (id, j) => {
      const prev = feed.snapshot()
      if (!prev || !feed.impulse(id, j)) {
        toast(t('Choose a dynamic body on an active layer.', 'በንቁ ንብርብር ላይ ተንቀሳቃሽ ቁስ ይምረጡ።'))
        return
      }
      const last = { ...p, display: overlay }
      transient.current.set(last, prev)
      record((h) => ({ past: [...h.past.slice(-69), last], future: [] }))
      timer.current = 0
      toast(t('Impulse applied', 'ግፊት ተሰጥቷል'))
    },
    disclose: () => {
      panel('props')
      if (window.innerWidth > 900) expand(true)
    },
    commit: (next, group = false) => {
      if (!liveMode && !compare && p.assembly && next.assembly && frame && time > 0) {
        seed.current = { assembly: p.assembly, frame }
        setLive(true)
      }
      change(next, group, true)
      if (!next.assembly && p.assembly && !draw) view('draw')
    },
  })
  useLocalClipboard(
    editor,
    !welcome && !modal && !reviewing && !compare && (hasPad || !!p.assembly),
    toast,
  )
  function saveStart() {
    if (!liveScene || !frame) return
    const a = checkpoint(liveScene, frame)
    const next = a && (a.parts.length ? changeAssembly(p, a) : withSheet(p, a))
    if (!a || !next || !projectSchema.safeParse(next).success) {
      toast(
        t(
          'Outside the saved range. Rewind to a slower or closer state.',
          'ወደ ዝቅተኛ ፍጥነት ወይም ቅርብ ቦታ ይመለሱ።',
        ),
      )
      return
    }
    play(false)
    seek(0)
    if (liveMode) seed.current = { assembly: a, frame: { ...frame, t: 0 } }
    change(next, false, true)
    toast(t('Current motion saved as the new start.', 'የወቅቱ እንቅስቃሴ እንደ አዲስ መነሻ ተቀምጧል።'))
  }
  function liveToggle() {
    if (liveMode) {
      setLive(false)
      hold(false)
      reset()
      return
    }
    const model = editor.a
    if (!model && p.marks.some((m) => m.type === 'image')) {
      void generate('split')
      return
    }
    if (model && !p.assembly) change({ ...withAssembly(p, model), source: 'Sketch' }, false, true)
    if (p.assembly && frame && time > 0) seed.current = { assembly: p.assembly, frame }
    setLive(true)
    play(true)
    hold(false)
    panel('props')
    if (!model && !liveScene)
      toast(t('Live is on. Draw a ball or a block to start.', 'ቀጥታ ሙከራ ጀምሯል። ኳስ ወይም ሳጥን ይሳሉ።'))
  }
  const [preference, prefer] = useState<Provider>()
  const [network, setNetwork] = useState(navigator.onLine)
  const [backend, setBackend] = useState('')
  const [previewConnection, setPreviewConnection] = useState(false)
  const [checked, setChecked] = useState(false)
  const [attempt, retry] = useState(0)
  const revision = useRef(0)
  // Select a working starting tab without connecting or starting the runtime.
  const provider =
    preference ??
    (backend ? 'club' : network && engine.school ? 'school' : engine.installed ? 'local' : 'club')
  const online = provider !== 'local'
  const activeAI =
    connected &&
    (online
      ? engine.remoteProvider === provider ||
        (provider === 'club' && !!engine.clubReady) ||
        (provider === 'school' && !!engine.schoolReady)
      : engine.ready)
  const available = (hosted && !online && activeAI) || (checked && !backend && (!online || network))
  const ready = activeAI && available && !previewConnection
  const aiTitle = profiles[provider].name
  function selectAI(v: Provider) {
    if (activeAI || busy) return
    connect(false)
    prefer(v)
    warn('')
  }
  useEffect(() => {
    let disposed = false
    const refresh = async () => {
      if (abort.current) return
      const current = ++revision.current
      try {
        const result = await api(
          'status',
          undefined,
          undefined,
          hosted && (!connected || online) ? 'club' : 'local',
        )
        if (disposed || current !== revision.current) return
        if (result.app !== 'Physink')
          throw Error(
            hosted
              ? t(
                  'Online services are unavailable. You can still draw and simulate.',
                  'ግንኙነቱ አይገኝም። ስዕልና ሙከራ መቀጠል ይችላሉ።',
                )
              : result.unavailable
                ? t(
                    'The cached lab opened because the local server did not respond.',
                    'የአካባቢው አገልጋይ ምላሽ አልሰጠም።',
                  )
                : t('The status endpoint did not return Physink data.', 'የአገልጋዩ መረጃ አልተገኘም።'),
          )
        if (result.engineVersion !== 3)
          throw Error(
            t(
              'An earlier Physink server is open. Start the updated launcher and use its new tab.',
              'የቀድሞው የPhysink አገልጋይ ክፍት ነው። አዲሱን ያስጀምሩ።',
            ),
          )
        setBackend('')
        setChecked(true)
        status(result)
      } catch (e) {
        if (disposed || current !== revision.current) return
        setBackend(messageFor(e, am))
        setChecked(true)
      }
    }
    const visibility = () => {
      if ((!hosted || connected) && document.visibilityState === 'visible') void refresh()
    }
    const networkChange = () => {
      setNetwork(navigator.onLine)
      void refresh()
    }
    void refresh()
    const id =
      !hosted || connected
        ? setInterval(visibility, hosted ? (online ? 60000 : 10000) : 30000)
        : undefined
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('online', networkChange)
    window.addEventListener('offline', networkChange)
    return () => {
      disposed = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('online', networkChange)
      window.removeEventListener('offline', networkChange)
    }
  }, [attempt, am, connected, online])
  useEffect(() => {
    if (!connected) {
      setPreviewConnection(false)
      return
    }
    function expired(event: Event) {
      if ((event as CustomEvent<Provider>).detail === provider) {
        connect(false)
        toast(t('AI disconnected. Reconnect in Settings.', 'ግንኙነቱ ተቋርጧል። ከቅንብሮች እንደገና ያገናኙ።'))
      }
    }
    function leave() {
      if (online || hosted) {
        forgetConnection(provider)
        connect(false)
      }
    }
    window.addEventListener('physink-expired', expired)
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('physink-expired', expired)
      window.removeEventListener('pagehide', leave)
    }
  }, [connected, provider, online, am])
  useEffect(() => {
    if (connected && (!activeAI || !!backend || (online && !network))) {
      if (online && activeAI) forgetConnection(provider)
      if (hosted && !online) disconnectPC()
      connect(false)
      setPreviewConnection(false)
      toast(t('AI session ended. The lab still works.', 'የ AI ግንኙነት ተቋርጧል። ሙከራው ይቀጥላል።'))
    }
  }, [connected, activeAI, backend, online, network, provider])
  useEffect(() => {
    if (!ready && tab === 'tutor') panel('props')
  }, [ready, tab])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => toast(''), 4300)
      return () => clearTimeout(id)
    }
  }, [message])
  useEffect(() => {
    const check = () => screen(!!document.fullscreenElement)
    const small = matchMedia('(max-width:900px)')
    const resize = () => expand(!small.matches)
    small.addEventListener('change', resize)
    document.addEventListener('fullscreenchange', check)
    return () => {
      small.removeEventListener('change', resize)
      document.removeEventListener('fullscreenchange', check)
    }
  }, [])
  function reset() {
    if (liveMode) feed.restart()
    seek(0)
    play(false)
  }
  function rememberStudio(doc: Project) {
    studioMemory.current.set(doc, {
      mode,
      alt,
      edit,
      speed,
      playing,
      time,
      live: liveMode,
      ids: editor.ids,
      selection,
    })
    const snapshot = liveMode && feed.snapshot()
    if (snapshot) transient.current.set(doc, snapshot)
  }
  function change(next: Project, group = false, synced = false, stamp = false) {
    if (!synced && (next.marks !== p.marks || next.instructions !== p.instructions))
      next = { ...next, draft: true }
    if (next.marks.length > 1500) {
      toast(t('Canvas limit reached.', 'ስዕሉ ገደቡ ላይ ደርሷል።'))
      return
    }
    const now = performance.now(),
      coalesce = group && now - timer.current < 480
    timer.current = group ? now : 0
    const previous = { ...p, display: overlay }
    if (stamp) rememberStudio(previous)
    record((h) => ({
      past: coalesce && h.past.length ? h.past : [...h.past.slice(-69), previous],
      future: [],
    }))
    assign(next)
    modify(true)
  }
  function update(next: Setup) {
    if (next.assembly && next.assembly !== (compare && edit ? alt.assembly : p.assembly))
      next = { ...next, assembly: ordered(next.assembly) }
    if (compare && edit) {
      setAlt({ kind: next.kind, p: next.p, rolling: next.rolling, assembly: next.assembly })
    } else
      change(
        {
          ...(next.assembly && p.assembly ? changeAssembly(p, next.assembly) : p),
          kind: next.kind,
          p: next.p,
          rolling: next.rolling,
          assembly: next.assembly,
          explicit: [...new Set([...p.explicit, ...keys.filter((k) => p.p[k] !== next.p[k])])],
        },
        true,
        true,
      )
    if (!liveMode) seek(0)
  }
  function undo(redo = false) {
    const list = redo ? history.future : history.past,
      next = list.at(-1)
    if (!next) return
    const prior = transient.current.get(next)
    const inverse = { ...p, display: overlay }
    const state = studioMemory.current.get(next)
    if (state) rememberStudio(inverse)
    else {
      const runtime = feed.snapshot()
      if (prior && runtime) transient.current.set(inverse, runtime)
    }
    record(
      redo
        ? { past: [...history.past, inverse], future: list.slice(0, -1) }
        : { past: list.slice(0, -1), future: [...history.future, inverse] },
    )
    if (state) {
      seed.current = state.live ? prior : undefined
      setLive(state.live)
      view(state.mode)
      setAlt(state.alt)
      setEdit(state.edit)
      rate(state.speed)
      play(state.playing)
      seek(state.time)
      editor.select(state.ids, false)
      select(state.selection)
    } else if (prior && !compare && (next.assembly || next.sheet?.waters?.length)) {
      seed.current = prior
      setLive(true)
      play(false)
    } else if (!liveMode && p.assembly && next.assembly && frame && time > 0 && !compare) {
      seed.current = { assembly: p.assembly, frame }
      setLive(true)
    } else if (!liveMode) reset()
    assign(
      prior
        ? {
            ...next,
            assembly: next.assembly && { ...next.assembly },
            sheet: next.sheet && { ...next.sheet },
          }
        : next,
    )
    setOverlay(next.display ?? defaultsOverlay)
    modify(true)
    timer.current = 0
    if (
      !state &&
      (next.kind !== p.kind || !!next.assembly !== !!p.assembly || (next.draft && !hasPad))
    ) {
      setAlt(undefined)
      view(next.draft || draw ? 'draw' : 'sim')
    }
  }
  async function persist(doc = p, announce = false) {
    const n = ++alive.current
    savedState('saving')
    try {
      await save(doc)
      if (n === alive.current) {
        savedState('saved')
        if (announce) toast(t('Saved on this device', 'በመሣሪያው ተቀምጧል'))
      }
    } catch {
      if (n === alive.current) {
        savedState('error')
        toast(t('Could not save. Export JSON to keep your work.', 'አልተቀመጠም። JSON ያውጡ።'))
      }
    }
  }
  useEffect(() => {
    if (!dirty || welcome) return
    savedState('saving')
    const id = setTimeout(() => void persist(p), 450)
    const hide = () => {
      if (document.hidden) void save(p).catch(() => {})
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [p, dirty, welcome])
  function enter(next: Project, mode: Mode = 'sim', saveOld = true) {
    toast('')
    if (saveOld && dirty && p.id !== next.id)
      void save(p).catch(() => toast(t('Save failed', 'አልተቀመጠም')))
    alive.current++
    setLive(false)
    hold(false)
    seed.current = undefined
    editor.select([])
    timer.current = 0
    assign(next)
    setOverlay(next.display ?? defaultsOverlay)
    select('')
    modify(next.source !== 'Manual' || next.marks.length > 0 || !!next.instructions)
    savedState('')
    record({ past: [], future: [] })
    view(mode)
    panel('props')
    plot(false)
    setEdit(false)
    setAlt(undefined)
    show(null)
    reset()
    warn('')
    read(undefined)
    expand(window.innerWidth > 900)
    first(false)
  }
  function skip() {
    connect(false)
    enter(experiments(am)[0].project)
    modify(false)
  }
  function cancel() {
    abort.current?.abort()
    abort.current = null
    loading(false)
    warn('')
    if (modal === 'loading') show(null)
  }
  async function toggleEngine(
    on: boolean,
    key?: string,
    changeTo?: Provider,
    model?: string,
    test = false,
    port?: PcPort,
  ) {
    warn('')
    loading(true)
    const ac = new AbortController()
    abort.current = ac
    try {
      prefer(provider)
      revision.current++
      const result =
        on && hosted && !online
          ? await connectPC(port ?? 4317, ac.signal, am)
          : await api(
              on ? (activeAI ? 'change-model' : 'connect') : 'disconnect',
              on && online ? { model, ...(provider === 'club' && !activeAI ? { key } : {}) } : {},
              ac.signal,
              provider,
            )
      if (ac.signal.aborted) return
      setBackend('')
      setChecked(true)
      status(result)
      connect(on)
      if (!on || !activeAI) setPreviewConnection(on && test && online)
      if (changeTo) prefer(changeTo)
      else if (test || (welcome && !on)) return
      else if (welcome) enter(blank(am), 'draw')
      else show(null)
    } catch (e) {
      if (!ac.signal.aborted) warn(messageFor(e, am))
    } finally {
      if (abort.current === ac) {
        loading(false)
        abort.current = null
      }
    }
  }
  function switchMode(m: Mode) {
    if (!liveMode || m === 'compare' || !p.assembly) {
      reset()
      setLive(false)
    }
    if (m === 'compare') editor.select([])
    panel('props')
    if (m === 'draw') plot(false)
    if (m === 'compare') {
      setAlt({ ...s, p: { ...s.p, g: s.p.g === worlds.Moon ? worlds.Earth : worlds.Moon } })
      setEdit(true)
      plot(false)
    } else setEdit(false)
    view(m)
    expand(window.innerWidth > 900)
  }
  async function generate(after: Mode = 'sim', again = false, description?: string) {
    // Re-interpret from the original marks in an isolated proposal. Keep
    // the existing assembly and its edits untouched until the user runs it.
    const input = again
      ? { ...p, draft: true, recognition: undefined }
      : { ...p, instructions: description ?? bar.current?.description() ?? p.instructions }
    if (
      (description || ((!p.assembly || again) && !p.marks.length)) &&
      doublePendulumRequest(input.instructions)
    ) {
      // Starting a mechanism from a populated canvas creates a separate
      // project only after approval. Cancel leaves every existing object intact.
      const separate = !again && !!(p.assembly || p.marks.length || p.sheet?.waters?.length || !p.draft)
      const candidate = separate
        ? { ...blank(am), instructions: input.instructions }
        : { ...input, assembly: undefined }
      try {
        const proposal = assemble(candidate, [], undefined, am)
        destination.current = after
        warn('')
        read(undefined)
        setBuild(proposal)
        show('review')
      } catch {
        toast(t('Check the masses, angles and rod lengths.', 'መጠነ ቁሱን፣ ማዕዘኖቹን እና ርዝመቶቹን ያረጋግጡ።'))
      }
      return
    }
    // Store only the description the user actually submitted. The classic
    // lesson review and geometry review both read this same source text.
    if (!again && input.instructions !== p.instructions) change(input, false, true)
    destination.current = after
    if (
      !p.assembly &&
      !p.marks.length &&
      !input.instructions.trim() &&
      (p.source === 'Manual' || p.draft)
    ) {
      toast(
        ready
          ? t('Draw a sketch or describe an experiment first.', 'መጀመሪያ ይሳሉ ወይም ሙከራውን ይግለጹ።')
          : t('Draw a shape or open an example first.', 'ቅርጽ ይሳሉ ወይም ምሳሌ ይክፈቱ።'),
      )
      return
    }
    reset()
    warn('')
    read(undefined)
    setBuild(undefined)
    setEarly(undefined)
    if (input.assembly && !input.draft) {
      setBuild(assemble(input, [], ready ? p.recognition : undefined, am))
      read(ready ? p.recognition : undefined)
      show('review')
      return
    }
    if (!p.marks.length && !input.instructions.trim()) {
      show('review')
      return
    }
    const ac = new AbortController()
    abort.current = ac
    show('loading')
    progress(t('Reading your sketch', 'ስዕልዎን በማንበብ ላይ'))
    const scans: NonNullable<Build['scans']> = []
    let traced: Awaited<ReturnType<typeof trace>> = []
    let validated: Reading | undefined
    try {
      await new Promise(requestAnimationFrame)
      if (p.marks.some((m) => m.type === 'image'))
        progress(t('Tracing the photo on this device', 'ፎቶውን በዚህ መሣሪያ በመተንተን ላይ'))
      traced = await trace(p.marks, ac.signal, (info) => scans.push(info))
      if (!ready || ac.signal.aborted) return
      setEarly({ ...assemble(input, traced, undefined, am, false, scans), scans })
      await new Promise(requestAnimationFrame)
      const vision = !online || engine.capabilities?.vision === true
      const image = vision && p.marks.length ? pad.current?.capture(true) : undefined
      if (vision && p.marks.length && !image) throw Error('Drawing is still loading. Try again.')
      progress(t('Identifying objects and measurements', 'ቁሶችንና መለኪያዎችን በመለየት ላይ'))
      const result = await api(
        'interpret',
        {
          image,
          vectors: diagramHints(
            p,
            traced,
            scans.flatMap((s) => s.labels ?? []),
          ),
          prompt: input.instructions,
          am,
        },
        ac.signal,
        provider,
        (n) =>
          progress(t('Reading the scene', 'ሙከራውን በማንበብ ላይ') + ' · ' + n + ' ' + t('characters', 'ፊደላት')),
      )
      progress(t('Checking measurements', 'መለኪያዎችን በማረጋገጥ ላይ'))
      validated = reconcile(input, readingSchema.parse(result), am)
      if (!ac.signal.aborted) read(validated)
    } catch (e) {
      if (!ac.signal.aborted) warn(messageFor(e, am))
    } finally {
      if (!ac.signal.aborted) {
        progress(t('Constructing your scene', 'ሙከራውን በመገንባት ላይ'))
        const built = assemble(input, traced, validated, am, online, scans)
        if (built.scene || p.marks.length || input.instructions.trim()) setBuild({ ...built, scans })
        setEarly(undefined)
        abort.current = null
        show('review')
      }
    }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast(t('Fullscreen unavailable in this window.', 'ሙሉ ማያ አይገኝም።'))
    }
  }
  function toggle() {
    if (!liveMode && time >= duration) seek(0)
    play(!playing)
  }
  useEffect(() => {
    if (!playing || computing || liveMode || held || modal || reviewing) return
    let id = 0,
      prev = performance.now(),
      local = time,
      last = 0
    function tick(now: number) {
      local = Math.min(duration, local + Math.min(0.12, Math.max(0, now - prev) / 1000) * speed)
      prev = Math.max(prev, now)
      if (local >= duration) {
        seek(duration)
        play(false)
        return
      }
      if (!prefs.lite || now - last >= 33) {
        seek(local)
        last = now
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, duration, speed, run, run2, prefs.lite, liveMode, held, modal, reviewing])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        welcome ||
        modal ||
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      )
        return
      const k = e.key.toLowerCase()
      if (!hasPad && !compare && editor.id && editor.id !== WORLD) {
        if (k === 'delete' || k === 'backspace') {
          e.preventDefault()
          editor.remove()
          return
        }
        if ((e.metaKey || e.ctrlKey) && ['g', 'd', 'j'].includes(k)) {
          e.preventDefault()
          if (k === 'g') editor.group(e.shiftKey)
          else if (k === 'd') editor.copy()
          else editor.join(e.shiftKey)
          return
        }
      }
      if (e.metaKey || e.ctrlKey) {
        if (k === 'z' || k === 'y') {
          e.preventDefault()
          undo(k === 'y' || e.shiftKey)
        }
        if (k === 's') {
          e.preventDefault()
          void persist(p, true)
        }
        if (k === 'enter' && hasPad) {
          e.preventDefault()
          if (!bar.current?.handle()) void generate()
        }
      } else if (e.code === 'Space' && !hasPad && !(e.target as HTMLElement).closest('button')) {
        e.preventDefault()
        toggle()
      } else if (k === 'escape') expand(false)
      else if (k === '?') show('keys')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function menu(id: Dialog) {
    if (id === 'library' || id === 'saved') {
      if (dirty) await persist()
      if (liveMode) play(false)
      else reset()
    }
    warn('')
    show(id)
  }
  const close = () => {
    if (busy) cancel()
    if (previewConnection && online) {
      forgetConnection(provider)
      setPreviewConnection(false)
      connect(false)
    }
    show(null)
    warn('')
  }
  const manager = useInstaller(engine.model, status)
  const downloading = engine.model && pendingModel(engine.model.phase)
  const connection: ConnectionProps = {
    engine,
    manager,
    provider,
    active: activeAI,
    preview: previewConnection,
    available,
    checking: !checked,
    select: selectAI,
    connect: (model, key, test, port) => void toggleEngine(true, key, undefined, model, test, port),
    backend,
    retry: () => {
      setNetwork(navigator.onLine)
      retry((n) => n + 1)
    },
    done: () => {
      setPreviewConnection(false)
      if (welcome) enter(blank(am), 'draw')
      else {
        show(null)
        warn('')
      }
    },
    disconnect: (changeTo) => void toggleEngine(false, undefined, changeTo),
    busy,
    error: problem,
    cancel,
  }
  if (welcome)
    return (
      <Welcome
        {...connection}
        prefs={prefs}
        set={set}
        skip={skip}
        draw={() => {
          connect(false)
          enter(blank(am), 'draw')
        }}
      />
    )
  const place = (g: number) =>
    t(Object.entries(worlds).find(([, value]) => value === g)?.[0] || 'Custom')
  const title =
    state === 'saving'
      ? t('Saving…', 'እየተቀመጠ ነው…')
      : state === 'saved'
        ? t('Saved')
        : state === 'error'
          ? t('Retry', 'ድገም')
          : t('Save')
  const modes = [
    ['draw', 'Draw', PencilLine],
    ['split', 'Split', Columns2],
    ['sim', 'Simulate', Orbit],
  ] as const
  const tabs = [
    ['props', 'Properties'],
    ['equations', 'Equations'],
    ['tutor', 'Tutor'],
  ] as const
  const calculation = (error: boolean) => (
    <div className={'solver-state ' + (error ? 'error' : '')} role="status">
      {error ? (
        t(
          'Could not solve this scene. Undo or simplify thin or overlapping shapes.',
          'ስዕሉን ያቅልሉ ወይም ወደ ኋላ ይመለሱ።',
        )
      ) : (
        <>
          <LoaderCircle className="spin" />
          {t('Calculating motion…', 'እንቅስቃሴውን በማስላት ላይ…')}
        </>
      )}
    </div>
  )
  const setting = () => void menu('settings')
  return (
    <div className={'studio ' + (open ? 'with-panel' : '')}>
      <nav>
        <Logo />
        <div className="divider" />
        <Button title={t('New drawing')} onClick={() => enter(blank(am), 'draw')} className="new">
          <Plus />
          <span>{t('New', 'አዲስ')}</span>
        </Button>
        <input
          className="name"
          value={p.name}
          maxLength={90}
          aria-label={t('Rename')}
          onChange={(e) => change({ ...p, name: e.target.value }, true)}
          onBlur={() => {
            if (!p.name.trim()) change({ ...p, name: t('Untitled', 'ስም የሌለው') })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        <Button
          className="save"
          aria-label={title + ' (Ctrl+S)'}
          title={t('Save') + ' (Ctrl+S)'}
          onClick={() => persist(p, true)}
        >
          {state === 'saved' ? <Check /> : <Save />}
          <span>{title}</span>
        </Button>
        <div className="undo">
          <Button title={t('Undo')} disabled={!history.past.length} onClick={() => undo()}>
            <Undo2 />
          </Button>
          <Button title={t('Redo')} disabled={!history.future.length} onClick={() => undo(true)}>
            <Redo2 />
          </Button>
        </div>
        <div className="grow" />
        <Button title={t('Examples')} onClick={() => menu('library')}>
          <LibraryBig />
          <span>{t('Examples')}</span>
        </Button>
        <Button title={t('Export')} onClick={() => menu('export')}>
          <Download />
          <span>{t('Export')}</span>
          <ChevronDown className="chev" />
        </Button>
        <div className="divider" />
        <div className="navprefs">
          <Switches prefs={prefs} set={set} />
        </div>
        {ready && (
          <Button
            className="engine-status online"
            title={
              t('AI engines', 'የ AI ሞተሮች') +
              ' · ' +
              aiTitle +
              ' · ' +
              (online ? engine.remoteModel : 'Qwen3.5 · 2B')
            }
            onClick={() => void menu('engines')}
          >
            <i />
            <span>{profiles[provider].short}</span>
          </Button>
        )}
        <Button
          title={t('Settings')}
          onClick={setting}
          className={downloading ? 'downloading-model' : ''}
        >
          {downloading ? <LoaderCircle className="spin" /> : <Settings />}
        </Button>
      </nav>
      <div className="shell">
        <main className="workspace">
          <div className="modebar">
            <div className="seg">
              {modes.map(([id, label, Icon]) => (
                <Button
                  key={id}
                  className={id === mode ? 'chosen' : ''}
                  title={t(label) + ' ' + t('view', 'እይታ')}
                  onClick={() => (id !== 'draw' && hasPad && p.draft ? generate(id) : switchMode(id))}
                >
                  <Icon />
                  <span>{t(label)}</span>
                </Button>
              ))}
            </div>
            <div className="grow" />
            {(hasPad || p.assembly) && !compare && (
              <>
                <Button
                  title={t('Objects & layers', 'ቁሶችና ንብርብሮች')}
                  className={'tree-toggle ' + (editor.id === WORLD ? 'active' : '')}
                  onClick={() => {
                    editor.select(editor.id === WORLD ? [] : [WORLD])
                    expand(true)
                    panel('props')
                  }}
                >
                  <ListTree />
                </Button>
                <Button
                  title={liveMode ? t('Exit live sandbox', 'ቀጥታ ሙከራ ዝጋ') : t('Live sandbox', 'ቀጥታ ሙከራ')}
                  className={'live-toggle ' + (liveMode ? 'engaged' : '')}
                  aria-pressed={liveMode}
                  onClick={liveToggle}
                >
                  <Radio />
                  <span>{t('Live', 'ቀጥታ')}</span>
                </Button>
              </>
            )}
            {(!draw || liveMode) && (
              <Button className="layerbtn" title={t('Overlays')} onClick={() => show('overlays')}>
                <Layers />
              </Button>
            )}
            <Button
              title={t('What if?')}
              className={compare ? 'compare active' : 'compare'}
              onClick={() =>
                hasPad && p.draft ? generate('compare') : switchMode(compare ? 'sim' : 'compare')
              }
            >
              <GitCompareArrows />
              <span>{t('What if?')}</span>
            </Button>
            {hasPad && (
              <Button
                className="primary simulate"
                onClick={() => {
                  if (!bar.current?.handle()) void generate()
                }}
              >
                <ScanLine />
                {t('Simulate')}
              </Button>
            )}
            <Button
              className="togglepanel"
              title={open ? t('Hide inspector', 'ዝጋ') : t('Show inspector', 'ባህሪያት አሳይ')}
              onClick={() => expand(!open)}
            >
              {open ? <PanelRightClose /> : <PanelRightOpen />}
            </Button>
          </div>
          <div className={'surfaces ' + mode} ref={scene}>
            {hasPad && (
              <Suspense fallback={<LoaderCircle className="spin" />}>
                <Drawing
                  key={p.id}
                  ref={pad}
                  marks={p.marks}
                  editor={editor}
                  frame={liveMode ? frame : undefined}
                  grip={grip}
                  hold={hold}
                  overlay={overlay}
                  dark={prefs.dark}
                  lite={prefs.lite}
                  notify={toast}
                />
              </Suspense>
            )}
            {!draw && (
              <div className="simulation">
                <div className="surface-label">
                  <i />
                  {liveMode
                    ? t('Live · ', 'ቀጥታ · ')
                    : p.draft
                      ? t('Previous run · ', 'ያለፈው ሙከራ · ')
                      : ''}
                  {compare
                    ? 'A · ' + place(s.p.g)
                    : p.assembly
                      ? t('Custom scene', 'የራስዎ ሙከራ') + ' · ' + p.assembly.parts.length
                      : t(titles[p.kind])}{' '}
                  <span> {p.p.g} m/s²</span>
                </div>
                {s.assembly ? (
                  <Board
                    a={s.assembly}
                    run={run}
                    time={time}
                    overlay={overlay}
                    selection={selection}
                    live={liveMode}
                    grip={grip}
                    hold={hold}
                    pickExtra={!compare ? (id) => editor.choose(id) : undefined}
                    highlight={compare ? undefined : editor.objects.map((o) => o.id)}
                    select={(id, extend) => {
                      select(id)
                      if (compare) setEdit(false)
                      else {
                        const item = p.assembly?.parts.find((o) => o.id === id)
                        editor.choose(item ? keyOf(item) : id, extend)
                      }
                    }}
                    update={compare && edit ? undefined : (assembly) => update({ ...s, assembly })}
                    shared={compare && common && run2 ? run2 : undefined}
                  />
                ) : (
                  <Scene
                    art={p.art}
                    s={s}
                    shared={compare && common && run2 ? run2 : undefined}
                    run={run!}
                    time={time}
                    overlay={overlay}
                  />
                )}
                {!frame ? (
                  calculation(failed)
                ) : (
                  <div className="readouts">
                    {p.assembly && <strong>{symbol(focus)}</strong>}
                    <span>
                      x <b>{round(frame.b[focus].x)} m</b>
                    </span>
                    <span>
                      y <b>{round(frame.b[focus].y)} m</b>
                    </span>
                    <span>
                      v <b>{round(frame.b[focus].speed)} m/s</b>
                    </span>
                  </div>
                )}
              </div>
            )}
            {compare && (
              <div className="simulation b">
                <div className="surface-label">
                  <i />B · {place(alt.p.g)} <span> {alt.p.g} m/s²</span>
                </div>
                {alt.assembly ? (
                  <Board
                    a={alt.assembly}
                    run={run2}
                    time={time}
                    overlay={overlay}
                    selection={selection}
                    select={(id) => {
                      select(id)
                      setEdit(true)
                    }}
                    update={!edit ? undefined : (assembly) => update({ ...alt, assembly })}
                    shared={common ? run : undefined}
                  />
                ) : (
                  <Scene
                    art={p.art}
                    s={alt}
                    shared={common ? run : undefined}
                    run={run2!}
                    time={time}
                    overlay={overlay}
                    accent
                  />
                )}
                {!run2 ? (
                  calculation(failedB)
                ) : (
                  <div className="readouts">
                    {alt.assembly && <strong>{symbol(focusB)}</strong>}
                    <span>
                      x <b>{round(frameAt(run2, time).b[focusB].x)} m</b>
                    </span>
                    <span>
                      y <b>{round(frameAt(run2, time).b[focusB].y)} m</b>
                    </span>
                    <span>
                      v <b>{round(frameAt(run2, time).b[focusB].speed)} m/s</b>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
          {compare && run && run2 && (
            <Suspense fallback={<LoaderCircle className="spin" />}>
              <Stats s={s} b={alt} r={run} r2={run2} time={time} focus={focus} focusB={focusB} />
            </Suspense>
          )}
          {ready && (
            <CommandBar
              key={p.id}
              speed={speed}
              variant={compare ? alt : undefined}
              ref={bar}
              e={editor}
              ready={ready}
              provider={provider}
              engine={aiTitle}
              frame={(!draw || liveMode) && !computing ? frame : undefined}
              playing={playing}
              pad={hasPad}
              compare={compare}
              modal={!!modal}
              pauseForReview={setReviewing}
              overlay={overlay}
              setting={setting}
              generate={(description) => void generate('sim', false, description)}

              apply={(next, ids, patch) => {
                if (!projectSchema.safeParse(next).success) {
                  toast(t('Could not apply this edit.', 'ለውጡን መተግበር አልተቻለም።'))
                  return
                }
                const controls = patch.playback
                if (patch.comparison) {
                  const base =
                    editor.a && !p.assembly
                      ? { ...withAssembly(p, editor.a), instructions: '', draft: false }
                      : p
                  change({ ...base, display: overlay }, false, true, true)
                  setAlt({ kind: next.kind, p: next.p, rolling: next.rolling, assembly: next.assembly })
                  setEdit(true)
                  setLive(false)
                  view('compare')
                  play(false)
                  seek(0)
                  if (ids[0]) select(ids[0])
                  toast(t('Experiment A is unchanged. Compare it with B.', 'A አልተቀየረም። ከ B ጋር ያወዳድሩ።'))
                  return
                }
                const setMotion = !!(draw && controls && (next.assembly || next.sheet?.waters?.length))
                const promoting =
                  !liveMode &&
                  !controls &&
                  p.assembly &&
                  next.assembly &&
                  frame &&
                  time > 0 &&
                  !draw &&
                  !compare
                if (promoting || setMotion) {
                  if (promoting && p.assembly && frame) seed.current = { assembly: p.assembly, frame }
                  setLive(true)
                } else if (!liveMode && !controls) reset()
                change(next, false, true, !!controls)
                if (controls) {
                  if (controls.speed !== undefined) rate(controls.speed)
                  if (controls.action) {
                    const action = controls.action
                    play(action === 'play')
                    if (action === 'restart' || action === 'step') {
                      if (liveMode || setMotion) afterEdit.current = action
                      else
                        seek(
                          action === 'restart'
                            ? 0
                            : Math.min(duration, (Math.floor(time * hz + 1e-7) + 1) / hz),
                        )
                    } else if (action === 'play' && !liveMode && time >= duration) seek(0)
                    if (draw && !setMotion && !liveMode) view('sim')
                  }
                }
                if (next.display) setOverlay(next.display)
                if (compare) setEdit(false)
                const mapId = (key: string) => {
                  const o =
                    next.assembly?.parts.find((o) => o.id === key) ??
                    next.assembly?.links.find((l) => l.id === key)
                  return o ? keyOf(o) : key
                }
                if (ids.length) editor.select(ids.map(mapId), false)
                const focus = next.assembly?.parts.find((o) => ids.includes(o.id))
                if (focus) select(focus.id)
                toast(t('Changes applied · Ctrl+Z to undo', 'ለውጡ ተተግብሯል · Ctrl+Z ለመመለስ'))
              }}
            />
          )}
          {(!draw || liveMode) && !onlyFluid && graphs && (
            <Suspense fallback={<LoaderCircle className="spin" />}>
              <Graphs
                assembly={p.assembly}
                focus={focus}
                kind={p.kind}
                run={run}
                time={time}
                close={closeGraphs}
                interval={analysisInterval}
              />
            </Suspense>
          )}
          {(!draw || liveMode) && (
            <div className={'playback' + (liveMode ? ' live-playback' : '')}>
              <Button title={t('Restart')} onClick={reset}>
                <RotateCcw />
              </Button>
              <Button
                className="primary play"
                title={playing ? t('Pause') : t('Play')}
                onClick={toggle}
                disabled={liveMode ? computing : !duration}
              >
                {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              </Button>
              <Button
                title={t('Step')}
                disabled={computing}
                onClick={() => {
                  play(false)
                  if (liveMode) feed.advance()
                  else seek(Math.min(duration, (Math.floor(time * hz + 1e-7) + 1) / hz))
                }}
              >
                <StepForward />
              </Button>
              {liveMode && p.assembly && (
                <Button
                  title={t('Grab and throw', 'ያዙ እና ይወርውሩ')}
                  className={grabbing ? 'active' : ''}
                  aria-pressed={grabbing}
                  onClick={() => {
                    if (grabbing) {
                      feed.grip.release()
                      setGrabbing(false)
                    } else {
                      play(true)
                      hold(false)
                      setGrabbing(true)
                      toast(t('Drag a moving body, then release to throw.', 'ተንቀሳቃሽ ቁስ ይዘው ይልቀቁ።'))
                    }
                  }}
                >
                  <Hand />
                </Button>
              )}
              {!compare && (p.assembly || onlyFluid) && (
                <Button
                  title={t('Save current state as start', 'የአሁኑን እንደ መነሻ አስቀምጥ')}
                  disabled={computing}
                  onClick={saveStart}
                >
                  <BookmarkPlus />
                </Button>
              )}
              <select aria-label={t('Speed')} value={speed} onChange={(e) => rate(+e.target.value)}>
                {[0.1, 0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
              <input
                type="range"
                aria-label={t('Time')}
                aria-valuetext={sampleTime.toFixed(3) + t(' seconds', ' ሰከንዶች')}
                disabled={computing}
                min={liveMode ? (run?.frames[0].t ?? 0) : 0}
                max={duration || 1}
                step="any"
                value={Math.min(time, duration)}
                onChange={(e) => {
                  play(false)
                  if (liveMode) feed.seek(+e.target.value)
                  else seek(Math.min(duration, +e.target.value))
                }}
              />
              <code>
                {sampleTime.toFixed(3)}
                {!liveMode && <em> / {duration.toFixed(3)}</em>} s
                {liveMode && <em className="tick-label"> · {t('Live', 'ቀጥታ')}</em>}
              </code>
              <Button
                title={t('Graphs')}
                disabled={onlyFluid}
                aria-label={t('Graphs') + (compare ? ' A' : '')}
                className={graphs ? 'active' : ''}
                onClick={() => plot(!graphs)}
              >
                <ChartNoAxesCombined />
                <span>
                  {t('Graphs')}
                  {compare ? ' A' : ''}
                </span>
              </Button>
              <Button title={t('Fullscreen')} onClick={fullscreen}>
                {full ? <Minimize /> : <Maximize />}
              </Button>
            </div>
          )}
        </main>
        {open && (
          <>
            <button className="scrim" aria-label={t('Close')} onClick={() => expand(false)} />
            <aside>
              <div className="tabs">
                {tabs
                  .filter(([id]) => ready || id !== 'tutor')
                  .map(([id, label]) => (
                    <button key={id} className={tab === id ? 'selected' : ''} onClick={() => panel(id)}>
                      {t(label)}
                    </button>
                  ))}
                <Button title={t('Close')} onClick={() => expand(false)}>
                  <X />
                </Button>
              </div>
              <div
                className="aside-inner"
                tabIndex={0}
                role="region"
                aria-label={t('Inspector', 'የሙከራ ባህሪያት')}
              >
                {tab === 'props' && !compare && (hasPad || p.assembly) && (
                  <SkillSwitch
                    advanced={!!prefs.advanced}
                    set={(advanced) => {
                      set({ ...prefs, advanced })
                    }}
                  />
                )}
                {tab === 'props' &&
                  (compare ? (
                    <div className="inspector">
                      <div className="heading">
                        <GitCompareArrows />
                        {t('What if?')}
                      </div>
                      <div className="seg small">
                        <Button className={!edit ? 'chosen' : ''} onClick={() => setEdit(false)}>
                          A · {t('Original', 'ዋና')}
                        </Button>
                        <Button className={edit ? 'chosen' : ''} onClick={() => setEdit(true)}>
                          B · {t('Variant', 'ተለዋጭ')}
                        </Button>
                      </div>
                      <Toggle
                        label={t('Match spatial scales', 'ተመሳሳይ የርቀት ልኬት')}
                        value={common}
                        onChange={shareScale}
                      />
                      <p>
                        {t(
                          s.assembly
                            ? 'Both scenes share a clock. Motion readings follow the selected body. Energy covers all bodies.'
                            : 'Both versions share a clock. Distance and peak height cover the full run. Speed and energy follow the playhead.',
                          'ሁለቱም አንድ ጊዜ ይጠቀማሉ። ርቀትና ከፍታ ሙሉውን ሙከራ ያሳያሉ።',
                        )}
                      </p>
                      {(edit ? alt : s).assembly ? (
                        <BodyControls
                          key={String(edit)}
                          s={edit ? alt : s}
                          update={update}
                          selection={selection}
                          select={select}
                        />
                      ) : (
                        <Properties key={String(edit)} s={edit ? alt : s} update={update} />
                      )}
                      <Button
                        className="secondary big"
                        onClick={() => {
                          enter(
                            {
                              ...p,
                              ...alt,
                              id: crypto.randomUUID(),
                              name: p.name.slice(0, 82) + ' · B',
                            },
                            'sim',
                          )
                        }}
                      >
                        <Save />
                        {t('Keep B as a new project', 'B እንደ አዲስ አስቀምጥ')}
                      </Button>
                    </div>
                  ) : editor.id || liveMode || (prefs.advanced && (hasPad || p.assembly)) ? (
                    <Suspense
                      fallback={
                        <div className="inspector" role="status">
                          {t('Loading tools…', 'መሣሪያዎች እየተከፈቱ ነው…')}
                        </div>
                      }
                    >
                      <Sandbox
                        e={editor}
                        pad={hasPad}
                        advanced={!!prefs.advanced}
                        frame={liveMode || !draw ? frame : undefined}
                        overlay={overlay}
                        setOverlay={setOverlay}
                      />
                    </Suspense>
                  ) : draw ? (
                    <div className="inspector sketch-help">
                      {p.assembly && !p.draft && (p.marks.length > 0 || !!p.instructions.trim()) && (
                        <div className="reread">
                          <strong>{t('Original sketch', 'የመጀመሪያው ስዕል')}</strong>
                          <p>
                            {t(
                              'Simulate keeps your setup. Review a new reading before replacing it.',
                              'አስመስል ነባሩን ሙከራ ይከፍታል። ከመቀየርዎ በፊት አዲሱን ይመልከቱ።',
                            )}
                          </p>
                          <Button className="secondary big" onClick={() => generate('sim', true)}>
                            <ScanLine />
                            {ready
                              ? t('Analyze again', 'እንደገና መርምር')
                              : t('Trace again', 'ቅርጾቹን እንደገና ለይ')}
                            <span>{ready ? aiTitle : t('Offline', 'ከመስመር ውጭ')}</span>
                          </Button>
                        </div>
                      )}
                      {p.marks.length ? (
                        <SketchReadout p={p} />
                      ) : (
                        <>
                          <div className="heading">
                            <PencilLine />
                            {t('Drawing guide', 'የስዕል መመሪያ')}
                          </div>
                          <h3>{t('Start with a shape', 'በቅርጽ ይጀምሩ')}</h3>
                          <p>
                            {t(
                              'Draw closed shapes for moving bodies, lines for rails and triangles for ramps. Connect them with ropes or springs.',
                              'ተዳፋትና ኳስ ይሳሉ። መጠነ ቁስና ማዕዘን ጨምረው አስመስል ይጫኑ።',
                            )}
                          </p>
                          {ready && (
                            <button
                              className="sketch-demo"
                              onClick={() =>
                                change({
                                  ...p,
                                  instructions: t(
                                    'A 5 kg ball rolling down a 30 degree ramp, friction 0.12',
                                    'በ 30 ዲግሪ ተዳፋት ላይ የሚንሸራተት 5 ኪግ ኳስ፣ μ = 0.12',
                                  ),
                                })
                              }
                            >
                              <svg viewBox="0 0 240 125">
                                <path
                                  d="M33 35Q31 75 34 106L202 105 33 35"
                                  stroke="currentColor"
                                  fill="none"
                                  strokeWidth="2.5"
                                  strokeLinejoin="round"
                                />
                                <circle
                                  cx="80"
                                  cy="38"
                                  r="16"
                                  stroke="var(--accent)"
                                  strokeWidth="2.5"
                                  fill="none"
                                />
                                <path
                                  d="M79 40v39l-5-8m5 8 6-8"
                                  stroke="var(--teal)"
                                  fill="none"
                                  strokeWidth="2"
                                />
                                <text x="105" y="37" fill="var(--accent)">
                                  5 kg
                                </text>
                                <text x="130" y="99" fill="currentColor">
                                  30°
                                </text>
                              </svg>
                              <span>
                                <TriangleRight />
                                {t('Use this description', 'ይህን መግለጫ ተጠቀም')}
                              </span>
                            </button>
                          )}
                          <Button
                            className="secondary big sketch-example"
                            onClick={() => {
                              const ink = importProject(cascade)
                              enter({ ...ink, name: t('Marble cascade', 'ተንከባላይ ኳሶች') }, 'draw')
                            }}
                          >
                            <Shapes />
                            {t('Open marble sketch', 'የኳሶችን ስዕል ክፈት')}
                          </Button>
                        </>
                      )}
                      <p>
                        {ready ? (
                          online ? (
                            <Privacy provider={provider} />
                          ) : (
                            t(
                              'Local AI reads a snapshot, drawing labels and your description on this computer.',
                              'የኮምፒውተሩ AI ምስሉንና ጽሑፉን ያነባል።',
                            )
                          )
                        ) : (
                          t(
                            'Trace photos and check handwritten measurements on this device.',
                            'ፎቶዎችን ይቃኙና በእጅ የተጻፉ ልኬቶችን ያረጋግጡ።',
                          )
                        )}
                      </p>
                      <Button className="secondary big" onClick={() => menu('library')}>
                        <BookOpen />
                        {t('Examples')}
                      </Button>
                      <Button className="big" onClick={() => menu('keys')}>
                        <Keyboard />
                        {t('Keyboard shortcuts', 'አቋራጭ ቁልፎች')}
                      </Button>
                    </div>
                  ) : p.assembly ? (
                    <div className="inspector">
                      <BodyControls
                        s={s}
                        selection={selection}
                        select={select}
                        update={update}
                        overlay={overlay}
                        setOverlay={setOverlay}
                        note={p.note}
                      />
                    </div>
                  ) : (
                    <Inspector
                      p={p}
                      update={update}
                      overlay={overlay}
                      setOverlay={setOverlay}
                      changeKind={(k) => {
                        change(switchKind(p, k))
                        reset()
                      }}
                    />
                  ))}
                {p.draft && draw && tab !== 'props' && (
                  <div className="inspector">
                    <p>{t('Review your drawing to see the equations.', 'ቀመሮቹን ለማየት ስዕልዎን ይገምግሙ።')}</p>
                    <Button className="primary big" onClick={() => generate()}>
                      {t('Simulate')}
                    </Button>
                  </div>
                )}
                {computing && tab !== 'props' && !(p.draft && draw) && calculation(failed || failedB)}
                {!(p.draft && draw) && !computing && frame && tab === 'equations' && (
                  <Suspense fallback={<LoaderCircle className="spin" />}>
                    <Equations s={s} frame={frame} focus={focus} interval={analysisInterval} />
                  </Suspense>
                )}
                {ready && !(p.draft && draw) && tab === 'tutor' && (
                  <Suspense fallback={<LoaderCircle className="spin" />}>
                    <Tutor
                      bar={bar}
                      ids={editor.ids}
                      key={
                        p.id + p.kind + String(!!p.assembly) + provider + String(ready) + String(focus)
                      }
                      s={s}
                      b={compare ? alt : undefined}
                      live={liveMode ? frame : undefined}
                      time={time}
                      ready={ready}
                      provider={provider}
                      computing={computing}
                      focus={focus}
                      settings={setting}
                      apply={(next) => {
                        setEdit(false)
                        change(
                          {
                            ...(next.assembly ? changeAssembly(p, next.assembly) : p),
                            p: next.p,
                            assembly: next.assembly,
                          },
                          false,
                          true,
                        )
                        if (!liveMode) reset()
                      }}
                    />
                  </Suspense>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
      {modal === 'review' && (
        <BuildReview
          build={build}
          p={p}
          problem={problem}
          reading={reading}
          close={close}
          accept={(next, bodyId) => {
            if (next.id !== p.id) {
              enter(next, destination.current)
              select(bodyId ?? '')
              play(true)
              return
            }
            change(next, false, true)
            editor.select([])
            setLive(false)
            select(bodyId ?? '')
            show(null)
            switchMode(destination.current)
            if (destination.current === 'compare')
              setAlt({
                kind: next.kind,
                rolling: next.rolling,
                assembly: next.assembly,
                p: { ...next.p, g: next.p.g === worlds.Moon ? worlds.Earth : worlds.Moon },
              })
            play(true)
          }}
        />
      )}
      {modal === 'loading' && (
        <Modal title={ready ? aiTitle : t('Simulate')} onClose={cancel}>
          {early?.scene?.assembly && (
            <div className="preview analyzing">
              <Board a={early.scene.assembly} mini />
            </div>
          )}
          <div className="loading" role="status">
            <LoaderCircle className="spin" />
            {stage}
          </div>
          <p>
            {ready && online
              ? t('Checking the sketch online. You can cancel this request.', 'ስዕሉ በመስመር ላይ እየተመረመረ ነው።')
              : t(
                  'Processing on this computer. Detailed sketches can take a minute.',
                  'ሂደቱ በዚህ ኮምፒውተር ላይ ነው።',
                )}
          </p>
          {early?.scene && (
            <Button
              className="primary big"
              onClick={() => {
                abort.current?.abort()
                abort.current = null
                setBuild(early)
                setEarly(undefined)
                read(undefined)
                warn('')
                show('review')
              }}
            >
              <Shapes />
              {t('Review now without AI', 'ያለ AI አሁን ይገምግሙ')}
            </Button>
          )}
          <Button className="secondary big" onClick={cancel}>
            {t('Cancel')}
          </Button>
        </Modal>
      )}
      {(modal === 'library' || modal === 'saved') && (
        <Library
          lite={prefs.lite}
          initial={modal === 'saved'}
          close={close}
          open={(q) => enter(q, q.draft ? 'draw' : 'sim')}
          current={p}
          onChange={(q) => {
            if (q) assign(q)
            else enter(blank(am), 'draw', false)
          }}
        />
      )}
      {modal === 'overlays' && (
        <Modal title={t('Overlays')} onClose={close}>
          <DisplayOptions overlay={overlay} set={setOverlay} />
        </Modal>
      )}
      {modal === 'engines' && (
        <Modal title={t('AI engines', 'የ AI ሞተሮች')} onClose={close}>
          <Connection {...connection} />
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title={t('Settings')} onClose={close}>
          <div className="row">
            <strong>
              {t('Language')} · {t('Theme')}
            </strong>
            <div className="flex">
              <Switches prefs={prefs} set={set} />
            </div>
          </div>
          <Toggle
            label={t('Low-bandwidth mode', 'አነስተኛ ዳታ ሁነታ')}
            value={prefs.lite}
            onChange={(lite) => set({ ...prefs, lite })}
          />
          <p>
            {t(
              'Smaller images, fewer animations and 30 fps playback.',
              'ትናንሽ ምስሎች፣ አነስተኛ እንቅስቃሴ፣ በሰከንድ 30 ምስሎች።',
            )}
          </p>
          <Connection {...connection} />
          <Button className="big secondary" onClick={() => menu('saved')}>
            <FolderOpen />
            {t('Saved')}
          </Button>
          <Button className="big" onClick={() => show('keys')}>
            <Keyboard />
            {t('Keyboard shortcuts', 'አቋራጭ ቁልፎች')}
          </Button>
        </Modal>
      )}
      {modal === 'keys' && (
        <Modal title={t('Keyboard shortcuts', 'አቋራጭ ቁልፎች')} onClose={close}>
          {[
            ['Ctrl + S', t('Save')],
            ['Ctrl + Z / Y', t('Undo') + ' / ' + t('Redo')],
            ['Ctrl + Enter', t('Simulate')],
            ...(ready ? [['Ctrl + K', t('Focus command bar', 'የትእዛዝ ሳጥን ክፈት')]] : []),
            ['Shift + click', t('Select several', 'ብዙ ምረጥ')],
            ['Ctrl + A', t('Select all', 'ሁሉን ምረጥ')],
            ['Ctrl + G / ⇧G', t('Group / Ungroup', 'ሰብስብ / ለያይ')],
            ['Ctrl + J / ⇧J', t('Join / Separate', 'አገናኝ / ለያይ')],
            ['Space', t('Play') + ' / ' + t('Pause')],
            ['V · P · E', t('Select') + ' · ' + t('Pencil') + ' · ' + t('Eraser')],
            [
              'L · R · C · G',
              t('Line') + ' · ' + t('Rectangle') + ' · ' + t('Circle') + ' · ' + t('Triangle'),
            ],
            ['A · S · O · T', t('Arrow') + ' · ' + t('Spring') + ' · ' + t('Rope') + ' · ' + t('Text')],
            ['H · I', t('Pan') + ' · ' + t('Upload image')],
            ['Ctrl + D', t('Duplicate')],
            ['+ / − / 0', t('Zoom or fit', 'አጉላ ወይም አስተካክል')],
          ].map(([key, name]) => (
            <div className="row shortcut" key={key}>
              <code>{key}</code>
              <span>{name}</span>
            </div>
          ))}
        </Modal>
      )}
      {modal === 'export' && (
        <Modal title={t('Export')} onClose={close}>
          <p>
            {t(
              'Project files include the original drawing, imported images and experiment settings.',
              'ፋይሎቹ ስዕሉን፣ ፎቶዎችንና ቅንብሮችን ይይዛሉ።',
            )}
          </p>
          <Button
            className="secondary big"
            onClick={() => {
              try {
                download(
                  new Blob([exportProject(projectSchema.parse(p))], { type: 'application/json' }),
                  p.name + '.json',
                )
                close()
              } catch {
                warn('Could not validate the project.')
              }
            }}
          >
            <FileJson />
            {t('Experiment', 'ሙከራ')} · JSON
          </Button>
          {(!draw || liveMode) && !onlyFluid && run && (
            <>
              <Button
                className="secondary big"
                onClick={() => {
                  download(csv(run), p.name + '.csv')
                  close()
                }}
              >
                <Table2 />
                {t('Measurements')} {compare ? 'A ' : ''}· CSV
              </Button>
              {compare && run2 && (
                <Button
                  className="secondary big"
                  onClick={() => {
                    download(csv(run2), p.name + ' B.csv')
                    close()
                  }}
                >
                  <Table2 />
                  {t('Measurements')} B · CSV
                </Button>
              )}
              <Button
                className="secondary big"
                onClick={async () => {
                  try {
                    await screenshot(scene.current!, p.name, pad.current?.capture())
                    close()
                  } catch {
                    warn('Could not capture simulation.')
                  }
                }}
              >
                <ImageDown />
                {t('Simulation', 'ማስመሰያ')} · PNG
              </Button>
            </>
          )}
          {hasPad && (
            <Button
              className="secondary big"
              disabled={!p.marks.length}
              onClick={() => {
                const url = pad.current?.capture()
                if (url) downloadPNG(url, p.name + ' sketch')
                close()
              }}
            >
              <ImagePlus />
              {t('Sketch')} · PNG
            </Button>
          )}
          {problem && <p className="error">{problem}</p>}
        </Modal>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  )
}
