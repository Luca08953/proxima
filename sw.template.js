// Generated from sw.template.js by build.mjs. Makes the app work without internet.
const SHELL = 'shell-__VERSION__', AUDIO = 'audio';
const files = __SHELL__, sounds = __AUDIO__;
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', ...files].map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== AUDIO) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'cache-audio') e.waitUntil((async () => {
  const c = await caches.open(AUDIO), have = new Set((await c.keys()).map(r => r.url)), want = new Set(sounds.map(s => new URL(s, self.registration.scope).href));
  for (const u of have) if (!want.has(u)) await c.delete(u);
  const todo = [...want].filter(u => !have.has(u));
  while (todo.length) await Promise.all(todo.splice(0, 6).map(u => c.add(u).catch(() => {})));
})()); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
