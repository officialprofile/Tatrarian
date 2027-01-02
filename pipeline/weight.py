#!/usr/bin/env python3
"""Weigh every place for its label: how many people read about it in the Polish Wikipedia (two months of page views)
and, for a summit, how far it rises above the saddle that joins it to a higher one (its prominence)."""
import json, math, os
import numpy as np
from numba import njit
from config import CELL, OUT, RAW
from fetch_wiki import api, chunks

STEP = 2                                                 # the terrain at every second node, 10 m
# Summits read about under another title than their own, or without a link in OpenStreetMap.
TITLES = {'Wielki Giewont': 'Giewont', 'Wysoka': 'Wysoka (Tatry)'}


def views(titles):
    cache = os.path.join(RAW, 'views.json')
    known = json.load(open(cache)) if os.path.exists(cache) else {}
    for names in chunks(sorted(titles - set(known)), 50):
        found, more = dict.fromkeys(names, 0), {}
        while more is not None:
            data = api('pl.wikipedia.org', action='query', prop='pageviews', pvipdays=60, titles='|'.join(names), **more)
            for page in data['query']['pages'].values():
                if 'pageviews' in page:
                    # Without the ten loudest days: an accident in the news brings thousands of readers to a gully.
                    found[page['title']] = round(sum(sorted(v or 0 for v in page['pageviews'].values())[:-10]) * 1.2)
            more = data.get('continue')
        known.update(found)
        json.dump(known, open(cache, 'w'), ensure_ascii=False)
    return known


@njit
def prominence(ground, order):
    """Lower the water from the highest top: where two islands meet, the lower top gets its height above that place."""
    rows, cols = ground.shape
    flat, up, top, out = ground.ravel(), np.full(ground.size, -1, np.int32), np.zeros(ground.size, np.int32), np.zeros(ground.size, np.float32)

    def island(i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i

    for i in order:
        up[i] = top[i] = i
        y, x = divmod(i, cols)
        for b in range(max(0, y - 1), min(rows, y + 2)):
            for a in range(max(0, x - 1), min(cols, x + 2)):
                if up[b * cols + a] < 0:
                    continue
                r, s = island(i), island(b * cols + a)
                if r != s:
                    if flat[top[r]] < flat[top[s]]:
                        r, s = s, r
                    out[top[s]] = flat[top[s]] - flat[i]
                    up[s] = r
    out[order[0]] = flat[order[0]] - flat[order[-1]]
    return out.reshape(rows, cols)


def main():
    path = os.path.join(OUT, 'places.json')
    places = json.load(open(path))
    title = lambda p: p['k'] == 'peak' and TITLES.get(p['n']) or p.get('wiki')
    read = views({title(p) for p in places} - {None})
    ground = np.load(os.path.join(RAW, 'bare.npy'), mmap_mode='r')[::STEP, ::STEP].astype(np.float32)
    tops = prominence(ground, np.argsort(-ground, axis=None, kind='stable').astype(np.int32))
    peaks = [p for p in places if p['k'] == 'peak']
    at = np.array([(p['x'], p['y']) for p in peaks])
    rise = dict.fromkeys(map(id, peaks), 0)
    # A top on the grid belongs to the nearest summit, not to the crag beside it.
    for r, c in np.argwhere(tops > 5):
        gap = np.hypot(*(at - (c * CELL * STEP, r * CELL * STEP)).T)
        k = gap.argmin()
        if gap[k] < 80:
            rise[id(peaks[k])] = max(rise[id(peaks[k])], float(tops[r, c]))
    for p in places:
        # Gullies are read about for their accidents, not for their size.
        readers = read.get(title(p), 0) / (10 if 'żleb' in p['n'].lower() else 1)
        p['w'] = round(1 + math.sqrt(min(readers, 10000)) / 4 + math.sqrt(min(rise.get(id(p), 0), 500)) / 2, 1)
    with open(path, 'w') as f:
        json.dump(places, f, ensure_ascii=False, separators=(',', ':'))
    print('weighed', len(places), 'heaviest', ', '.join(f"{p['n']} {p['w']}" for p in sorted(places, key=lambda p: -p['w'])[:12]))


if __name__ == '__main__':
    main()
