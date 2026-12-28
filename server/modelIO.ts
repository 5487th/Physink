import { createHash } from 'node:crypto'
import { createReadStream, lstatSync, mkdirSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import type { ComponentPin } from './modelPins.ts'
import type { ModelError } from '../src/modelState.ts'

export class InstallFault extends Error {
  tag: ModelError
  constructor(tag: ModelError) {
    super(tag)
    this.tag = tag
  }
}
export const fileInfo = (path: string) => lstatSync(path, { throwIfNoEntry: false })
// Only fixed, local package paths. Check parents as well as the final entry:
// a junction inside the project must never direct writes outside this tree.
export function safeFile(root: string, key: string, create = false) {
  const parts = key.split('/')
  if (parts.some((s) => !/^[-.\w]+$/.test(s) || s === '.' || s === '..'))
    throw new InstallFault('unsafe')
  let parent = root
  for (const part of parts.slice(0, -1)) {
    parent = join(parent, part)
    const s = fileInfo(parent)
    if (!s && create) mkdirSync(parent)
    else if (s && (!s.isDirectory() || s.isSymbolicLink())) throw new InstallFault('unsafe')
  }
  const target = join(root, ...parts),
    s = fileInfo(target)
  if (
    dirname(target) !== parent ||
    relative(root, target).startsWith('..' + sep) ||
    (s && (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1))
  )
    throw new InstallFault('unsafe')
  return target
}
export async function digest(path: string, signal: AbortSignal, progress?: (bytes: number) => void) {
  signal.throwIfAborted()
  const sha = createHash('sha256')
  let bytes = 0
  for await (const chunk of createReadStream(path, { signal, highWaterMark: 1024 * 1024 })) {
    sha.update(chunk)
    bytes += chunk.length
    progress?.(bytes)
  }
  signal.throwIfAborted()
  return sha.digest('hex')
}
export function isDownloadURL(url: URL, archive: boolean) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return false
  const host = url.hostname
  return archive
    ? ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'].includes(
        host,
      )
    : [
        'huggingface.co',
        'cdn-lfs.huggingface.co',
        'cdn-lfs.hf.co',
        'cdn-lfs-us-1.hf.co',
        'cas-bridge.xethub.hf.co',
      ].includes(host) || host.endsWith('.cdn.hf.co')
}

export async function transfer(
  component: ComponentPin,
  output: string,
  offset: number,
  signal: AbortSignal,
  progress: (bytes: number) => void,
  request: typeof fetch,
) {
  const idle = new AbortController()
  const combined = AbortSignal.any([signal, idle.signal])
  let timer: NodeJS.Timeout | undefined
  const touch = () => {
    clearTimeout(timer)
    timer = setTimeout(() => idle.abort(), 45000).unref()
  }
  let remote = new URL(component.url),
    res: Response | undefined
  let file: Awaited<ReturnType<typeof open>> | undefined
  try {
    for (let redirects = 0; redirects <= 5; redirects++) {
      combined.throwIfAborted()
      if (!isDownloadURL(remote, component.role === 'runtime')) throw new InstallFault('blocked')
      touch()
      res = await request(remote, {
        method: 'GET',
        redirect: 'manual',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: combined,
        headers: {
          'Accept-Encoding': 'identity',
          ...(offset ? { Range: 'bytes=' + offset + '-' } : {}),
        },
      })
      if (![301, 302, 303, 307, 308].includes(res.status)) break
      const link = res.headers.get('location')
      await res.body?.cancel()
      if (!link || redirects === 5) throw new InstallFault('blocked')
      remote = new URL(link, remote)
    }
    if (!res || ![200, 206].includes(res.status) || !res.body) throw new InstallFault('network')
    if (res.status === 206) {
      const expected = 'bytes ' + offset + '-' + (component.size - 1) + '/' + component.size
      if (res.headers.get('content-range') !== expected) throw new InstallFault('incomplete')
    } else if (offset) {
      // Some mirrors ignore Range. A complete 200 response can safely start
      // over, but it can never be appended to a partial file.
      offset = 0
    }
    const length = res.headers.get('content-length'),
      encoding = res.headers.get('content-encoding')
    if (
      (length !== null && Number(length) !== component.size - offset) ||
      (encoding && encoding !== 'identity')
    )
      throw new InstallFault('incomplete')
    combined.throwIfAborted()
    const current = fileInfo(output)
    if (current && (!current.isFile() || current.isSymbolicLink() || current.nlink !== 1))
      throw new InstallFault('unsafe')
    if (offset && current?.size !== offset) throw new InstallFault('storage')
    file = await open(output, offset ? 'a' : 'w', 0o600)
    let received = offset
    progress(offset)
    for await (const chunk of res.body) {
      combined.throwIfAborted()
      if (received + chunk.length > component.size) throw new InstallFault('incomplete')
      touch()
      for (let cursor = 0; cursor < chunk.length;) {
        const { bytesWritten } = await file.write(chunk, cursor, chunk.length - cursor)
        if (!bytesWritten) throw new InstallFault('storage')
        cursor += bytesWritten
        received += bytesWritten
      }
      progress(received)
    }
    if (received !== component.size) throw new InstallFault('incomplete')
    await file.sync()
  } catch (err) {
    if (err instanceof InstallFault || signal.aborted) throw err
    if (err && typeof err === 'object' && 'code' in err) {
      if (err.code === 'ENOSPC') throw new InstallFault('space')
      if (['EACCES', 'EPERM', 'ENOENT', 'EBUSY', 'EROFS'].includes(String(err.code)))
        throw new InstallFault('storage')
    }
    throw new InstallFault('network')
  } finally {
    clearTimeout(timer)
    idle.abort()
    await file?.close()
    if (res?.body && !res.body.locked) await res.body.cancel().catch(() => {})
  }
}
