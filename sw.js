// Keep the same cache namespace as the original pilot so upgrades clear it.
const scope = self.registration.scope
const prefix = 'afcm-prayer-shell:' + encodeURIComponent(scope) + ':'
const version = '3'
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
const urls = new Map()
for (const path of Object.keys(files)) {
  urls.set(href(path), path)
  urls.set(href(path) + suffix, path)
}
urls.set(href('index.html'), './')
urls.set(href('index.html') + suffix, './')

async function getFile(path, url, signal) {
  const response = await fetch(url, {
    cache: 'reload', credentials: 'omit', redirect: 'error', mode: 'same-origin', referrerPolicy: 'no-referrer', signal
  })
  const type = (response.headers.get('content-type') || '').split(';')[0].trim()
  if (response.status !== 200 || !files[path].test(type)) throw Error('Unavailable app resource')
  return response
}

self.addEventListener('install', event => event.waitUntil((async () => {
  // A bad deploy (e.g. HTML served as JavaScript) must not replace the working shell.
  const pages = await Promise.all(Object.keys(files).map(async path => {
    const url = href(path)
    const versioned = path === './' || path === 'app.js' || path === 'style.css'
    return [url, await getFile(path, versioned ? url + suffix : url)]
  }))
  const cache = await caches.open(name)
  await Promise.all(pages.map(([url, response]) => cache.put(url, response)))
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
    // Refresh the document on every connected visit. New asset versions bypass an older worker.
    if (path === './') {
      const control = new AbortController()
      const timer = setTimeout(() => control.abort(), 4500)
      try { return await getFile(path, req.url, control.signal) } catch {} finally { clearTimeout(timer) }
    }
    const hit = await caches.match(href(path), {cacheName: name})
    if (hit) return hit
    if (path !== './') {
      try { return await getFile(path, req.url) } catch {}
    }
    return new Response('Unavailable offline. Reconnect and reload.', {
      status: 503, headers: {'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store'}
    })
  })())
})
