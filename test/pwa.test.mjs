import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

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
  for (const asset of ['index.html', 'media/ikea.webp', 'media/english.mp3', 'media/spanish.mp3', 'media/english-gemini.mp3', 'media/spanish-gemini.mp3', 'media/cues.json']) {
    if (asset.startsWith('media/')) {
      assert.ok(worker.includes(`'${asset}'`), `Asset is missing from the offline cache: ${asset}`);
    }
    assert.deepEqual(await readFile(join(output, asset)), await readFile(join(source, asset)));
  }
  for (const id of ['the-first-coat', 'saturday-by-the-bay', 'under-the-arches', 'a-table-for-four']) {
    const narration = `media/${id}.mp3`;
    assert.ok(worker.includes(`'${narration}'`), `Narration is missing from the offline cache: ${narration}`);
    assert.deepEqual(await readFile(join(output, narration)), await readFile(join(source, narration)));
  }

  await writeFile(join(source, 'media/english.mp3'), 'replaced audio');
  await buildPwa(source, output);
  assert.notEqual(await readFile(join(output, 'sw.js'), 'utf8'), worker);
});
