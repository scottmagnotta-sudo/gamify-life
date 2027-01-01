// Filled in at build time. A new build gets a new cache, used from the next time the app opens.
const CACHE = 'gamify-life-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gamify-life-') && k !== CACHE).map((k) => caches.delete(k)))))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  const wanted = e.request.mode === 'navigate' ? './' : e.request
  e.respondWith(caches.open(CACHE).then((c) => c.match(wanted, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit ?? fetch(e.request)))
})
