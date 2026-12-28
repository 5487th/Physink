import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8 } from 'fflate'
import { writeArchive } from './releaseZip.mjs'

// Package from a small allowlist. Never archive the project tree, browser
// profiles, QA screenshots, .env files or logs. Full adds only exact pinned files.
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
const full = process.argv.includes('--full')
const archive = new Map()
const edition = full ? 'Physink Full' : 'Physink Lite'
// The release check can package the identical, isolated preview bundle without
// changing files under a running student's local web server.
const web = process.argv.includes('--qa') ? 'dist-qa' : 'dist'
function add(name, data) {
  if (
    name.startsWith('/') ||
    name.includes('..') ||
    /[\\:]/.test(name) ||
    /(?:^|\/)\.env|\.(?:log|gguf|exe|dll|pem|key|bat\.bak)$/i.test(name)
  )
    throw Error('Refusing unsafe archive entry ' + name)
  archive.set(
    name,
    data === undefined ? readFileSync(name) : typeof data === 'string' ? strToU8(data) : data,
  )
}
function tree(folder, include = () => true) {
  for (const f of readdirSync(folder, { withFileTypes: true })) {
    if (f.name === 'node_modules' || f.name.startsWith('.')) continue
    const name = folder + '/' + f.name
    if (f.isSymbolicLink()) throw Error('No linked folders can be packaged')
    if (f.isDirectory()) tree(name, include)
    else if (f.isFile() && include(name))
      add(name.startsWith(web + '/') ? 'dist/' + name.slice(web.length + 1) : name, readFileSync(name))
  }
}
const deps = ['express', 'planck', 'poly-decomp', 'zod', 'fflate']
const copied = new Set()
function dependency(name, parent = '') {
  let path
  for (let branch = parent; ; branch = posix.dirname(branch)) {
    const key = posix.join(branch, 'node_modules', name)
    if (lock[key]) {
      path = key
      break
    }
    if (!branch || branch === '.') throw Error('Missing package ' + name)
  }
  if (copied.has(path)) return
  copied.add(path)
  tree(
    path,
    (p) =>
      !p.endsWith('.map') &&
      !p.endsWith('.ts') &&
      !/\/(?:tests?|demos?|examples?|benchmarks?)\//i.test(p),
  )
  const mod = lock[path]
  for (const child of Object.keys({ ...mod.dependencies, ...mod.peerDependencies })) {
    if (mod.peerDependenciesMeta?.[child]?.optional) continue
    dependency(child, path)
  }
}
for (const dep of deps) dependency(dep)
for (const [path, meta] of Object.entries(lock)) {
  if (!path || meta.dev || copied.has(path) || !existsSync(path)) continue
  for (const name of readdirSync(path)) {
    if (/^(license|copying|notice|ofl)(\..+)?$/i.test(name))
      add('notices/' + path.slice(13).replaceAll('/', '-') + '/' + name, readFileSync(path + '/' + name))
  }
}
tree(web, (name) => /\.(?:js|css|woff2?|ttf|svg|html|txt|wasm|pdf)$/.test(name))
// Follow the actual static module graph. A new solver or constraint helper
// referenced from the server must travel with both portable releases.
function moduleFile(name) {
  if (archive.has(name)) return
  if (!/^(?:server|src)\/[\w.-]+\.ts$/.test(name)) throw Error('Unexpected runtime module ' + name)
  const file = readFileSync(name, 'utf8')
  add(name, file)
  for (const match of file.matchAll(
    /(?:from\s*|import\s*\(\s*|new URL\(\s*)['"](\.\.?\/[\w./-]+\.ts)['"]/g,
  )) {
    moduleFile(posix.normalize(posix.join(posix.dirname(name), match[1])))
  }
}
for (const entry of ['index', 'onDevice', 'modelUnpack']) moduleFile('server/' + entry + '.ts')
for (const name of [
  'tools/verify.mjs',
  'models/LICENSE.txt',
  'public/mark.svg',
  'docs/Hackathon.md',
  'docs/AI.md',
  'docs/Editor.md',
  'docs/Components.md',
  'docs/llama.cpp-MIT.txt',
  'tools/releaseVerify.mjs',
  'docs/Physink Demo.pdf',
  'docs/Physink-Classroom.pdf',
  'docs/Marble cascade.json',
  'docs/Marble cascade sketch.json',
  'docs/Notebook ramp.png',
  'docs/Notebook ramp.json',
])
  add(name)
add('README.md', readFileSync(full ? 'docs/Full.md' : 'docs/Lite.md'))
add(
  'package.json',
  JSON.stringify(
    {
      name: full ? 'physink-full' : 'physink-lite',
      version: pkg.version,
      private: true,
      type: 'module',
      engines: pkg.engines,
      scripts: { start: 'node server/index.ts', verify: 'node tools/verify.mjs' },
      dependencies: Object.fromEntries(deps.map((name) => [name, lock['node_modules/' + name].version])),
    },
    null,
    2,
  ),
)
const launcher = readFileSync('Start Physink.bat', 'utf8').replace(
  / call npm\.cmd run build[\s\S]+?(?=\r?\n\)\r?\nnode server)/,
  ' echo Extract the complete archive before starting Physink.\n pause\n exit /b 1',
)
if (launcher.includes('npm.cmd')) throw Error('Launcher requires a development environment')
add('Start Physink.bat', launcher.replace(/\r?\n/g, '\r\n'))
await writeArchive(archive, edition, full, copied.size)
