import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { stories } from '../app/stories.mjs';

test('the Pages build bundles the app and changes the offline cache when audio changes', async (t) => {
  const { buildPwa } = await import('../scripts/build-pwa.mjs').catch((error) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    assert.fail('The static Pages build is missing');
  });
  const temp = await mkdtemp(join(tmpdir(), 'bay-stories-pages-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const source = join(temp, 'source');
  const output = join(temp, 'pages');
  await cp(new URL('../app/', import.meta.url), source, { recursive: true });
  await mkdir(output);
  await writeFile(join(output, 'old-file.html'), 'stale output');

  await buildPwa(source, output);
  const worker = await readFile(join(output, 'sw.js'), 'utf8');
  assert.match(worker, /const version = '[0-9a-f]{16}';/);
  assert.ok(!(await readdir(output)).includes('old-file.html'));
  const manifest = JSON.parse(await readFile(join(output, 'manifest.webmanifest'), 'utf8'));
  const installAssets = ['manifest.webmanifest', ...manifest.icons.map(({ src }) => src)];
  const storyAssets = stories.flatMap(({ id, cover, audio, pages }) => [
    ...pages.map((_, index) => `media/pages/${cover}-${index + 1}.webp`),
    `media/${cover}.webp`, `media/${id}.mp3`, `media/${id}-spanish.mp3`, `media/${id}-chinese.mp3`,
    `media/${audio?.english ?? 'english'}.mp3`, `media/${audio?.spanish ?? 'spanish'}.mp3`,
  ]);
  for (const asset of new Set(['index.html', 'reader-state.mjs', 'chinese.mjs', 'translations.mjs', 'media/hero.webp', 'media/cues.json', 'media/chinese.mp3', ...installAssets, ...storyAssets])) {
    if (asset !== 'index.html') {
      assert.ok(worker.includes(`'${asset}'`), `Asset is missing from the offline cache: ${asset}`);
    }
    assert.deepEqual(await readFile(join(output, asset)), await readFile(join(source, asset)));
  }
  await writeFile(join(source, 'media/english.mp3'), 'replaced audio');
  await buildPwa(source, output);
  assert.notEqual(await readFile(join(output, 'sw.js'), 'utf8'), worker);
});

test('the worker activates only after it has the complete versioned bundle', async () => {
  const source = await readFile(new URL('../app/sw.js', import.meta.url), 'utf8');
  const events = new Map();
  const log = [];
  const base = 'https://example.test/storybook/';
  let failPrecache = true;
  runInNewContext(source, {
    Request,
    URL,
    self: {
      location: { href: `${base}sw.js` },
      addEventListener: (name, listener) => events.set(name, listener),
      skipWaiting: async () => log.push('skip waiting'),
      clients: {
        claim: async () => log.push('claim'),
        matchAll: async () => [
          { focused: true, url: `${base}?test=1#the-first-coat/2`, navigate: async (url) => log.push(url) },
          { focused: false, url: `${base}#under-the-arches`, navigate: async () => log.push('unfocused') },
        ],
      },
    },
    caches: {
      open: async () => ({
        addAll: async (requests) => {
          assert.ok(requests.length > 1);
          for (const request of requests) {
            assert.equal(new URL(request.url).searchParams.get('v'), 'dev');
            assert.equal(request.cache, 'reload');
          }
          if (failPrecache) throw new Error('Asset unavailable');
          log.push('precached');
        },
      }),
      keys: async () => ['bay-stories:/storybook/:old', 'bay-stories:/storybook/:dev', 'other-app'],
      match: async (url, { cacheName }) => url === base && cacheName.endsWith(':old'),
      delete: async (name) => log.push(`delete ${name}`),
    },
  });
  const dispatch = (name) => new Promise((resolve) => events.get(name)({ waitUntil: resolve }));

  await assert.rejects(dispatch('install'), /Asset unavailable/);
  assert.deepEqual(log, []);
  failPrecache = false;
  await dispatch('install');
  await dispatch('activate');
  assert.deepEqual(log, [
    'precached', 'skip waiting', 'delete bay-stories:/storybook/:old', 'claim',
    `${base}?test=1&v=dev#the-first-coat/2`,
  ]);
});
