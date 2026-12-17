const PROGRESS_KEY = 'bay-stories-progress';
const WORDS_KEY = 'bay-stories-words';
const MAX_SAVED_WORDS = 50;

const CHROME_COPY = {
  en: {
    allStories: 'All stories',
    largerText: 'Larger text',
    listenToPage: 'Listen to page',
    stopAudio: 'Stop audio',
    pageStatus: (page, total) => `Page ${page} of ${total}`,
    previousPage: 'Previous page',
    nextPage: 'Next page',
    nextStory: (title) => `Next story · ${title}`,
    backToAllStories: 'Back to all stories',
    enlargeArt: 'Enlarge illustration',
    closeArt: 'Close illustration',
    readingControls: 'Reading controls',
    storyPages: 'Story pages',
    readStoryIn: 'Read the story in',
    audioError: 'Audio could not play. Tap the sound button to try again.',
    reviewTitle: 'Words you looked up',
    reviewHint: 'Tap a speaker to hear each word again.',
    clearWords: 'Clear',
    hearEnglish: (word) => `Hear ${word} in English`,
    hearSpanish: (meaning) => `Hear ${meaning} in Mexican Spanish`,
    hearChinese: (meaning) => `Hear ${meaning} in Mandarin Chinese`,
  },
  es: {
    allStories: 'Todas las historias',
    largerText: 'Texto más grande',
    listenToPage: 'Escuchar página',
    stopAudio: 'Detener audio',
    pageStatus: (page, total) => `Página ${page} de ${total}`,
    previousPage: 'Página anterior',
    nextPage: 'Siguiente página',
    nextStory: (title) => `Siguiente historia · ${title}`,
    backToAllStories: 'Volver a todas las historias',
    enlargeArt: 'Ampliar ilustración',
    closeArt: 'Cerrar ilustración',
    readingControls: 'Controles de lectura',
    storyPages: 'Páginas de la historia',
    readStoryIn: 'Leer la historia en',
    audioError: 'No se pudo reproducir el audio. Toca el botón de sonido para intentarlo de nuevo.',
    reviewTitle: 'Palabras que consultaste',
    reviewHint: 'Toca un altavoz para escuchar cada palabra de nuevo.',
    clearWords: 'Borrar',
    hearEnglish: (word) => `Escuchar ${word} en inglés`,
    hearSpanish: (meaning) => `Escuchar ${meaning} en español de México`,
    hearChinese: (meaning) => `Escuchar ${meaning} en chino mandarín`,
  },
  zh: {
    allStories: '全部故事',
    largerText: '放大字体',
    listenToPage: '朗读本页',
    stopAudio: '停止朗读',
    pageStatus: (page, total) => `第 ${page} 页，共 ${total} 页`,
    previousPage: '上一页',
    nextPage: '下一页',
    nextStory: (title) => `下一个故事 · ${title}`,
    backToAllStories: '返回全部故事',
    enlargeArt: '放大插图',
    closeArt: '关闭插图',
    readingControls: '阅读控制',
    storyPages: '故事页码',
    readStoryIn: '选择阅读语言',
    audioError: '无法播放音频，请点击声音按钮重试。',
    reviewTitle: '你查过的词',
    reviewHint: '点击喇叭按钮再次收听每个词。',
    clearWords: '清除',
    hearEnglish: (word) => `听英语读音：${word}`,
    hearSpanish: (meaning) => `听墨西哥西班牙语：${meaning}`,
    hearChinese: (meaning) => `听中文普通话：${meaning}`,
  },
};

export function chromeCopy(language) {
  return CHROME_COPY[language] ?? CHROME_COPY.en;
}

export function nextStoryForLevel(stories, currentStory, readingLevel) {
  if (!currentStory) return undefined;
  let pool = stories;
  if (readingLevel !== 'all') {
    const targetLevel = currentStory.level === readingLevel ? readingLevel : currentStory.level;
    pool = stories.filter((story) => story.level === targetLevel);
  }
  const index = pool.findIndex((story) => story.id === currentStory.id);
  return index >= 0 ? pool[index + 1] : undefined;
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function readJsonMap(key, storage = defaultStorage()) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonMap(key, value, storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write failures in restricted environments.
  }
}

export function loadProgress(storage = defaultStorage()) {
  return readJsonMap(PROGRESS_KEY, storage);
}

export function recordProgress(storyId, page, totalPages, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const previous = progress[storyId] && typeof progress[storyId] === 'object' ? progress[storyId] : {};
  const clampedPage = Math.max(1, Math.min(page, totalPages));
  progress[storyId] = {
    page: clampedPage,
    maxPage: Math.max(Number(previous.maxPage) || 0, clampedPage),
    completed: Boolean(previous.completed || clampedPage >= totalPages),
  };
  writeJsonMap(PROGRESS_KEY, progress, storage);
  return progress;
}

export function storyResumePage(progressEntry, totalPages) {
  if (!progressEntry || progressEntry.completed) return 1;
  const page = Number(progressEntry.page);
  return Number.isInteger(page) && page > 1 && page <= totalPages ? page : 1;
}

export function storyProgressBadge(progressEntry, totalPages) {
  if (!progressEntry) return null;
  if (progressEntry.completed) return { kind: 'completed', text: 'Completed' };
  const page = Number(progressEntry.page) || 1;
  const maxPage = Number(progressEntry.maxPage) || 1;
  if (page > 1 || maxPage > 1) {
    return { kind: 'in-progress', text: `Page ${Math.min(page, totalPages)} of ${totalPages}` };
  }
  return null;
}

export function loadStoryWords(storyId, storage = defaultStorage()) {
  const allWords = readJsonMap(WORDS_KEY, storage);
  const list = allWords[storyId];
  return Array.isArray(list) ? list : [];
}

export function recordLookedUpWord(storyId, word, storage = defaultStorage()) {
  const allWords = readJsonMap(WORDS_KEY, storage);
  const current = Array.isArray(allWords[storyId]) ? allWords[storyId] : [];
  const entry = {
    text: word.text,
    key: word.key,
    spanish: word.spanish,
    pronunciation: word.pronunciation,
    chinese: word.chinese,
    phrase: word.phrase ?? '',
  };
  const signature = (item) => `${item.key}|${item.spanish}|${item.phrase ?? ''}`;
  const targetSig = signature(entry);
  const existingIndex = current.findIndex((item) => signature(item) === targetSig);
  let next;
  if (existingIndex >= 0) {
    next = [...current];
    next[existingIndex] = entry;
  } else {
    next = [...current, entry].slice(-MAX_SAVED_WORDS);
  }
  allWords[storyId] = next;
  writeJsonMap(WORDS_KEY, allWords, storage);
  return next;
}

export function clearStoryWords(storyId, storage = defaultStorage()) {
  const allWords = readJsonMap(WORDS_KEY, storage);
  delete allWords[storyId];
  writeJsonMap(WORDS_KEY, allWords, storage);
}

export function shouldScrollToStory({ turningPage, page }) {
  return Boolean(turningPage || page > 1);
}
