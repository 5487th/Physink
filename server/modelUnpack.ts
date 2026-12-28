// Extraction runs away from the web server event loop. The only entries
// materialized are exact, checksum-pinned names in this release's allowlist.
import { parentPort, workerData } from 'node:worker_threads'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import type { FilePin } from './modelPins.ts'
import { safeFile } from './modelIO.ts'

if (!parentPort) throw Error('Worker only')
const { root, archive, files, expected } = workerData as {
  root: string
  archive: string
  files: FilePin[]
  expected: string
}
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
try {
  const raw = readFileSync(safeFile(root, archive))
  if (hash(raw) !== expected) throw Error('integrity')
  const names = files.map((pin) => pin.file.split('/').at(-1)!)
  const unpacked = unzipSync(raw, {
    filter: (f) => {
      const index = names.indexOf(f.name)
      return index !== -1 && f.originalSize === files[index].size
    },
  })
  files.forEach((pin, i) => {
    const data = unpacked[names[i]]
    if (!data || data.length !== pin.size || hash(data) !== pin.sha) throw Error('integrity')
    writeFileSync(safeFile(root, '.physink-install/' + pin.sha + '.new', true), data, { flag: 'wx' })
  })
  parentPort.postMessage('ok')
} catch (error) {
  parentPort.postMessage(
    error instanceof Error && error.message === 'integrity' ? 'integrity' : 'storage',
  )
}
