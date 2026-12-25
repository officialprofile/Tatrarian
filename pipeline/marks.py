"""Things people know the mountains by: crosses, shrines, masts, lookout towers, observatories, ski jumps, monuments."""
import math
import geo
from config import W, H, CELL

# The cross on Giewont stands 15 m above the rock; the one on Kriváň has two arms, as in the coat of arms of Slovakia.
SPECIAL = {'Krzyż na Giewoncie': 'iron', 'Replika krzyża z Giewontu': 'iron', 'Kriváň': 'double'}
BELL = ('bell_tower',)


def number(t, key, default):
    try:
        return float(t[key].replace(',', '.').split()[0])
    except (KeyError, ValueError, IndexError):
        return default


def kind(t):
    """Shape and height in metres, or None."""
    made, old, use = t.get('man_made'), t.get('historic'), t.get('tower:type')
    if t.get('name') in SPECIAL and made == 'cross':
        k = SPECIAL[t['name']]
        return k, number(t, 'height', 4.5) if k == 'iron' else 4.5
    if made == 'cross' or t.get('summit:cross') == 'yes' or old == 'wayside_cross' or t.get('memorial') == 'cross':
        return 'cross', number(t, 'height', 3.2)
    if old == 'wayside_shrine' and not t.get('building') and t.get('amenity') != 'place_of_worship':
        return 'shrine', 2.6
    if made == 'telescope':
        return 'dome', 9 if number(t, 'ele', 0) > 1500 else 5
    if made == 'chimney':
        return 'chimney', number(t, 'height', 18)
    if made in ('tower', 'mast') and use not in BELL:
        if use == 'observation':
            return 'lookout', number(t, 'height', 12)
        return 'mast', number(t, 'height', 32 if made == 'tower' and use else 24 if use else 10)
    if old == 'memorial' and t.get('memorial') in ('statue', 'bust'):
        return 'statue', number(t, 'height', 2)
    if old in ('memorial', 'monument') and t.get('memorial') not in ('plaque', 'pavement_plaque', 'statue', 'bust'):
        return 'stone', 1.5
    return None


def slopes():
    """What keeps a ski jump free of trees: [(line, metres on both sides)] and the outlines of the landing slopes."""
    lines, areas = [], []
    for e in geo.load('marks'):
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('piste:type') == 'ski_jump':
            lines.append(geo.line(e['geometry']))
        elif e['type'] == 'way' and t.get('sport') == 'ski_jumping' and t.get('leisure') == 'pitch':
            areas.append(geo.line(e['geometry']))
    return lines, areas


def stands():
    """Stands for spectators: {building id: (outline, the point they look at, whether they are only a walk behind the rows)}."""
    lines, out, plans = slopes()[0], {}, {}
    for e in geo.load('buildings'):
        for role, pts in geo.rings(e):
            if role == 'outer':
                plans[e['id']] = pts[:-1]
                if e.get('tags', {}).get('building') == 'grandstand':
                    cx, cy = (sum(v) / len(pts) for v in zip(*pts))
                    best = None
                    for (ax, ay), (bx, by) in (s for l in lines for s in zip(l, l[1:])):
                        t = max(0, min(1, ((cx - ax) * (bx - ax) + (cy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
                        q = (ax + (bx - ax) * t, ay + (by - ay) * t)
                        if not best or math.dist(q, (cx, cy)) < best[0]:
                            best = math.dist(q, (cx, cy)), q
                    if best and best[0] < 60:
                        out[e['id']] = pts[:-1], best[1], False
    # The curved gallery at the back of a horseshoe is a building of its own on the map.
    for plan, eye, _ in list(out.values()):
        if len(plan) > 12:
            for k, pts in plans.items():
                if k not in out and len(pts) > 12 and sum(min(math.dist(p, q) for q in plan) < 20 for p in pts) == len(pts):
                    out[k] = pts, eye, True
    return out


def middle(e):
    if e['type'] == 'node':
        return geo.local([(e['lon'], e['lat'])])[0]
    pts = geo.line(e.get('geometry', []))
    return tuple(sum(v) / len(pts) for v in zip(*pts)) if pts else None


def heading(p, lines):
    """Direction of the nearest path within 60 m in radians; crosses and shrines face it."""
    best, turn = 60, 0
    for line in lines:
        for (ax, ay), (bx, by) in zip(line, line[1:]):
            if min(abs(ax - p[0]), abs(bx - p[0])) > 150 or min(abs(ay - p[1]), abs(by - p[1])) > 150:
                continue
            l2 = (bx - ax) ** 2 + (by - ay) ** 2 or 1
            t = max(0, min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2))
            d = math.hypot(ax + (bx - ax) * t - p[0], ay + (by - ay) * t - p[1])
            if d < best:
                best, turn = d, math.atan2(by - ay, bx - ax)
    return turn


def marks(ground, lines):
    """[{k: shape, p: [east, north, ground, height] in decimetres, t: turn in mrad, or l: line of points}]"""
    inside = lambda q: q and 30 < q[0] < W * CELL - 30 and 30 < q[1] < H * CELL - 30
    dm = lambda *v: [round(float(a) * 10) for a in v]
    out, taken = [], []
    # Highest first: a shrine mapped three times is one shrine.
    found = [(kind(e.get('tags', {})), middle(e)) for e in geo.load('marks')]
    for (k, tall), q in sorted((f for f in found if f[0] and inside(f[1])), key=lambda f: -f[0][1]):
        if any(math.dist(q, o) < (4 if k == 'dome' else 6) for o in taken):
            continue
        taken.append(q)
        turn = 0 if k in ('iron', 'double', 'dome', 'chimney', 'mast', 'lookout') else heading(q, lines)
        out.append({'k': k, 'p': dm(*q, ground(*q), tall), 't': round(turn * 1000)})
    for pts, eye, walk in stands().values():
        out.append({'k': 'stand', 'l': [dm(*q, ground(*q)) for q in pts], 'c': dm(*eye), **({'walk': 1} if walk else {})})
    for e in geo.load('marks'):
        t = e.get('tags', {})
        if e['type'] != 'way':
            continue
        pts = geo.line(e['geometry'])
        if t.get('piste:type') == 'ski_jump' and len(pts) > 2 and all(map(inside, pts)):
            out.append({'k': 'jump', 'l': [dm(*q, ground(*q)) for q in pts]})
        elif t.get('piste:type') == 'ski_jump_landing' and all(map(inside, pts)):
            # Only the landing slope is mapped: the run-up lies above it.
            top, foot = max(pts, key=lambda q: ground(*q)), min(pts, key=lambda q: ground(*q))
            l = math.dist(top, foot)
            start = tuple(a + (a - b) / l * 85 for a, b in zip(top, foot))
            out.append({'k': 'jump', 'l': [dm(*q, ground(*q)) for q in (start, top, foot)]})
        elif t.get('amenity') == 'grave_yard' and all(map(inside, pts)):
            out.append({'k': 'yard', 'l': [dm(*q, ground(*q)) for q in pts]})
    return out


def landmarks(ground, known):
    """Named things of this kind with an article of their own, as places."""
    out, names = [], {p['n'] for p in known}
    for e in geo.load('marks'):
        t, q = e.get('tags', {}), middle(e)
        name = t.get('name:pl') or t.get('name')
        if not name or name in names or not q or not (0 <= q[0] < W * CELL and 0 <= q[1] < H * CELL) or t.get('natural'):
            continue
        if not (t.get('wikipedia') or t.get('wikidata') and t.get('man_made') or name in ('Tatras Tower', 'SkyWalk Serce Poronina')):
            continue
        if 'železnica' in name or 'Tajch' in name:
            continue
        names.add(name)
        name = name.replace(' imienia ', ' im. ')
        p = {'n': name, 'k': 'landmark', 'x': round(q[0]), 'y': round(q[1]), 'e': round(float(ground(*q)))}
        for tag, key in (('wikipedia', 'wp'), ('wikidata', 'wd')):
            if t.get(tag):
                p[key] = t[tag]
        if t.get('name:pl') and t.get('name') != name:
            p['sk'] = t['name']
        out.append(p)
    return out
