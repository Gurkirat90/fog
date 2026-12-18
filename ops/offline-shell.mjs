// Build a scope-specific cache of public shell files. API traffic always goes to the network.
import { readdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const assets = (await readdir('build/web/assets')).sort().map(name => './assets/' + name);
const version = createHash('sha256').update(await readFile('build/web/index.html')).update(assets.join('|')).digest('hex').slice(0,16);
await writeFile('build/web/sw.js', `
const prefix = 'fog-shell:' + self.registration.scope + ':';
const name = prefix + '${version}';
const home = self.registration.scope;
const files = ${JSON.stringify(['./',...assets])}.map(f => new URL(f,home).href);
self.addEventListener('install', event => event.waitUntil((async () => {
  await (await caches.open(name)).addAll(files);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !files.includes(event.request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); } catch { return await cache.match(home) || Response.error(); }
    }
    return await cache.match(event.request) || fetch(event.request);
  })());
});
`);
