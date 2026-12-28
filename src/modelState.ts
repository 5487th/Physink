// No URLs, paths, headers or authorization tokens cross this interface.
export type ModelPhase =
  | 'missing'
  | 'ready'
  | 'checking'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installing'
  | 'testing'
  | 'error'
  | 'removing'
  | 'pausing'
  | 'cancelling'
export type ModelAction = 'start' | 'resume' | 'pause' | 'cancel' | 'repair' | 'remove'
export type ModelError =
  | 'space'
  | 'network'
  | 'blocked'
  | 'integrity'
  | 'storage'
  | 'incompatible'
  | 'inuse'
  | 'unsafe'
  | 'incomplete'
export type ModelFile = 'weights' | 'projector' | 'runtime'
export type ModelState = {
  phase: ModelPhase
  inference?: 'passed' | 'failed'
  warmed?: boolean
  operation?: 'install' | 'repair' | 'remove'
  file?: ModelFile
  error?: ModelError
  compatible: boolean
  installed: boolean
  hasFiles: boolean
  remainingDisk: number | null
  ram: number
  diskNeeded: number
  fullSize: number
  installSize: number
  total: number
  received: number
  speed: number
  eta: number | null
  checked: number
  checking: number
  preserved: boolean
}
export const pendingModel = (phase: ModelPhase) =>
  !['missing', 'ready', 'paused', 'error'].includes(phase)
