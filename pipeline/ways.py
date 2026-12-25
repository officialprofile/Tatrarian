"""Streets, forest roads, pavements, railways and lifts from OpenStreetMap."""
import json, math
import numpy as np
from scipy import ndimage
from config import CELL, W, H
import geo, rivers

HARD = {'asphalt', 'concrete', 'concrete:plates', 'paved', 'chipseal', 'concrete:lanes'}
STONE = {'paving_stones', 'sett', 'cobblestone', 'unhewn_cobblestone', 'wood', 'bricks'}
LOOSE = {'gravel', 'fine_gravel', 'compacted', 'ground', 'dirt', 'grass', 'unpaved', 'rock', 'sand', 'earth', 'mud', 'pebblestone', 'grass_paver'}
WIDTH = {'primary': 9, 'primary_link': 6, 'secondary': 7, 'secondary_link': 5.5, 'tertiary': 6, 'tertiary_link': 5, 'unclassified': 5, 'residential': 5,
         'living_street': 4.5, 'service': 3.6, 'track': 2.8, 'pedestrian': 6, 'cycleway': 2.4, 'footway': 1.8, 'steps': 1.8, 'path': 1.2}
ASPHALT, PAVED, GRAVEL, RAIL = 'asphalt', 'paved', 'gravel', 'rail'


def number(text):
    try:
        return float(str(text).replace(',', '.').split()[0])
    except (ValueError, IndexError):
        return None


def roads(cover, inside):
    """[{p: points, kind, wide: metres, bridge, drawn}] and the outlines of paved areas {kind: [points]}.

    Marked paths are not drawn: they are trails already."""
    marked = {m['ref'] for r in geo.load('trails') for m in r.get('members', []) if m['type'] == 'way'}
    out, areas = [], {PAVED: [], ASPHALT: []}
    for e in geo.load('roads'):
        t = e.get('tags', {})
        surface, use = t.get('surface', ''), t.get('highway', '')
        if t.get('amenity') == 'parking':
            if t.get('parking') not in ('underground', 'multi-storey', 'rooftop'):
                areas[ASPHALT] += [pts for role, pts in geo.rings(e) if role == 'outer' and inside(pts)]
            continue
        pts = geo.line(e.get('geometry', []))
        if len(pts) < 2 or not inside(pts) or t.get('tunnel', 'no') != 'no' or t.get('indoor') == 'yes':
            continue
        if t.get('railway') in ('rail', 'narrow_gauge', 'light_rail', 'funicular'):
            kind, wide = RAIL, 3
        elif use in WIDTH:
            x, y = pts[len(pts) // 2]
            town = cover[min(H - 1, max(0, round(y / CELL))), min(W - 1, max(0, round(x / CELL)))] & 7 == 6
            walk = use in ('pedestrian', 'cycleway', 'footway', 'steps', 'path')
            if surface in LOOSE or not surface and (use in ('track', 'path') or walk and not town):
                kind = GRAVEL
            elif surface in STONE or walk and use != 'cycleway':
                kind = PAVED
            else:
                kind = ASPHALT
            if t.get('area') == 'yes' and pts[0] == pts[-1]:
                if kind != GRAVEL:
                    areas[kind].append(pts)
                continue
            wide = min(20, max(1, number(t.get('width')) or WIDTH[use]))
        else:
            continue
        out.append({'p': pts, 'kind': kind, 'wide': wide, 'bridge': t.get('bridge', 'no') != 'no' and kind != RAIL,
                    'drawn': use != 'path' or e['id'] not in marked})
    return out, areas


def along(points, step):
    """The line (metres) with a point every `step` metres, and how far along it each is."""
    p = np.array(points, float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    s = np.linspace(0, run[-1], max(2, int(run[-1] / step) + 1))
    return np.interp(s, run, p[:, 0]), np.interp(s, run, p[:, 1]), s


def shelves(height, streets):
    """A level shelf in the slope under every road. Returns the terrain and the cells under roads."""
    x, y, z, half = [], [], [], []
    for r in streets:
        if r['bridge'] or r['wide'] < 2.5 and r['kind'] == GRAVEL:
            continue
        px, py, s = along(r['p'], CELL / 2)
        # Bumps are evened out over some twenty metres.
        level = rivers.sample(height, px / CELL, py / CELL)
        x.append(px / CELL)
        y.append(py / CELL)
        z.append(ndimage.gaussian_filter1d(level, 4, mode='nearest') if len(s) > 4 else level)
        half.append(np.full(len(s), r['wide'] / 2))
    x, y, z, half = map(np.concatenate, (x, y, z, half))
    near, which = np.full((H, W), 99, np.float32), np.zeros((H, W), np.int32)
    rivers.nearest(x, y, half.max() / CELL + 2, near, which)
    edge = near * CELL - half[which]
    share = np.clip(1 - (edge - 2.5) / 5, 0, 1) * (near < 99)
    lift = np.clip((z[which] - height) * share, -2.5, 2.5)
    return (height + lift).astype(np.float32), (near < 99) & (edge < 1.2)


NARROW, WIDE = 1.2, 2.2     # metres of water that a footbridge and a road bridge are built for


def meet(ways, open_, width, streets, area, built):
    """What happens where the ways of water cross roads: gates for rivers.route() and the bridges to build.

    width(way, metres along it): width of the water. Mapped bridges are made long enough to reach both banks."""
    gates, extra, spans = {}, [], []
    town = ndimage.distance_transform_edt(~built) < 8
    for k, found in rivers.crossings(ways, streets).items():
        if k not in open_:
            continue
        px, py, s = along(ways[k], 1)
        for at, r, sine in found:
            road, w, sine = streets[r], width(k, at), max(sine, .4)
            half, shift = road['wide'] / 2, (0, 0)
            x, y = np.interp(at, s, px), np.interp(at, s, py)
            small = road['wide'] < 2.5 and road['kind'] == GRAVEL
            bridge = road['bridge'] or road['kind'] != RAIL and w >= (NARROW if small else WIDE)
            if not bridge and small:
                continue                                 # a step across
            rx, ry, u = along(road['p'], 1)
            m = int(np.hypot(rx - x, ry - y).argmin())
            i, j = int(min(W - 1, max(0, x / CELL))), int(min(H - 1, max(0, y / CELL)))
            if not road['bridge'] and not town[j, i]:
                # In the open the water crosses where the valley meets the road.
                c = np.arange(max(0, m - 15), min(len(u), m + 16))
                ci, cj = (np.clip(np.round(v[c] / CELL).astype(int), 0, n - 1) for v, n in ((rx, W), (ry, H)))
                best = c[int((np.log(area[cj, ci]) - ((c - m) / 7) ** 2).argmax())]
                shift = rx[best] - rx[m], ry[best] - ry[m]
                m = int(best)
                x, y = x + shift[0], y + shift[1]
            gates.setdefault(k, []).append((at, half + 1 if bridge else (half + 1) / sine, not bridge, *shift))
            if not bridge:
                continue
            reach = (w / 2 + 4) / sine
            spans.append((x, y, w / 2 + 3.5))
            if road['bridge']:
                p = road['p']
                for end, short in ((0, reach - u[m]), (-1, reach - (u[-1] - u[m]))):
                    if short > 0:
                        a, b = p[end], p[1 if end == 0 else -2]
                        l = math.dist(a, b) or 1
                        more = (a[0] + (a[0] - b[0]) / l * short, a[1] + (a[1] - b[1]) / l * short)
                        p = [more] + p[1:] if end == 0 else p[:-1] + [more]
                road['p'] = p
            elif not any(q['r'] == r and math.dist(q['at'], (x, y)) < 2 * reach for q in extra):
                part = np.abs(u - u[m]) <= reach
                if part.sum() > 2:
                    extra.append({'p': list(zip(rx[part].tolist(), ry[part].tolist())), 'kind': road['kind'], 'wide': max(road['wide'], 1.4),
                                  'bridge': True, 'drawn': True, 'r': r, 'at': (x, y)})
    return gates, extra, spans


def packed(streets, areas, ground, simplify, coded):
    """For the app: {kind: [[width, points...]]}, filled areas {kind: [points]} and
    bridges [[kind, width, height at both ends, points...]], all in decimetres."""
    lines, bridges = {k: [] for k in (GRAVEL, PAVED, ASPHALT, RAIL)}, []
    for r in streets:
        kind, p, wide = r['kind'], r['p'], round(r['wide'] * 10)
        if r['bridge'] and all(5 < x < W * CELL - 5 and 5 < y < H * CELL - 5 for x, y in p):
            ends = ground(*np.array([p[0], p[-1]]).T)
            bridges.append([[GRAVEL, PAVED, ASPHALT].index(kind), wide, *(round(float(z) * 10) for z in ends)] + coded(simplify(p, .5)))
        elif r['drawn'] and not r['bridge']:
            lines[kind].append([wide] + coded(simplify(p, .5 if kind != GRAVEL else 1)))
    return {'lines': lines, 'areas': {k: [coded(simplify(p)) for p in v] for k, v in areas.items()}, 'bridges': bridges}


# Rope above the ground at a pylon and at a station, the least room below the rope, the tallest pylon (metres).
LIFTS = {'cable_car': (26, 7, 10, 70), 'gondola': (12, 5, 6.5, 32), 'chair_lift': (9, 4.5, 5.5, 24), 'drag_lift': (5.5, 3.5, 2.8, 10), 'goods': (12, 4, 4.5, 30)}
SAME = {'mixed_lift': 'gondola', 'platter': 'drag_lift', 't-bar': 'drag_lift', 'j-bar': 'drag_lift'}


def sag(span):
    """How far the rope hangs through in the middle of a span."""
    return .012 * span * max(1, math.sqrt(span / 100))


def hang(ground, a, b):
    """Points along the span from support a to b (x, y, height of the rope) and their height above the ground."""
    span = math.dist(a[:2], b[:2])
    t = np.linspace(0, 1, max(3, int(span / 8)))
    x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    return x, y, a[2] + (b[2] - a[2]) * t - 4 * sag(span) * t * (1 - t) - ground(x, y)


def lifts(ground, inside):
    """Every lift: its kind, name, seats and supports [x, y, rope above sea level, 1 = pylon] in decimetres."""
    elements = geo.load('lifts')
    pylons = {(round(e['lon'], 6), round(e['lat'], 6)) for e in elements if e['type'] == 'node' and e['tags']['aerialway'] == 'pylon'}
    out = []
    for e in elements:
        t = e.get('tags', {})
        kind = SAME.get(t.get('aerialway'), t.get('aerialway'))
        if e['type'] != 'way' or kind not in LIFTS or t.get('disused') == 'yes' or t.get('abandoned') == 'yes':
            continue
        pts = geo.line(e['geometry'])
        if not all(0 < x < W * CELL and 0 < y < H * CELL for x, y in pts) or math.dist(pts[0], pts[-1]) < 60:
            continue
        tall, low, room, most = LIFTS[kind]
        known = [(round(p['lon'], 6), round(p['lat'], 6)) in pylons for p in e['geometry']]
        at = [p for k, p in enumerate(pts) if k in (0, len(pts) - 1) or known[k] and math.dist(p, pts[0]) > 12 and math.dist(p, pts[-1]) > 12]
        top = lambda p, h: [p[0], p[1], float(ground(np.array([p[0]]), np.array([p[1]]))[0]) + h]
        rope = [top(p, low if k in (0, len(at) - 1) else tall) for k, p in enumerate(at)]
        base = [r[2] - (low if k in (0, len(at) - 1) else tall) for k, r in enumerate(rope)]
        k, rounds = 0, 0
        while k < len(rope) - 1 and rounds < 400:
            rounds += 1
            x, y, free = hang(ground, rope[k], rope[k + 1])
            # Close to a station the rope may come down to the platform.
            span = math.dist(rope[k][:2], rope[k + 1][:2])
            s = np.linspace(0, span, len(x))
            need = np.full(len(x), float(room))
            if k == 0:
                need = np.minimum(need, 1.5 + s * .25)
            if k == len(rope) - 2:
                need = np.minimum(need, 1.5 + (span - s) * .25)
            lack = need - free
            m = int(lack.argmax())
            if lack[m] <= 0:
                k += 1
                continue
            raised = False
            for q, share in ((k, 1 - m / len(x)), (k + 1, m / len(x))):
                if 0 < q < len(rope) - 1 and share > .15 and rope[q][2] - base[q] < most:
                    rope[q][2] = min(base[q] + most, rope[q][2] + lack[m] + .3)
                    raised = True
            if raised:
                k = max(0, k - 1)
            elif span > 30:                              # nothing left to raise: one more pylon
                m = min(max(m, len(x) // 5), len(x) - 1 - len(x) // 5)
                new = top((float(x[m]), float(y[m])), tall)
                rope.insert(k + 1, new)
                base.insert(k + 1, new[2] - tall)
            else:
                k += 1
        seats = number(t.get('aerialway:occupancy')) or {'cable_car': 40, 'gondola': 8, 'chair_lift': 2, 'drag_lift': 1, 'goods': 1}[kind]
        out.append({'k': kind, 'n': t.get('name:pl') or t.get('name', ''), 'o': int(seats),
                    's': [[round(v * 10) for v in r] + [int(0 < q < len(rope) - 1)] for q, r in enumerate(rope)]})
    # Funiculars: the way through the pieces of track from the bottom to the top.
    tracks = [e for e in geo.load('roads') if e.get('tags', {}).get('railway') == 'funicular']
    pieces = [geo.line(e['geometry']) for e in tracks]
    named = {geo.line(e['geometry'])[0]: e['tags'].get('name:pl') or e['tags'].get('name', '') for e in tracks}
    while pieces:
        line = pieces.pop(0)
        name = named.get(line[0], '')
        grown = True
        while grown:
            grown = False
            for p in pieces:
                for a, b in ((line, p), (line, p[::-1]), (p, line), (p[::-1], line)):
                    if math.dist(a[-1], b[0]) < 2:
                        line, grown = a + b[1:], True
                        break
                if grown:
                    pieces.remove(p)
                    break
        if inside(line) and sum(map(math.dist, line, line[1:])) > 300:
            x, y = np.array(line).T
            z = ground(x, y)
            if z[0] > z[-1]:
                x, y, z = x[::-1], y[::-1], z[::-1]
            out.append({'k': 'funicular', 'n': name, 'o': 120, 's': [[round(a * 10), round(b * 10), round(c * 10), 0] for a, b, c in zip(x, y, z)]})
    return out
