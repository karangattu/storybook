import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { stories, wordTokens } from '../app/stories.mjs';

if (!process.env.GEMINI_API_KEY) {
  try {
    process.loadEnvFile(new URL('../.env', import.meta.url));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error('Set GEMINI_API_KEY to generate Gemini voice clips.');

const model = 'gemini-3.1-flash-tts-preview';
const voices = { english: 'Sulafat', spanish: 'Aoede' };
const sampleRate = 24000;
const bytesPerSecond = sampleRate * 2;
const cache = join(tmpdir(), 'bay-stories-gemini-audio');
const media = fileURLToPath(new URL('../app/media/', import.meta.url));
await mkdir(cache, { recursive: true });

const geminiStories = stories.filter((story) => story.audio?.english === 'english-gemini');
const english = new Map();
const spanish = new Map();
for (const story of geminiStories) {
  for (const passage of [story.title, ...story.pages.flat()]) {
    for (const word of wordTokens(story, passage)) {
      if (!word.key) continue;
      english.set(word.key, word.text);
      spanish.set(word.spanish, word.spanish.replaceAll(' / ', ' o '));
    }
  }
}

const banks = {
  'english-gemini': english,
  'spanish-gemini': spanish,
  ...Object.fromEntries(geminiStories.map(({ id, pages }) => [
    id, new Map(pages.map((paragraphs, index) => [index + 1, paragraphs])),
  ])),
};

let nextSlot = 0;
let backoffUntil = 0;

async function waitSlot() {
  const now = Date.now();
  const scheduled = Math.max(now, nextSlot, backoffUntil);
  nextSlot = scheduled + 6200;
  if (scheduled > now) await delay(scheduled - now);
}

function containsSpeech(pcm, minSamples = 20) {
  let audibleSamples = 0;
  for (let offset = 0; offset + 1 < pcm.length; offset += 16) {
    if (Math.abs(pcm.readInt16LE(offset)) > 300) audibleSamples += 1;
    if (audibleSamples >= minSamples) return true;
  }
  return false;
}

function trimSilence(pcm) {
  const margin = Math.floor(sampleRate * 0.04) * 2;
  let start = 0;
  while (start + 1 < pcm.length && Math.abs(pcm.readInt16LE(start)) <= 250) start += 2;
  let end = pcm.length;
  while (end - 2 >= start && Math.abs(pcm.readInt16LE(end - 2)) <= 250) end -= 2;
  if (end <= start) return pcm;
  return pcm.subarray(Math.max(0, start - margin), Math.min(pcm.length, end + margin));
}

function toPcm(raw, mimeType = '') {
  if (raw.length >= 44 && raw.subarray(0, 4).toString('ascii') === 'RIFF'
    && raw.readUInt16LE(22) === 1 && raw.readUInt32LE(24) === sampleRate && raw.readUInt16LE(34) === 16) {
    let offset = 12;
    while (offset + 8 <= raw.length) {
      const id = raw.subarray(offset, offset + 4).toString('ascii');
      const size = raw.readUInt32LE(offset + 4);
      if (id === 'data') return raw.subarray(offset + 8, Math.min(raw.length, offset + 8 + size));
      offset += 8 + size + (size % 2);
    }
  }
  if (mimeType.includes('wav')) {
    return execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'wav', '-i', 'pipe:0', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', 'pipe:1',
    ], { input: raw });
  }
  return raw;
}

function splitSegments(pcm, minGapSec = 0.45, thresh = 300) {
  const winBytes = Math.floor(sampleRate * 0.02) * 2;
  const marginBytes = Math.floor(sampleRate * 0.04) * 2;
  const frames = [];
  for (let i = 0; i + winBytes <= pcm.length; i += winBytes) {
    let peak = 0;
    for (let j = 0; j < winBytes; j += 2) {
      const v = Math.abs(pcm.readInt16LE(i + j));
      if (v > peak) peak = v;
    }
    frames.push(peak > thresh);
  }
  const minGapFrames = Math.ceil(minGapSec / 0.02);
  const ranges = [];
  let inSpeech = false;
  let start = 0;
  let silentRun = 0;
  for (let i = 0; i < frames.length; i += 1) {
    if (frames[i]) {
      if (!inSpeech) {
        inSpeech = true;
        start = i;
      }
      silentRun = 0;
    } else if (inSpeech) {
      silentRun += 1;
      if (silentRun >= minGapFrames) {
        ranges.push([start, i - silentRun + 1]);
        inSpeech = false;
      }
    }
  }
  if (inSpeech) ranges.push([start, frames.length]);
  return ranges.map(([a, b]) => {
    const startByte = Math.max(0, a * winBytes - marginBytes);
    const endByte = Math.min(pcm.length - (pcm.length % 2), b * winBytes + marginBytes);
    return pcm.subarray(startByte, endByte);
  });
}

function cachePath(bank, key, input, voice) {
  return join(cache, createHash('sha256').update(JSON.stringify({ model, voice, bank, key, input })).digest('hex'));
}

async function readCached(bank, key, input, voice) {
  const cached = await readFile(cachePath(bank, key, input, voice)).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  return cached && containsSpeech(cached) ? cached : undefined;
}

async function callGeminiTts(voice, prompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voice },
        },
      },
    },
  });

  let reason = 'unknown error';
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await waitSlot();
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body,
        signal: AbortSignal.timeout(90_000),
      });
    } catch (error) {
      reason = error.message;
      backoffUntil = Math.max(backoffUntil, Date.now() + Math.min(30_000, 2 ** attempt * 1000));
      nextSlot = Math.max(nextSlot, backoffUntil);
      continue;
    }

    if (response.status === 429 || response.status >= 500) {
      const errorText = await response.text();
      const match = errorText.match(/retry in ([\d.]+)s/i);
      const retryAfter = Number(response.headers.get('retry-after')) || (match ? Number(match[1]) : 0);
      const waitMs = retryAfter > 0 ? Math.ceil(retryAfter * 1000) + 500 : Math.min(30_000, 2 ** attempt * 1000);
      reason = `HTTP ${response.status}`;
      backoffUntil = Math.max(backoffUntil, Date.now() + waitMs);
      nextSlot = Math.max(nextSlot, backoffUntil);
      continue;
    }

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(`Gemini TTS failed (${response.status}): ${payload.error?.message ?? 'unknown error'}`);
    }

    const part = payload.candidates?.[0]?.content?.parts?.find((entry) => entry.inlineData?.data);
    if (!part) {
      reason = 'missing inlineData audio';
      continue;
    }

    const pcm = toPcm(Buffer.from(part.inlineData.data, 'base64'), part.inlineData.mimeType);
    if (pcm.length % 2 !== 0 || !containsSpeech(pcm)) {
      reason = 'silent or malformed PCM';
      continue;
    }
    return pcm;
  }
  throw new Error(`Could not generate Gemini speech: ${reason}`);
}

function singleWordPrompt(bank, key, input) {
  if (bank === 'spanish-gemini') {
    return `Di solamente esta traducción en español natural del centro de México una sola vez, a un ritmo claro y tranquilo, sin agregar palabras: ${input}`;
  }
  const overrides = {
    a: 'Say only the English indefinite article "a" once, pronounced softly as "uh", with no other words.',
    the: 'Say only the English article "the" once, pronounced softly as "thuh", with no other words.',
    to: 'Say only the English word "to" once, pronounced cleanly as "tuh", with no other words.',
    ikea: 'Say only the store name "IKEA" once, clearly in US English as eye-KEE-uh, with no other words.',
  };
  return overrides[key] ?? `Say only this single US English word once, clearly at a comfortable pace, with no other words: ${input}`;
}

function batchPrompt(bank, items) {
  const joined = items.map(([, text]) => `${text}.`).join(' ... ');
  if (bank === 'spanish-gemini') {
    return `Di solamente las siguientes traducciones en español natural del centro de México en orden, haciendo una pausa silenciosa de 1.5 segundos después de cada punto. No agregues palabras: ${joined}`;
  }
  return `Say only the following US English words in order, pausing for 1.5 seconds of complete silence after each period. Read no extra words: ${joined}`;
}

function validBatch(segments, count) {
  if (segments.length !== count) return false;
  return segments.every((seg) => {
    const dur = seg.length / bytesPerSecond;
    return seg.length % 2 === 0 && containsSpeech(seg) && dur >= 0.08 && dur <= 4.5;
  });
}

async function synthesizeWordGroup(bank, items, results, onDone) {
  const language = bank === 'spanish-gemini' ? 'spanish' : 'english';
  const voice = voices[language];

  if (items.length === 1) {
    const [key, input] = items[0];
    const prompt = singleWordPrompt(bank, key, input);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const pcm = trimSilence(await callGeminiTts(voice, prompt));
      const dur = pcm.length / bytesPerSecond;
      if (pcm.length % 2 === 0 && containsSpeech(pcm) && dur >= 0.08 && dur <= 5.0) {
        await writeFile(cachePath(bank, key, input, voice), pcm);
        results.set(key, pcm);
        onDone(1);
        return;
      }
    }
    throw new Error(`Could not verify single clip ${bank}/${key}`);
  }

  const pcm = await callGeminiTts(voice, batchPrompt(bank, items));
  let segments = splitSegments(pcm, 0.45);
  if (!validBatch(segments, items.length)) {
    const altGap = segments.length < items.length ? 0.35 : 0.65;
    segments = splitSegments(pcm, altGap);
  }
  if (validBatch(segments, items.length)) {
    for (let i = 0; i < items.length; i += 1) {
      const [key, input] = items[i];
      await writeFile(cachePath(bank, key, input, voice), segments[i]);
      results.set(key, segments[i]);
    }
    onDone(items.length);
    return;
  }

  const mid = Math.ceil(items.length / 2);
  await synthesizeWordGroup(bank, items.slice(0, mid), results, onDone);
  await synthesizeWordGroup(bank, items.slice(mid), results, onDone);
}

async function synthesizePage(bank, key, paragraphs, onDone) {
  const voice = voices.english;
  const cached = await readCached(bank, key, paragraphs, voice);
  if (cached) {
    onDone(1);
    return cached;
  }
  const text = paragraphs.join('\n\n');
  const prompt = `Narrate warmly at an unhurried, clear pace in natural US English for an adult learning English. Keep Spanish names like Rosa and Carlos with natural Spanish pronunciation. Pause briefly between sentences and paragraphs. Read verbatim with no extra words:\n\n${text}`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const pcm = trimSilence(await callGeminiTts(voice, prompt));
    if (pcm.length % 2 === 0 && containsSpeech(pcm) && pcm.length / bytesPerSecond >= 15) {
      await writeFile(cachePath(bank, key, paragraphs, voice), pcm);
      onDone(1);
      return pcm;
    }
  }
  throw new Error(`Could not verify narration ${bank}/${key}`);
}

const isolatedEnglishKeys = new Set(['a', 'the', 'to', 'ikea']);
const bankPcm = {};
let totalItems = 0;
for (const entries of Object.values(banks)) totalItems += entries.size;
let completedItems = 0;
function onDone(count) {
  completedItems += count;
  console.log(`Generated ${completedItems}/${totalItems} clips`);
}

const tasks = [];
for (const [bank, entries] of Object.entries(banks)) {
  const results = new Map();
  bankPcm[bank] = results;
  if (bank !== 'english-gemini' && bank !== 'spanish-gemini') {
    for (const [key, paragraphs] of entries) {
      tasks.push(async () => {
        results.set(key, await synthesizePage(bank, key, paragraphs, onDone));
      });
    }
    continue;
  }

  const voice = voices[bank === 'spanish-gemini' ? 'spanish' : 'english'];
  const uncached = [];
  for (const [key, input] of entries) {
    const cached = await readCached(bank, key, input, voice);
    if (cached) {
      results.set(key, cached);
      completedItems += 1;
    } else if (bank === 'english-gemini' && isolatedEnglishKeys.has(key)) {
      tasks.push(() => synthesizeWordGroup(bank, [[key, input]], results, onDone));
    } else {
      uncached.push([key, input]);
    }
  }
  for (let i = 0; i < uncached.length; i += 15) {
    const batch = uncached.slice(i, i + 15);
    tasks.push(() => synthesizeWordGroup(bank, batch, results, onDone));
  }
}

console.log(`Generating ${totalItems} Gemini clips with ${model} (${tasks.length} queued tasks, ${completedItems} cached)`);
let cursor = 0;
await Promise.all(Array.from({ length: 2 }, async () => {
  while (cursor < tasks.length) {
    const task = tasks[cursor++];
    await task();
  }
}));

const cuesPath = join(media, 'cues.json');
const existingCues = await readFile(cuesPath, 'utf8').then(JSON.parse).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return {};
});
const cues = { ...existingCues, gemini: { model, voices } };
const padding = Buffer.alloc(bytesPerSecond * 0.06);
for (const [bank, entries] of Object.entries(banks)) {
  cues[bank] = {};
  let position = 0;
  const data = [...entries.keys()].flatMap((key) => {
    const pcm = bankPcm[bank].get(key);
    const length = pcm.length + padding.length * 2;
    cues[bank][key] = [position / bytesPerSecond, length / bytesPerSecond];
    position += length;
    return [padding, pcm, padding];
  });
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1',
    '-i', 'pipe:0', '-b:a', '48k', join(media, `${bank}.mp3`),
  ], { input: Buffer.concat(data) });
}
await writeFile(cuesPath, JSON.stringify(cues, null, 2) + '\n');
console.log('Updated Gemini audio banks and cues.json');
