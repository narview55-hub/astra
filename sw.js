// Astra's offline helper.
// It keeps a copy of the app on the phone, so she opens with no signal, and it adds
// two headers that let the AI engine use more than one processor core.
const SHELL = 'astra-shell-v4';
const FILES = ['./', 'index.html', 'manifest.json', 'icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('astra-shell') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function isolate(r) {
  if (!r || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

// In Sandbox she does not even look for a newer copy of herself.
const sealed = async () => !!(await caches.match('sandbox', { cacheName: 'astra-flags' }));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Only the app's own files. Her brain and hearing are stored by the app itself.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  const fresh = sealed().then(s => s ? Promise.reject(Error('sandbox')) : fetch(e.request)).then(async r => {
    if (r.ok && r.type === 'basic') await (await caches.open(SHELL)).put(key, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));            // quietly picks up a newer version for next time
  e.respondWith((async () => {
    const saved = await (await caches.open(SHELL)).match(key, { ignoreSearch: true });
    return isolate(saved || await fresh.catch(() => fetch(e.request)));  // the saved copy first, so she opens at once
  })());
});
