"""Insides of the caves that tourists may enter: caves.json.

Run after build.py; it reads the finished tiles. No survey of a Tatra cave is published as data. The plans of five caves
come from OpenStreetMap, where their corridors are drawn; altitudes, lengths and sizes of the chambers come from
pl.wikipedia.org (after the cave register of PIG-PIB) and from the measurements given by epimenides.sktj.pl.
Between the known altitudes the floor is interpolated. The section of Dziura follows its measured depths (T. Zwijacz-Kozica
1995), the way it runs is that of the hill above. In Belianska jaskyňa the order of the chambers comes from the guide of
its keepers (ssj.sk) and the lie of the beds from their survey (Aragonit 7 and 8); how the loop winds is schematic."""
import json, math, os
import numpy as np
from config import OUT, CELL
import geo
from lakes import read_tiles

OSM = {e['id']: geo.line(e['geometry']) for e in geo.load('caves') if e.get('geometry')}
rng = np.random.default_rng(7)

# The rock: name, dip of the beds [azimuth, degrees, thickness in metres], colour, and how much there is of
# [seams between beds, calcite veins, scallops left by flowing water, pebbles on the floor]; lean: how far the roofs follow the beds.
# Rock and dips in Poland: the measured point nearest to the cave on the Detailed Geological Map of the Tatras 1:10 000 (PIG-PIB).
# Thickness and colour are read from the descriptions of the formations. Scallops of Mylna: Pluta and Siemek 2023.
ROCKS = {
    'Jaskinia Mylna': dict(n='Jasny wapień z przełomu jury i kredy (formacja z Raptawickiej Turni). Warstwy stoją prawie pionowo: 84° ku północy.',
                           bed=[349, 84, 1.7], tint=[1.3, 1.22, 1.06], has=[.35, .25, 1, .8]),
    'Jaskinia Raptawicka': dict(n='Jasny wapień z przełomu jury i kredy (formacja z Raptawickiej Turni). Warstwy stoją prawie pionowo: 84° ku północy.',
                                bed=[349, 84, 1.7], tint=[1.3, 1.22, 1.06], has=[.35, .25, .5, .5]),
    'Jaskinia Obłazkowa': dict(n='Jasny wapień z przełomu jury i kredy (formacja z Raptawickiej Turni). Warstwy stoją prawie pionowo: 84° ku północy.',
                               bed=[349, 84, 1.7], tint=[1.3, 1.22, 1.06], has=[.35, .25, .7, .5]),
    'Jaskinia Mroźna': dict(n='Jasny wapień z przełomu jury i kredy, płaszczowina Czerwonych Wierchów. Warstwy leżą prawie płasko: 18° ku północnemu wschodowi.',
                            bed=[42, 18, 1.4], tint=[1.26, 1.2, 1.06], has=[.45, .3, .35, .2]),
    'Smocza Jama': dict(n='Wapień z okruchów morskich organizmów z dolnej kredy (urgon). Warstwy stoją prawie pionowo: 82° ku północnemu wschodowi.',
                        bed=[32, 82, 1.2], tint=[1.05, 1.02, .95], has=[.45, .3, .4, 0]),
    'Dziura': dict(n='Ciemniejszy wapień ze środkowego triasu, płaszczowina kriżniańska. Warstwy opadają 36° ku północy.',
                   bed=[8, 36, .35], tint=[.84, .83, .8], has=[.9, .7, 0, 0], lean=.5),
    'Jaskinia Bielska': dict(n='Ciemnoszary wapień gutensztajński ze środkowego triasu, płaszczowina kriżniańska, z białymi żyłami kalcytu. Warstwy opadają 44° ku wschodowi.',
                             bed=[78, 44, .5], tint=[.62, .64, .67], has=[.9, 1, .3, 0], lean=.8),
}

# Sizes: width and height in metres. Styles: m moonmilk, d dripstones, b boulders, c concrete, s steps, k kettles in the roof, v a chimney.
CRAWL, NARROW, PATH = (1.2, 1.9, ''), (1.3, 2.3, ''), (1.6, 2.6, '')


class Cave:
    """A net of corridors: nodes [x, y, z or None], edges [a, b, width, height, style]."""
    def __init__(self, names, title, about, note):
        self.names, self.title, self.about, self.note = names, title, about, note
        self.nodes, self.edges, self.at, self.doors, self.parts, self.props = [], [], {}, [], [], []

    def node(self, x, y, z=None):
        key = round(x * 4), round(y * 4)
        if key not in self.at:
            self.at[key] = len(self.nodes)
            self.nodes.append([x, y, z])
        k = self.at[key]
        if z is not None:
            self.nodes[k][2] = z
        return k

    def way(self, pts, size=PATH):
        ks = [self.node(*p) for p in pts]
        self.edges += [[a, b, *size] for a, b in zip(ks, ks[1:]) if a != b]
        return ks

    def part(self, name, k, text=''):
        self.parts.append([name, k, text])

    def settle(self):
        """Heights between the known ones: as even as the net allows; dead ends climb or fall a little."""
        n, known = len(self.nodes), {k for k, q in enumerate(self.nodes) if q[2] is not None}
        A, b = np.zeros((n, n)), np.zeros(n)
        degree = np.zeros(n)
        for e in self.edges:
            (x, y, _), (u, v, _) = self.nodes[e[0]], self.nodes[e[1]]
            w = 1 / max(.3, math.hypot(x - u, y - v))
            for p, q in ((e[0], e[1]), (e[1], e[0])):
                A[p, p] += w; A[p, q] -= w; degree[p] += 1
        for k in range(n):
            if k in known:
                A[k] = 0; A[k, k] = 1; b[k] = self.nodes[k][2]
            elif degree[k] == 1:
                j = next(e[1] if e[0] == k else e[0] for e in self.edges if k in e[:2])
                b[k] += -A[k, j] * rng.uniform(-1.1, 1.6)
        z = np.linalg.solve(A, b)
        for k in range(n):
            self.nodes[k][2] = float(z[k])


def mouth(ground, x, y, z, reach=45, near=.3):
    """The place nearest to (x, y) where the surface is as high as the entrance really is."""
    best = None
    for r in np.arange(0, reach, 2.5):
        for a in np.arange(0, 2 * math.pi, .26 if r else 9):
            u, v = x + r * math.sin(a), y + r * math.cos(a)
            bad = abs(ground(u, v) - z) + r * near
            if best is None or bad < best[0]:
                best = bad, u, v
    return best[1], best[2]


def build():
    height, _ = read_tiles()

    def ground(x, y):
        i, j = x / CELL, y / CELL
        a, b = int(i), int(j)
        u, v = i - a, j - b
        return float((height[b, a] * (1 - u) + height[b, a + 1] * u) * (1 - v) + (height[b + 1, a] * (1 - u) + height[b + 1, a + 1] * u) * v)

    def door(cave, k, kind='door'):
        """An opening at node k: which way it looks. The floor is as high as the ground outside."""
        x, y, _ = cave.nodes[k]
        gx, gy = ground(x + 4, y) - ground(x - 4, y), ground(x, y + 4) - ground(x, y - 4)
        yaw = math.atan2(-gx, -gy)
        cave.nodes[k][2] = ground(x, y) + (.1 if kind == 'door' else 1.2)
        cave.doors.append([k, kind, round(yaw, 3)])

    def step(pts, i):
        """Metres along the line up to its point i."""
        return sum(math.dist(p, q) for p, q in zip(pts[:i], pts[1:i + 1]))

    out = []

    # ---- Mylna: south entrance, three windows, chains over a slit, north exit ----
    c = Cave(['Jaskinia Mylna (wejście)', 'Jaskinia Mylna (otw. płn.) wyjście', 'Okno Pawlikowskiego I (Mylna)', 'Okno Pawlikowskiego II (Mylna)', 'Okno Pawlikowskiego III (Mylna)'],
             'Jaskinia Mylna', '1630 m, od 1098 m n.p.m. do 1084 m n.p.m.', 'Trasa ma 300 m i prowadzi w jedną stronę, od otworu południowego do północnego. Wąsko, mokro, bez oświetlenia. Nazwa ostrzega: w 1945 roku zabłądził tu i zginął ksiądz Józef Szykowski.')
    main = OSM[114251476]
    x, y = mouth(ground, *main[0], 1098, 12)
    first = c.way([(x, y), *main[:3]], (4.6, 2.9, 'b'))
    door(c, first[0])
    c.way(main[2:], (1.6, 2.5, ''))
    sizes = {353587566: (4.8, 8.5, 'b'), 353587438: (1.6, 3, ''), 353587570: (4.6, 6, 'b'), 354299158: (2.6, 3.4, ''), 353587656: (1.5, 2.7, 'm'), 626739908: PATH, 626739909: (1.4, 3, ''),
             626739910: (2.2, 3.6, 'm'), 353587655: (2.2, 3.4, ''), 353587783: (1.1, 9, ''), 353618611: (1.1, 9, ''), 354299486: (1.1, 9, '')}
    side = [353618904, 353618956, 353619155, 353619411, 353619608, 354299157, 361016072, 626739911, 626739912, 626739915, 626739917, 626739919,
            *range(626739921, 626739943)]
    for i, size in sizes.items():
        c.way(OSM[i], size)
    for i in side:
        c.way(OSM[i], CRAWL)
    for name in (1, 2, 3):          # the windows look out of the chamber beside the entrance
        x, y = [(12708, 17762), (12717, 17765), (12725, 17772)][name - 1]
        k = min(range(len(c.nodes)), key=lambda k: math.dist(c.nodes[k][:2], (x, y)) + (99 if k in [d[0] for d in c.doors] else 0))
        w = c.way([c.nodes[k][:2], mouth(ground, x, y, 1102, 14, .15)], (1.5, 1.6, ''))
        door(c, w[-1], 'window')
    last = OSM[353587655]
    x, y = mouth(ground, *last[-1], 1084, 30)
    e = c.way([last[-1], (x, y)], (3.6, 2, ''))
    door(c, e[-1])
    for pts, i, z in ((main, 4, 1094), (main, -1, 1091.5), (OSM[353587656], 8, 1088), (OSM[626739910], -1, 1085.5), (OSM[353587438], -1, 1096), (OSM[354299158], -1, 1097), (OSM[353587783], -1, 1094)):
        c.nodes[c.node(*pts[i])][2] = z
    c.part('Obłazowa Jama', first[2], 'Pierwsza komora. Dochodzi tu światło dzienne, a przez Okna Pawlikowskiego widać Bystrą i Błyszcz.')
    c.part('Wielka Izba', c.node(*OSM[353587566][2]), 'Jedna z dwóch największych komór: 16 na 5 metrów, do 10 metrów wysokości.')
    c.part('Ulica Pawlikowskiego', c.node(*OSM[353587438][4]), 'Nazwana na cześć Jana Gwalberta Pawlikowskiego, badacza jaskiń Doliny Kościeliskiej.')
    c.part('Skośna Komora', c.node(*OSM[353587570][1]))
    c.part('Biała Ulica', c.node(*OSM[353587656][8]), 'Nazwa pochodzi od mleka wapiennego, które pokrywało ściany. Zostały z niego resztki. Na dnie stoją kałuże.')
    c.part('Wielki Chodnik', c.node(*OSM[626739910][1]), 'Szlak idzie tu półką w ścianie nad trzymetrową szczeliną, ubezpieczoną łańcuchami. Drobne wgłębienia w ścianach, średnio pięciocentymetrowe, wyżłobił Kościeliski Potok, gdy płynął tędy na północny wschód.')
    c.part('Wysoka Szczelina', c.node(*OSM[353587783][3]), 'Kilkanaście metrów wysokości, niecały metr szerokości.')
    c.part('Komora Końcowa', c.node(*last[-2]), 'Niska komora przy otworze północnym. Zimą rosną tu lodowe kolumny.')
    for i, r in ((6, .8), (9, .7)):
        c.props.append(['pool', c.node(*OSM[353587656][i]), r])
    ledge = [c.node(*p) for p in OSM[626739910] + last[1:4]]
    c.props.append(['chain', *ledge])
    # The slit: three metres deep, to the right of the ledge.
    low = []
    for a, b in zip(ledge[:-1], ledge[1:]):
        (x, y, _), (u, v, _) = c.nodes[a], c.nodes[b]
        d = math.dist((x, y), (u, v))
        low.append(((x + u) / 2 + (v - y) / d * 1.6, (y + v) / 2 - (u - x) / d * 1.6))
    for k in c.way([c.nodes[ledge[0]][:2], *low, c.nodes[ledge[-1]][:2]], (.9, 3.2, ''))[1:-1]:
        c.nodes[k][2] = 1082.8
    out.append(c)

    # ---- Raptawicka: down a ladder into one big hall ----
    c = Cave(['Jaskinia Raptawicka'], 'Jaskinia Raptawicka', '560 m, otwór na 1146 m n.p.m.', 'Zwiedza się ją samodzielnie, z własnym światłem. Zimują tu nietoperze, a w osadach na dnie leżały kości zwierząt z epoki lodowcowej.')
    top = OSM[626638612][-1]
    hall, right, west = OSM[626638606], OSM[626638612][::-1], OSM[626638611]
    # The mouth opens upwards; the ladder goes down four metres.
    dx, dy = (hall[1][0] - top[0]) / math.dist(*hall), (hall[1][1] - top[1]) / math.dist(*hall)
    k = c.way([mouth(ground, top[0] - dx * 4, top[1] - dy * 4, 1147, 30), (top[0] - dx * 1.6, top[1] - dy * 1.6)], (2.8, 2.6, ''))
    door(c, k[0])
    z = c.nodes[k[0]][2]
    c.nodes[k[1]][2] = z - .3
    foot = c.way([c.nodes[k[1]], (top[0], top[1], z - 4.6)], (2.4, 3, ''))
    c.props.append(['ladder', foot[0], foot[1]])
    # The high vaults begin a few metres from the ladder, or they would cut into the way that leads to it.
    def low(pts, size, d=6.5):
        k = d / math.dist(*pts[:2])
        start = (pts[0][0] + (pts[1][0] - pts[0][0]) * k, pts[0][1] + (pts[1][1] - pts[0][1]) * k)
        c.way([pts[0], start], (3, 4.4, ''))
        c.way([start, *pts[1:]], size)
    low(hall, (9, 10, 'b'))
    low(right[:2], (8, 10, 'b'))
    c.way(right[1:], (6.5, 9, ''))
    c.way(west[:2], (3, 4.4, ''))
    c.way(west[1:], (5.5, 12, ''))
    c.way(OSM[626638605], (3.4, 6, ''))
    c.way(OSM[626638610][:4], (3, 4, ''))
    c.way(OSM[626638610][3:8], (9, 8, 'b'))
    c.way(OSM[626638610][7:], (2.6, 3, ''))
    c.way(OSM[626638607], (1.8, 2.3, 'k'))
    for i in (626638608, 626638609):
        c.way(OSM[i], NARROW)
    for pts, i, h in ((hall, -1, -5.5), (west, -1, -9), (OSM[626638610], 5, -16), (OSM[626638610], -1, -21), (OSM[626638607], -1, -13), (OSM[626638612], 0, -3), (OSM[626638610], 0, -8)):
        c.nodes[c.node(*pts[i])][2] = z + h
    c.part('Główna komora', foot[1], 'Jedna sala: 40 na 10 metrów, wysoka na 10–15 metrów. Schodzi się do niej po czterometrowej drabinie.')
    c.part('Prawy Korytarz', c.node(*right[-1]))
    c.part('Dolna Komora', c.node(*OSM[626638610][5]), 'Największa sala jaskini, 15 na 20 metrów, zasłana głazami.')
    c.part('Partie Zachodnie', c.node(*OSM[626638607][1]), 'Małe komory i korytarz z kotłami wirowymi, które wydrążyła płynąca tędy woda.')
    out.append(c)

    # ---- Obłazkowa: a wide mouth, then narrower and narrower ----
    c = Cave(['Jaskinia Obłazkowa'], 'Jaskinia Obłazkowa', '214 m, otwór na 1096 m n.p.m.', 'Otwór ma 9 metrów szerokości i 2 metry wysokości. Dalej robi się ciasno, w rzeczywistości trzeba się tam czołgać. W 2014 roku znaleziono stąd przejście do Jaskini Mylnej.')
    pts = OSM[361017408][::-1]           # from the junction at the mouth
    pts = pts if math.dist(pts[0], (12751, 17804)) < math.dist(pts[-1], (12751, 17804)) else pts[::-1]
    x, y = mouth(ground, *pts[0], 1096, 12)
    k = c.way([(x, y), pts[0], pts[1]], (7, 2.4, ''))
    door(c, k[0])
    c.way(pts[1:], (2, 2.2, ''))
    c.way(OSM[626681964], CRAWL)
    c.way(OSM[626681963], (3.6, 4, 'b'))
    near = lambda p: min(range(len(c.nodes)), key=lambda k: math.dist(c.nodes[k][:2], p))
    for p in (OSM[626681964][0], OSM[626681964][-1]):       # tie the pieces that OpenStreetMap leaves apart
        a = c.node(*p)
        b = min((q for q in range(len(c.nodes)) if q != a and not any({a, q} == set(e[:2]) for e in c.edges)), key=lambda q: math.dist(c.nodes[q][:2], p))
        if .3 < math.dist(c.nodes[b][:2], p) < 6:
            c.edges.append([a, b, *CRAWL])
    base = c.nodes[k[0]][2]
    c.nodes[near(OSM[626681963][0])][2] = base + 6
    c.nodes[near(OSM[626681963][2])][2] = base + 3
    c.part('Komora Wstępna', k[1], 'Widno tu bez latarki. Na ścianach widać ślady dawnych ognisk.')
    c.part('Komora Końcowa', near(OSM[626681963][2]), '10 na 6 metrów, do 6 metrów wysokości.')
    out.append(c)

    # ---- Mroźna: sections one after another along the way ----
    c = Cave(['Jaskinia Mroźna wejście', 'Jaskinia Mroźna wyjście'], 'Jaskinia Mroźna', '773 m, wejście na 1100 m n.p.m., wyjście na 1112 m n.p.m.', 'W latach 1959–2020 jako jedyna jaskinia polskich Tatr miała oświetlenie elektryczne. Po remoncie z 2023 roku zwiedza się ją z własną latarką. Jest tu około 6 °C.')
    pts = OSM[114251475]
    x, y = pts[0]
    u, v = mouth(ground, *pts[-1], 1112, 70, .1)
    line = [(x, y)] + (pts if math.dist((x, y), pts[0]) > 1 else pts[1:]) + ([(u, v)] if math.dist((u, v), pts[-1]) > 1 else [])
    total = step(line, len(line) - 1)
    # share of the way, name, width, height, style, text
    S = [(0, 'Sztuczny tunel', 1.7, 2.3, 'c', 'Wykuty w 1953 roku, żeby otworzyć jaskinię dla turystów.'), (.045, 'Cmentarzysko Nacieków', 1.5, 4.5, 'd', 'Wysoki korytarz szczelinowy ze zniszczonymi naciekami.'),
         (.13, 'Zwalisko', 2.8, 3.4, 'b', 'Na dnie leżą duże głazy.'), (.2, 'Biały Chodnik', 1.7, 2.8, 'm', 'Ściany pokrywa mleko wapienne, miękka biała wyprawa z kalcytu.'), (.3, 'Komora Złomisk', 4, 4, 'b', ''),
         (.36, 'Wielka Komora', 8.5, 8.5, 'bd', 'Największa sala: 25 na 10 metrów, do 10 metrów wysokości.'), (.43, 'Zasłona', 2, 3, 'd', 'Brązowy naciek na lewej ścianie.'), (.47, 'Sabałowe Jeziorko', 3.4, 3, 'd', 'Największy zbiornik wody w jaskini. Powstał przy budowie trasy.'),
         (.52, 'Przekop', 1.5, 2.2, '', ''), (.6, 'Ogródek', 3, 3, 'd', 'Dużą część stalagmitów ustawiono tu ręcznie w namule.'), (.66, 'Korytarz szczelinowy', 1.4, 3.6, '', ''),
         (.74, 'Pochyła Sala', 5, 5, '', 'Po metalowych schodach schodzi się do Piaskowych Stawków w najniższym miejscu.'), (.82, 'Komora Wstępna', 3.6, 3, '', 'Tędy w 1934 roku weszli pierwsi odkrywcy: Stefan i Tadeusz Zwolińscy.'), (.88, 'Korytarz do wyjścia', 1.7, 2.4, '', '')]
    A, B = ground(x, y) + .1, ground(u, v) + .1
    Z = [(0, 0), (.05, 0), (.075, 2.4), (.12, 2.6), (.14, 4.6), (.19, 5), (.21, 7), (.32, 7.6), (.35, 10), (.6, 11), (.73, 13), (.76, 13), (.8, 5.5), (.83, 5.5), (.9, None), (1, None)]
    at, dense = 0, []
    for p, q in zip(line, line[1:]):        # points every 4 m or so
        n = max(1, round(math.dist(p, q) / 4))
        dense += [(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n) for i in range(n)]
    dense.append(line[-1])
    ks = [c.node(*p) for p in dense]
    prof = [(s, A + h * (B - A) / 12 if h is not None else B) for s, h in Z]
    length = [0]
    for p, q in zip(dense, dense[1:]):
        length.append(length[-1] + math.dist(p, q))
    for k, s in zip(ks, length):
        c.nodes[k][2] = float(np.interp(s / total, *zip(*prof)))
    door(c, ks[0]); door(c, ks[-1])
    for a, b, s in zip(ks, ks[1:], length):
        _, name, w, h, style, _ = [q for q in S if q[0] <= s / total][-1]
        if abs(c.nodes[a][2] - c.nodes[b][2]) > .25 * math.dist(c.nodes[a][:2], c.nodes[b][:2]):
            style += 's'
        if a != b:
            c.edges.append([a, b, w, h, style])
    for (s, name, *_, text), (t, *_) in zip(S, S[1:] + [(1,)]):
        c.part(name, ks[int(np.searchsorted(length, (s + t) / 2 * total))], text)
    for s, r in ((.49, 1.5), (.815, 1.2)):
        c.props.append(['pool', ks[int(np.searchsorted(length, s * total))], r])
    out.append(c)

    # ---- Smocza Jama: a steep tunnel through the rock ----
    c = Cave(['Smocza Jama'], 'Smocza Jama', '44 m, od 1100 m n.p.m. do 1120 m n.p.m.', 'Kręty tunel, który na 44 metrach wznosi się o prawie 19 metrów. Do dolnego otworu prowadzą drabinka i łańcuchy.')
    pts = OSM[626406367] + OSM[241024502][1:]
    line = [*pts, mouth(ground, *pts[-1], 1101, 25)]              # from the upper opening down to the lower
    total = step(line, len(line) - 1)
    ks = c.way(line, (2, 2.8, 's'))
    door(c, ks[0]); door(c, ks[-1])
    # In the middle it widens to four metres for a stretch of eight.
    for e, i in zip(c.edges, range(len(line))):
        if abs((step(line, i) + step(line, i + 1)) / 2 - total / 2) < 6:
            e[2:4] = 4, 3.4
    for i, k in enumerate(ks[1:-1], 1):
        c.nodes[k][2] = c.nodes[ks[0]][2] + (c.nodes[ks[-1]][2] - c.nodes[ks[0]][2]) * step(line, i) / total
    c.props.append(['chain', *ks[1:-1]])
    out.append(c)

    # ---- Dziura: down from the mouth under two chimneys into a hall ----
    c = Cave(['Dziura'], 'Dziura', '175 m, otwory na 1002 i 1018 m n.p.m.', 'Dno opada od wejścia o kilkanaście metrów, dlatego zimne powietrze zalega tu przez całe lato. Jaskinię wydrążyła prawdopodobnie gorąca woda z głębi ziemi.')
    x, y = mouth(ground, 18563, 21488, 1002, 12)
    slope = math.atan2(ground(x + 9, y) - ground(x - 3, y), ground(x, y + 9) - ground(x, y - 3))
    ahead = lambda d, side=0: (x + math.sin(slope) * d + math.cos(slope) * side, y + math.cos(slope) * d - math.sin(slope) * side)
    base = ground(x, y)
    # metres from the mouth, floor, width and height from here on, style
    run = [(0, 0, 3, 2.3, ''), (3.5, -.7, 6, 6.5, 'b'), (11.5, -3.2, 5, 4.2, 'b'), (17, -6, 8, 6, 'b'), (24, -9.3, 9, 7, 'bk'), (31, -11.2, 8, 6.5, 'bk'), (38, -13.3, 7, 7, 'bk'), (46, -16, 0, 0, '')]
    ks = [c.node(*ahead(d), base + z) for d, z, *_ in run]
    c.edges += [[a, b, *q[2:]] for a, b, q in zip(ks, ks[1:], run)]
    door(c, ks[0])
    out_ = min(np.arange(6, 13, .5), key=lambda d: abs(ground(*ahead(d)) - base - 16))
    low, top = c.node(*ahead(5.5), base + 3.2), c.node(*ahead(out_), ground(*ahead(out_)) - .5)
    c.edges += [[ks[1], low, 4, 4, ''], [low, top, 5, 3.4, 'v']]
    c.doors.append([top, 'shaft', round(slope, 3)])
    roof = min(24.8, min(ground(*ahead(d)) - base for d in (21, 24, 27)) - 2.5)
    # A chimney is round below too: it begins above the heads.
    foot = c.node(*ahead(24.5), base - 4.3)
    c.edges += [[ks[4], foot, 2, 3, ''], [foot, c.node(*ahead(25), base + roof), 8, 3, 'v']]
    c.part('Przedsionek', ks[1], 'W stropie jest drugi otwór, 16 metrów nad wejściem.')
    c.part('Sala', ks[4], 'Nad głową wznosi się komin, którego szczyt leży 25 metrów powyżej wejścia. Kuliste kotły w stropie wymyła woda.')
    out.append(c)

    # ---- Belianska jaskyňa: a lit loop with 860 steps; the plan is schematic ----
    c = Cave(['Jaskinia Bielańska'], 'Jaskinia Bielska', '3829 m, wejście na 890 m n.p.m.', 'Trasa ma 1370 m, 112 m różnicy wysokości i 866 schodów. Światło elektryczne zaświecono tu w 1896 roku. Na ścianach zostały podpisy poszukiwaczy skarbów z 1718 i 1731 roku. Powietrze ma od 5 do 6,3 °C.')
    c.lit = True
    x, y = 45454., 17077.
    x, y = mouth(ground, x, y, 890, 15)
    slope = math.atan2(ground(x + 20, y) - ground(x - 20, y), ground(x, y + 20) - ground(x, y - 20))
    base = ground(x, y) + .1
    ahead = lambda d, side=0: (x + math.sin(slope) * d + math.cos(slope) * side, y + math.cos(slope) * d - math.sin(slope) * side)
    # ahead, aside, height over the entrance, width, height, style, name, text
    R = [(0, 0, 0, 2, 2.3, 'c', 'Sztuczny tunel', 'Wejście wykuto, żeby nie schodzić od dawnego otworu, który leży 82 metry wyżej.'), (22, 2, .5, 2, 2.4, 'c', '', ''), (45, -3, 1, 2.6, 4, 'k', '', ''), (78, 4, 2, 3, 4.5, 'k', '', ''),
         (110, 0, 3, 7, 6, 'k', 'Dworzec Wejściowy', 'Rozdroże: tu zaczyna się i kończy pętla. Kotły w stropie wymyła woda, która wypełniała całą jaskinię.'), (122, 16, 9, 2.6, 4, 'ds', '', ''), (136, 34, 17, 9, 20, 'd', 'Wysoka Komora', 'Ma 28 metrów wysokości. Biały naciek na ścianie nazwano Białą Damą z Lewoczy.'), (150, 52, 26, 3, 5, 'ds', '', ''),
         (170, 62, 36, 5, 6, 'd', 'Długa Komora', 'Rosną tu niskie stalagmity: Kamienny Grzyb, Kamienna Waza i Gaj Krasnoludków.'), (190, 56, 48, 2.6, 4.5, 'ds', '', ''), (205, 40, 62, 7, 6, 'd', 'Sala Palmowa', 'Pośrodku jest Lustrzane Jeziorko, a po prawej grupa stalagmitów zwana Gajem Kaktusów.'), (222, 28, 80, 1.7, 2.4, 's', 'Chodba Cierpienia', 'Wąski korytarz, częściowo wykuty.'),
         (240, 20, 99, 6, 6, 'd', 'Komora Zbójnicka', 'Na dnie leży Złote Jeziorko. Stąd 52 stopnie prowadzą do najwyższego punktu trasy, 1002 m n.p.m.'), (258, 6, 111, 2.6, 4, 'ds', '', ''), (268, -14, 104, 8, 9, 'd', 'Komora Kaltsteina', 'Jedna z najbogaciej zdobionych komór.'),
         (262, -36, 94, 2.2, 3, 'ds', '', ''), (250, -54, 84, 9, 9, 'd', 'Komora Wielkich Wodospadów', 'Naciek, który spływa po ścianie, ma 56 metrów długości i kończy się jak piszczałki organów.'), (232, -66, 77, 4, 5, 'd', 'Galeria', 'Najpiękniej zdobiona część jaskini.'), (212, -70, 68, 5, 5, 'd', 'Cicha Sala', 'Dawniej wypełniało ją jeziorko.'),
         (196, -62, 60, 2.6, 4.5, 'ds', '', ''), (184, -48, 52, 11, 9, 'd', 'Sala Muzyczna', 'Hudobná sieň, największa sala na trasie. Krople spadające do jeziorka dają tu dźwięki, a dla gości gra się koncerty.'), (172, -34, 46, 2.6, 4, 'ks', '', ''), (164, -52, 41, 4, 4, 'k', 'Komora Rurowa', 'Owalny korytarz wymyty przez wodę pod ciśnieniem.'), (150, -64, 36, 6, 6, 'd', 'Biała Komora', 'Stoi tu Biały Słup, największa kolumna naciekowa w jaskini.'),
         (134, -54, 30, 8, 7, 'b', 'Głęboka Komora', ''), (126, -36, 21, 2.2, 3, 's', '', ''), (118, -18, 12, 9, 7, 'b', 'Komora Ruin', 'Runęła tu część stropu i zniszczyła dawne nacieki.'), (110, 0, 3, 0, 0, '', '', '')]
    wide = lambda d: d if d < 110 else 110 + (d - 110) * 1.75       # as long as the real loop
    ks = [c.node(*ahead(wide(d), s * 1.75), base + z) for d, s, z, *_ in R]
    for i, (a, b) in enumerate(zip(ks, ks[1:])):
        big = R[i][3] > 3.5 and i != 4
        (p, q) = (c.nodes[a], c.nodes[b])
        if big:                                    # a chamber reaches some way towards the next corridor
            t = min(.4, 5 / math.dist(p[:2], q[:2]))
            m = c.node(*[u + (v - u) * t for u, v in zip(p, q)])
            c.nodes[m][2] = p[2] + (q[2] - p[2]) * t * .3
            c.edges.append([a, m, *R[i][3:6]])
            a = m
        nxt = R[i + 1]
        corridor = R[i] if not big else (0, 0, 0, 2.5, 4, 'ds')
        c.edges.append([a, b, *corridor[3:6]])
    for r, k in zip(R, ks):
        if r[6]:
            c.part(r[6], k, r[7])
    door(c, ks[0])
    for i, r in ((10, 1.4), (12, 1.2), (20, 2)):
        c.props.append(['pool', ks[i], r])
    out.append(c)

    data = []
    for c in out:
        c.settle()
        used = {k for e in c.edges for k in e[:2]}
        assert used == set(range(len(c.nodes))), (c.title, set(range(len(c.nodes))) - used)
        # Every part of the net can be reached from the entrance.
        seen, todo = {c.doors[0][0]}, [c.doors[0][0]]
        while todo:
            k = todo.pop()
            for e in c.edges:
                if k in e[:2]:
                    o = e[1] if e[0] == k else e[0]
                    if o not in seen:
                        seen.add(o); todo.append(o)
        assert c.title in ROCKS, c.title
        x0, y0, z0 = c.nodes[c.doors[0][0]]
        long = sum(math.dist(c.nodes[e[0]], c.nodes[e[1]]) for e in c.edges)
        steep = max((abs(c.nodes[e[0]][2] - c.nodes[e[1]][2]) / max(.1, math.dist(c.nodes[e[0]][:2], c.nodes[e[1]][:2])), e) for e in c.edges)
        thin = min((ground(*c.nodes[e[0]][:2]) - c.nodes[e[0]][2] - e[3], e[0]) for e in c.edges if not any(math.dist(c.nodes[e[0]][:2], c.nodes[d[0]][:2]) < 9 for d in c.doors))
        zs = [q[2] for q in c.nodes]
        print(f'{c.title}: {len(c.nodes)} nodes, {long:.0f} m, z {min(zs):.0f}..{max(zs):.0f}, unreached {len(c.nodes) - len(seen)}, steepest {steep[0]:.1f}, least rock above {thin[0]:.1f}',
              'doors', [(d[1], round(c.nodes[d[0]][0]), round(c.nodes[d[0]][1]), round(c.nodes[d[0]][2], 1), d[2]) for d in c.doors])
        o = [round(x0), round(y0), round(z0)]
        data.append({'n': c.title, 'places': c.names, 'about': c.about, 'd': c.note, 'rock': ROCKS[c.title], **({'lit': 1} if getattr(c, 'lit', 0) else {}), 'at': o,
                     'nodes': [round((q[i] - o[i]) * 10) for q in c.nodes for i in range(3)],
                     'edges': [[a, b, round(w * 10), round(h * 10), s] for a, b, w, h, s in c.edges],
                     'doors': c.doors, 'parts': [p if p[2] else p[:2] for p in c.parts], 'props': c.props})
    with open(os.path.join(OUT, 'caves.json'), 'w') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(os.path.getsize(os.path.join(OUT, 'caves.json')), 'bytes')


if __name__ == '__main__':
    build()
