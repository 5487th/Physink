import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate'
import { createHash, randomUUID } from 'node:crypto'
import {
  createReadStream,
  openSync,
  writeSync,
  fsyncSync,
  closeSync,
  renameSync,
  unlinkSync,
  existsSync,
  realpathSync,
} from 'node:fs'
import { components } from '../server/modelPins.ts'
import { fileInfo, safeFile } from '../server/modelIO.ts'

// Streaming ZIP output avoids materializing the 2 GB model in memory. Only
// an exact match for the pinned component hash can enter a Full release.
export async function writeArchive(files, edition, full, packages) {
  const root = realpathSync('.')
  const destination = edition + '.zip'
  const previous = fileInfo(destination)
  if (previous && (!previous.isFile() || previous.nlink !== 1 || previous.isSymbolicLink()))
    throw Error('Archive path must be an ordinary file.')
  const temp = '.physink-package-' + randomUUID() + '.tmp'
  let fd = openSync(temp, 'wx')
  const done = new Set()
  const index = []
  let size = 0,
    finished = false
  const options = { mtime: new Date(2026, 0, 1) }
  const zip = new Zip((error, chunk, last) => {
    if (error) throw error
    for (let i = 0; i < chunk.length;) {
      const n = writeSync(fd, chunk, i, chunk.length - i)
      if (n <= 0) throw Error('Could not finish package')
      i += n
    }
    size += chunk.length
    if (last) finished = true
  })
  function begin(name, raw = false) {
    if (
      !name ||
      name.startsWith('/') ||
      name.includes('..') ||
      /[\\:]/.test(name) ||
      done.has(name.toLowerCase())
    )
      throw Error('Invalid or duplicate entry ' + name)
    done.add(name.toLowerCase())
    const path = edition + '/' + name
    const entry = raw ? new ZipPassThrough(path) : new ZipDeflate(path, { level: 6 })
    entry.mtime = options.mtime
    zip.add(entry)
    return entry
  }
  function include(name, data) {
    begin(name).push(data, true)
    if (name !== 'RELEASE.json')
      index.push({ name, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') })
  }
  try {
    for (const [name, data] of files) include(name, data)
    if (full)
      for (const pin of components.flatMap((component) => component.files)) {
        const path = safeFile(root, pin.file)
        if (fileInfo(path)?.size !== pin.size) throw Error('Missing or incomplete ' + pin.file)
        const entry = begin(pin.file, pin.file.endsWith('.gguf'))
        const digest = createHash('sha256')
        let bytes = 0
        for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 })) {
          digest.update(chunk)
          entry.push(chunk, false)
          bytes += chunk.length
        }
        const sha256 = digest.digest('hex')
        if (bytes !== pin.size || sha256 !== pin.sha) throw Error('Verification failed ' + pin.file)
        entry.push(new Uint8Array(), true)
        index.push({ name: pin.file, bytes, sha256 })
      }
    include('RELEASE.json', strToU8(JSON.stringify({ edition, files: index }, null, 2)))
    zip.end()
    if (!finished) throw Error('Archive incomplete.')
    fsyncSync(fd)
    closeSync(fd)
    fd = undefined
    renameSync(temp, destination)
    console.log(
      destination +
        ' · ' +
        (size / 1048576).toFixed(2) +
        ' MiB · ' +
        packages +
        ' dependency folders · ' +
        index.length +
        ' files · ' +
        (full ? 'pinned Qwen and llama.cpp included' : 'no weights or executables'),
    )
  } finally {
    if (fd !== undefined) closeSync(fd)
    if (existsSync(temp)) unlinkSync(temp)
  }
}
