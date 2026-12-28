import { readFileSync, existsSync, realpathSync, lstatSync, createReadStream } from 'node:fs'
import { sep, resolve } from 'node:path'
import { createHash } from 'node:crypto'

// Detect extraction and copy errors. A manifest inside the local archive is
// not a signature from an independent publisher. Installation separately
// checks pinned hashes before running any model executable.
export async function verifyRelease(checked = new Map(), excluded = new Set()) {
  if (!existsSync('RELEASE.json')) return
  const base = realpathSync.native('.')
  const { edition, files } = JSON.parse(readFileSync('RELEASE.json', 'utf8'))
  if (!['Physink Lite', 'Physink Full'].includes(edition) || !Array.isArray(files) || !files.length)
    throw Error('Invalid distribution list')
  for (const { name, bytes, sha256 } of files) {
    if (excluded.has(name)) continue
    const path = resolve(base, name)
    if (
      name.includes('..') ||
      name.includes(':') ||
      name.includes('\\') ||
      !path.startsWith(base + sep) ||
      realpathSync.native(path) !== path
    )
      throw Error('Invalid file path')
    const stat = lstatSync(path)
    if (!stat.isFile() || stat.size !== bytes) throw Error('Size mismatch ' + name)
    if (checked.get(name) === sha256) continue
    const hash = createHash('sha256')
    if (bytes < 2 * 1024 * 1024) hash.update(readFileSync(path))
    else
      for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 }))
        hash.update(chunk)
    if (hash.digest('hex') !== sha256) throw Error('Checksum mismatch ' + name)
  }
  console.log(
    edition + ' · checked ' + files.filter(({ name }) => !excluded.has(name)).length + ' archived files',
  )
}
