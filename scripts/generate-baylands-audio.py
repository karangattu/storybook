# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["kokoro-onnx==0.6.1", "piper-tts==1.9.0"]
# ///
import json
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import numpy as np
from kokoro_onnx import Kokoro
from piper_tts import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / '.cache' / 'bay-stories-voices'
cache.mkdir(parents=True, exist_ok=True)
kokoro_url = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'
piper_url = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/'


def model_file(url, name):
    path = cache / name
    if not path.exists():
        print(f'Downloading {name}', flush=True)
        with TemporaryDirectory(dir=cache) as temp:
            partial = Path(temp) / name
            with urlopen(url + name, timeout=60) as response, partial.open('wb') as output:
                shutil.copyfileobj(response, output)
            partial.replace(path)
    return path


kokoro = Kokoro(str(model_file(kokoro_url, 'kokoro-v1.0.onnx')),
                str(model_file(kokoro_url, 'voices-v1.0.bin')))
piper = PiperVoice.load(model_file(piper_url, 'es_MX-claude-high.onnx'),
                        model_file(piper_url, 'es_MX-claude-high.onnx.json'))
piper_config = SynthesisConfig(length_scale=1.10)


def english(text):
    phonemes = kokoro.tokenizer.phonemize(text, lang='en-us')
    for default, spoken in [('ˈævɑːsɪt', 'ˈævəsɛt'), ('ˈɪzəbˌɛl', 'isabˈɛl'), ('təmˈɑːz', 'tomˈɑs')]:
        phonemes = phonemes.replace(default, spoken)
    samples, _ = kokoro.create(phonemes, voice='af_heart', speed=0.90, is_phonemes=True)
    return (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()


def spanish(text):
    return b''.join(chunk.audio_int16_bytes for chunk in piper.synthesize(text, piper_config))


def pack(output, clips, rate):
    pcm = bytearray()
    positions = {}
    padding = bytes(int(rate * 0.08) * 2)
    for key, clip in clips:
        if not np.any(np.abs(np.frombuffer(clip, dtype='<i2').astype(np.int32)) > 300):
            raise ValueError(f'Silent audio for {output.stem}/{key}')
        padded = padding + clip + padding
        positions[key] = [len(pcm) / (rate * 2), len(padded) / (rate * 2)]
        pcm.extend(padded)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate),
                    '-ac', '1', '-i', 'pipe:0', '-b:a', '48k', str(output)],
                   input=pcm, check=True)
    print(f'Generated {len(positions)} clips for {output.stem}', flush=True)
    return positions


story_id = 'wings-over-the-marsh'
pages, english_words, spanish_words = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories, wordTokens } from './app/stories.mjs';
    const story = stories.find(({ id }) => id === process.argv[1]);
    const words = [story.title, ...story.pages.flat()]
      .flatMap((passage) => wordTokens(story, passage).filter(({ key }) => key));
    const english = Object.fromEntries(words.map(({ key, text }) => [key, text]));
    const spanish = Object.fromEntries(words.map(({ spanish }) => [spanish, spanish.replaceAll(' / ', ' o ')]));
    console.log(JSON.stringify([story.pages, english, spanish]));
    ''', story_id,
], cwd=root))

cues_path = media / 'cues.json'
cues = json.loads(cues_path.read_text(encoding='utf-8'))
paragraph_pause = bytes(24000 // 4 * 2)
with TemporaryDirectory(dir=root) as temp:
    output = Path(temp)
    cues[story_id] = pack(output / f'{story_id}.mp3', (
        (index, paragraph_pause.join(map(english, paragraphs)))
        for index, paragraphs in enumerate(pages, start=1)
    ), 24000)
    cues['english-kokoro'] = pack(output / 'english-kokoro.mp3',
                                 ((key, english(word)) for key, word in english_words.items()), 24000)
    cues['spanish-piper'] = pack(output / 'spanish-piper.mp3',
                                ((key, spanish(word)) for key, word in spanish_words.items()),
                                piper.config.sample_rate)
    (output / cues_path.name).write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for file in output.iterdir():
        file.replace(media / file.name)
