"""Prepare color detail crops while preserving the original captures.

Run from any directory with Python and Pillow installed.
Detail crops remove unused background around existing controls. The tall mobile
capture is split into two consecutive portions at the same scale.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
details = {
    '01-login': (500, 290, 940, 725),
    '05-prediction-review': (450, 228, 990, 773),
    '06-feedback': (250, 165, 1410, 720),
    '09-training-setup': (450, 240, 990, 760),
    '11-admin': (250, 225, 1410, 760),
    '12-audit': (250, 225, 1410, 635),
}
for name, bounds in details.items():
    source = ROOT / 'screenshots' / (name + '.png')
    with Image.open(source) as image:
        image.crop(bounds).save(source.with_name(name + '-detail.png'))

# Show the entire tall mobile capture as two consecutive, slightly overlapping
# portions. Both are at the same scale in the PDF so the text remains readable.
with Image.open(ROOT / 'screenshots' / '13-mobile-results.png') as image:
    image.crop((0, 0, 390, 1120)).save(ROOT / 'screenshots' / '13-mobile-top.png')
    image.crop((0, 1100, 390, 2095)).save(ROOT / 'screenshots' / '13-mobile-bottom.png')
