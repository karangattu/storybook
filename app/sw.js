const base = new URL('./', self.location.href);
const prefix = `bay-stories:${base.pathname}:`;
// The Pages build replaces this development version with a content hash.
const version = 'dev';
const cacheName = `${prefix}${version}`;
const assets = [
  './',
  'styles.css',
  'app.mjs',
  'stories.mjs',
  'chinese.mjs',
  'audio.mjs',
  'manifest.webmanifest',
  'fonts/dm-sans.woff2',
  'fonts/fraunces.woff2',
  'fonts/fraunces-italic.woff2',
  'media/hero.webp',
  'media/stucco.webp',
  'media/east-palo-alto.webp',
  'media/stanford.webp',
  'media/ikea.webp',
  'media/palo-alto-baylands.webp',
  'media/icon-192.png',
  'media/icon-512.png',
  'media/cues.json',
  'media/english.mp3',
  'media/spanish.mp3',
  'media/english-gemini.mp3',
  'media/spanish-gemini.mp3',
  'media/english-kokoro.mp3',
  'media/spanish-piper.mp3',
  'media/chinese.mp3',
  'media/the-first-coat.mp3',
  'media/saturday-by-the-bay.mp3',
  'media/under-the-arches.mp3',
  'media/a-table-for-four.mp3',
  'media/wings-over-the-marsh.mp3',
].map((asset) => new URL(asset, base).href);
const offlineUrls = new Set(assets);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(assets.map((asset) => new Request(asset, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === base.origin
    && (url.pathname === base.pathname || url.pathname === `${base.pathname}index.html`)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(base.href)) ?? fetch(request),
    ));
  } else if (offlineUrls.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(request)) ?? fetch(request),
    ));
  }
});
