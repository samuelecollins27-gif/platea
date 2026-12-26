/* Platea offline: the app and the last programme it saw. Written at build time by vite.config.ts. */
const CACHE = 'platea-app-__VERSION__'
const FONTS = 'platea-fonts'
// seating plans: their names change with their content, so they outlive a new version of the app
const PLANS = 'platea-plans'
const FILES = __FILES__
const ROOT = new URL('./', self.location).href

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, f.startsWith('assets/') ? {} : { cache: 'no-cache' })))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('platea-app-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

/**
 * The app itself. When this address sends visitors to another one (Platea has moved), the copy kept
 * here still opens: the films saved on this device can only be read from this address, and a browser
 * refuses to open a page that a worker fetched through a redirect. The app then says where it went (lib/moved.ts).
 */
async function app() {
  const c = await caches.open(CACHE)
  let r
  try { r = await fetch(new Request(ROOT, { cache: 'no-cache' })) } catch (err) {
    const old = await c.match('./')
    if (old) return old
    throw err
  }
  if (r.redirected) return (await c.match('./')) ?? Response.redirect(r.url)
  if (r.ok) await c.put('./', r.clone())
  return r
}

/** the newest copy when there is a connection, the saved one otherwise */
async function fresh(req, key) {
  const c = await caches.open(CACHE)
  try {
    const r = await fetch(req)
    if (r.ok) await c.put(key, r.clone())
    return r
  } catch (err) {
    const old = await c.match(key)
    if (old) return old
    throw err
  }
}

async function saved(req, name) {
  const hit = await caches.match(req, { ignoreVary: true })
  if (hit) return hit
  const r = await fetch(req)
  if (r.ok && name) await (await caches.open(name)).put(req, r.clone())
  return r
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = req.url
  if (/^https:\/\/fonts\.gstatic\.com\//.test(url)) return e.respondWith(saved(req, FONTS))
  if (/^https:\/\/fonts\.googleapis\.com\//.test(url)) return e.respondWith(saved(new Request(url, { mode: 'cors', credentials: 'omit' }), FONTS))
  if (!url.startsWith(ROOT)) return
  const path = url.slice(ROOT.length).split(/[?#]/)[0]
  if (path === 'version.json' || path === 'sw.js') return
  if (req.mode === 'navigate') return e.respondWith(app())
  if (path === 'showtimes.json') return e.respondWith(fresh(req, './showtimes.json'))
  if (/^assets\/.*\.json$/.test(path)) return e.respondWith(saved(req, PLANS))
  if (path.startsWith('assets/')) return e.respondWith(saved(req, CACHE))
  if (FILES.includes(path)) return e.respondWith(fresh(req, './' + path))
})
