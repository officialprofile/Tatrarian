"""The night sky: stars.bin and milkyway.webp.

Stars seen by the naked eye come from the HYG database (Hipparcos, Yale and Gliese catalogues; David Nash, CC BY-SA 4.0),
the glow of the Milky Way from Deep Star Maps 2020 (NASA/Goddard Space Flight Center Scientific Visualization Studio;
Gaia DR2: ESA/Gaia/DPAC). Both give places for the year 2000; until now the sky has turned by a third of a degree."""
import csv, math, os, subprocess, urllib.request
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from config import OUT, RAW

FAINTEST = 6.5
FILES = {'hygdata_v41.csv': 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',
         'milkyway_2020_4k.exr': 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k.exr'}


def fetch(name):
    path = os.path.join(RAW, 'sky', 'night', name)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(FILES[name], headers={'User-Agent': 'Mozilla/5.0'})) as r, open(path + '.part', 'wb') as f:
            f.write(r.read())
        os.replace(path + '.part', path)
    return path


def stars():
    """Three 16-bit numbers for every star, the brightest first: right ascension, declination, colour (B-V) and magnitude."""
    with open(fetch('hygdata_v41.csv'), newline='') as f:
        rows = [(float(r['mag']), float(r['ra']) / 24, float(r['dec']), float(r['ci'] or .6)) for r in csv.DictReader(f) if r['id'] != '0' and float(r['mag']) <= FAINTEST]
    mag, ra, dec, colour = np.array(sorted(rows)).T
    data = np.stack([np.round(ra * 65536) % 65536, np.round((dec / 180 + .5) * 65535),
                     np.round(np.clip((colour + .5) / 2.6, 0, 1) * 255) * 256 + np.round((mag + 1.5) / 8 * 255)], 1).astype('<u2')
    data.tofile(os.path.join(OUT, 'stars.bin'))
    print(len(data), 'stars,', data.nbytes, 'bytes')


def milky_way():
    """Right ascension 0 in the middle, growing to the left; north up. The square root of the light, so that the faint parts keep their steps."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fetch('milkyway_2020_4k.exr'), '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, 2048, 4096)
    light = np.stack([r, g, b], -1).reshape(1024, 2, 2048, 2, 3).mean((1, 3))
    # Single faint stars are grain here, drawn out along the parallels near the poles: smooth them over a quarter of a degree on the sky.
    for row in range(1024):
        light[row] = gaussian_filter1d(light[row], min(1.3 / math.sin(math.pi * (row + .5) / 1024), 400), axis=0, mode='wrap')
    light = gaussian_filter1d(light, 1.3, axis=0)
    # What is left far from the Milky Way is their sum; the sky of the app has its own darkness.
    light = np.clip(light - .008, 0, 1)
    path = os.path.join(OUT, 'milkyway.webp')
    Image.fromarray(np.round(np.sqrt(light) * 255).astype('u1')).save(path, quality=93, method=6)
    print('Milky Way', os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    stars()
    milky_way()
