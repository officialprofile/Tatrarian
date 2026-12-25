"""Beds of the mountain lakes: lakes.gz (depths on the 5 m grid) and lakes.json (what is known about each lake).

Run after build.py; it reads the finished tiles. No isobaths are published as data, so the shape is a model:
greatest depth and volume are the measured ones, the shore is the mapped one, and the bed falls fastest
where the slope above the water is steepest."""
import gzip, json, os
import numpy as np
from scipy import ndimage, optimize
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
import geo
from build import DEPTH, pack_height
from config import CELL, CHUNK, NX, NY, OUT, W, H

# Greatest depth (m) and volume (thousands of m3): pl.wikipedia.org/wiki/Lista_jezior_w_Tatrach (after WIG 1934, TANAP 1961-64, Szaflarski 1936).
MEASURED = json.load(open(os.path.join(os.path.dirname(__file__), 'lakes_measured.json')))
# How deep a white disc is seen (m), where it was measured: pl.wikipedia.org/wiki/Jeziora_tatrzańskie
CLEAR = {'Wielki Hińczowy Staw': 19, 'Czarny Staw pod Rysami': 17, 'Morskie Oko': 12, 'Smreczyński Staw': 2, 'Toporowy Staw Niżni': 2, 'Toporowy Staw Wyżni': 2}
# Lakes with fish: b brown trout, s brook trout from North America.
# TPN "Życie tatrzańskich wód"; "Brown and brook trout populations in the Tatra Mountain lakes" (2015).
FISH = {'Morskie Oko': 'b', 'Popradzki Staw': 'b', 'Wielki Hińczowy Staw': 'b', 'Szczyrbskie Jezioro': 'b', 'Czarny Staw Gąsienicowy': 's', 'Zielony Staw Gąsienicowy': 's',
        'Litworowy Staw Gąsienicowy': 's', 'Przedni Staw Polski': 's', 'Wielki Staw Polski': 's'}
# Plants rooted in the bed: [kind, from, to (m), share of that belt].
# Senetra et al. 2020 (Five Polish Lakes); Potamogeton friesii in Morskie Oko; Sparganium angustifolium in the Slovak lakes.
PLANTS = {'Przedni Staw Polski': [['crowfoot', 1.5, 4, .75], ['stonewort', 4, 11.5, .4]], 'Mały Staw Polski': [['crowfoot', .3, 1.8, .85]], 'Morskie Oko': [['pondweed', 1.2, 5, .3]],
          'Pośredni Staw Rohacki': [['burreed', .3, 1.6, .85]], 'Mały Staw Rohacki': [['burreed', .3, 1.6, .85]], 'Niżni Żabi Staw Białczański': [['burreed', .3, 1.6, .35]]}
# The list and the map call them differently.
ALIAS = {'Dwoisty Staw Wschodni': 'Wschodni Dwoisty Staw', 'Dwoisty Staw Zachodni': 'Zachodni Dwoisty Staw', 'Pusty Staw': 'Pusty Staw Staroleśny',
         'Pośredni Staw Rohacki': 'Tretie Roháčske pleso', 'Mały Staw Rohacki': 'Druhé Roháčske pleso'}


def read_tiles():
    """Heights and land cover on the whole grid, back from the tiles."""
    height, cover = np.zeros((H + 3, W + 3), np.float32), np.zeros((H + 3, W + 3), np.uint8)
    side = CHUNK + 3
    raw = lambda name: np.frombuffer(gzip.open(os.path.join(OUT, 'tiles', name)).read(), np.uint8)
    for j in range(NY):
        for i in range(NX):
            at = np.s_[j * CHUNK:j * CHUNK + side, i * CHUNK:i * CHUNK + side]
            b = raw(f'{i}_{j}.h.gz').astype(np.int32)
            z = (b[:side * side] | b[side * side:] << 8).reshape(side, side)
            height[at] = np.cumsum(np.cumsum((z >> 1) ^ -(z & 1), axis=0), axis=1) / 10
            cover[at] = raw(f'{i}_{j}.c.gz').reshape(side, side)
    return height[1:-2, 1:-2], cover[1:-2, 1:-2]


def solve(inside, edge, source):
    """Laplace(u) = -source inside, u = edge outside."""
    at = np.full(inside.shape, -1)
    at[inside] = np.arange(inside.sum())
    y, x = np.nonzero(inside)
    rows, cols, vals, b = [np.arange(len(y))], [np.arange(len(y))], [np.full(len(y), 4.)], np.full(len(y), float(source))
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        k = at[y + dy, x + dx]
        rows.append(np.nonzero(k >= 0)[0]); cols.append(k[k >= 0]); vals.append(np.full((k >= 0).sum(), -1.))
        b += np.where(k < 0, edge[y + dy, x + dx], 0)
    u = np.zeros(inside.shape)
    u[inside] = spsolve(coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))).tocsr(), b)
    return u


def bed(lake, near, land, level, deepest, mean):
    """Depth in metres of every cell. near: metres to the shore; land: heights around."""
    away = ndimage.distance_transform_edt(~lake) * CELL
    ring = (away > 8) & (away < 60)
    rise = np.where(ring, np.clip((land - level) / np.maximum(away, 1), .03, 1.3), 0)
    weight = ndimage.gaussian_filter(ring.astype(float), 5)
    steep = ndimage.gaussian_filter(rise, 5) / np.maximum(weight, 1e-9)
    bowl = solve(lake, np.zeros(lake.shape), 1) * solve(lake, steep, 0) ** .8
    bowl /= bowl.max()
    # Steep sides and a flat floor, or the other way round: whatever holds the measured volume.
    share = np.clip(mean / deepest, .12, .8)
    shape = lambda p: 1 - (1 - bowl[lake]) ** p
    p = optimize.brentq(lambda p: shape(p).mean() - share, .05, 40)
    depth = np.zeros(lake.shape)
    depth[lake] = deepest * shape(p)
    # Debris and hollows on the slopes; silt has levelled the floor.
    rng = np.random.default_rng(int(level * 10))
    rough = sum(a * ndimage.gaussian_filter(rng.standard_normal(lake.shape), s) * s * 3.5 for a, s in ((.35, 1.2), (.65, 3.5)))
    depth *= 1 + .05 * rough * lake * (1 - bowl ** 2)
    # By the shore the bed starts exactly at the mapped line.
    near = np.maximum(near, .4)
    rim = min(10., near[lake].max() * .6)
    k = tuple(ndimage.distance_transform_edt(~(lake & (near >= rim)), return_distances=False, return_indices=True))
    shallow = lake & (near < rim)
    depth[shallow] = (depth[k] * (near / near[k]) ** .9)[shallow]
    return np.where(lake, np.clip(depth, .1, deepest), 0)


def main():
    height, cover = read_tiles()
    water, near = (cover & 7) == 7, DEPTH[cover >> 3] / .3         # metres to the shore, see waters() in build.py
    places = [p for p in json.load(open(os.path.join(OUT, 'places.json'))) if p['k'] == 'lake']
    known = {}
    for name, (deepest, volume, area) in MEASURED.items():
        for p in places:
            if ALIAS.get(name, name) in (p['n'], p.get('wiki', '').split(' (')[0]):
                known[id(p)] = (name, deepest, volume, area)
    out, data, seen = [], b'', set()
    for e in geo.load('water'):
        t = e.get('tags', {})
        if t.get('natural') != 'water' or t.get('water') in ('river', 'stream'):
            continue
        for role, ring in geo.rings(e):
            if role != 'outer':
                continue
            x, y = np.array(ring).T
            i0, j0, i1, j1 = int(x.min() // CELL) - 14, int(y.min() // CELL) - 14, int(x.max() // CELL) + 16, int(y.max() // CELL) + 16
            if i0 < 0 or j0 < 0 or i1 >= W or j1 >= H or i1 - i0 > 400:
                continue
            at = np.s_[j0:j1, i0:i1]
            # The lake itself: the largest piece of level water here.
            wet, h = water[at], height[at]
            inner = wet.copy()
            inner[:12] = inner[-12:] = inner[:, :12] = inner[:, -12:] = False
            if inner.sum() < 12:
                continue
            level = float(np.median(h[inner]))
            piece, _ = ndimage.label(wet & (abs(h - level) < .06))
            count = np.bincount(piece[inner])[1:] if piece[inner].any() else []
            if not len(count):
                continue
            lake = piece == 1 + np.argmax(count)
            if lake[0].any() or lake[-1].any() or lake[:, 0].any() or lake[:, -1].any():
                continue
            cells = int(lake.sum())
            key = (i0 + int(np.nonzero(lake.any(0))[0][0]), j0 + int(np.nonzero(lake.any(1))[0][0]))
            if cells < 24 or level < 1050 or key in seen:
                continue
            seen.add(key)
            ys, xs = np.nonzero(lake)
            gap = lambda p: np.hypot(p['x'] / CELL - i0 - xs, p['y'] / CELL - j0 - ys).min() * CELL
            here = sorted((p for p in places if id(p) in known and gap(p) < 40), key=lambda p: abs(np.log(known[id(p)][3] * 1e4 / (cells * 25))))
            if here:
                name, deepest, volume, _ = known.pop(id(here[0]))
                mean = volume * 1e3 / (cells * 25)
            else:
                name, deepest = '', min(8., .055 * (cells * 25) ** .5)       # like the measured lakes of this size
                mean = deepest * .42
            depth = bed(lake, near[at], h, level, deepest, mean)
            a = np.s_[max(ys.min() - 1, 0):ys.max() + 2, max(xs.min() - 1, 0):xs.max() + 2]
            away = ndimage.distance_transform_edt(~lake) * CELL
            shore = (away > 0) & (away < 50)
            item = {'n': name, 'i': i0 + int(a[1].start), 'j': j0 + int(a[0].start), 'w': int(a[1].stop - a[1].start), 'h': int(a[0].stop - a[0].start), 'level': round(level, 1),
                    'deep': deepest if name else 0, 'clear': CLEAR.get(name) or (15 if level > 1800 else 13 if level > 1600 else 9 if level > 1450 else 4),
                    'wood': round(float((((cover[at] >> 3) > 2) & ~wet)[shore].mean()), 2)}
            for field, source in (('fish', FISH), ('plants', PLANTS)):
                if name in source:
                    item[field] = source[name]
            out.append(item)
            data += gzip.decompress(pack_height(depth[a]))
            if name:
                print(f'{name:32} {cells * 25 / 1e4:6.2f} ha  deepest {depth.max():5.1f} / {deepest:5.1f}  mean {depth[lake].mean():5.1f} / {mean:5.1f}')
    packed = gzip.compress(data, 9, mtime=0)
    open(os.path.join(OUT, 'lakes.gz'), 'wb').write(packed)
    json.dump(out, open(os.path.join(OUT, 'lakes.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('lakes', len(out), 'measured', sum(1 for l in out if l['n']), 'of', len(MEASURED), 'bytes', len(packed))
    print('not found:', [n for n in MEASURED if n not in {l['n'] for l in out}])


if __name__ == '__main__':
    main()
