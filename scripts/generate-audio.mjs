import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { stories, wordTokens } from '../app/stories.mjs';

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error('Set OPENAI_API_KEY to generate voice clips.');

const model = 'gpt-4o-mini-tts';
const voices = { english: 'marin', spanish: 'coral' };
const sampleRate = 24000;
const bytesPerSecond = sampleRate * 2;
const cache = join(tmpdir(), 'bay-stories-gpt-audio');
const media = fileURLToPath(new URL('../app/media/', import.meta.url));
await mkdir(cache, { recursive: true });

const english = new Map();
const spanish = new Map();
for (const story of stories) {
  for (const passage of [story.title, ...story.pages.flat()]) {
    for (const word of wordTokens(story, passage)) {
      if (!word.key) continue;
      english.set(word.key, word.text);
      spanish.set(word.spanish, word.spanish.replaceAll(' / ', ' o '));
    }
  }
}
const banks = {
  english,
  spanish,
  ...Object.fromEntries(stories.map(({ id, pages }) => [
    id, new Map(pages.map((paragraphs, index) => [index + 1, paragraphs])),
  ])),
};

let backoffUntil = 0;

function containsSpeech(pcm) {
  let audibleSamples = 0;
  for (let offset = 0; offset + 1 < pcm.length; offset += 16) {
    if (Math.abs(pcm.readInt16LE(offset)) > 300) audibleSamples += 1;
    if (audibleSamples >= 50) return true;
  }
  return false;
}

async function synthesize(bank, key, input) {
  const narration = bank !== 'english' && bank !== 'spanish';
  const language = narration ? 'english' : bank;
  const articulation = {
    english: {
      and: ['And.', 'Say only the English conjunction “and” once, at a clear, normal speaking volume.'],
      she: ['She.', 'Say only the English pronoun “she” once, at a clear, normal speaking volume.'],
      stucco: ['Stucco.', 'Say the construction word stucco clearly, pronounced STUCK-oh. Say that word once, with no other words.'],
      trowel: ['Trowel.', 'Say the construction word trowel clearly in two syllables, TROW-uhl. The first syllable rhymes with cow. Say only that word.'],
      saturday: ['Saturday.', 'Say the day of the week Saturday once in clear US English, with three syllables. Say only that word.'],
      shore: ['Shore.', 'Say the English word shore once, like the land by the water. Say only that word.'],
    },
    spanish: {
      llana: ['Llana.', 'Di la palabra llana una sola vez. Pronuncia la elle como la ye de yo, con acento mexicano. No digas ninguna otra palabra.'],
      jitomates: ['Jitomates.', 'Di la palabra jitomates una sola vez, con acento mexicano. Pronuncia las cuatro sílabas, ji-to-MA-tes. No digas ninguna otra palabra.'],
      orilla: ['Orilla.', 'Di la palabra orilla una sola vez, con acento mexicano y con las tres sílabas claras. No digas ninguna otra palabra.'],
      por: ['Por.', 'Di solamente la palabra por, una vez, con acento mexicano, a un volumen normal y claro.'],
    },
  }[language][key];
  const pronunciation = {
    a: 'Use the reduced article pronunciation uh, like in “a book.”',
    the: 'Use the reduced pronunciation thuh, like in “the book.”',
    to: 'Use the reduced pronunciation tuh, like in “to go.”',
  }[key];
  const instructions = articulation?.[1] ?? (language === 'spanish'
    ? 'Pronuncia exactamente el texto dado con acento natural del centro de México. Habla de forma clara, a un ritmo tranquilo. No agregues palabras.'
    : `Speak only the given text in natural US English. Keep the Spanish names' original pronunciation. ${narration
      ? 'Narrate warmly at an unhurried pace for an adult learning English. Read each sentence verbatim, including the final sentence. Pause briefly between sentences.'
      : `Speak the single word clearly at a comfortable pace. ${pronunciation ?? ''}`}`);

  const body = JSON.stringify({ model, voice: voices[language], input: articulation?.[0] ?? input, instructions, response_format: articulation ? 'wav' : 'pcm' });
  const path = join(cache, createHash('sha256').update(body).digest('hex'));
  const cached = await readFile(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (cached && containsSpeech(cached)) return cached;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    while (backoffUntil > Date.now()) await delay(backoffUntil - Date.now());
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(60000),
    });
    if (response.ok) {
      const audio = Buffer.from(await response.arrayBuffer());
      const pcm = articulation
        ? execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', 'pipe:1'], { input: audio })
        : audio;
      if (pcm.length % 2 !== 0 || !containsSpeech(pcm)) continue;
      await writeFile(path, pcm);
      return pcm;
    }
    const { error } = await response.json().catch(() => ({}));
    if (error?.code === 'insufficient_quota' || (response.status < 500 && response.status !== 429)) {
      throw new Error(`OpenAI speech request failed for ${key} (${response.status} ${error?.code ?? ''})`);
    }
    const retryAfter = Number(response.headers.get('retry-after'));
    backoffUntil = Math.max(backoffUntil, Date.now() + Math.max(retryAfter || 0, 2 ** attempt) * 1000);
  }
  throw new Error(`OpenAI speech request did not recover for ${key}`);
}

const jobs = Object.entries(banks).flatMap(([bank, entries]) =>
  [...entries].map(([key, input]) => ({ bank, key, input })),
);
let cursor = 0;
let completed = 0;
console.log(`Generating ${jobs.length} clips with ${model}`);
await Promise.all(Array.from({ length: 8 }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    if (Array.isArray(job.input)) {
      const paragraphs = [];
      for (const paragraph of job.input) {
        paragraphs.push(await synthesize(job.bank, job.key, paragraph));
        paragraphs.push(Buffer.alloc(bytesPerSecond * 0.18));
      }
      job.pcm = Buffer.concat(paragraphs);
    } else {
      job.pcm = await synthesize(job.bank, job.key, job.input);
    }
    completed += 1;
    if (completed % 25 === 0 || completed === jobs.length) {
      console.log(`Generated ${completed}/${jobs.length} clips`);
    }
  }
}));

const cues = { model, voices };
const padding = Buffer.alloc(bytesPerSecond * 0.06);
for (const bank of Object.keys(banks)) {
  cues[bank] = {};
  let position = 0;
  const data = jobs.filter((job) => job.bank === bank).flatMap(({ key, pcm }) => {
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
await writeFile(join(media, 'cues.json'), JSON.stringify(cues, null, 2) + '\n');
