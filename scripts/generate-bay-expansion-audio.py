# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["kokoro-onnx==0.6.1", "misaki[zh]==0.9.4", "piper-tts==1.9.0"]
# ///
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from kokoro_onnx import Kokoro
from misaki.zh import ZHG2P
from onnxruntime import InferenceSession, SessionOptions
from piper_tts import PiperVoice, SynthesisConfig

from local_audio import model_file, pack

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
default_cache = Path('/Users/karangathani/Library/Caches/bay-stories-voices')
if not default_cache.exists():
    default_cache = Path.home() / '.cache' / 'bay-stories-voices'
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else default_cache
cache.mkdir(parents=True, exist_ok=True)

kokoro_url = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'
piper_url = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_MX/claude/high/'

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
    '101号公路': 'i→ li↗ŋ i→ xau↘ kʊ→ŋlu↘',
    '四英寸长的': 'sɨ↘ i→ŋʦʰwə↘n ꭧʰa↗ŋ tɤ',
    '长舒': 'ꭧʰa↗ŋʂu→',
    '弹奏': 'tʰa↗nʦou↘',
    '弹奏着': 'tʰa↗nʦou↘ꭧɤ',
    '弹开': 'tʰa↗nkʰai→',
    '弹球': 'tʰa↗nʨʰjou↗',
    '弹跳': 'tʰa↗ntʰjau↘',
    '轻弹': 'ʨʰi→ŋtʰa↗n',
    '飞快弹跳': 'fei→kʰwai↘ tʰa↗ntʰjau↘',
    '重重敲击': 'ꭧʊ↘ŋꭧʊ↘ŋ ʨʰjau→ʨi→',
    '数着': 'ʂu↓ꭧɤ',
    '数错了': 'ʂu↓ʦʰwo↘ lɤ',
    '晒干的': 'ʂai↘ka→n tɤ',
}
phrases = sorted(readings, key=len, reverse=True)

new_beginner_ids = [
    'the-tiny-train-depot',
    'the-last-apricot-tree',
    'kites-above-the-ridge',
    'the-steam-train-in-the-park',
    'the-silent-movie-piano',
    'pedal-boat-on-lake-merritt',
    'music-from-the-tower',
    'queen-of-the-pinball-arcade',
]
new_intermediate_ids = [
    'the-cannery-whistle',
    'the-july-harvest',
    'welding-at-yard-three',
    'the-bulb-that-never-went-out',
]
all_new_ids = new_beginner_ids + new_intermediate_ids

data = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories, wordTokens } from './app/stories.mjs';
    import { translations } from './app/translations.mjs';
    const begIds = new Set(JSON.parse(process.argv[1]));
    const intIds = new Set(JSON.parse(process.argv[2]));
    const collectWords = (ids) => {
      const english = {};
      const spanish = {};
      for (const story of stories.filter(({ id }) => ids.has(id))) {
        for (const passage of [story.title, ...story.pages.flat()]) {
          for (const token of wordTokens(story, passage).filter(({ key }) => key)) {
            if (!(token.key in english)) english[token.key] = token.text;
            if (!(token.spanish in spanish)) spanish[token.spanish] = token.spanish.replaceAll(' / ', ' o ');
          }
        }
      }
      return { english, spanish };
    };
    const narrations = [];
    for (const story of stories.filter(({ id }) => begIds.has(id) || intIds.has(id))) {
      narrations.push({
        id: story.id,
        en: story.pages,
        es: translations[story.id].es,
        zh: translations[story.id].zh,
      });
    }
    console.log(JSON.stringify({
      narrations,
      beginner: collectWords(begIds),
      intermediate: collectWords(intIds),
    }));
    ''', json.dumps(new_beginner_ids), json.dumps(new_intermediate_ids),
], cwd=root))

options = SessionOptions()
options.intra_op_num_threads = 2
model = model_file(cache, kokoro_url, 'kokoro-v1.0.onnx')
voices = model_file(cache, kokoro_url, 'voices-v1.0.bin')
session = InferenceSession(str(model), sess_options=options, providers=['CPUExecutionProvider'])
kokoro = Kokoro.from_session(session, str(voices))
g2p = ZHG2P()

piper = PiperVoice.load(model_file(cache, piper_url, 'es_MX-claude-high.onnx'),
                        model_file(cache, piper_url, 'es_MX-claude-high.onnx.json'))
piper_config = SynthesisConfig(length_scale=1.10)

EN_PHONEME_FIXES = [
    ('ɐlˈeɪmdə', 'ˌælɐmˈiːdə'),
    ('mɪlpˈiːɾəz', 'mɪlpˈiːɾəs'),
    ('lˌɑːs ɡˈɑːɾoʊz', 'lˌɑːs ɡˈɑːɾoʊs'),
    ('bˈiətɹɪz', 'bˌiːətrˈiːs'),
    ('lˈuːɪs', 'luˈiːs'),
    ('hɔːɹtʃˈɑːɾə', 'ɔːɹtʃˈɑːɾə'),
    ('kˈæmpɐnˌaɪl', 'kˌæmpənˈiːli'),
    ('mɚɹˈælz', 'mɔːɹˈɑːlɛs'),
    ('klˈɑːɹɹə', 'klˈɛɹə'),
]


def english(text):
    phonemes = kokoro.tokenizer.phonemize(text.replace('’', "'"), lang='en-us')
    for default, spoken in EN_PHONEME_FIXES:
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

for story in data['narrations']:
    story_id = story['id']
    for code, language, synthesize in (('en', 'english', english), ('es', 'spanish', spanish),
                                       ('zh', 'chinese', chinese)):
        pages = story[code]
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

for label, suffix in (('beginner', 'english-bay-beginner'), ('intermediate', 'english-bay-intermediate')):
    words = data[label]['english']
    print(f'Generating {len(words)} English word clips for {suffix}', flush=True)
    with TemporaryDirectory(dir=root) as temp, ThreadPoolExecutor(max_workers=4) as pool:
        output = Path(temp)
        english_cues = pack(output / f'{suffix}.mp3', (
            (key, clip) for key, clip in zip(words, pool.map(english, words.values()), strict=True)
        ), 24000)
        cues[suffix] = english_cues
        cues_path.write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        (output / f'{suffix}.mp3').replace(media / f'{suffix}.mp3')

for label, suffix in (('beginner', 'spanish-bay-beginner'), ('intermediate', 'spanish-bay-intermediate')):
    words = data[label]['spanish']
    print(f'Generating {len(words)} Spanish word clips for {suffix}', flush=True)
    with TemporaryDirectory(dir=root) as temp:
        output = Path(temp)
        spanish_cues = pack(output / f'{suffix}.mp3', (
            (key, spanish(word)) for key, word in words.items()
        ), piper.config.sample_rate)
        cues[suffix] = spanish_cues
        cues_path.write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        (output / f'{suffix}.mp3').replace(media / f'{suffix}.mp3')

print('Done generating expansion audio', flush=True)
