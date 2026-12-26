#!/usr/bin/env python3
"""Walls, ribs and gullies that a grid of 5 m cannot hold: what the 2.5 m grid adds to it, only where that is rock.

Run after build.py and caves.py. tiles/<i>_<j>.f.gz has the difference in steps of 5 cm for 515 x 515 nodes, one more on
every side like the other tiles; meta.json lists the tiles that have one. Where something was built, or water and roads
have changed the ground, nothing is added: there the 5 m grid is what everything stands on."""
import gzip, json, os
from multiprocessing import Pool
import numpy as np
from scipy import ndimage
from config import RAW, OUT, CELL, CHUNK, W, H, NX, NY
from lakes import read_tiles

STEP, LEAST = 20, .03                          # steps per metre; share of a chunk that has to be rough
smooth = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def halved(g):
    """The triangles of the 5 m grid at nodes 2.5 m apart (see drawn() in shape.py)."""
    g = np.pad(g, ((0, 1), (0, 1)), mode='edge')
    out = np.empty((2 * H, 2 * W), np.float32)
    j, i = np.ogrid[:H, :W]
    a, b, c, d = g[:-1, :-1], g[:-1, 1:], g[1:, :-1], g[1:, 1:]
    out[::2, ::2], out[::2, 1::2], out[1::2, ::2] = a, (a + b) / 2, (a + c) / 2
    out[1::2, 1::2] = np.where((i + j) % 2 == 0, a + d, b + c) / 2
    return out


def standing():
    """Cells on which something stands, or that lead into the hill."""
    load = lambda name: json.load(open(os.path.join(OUT, name + '.json')))
    at = np.zeros((H, W), bool)

    def mark(x, y, r=0):
        i, j = round(x / CELL), round(y / CELL)
        at[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1] = True

    for m in load('marks'):
        for p in m.get('l', [m.get('p')]):
            mark(p[0] / 10, p[1] / 10, 1)
    for l in load('lifts'):
        for p in l['s']:
            mark(p[0] / 10, p[1] / 10, 1)
    for c in load('caves'):
        x, y, _ = c['at']
        for k, *_ in c['doors']:
            mark(x + c['nodes'][3 * k] / 10, y + c['nodes'][3 * k + 1] / 10, 3)
    for b in load('roads')['bridges']:
        pts = np.cumsum(np.reshape(b[4:], (-1, 2)), 0) / 10
        for p, q in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 2 + int(np.hypot(*(q - p)) / CELL)):
                mark(*(p + (q - p) * t))
    # Water runs over the triangles of the 5 m grid too.
    for s in load('streams'):
        pts = np.cumsum(np.reshape(s['p'], (-1, 2)), 0) / 10
        for p, q in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 2 + int(np.hypot(*(q - p)) / CELL)):
                mark(*(p + (q - p) * t))
    return at


def pack(a):
    q = np.round(a * STEP).astype(np.int32)
    z = ((q << 1) ^ (q >> 31)).astype(np.uint16)
    return gzip.compress((z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes(), 9, mtime=0)


def main():
    load = lambda name: np.load(os.path.join(RAW, name + '.npy'))
    height, cover = read_tiles()
    bare, half, built = load('bare'), load('half'), load('built')
    fixed = built | standing() | ((cover & 7) == 7) | (cover == (6 | 1 << 3)) | (np.abs(height - bare) > .15)
    away = ndimage.distance_transform_edt(~fixed).astype(np.float32) * CELL
    more = half - halved(bare)
    rough = np.sqrt(ndimage.gaussian_filter(more ** 2, 4))
    share = smooth(rough, .2, .45)
    chosen = share.reshape(NY, 2 * CHUNK, NX, 2 * CHUNK).mean((1, 3)) > LEAST
    # Fades out towards chunks without a tile of this kind.
    has = np.pad(chosen.repeat(2 * CHUNK, 0).repeat(2 * CHUNK, 1), 1)
    edge = ndimage.distance_transform_edt(has)[1:-1, 1:-1].astype(np.float32) * CELL / 2
    share *= np.clip((edge - CELL / 2) / 20, 0, 1) * halved(np.clip((away - 6) / 12, 0, 1))
    more *= share
    padded, names, size = np.pad(more, ((1, 2), (1, 2)), mode='edge'), [], 0
    folder = os.path.join(OUT, 'tiles')
    for f in os.listdir(folder):
        if f.endswith('.f.gz'):
            os.remove(os.path.join(folder, f))
    jobs = [(i, j) for j, i in np.argwhere(chosen).tolist()]
    n = 2 * CHUNK
    with Pool(16) as pool:
        for (i, j), data in zip(jobs, pool.imap(pack, (padded[j * n:(j + 1) * n + 3, i * n:(i + 1) * n + 3] for i, j in jobs))):
            open(os.path.join(folder, f'{i}_{j}.f.gz'), 'wb').write(data)
            names.append(j * NX + i)
            size += len(data)
    path = os.path.join(OUT, 'meta.json')
    meta = {**json.load(open(path)), 'detail': names}
    json.dump(meta, open(path, 'w'), separators=(',', ':'))
    print(f'{len(names)} of {NX * NY} chunks, {size / 1e6:.1f} MB, rough share {share.mean():.3f}, largest difference {np.abs(more).max():.1f} m')


if __name__ == '__main__':
    main()
