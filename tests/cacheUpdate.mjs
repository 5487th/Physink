import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
// Disposable localhost origin. Drive the real worker across several small
// test versions without replacing any running application assets or caches.
const worker = readFileSync('tools/offline-worker.js', 'utf8')
const versions = [
  'physink-123456789',
  'physink-build-' + 'b'.repeat(24),
  'physink-build-' + 'c'.repeat(24),
  'physink-build-' + 'd'.repeat(24),
]
let release = 0,
  downloads = 0
const vision = ['/vision/reader-v1.wasm', '/vision/unused.js']
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const asset = '/assets/graphs-' + release + '.js'
  if (req.url === '/sw.js') {
    res.setHeader('Content-Type', 'application/javascript')
    return res.end(
      'const {version,files,vision}=' +
        JSON.stringify({ version: versions[release], files: ['/', asset], vision }) +
        '\n' +
        worker,
    )
  }
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html')
    return res.end('<!doctype html><title>Cache QA ' + release + '</title>Offline study ' + release)
  }
  if (req.url === asset && release !== 3) {
    res.setHeader('Content-Type', 'application/javascript')
    return res.end('export default ' + release)
  }
  if (req.url === vision[0] || req.url === vision[1]) {
    downloads++
    if (release === 0) return res.end('vision data')
  }
  if (req.url === '/api/status') return res.end('ready')
  if (req.url === '/api/interpret') return res.end('private data')
  res.statusCode = 404
  res.end()
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.evaluate(async () => {
    await caches.open('unrelated')
    await navigator.serviceWorker.register('/sw.js')
  })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  assert.equal(downloads, 0)
  const fetchText = (url) => page.evaluate(async (path) => (await fetch(path)).text(), url)
  assert.equal(await fetchText(vision[0]), 'vision data')
  assert.equal(downloads, 1)
  assert.equal(await fetchText('/api/status'), 'ready')
  assert.equal(
    await page.evaluate(async () =>
      (await fetch('/api/interpret', { method: 'POST', body: 'QA' })).text(),
    ),
    'private data',
  )
  const state = () =>
    page.evaluate(async () => {
      const names = await caches.keys()
      const assets = {}
      for (const k of names)
        assets[k] = (await (await caches.open(k)).keys()).map((req) => new URL(req.url).pathname)
      return assets
    })
  const change = async (n, fail = false) => {
    release = n
    const event = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      return new Promise((resolve, reject) => {
        const done = (event) => {
          clearTimeout(timer)
          resolve(event)
        }
        const timer = setTimeout(() => reject(Error('service worker update timeout')), 12000)
        navigator.serviceWorker.addEventListener('controllerchange', () => done('active'), {
          once: true,
        })
        reg.addEventListener(
          'updatefound',
          () => {
            const w = reg.installing
            w.addEventListener('statechange', () => {
              if (w.state === 'redundant') done('failed')
            })
          },
          { once: true },
        )
        reg.update().catch(reject)
      })
    })
    assert.equal(event, fail ? 'failed' : 'active')
    // A replacement becomes the controller while its activate event is
    // still running. Verify the cache only after the migration has finished.
    if (!fail)
      await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  }
  for (const n of [1, 2]) {
    await change(n)
    const caches = await state()
    assert.deepEqual(Object.keys(caches), ['unrelated', versions[n - 1], versions[n]])
    assert.deepEqual(caches[versions[n]].sort(), ['/', '/assets/graphs-' + n + '.js', vision[0]])
    await ctx.setOffline(true)
    assert.equal(await fetchText('/assets/graphs-' + (n - 1) + '.js'), 'export default ' + (n - 1))
    assert.equal(await fetchText('/assets/graphs-' + n + '.js'), 'export default ' + n)
    assert.equal(await fetchText(vision[0]), 'vision data')
    assert.match(await fetchText('/'), new RegExp('Offline study ' + n + '$'))
    assert.deepEqual(JSON.parse(await fetchText('/api/status')), { unavailable: true })
    await ctx.setOffline(false)
  }
  await change(3, true)
  const listing = await state()
  assert.deepEqual(Object.keys(listing), ['unrelated', versions[1], versions[2]])
  assert.ok(
    Object.values(listing)
      .flat()
      .every((path) => !path.startsWith('/api/')),
  )
  assert.equal(downloads, 1)
  await ctx.setOffline(true)
  await page.reload()
  assert.equal(await page.title(), 'Cache QA 2')
  console.log(
    'PASS two offline upgrades, open tab chunks, optional reader reused with no prefetch, private replies excluded, failed release rolled back',
  )
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
