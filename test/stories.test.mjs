import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

async function storiesModule() {
  return import('../app/stories.mjs').catch((error) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    assert.fail('The story catalogue and word lookups are missing');
  });
}

test('each story has four substantial pages and word help throughout', async () => {
  const { stories, wordTokens } = await storiesModule();
  assert.deepEqual(stories.map(({ id }) => id), [
    'the-first-coat', 'saturday-by-the-bay', 'under-the-arches', 'a-table-for-four', 'wings-over-the-marsh',
    'two-friends-and-a-garage', 'the-great-hangars', 'the-house-with-secret-doors',
    'the-tiny-train-depot', 'the-last-apricot-tree', 'kites-above-the-ridge', 'the-steam-train-in-the-park',
    'the-silent-movie-piano', 'pedal-boat-on-lake-merritt', 'music-from-the-tower', 'queen-of-the-pinball-arcade',
    'the-night-the-city-shook', 'building-the-golden-gate', 'poems-on-the-wall', 'morning-at-the-ferry-building', 'under-the-bay',
    'the-cannery-whistle', 'the-july-harvest', 'welding-at-yard-three', 'the-bulb-that-never-went-out',
  ]);
  for (const story of stories) {
    assert.ok(story.pages?.length >= 4, `Missing reading pages for ${story.title}`);
    for (const page of story.pages) {
      const length = page.join(' ').match(/\p{L}+(?:[’'-]\p{L}+)*/gu).length;
      assert.ok(length >= 100, `Page too short in ${story.title}: ${length} words`);
    }
    for (const passage of [story.title, ...story.pages.flat()]) {
      const tokens = wordTokens(story, passage);
      assert.equal(tokens.map(({ text }) => text).join(''), passage);
      const words = tokens.filter(({ pronunciation }) => pronunciation);
      assert.equal(words.length, passage.match(/\p{L}+(?:[’'-]\p{L}+)*/gu).length);
      for (const word of words) {
        assert.ok(word.spanish, `Missing Spanish for ${word.text}`);
        assert.match(word.chinese ?? '', /\p{Script=Han}/u, `Missing Chinese for ${word.text} in ${story.title}`);
      }
    }
  }
});

test('stories are labelled by level and intermediate pages are longer', async () => {
  const { stories } = await storiesModule();
  assert.deepEqual(stories.map(({ level }) => level), [
    ...Array(16).fill('beginner'),
    ...Array(9).fill('intermediate'),
  ]);
  for (const story of stories.filter(({ level }) => level === 'intermediate')) {
    for (const page of story.pages) {
      const length = page.join(' ').match(/\p{L}+(?:[’'-]\p{L}+)*/gu).length;
      assert.ok(length >= 150, `Intermediate page too short in ${story.title}: ${length} words`);
    }
  }
});

test('each story can be read in full in Mexican Spanish and Simplified Chinese', async () => {
  const { stories } = await storiesModule();
  const { translations } = await import('../app/translations.mjs').catch((error) => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    assert.fail('The full story translations are missing');
  });
  for (const story of stories) {
    const translated = translations[story.id];
    assert.ok(translated, `Missing translations for ${story.title}`);
    assert.ok(translated.titles.es, `Missing Spanish title for ${story.title}`);
    assert.match(translated.titles.zh, /\p{Script=Han}/u, `Missing Chinese title for ${story.title}`);
    assert.ok(translated.places.es && translated.places.zh, `Missing translated place for ${story.title}`);
    for (const language of ['es', 'zh']) {
      assert.equal(translated[language].length, story.pages.length, `Missing ${language} pages for ${story.title}`);
      translated[language].forEach((page, pageIndex) => {
        assert.equal(page.length, story.pages[pageIndex].length, `Missing ${language} paragraphs on page ${pageIndex + 1} of ${story.title}`);
        page.forEach((paragraph, paragraphIndex) => {
          assert.ok(paragraph.trim().length >= 20, `Short ${language} paragraph on page ${pageIndex + 1} of ${story.title}`);
          assert.notEqual(paragraph, story.pages[pageIndex][paragraphIndex], `Untranslated ${language} paragraph on page ${pageIndex + 1} of ${story.title}`);
          if (language === 'zh') assert.match(paragraph, /\p{Script=Han}/u, `Missing Chinese text on page ${pageIndex + 1} of ${story.title}`);
        });
      });
    }
  }
});

test('word lookups retain apostrophes, distinguish senses and explain phrases', async () => {
  const { stories, wordTokens } = await storiesModule();
  const [stucco, eastPaloAlto, stanford, ikea, baylands] = stories;
  const find = (story, text, target) => wordTokens(story, text).find((word) => word.text === target);
  assert.equal(find(stucco, 'His trowel.', 'trowel').spanish, 'llana');
  assert.equal(find(stucco, 'They step back.', 'back').spanish, 'se hacen para atrás');
  assert.equal(find(eastPaloAlto, 'I’m taking my grandson.', 'I’m').spanish, 'voy a');
  assert.equal(find(stanford, 'She writes down a new goal.', 'down').spanish, 'anota');
  assert.equal(find(stanford, 'Lucía nods.', 'Lucía').spanish, 'Lucía');
  assert.equal(find(ikea, 'They need furniture.', 'furniture').spanish, 'muebles');
  assert.equal(find(ikea, 'The IKEA store.', 'IKEA').spanish, 'IKEA');
  assert.equal(find(ikea, 'A paper measuring tape.', 'measuring').spanish, 'cinta métrica');
  assert.equal(find(ikea, 'A leaf that folds down.', 'down').spanish, 'se dobla');
  assert.equal(find(baylands, 'A black-necked stilt.', 'stilt').spanish, 'candelero americano');
  assert.equal(find(stucco, 'His trowel.', 'trowel').chinese, '抹泥刀');
  assert.equal(find(ikea, 'Mugs of coffee.', 'coffee').chinese, '咖啡');
  assert.equal(find(baylands, 'Brown feathers.', 'Brown').chinese, '棕色的');
  assert.equal(find(baylands, 'A black-necked stilt.', 'stilt').chinese, '黑颈长脚鹬');
  const apricots = stories.find(({ id }) => id === 'the-last-apricot-tree');
  const lakeMerritt = stories.find(({ id }) => id === 'pedal-boat-on-lake-merritt');
  const lightbulb = stories.find(({ id }) => id === 'the-bulb-that-never-went-out');
  assert.equal(find(apricots, 'Fresh apricots.', 'apricots').spanish, 'chabacanos');
  assert.equal(find(apricots, 'Fresh apricots.', 'apricots').chinese, '杏子');
  assert.equal(find(lakeMerritt, 'Beef empanadas.', 'empanadas').spanish, 'empanadas');
  assert.equal(find(lakeMerritt, 'Beef empanadas.', 'empanadas').chinese, '馅饼');
  assert.equal(find(lightbulb, 'The carbon-filament bulb.', 'carbon-filament').spanish, 'filamento de carbono');
  assert.equal(find(lightbulb, 'The carbon-filament bulb.', 'carbon-filament').chinese, '碳丝');
});

test('all word pronunciations and story narrations have bundled audio cues', async () => {
  const { stories, wordTokens } = await storiesModule();
  const cues = JSON.parse(await readFile(new URL('../app/media/cues.json', import.meta.url)));
  assert.equal(cues.model, 'gpt-realtime-2.1-mini');
  assert.deepEqual(cues.voices, { english: 'marin', spanish: 'coral' });
  assert.equal(cues.gemini?.model, 'gemini-3.1-flash-tts-preview');
  assert.deepEqual(cues.gemini?.voices, { english: 'Sulafat', spanish: 'Aoede' });
  const banks = new Set(stories.flatMap(({ id, audio }) => [id, `${id}-spanish`, `${id}-chinese`, audio?.english ?? 'english', audio?.spanish ?? 'spanish']));
  banks.add('chinese');
  for (const bank of banks) {
    assert.ok((await stat(new URL(`../app/media/${bank}.mp3`, import.meta.url))).size > 10000);
    for (const [start, duration] of Object.values(cues[bank])) {
      assert.ok(start >= 0 && duration > 0);
    }
  }
  for (const story of stories) {
    const englishBank = story.audio?.english ?? 'english';
    const spanishBank = story.audio?.spanish ?? 'spanish';
    for (const index of story.pages.keys()) {
      assert.ok(cues[story.id][index + 1], `Missing narration for ${story.title} page ${index + 1}`);
      assert.ok(cues[`${story.id}-spanish`][index + 1], `Missing Spanish narration for ${story.title} page ${index + 1}`);
      assert.ok(cues[`${story.id}-chinese`][index + 1], `Missing Chinese narration for ${story.title} page ${index + 1}`);
    }
    for (const passage of [story.title, ...story.pages.flat()]) {
      for (const word of wordTokens(story, passage).filter(({ pronunciation }) => pronunciation)) {
        assert.ok(cues[englishBank][word.key], `Missing English audio for ${word.key}`);
        assert.ok(cues[spanishBank][word.spanish], `Missing Spanish audio for ${word.spanish}`);
        assert.ok(cues.chinese[word.chinese], `Missing Chinese audio for ${word.chinese}`);
      }
    }
  }
});

test('every reading page has a distinct illustration and localized alt text', async () => {
  const { stories } = await storiesModule();
  const seen = new Set();
  for (const story of stories) {
    assert.equal(story.illustrations.length, story.pages.length);
    for (const [index, alt] of story.illustrations.entries()) {
      const name = `${story.cover}-${index + 1}.webp`;
      const bytes = await readFile(new URL(`../app/media/pages/${name}`, import.meta.url));
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
      assert.ok(bytes.length > 5000, name);
      const digest = createHash('sha256').update(bytes).digest('hex');
      assert.ok(!seen.has(digest), `Repeated page art: ${name}`);
      seen.add(digest);
      assert.ok(alt.en.trim() && alt.es.trim(), name);
      assert.notEqual(alt.en, alt.es);
      assert.match(alt.zh, /\p{Script=Han}/u, name);
    }
  }
});

test('every story cover has valid WebP artwork', async () => {
  const { stories } = await storiesModule();
  for (const slug of stories.map(({ cover }) => cover)) {
    const file = new URL(`../app/media/${slug}.webp`, import.meta.url);
    assert.ok((await stat(file)).size > 5000, `Cover artwork too small: ${slug}.webp`);
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF', `Missing RIFF header in ${slug}.webp`);
    assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WEBP', `Missing WEBP header in ${slug}.webp`);
  }
});
