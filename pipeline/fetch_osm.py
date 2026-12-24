#!/usr/bin/env python3
"""Fetch names, trails, water and land cover from OpenStreetMap (Overpass, ODbL)."""
import os, subprocess, time
from config import RAW, LONLAT

W_, S, E, N = LONLAT
BOX = f'({S},{W_},{N},{E})'
QUERIES = {
    'places': f'''(
        node["natural"~"^(peak|saddle|cave_entrance|spring)$"]["name"]{BOX};
        nwr["natural"~"^(valley|water|cliff|arete|ridge)$"]["name"]{BOX};
        nwr["waterway"="waterfall"]["name"]{BOX};
        nwr["place"~"^(locality|village|town|hamlet|isolated_dwelling)$"]["name"]{BOX};
        nwr["tourism"~"^(alpine_hut|wilderness_hut|viewpoint|museum)$"]["name"]{BOX};
        nwr["landuse"="meadow"]["name"]{BOX};
        nwr["natural"~"^(grassland|wood)$"]["name"]{BOX};
      ); out tags center;''',
    'trails': f'relation["route"="hiking"]{BOX}; out geom;',
    'valleys': f'way["natural"="valley"]["name"]{BOX}; out geom;',
    'water': f'(way["natural"="water"]{BOX}; relation["natural"="water"]{BOX};'
             f' way["waterway"~"^(stream|river)$"]{BOX};); out geom;',
    'cover': f'(way["natural"~"^(wood|scrub|scree|bare_rock|grassland|shingle|fell|heath)$"]{BOX};'
             f' relation["natural"~"^(wood|scrub|scree|bare_rock|grassland|shingle|fell|heath)$"]{BOX};'
             f' way["landuse"~"^(forest|meadow|residential)$"]{BOX};'
             f' relation["landuse"~"^(forest|meadow|residential)$"]{BOX};); out geom;',
    'buildings': f'(way["building"]{BOX}; relation["building"]{BOX};'
                 f' nwr["tourism"~"^(alpine_hut|wilderness_hut)$"]{BOX};); out geom;',
}
DIR = os.path.join(RAW, 'osm')
os.makedirs(DIR, exist_ok=True)
for name, q in QUERIES.items():
    path = os.path.join(DIR, name + '.json')
    if os.path.exists(path):
        continue
    for attempt in range(10):
        rc = subprocess.run(['curl', '-sS', '--fail', '-m', '400', '-A', 'tatrarian-pipeline/0.1',
                             '-o', path + '.tmp', 'https://overpass-api.de/api/interpreter',
                             '--data-urlencode', f'data=[out:json][timeout:300];{q}']).returncode
        if rc == 0:
            os.rename(path + '.tmp', path)
            print(name, os.path.getsize(path), flush=True)
            break
        time.sleep(20 * (attempt + 1))
    else:
        raise SystemExit('Overpass failed for ' + name)
