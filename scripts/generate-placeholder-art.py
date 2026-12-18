# /// script
# requires-python = ">=3.12"
# dependencies = ["pillow>=10"]
# ///
"""Generate placeholders only for stories listed in palettes with missing artwork."""

import json
import random
import subprocess
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
media = root / 'app' / 'media'
font_bold = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
font_regular = '/System/Library/Fonts/Supplemental/Arial.ttf'

palettes = {
    'earthquake-1906': ((38, 32, 48), (122, 62, 52)),
    'golden-gate-bridge': ((24, 52, 84), (186, 92, 44)),
    'angel-island': ((28, 66, 70), (150, 138, 92)),
    'ferry-building': ((30, 58, 74), (86, 128, 110)),
    'under-bay': ((16, 36, 54), (52, 96, 110)),
    'little-garage': ((44, 54, 40), (140, 108, 66)),
    'great-hangars': ((24, 62, 92), (96, 148, 152)),
    'secret-doors': ((52, 36, 54), (150, 98, 70)),
    'santa-clara-depot': ((88, 34, 34), (178, 122, 72)),
    'cupertino-apricots': ((68, 84, 42), (204, 126, 54)),
    'milpitas-ridge': ((42, 78, 52), (112, 160, 188)),
    'los-gatos-train': ((28, 64, 50), (146, 114, 72)),
    'fremont-niles-cinema': ((46, 36, 62), (168, 118, 68)),
    'oakland-lake-merritt': ((22, 74, 76), (166, 152, 82)),
    'berkeley-campanile': ((28, 56, 94), (174, 148, 96)),
    'alameda-pinball': ((34, 40, 74), (176, 84, 98)),
    'sunnyvale-cannery': ((96, 52, 38), (192, 142, 76)),
    'gilroy-garlic': ((74, 64, 44), (176, 144, 88)),
    'richmond-shipyard': ((34, 50, 68), (156, 108, 68)),
    'livermore-lightbulb': ((40, 32, 30), (196, 134, 52)),
}


def font(size, bold=False):
    return ImageFont.truetype(font_bold if bold else font_regular, size)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def placeholder(size, top_color, bottom_color, title, caption, label, seed):
    width, height = size
    image = Image.new('RGB', size, top_color)
    draw = ImageDraw.Draw(image)
    for y in range(0, height, 6):
        draw.rectangle([0, y, width, y + 6], fill=lerp(top_color, bottom_color, y / height))
    rng = random.Random(seed)
    for _ in range(140):
        x = rng.randrange(width)
        y = rng.randrange(height)
        r = rng.randrange(2, 9)
        shade = lerp(bottom_color, (255, 244, 214), rng.random() * 0.35)
        draw.ellipse([x - r, y - r, x + r, y + r], fill=shade)
    for i in range(3):
        cx = width * (0.18 + 0.3 * i) + rng.randrange(-40, 40)
        cy = height * (0.48 + 0.13 * i) + rng.randrange(-24, 24)
        r = 54 + 30 * i
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 244, 214), width=5)
    draw.rectangle([0, height - 118, width, height], fill=(18, 26, 22))
    title_size = 44 if len(title) <= 26 else 34
    draw.text((44, 40), title, font=font(title_size, True), fill=(255, 250, 235))
    y = height - 104
    for line in textwrap.wrap(caption, 92):
        draw.text((44, y), line, font=font(25), fill=(238, 240, 214))
        y += 30
    draw.text((44, 40 + title_size + 14), label, font=font(22, True), fill=(255, 198, 120))
    return image


stories = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e', '''
    import { stories } from './app/stories.mjs';
    console.log(JSON.stringify(stories
      .map(({ id, title, cover, illustrations }) => ({ id, title, cover, illustrations }))));
    ''',
], cwd=root))

stories = [story for story in stories if story['cover'] in palettes]
for story in stories:
    top, bottom = palettes[story['cover']]
    cover_path = media / f"{story['cover']}.webp"
    if not cover_path.exists():
        cover = placeholder((900, 507), top, bottom, story['title'],
                            'Bay Area collection · placeholder art',
                            'PLACEHOLDER', story['id'])
        cover.save(cover_path, quality=88)
        print(f"cover {cover_path.name}", flush=True)
    for index, alt in enumerate(story['illustrations'], start=1):
        page_path = media / 'pages' / f"{story['cover']}-{index}.webp"
        if page_path.exists():
            continue
        page = placeholder((1280, 720), top, bottom, story['title'], alt['en'],
                           f"PLACEHOLDER · PAGE {index}", f"{story['id']}-{index}")
        page.save(page_path, quality=88)
        print(f"page {page_path.name}", flush=True)
