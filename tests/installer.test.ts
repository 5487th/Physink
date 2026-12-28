import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  mkdirSync,
  realpathSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  mkdtempSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { ModelInstaller } from '../server/installer.ts'
import { isDownloadURL } from '../server/modelIO.ts'
import { fixture } from './installFixture.ts'
type Fixture = ReturnType<typeof fixture>
async function usingFixture(test: (manager: ModelInstaller, root: string, f: Fixture) => Promise<void>) {
  mkdirSync('qa', { recursive: true })
  const parent = realpathSync('qa'),
    root = realpathSync(mkdtempSync(join(parent, 'check-installer-')))
  assert.equal(dirname(root), parent)
  const f = fixture()
  const manager = new ModelInstaller({ root, ...f.settings })
  try {
    await test(manager, root, f)
  } finally {
    await manager.settled()
    if (realpathSync(root) === root && dirname(root) === parent)
      rmSync(root, { recursive: true, force: true })
  }
}
async function firstChunk(m: ModelInstaller) {
  for (let i = 0; i < 350; i++) {
    if (m.state().received > 0) return
    await delay(10)
  }
  throw Error('No bytes')
}
test('installer never starts on its own, checkpoints across restart and only publishes verified artifacts', () =>
  usingFixture(async (m, root, f) => {
    assert.equal(m.state().phase, 'missing')
    assert.equal(f.state.requests.length, 0)
    f.state.delay = 12
    m.execute('start')
    assert.throws(() => m.execute('start'))
    await firstChunk(m)
    await delay(400)
    const status = m.state()
    assert.ok(status.received > 0 && status.received < status.total)
    assert.ok(status.speed > 0 && status.eta !== null)
    m.execute('pause')
    await m.settled()
    assert.equal(m.state().phase, 'paused')
    assert.equal(existsSync(join(root, f.files[0])), false)
    const restored = new ModelInstaller({ root, ...f.settings })
    assert.equal(restored.state().phase, 'paused')
    const checkpoint = restored.state().received
    assert.ok(checkpoint > 0)
    assert.equal(f.state.requests.length, 1)
    f.state.delay = 0
    restored.execute('resume')
    await restored.settled()
    assert.equal(restored.state().error, undefined)
    assert.equal(restored.state().phase, 'ready')
    assert.equal(f.state.requests[1].start, checkpoint)
    assert.deepEqual(readFileSync(join(root, f.files[0])), Buffer.from(f.bytes[0]))
    assert.ok(await restored.validateBeforeUse(new AbortController().signal))
    assert.equal(existsSync(join(root, 'tools/llama/other.txt')), false)
    assert.equal(existsSync(join(root, 'other.txt')), false)
    assert.deepEqual(readdirSync(join(root, '.physink-install')), [])
  }))
test('interrupted downloads keep useful bytes, ignore a broken Range response, restart on full 200 and cancel safely', () =>
  usingFixture(async (m, root, f) => {
    f.state.behavior = 'interrupt'
    m.execute('start')
    await m.settled()
    assert.equal(m.state().error, 'network')
    assert.ok(m.state().received > 0)
    f.state.behavior = 'wrong-range'
    m.execute('resume')
    await m.settled()
    assert.equal(m.state().error, 'incomplete')
    f.state.behavior = 'ignore-range'
    m.execute('resume')
    await m.settled()
    assert.equal(m.state().phase, 'ready')
    assert.deepEqual(readFileSync(join(root, f.files[0])), Buffer.from(f.bytes[0]))
    m.execute('remove')
    await m.settled()
    assert.equal(m.state().phase, 'missing')
    f.state.delay = 7
    m.execute('start')
    await firstChunk(m)
    m.execute('cancel')
    await m.settled()
    assert.deepEqual(readdirSync(join(root, '.physink-install')), [])
    for (const file of f.files) assert.equal(existsSync(join(root, file)), false)
  }))
test('network faults, mismatched hashes and malicious redirects cannot install any executable', () =>
  usingFixture(async (m, root, f) => {
    for (const [behavior, error] of [
      ['outage', 'network'],
      ['wrong-size', 'incomplete'],
      ['bad-hash', 'integrity'],
      ['redirect', 'blocked'],
    ]) {
      f.state.behavior = behavior
      m.execute('start')
      await m.settled()
      assert.equal(m.state().error, error)
      assert.ok(!JSON.stringify(m.state()).includes('provider detail'))
      assert.ok(f.files.every((file) => !existsSync(join(root, file))))
      m.execute('cancel')
    }
    for (const x of [
      'http://github.com/x',
      'https://github.com.malicious.com',
      'https://127.0.0.1',
      'https://someone@github.com',
      'https://github.com:9999',
      'file:///tmp/a',
    ])
      assert.equal(isDownloadURL(new URL(x), true), false)
    assert.ok(isDownloadURL(new URL('https://us.aws.cdn.hf.co/download'), false))
  }))
test('repair replaces only damaged files, preserves the previous copy and removal skips changed and unrelated files', () =>
  usingFixture(async (m, root, f) => {
    m.execute('start')
    await m.settled()
    assert.ok(m.available())
    const changed = join(root, f.files[1]),
      extra = join(root, 'models/keep.txt')
    writeFileSync(changed, Buffer.alloc(f.bytes[1].length, 53))
    writeFileSync(extra, 'my file')
    assert.ok(!(await m.validateBeforeUse(new AbortController().signal)))
    assert.ok(!m.available())
    f.state.requests.length = 0
    m.execute('repair')
    await m.settled()
    assert.deepEqual(
      f.state.requests.map((r) => r.index),
      [1],
    )
    assert.ok(m.available())
    const storage = join(root, '.physink-preserved')
    const preserved = join(storage, readdirSync(storage)[0], f.files[1])
    assert.equal(readFileSync(preserved)[0], 53)
    assert.deepEqual(readFileSync(changed), Buffer.from(f.bytes[1]))
    writeFileSync(changed, 'modified')
    m.execute('remove')
    await m.settled()
    assert.equal(readFileSync(extra, 'utf8'), 'my file')
    assert.equal(readFileSync(changed, 'utf8'), 'modified')
    assert.ok(!m.available() && m.state().preserved)
  }))
test('file manager refuses junctions inside the project without touching their target', () =>
  usingFixture(async (m, root, f) => {
    const outside = join(root, 'do-not-touch'),
      link = join(root, 'models')
    mkdirSync(outside)
    symlinkSync(outside, link, 'junction')
    try {
      m.execute('start')
      await m.settled()
      assert.equal(m.state().error, 'unsafe')
      assert.deepEqual(readdirSync(outside), [])
      assert.equal(f.state.requests.length, 0)
    } finally {
      unlinkSync(link)
    }
  }))
