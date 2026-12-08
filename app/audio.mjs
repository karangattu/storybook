let context;
let currentSource;
let request = 0;
const files = new Map();
let narrationBank;

function load(file, decode) {
  if (!files.has(file)) {
    const pending = fetch(new URL(`media/${file}`, import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
        return decode(response);
      })
      .catch((error) => {
        if (files.get(file) === pending) files.delete(file);
        throw error;
      });
    files.set(file, pending);
  }
  return files.get(file);
}

export function stopAudio() {
  request += 1;
  if (!currentSource) return;
  currentSource.onended = null;
  currentSource.stop();
  currentSource.disconnect();
  currentSource = undefined;
}

export async function playAudio(bank, key, onEnd) {
  stopAudio();
  const currentRequest = request;
  const isWordBank = bank.startsWith('english') || bank.startsWith('spanish') || bank === 'chinese';
  if (!isWordBank && narrationBank !== bank) {
    if (narrationBank) files.delete(`${narrationBank}.mp3`);
    narrationBank = bank;
  }
  context ??= new AudioContext({ sampleRate: 24000 });
  const [cues, sound] = await Promise.all([
    load('cues.json', (response) => response.json()),
    load(`${bank}.mp3`, async (response) => context.decodeAudioData(await response.arrayBuffer())),
    context.resume(),
  ]);
  if (currentRequest !== request) return;

  const [start, duration] = cues[bank][key];
  const source = context.createBufferSource();
  source.buffer = sound;
  source.connect(context.destination);
  source.onended = () => {
    source.disconnect();
    currentSource = undefined;
    onEnd();
  };
  source.start(0, start, duration);
  currentSource = source;
}
