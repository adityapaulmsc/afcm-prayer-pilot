// Only exact, scope-relative shell files are eligible. Bump the revision with every shell change.
const root = self.registration.scope
const prefix = 'afcm-prayer-shell:' + encodeURIComponent(root) + ':'
const name = prefix + '2'
const assets = ['./','style.css','app.js','manifest.webmanifest','icon.svg','icon-180.png','icon-192.png','icon-512.png'].map(path => new URL(path, root).href)
self.addEventListener('install', event => event.waitUntil(
  caches.open(name).then(cache => cache.addAll(assets.map(url => new Request(url,{cache:'reload',credentials:'omit',redirect:'error'}))))
))
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name).map(key => caches.delete(key)))).then(()=>self.clients.claim())
))
self.addEventListener('fetch', event => {
  const req = event.request
  if(req.method !== 'GET') return
  const url = req.url === new URL('index.html',root).href && req.mode === 'navigate' ? assets[0] : req.url
  if(!assets.includes(url)) return
  event.respondWith(caches.open(name).then(cache => cache.match(url)).then(hit => hit || fetch(req)))
})
