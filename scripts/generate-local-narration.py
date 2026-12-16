# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["kokoro-onnx==0.6.1", "misaki[zh]==0.9.4", "piper-tts==1.9.0"]
# ///
import json
import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from kokoro_onnx import Kokoro
from misaki.zh import ZHG2P
from piper_tts import PiperVoice, SynthesisConfig

from local_audio import model_file, pack

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
cache = Path.home() / '.cache' / 'bay-stories-voices'
cache.mkdir(parents=True, exist_ok=True)
kokoro_url = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'
piper_url = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/'

# Same readings as generate-chinese-audio.py, for words whose isolated
# pronunciation differs from the one used in the story.
readings = {
    '一行': 'i↘ xa↗ŋ',
    '切': 'ʨʰje→',
    '努力地': 'nu↓li↘ tɤ',
    '变干': 'pjɛ↘nka→n',
    '做得好': 'ʦwo↘tɤxau↓',
    '干的': 'ka→n tɤ',
    '慢慢地': 'ma↘nma↘n tɤ',
    '放得下': 'fa↘ŋtɤ ɕja↘',
    '数': 'ʂu↓',
    '空白的': 'kʰʊ→ŋpai↗ tɤ',
    '稳稳地': 'wə↗nwə↓n tɤ',
    '系上': 'ʨi↘ ʂa↘ŋ',
    '长椅': 'ꭧʰa↗ŋi↓',
    '长的': 'ꭧʰa↗ŋ tɤ',
    '长脚鹬': 'ꭧʰa↗ŋʨjau↓ y↘',
    '黑颈长脚鹬': 'xei→ʨi↓ŋ ꭧʰa↗ŋʨjau↓ y↘',
}
phrases = sorted(readings, key=len, reverse=True)

stories, translations = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories } from './app/stories.mjs';
    import { translations } from './app/translations.mjs';
    for (const { id, pages } of stories) translations[id].en = pages;
    console.log(JSON.stringify([stories.map(({ id }) => id), translations]));
    ''',
], cwd=root))

selected = None
for arg in sys.argv[1:]:
    if arg.startswith('--story='):
        selected = arg.split('=', 1)[1].split(',')
if selected:
    stories = [story for story in stories if story in selected]

g2p = ZHG2P()
kokoro = Kokoro(str(model_file(cache, kokoro_url, 'kokoro-v1.0.onnx')),
                str(model_file(cache, kokoro_url, 'voices-v1.0.bin')))
piper = PiperVoice.load(str(model_file(cache, piper_url, 'es_MX-claude-high.onnx')),
                        str(model_file(cache, piper_url, 'es_MX-claude-high.onnx.json')))
piper_config = SynthesisConfig(length_scale=1.10)


def english(text):
    phonemes = kokoro.tokenizer.phonemize(text.replace('’', "'"), lang='en-us')
    for default, spoken in [('lˈuːʃə', 'lusˈiːə'), ('ᵻlˈiːnə', 'ɛlˈɛnə'),
                            ('ˈævɑːsɪt', 'ˈævəsɛt'), ('ˈɪzəbˌɛl', 'isabˈɛl'),
                            ('təmˈɑːz', 'tomˈɑs')]:
        phonemes = phonemes.replace(default, spoken)
    samples, _ = kokoro.create(phonemes, voice='af_heart', speed=0.90, is_phonemes=True)
    return (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()


def chinese_phonemes(text):
    text = ''.join(char for char in text if char not in '“”‘’')
    parts = []
    index = 0
    while index < len(text):
        hit = next((phrase for phrase in phrases if text.startswith(phrase, index)), None)
        if hit:
            parts.append(readings[hit])
            index += len(hit)
            continue
        starts = [found for phrase in phrases if (found := text.find(phrase, index + 1)) != -1]
        end = min(starts) if starts else len(text)
        segment = text[index:end].strip(' 。！？；，、：')
        if segment:
            parts.append(g2p(segment)[0].strip())
        index = end
    return ' '.join(part for part in parts if part)


def chinese(text):
    sentences = [part.strip() for part in re.split(r'(?<=[。！？；])', text) if part.strip()]
    clips = []
    for sentence in sentences:
        phonemes = chinese_phonemes(sentence)
        if not phonemes:
            continue
        samples, _ = kokoro.create(phonemes, voice='zf_xiaoyi', speed=0.93, is_phonemes=True)
        clips.append((np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes())
    pause = bytes(int(24000 * 0.12) * 2)
    return pause.join(clips)


def spanish(text):
    return b''.join(chunk.audio_int16_bytes for chunk in piper.synthesize(text, piper_config))


cues_path = media / 'cues.json'
cues = json.loads(cues_path.read_text(encoding='utf-8'))
for story_id in stories:
    for code, language, synthesize in (('en', 'english', english), ('es', 'spanish', spanish),
                                       ('zh', 'chinese', chinese)):
        pages = translations[story_id][code]
        rate = piper.config.sample_rate if language == 'spanish' else 24000
        paragraph_pause = bytes(int(rate * 0.35) * 2)
        bank = story_id if code == 'en' else f'{story_id}-{language}'
        print(f'Generating {bank} narration for {len(pages)} pages', flush=True)
        with TemporaryDirectory(dir=root) as temp:
            output = Path(temp)
            narration = pack(output / f'{bank}.mp3', (
                (number, paragraph_pause.join(map(synthesize, paragraphs)))
                for number, paragraphs in enumerate(pages, start=1)
            ), rate)
            cues[bank] = narration
            cues_path.write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            (output / f'{bank}.mp3').replace(media / f'{bank}.mp3')
            print(f'  cues: {narration}', flush=True)
cues['local'] = {
    **cues.get('local', {}),
    'englishNarration': 'kokoro-onnx af_heart',
    'spanishNarration': 'piper es_MX-claude-high',
    'chineseNarration': 'kokoro-onnx zf_xiaoyi',
}
cues_path.write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Done', flush=True)
