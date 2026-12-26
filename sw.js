// Keep the same cache namespace as the original pilot so upgrades clear it.
const scope = self.registration.scope
const prefix = 'afcm-prayer-shell:' + encodeURIComponent(scope) + ':'
const version = '5'
const name = prefix + 'web-' + version
const files = {
  './': /^text\/html$/i,
  'app.js': /^(?:application|text)\/(?:javascript|ecmascript)$/i,
  'style.css': /^text\/css$/i,
  'procession.webp': /^(?:image\/webp|application\/octet-stream)$/i,
  'adoration.webp': /^(?:image\/webp|application\/octet-stream)$/i,
  'gather.webp': /^(?:image\/webp|application\/octet-stream)$/i,
  'Ionicons.ttf': /^(?:font\/(?:ttf|sfnt)|application\/(?:font-sfnt|x-font-ttf|x-font-truetype|octet-stream))$/i,
  'manifest.webmanifest': /^(?:application\/(?:manifest\+json|json|octet-stream)|text\/plain)$/i,
  'icon.svg': /^image\/svg\+xml$/i,
  'icon-180.png': /^image\/png$/i,
  'icon-192.png': /^image\/png$/i,
  'icon-512.png': /^image\/png$/i
}
const href = path => new URL(path, scope).href
const suffix = '?v=' + encodeURIComponent(version)
const essential = new Set(['./', 'app.js', 'style.css', 'Ionicons.ttf'])
const currentURL = path => href(path) + suffix
const urls = new Map()
for (const path of Object.keys(files)) {
  urls.set(href(path), path)
  urls.set(currentURL(path), path)
}
urls.set(href('index.html'), './')
urls.set(currentURL('index.html'), './')
// An older home-screen shortcut must still open after the next upgrade.
// Never intercept a newer revision or a URL with additional query parameters.
for (let n = 1; n < Math.min(1000, Number(version)); n++) {
  urls.set(href('./') + '?v=' + n, './')
  urls.set(href('index.html') + '?v=' + n, './')
}

async function getFile(path) {
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), essential.has(path) ? 20000 : 6000)
  try {
    const response = await fetch(currentURL(path), {
      cache: 'reload', credentials: 'omit', redirect: 'error', mode: 'same-origin', referrerPolicy: 'no-referrer', signal: control.signal
    })
    const type = (response.headers.get('content-type') || '').split(';')[0].trim()
    if (response.status !== 200 || !files[path].test(type)) throw Error('Unavailable app resource')
    if (path === './') {
      const page = await response.clone().text()
      if (!page.includes('app.js' + suffix + '"') || !page.includes('style.css' + suffix + '"')) throw Error('Incomplete app release')
    }
    return response
  } finally { clearTimeout(timer) }
}

self.addEventListener('install', event => event.waitUntil((async () => {
  // Only activate a complete reader. Missing nonessential images can heal later.
  const cache = await caches.open(name)
  await Promise.all(Object.keys(files).map(async path => {
    try { await cache.put(href(path), await getFile(path)) }
    catch(error) { if (essential.has(path)) throw error }
  }))
  await self.skipWaiting()
})()))

self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name).map(key => caches.delete(key)))
  await self.clients.claim()
})()))

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || req.headers.has('authorization') || req.headers.has('range') || req.cache === 'no-store') return
  const path = urls.get(req.url)
  // Strict URL allow-list. API traffic, admin pages and auth queries never enter this cache.
  if (!path || (path === './' && req.mode !== 'navigate')) return
  event.respondWith((async () => {
    // Render immediately, even on a stalled connection. New releases swap in
    // through service-worker updates, with HTML, CSS and JS pinned together.
    try {
      const hit = await caches.match(href(path), {cacheName: name})
      if (hit) return hit
    } catch {}
    try {
      const response = await getFile(path)
      try { await (await caches.open(name)).put(href(path), response.clone()) } catch {}
      return response
    } catch {}
    return new Response('Unavailable offline. Reconnect and reload.', {
      status: 503, headers: {'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store'}
    })
  })())
})
