// Imported only by the disposable browser test process. A local test double
// replaces both the package directory and all network reads before Express starts.
import { fixture } from './installFixture.ts'
import { resolve, dirname, basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { realpathSync } from 'node:fs'
import assert from 'node:assert/strict'
assert.equal(process.env.PHYSINK_QA, '1')
const root = realpathSync(process.env.PHYSINK_TEST_INSTALL)
assert.equal(dirname(root), realpathSync(new URL('../qa/', import.meta.url)))
assert.match(basename(root), /^installer-browser-/)
const { installer, ModelInstaller } = await import(pathToFileURL(resolve('server', 'installer.ts')).href)
const sample = fixture(120)
const replacement = new ModelInstaller({ root, ...sample.settings })
Object.assign(installer, replacement)
assert.equal(installer.root, root)
assert.equal(installer.settings.request, sample.settings.request)
assert.equal(installer.state().installed, false)
assert.equal(
  installer.state().fullSize,
  sample.bytes.reduce((n, f) => n + f.length, 0),
)
globalThis.fetch = async () => {
  throw Error('The installer development fixture cannot access the network.')
}
process.on('message', (msg) => {
  sample.state.delay = msg.ms
  sample.state.behavior = msg.behavior
  process.send({ requests: sample.state.requests, folder: basename(root) })
})
