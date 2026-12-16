# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["kokoro-onnx==0.6.1", "piper-tts==1.9.0"]
# ///
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from kokoro_onnx import Kokoro
from piper_tts import PiperVoice, SynthesisConfig

from local_audio import model_file, pack

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / '.cache' / 'bay-stories-voices'
cache.mkdir(parents=True, exist_ok=True)
kokoro_url = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'
piper_url = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/'

kokoro = Kokoro(str(model_file(cache, kokoro_url, 'kokoro-v1.0.onnx')),
                str(model_file(cache, kokoro_url, 'voices-v1.0.bin')))
piper = PiperVoice.load(model_file(cache, piper_url, 'es_MX-claude-high.onnx'),
                        model_file(cache, piper_url, 'es_MX-claude-high.onnx.json'))
piper_config = SynthesisConfig(length_scale=1.10)


def english(text):
    phonemes = kokoro.tokenizer.phonemize(text, lang='en-us')
    samples, _ = kokoro.create(phonemes, voice='af_heart', speed=0.90, is_phonemes=True)
    return (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()


def spanish(text):
    return b''.join(chunk.audio_int16_bytes for chunk in piper.synthesize(text, piper_config))


story_ids = ['two-friends-and-a-garage', 'the-great-hangars', 'the-house-with-secret-doors']
stories, english_words, spanish_words = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories, wordTokens } from './app/stories.mjs';
    const ids = ['two-friends-and-a-garage', 'the-great-hangars', 'the-house-with-secret-doors'];
    const selected = stories.filter(({ id }) => ids.includes(id));
    const english = {};
    const spanish = {};
    for (const story of selected) {
      for (const passage of [story.title, ...story.pages.flat()]) {
        for (const token of wordTokens(story, passage).filter(({ key }) => key)) {
          if (!(token.key in english)) english[token.key] = token.text;
          if (!(token.spanish in spanish)) spanish[token.spanish] = token.spanish.replaceAll(' / ', ' o ');
        }
      }
    }
    console.log(JSON.stringify([
      selected.map(({ id, pages }) => ({ id, pages })),
      english,
      spanish,
    ]));
    ''',
], cwd=root))

cues_path = media / 'cues.json'
cues = json.loads(cues_path.read_text(encoding='utf-8'))
paragraph_pause = bytes(24000 // 4 * 2)
with TemporaryDirectory(dir=root) as temp:
    output = Path(temp)

    print(f'Generating English narration for {len(stories)} South Bay stories', flush=True)
    for story in stories:
        narration = pack(output / f"{story['id']}.mp3", (
            (index, paragraph_pause.join(map(english, paragraphs)))
            for index, paragraphs in enumerate(story['pages'], start=1)
        ), 24000)
        cues[story['id']] = narration
        (output / f"{story['id']}.mp3").replace(media / f"{story['id']}.mp3")

    print(f"Generating {len(english_words)} English word clips", flush=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        english_cues = pack(output / 'english-south-bay.mp3', (
            (key, clip) for key, clip in zip(
                english_words, pool.map(english, english_words.values()), strict=True)
        ), 24000)
    cues['english-south-bay'] = english_cues

    print(f"Generating {len(spanish_words)} Spanish word clips", flush=True)
    spanish_cues = pack(output / 'spanish-south-bay.mp3', (
        (key, spanish(word)) for key, word in spanish_words.items()
    ), piper.config.sample_rate)
    cues['spanish-south-bay'] = spanish_cues

    cues_path.write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for file in output.iterdir():
        file.replace(media / file.name)
print('Done', flush=True)
