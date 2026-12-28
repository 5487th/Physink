// The generator inserts version, files and vision from this local build.
const ownCache = (key) => /^physink-(?:build-[a-f0-9]{24}|\d+)$/.test(key)
async function install() {
  const fresh = await caches.open(version)
  // A failed update must leave the previous offline lesson usable.
  try {
    await fresh.addAll(files)
  } catch (err) {
    await caches.delete(version)
    throw err
  }
  await self.skipWaiting()
}
async function activate() {
  const previous = (await caches.keys()).filter((k) => ownCache(k) && k !== version)
  const last = previous.pop()
  if (last) {
    const existing = await caches.open(last)
    const current = await caches.open(version)
    // Retain only exact versioned reader paths the student already used.
    // Never prefetch the large optional reader when upgrading.
    for (const path of vision) {
      const found = await existing.match(path)
      if (found) await current.put(path, found).catch(() => {})
    }
  }
  // The previous hashed assets let a lesson already open in another tab
  // load its graphs, worker or inspector after this release takes control.
  await Promise.all(previous.map((k) => caches.delete(k)))
  await self.clients.claim()
}
self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('activate', (e) => e.waitUntil(activate()))
async function readAsset(request, path, optional) {
  const current = await caches.open(version)
  const saved = await current.match(path)
  if (saved) return saved
  if (!files.includes(path) || optional) {
    for (const key of (await caches.keys()).reverse()) {
      if (!ownCache(key) || key === version) continue
      const old = await (await caches.open(key)).match(path)
      if (old) {
        if (optional) await current.put(path, old.clone()).catch(() => {})
        return old
      }
    }
  }
  const response = await fetch(request)
  if (optional && response.ok) await current.put(path, response.clone()).catch(() => {})
  return response
}
async function navigate(request, path) {
  try {
    const response = await fetch(request)
    if (response.ok) return response
    return (await (await caches.open(version)).match(path)) ?? response
  } catch {
    return (await (await caches.open(version)).match(path)) ?? Response.error()
  }
}
self.addEventListener('fetch', (e) => {
  const { request } = e
  const { origin, pathname } = new URL(request.url)
  if (origin !== self.location.origin || request.method !== 'GET') return
  if (pathname === '/api/status') {
    e.respondWith(fetch(request).catch(() => Response.json({ unavailable: true })))
    return
  }
  if (vision.includes(pathname) || pathname.startsWith('/assets/')) {
    e.respondWith(readAsset(request, pathname, vision.includes(pathname)))
  } else if (files.includes(pathname)) {
    e.respondWith(navigate(request, pathname))
  }
})
