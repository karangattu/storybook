import { playAudio, stopAudio } from './audio.mjs';
import { stories, wordTokens } from './stories.mjs';
import { translations } from './translations.mjs';

const paths = {
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
  book: '<path d="M12 6.5C9 4.5 5.9 4 3 5v14c2.9-1 6-.5 9 1.5 3-2 6.1-2.5 9-1.5V5c-2.9-1-6-.5-9 1.5Zm0 0v14"/>',
  pin: '<path d="M20 10c0 5-8 10.5-8 10.5S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  shelf: '<rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><path d="m16 5 3.5-1 4 15-3.5 1z"/>',
  play: '<path d="M8 5v14l11-7-11-7Z" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  sound: '<path d="M10 5 5.8 9H3v6h2.8l4.2 4V5Zm4 4a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  tap: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-1a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v3.5c0 3-2 5.5-5 5.5h-2.5c-1.6 0-3.2-.8-4-2l-4-5a1.5 1.5 0 0 1 2.3-2L8 13Z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

for (const slot of document.querySelectorAll('[data-icon]')) slot.innerHTML = icon(slot.dataset.icon);

const byId = (id) => document.getElementById(id);
const library = byId('library');
const reader = byId('reader');
const title = byId('reader-title');
const panel = byId('word-panel');
const wordDetail = byId('word-detail');
const closeWord = byId('close-word');
const wordAnnouncement = byId('word-announcement');
const narration = byId('narration');
const audioError = byId('audio-error');
const englishAudio = byId('english-audio');
const spanishAudio = byId('spanish-audio');
const chineseAudio = byId('chinese-audio');
const textSize = byId('text-size');
const startReading = byId('start-reading');
const install = byId('install');
const pageStatus = byId('page-status');
const pageArt = byId('page-art');
const artDialog = byId('art-dialog');
const previousPage = byId('previous-page');
const nextPage = byId('next-page');
const bundledApp = location.origin === 'https://appassets.androidplatform.net';

let currentStory;
let currentPage = 1;
let focusedWord;
let selection;
let activeAudio;
let installPrompt;

function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(`bay-stories-${key}`);
    localStorage.setItem(`bay-stories-${key}`, value);
  } catch {
    // The reader is usable in contexts where storage is disabled.
  }
}

function applyTextSize(isLarge) {
  reader.classList.toggle('large-text', isLarge);
  textSize.setAttribute('aria-pressed', String(isLarge));
}

applyTextSize(preference('large-text') === 'true');
textSize.addEventListener('click', () => {
  const large = textSize.getAttribute('aria-pressed') === 'false';
  applyTextSize(large);
  preference('large-text', large);
});

const languageButtons = [...document.querySelectorAll('[data-reading-language]')];
const readingLanguages = { en: 'en', es: 'es-MX', zh: 'zh-Hans' };
let readingLanguage = readingLanguages[preference('reading-language')] ? preference('reading-language') : 'en';

function applyReadingLanguage(language) {
  readingLanguage = language;
  for (const button of languageButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.readingLanguage === language));
  }
  reader.classList.toggle('translated', language !== 'en');
  byId('passages').lang = readingLanguages[language];
  title.lang = readingLanguages[language];
}

applyReadingLanguage(readingLanguage);
for (const button of languageButtons) {
  button.addEventListener('click', () => {
    if (button.dataset.readingLanguage === readingLanguage) return;
    preference('reading-language', button.dataset.readingLanguage);
    clearPlayback();
    dismissWord();
    applyReadingLanguage(button.dataset.readingLanguage);
    if (currentStory) openStory(currentStory, currentPage);
  });
}

function paintAudio(button, playing = false) {
  const isStory = button === narration;
  button.innerHTML = icon(playing ? 'stop' : isStory ? 'play' : 'sound');
  button.setAttribute('aria-pressed', String(playing));
  if (isStory) button.append(playing ? 'Stop audio' : 'Listen to page');
}

for (const button of [narration, englishAudio, spanishAudio, chineseAudio]) paintAudio(button);

function clearPlayback() {
  stopAudio();
  if (activeAudio) paintAudio(activeAudio.button);
  activeAudio = undefined;
  audioError.hidden = true;
}

async function toggleAudio(button, bank, key) {
  const wasPlaying = activeAudio?.button === button;
  clearPlayback();
  if (wasPlaying) return;

  const playback = { button };
  activeAudio = playback;
  paintAudio(button, true);
  try {
    await playAudio(bank, key, () => {
      if (activeAudio === playback) clearPlayback();
    });
  } catch {
    if (activeAudio !== playback) return;
    clearPlayback();
    audioError.textContent = 'Audio could not play. Tap the sound button to try again.';
    audioError.hidden = false;
  }
}

narration.addEventListener('click', () => {
  const bank = readingLanguage === 'en'
    ? currentStory.id
    : `${currentStory.id}-${readingLanguage === 'es' ? 'spanish' : 'chinese'}`;
  toggleAudio(narration, bank, currentPage);
});
spanishAudio.addEventListener('click', () => toggleAudio(spanishAudio, currentStory.audio?.spanish ?? 'spanish', selection.word.spanish));
englishAudio.addEventListener('click', () => toggleAudio(englishAudio, currentStory.audio?.english ?? 'english', selection.word.key));
chineseAudio.addEventListener('click', () => toggleAudio(chineseAudio, 'chinese', selection.word.chinese));
window.addEventListener('pagehide', clearPlayback);

function setWordFocus(button) {
  if (focusedWord) focusedWord.tabIndex = -1;
  button.tabIndex = 0;
  focusedWord = button;
}

function dismissWord(restoreFocus = false) {
  if (!selection) return;
  if (activeAudio?.button !== narration) clearPlayback();
  selection.button.setAttribute('aria-pressed', 'false');
  if (restoreFocus) selection.button.focus({ preventScroll: true });
  selection = undefined;
  panel.classList.remove('has-word');
  reader.classList.remove('has-word');
  byId('word-placeholder').hidden = false;
  wordDetail.hidden = true;
  closeWord.hidden = true;
  wordAnnouncement.textContent = '';
}

closeWord.addEventListener('click', () => dismissWord(true));
byId('expand-art').addEventListener('click', () => {
  dismissWord();
  const enlarged = byId('enlarged-art');
  enlarged.src = pageArt.src;
  enlarged.lang = pageArt.lang;
  enlarged.alt = pageArt.alt;
  artDialog.showModal();
});
artDialog.addEventListener('click', (event) => {
  if (event.target === artDialog || event.target.id === 'enlarged-art') artDialog.close();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !byId('install-dialog').open) dismissWord(true);
});

function showWord(word, button) {
  dismissWord();
  clearPlayback();
  setWordFocus(button);
  selection = { word, button };
  button.setAttribute('aria-pressed', 'true');
  byId('selected-word').textContent = word.text;
  const phrase = byId('phrase-context');
  phrase.textContent = word.phrase ? `In “${word.phrase}”` : '';
  phrase.hidden = !word.phrase;
  byId('translation').textContent = word.spanish;
  byId('pronunciation').textContent = word.pronunciation;
  byId('chinese-translation').textContent = word.chinese;
  wordAnnouncement.replaceChildren(`${word.text}. Mexican Spanish. `);
  const spanish = document.createElement('span');
  spanish.lang = 'es-MX';
  spanish.textContent = word.spanish;
  const chinese = document.createElement('span');
  chinese.lang = 'zh-Hans';
  chinese.textContent = word.chinese;
  wordAnnouncement.append(spanish, `. English pronunciation ${word.pronunciation}. Simplified Chinese. `, chinese);
  byId('word-placeholder').hidden = true;
  wordDetail.hidden = false;
  closeWord.hidden = false;
  panel.classList.add('has-word');
  reader.classList.add('has-word');

  if (getComputedStyle(panel).position === 'fixed') {
    const overlap = button.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
    if (overlap > -16) window.scrollBy(0, overlap + 16);
  }
}

function writeWords(container, text, words) {
  const tokens = wordTokens(currentStory, text);
  const opening = /[“‘(]+$/u;
  const closing = /^[”’).,!?:;…]+/u;
  const nodes = [document.createTextNode(tokens[0].text.replace(opening, ''))];
  for (let index = 1; index < tokens.length; index += 2) {
    const token = tokens[index];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word';
    button.tabIndex = -1;
    button.setAttribute('aria-controls', 'word-detail');
    button.setAttribute('aria-pressed', 'false');
    button.textContent = token.text;
    button.addEventListener('click', () => showWord(token, button));
    words.push(button);

    const before = tokens[index - 1].text.match(opening)?.[0] ?? '';
    const following = tokens[index + 1].text;
    const after = following.match(closing)?.[0] ?? '';
    const unit = document.createElement('span');
    unit.className = 'word-unit';
    unit.append(before, button, after);
    nodes.push(unit, document.createTextNode(following.slice(after.length).replace(opening, '')));
  }
  container.replaceChildren(...nodes);
}

reader.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step || !event.target.matches('.word') || event.altKey || event.metaKey || event.ctrlKey) return;
  const words = [...reader.querySelectorAll('.word')];
  const next = words[words.indexOf(event.target) + step];
  if (!next) return;
  event.preventDefault();
  setWordFocus(next);
  next.focus();
});

function storyHref(story, page = 1) {
  return page === 1 ? `#${story.id}` : `#${story.id}/${page}`;
}

function storyRoute(fragment) {
  const [id, number] = fragment?.split('/') ?? [];
  const story = stories.find(({ id: storyId }) => storyId === id);
  const page = Number(number);
  return {
    story,
    page: Number.isInteger(page) && page > 0 && page <= story?.pages.length ? page : 1,
  };
}

function openStory(story, page) {
  currentStory = story;
  currentPage = page;
  pageArt.src = `media/pages/${story.cover}-${page}.webp`;
  pageArt.lang = readingLanguages[readingLanguage];
  pageArt.alt = story.illustrations[page - 1][readingLanguage];
  const translated = readingLanguage === 'en' ? undefined : translations[story.id];
  byId('reader-place').replaceChildren();
  byId('reader-place').insertAdjacentHTML('beforeend', icon('pin'));
  byId('reader-place').append(translated?.places[readingLanguage] ?? story.place);
  byId('reader-place').lang = readingLanguages[readingLanguage];
  const words = [];
  focusedWord = undefined;
  if (translated) title.textContent = translated.titles[readingLanguage];
  else writeWords(title, story.title, words);
  const pageTexts = translated?.[readingLanguage]?.[page - 1] ?? story.pages[page - 1];
  const paragraphs = pageTexts.map((text) => {
    const paragraph = document.createElement('p');
    if (translated) paragraph.textContent = text;
    else writeWords(paragraph, text, words);
    return paragraph;
  });
  const passages = byId('passages');
  passages.lang = readingLanguages[readingLanguage];
  passages.replaceChildren(...paragraphs);
  const firstWord = words.find((word) => word.closest('#passages')) ?? words[0];
  if (firstWord) setWordFocus(firstWord);

  pageStatus.textContent = `Page ${page} of ${story.pages.length}`;
  previousPage.hidden = page === 1;
  if (page > 1) previousPage.href = storyHref(story, page - 1);
  if (page < story.pages.length) {
    nextPage.href = storyHref(story, page + 1);
    nextPage.textContent = 'Next page';
  } else {
    const next = stories[stories.indexOf(story) + 1];
    nextPage.href = next ? storyHref(next) : '#stories';
    nextPage.innerHTML = icon('book');
    nextPage.append(next ? `Next story · ${next.title}` : 'Back to all stories');
  }
  preference('last-story', storyHref(story, page).slice(1));
}

function renderRoute(focus) {
  if (artDialog.open) artDialog.close();
  const name = location.hash.slice(1);
  const { story, page } = storyRoute(name);
  const turningPage = !reader.hidden && currentStory === story;
  clearPlayback();
  dismissWord();
  reader.hidden = !story;
  library.hidden = Boolean(story);
  let destination;
  if (story) {
    destination = turningPage ? pageStatus : title;
    openStory(story, page);
    document.title = `${story.title} · Bay Stories`;
  } else {
    const last = storyRoute(preference('last-story'));
    startReading.href = storyHref(last.story ?? stories[0], last.page);
    startReading.lastElementChild.textContent = last.story ? 'Continue reading' : 'Start reading';
    destination = byId(name === 'stories' ? 'shelf-title' : 'library-title');
    document.title = 'Bay Stories';
  }
  if (focus) destination.focus({ preventScroll: true });
  if (name === 'stories') destination.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}

for (const story of stories) {
  const link = document.createElement('a');
  link.className = 'story-card';
  link.href = storyHref(story);
  const cover = document.createElement('img');
  cover.src = `media/${story.cover}.webp`;
  cover.alt = '';
  cover.width = 900;
  cover.height = 507;
  cover.decoding = 'async';
  const copy = document.createElement('div');
  copy.className = 'card-copy';
  const place = document.createElement('p');
  place.className = 'card-place';
  place.innerHTML = icon('pin');
  place.append(story.place);
  const heading = document.createElement('h3');
  heading.textContent = story.title;
  const summary = document.createElement('p');
  summary.className = 'card-description';
  summary.textContent = story.description;
  const level = document.createElement('p');
  level.className = 'card-level';
  level.textContent = story.level === 'intermediate' ? 'Intermediate' : 'Beginner';
  copy.append(place, heading, summary, level);
  link.dataset.level = story.level;
  link.append(cover, copy);
  byId('story-grid').append(link);
}

const levelButtons = [...document.querySelectorAll('[data-reading-level]')];
const readingLevels = ['beginner', 'intermediate', 'all'];
let readingLevel = readingLevels.includes(preference('reading-level')) ? preference('reading-level') : 'beginner';

function applyReadingLevel(level) {
  readingLevel = level;
  for (const button of levelButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.readingLevel === level));
  }
  for (const card of document.querySelectorAll('.story-card')) {
    card.hidden = level !== 'all' && card.dataset.level !== level;
  }
}

applyReadingLevel(readingLevel);
for (const button of levelButtons) {
  button.addEventListener('click', () => {
    preference('reading-level', button.dataset.readingLevel);
    applyReadingLevel(button.dataset.readingLevel);
  });
}

window.addEventListener('hashchange', () => renderRoute(true));
renderRoute(false);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  install.hidden = true;
});
if (bundledApp || matchMedia('(display-mode: standalone)').matches) install.hidden = true;
install.addEventListener('click', async () => {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = undefined;
    try {
      await prompt.prompt();
      return;
    } catch {
      // Show the browser menu path if the saved prompt is no longer valid.
    }
  }
  byId('install-dialog').showModal();
});

if (!bundledApp && 'serviceWorker' in navigator) {
  const serviceWorker = navigator.serviceWorker;
  let hadController = Boolean(serviceWorker.controller);
  let reloading = false;
  serviceWorker.addEventListener('controllerchange', () => {
    if (!serviceWorker.controller) return;
    if (hadController && !reloading) {
      reloading = true;
      location.reload();
    }
    hadController = true;
  });

  const registration = serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) registration.then((worker) => worker.update()).catch(() => {});
  });
  registration.catch(() => {});
}
