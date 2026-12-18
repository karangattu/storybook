# /// script
# requires-python = ">=3.12,<3.14"
# dependencies = ["kokoro-onnx==0.6.1", "misaki[zh]==0.9.4"]
# ///
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from kokoro_onnx import Kokoro
from misaki.zh import ZHG2P
from onnxruntime import InferenceSession, SessionOptions

from local_audio import model_file, pack

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / '.cache' / 'bay-stories-voices'
cache.mkdir(parents=True, exist_ok=True)
kokoro_url = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'

words = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories, wordTokens } from './app/stories.mjs';
    const words = new Set();
    for (const story of stories) {
      for (const passage of [story.title, ...story.pages.flat()]) {
        for (const token of wordTokens(story, passage).filter(({ key }) => key)) {
          if (!token.chinese) throw new Error(`Missing Chinese meaning for ${token.text} in ${story.title}`);
          words.add(token.chinese);
        }
      }
    }
    console.log(JSON.stringify([...words].sort()));
    ''',
], cwd=root))

options = SessionOptions()
options.intra_op_num_threads = 2
model = model_file(cache, kokoro_url, 'kokoro-v1.0.onnx')
voices = model_file(cache, kokoro_url, 'voices-v1.0.bin')
session = InferenceSession(str(model), sess_options=options, providers=['CPUExecutionProvider'])
kokoro = Kokoro.from_session(session, str(voices))
g2p = ZHG2P()

# Set the reading where the isolated meaning has more than one pronunciation.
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


def synthesize(phonemes):
    samples, _ = kokoro.create(phonemes, voice='zf_xiaoyi', speed=0.93, is_phonemes=True)
    return (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()


cues_path = media / 'cues.json'
phonemes = [readings[word] if word in readings else g2p(word)[0] for word in words]
print(f'Generating Mandarin audio for {len(words)} meanings', flush=True)
with TemporaryDirectory(dir=root) as temp, ThreadPoolExecutor(max_workers=4) as pool:
    output = Path(temp)
    clips = zip(words, pool.map(synthesize, phonemes), strict=True)
    chinese_cues = pack(output / 'chinese.mp3', clips, 24000)
    cues = json.loads(cues_path.read_text(encoding='utf-8'))
    cues['chinese'] = chinese_cues
    (output / cues_path.name).write_text(json.dumps(cues, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (output / 'chinese.mp3').replace(media / 'chinese.mp3')
    (output / cues_path.name).replace(cues_path)
