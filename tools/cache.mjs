import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
// Cache only built assets. The same source bundle gets the same cache name.
const dest = process.env.PHYSINK_QA === '1' ? 'dist-qa' : 'dist'
const files = [
  '/',
  '/mark.svg',
  ...readdirSync(dest + '/assets')
    .filter((f) => /\.(css|js|woff2|svg|pdf)$/.test(f))
    .sort()
    .map((f) => '/assets/' + f),
]
const vision = ['/vision/opencv-4.13.0.js', '/vision/opencv-4.13.0.wasm']
const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(worker).update(JSON.stringify({ files, vision }))
for (const path of [...files, ...vision]) {
  hash.update(readFileSync(dest + (path === '/' ? '/index.html' : path)))
}
const version = 'physink-build-' + hash.digest('hex').slice(0, 24)
writeFileSync(
  dest + '/sw.js',
  'const {version,files,vision}=' + JSON.stringify({ version, files, vision }) + '\n' + worker,
)
