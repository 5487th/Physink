import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { components } from '../server/modelPins.ts'
import { verifyRelease } from './releaseVerify.mjs'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const pins = components.flatMap((c) => c.files)
const labOnly = process.argv.includes('--lab-only') && !process.argv.includes('--local')
const checked = new Map()
const local = !labOnly && (process.argv.includes('--local') || pins.some((pin) => existsSync(pin.file)))
for (const name of [
  'Start Physink.bat',
  'server/onDevice.ts',
  'server/installer.ts',
  'server/modelUnpack.ts',
  'server/student.ts',
  'server/index.ts',
  'node_modules/express/package.json',
  'node_modules/fflate/package.json',
  'dist/index.html',
  'dist/sw.js',
  'public/mark.svg',
  'docs/llama.cpp-MIT.txt',
  'models/LICENSE.txt',
]) {
  if (!existsSync(name)) {
    console.error('Missing', name)
    process.exitCode = 1
  }
}
if (labOnly) console.log('Checking the lab without the optional model.')
else if (!local)
  console.log('No local model installed. Online AI and offline calculations remain available.')
const vision = [
  ['dist/vision/opencv-4.13.0.wasm', 'bb2dbf0cd083a532a44c7d577253945ed95bedb8c8dd27deefb2debeb5bc9ad6'],
  ['dist/vision/opencv-4.13.0.js', '0b37176ac83f2a213923d7d63603a7f39573b2b20109147ed31c638d97315b37'],
]
for (const [name, expected] of [...vision, ...(local ? pins.map((pin) => [pin.file, pin.sha]) : [])]) {
  if (!existsSync(name)) {
    console.error('Missing', name)
    process.exitCode = 1
    continue
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(name, { highWaterMark: 1024 * 1024 })) hash.update(chunk)
  if (hash.digest('hex') !== expected) {
    console.error('Checksum mismatch', name)
    process.exitCode = 1
  } else {
    checked.set(name, expected)
    if (!name.endsWith('.dll')) console.log('Verified', name)
  }
}
await verifyRelease(checked, new Set(labOnly ? pins.map((f) => f.file) : []))
if (!process.exitCode) console.log('Physink installation checks passed.')
