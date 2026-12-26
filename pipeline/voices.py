"""Animal voices: short clips cut from free recordings -> public/voices, with a list of their authors. Needs ffmpeg."""
import re, subprocess, time, urllib.request
from pathlib import Path
import numpy as np
from scipy import signal
from config import RAW

OUT, RATE = Path(__file__).parent.parent / 'public/voices', 24000
FREESOUND, INAT, COMMONS = 'https://freesound.org/s/%s/', 'https://static.inaturalist.org/sounds/%s', 'https://commons.wikimedia.org/wiki/Special:FilePath/%s'
YLE = 'YleArkisto', 'CC BY 4.0'
# kind: [(recording, page, author, licence, (lowest, highest tone in Hz), [(from, to) in seconds])]
VOICES = {
    'bear': [(FREESOUND % 249443, None, *YLE, (45, 1900), [(256.2, 262.3), (293.5, 299.7)]), (FREESOUND % 249441, None, *YLE, (45, 4000), [(18.15, 20.75), (16.3, 18.15)])],
    'deer': [(COMMONS % 'Hirsch_roehrt.ogg', 'https://commons.wikimedia.org/wiki/File:Hirsch_roehrt.ogg', 'Jugrü', 'CC BY-SA 3.0', (150, 6000), [(.9, 3.5), (3.75, 6.8)])],
    'fox': [(INAT % '2037695.wav', 374451863, 'Tommy Andriollo', 'CC BY 4.0', (500, 8000), [(.05, .95), (2.05, 2.95), (5.05, 5.95)]), (INAT % '1793764.mp3', 341566866, 'Andrejus Gaidamavičius', 'CC BY 4.0', (500, 8000), [(.3, 2.45)])],
    'lynx': [(INAT % '1810241.m4a', 343477386, 'Aurelijus Narbutas', 'CC BY 4.0', (400, 5000), [(.3, 1.95), (1.95, 4.75), (5, 6.8)])],
    'marmot': [(FREESOUND % 740057, None, 'Sacha.Julien', 'CC0', (1000, 9000), [(7.6, 11.1), (28.4, 32.9), (50.5, 54.5)])],
    'chamois': [(INAT % '25134.mp3', 15486090, 'Philipp Pavelka', 'CC BY 4.0', (900, 10000), [(1.1, 2.9)]), (INAT % '842341.mp3', 190197357, 'Luca Milan Neuhaus', 'CC BY 4.0', (900, 10000), [(3.85, 5)])],
    'raven': [(COMMONS % 'Yellowstone_sound_library_-_Common_Raven_-_001.mp3', 'https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Common_Raven_-_001.mp3', 'NPS, David Restivo', 'domena publiczna', (300, 9000), [(3.8, 6.95), (6.55, 8.95)])],
    'eagle': [(COMMONS % 'Golden_eagle.ogg', 'https://commons.wikimedia.org/wiki/File:Golden_eagle.ogg', 'Bubulcus', 'CC BY 3.0', (1000, 9000), [(.15, 3.2), (1.7, 3.2)])],
    'falcon': [(INAT % '837039.m4a', 188970662, None, 'CC0', (1100, 9000), [(6.2, 9.75), (.9, 3.45)])],
    'nutcracker': [(INAT % '2147295.wav', 397433821, 's_schizik', 'CC BY 4.0', (1100, 9000), [(0, 1.85), (3.3, 5.85)]), (INAT % '297566.wav', 92661276, 'Yves Bas', 'CC BY 4.0', (1100, 9000), [(2.8, 4.4)])],
    'owl': [(FREESOUND % 243806, None, *YLE, (400, 5000), [(.3, 7.2), (80.7, 87.7)])],
    'cuckoo': [(FREESOUND % 352125, None, *YLE, (280, 1500), [(0, 5.55), (15.2, 20.9)])],
    'chaffinch': [(INAT % '23322.wav', 13639116, None, 'CC0', (1700, 11000), [(1.7, 4.2), (10.7, 13.2)]), (INAT % '501078.m4a', 126596464, 'Andrew Skotnicki', 'CC BY 4.0', (1700, 11000), [(9.4, 12.3)])],
    'tit': [(INAT % '2228257.mp3', 414556333, 'Andrejus Gaidamavičius', 'CC BY 4.0', (3100, 11000), [(.68, 3.15), (4.55, 6.5)])],
    'woodpecker': [(INAT % '897259.m4a', 199291898, 'E. A.', 'CC BY 4.0', (500, 9000), [(10.1, 10.95)])],
    'pipit': [(INAT % '180432.mp3', 72644935, 'Stuart Fisher', 'CC BY 4.0', (3500, 11000), [(6.5, 12.7), (2.5, 6.6)])]
}

def fetch(url):
    """The recording as a file in RAW; a page of Freesound leads to its mp3."""
    file = Path(RAW) / 'voices' / re.sub(r'\W+', '_', url.split('//')[1])
    if not file.exists():
        get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
        data = get(url)
        if 'freesound' in url: data = get(re.search(rb'https://cdn\.freesound\.org/previews/\d+/\d+_\d+-[lh]q\.mp3', data)[0].decode().replace('-lq', '-hq'))
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(data)
        time.sleep(4)
    return file

def clip(sound, start, end, band):
    part = sound[int(start * RATE):int(end * RATE)]
    part = signal.sosfiltfilt(signal.butter(4, (band[0], min(band[1], RATE * .48)), 'bandpass', fs=RATE, output='sos'), part)
    # A soft beginning and end; the loudest tenth of a second is equally loud in every clip.
    rise, fall = int(.03 * RATE), int(min(.35, (end - start) * .2) * RATE)
    part[:rise] *= np.linspace(0, 1, rise)
    part[-fall:] *= np.linspace(1, 0, fall) ** 2
    loud = np.sqrt(signal.fftconvolve(part ** 2, np.ones(RATE // 10) / (RATE // 10), 'valid').max())
    return part * min(.2 / loud, .95 / np.abs(part).max())

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    credits = ['Głosy zwierząt to krótkie fragmenty tych nagrań, przefiltrowane i z wyrównaną głośnością.', 'Fragmenty nagrania na licencji CC BY-SA 3.0 są udostępnione na tej samej licencji.', '']
    for kind, recordings in VOICES.items():
        count = 0
        for url, page, author, licence, band, cuts in recordings:
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fetch(url), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True).stdout
            sound = np.frombuffer(raw, np.float32).astype(float)
            names = []
            for start, end in cuts:
                count += 1
                names.append(f'{kind}{count}.mp3')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '48k', OUT / names[-1]], input=clip(sound, start, end, band).astype(np.float32).tobytes(), check=True)
            where = page if isinstance(page, str) else f'https://www.inaturalist.org/observations/{page}' if page else url
            credits.append(f'{", ".join(names)}: {author or "autor anonimowy"}, {licence}, {where}')
        print(kind, count)
    (OUT / 'autorzy.txt').write_text('\n'.join(credits) + '\n')
