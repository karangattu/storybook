import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chromeCopy,
  clearStoryWords,
  loadProgress,
  loadStoryWords,
  nextStoryForLevel,
  recordLookedUpWord,
  recordProgress,
  shouldScrollToStory,
  storyProgressBadge,
  storyResumePage,
} from '../app/reader-state.mjs';
import { stories, wordTokens } from '../app/stories.mjs';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

test('wordTokens groups all words in a matched phrase and isolates repeated occurrences', () => {
  const firstCoat = stories.find((story) => story.id === 'the-first-coat');
  const tokens = wordTokens(firstCoat, 'Hold it at an angle, not at an angle twice.');
  const phraseWords = tokens.filter((token) => token.phrase === 'at an angle');
  assert.equal(phraseWords.length, 6);
  assert.ok(phraseWords.every((token) => Number.isInteger(token.phraseGroup)));
  const firstGroup = phraseWords.slice(0, 3).map((token) => token.phraseGroup);
  const secondGroup = phraseWords.slice(3, 6).map((token) => token.phraseGroup);
  assert.equal(new Set(firstGroup).size, 1);
  assert.equal(new Set(secondGroup).size, 1);
  assert.notEqual(firstGroup[0], secondGroup[0]);
});

test('nextStoryForLevel stays within the selected reading level and handles all-stories mode', () => {
  const beginnerStories = stories.filter((story) => story.level === 'beginner');
  const intermediateStories = stories.filter((story) => story.level === 'intermediate');
  const lastBeginner = beginnerStories.at(-1);
  const firstIntermediate = intermediateStories[0];
  const lastIntermediate = intermediateStories.at(-1);

  assert.equal(nextStoryForLevel(stories, beginnerStories[0], 'beginner')?.id, beginnerStories[1].id);
  assert.equal(nextStoryForLevel(stories, lastBeginner, 'beginner'), undefined);
  assert.equal(nextStoryForLevel(stories, lastBeginner, 'all')?.id, firstIntermediate.id);
  assert.equal(nextStoryForLevel(stories, firstIntermediate, 'beginner')?.id, intermediateStories[1].id);
  assert.equal(nextStoryForLevel(stories, lastIntermediate, 'intermediate'), undefined);
});

test('chromeCopy returns localized strings for en, es, and zh with en fallback', () => {
  assert.equal(chromeCopy('en').listenToPage, 'Listen to page');
  assert.equal(chromeCopy('es').listenToPage, 'Escuchar página');
  assert.equal(chromeCopy('zh').listenToPage, '朗读本页');
  assert.equal(chromeCopy('es').pageStatus(2, 4), 'Página 2 de 4');
  assert.equal(chromeCopy('zh').pageStatus(2, 4), '第 2 页，共 4 页');
  assert.equal(chromeCopy('fr').allStories, 'All stories');
});

test('per-story progress tracks resume page, completion, and tolerates bad storage', () => {
  const storage = memoryStorage({ 'bay-stories-progress': '{not valid json' });
  assert.deepEqual(loadProgress(storage), {});

  recordProgress('the-first-coat', 1, 4, storage);
  let entry = loadProgress(storage)['the-first-coat'];
  assert.equal(storyResumePage(entry, 4), 1);
  assert.equal(storyProgressBadge(entry, 4), null);

  recordProgress('the-first-coat', 3, 4, storage);
  entry = loadProgress(storage)['the-first-coat'];
  assert.equal(storyResumePage(entry, 4), 3);
  assert.deepEqual(storyProgressBadge(entry, 4), { kind: 'in-progress', text: 'Page 3 of 4' });

  recordProgress('the-first-coat', 4, 4, storage);
  entry = loadProgress(storage)['the-first-coat'];
  assert.equal(storyResumePage(entry, 4), 1);
  assert.deepEqual(storyProgressBadge(entry, 4), { kind: 'completed', text: 'Completed' });

  recordProgress('the-first-coat', 2, 4, storage);
  entry = loadProgress(storage)['the-first-coat'];
  assert.equal(entry.completed, true);
  assert.equal(storyResumePage(entry, 4), 1);

  const throwingStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  assert.deepEqual(loadProgress(throwingStorage), {});
  assert.doesNotThrow(() => recordProgress('the-first-coat', 2, 4, throwingStorage));
});

test('looked-up words deduplicate per story, preserve phrase context, and clear cleanly', () => {
  const storage = memoryStorage();
  const base = { text: 'back', key: 'back', spanish: 'atrás', pronunciation: 'bak', chinese: '向后' };
  const idiom = { ...base, spanish: 'se hacen para atrás', phrase: 'step back' };

  recordLookedUpWord('the-first-coat', base, storage);
  recordLookedUpWord('the-first-coat', base, storage);
  recordLookedUpWord('the-first-coat', idiom, storage);
  recordLookedUpWord('saturday-by-the-bay', base, storage);

  const firstCoatWords = loadStoryWords('the-first-coat', storage);
  assert.equal(firstCoatWords.length, 2);
  assert.equal(firstCoatWords[1].phrase, 'step back');
  assert.equal(loadStoryWords('saturday-by-the-bay', storage).length, 1);

  clearStoryWords('the-first-coat', storage);
  assert.deepEqual(loadStoryWords('the-first-coat', storage), []);
  assert.equal(loadStoryWords('saturday-by-the-bay', storage).length, 1);
});

test('shouldScrollToStory focuses story content on page turns and resumed pages, not fresh page 1 opens', () => {
  assert.equal(shouldScrollToStory({ turningPage: false, page: 1 }), false);
  assert.equal(shouldScrollToStory({ turningPage: true, page: 2 }), true);
  assert.equal(shouldScrollToStory({ turningPage: true, page: 1 }), true);
  assert.equal(shouldScrollToStory({ turningPage: false, page: 3 }), true);
});
