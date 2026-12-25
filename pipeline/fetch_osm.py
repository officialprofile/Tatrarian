#!/usr/bin/env python3
"""Fetch names, trails, roads, lifts, water and land cover from OpenStreetMap (Overpass, ODbL)."""
import os, subprocess, time
from config import RAW, LONLAT

W_, S, E, N = LONLAT
BOX = f'({S},{W_},{N},{E})'
QUERIES = {
    'places': f'''(
        node["natural"~"^(peak|saddle|cave_entrance|spring)$"]["name"]{BOX};
        nwr["natural"~"^(valley|water|cliff|arete|ridge)$"]["name"]{BOX};
        nwr["waterway"="waterfall"]["name"]{BOX};
        nwr["place"~"^(locality|village|town|suburb|quarter|neighbourhood|hamlet|isolated_dwelling)$"]["name"]{BOX};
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
    'roads': f'(way["highway"]{BOX}; way["amenity"="parking"]{BOX}; relation["amenity"="parking"]{BOX};'
             f' way["railway"~"^(rail|narrow_gauge|light_rail|tram|funicular)$"]{BOX};); out geom;',
    'lifts': f'way["aerialway"]{BOX}->.lines; .lines out geom; node(w.lines)["aerialway"]; out;',
    'marks': f'''(
        nwr["man_made"~"^(cross|tower|mast|observatory|telescope|obelisk|chimney|communications_tower|lighthouse|flagpole|water_tower)$"]{BOX};
        nwr["historic"~"^(wayside_cross|wayside_shrine|monument|memorial|aircraft|cannon|ruins|castle)$"]{BOX};
        nwr["summit:cross"="yes"]{BOX}; nwr["tower:type"]{BOX}; nwr["telescope:type"]{BOX};
        nwr["amenity"~"^(place_of_worship|grave_yard)$"]{BOX}; nwr["landuse"="cemetery"]{BOX};
        nwr["leisure"~"^(stadium|bird_hide)$"]{BOX}; nwr["sport"="ski_jumping"]{BOX}; nwr["piste:type"="ski_jump"]{BOX};
        nwr["tourism"~"^(attraction|artwork)$"]{BOX}; nwr["waterway"="dam"]{BOX}; way["man_made"~"^(pier|bridge)$"]{BOX};
      ); out geom;''',
    'caves': f'way["highway"]["tunnel"]{BOX}; out geom;',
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
