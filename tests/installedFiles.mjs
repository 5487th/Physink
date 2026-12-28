// Offline, full-size end-to-end install test. All source files are opened
// read-only. The manager publishes only to a newly-created, isolated QA copy.
import assert from 'node:assert/strict'
import {
  createReadStream,
  mkdirSync,
  statfsSync,
  mkdtempSync,
  realpathSync,
  readdirSync,
  statSync,
  rmSync,
  existsSync,
} from 'node:fs'
import { Readable } from 'node:stream'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { components } from '../server/modelPins.ts'
import { ModelInstaller } from '../server/installer.ts'
import { safeFile } from '../server/modelIO.ts'

const source = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
const paths = components.map((c) =>
  safeFile(source, c.role === 'runtime' ? 'tools/llama.zip' : c.files[0].file),
)
const stats = () =>
  paths.map((file) => {
    const { mtimeMs, size, ino } = statSync(file)
    return { mtimeMs, size, ino }
  })
const initial = stats()
assert.deepEqual(
  initial.map((s) => s.size),
  components.map((c) => c.size),
)
const parent = join(source, 'qa')
mkdirSync(parent, { recursive: true })
assert.equal(realpathSync(parent), parent)
const space = statfsSync(parent)
assert.ok(space.bsize * space.bavail > 2.3e9, 'Test requires 2.3 GB of temporary disk space.')
const root = realpathSync(mkdtempSync(join(parent, 'installed-files-')))
assert.equal(dirname(root), parent)
const transfers = []
async function request(url, init) {
  const index = components.findIndex((c) => c.url === String(url))
  assert.ok(index >= 0)
  assert.equal(init.method, 'GET')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.redirect, 'manual')
  assert.equal(new Headers(init.headers).has('Authorization'), false)
  const offset = Number(new Headers(init.headers).get('Range')?.match(/^bytes=(\d+)-$/)?.[1] || 0)
  transfers.push({ index, offset })
  const { size } = components[index]
  const body = Readable.toWeb(
    createReadStream(paths[index], { start: offset, highWaterMark: 512 * 1024 }),
    { strategy: { highWaterMark: 2 } },
  )
  return new Response(body, {
    status: offset ? 206 : 200,
    headers: {
      'content-length': String(size - offset),
      ...(offset ? { 'content-range': 'bytes ' + offset + '-' + (size - 1) + '/' + size } : {}),
    },
  })
}
const make = () => new ModelInstaller({ root, list: components, optional: [], request })
let m = make()
try {
  assert.equal(m.state().phase, 'missing')
  assert.deepEqual(transfers, [])
  m.execute('start')
  while (m.running() && m.state().received < 32 * 1024 * 1024) await delay(25)
  m.execute('pause')
  await m.settled()
  const offset = m.state().received
  assert.equal(m.state().phase, 'paused')
  assert.ok(offset > 0 && offset < components[0].size)
  console.log('Paused at', offset, 'of', m.state().total, 'real local bytes')
  m = make()
  assert.equal(m.state().received, offset)
  assert.equal(m.available(), false)
  m.execute('resume')
  await m.settled()
  assert.equal(m.state().phase, 'ready', m.state().error)
  assert.deepEqual(transfers, [
    { index: 0, offset: 0 },
    { index: 0, offset },
    { index: 1, offset: 0 },
    { index: 2, offset: 0 },
  ])
  assert.equal(m.available(), true)
  assert.deepEqual(readdirSync(join(root, '.physink-install')), [])
  assert.ok(await m.validateBeforeUse(new AbortController().signal))
  console.log(
    'Installed and verified',
    m.state().installSize,
    'bytes and',
    readdirSync(join(root, 'tools/llama')).length,
    'pinned runtime files',
  )
  const files = components.flatMap((c) => c.files.map((f) => f.file)).sort()
  const created = readdirSync(root, { recursive: true })
    .map((n) => n.replaceAll('\\', '/'))
    .filter((n) => statSync(join(root, n)).isFile())
    .sort()
  assert.deepEqual(created, files)
  m.execute('repair')
  await m.settled()
  assert.equal(m.available(), true)
  assert.equal(transfers.length, 4)
  assert.equal(dirname(realpathSync(root)), parent)
  assert.ok(basename(root).startsWith('installed-files-'))
  m.execute('remove')
  await m.settled()
  assert.equal(m.state().phase, 'missing')
  for (const name of files) assert.ok(!existsSync(join(root, name)))
  assert.deepEqual(stats(), initial)
  console.log(
    'PASS offline full-size staging, restart and Range, checksums, real publisher ZIP extraction, verification, no redundant transfers, removal, source files unchanged',
  )
} finally {
  await m.settled()
  if (
    realpathSync(root) === root &&
    dirname(root) === parent &&
    basename(root).startsWith('installed-files-')
  )
    rmSync(root, { recursive: true, maxRetries: 8, retryDelay: 200 })
}
