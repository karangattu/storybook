import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

async function storiesModule() {
  return import('../app/stories.mjs').catch((error) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    assert.fail('The story catalogue and word lookups are missing');
  });
}

test('each of the three stories has four substantial pages and word help throughout', async () => {
  const { stories, wordTokens } = await storiesModule();
  assert.equal(stories.length, 3);
  assert.deepEqual(stories.map(({ id }) => id), ['the-first-coat', 'saturday-by-the-bay', 'under-the-arches']);
  for (const story of stories) {
    assert.ok(story.pages?.length >= 4, `Missing reading pages for ${story.title}`);
    for (const page of story.pages) {
      const length = page.join(' ').match(/\p{L}+(?:[’']\p{L}+)*/gu).length;
      assert.ok(length >= 100, `Page too short in ${story.title}: ${length} words`);
    }
    for (const passage of [story.title, ...story.pages.flat()]) {
      const tokens = wordTokens(story, passage);
      assert.equal(tokens.map(({ text }) => text).join(''), passage);
      const words = tokens.filter(({ pronunciation }) => pronunciation);
      assert.equal(words.length, passage.match(/\p{L}+(?:[’']\p{L}+)*/gu).length);
      for (const word of words) assert.ok(word.spanish, `Missing Spanish for ${word.text}`);
    }
  }
});

test('word lookups retain apostrophes, distinguish senses and explain phrases', async () => {
  const { stories, wordTokens } = await storiesModule();
  const [stucco, eastPaloAlto, stanford] = stories;
  const find = (story, text, target) => wordTokens(story, text).find((word) => word.text === target);
  assert.equal(find(stucco, 'His trowel.', 'trowel').spanish, 'llana');
  assert.equal(find(stucco, 'They step back.', 'back').spanish, 'se hacen para atrás');
  assert.equal(find(eastPaloAlto, 'I’m taking my grandson.', 'I’m').spanish, 'voy a');
  assert.equal(find(stanford, 'She writes down a new goal.', 'down').spanish, 'anota');
  assert.equal(find(stanford, 'Lucía nods.', 'Lucía').spanish, 'Lucía');
});

test('all word pronunciations and story narrations have bundled audio cues', async () => {
  const { stories, wordTokens } = await storiesModule();
  const cues = JSON.parse(await readFile(new URL('../app/media/cues.json', import.meta.url)));
  assert.equal(cues.model, 'gpt-realtime-2.1-mini');
  assert.deepEqual(cues.voices, { english: 'marin', spanish: 'coral' });
  for (const bank of ['english', 'spanish', ...stories.map(({ id }) => id)]) {
    assert.ok((await stat(new URL(`../app/media/${bank}.mp3`, import.meta.url))).size > 10000);
    for (const [start, duration] of Object.values(cues[bank])) {
      assert.ok(start >= 0 && duration > 0);
    }
  }
  for (const story of stories) {
    for (const index of story.pages.keys()) {
      assert.ok(cues[story.id][index + 1], `Missing narration for ${story.title} page ${index + 1}`);
    }
    for (const passage of [story.title, ...story.pages.flat()]) {
      for (const word of wordTokens(story, passage).filter(({ pronunciation }) => pronunciation)) {
        assert.ok(cues.english[word.key], `Missing English audio for ${word.key}`);
        assert.ok(cues.spanish[word.spanish], `Missing Spanish audio for ${word.spanish}`);
      }
    }
  }
});
