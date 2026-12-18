const base = new URL('./', self.location.href);
const prefix = `bay-stories:${base.pathname}:`;
// The Pages build replaces this development version with a content hash.
const version = 'dev';
const cacheName = `${prefix}${version}`;
const assets = [
  './',
  'styles.css',
  'app.mjs',
  'reader-state.mjs',
  'stories.mjs',
  'chinese.mjs',
  'translations.mjs',
  'audio.mjs',
  'manifest.webmanifest',
  'fonts/dm-sans.woff2',
  'fonts/fraunces.woff2',
  'fonts/fraunces-italic.woff2',
  'media/stucco.webp',
  'media/east-palo-alto.webp',
  'media/stanford.webp',
  'media/ikea.webp',
  'media/palo-alto-baylands.webp',
  'media/pages/stucco-1.webp',
  'media/pages/stucco-2.webp',
  'media/pages/stucco-3.webp',
  'media/pages/stucco-4.webp',
  'media/pages/east-palo-alto-1.webp',
  'media/pages/east-palo-alto-2.webp',
  'media/pages/east-palo-alto-3.webp',
  'media/pages/east-palo-alto-4.webp',
  'media/pages/stanford-1.webp',
  'media/pages/stanford-2.webp',
  'media/pages/stanford-3.webp',
  'media/pages/stanford-4.webp',
  'media/pages/ikea-1.webp',
  'media/pages/ikea-2.webp',
  'media/pages/ikea-3.webp',
  'media/pages/ikea-4.webp',
  'media/pages/palo-alto-baylands-1.webp',
  'media/pages/palo-alto-baylands-2.webp',
  'media/pages/palo-alto-baylands-3.webp',
  'media/pages/palo-alto-baylands-4.webp',
  'media/storybook-192.png',
  'media/storybook-512.png',
  'media/storybook-maskable.png',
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
  'media/the-first-coat-spanish.mp3',
  'media/the-first-coat-chinese.mp3',
  'media/saturday-by-the-bay-spanish.mp3',
  'media/saturday-by-the-bay-chinese.mp3',
  'media/under-the-arches-spanish.mp3',
  'media/under-the-arches-chinese.mp3',
  'media/a-table-for-four-spanish.mp3',
  'media/a-table-for-four-chinese.mp3',
  'media/wings-over-the-marsh-spanish.mp3',
  'media/wings-over-the-marsh-chinese.mp3',
  'media/earthquake-1906.webp',
  'media/golden-gate-bridge.webp',
  'media/angel-island.webp',
  'media/ferry-building.webp',
  'media/under-bay.webp',
  'media/pages/earthquake-1906-1.webp',
  'media/pages/earthquake-1906-2.webp',
  'media/pages/earthquake-1906-3.webp',
  'media/pages/earthquake-1906-4.webp',
  'media/pages/golden-gate-bridge-1.webp',
  'media/pages/golden-gate-bridge-2.webp',
  'media/pages/golden-gate-bridge-3.webp',
  'media/pages/golden-gate-bridge-4.webp',
  'media/pages/angel-island-1.webp',
  'media/pages/angel-island-2.webp',
  'media/pages/angel-island-3.webp',
  'media/pages/angel-island-4.webp',
  'media/pages/ferry-building-1.webp',
  'media/pages/ferry-building-2.webp',
  'media/pages/ferry-building-3.webp',
  'media/pages/ferry-building-4.webp',
  'media/pages/under-bay-1.webp',
  'media/pages/under-bay-2.webp',
  'media/pages/under-bay-3.webp',
  'media/pages/under-bay-4.webp',
  'media/english-intermediate.mp3',
  'media/spanish-intermediate.mp3',
  'media/the-night-the-city-shook.mp3',
  'media/the-night-the-city-shook-spanish.mp3',
  'media/the-night-the-city-shook-chinese.mp3',
  'media/building-the-golden-gate.mp3',
  'media/building-the-golden-gate-spanish.mp3',
  'media/building-the-golden-gate-chinese.mp3',
  'media/poems-on-the-wall.mp3',
  'media/poems-on-the-wall-spanish.mp3',
  'media/poems-on-the-wall-chinese.mp3',
  'media/morning-at-the-ferry-building.mp3',
  'media/morning-at-the-ferry-building-spanish.mp3',
  'media/morning-at-the-ferry-building-chinese.mp3',
  'media/under-the-bay.mp3',
  'media/under-the-bay-spanish.mp3',
  'media/under-the-bay-chinese.mp3',
  'media/little-garage.webp',
  'media/great-hangars.webp',
  'media/secret-doors.webp',
  'media/pages/little-garage-1.webp',
  'media/pages/little-garage-2.webp',
  'media/pages/little-garage-3.webp',
  'media/pages/little-garage-4.webp',
  'media/pages/great-hangars-1.webp',
  'media/pages/great-hangars-2.webp',
  'media/pages/great-hangars-3.webp',
  'media/pages/great-hangars-4.webp',
  'media/pages/secret-doors-1.webp',
  'media/pages/secret-doors-2.webp',
  'media/pages/secret-doors-3.webp',
  'media/pages/secret-doors-4.webp',
  'media/english-south-bay.mp3',
  'media/spanish-south-bay.mp3',
  'media/two-friends-and-a-garage.mp3',
  'media/two-friends-and-a-garage-spanish.mp3',
  'media/two-friends-and-a-garage-chinese.mp3',
  'media/the-great-hangars.mp3',
  'media/the-great-hangars-spanish.mp3',
  'media/the-great-hangars-chinese.mp3',
  'media/the-house-with-secret-doors.mp3',
  'media/the-house-with-secret-doors-spanish.mp3',
  'media/the-house-with-secret-doors-chinese.mp3',
  'media/santa-clara-depot.webp',
  'media/cupertino-apricots.webp',
  'media/milpitas-ridge.webp',
  'media/los-gatos-train.webp',
  'media/fremont-niles-cinema.webp',
  'media/oakland-lake-merritt.webp',
  'media/berkeley-campanile.webp',
  'media/alameda-pinball.webp',
  'media/sunnyvale-cannery.webp',
  'media/gilroy-garlic.webp',
  'media/richmond-shipyard.webp',
  'media/livermore-lightbulb.webp',
  'media/pages/santa-clara-depot-1.webp',
  'media/pages/santa-clara-depot-2.webp',
  'media/pages/santa-clara-depot-3.webp',
  'media/pages/santa-clara-depot-4.webp',
  'media/pages/cupertino-apricots-1.webp',
  'media/pages/cupertino-apricots-2.webp',
  'media/pages/cupertino-apricots-3.webp',
  'media/pages/cupertino-apricots-4.webp',
  'media/pages/milpitas-ridge-1.webp',
  'media/pages/milpitas-ridge-2.webp',
  'media/pages/milpitas-ridge-3.webp',
  'media/pages/milpitas-ridge-4.webp',
  'media/pages/los-gatos-train-1.webp',
  'media/pages/los-gatos-train-2.webp',
  'media/pages/los-gatos-train-3.webp',
  'media/pages/los-gatos-train-4.webp',
  'media/pages/fremont-niles-cinema-1.webp',
  'media/pages/fremont-niles-cinema-2.webp',
  'media/pages/fremont-niles-cinema-3.webp',
  'media/pages/fremont-niles-cinema-4.webp',
  'media/pages/oakland-lake-merritt-1.webp',
  'media/pages/oakland-lake-merritt-2.webp',
  'media/pages/oakland-lake-merritt-3.webp',
  'media/pages/oakland-lake-merritt-4.webp',
  'media/pages/berkeley-campanile-1.webp',
  'media/pages/berkeley-campanile-2.webp',
  'media/pages/berkeley-campanile-3.webp',
  'media/pages/berkeley-campanile-4.webp',
  'media/pages/alameda-pinball-1.webp',
  'media/pages/alameda-pinball-2.webp',
  'media/pages/alameda-pinball-3.webp',
  'media/pages/alameda-pinball-4.webp',
  'media/pages/sunnyvale-cannery-1.webp',
  'media/pages/sunnyvale-cannery-2.webp',
  'media/pages/sunnyvale-cannery-3.webp',
  'media/pages/sunnyvale-cannery-4.webp',
  'media/pages/gilroy-garlic-1.webp',
  'media/pages/gilroy-garlic-2.webp',
  'media/pages/gilroy-garlic-3.webp',
  'media/pages/gilroy-garlic-4.webp',
  'media/pages/richmond-shipyard-1.webp',
  'media/pages/richmond-shipyard-2.webp',
  'media/pages/richmond-shipyard-3.webp',
  'media/pages/richmond-shipyard-4.webp',
  'media/pages/livermore-lightbulb-1.webp',
  'media/pages/livermore-lightbulb-2.webp',
  'media/pages/livermore-lightbulb-3.webp',
  'media/pages/livermore-lightbulb-4.webp',
  'media/english-bay-beginner.mp3',
  'media/spanish-bay-beginner.mp3',
  'media/english-bay-intermediate.mp3',
  'media/spanish-bay-intermediate.mp3',
  'media/the-tiny-train-depot.mp3',
  'media/the-tiny-train-depot-spanish.mp3',
  'media/the-tiny-train-depot-chinese.mp3',
  'media/the-last-apricot-tree.mp3',
  'media/the-last-apricot-tree-spanish.mp3',
  'media/the-last-apricot-tree-chinese.mp3',
  'media/kites-above-the-ridge.mp3',
  'media/kites-above-the-ridge-spanish.mp3',
  'media/kites-above-the-ridge-chinese.mp3',
  'media/the-steam-train-in-the-park.mp3',
  'media/the-steam-train-in-the-park-spanish.mp3',
  'media/the-steam-train-in-the-park-chinese.mp3',
  'media/the-silent-movie-piano.mp3',
  'media/the-silent-movie-piano-spanish.mp3',
  'media/the-silent-movie-piano-chinese.mp3',
  'media/pedal-boat-on-lake-merritt.mp3',
  'media/pedal-boat-on-lake-merritt-spanish.mp3',
  'media/pedal-boat-on-lake-merritt-chinese.mp3',
  'media/music-from-the-tower.mp3',
  'media/music-from-the-tower-spanish.mp3',
  'media/music-from-the-tower-chinese.mp3',
  'media/queen-of-the-pinball-arcade.mp3',
  'media/queen-of-the-pinball-arcade-spanish.mp3',
  'media/queen-of-the-pinball-arcade-chinese.mp3',
  'media/the-cannery-whistle.mp3',
  'media/the-cannery-whistle-spanish.mp3',
  'media/the-cannery-whistle-chinese.mp3',
  'media/the-july-harvest.mp3',
  'media/the-july-harvest-spanish.mp3',
  'media/the-july-harvest-chinese.mp3',
  'media/welding-at-yard-three.mp3',
  'media/welding-at-yard-three-spanish.mp3',
  'media/welding-at-yard-three-chinese.mp3',
  'media/the-bulb-that-never-went-out.mp3',
  'media/the-bulb-that-never-went-out-spanish.mp3',
  'media/the-bulb-that-never-went-out-chinese.mp3',
];

function versionedUrl(url) {
  const versioned = new URL(url);
  versioned.searchParams.set('v', version);
  return versioned.href;
}

function isReaderPage(url) {
  return url.origin === base.origin
    && (url.pathname === base.pathname || url.pathname === `${base.pathname}index.html`);
}

const offlineUrls = new Map(assets.map((asset) => {
  const url = new URL(asset, base);
  return [url.href, versionedUrl(url)];
}));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...offlineUrls.values()].map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const oldCaches = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== cacheName);
    const oldShells = await Promise.all(oldCaches.map((name) => caches.match(base.href, { cacheName: name })));
    await Promise.all(oldCaches.map((name) => caches.delete(name)));
    await self.clients.claim();
    if (!oldShells.some(Boolean)) return;

    // Only the old, unversioned shell needs a worker-initiated reload.
    const windows = await self.clients.matchAll({ type: 'window' });
    const readers = windows.filter((window) => window.focused && isReaderPage(new URL(window.url)));
    const client = readers.find((reader) => !new URL(reader.url).hash) ?? readers[0];
    if (client) {
      // The navigation can fetch from this worker only after activation completes.
      client.navigate(versionedUrl(client.url)).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const offlineUrl = request.mode === 'navigate' && isReaderPage(url)
    ? offlineUrls.get(base.href)
    : offlineUrls.get(url.href);
  if (!offlineUrl) return;
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(offlineUrl)) ?? fetch(request),
  ));
});
