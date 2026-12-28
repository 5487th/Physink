import { realpathSync, renameSync, statfsSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { totalmem } from 'node:os'
import { Worker } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { components, extras, type ComponentPin, type FilePin } from './modelPins.ts'
import { digest, fileInfo, InstallFault, safeFile, transfer } from './modelIO.ts'
import {
  pendingModel,
  type ModelAction,
  type ModelPhase,
  type ModelState,
  type ModelError,
  type ModelFile,
} from '../src/modelState.ts'

const part = (item: ComponentPin) => '.physink-install/' + item.sha + '.part'
const staged = (pin: FilePin) => '.physink-install/' + pin.sha + '.new'
const sum = (list: { size: number }[]) => list.reduce((n, f) => n + f.size, 0)
const tag = (e: unknown): ModelError =>
  e instanceof InstallFault
    ? e.tag
    : e instanceof Error && 'code' in e && e.code === 'ENOSPC'
      ? 'space'
      : 'storage'
function unpack(root: string, archive: string, files: FilePin[], expected: string) {
  return new Promise<void>((resolve, reject) => {
    const task = new Worker(new URL('./modelUnpack.ts', import.meta.url), {
      workerData: { root, archive, files, expected },
      execArgv: [],
    })
    task.once('message', (status: string) =>
      status === 'ok'
        ? resolve()
        : reject(new InstallFault(status === 'integrity' ? 'integrity' : 'storage')),
    )
    task.once('error', () => reject(new InstallFault('storage')))
    task.once('exit', () => reject(new InstallFault('storage')))
  })
}
type Settings = {
  root: string
  list: ComponentPin[]
  optional: FilePin[]
  request: typeof fetch
}
type Progress = {
  operation?: 'install' | 'repair' | 'remove'
  phase: ModelPhase
  error?: ModelError
  file?: ModelFile
  total: number
  received: number
  speed: number
  checked: number
  checking: number
}
const initial = (phase: ModelPhase): Progress => ({
  phase,
  total: 0,
  received: 0,
  speed: 0,
  checked: 0,
  checking: 0,
})

// The HTTP layer can request only one of six actions. Test fixtures inject
// different files at construction in their own process, never via HTTP.
export class ModelInstaller {
  private settings: Settings
  private root: string
  private pins: FilePin[]
  private progress: Progress = initial('missing')
  private job?: Promise<void>
  private abort?: AbortController
  private stopAs?: 'pause' | 'cancel'
  private preserved = false
  private invalid = new Set<string>()
  private verified = new Map<string, string>()
  constructor(settings: Settings) {
    this.settings = settings
    this.root = realpathSync(settings.root)
    this.pins = settings.list.flatMap((item) => item.files)
    // Detection reads metadata only. Never start or resume a transfer here.
    try {
      if (this.settings.list.some((item) => this.bytes(part(item)) >= 0)) {
        this.progress.phase = 'paused'
        this.progress.total = sum(this.settings.list.filter((c) => this.needed(c)))
        this.progress.received = this.settings.list
          .filter((c) => this.needed(c))
          .reduce((n, c) => n + Math.min(c.size, Math.max(0, this.bytes(part(c)))), 0)
      }
    } catch (e) {
      this.progress = { ...initial('error'), error: tag(e) }
    }
  }
  private path(key: string, create = false) {
    return safeFile(this.root, key, create)
  }
  private bytes(key: string) {
    return fileInfo(this.path(key))?.size ?? -1
  }
  private removeFile(key: string) {
    const path = this.path(key)
    if (fileInfo(path)) unlinkSync(path)
  }
  private required(file: FilePin) {
    return this.invalid.has(file.file) || this.bytes(file.file) !== file.size
  }
  private needed(item: ComponentPin) {
    return item.files.some((pin) => this.required(pin))
  }
  private space() {
    try {
      const { bsize, bavail } = statfsSync(this.root)
      return bsize * bavail
    } catch {
      return null
    }
  }
  private diskNeeded(items: ComponentPin[]) {
    return (
      items.reduce(
        (n, c) =>
          n +
          Math.max(0, c.size - Math.max(0, this.bytes(part(c)))) +
          (c.role === 'runtime' ? sum(c.files) : 0),
        0,
      ) + (items.length ? 64 * 1024 ** 2 : 0)
    )
  }
  private compatible() {
    return process.platform === 'win32' && process.arch === 'x64'
  }
  available() {
    if (this.running() || !this.compatible()) return false
    try {
      return this.pins.every((pin) => !this.required(pin))
    } catch {
      return false
    }
  }
  running() {
    return !!this.job || pendingModel(this.progress.phase)
  }
  state(): ModelState {
    const ready = this.available()
    let now = { ...this.progress },
      need = 0,
      hasFiles = ready
    try {
      const missing = this.settings.list.filter((c) => this.needed(c))
      need = this.diskNeeded(missing)
      if (!hasFiles) hasFiles = this.pins.some((f) => this.bytes(f.file) >= 0)
      if (['missing', 'ready'].includes(now.phase))
        now = { ...initial(ready ? 'ready' : 'missing'), total: sum(missing) }
    } catch (e) {
      now = { ...initial('error'), error: tag(e) }
    }
    const speed = now.phase === 'downloading' ? Math.round(now.speed) : 0
    return {
      ...now,
      installed: ready,
      hasFiles,
      compatible: this.compatible(),
      diskNeeded: need,
      remainingDisk: this.space(),
      ram: totalmem(),
      fullSize: sum(this.settings.list),
      installSize: sum(this.pins),
      speed,
      eta: speed > 0 ? Math.max(0, Math.ceil((now.total - now.received) / speed)) : null,
      preserved: this.preserved,
    }
  }
  private async matches(pin: FilePin, signal: AbortSignal, force = false) {
    const path = this.path(pin.file),
      stat = fileInfo(path)
    if (stat?.size !== pin.size) return false
    const signature = [stat.dev, stat.ino, stat.ctimeMs, stat.mtimeMs, stat.size].join('-')
    if (!force && this.verified.get(pin.file) === signature) return true
    const actual = await digest(path, signal, (bytes) => (this.progress.checked = bytes))
    if (actual !== pin.sha) {
      this.invalid.add(pin.file)
      this.verified.delete(pin.file)
      return false
    }
    this.verified.set(pin.file, signature)
    this.invalid.delete(pin.file)
    return true
  }
  async validateBeforeUse(signal: AbortSignal, runtimePaths?: string[]) {
    if (!this.available()) return false
    if (
      runtimePaths?.some(
        (path) => !this.pins.some((pin) => resolve(this.root, pin.file) === resolve(path)),
      )
    )
      return false
    for (const file of this.pins) if (!(await this.matches(file, signal))) return false
    return true
  }
  private cleanStage() {
    for (const item of this.settings.list) {
      this.removeFile(part(item))
      if (item.role === 'runtime') for (const pin of item.files) this.removeFile(staged(pin))
    }
  }
  private async remove(signal: AbortSignal) {
    this.preserved = false
    this.cleanStage()
    const accepted: FilePin[] = []
    for (const pin of [...this.pins, ...this.settings.optional]) {
      if (this.bytes(pin.file) < 0) continue
      this.progress.file =
        this.settings.list.find((item) => item.files.some((f) => f.file === pin.file))?.role ?? 'runtime'
      this.progress.checking = pin.size
      this.progress.checked = 0
      if (await this.matches(pin, signal, true)) accepted.push(pin)
      else this.preserved = true
    }
    // Remove only publisher-verified files. User experiments, modified files,
    // unrelated runtime tools and even the containing directories survive.
    for (const pin of accepted) {
      if (await this.matches(pin, signal)) this.removeFile(pin.file)
      this.verified.delete(pin.file)
    }
    this.progress = initial('missing')
  }
  private async obtain(item: ComponentPin, signal: AbortSignal, base: number) {
    const key = part(item),
      file = this.path(key, true)
    let offset = this.bytes(key)
    if (offset > item.size) {
      this.removeFile(key)
      offset = 0
    }
    if (offset < item.size) {
      const started = performance.now()
      let first = Math.max(0, offset)
      let at = started,
        last = first
      this.progress.phase = 'downloading'
      this.progress.speed = 0
      this.progress.checked = 0
      this.progress.checking = 0
      await transfer(
        item,
        file,
        first,
        signal,
        (received) => {
          this.progress.received = base + received
          const now = performance.now()
          if (received < first) {
            first = 0
            last = 0
          }
          if (now - at >= 350) {
            const rate = ((received - last) * 1000) / (now - at)
            const old = this.progress.speed
            this.progress.speed = old ? 0.72 * old + 0.28 * rate : rate
            last = received
            at = now
          }
        },
        this.settings.request,
      )
    }
    this.progress.received = base + item.size
    this.progress.phase = 'verifying'
    this.progress.checking = item.size
    this.progress.checked = 0
    if ((await digest(file, signal, (bytes) => (this.progress.checked = bytes))) !== item.sha) {
      this.removeFile(key)
      this.progress.received = base
      throw new InstallFault('integrity')
    }
    return key
  }
  private publish(changes: { from: string; pin: FilePin }[]) {
    const rollback: { from: string; to: string }[] = []
    const session = randomUUID()
    try {
      for (const { from, pin } of changes) {
        const source = this.path(from),
          target = this.path(pin.file, true)
        if (fileInfo(target)) {
          // The user may have a locally customized or damaged file. Keep
          // that exact copy in the project instead of destroying it.
          const keep = this.path('.physink-preserved/' + session + '/' + pin.file, true)
          renameSync(target, keep)
          rollback.push({ from: keep, to: target })
          this.preserved = true
        }
        renameSync(source, target)
        rollback.push({ from: target, to: source })
      }
    } catch (e) {
      for (const r of rollback.reverse()) {
        if (fileInfo(r.from) && !fileInfo(r.to)) renameSync(r.from, r.to)
      }
      throw e
    }
    for (const { pin } of changes) {
      this.verified.delete(pin.file)
      this.invalid.delete(pin.file)
    }
  }
  private async install(signal: AbortSignal, repair: boolean) {
    if (!this.compatible()) throw new InstallFault('incompatible')
    this.preserved = false
    const todo: { item: ComponentPin; missing: FilePin[]; cached?: string }[] = []
    for (const item of this.settings.list) {
      this.progress.file = item.role
      const missing: FilePin[] = []
      for (const pin of item.files) {
        this.progress.checking = pin.size
        this.progress.checked = 0
        if (!(await this.matches(pin, signal, repair))) missing.push(pin)
      }
      if (!missing.length) continue
      let cached: string | undefined
      if (item.role === 'runtime') {
        const local = this.settings.optional.find((p) => p.sha === item.sha)
        if (local && (await this.matches(local, signal))) cached = local.file
      }
      todo.push({ item, missing, cached })
    }
    const need = todo.filter((t) => !t.cached).map((t) => t.item)
    this.progress.total = sum(need)
    this.progress.received = need.reduce(
      (n, c) => n + Math.min(c.size, Math.max(0, this.bytes(part(c)))),
      0,
    )
    const disk = this.space()
    if (disk === null && todo.length) throw new InstallFault('storage')
    if (disk !== null && disk < this.diskNeeded(todo.map((t) => t.item))) throw new InstallFault('space')
    const changes: { from: string; pin: FilePin }[] = []
    let received = 0
    // The total includes all transferable components. Existing partial files
    // on later components continue to count while the first one resumes.
    let storedLater = this.progress.received
    for (const { item, missing, cached } of todo) {
      signal.throwIfAborted()
      this.progress.file = item.role
      if (!cached) storedLater -= Math.min(item.size, Math.max(0, this.bytes(part(item))))
      const from = cached ?? (await this.obtain(item, signal, received + storedLater))
      if (!cached) received += item.size
      if (item.role === 'runtime') {
        this.progress.phase = 'verifying'
        this.progress.checked = 0
        this.progress.checking = 0
        for (const pin of missing) this.removeFile(staged(pin))
        await unpack(this.root, from, missing, item.sha)
        for (const pin of missing) changes.push({ from: staged(pin), pin })
      } else changes.push({ from, pin: missing[0] })
    }
    signal.throwIfAborted()
    this.progress.phase = 'installing'
    this.publish(changes)
    this.cleanStage()
    this.progress = initial('ready')
  }
  execute(action: ModelAction) {
    const phase = this.progress.phase
    if (action === 'pause' || action === 'cancel') {
      if (this.job && ['checking', 'downloading', 'verifying', 'pausing'].includes(phase)) {
        this.stopAs = action
        this.progress.phase = action === 'pause' ? 'pausing' : 'cancelling'
        this.abort?.abort()
      } else if (!this.job && action === 'cancel' && ['paused', 'error'].includes(phase)) {
        try {
          this.cleanStage()
          this.progress = initial('missing')
        } catch (e) {
          this.progress = { ...initial('error'), error: tag(e) }
        }
      } else throw new InstallFault('inuse')
      return this.state()
    }
    if (this.running() || (action === 'resume' && !['paused', 'error'].includes(phase)))
      throw new InstallFault('inuse')
    this.stopAs = undefined
    this.abort = new AbortController()
    const signal = this.abort.signal
    this.progress = {
      ...initial(action === 'remove' ? 'removing' : 'checking'),
      operation: action === 'remove' ? 'remove' : action === 'repair' ? 'repair' : 'install',
    }
    this.job = Promise.resolve()
      .then(() =>
        action === 'remove' ? this.remove(signal) : this.install(signal, action === 'repair'),
      )
      .catch((err: unknown) => {
        if (this.stopAs === 'cancel') {
          try {
            this.cleanStage()
            this.progress = initial('missing')
          } catch (e) {
            this.progress = { ...initial('error'), error: tag(e) }
          }
        } else if (this.stopAs === 'pause') {
          try {
            this.progress.phase = 'paused'
            const missing = this.settings.list.filter((c) => this.needed(c))
            this.progress.total = sum(missing)
            this.progress.received = missing.reduce(
              (n, c) => n + Math.min(c.size, Math.max(0, this.bytes(part(c)))),
              0,
            )
          } catch (e) {
            this.progress = { ...initial('error'), error: tag(e) }
          }
        } else {
          this.progress.phase = 'error'
          this.progress.error = tag(err)
        }
      })
      .finally(() => {
        this.abort = undefined
        this.job = undefined
        this.stopAs = undefined
      })
    return this.state()
  }
  settled() {
    return this.job ?? Promise.resolve()
  }
}

export const installer = new ModelInstaller({
  root: fileURLToPath(new URL('..', import.meta.url)),
  list: components,
  optional: extras,
  request: (input, init) => fetch(input, init),
})
