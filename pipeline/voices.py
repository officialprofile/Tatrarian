"""Voices of animals and of a stream, cut from free recordings -> public/voices, with a list of their authors. Needs ffmpeg."""
import re, subprocess, time, urllib.request
from pathlib import Path
import numpy as np
from scipy import signal
from config import RAW

OUT, RATE, LOOP = Path(__file__).parent.parent / 'public/voices', 24000, 40
FREESOUND, INAT, COMMONS, XENO = 'https://freesound.org/s/%s/', 'https://static.inaturalist.org/sounds/%s', 'https://commons.wikimedia.org/wiki/Special:FilePath/%s', 'https://xeno-canto.org/sounds/uploaded/%s'
YLE, EA, BY = ('YleArkisto', 'CC BY 4.0'), ('E. A.', 'CC BY 4.0'), 'CC BY 4.0'
# Recorded in the Tatras and the Carpathians where there was a choice, then in the Alps. Whole phrases with their own silences, not single calls.
# kind: [(recording, page, author, licence, (lowest, highest tone in Hz), [(from, to) in seconds])]
VOICES = {
    'dunnock': [(INAT % '1483080.wav', None, 'Paweł Sadkowski', 'CC0', (2000, 11000), [(6.2, 17.9)]), (INAT % '1947927.m4a', None, *EA, (2000, 11000), [(.1, 7)])],
    'ouzel': [(INAT % '1902897.wav', None, 'Marek Hrušovský', 'CC0', (1300, 9000), [(1.3, 17.5)]), (XENO % 'DUJTHVEJXX/LS110206TurdusTorquatus.mp3', 'https://xeno-canto.org/108357', 'Alexander Kurthy', 'CC BY-SA 4.0', (1300, 9000), [(77.7, 85.2)])],
    'pipit': [(INAT % '1588085.m4a', None, 'Antoine MARNAT', BY, (2300, 11000), [(.25, 9.7)]), (INAT % '180432.mp3', 72644935, 'Stuart Fisher', BY, (3500, 11000), [(2.6, 13.2)])],
    'redstart': [(INAT % '1816367.m4a', None, 'Lukas Zangl', BY, (2200, 9000), [(.9, 14.2)])],
    'wren': [(INAT % '1896109.m4a', None, *EA, (2600, 11000), [(15, 30)]), (INAT % '1795165.m4a', None, *EA, (2600, 11000), [(7.4, 13.4)])],
    'tit': [(INAT % '980706.m4a', None, 'Mirela', 'CC0', (2700, 11000), [(.3, 12.4)]), (INAT % '1340196.mp3', None, 'Igor Balashov', BY, (2500, 11000), [(11.4, 25.2)])],
    'crested': [(INAT % '1255815.mpga', None, 'Marek Hrušovský', BY, (1800, 11000), [(.7, 11.8)])],
    'goldcrest': [(INAT % '1889627.m4a', None, 'Lukas Zangl', BY, (5000, 11000), [(1.3, 13.2)]), (INAT % '1919850.wav', None, 'Jono', BY, (5000, 11000), [(.5, 9)])],
    'robin': [(INAT % '1821601.m4a', None, *EA, (2000, 11000), [(1, 18)]), (INAT % '1811723.m4a', None, *EA, (2000, 11000), [(.6, 14.8)])],
    'thrush': [(INAT % '1871617.m4a', None, *EA, (1500, 9000), [(0, 14.5)]), (INAT % '1822674.m4a', None, *EA, (1700, 11000), [(5.4, 20.6)])],
    'chaffinch': [(INAT % '621703.m4a', 152022474, 'Vlasta Loya', 'CC0', (1500, 11000), [(12.5, 25.6)]), (INAT % '23322.wav', 13639116, None, 'CC0', (1700, 11000), [(1.3, 13.8)])],
    'cuckoo': [(INAT % '1880353.wav', None, 'Gerhard Josip Majewski', 'CC0', (300, 1500), [(0, 6)]), (FREESOUND % 352125, None, *YLE, (280, 1300), [(3.6, 13.4)])],
    'woodpecker': [(INAT % '897259.m4a', 199291898, *EA, (400, 9000), [(9.7, 11.8)])],
    'nutcracker': [(INAT % '1425370.m4a', None, 'Lukas Zangl', BY, (900, 9000), [(41, 47.2)]), (INAT % '2147295.wav', 397433821, 's_schizik', BY, (1000, 9000), [(0, 5.85)])],
    'raven': [(INAT % '1630682.m4a', 312715574, 'aga_l_', BY, (350, 5000), [(1.9, 9.2), (11.9, 23.9)])],
    'owl': [(FREESOUND % 243806, None, *YLE, (400, 5000), [(.3, 7.6)]), (XENO % 'XCSVSMRFGI/XC1093349-b9e48e8a305e416ab02cfb8b1b573bf7.mp3', 'https://xeno-canto.org/1093349', 'Thibault Noirot', 'CC0', (500, 6000), [(2.5, 16.6)])],
    'tengmalm': [(XENO % 'OJTMJQXRER/XC978609-ZOOM0007_1_1.wav', 'https://xeno-canto.org/978609', 'Lubomir Wójcicki', BY, (450, 2600), [(1.2, 20.4)])],
    'pygmy': [(INAT % '271731.m4a', None, 'Tommy Andriollo', BY, (1000, 2300), [(.8, 20)])],
    'marmot': [(INAT % '2069316.mp3', None, 'Johannes S.', BY, (1200, 9000), [(.3, 8.1)]), (INAT % '1568168.m4a', None, 'Yi CHEN', BY, (1600, 9000), [(3.4, 15.6)])],
    'chamois': [(INAT % '25134.mp3', 15486090, 'Philipp Pavelka', BY, (900, 10000), [(1.1, 2.9)]), (INAT % '842341.mp3', 190197357, 'Luca Milan Neuhaus', BY, (900, 10000), [(3.85, 5)])],
    'deer': [(INAT % '1718954.wav', None, 'Patrascu Lucian-Marius', 'CC0', (90, 5000), [(2.3, 14.4), (26.1, 34)]), (INAT % '1714554.wav', None, 'Patrascu Lucian-Marius', 'CC0', (90, 5000), [(23.8, 32.4)])],
    # Heard only when asked for with two clicks.
    'bear': [(FREESOUND % 249443, None, *YLE, (45, 1900), [(256.2, 262.3), (293.5, 299.7)]), (FREESOUND % 249441, None, *YLE, (45, 4000), [(18.15, 20.75), (16.3, 18.15)])],
    'fox': [(INAT % '2037695.wav', 374451863, 'Tommy Andriollo', 'CC BY 4.0', (500, 8000), [(.05, .95), (2.05, 2.95), (5.05, 5.95)]), (INAT % '1793764.mp3', 341566866, 'Andrejus Gaidamavičius', 'CC BY 4.0', (500, 8000), [(.3, 2.45)])],
    'lynx': [(INAT % '1810241.m4a', 343477386, 'Aurelijus Narbutas', 'CC BY 4.0', (400, 5000), [(.3, 1.95), (1.95, 4.75), (5, 6.8)])],
    'eagle': [(COMMONS % 'Golden_eagle.ogg', 'https://commons.wikimedia.org/wiki/File:Golden_eagle.ogg', 'Bubulcus', 'CC BY 3.0', (1000, 9000), [(.15, 3.2), (1.7, 3.2)])],
    'falcon': [(INAT % '837039.m4a', 188970662, None, 'CC0', (1100, 9000), [(6.2, 9.75), (.9, 3.45)])]
}
STREAM = FREESOUND % 841365, 'potok Bystra w Zakopanem, GirlWithSoundRecorder', 'CC0', 8       # from this second on

# Steps on every kind of ground, all of them CC0 from Freesound: (recording, author, from, to in seconds, lowest tone in Hz).
STEPS = {
    'grass': (852318, 'soundandmelodies', 0, 67, 80), 'forest': (437455, 'devy32', 0, 80, 170), 'gravel': (750797, 'simonjeffery13', 0, 37, 110),
    'scree': (825854, 'Vrymaa', 0, 38, 110),
    'rock': (770085, 'Vrymaa', 0, 16, 80), 'snow': (719624, 'msimmonsvoice', 0, 56, 90), 'ice': (732880, 'SoundsLikeYukon', 0, 12, 90),
    'wade': (861369, 'ChristopherJngs', 0, 8.8, 90), 'floor': (565716, 'ralph.whitehead', 0, 59, 60)
}
# Bush-crickets on a summer night, each a loop of CHIRPS seconds: (recording, author, from this second on, lowest and highest tone in Hz, only the chirps).
# The field cricket hardly lives in the Tatras: GBIF has it only at their western foot.
INSECTS = {'cantans': (INAT % '2092563.mp3', 'Евгений Маринкин', 2, (5500, 13000), False), 'pholidoptera': (INAT % '813861.m4a', 'Jenn Wren', 1.5, (7000, 15500), True)}
CHIRPS, HIGH = 26, 32000      # their song is too high for RATE
SLOT, PACES = .6, 8      # every step has its own SLOT seconds in the file and begins a twentieth of a second into it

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
    part = signal.sosfiltfilt(signal.butter(2, (band[0], min(band[1], RATE * .48)), 'bandpass', fs=RATE, output='sos'), part)
    # A soft beginning and end; the loudest tenth of a second is equally loud in every clip.
    rise, fall = int(min(.3, (end - start) * .05) * RATE), int(min(1, (end - start) * .2) * RATE)
    part[:rise] *= np.linspace(0, 1, rise)
    part[-fall:] *= np.linspace(1, 0, fall) ** 2
    loud = np.sqrt(signal.fftconvolve(part ** 2, np.ones(RATE // 10) / (RATE // 10), 'valid').max())
    return part * min(.2 / loud, .95 / np.abs(part).max())

def loop(sound, start, seconds=LOOP, band=60, rate=RATE):
    """Seconds that run on into themselves, with a tenth of a second more at both ends, where mp3 keeps its padding."""
    n, over, edge = seconds * rate, 3 * rate, rate // 10
    part = signal.sosfiltfilt(signal.butter(2, band, 'highpass' if band == 60 else 'bandpass', fs=rate, output='sos'), sound[int(start * rate):int(start * rate) + n + over])
    k = np.linspace(0, np.pi / 2, over)
    part[:over] = part[:over] * np.sin(k) + part[n:] * np.cos(k)
    part = part[:n] * .1 / part[:n].std()
    return np.concatenate([part[-edge:], part, part[:edge]])

def paces(sound, start, end, low):
    """PACES single steps, equally loud, one after another. Those that shuffle or crack sharply are the last choice."""
    x = signal.sosfiltfilt(signal.butter(2, low, 'highpass', fs=RATE, output='sos'), sound[int(start * RATE):int(end * RATE)])
    hop, lead = RATE // 200, RATE // 20
    level = np.sqrt(np.maximum(signal.fftconvolve(x ** 2, np.ones(4 * hop) / (4 * hop), 'same'), 0))[::hop]
    beats, _ = signal.find_peaks(level, height=np.percentile(level, 97) * .3, distance=80)
    found = []
    for before, beat, after in zip([-200, *beats], beats, [*beats[1:], len(level) + 200]):
        # From the quiet before the heel to the quiet after the toes, or to the next step.
        rise = beat - np.argmax(level[max(0, beat - 40):beat + 1][::-1] < level[beat] * .15) if (level[max(0, beat - 40):beat + 1] < level[beat] * .15).any() else beat - 25
        stop = min(rise + int((SLOT - .06) * 200), after - 12)
        if rise < 2 or stop - rise < 60 or stop >= len(level): continue
        found.append((abs(np.log(level[beat] / np.median(level[beats]))) + 3 * (level[stop] + level[rise]) / level[beat] + .02 * (beat - rise), rise, stop))
    def loudest(part, seconds): return np.sqrt(np.maximum(signal.fftconvolve(part ** 2, np.ones(int(RATE * seconds)) / int(RATE * seconds), 'same'), 0))
    found = [(bad + np.log(loudest(x[a * hop:b * hop], .003).max() / loudest(x[a * hop:b * hop], .1).max()), a, b) for bad, a, b in found]
    out = np.zeros(int(PACES * SLOT * RATE))
    for k, (_, rise, stop) in enumerate(sorted(sorted(found)[:PACES], key=lambda f: f[1])):
        part = x[rise * hop:stop * hop].copy()
        part[:120] *= np.linspace(0, 1, 120)
        fall = int(len(part) * .45)
        part[-fall:] *= np.cos(np.linspace(0, np.pi / 2, fall)) ** 2
        # The crack of a twig or a pebble is pressed down towards the rest of the step.
        part *= np.minimum(1, 2 * loudest(part, .1).max() / (loudest(part, .003) + 1e-6)) ** .8
        at = int(k * SLOT * RATE) + lead
        out[at:at + len(part)] = part * min(.14 / loudest(part, .1).max(), .9 / np.abs(part).max())
    return out, len(found)

def steps():
    credits = []
    for ground, (number, author, start, end, low) in STEPS.items():
        sound, count = paces(read(FREESOUND % number), start, end, low)
        write(f'step_{ground}', sound)
        credits.append(f'step_{ground}.mp3: {author}, CC0, {FREESOUND % number}')
        print('step', ground, count)
    return credits

def chirps(sound, rate):
    """Presses down everything between the chirps, and whatever sounds low as well: hands and steps."""
    def loud(low, high): return np.sqrt(np.maximum(signal.fftconvolve(signal.sosfiltfilt(signal.butter(4, (low, high), 'bandpass', fs=rate, output='sos'), sound) ** 2, np.ones(rate // 50) / (rate // 50), 'same'), 0))
    song, noise = loud(8000, 15000), loud(1000, 5000)
    on = (song > np.percentile(song, 97) * .3) & (noise < np.median(noise) * 3)
    near = signal.fftconvolve(on.astype(float), np.ones(rate // 8), 'same') > .5
    return sound * (.12 + .88 * np.clip(signal.fftconvolve(near.astype(float), np.hanning(rate // 20) / np.hanning(rate // 20).sum(), 'same'), 0, 1))

def insects():
    credits = []
    for kind, (url, author, start, band, only) in INSECTS.items():
        sound = read(url, HIGH)
        song = loop(chirps(sound, HIGH) if only else sound, start, CHIRPS, band, HIGH)
        write(kind, song * min(1, .9 / np.abs(song).max()), HIGH, '-cutoff', '15500', '-b:a', '64k')
        page = url.replace('static.inaturalist.org/sounds', 'www.inaturalist.org/sounds').rsplit('.', 1)[0]
        credits.append(f'{kind}.mp3: {author}, CC BY 4.0, {page}')
    return credits

def read(url, rate=RATE):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fetch(url), '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)

def write(name, sound, rate=RATE, *more):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '48k', *more, OUT / f'{name}.mp3'], input=sound.astype(np.float32).tobytes(), check=True)

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob('*.mp3'): old.unlink()
    credits = ['Głosy zwierząt, szum potoku i kroki to fragmenty tych nagrań, przefiltrowane i z wyrównaną głośnością.', 'Fragmenty nagrań na licencji CC BY-SA są udostępnione na tej samej licencji.', '']
    for kind, recordings in VOICES.items():
        count = 0
        for url, page, author, licence, band, cuts in recordings:
            sound, names = read(url), []
            for start, end in cuts:
                count += 1
                names.append(f'{kind}{count}.mp3')
                write(f'{kind}{count}', clip(sound, start, end, band))
            number = re.search(r'inaturalist.org/sounds/(\d+)', url)
            where = page if isinstance(page, str) else f'https://www.inaturalist.org/observations/{page}' if page else f'https://www.inaturalist.org/sounds/{number[1]}' if number else url
            credits.append(f'{", ".join(names)}: {author or "autor anonimowy"}, {licence}, {where}')
        print(kind, count)
    write('stream', loop(read(STREAM[0]), STREAM[3]))
    credits.append(f'stream.mp3: {STREAM[1]}, {STREAM[2]}, {STREAM[0]}')
    credits += insects() + steps()
    (OUT / 'autorzy.txt').write_text('\n'.join(credits) + '\n')
