import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import numpy as np


def model_file(cache, url, name):
    path = cache / name
    if not path.exists():
        print(f'Downloading {name}', flush=True)
        with TemporaryDirectory(dir=cache) as temp:
            partial = Path(temp) / name
            with urlopen(url + name, timeout=60) as response, partial.open('wb') as output:
                shutil.copyfileobj(response, output)
            partial.replace(path)
    return path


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
