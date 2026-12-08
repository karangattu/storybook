import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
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
  const storyAssets = stories.flatMap(({ id, cover, audio }) => [
    `media/${cover}.webp`, `media/${id}.mp3`,
    `media/${audio?.english ?? 'english'}.mp3`, `media/${audio?.spanish ?? 'spanish'}.mp3`,
  ]);
  for (const asset of new Set(['index.html', 'chinese.mjs', 'media/cues.json', 'media/chinese.mp3', ...storyAssets])) {
    if (asset !== 'index.html') {
      assert.ok(worker.includes(`'${asset}'`), `Asset is missing from the offline cache: ${asset}`);
    }
    assert.deepEqual(await readFile(join(output, asset)), await readFile(join(source, asset)));
  }
  await writeFile(join(source, 'media/english.mp3'), 'replaced audio');
  await buildPwa(source, output);
  assert.notEqual(await readFile(join(output, 'sw.js'), 'utf8'), worker);
});
