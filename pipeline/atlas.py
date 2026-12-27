#!/usr/bin/env python3
"""atlas.json: what the app tells about species (species.py), how high they live (observations gathered by GBIF.org)
and their photographs from Wikimedia Commons."""
import json, os, time, urllib.parse, urllib.request
import numpy as np
import geo
from config import CELL, H, LONLAT, OUT, RAW, W
from fetch_wiki import UA, photographs
from species import GROUPS, SPECIES

# GBIF puts these under another name.
ALIAS = {'Rupicapra rupicapra tatrica': 'Rupicapra rupicapra', 'Marmota marmota latirostris': 'Marmota marmota',
         'Leontopodium alpinum': 'Leontopodium nivale', 'Anemone narcissiflora': 'Anemonastrum narcissiflorum'}
ENOUGH = 10                  # observations for a range of heights
MOST = 3000


def gbif(path, **q):
    url = f'https://api.gbif.org/v1/{path}?' + urllib.parse.urlencode(q)
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except OSError as e:
            print('gbif', e, flush=True)
            time.sleep(10 * (attempt + 1))
    raise SystemExit('GBIF unreachable')


def observations(latin):
    """[lon, lat, uncertainty, month, year, elevation] of what was seen in the Tatras; kept in raw/."""
    file = os.path.join(RAW, 'gbif.json')
    known = json.load(open(file)) if os.path.exists(file) else {}
    if latin not in known:
        match = gbif('species/match', name=ALIAS.get(latin, latin))
        key, found = match.get('acceptedUsageKey') or match.get('usageKey'), []
        w, s, e, n = LONLAT
        while len(found) < MOST:
            page = gbif('occurrence/search', taxonKey=key, geometry=f'POLYGON(({w} {s},{e} {s},{e} {n},{w} {n},{w} {s}))',
                        hasCoordinate='true', hasGeospatialIssue='false', limit=300, offset=len(found))
            found += [[r['decimalLongitude'], r['decimalLatitude'], r.get('coordinateUncertaintyInMeters'), r.get('month'), r.get('year'), r.get('elevation')] for r in page['results']]
            if page['endOfRecords']:
                break
        known[latin] = found
        json.dump(known, open(file, 'w'))
    return known[latin]


def main():
    model = np.load(os.path.join(RAW, 'model.npy'), mmap_mode='r')       # 1.25 m, south first
    fine = model.shape[1] / (W * CELL)
    photo = photographs([{} for _ in SPECIES], {}, {i: s['photo'] for i, s in enumerate(SPECIES.values())})
    atlas = {}
    for i, (kind, s) in enumerate(SPECIES.items()):
        seen, heights = set(), []
        for lon, lat, error, month, year, up in observations(s['latin']) if 'low' not in s else []:
            [(x, n)] = geo.local([(lon, lat)])
            # A series of pictures of one animal is one observation.
            if not (0 <= x < W * CELL and 0 <= n < H * CELL) or (round(x, -2), round(n, -2), month, year) in seen:
                continue
            seen.add((round(x, -2), round(n, -2), month, year))
            ground = float(model[int(n * fine), int(x * fine)])
            if up and abs(up - ground) < 400:
                heights.append(up)
            elif error and error <= 250:
                heights.append(ground)
        assert 'low' in s or len(heights) >= ENOUGH, f'{kind}: {len(heights)} observations'
        # Without the few seen in gardens or on the way.
        span = [s['low'], s['high']] if 'low' in s else [int(round(v, -1)) for v in np.percentile(heights, [5, 95])]
        atlas[kind] = {k: s[k] for k in ('n', 'latin', 'group', 'family', 'tags', 'year', 'd')} | {'height': span, 'photo': photo[i]}
        if heights:
            atlas[kind]['seen'] = len(heights)
        if 'go' in s:
            atlas[kind]['go'] = s['go']
        print(f"{s['n']:32}", span, len(heights) or 'from books', flush=True)
    with open(os.path.join(OUT, 'atlas.json'), 'w') as f:
        json.dump({'groups': GROUPS, 'species': atlas}, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
