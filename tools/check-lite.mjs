// Extract a release into a new QA directory. Run that copy with Node file
// access restricted to the installation so no dependency leaks in from here.
import { readFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join, resolve, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { components } from '../server/modelPins.ts'

const repo = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
process.chdir(repo)
const full = process.argv.includes('--full')
const edition = full ? 'Physink Full' : 'Physink Lite'
const zip = edition + '.zip'
const origin = 'http://127.0.0.1:4318'
const status = () =>
  fetch(origin + '/api/status', { signal: AbortSignal.timeout(1800) })
    .then((r) => r.json())
    .catch(() => null)
if (await status()) throw Error('Finish the other QA session first')
mkdirSync('qa', { recursive: true })
const qa = realpathSync('qa')
assert.equal(qa, join(repo, 'qa'))
const prefix = full ? 'full-test-' : 'lite-test-'
const dir = realpathSync(mkdtempSync(join(qa, prefix)))
assert.equal(dirname(dir), qa)
const cwd = join(dir, edition)
const env = { ...process.env, PHYSINK_QA: '1', PHYSINK_TEST_LITE: cwd }
delete env.PHYSINK_SCHOOL_TOKEN
delete env.PHYSINK_DISABLE_LOCAL_AI
function run(file, options = {}) {
  execFileSync(process.execPath, [file], { env, windowsHide: true, stdio: 'inherit', ...options })
}
const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
const inspect = (flag) =>
  execFileSync(tar, [flag, zip], { windowsHide: true, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
    .trim()
    .split(/\r?\n/)
async function launch(local, check) {
  const args = ['--permission', '--allow-fs-read=' + cwd]
  // The local inference test uses the explicitly verified llama-server binary.
  if (local) args.push('--allow-child-process')
  const server = spawn(process.execPath, [...args, 'server/index.ts'], {
    cwd,
    env,
    windowsHide: true,
    stdio: 'inherit',
  })
  try {
    for (let i = 0; i < 100 && !(await status()); i++) {
      if (server.exitCode !== null) throw Error(edition + ' server did not start')
      await delay(160)
    }
    const s = await status()
    assert.equal(s?.app, 'Physink')
    assert.equal(s?.student, true)
    assert.equal(s?.ready, false)
    assert.equal(s?.installed, full)
    assert.equal(s?.model?.phase, full ? 'ready' : 'missing')
    assert.equal(
      s.model.fullSize,
      components.reduce((n, c) => n + c.size, 0),
    )
    await check()
  } finally {
    if (server.exitCode === null) {
      if (local)
        await fetch(origin + '/api/disconnect', {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: '{}',
        }).catch(() => {})
      const done = once(server, 'exit')
      server.kill()
      await done
    }
  }
}
try {
  const names = inspect('-tf')
  assert.ok(names.length > 100)
  assert.ok(
    inspect('-tvf').every((line) => line.startsWith('-')),
    'Expected regular files only',
  )
  const allowed = new Set(components.flatMap((c) => c.files.map((f) => edition + '/' + f.file)))
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length)
  for (const name of names) {
    const dest = resolve(dir, name)
    assert.ok(dest.startsWith(cwd + sep) && !/[\\:]/.test(name) && !name.includes('..'))
    assert.ok(!/\.(?:pem|log|key|part)$|\/(?:qa|tests|\.env[^/]*)\//i.test(name))
    if (/\.(?:gguf|dll|exe)$|\/(?:models\/(?!LICENSE\.txt$)|tools\/llama\/)/i.test(name))
      assert.ok(full && allowed.has(name), 'Unexpected binary ' + name)
  }
  if (full) for (const file of allowed) assert.ok(names.includes(file), 'Missing binary ' + file)
  // Use the native Windows ZIP reader as an independent compatibility check.
  execFileSync(tar, ['-xf', zip, '-C', dir], { windowsHide: true, stdio: 'inherit' })
  assert.equal(realpathSync(cwd), cwd)
  assert.ok(
    readFileSync(join(cwd, 'Start Physink.bat'), 'utf8').includes('node server\\index.ts --open'),
  )
  assert.equal(
    JSON.parse(readFileSync(join(cwd, 'RELEASE.json'), 'utf8')).files.length,
    names.length - 1,
  )
  run('tools/verify.mjs', { cwd })
  await launch(false, async () => {
    run('tests/guide.mjs')
    run('tests/demo.mjs')
    run('tests/labs.mjs')
    run('tests/scanoffline.mjs')
    run('tests/labelReview.mjs')
    run('tests/live.mjs')
    run('tests/conversation.mjs')
  })
  if (full) await launch(true, async () => run('tests/shapeai.mjs'))
  if (!full) run('tests/manager.mjs')
  run('tests/student.mjs')
  console.log(
    'PASS ' +
      edition +
      ' extracted with standalone dependencies, local lab, offline vision and online development fixtures',
  )
} finally {
  if (realpathSync(dir) === dir && dirname(dir) === qa && dir.startsWith(join(qa, prefix)))
    rmSync(dir, { recursive: true, maxRetries: 6, retryDelay: 350 })
}
