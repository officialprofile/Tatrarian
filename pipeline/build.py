#!/usr/bin/env python3
"""Turn the raw downloads into the files the web app loads (public/data)."""
import glob, gzip, json, math, os
import numpy as np
from scipy import ndimage
from osgeo import gdal, ogr
from config import RAW, OUT, CRS, CELL, CHUNK, COARSE, W, H, X0, Y0, X1, Y1, NX, NY
import shape
import geo, rivers
import marks as marks_
import ways as ways_

gdal.UseExceptions()
SEA = 500.0     # nothing in the box is lower; smaller values mean "no data"


def warp(sources, src_srs):
    """Heights on the working grid: interpolated at half the cell size, then averaged 2 x 2.

    overviewLevel: GDAL's automatic choice of a coarse pyramid level shifts the Slovak model by metres."""
    ds = gdal.Warp('', sources, format='MEM', dstSRS=CRS, srcSRS=src_srs,
                   outputBounds=(X0 - CELL / 2, Y0 - CELL / 2, X1 - CELL / 2, Y1 - CELL / 2), width=2 * W, height=2 * H,
                   resampleAlg='bilinear', overviewLevel='NONE', outputType=gdal.GDT_Float32, dstNodata=-9999)
    a = ds.ReadAsArray()
    a = np.where((a > SEA) & (a < 3000), a, np.nan)
    return a.reshape(H, 2, W, 2).mean((1, 3))[::-1]    # row 0 = south


def slovak(warp=warp):
    ovr = os.path.join(RAW, 'sk', 'dmr5_jtsk03.tif.ovr')
    if not os.path.exists(ovr):
        return None
    dx, _, _, dy, cx, cy = map(float, open(os.path.join(RAW, 'sk', 'dmr5_jtsk03.tfw')).read().split())
    src = gdal.Open(ovr)
    # The .ovr has no georeference of its own: its first level halves the 1 m raster.
    sx, sy = dx * 2, dy * 2
    origin = (cx - dx / 2, cy - dy / 2)
    vrt = gdal.Translate('', src, format='VRT')
    vrt.SetGeoTransform((origin[0], sx, 0, origin[1], 0, sy))
    vrt.SetProjection('')
    return warp(vrt, 'EPSG:8353')


def edge_distance(a, limit):
    """Cells to the nearest missing value, up to limit."""
    mem = gdal.GetDriverByName('MEM').Create('', W, H, 2, gdal.GDT_Float32)
    mem.GetRasterBand(1).WriteArray(np.where(np.isfinite(a), 0, 1))
    gdal.ComputeProximity(mem.GetRasterBand(1), mem.GetRasterBand(2),
                          ['VALUES=1', f'MAXDIST={limit}', f'NODATA={limit}'])
    return mem.GetRasterBand(2).ReadAsArray()


def terrain():
    pl = warp(sorted(glob.glob(os.path.join(RAW, 'pl2', '*.tif'))), CRS)
    sk = slovak()
    height = pl.copy()
    report = {'polish_cells': int(np.isfinite(pl).sum()), 'slovak': sk is not None}
    if sk is not None:
        both = np.isfinite(pl) & np.isfinite(sk)
        if both.any():
            d = (pl - sk)[both]
            report.update(overlap_cells=int(both.sum()), overlap_median_m=float(np.median(d)),
                          overlap_p95_abs_m=float(np.percentile(np.abs(d), 95)))
        # The outermost Polish pixels are averaged with "no data" (hundreds of metres too low): drop 15 m.
        # Then the Polish model fades into the Slovak one over 100 m, so no step shows.
        w = np.clip((edge_distance(pl, 24) - 3) / 20, 0, 1)
        height = np.where(both, w * np.nan_to_num(pl) + (1 - w) * np.nan_to_num(sk), np.where(np.isfinite(pl), pl, sk))
    holes = ~np.isfinite(height)
    report['missing_cells'] = int(holes.sum())
    if holes.any():                                     # nearest-value fill
        band = gdal.GetDriverByName('MEM').Create('', W, H, 1, gdal.GDT_Float32)
        band.GetRasterBand(1).WriteArray(np.where(holes, -9999, height))
        band.GetRasterBand(1).SetNoDataValue(-9999)
        gdal.FillNodata(band.GetRasterBand(1), None, max(W, H), 0)
        height = band.ReadAsArray()
        height[~np.isfinite(height) | (height <= SEA)] = 800
    # Wells in the model a few cells wide are errors (one is 150 m deep): fill them to the lowest ground around.
    ring = np.ones((7, 7), bool)
    ring[1:-1, 1:-1] = False
    around = ndimage.minimum_filter(height, footprint=ring)
    height = np.where(height < around - 8, around, height)
    return height.astype(np.float32), holes, report


# ---- land cover ---------------------------------------------------------------
# 0 unknown, 1 forest, 2 dwarf pine, 3 grass, 4 scree, 5 rock, 6 town, 7 water
CLASS = {'wood': 1, 'forest': 1, 'scrub': 2, 'heath': 2, 'grassland': 3, 'meadow': 3,
         'fell': 3, 'scree': 4, 'shingle': 4, 'bare_rock': 5, 'residential': 6}


def cover_grid():
    mem = gdal.GetDriverByName('MEM').Create('', W, H, 1, gdal.GDT_Byte)
    mem.SetGeoTransform((-CELL / 2, CELL, 0, -CELL / 2, 0, CELL))  # local metres, row 0 = south
    vds = ogr.GetDriverByName('Memory').CreateDataSource('v')

    def burn(elements, cls):
        layer = vds.CreateLayer(f'l{cls}', geom_type=ogr.wkbPolygon)
        for e in elements:
            parts = geo.rings(e)
            holes_ = [p for role, p in parts if role == 'inner']
            for role, pts in parts:
                if role != 'outer':
                    continue
                poly = ogr.Geometry(ogr.wkbPolygon)
                for ring_pts in [pts] + holes_:
                    ring = ogr.Geometry(ogr.wkbLinearRing)
                    for x, y in ring_pts:
                        ring.AddPoint_2D(x, y)
                    if ring_pts is pts or poly.Contains(ogr.CreateGeometryFromWkt(
                            f'POINT ({ring_pts[0][0]} {ring_pts[0][1]})')):
                        poly.AddGeometry(ring)
                f = ogr.Feature(layer.GetLayerDefn())
                f.SetGeometry(poly)
                layer.CreateFeature(f)
        gdal.RasterizeLayer(mem, [1], layer, burn_values=[cls])
        vds.DeleteLayer(f'l{cls}')

    groups = {}
    for e in geo.load('cover'):
        t = e.get('tags', {})
        cls = CLASS.get(t.get('natural')) or CLASS.get(t.get('landuse'))
        if cls:
            groups.setdefault(cls, []).append(e)
    for cls in (3, 1, 2, 4, 5, 6):                      # later classes win
        burn(groups.get(cls, []), cls)
    return mem.ReadAsArray()


def canopy_grid():
    """Tree height in steps of 2 m (0-15), one value per 10 m block: upper quartile of the 2 m canopy map."""
    ds = gdal.Open(os.path.join(RAW, 'canopy.tif'))
    out = []
    for row in range(0, ds.RasterYSize, 5 * 64):
        a = ds.ReadAsArray(0, row, ds.RasterXSize, 5 * 64)
        a = a.reshape(64, 5, -1, 5).transpose(0, 2, 1, 3).reshape(64, -1, 25)
        out.append(np.partition(a, 18, axis=2)[:, :, 18])
    q = np.clip(np.round(np.concatenate(out)[::-1] / 2.0), 0, 15).astype(np.uint8)      # row 0 = south
    return q.repeat(2, 0).repeat(2, 1)


def polygon(rings_):
    """OGR polygon from [outer, hole, ...]."""
    poly = ogr.Geometry(ogr.wkbPolygon)
    for pts in rings_:
        ring = ogr.Geometry(ogr.wkbLinearRing)
        for x, y in pts:
            ring.AddPoint_2D(x, y)
        poly.AddGeometry(ring)
    return poly


def line_shape(pts):
    line = ogr.Geometry(ogr.wkbLineString)
    for x, y in pts:
        line.AddPoint_2D(x, y)
    return line


def raster(shape, transform, polygons):
    mem = gdal.GetDriverByName('MEM').Create('', shape[1], shape[0], 1, gdal.GDT_Byte)
    mem.SetGeoTransform(transform)
    vds = ogr.GetDriverByName('Memory').CreateDataSource('v')
    layer = vds.CreateLayer('p', geom_type=ogr.wkbPolygon)
    for p in polygons:
        f = ogr.Feature(layer.GetLayerDefn())
        f.SetGeometry(p)
        layer.CreateFeature(f)
    gdal.RasterizeLayer(mem, [1], layer, burn_values=[1])
    return mem


def clearings(cover, paved):
    """Nothing grows within 3 m of a building or on the paved areas (class 6, canopy code 1: BUILT in terrain.js)."""
    plans = [polygon([pts]) for pts in paved] + [polygon([pts]).Buffer(3, 2) for e in geo.load('buildings') for role, pts in geo.rings(e) if role == 'outer']
    grid = (-CELL / 2, CELL, 0, -CELL / 2, 0, CELL)
    # Run-ups and landing slopes of ski jumps are mown grass.
    lines, areas = marks_.slopes()
    runs = [line_shape(pts).Buffer(9, 2) for pts in lines] + [polygon([pts]).Buffer(5, 2) for pts in areas]
    cover[raster((H, W), grid, runs).ReadAsArray() > 0] = 3
    cover[raster((H, W), grid, plans).ReadAsArray() > 0] = 6 | 1 << 3
    return cover


# ---- lakes and wide rivers ------------------------------------------------------
DEPTH = .12 * np.arange(32) ** 1.35                      # metres for each depth code (terrain.js has the same line)


def waters(height, cover):
    """Water becomes class 7: the height is the water level and the canopy bits hold a depth code.

    The bed deepens with the distance from the shore, measured on a 1 m raster, so that
    the bed and the bank cross the water level exactly on the mapped shoreline."""
    near = np.full((H, W), -99, np.float32)              # metres inside the shore, negative outside
    level, lake = np.zeros((H, W), np.float32), np.zeros((H, W), bool)
    for e in geo.load('water'):
        t = e.get('tags', {})
        if t.get('natural') != 'water':
            continue
        parts = geo.rings(e)
        if not parts:
            continue
        xs, ys = zip(*[q for _, pts in parts for q in pts])
        i0, j0 = max(0, int(min(xs) // CELL) - 3), max(0, int(min(ys) // CELL) - 3)
        i1, j1 = min(W, int(max(xs) // CELL) + 5), min(H, int(max(ys) // CELL) + 5)
        if i1 - i0 < 2 or j1 - j0 < 2:
            continue
        k = int(CELL)
        shape = ((j1 - j0) * k, (i1 - i0) * k)
        holes = [pts for role, pts in parts if role == 'inner']
        mem = raster(shape, (i0 * CELL - .5, 1, 0, j0 * CELL - .5, 0, 1), [polygon([pts] + holes) for role, pts in parts if role == 'outer'])
        away = []
        for value in (0, 1):                             # to the land, to the water
            d = gdal.GetDriverByName('MEM').Create('', shape[1], shape[0], 1, gdal.GDT_Float32)
            gdal.ComputeProximity(mem.GetRasterBand(1), d.GetRasterBand(1), [f'VALUES={value}', 'MAXDIST=60', 'NODATA=60'])
            away.append(d.ReadAsArray()[::k, ::k])
        d = np.where(away[0] > 0, away[0] - .5, .5 - away[1])
        at = np.s_[j0:j1, i0:i1]
        h = height[at]
        inside = h[d > 0]
        if not inside.size:
            continue
        low, mid, high = np.percentile(inside, (10, 50, 90))
        flows = t.get('water') in ('river', 'stream') or high - low > 1.5
        wins = d > near[at]
        near[at] = np.where(wins, d, near[at])
        if flows:
            # Level from bank to bank: the lowest value across the river, passed on to the cells beside it.
            across = 2 * int(np.ceil(d.max() / CELL)) + 1
            low_ = ndimage.minimum_filter(np.where(d > 0, h, np.inf), across)
            weight = ndimage.gaussian_filter((d > 0).astype(np.float32), 2)
            smooth = ndimage.gaussian_filter(np.where(d > 0, low_, 0), 2) / np.maximum(weight, 1e-6)
            mid = smooth[tuple(ndimage.distance_transform_edt(d <= 0, return_distances=False, return_indices=True))]
        level[at] = np.where(wins, mid, level[at])
        lake[at] = np.where(wins, not flows, lake[at])
    wet = near > 0
    bank = lake & (near <= 0) & (near > -5)
    height[wet] = level[wet]
    height[bank] = np.clip(height, level - .3 * near, level - .8 * near + .1)[bank]
    shore = ~lake & (near <= 0) & (near > -10)
    # The bank starts as gently as the bed ends, so that the shore stays on its mapped line.
    height[shore] = np.clip(height, level - .15 * np.maximum(near, -3), level - .25 * near + 1.8 * np.maximum(-near - 5, 0))[shore]
    rim = lake & (near <= -5) & (near > -8)
    height[rim] = np.maximum(height, level + .3)[rim]
    depth = np.where(lake, np.minimum(.3 * near, 12), np.minimum(.2 * near, .9))
    code = np.clip(np.round((np.maximum(depth, 0) / .12) ** (1 / 1.35)), 1, 31).astype(np.uint8)
    cover[wet] = 7 | code[wet] << 3
    return height, cover


# ---- tiles --------------------------------------------------------------------
def pack_height(a):
    """Decimetres; each value minus its west, south and south-west neighbours' plane,
    zigzag coded, low bytes first, then high bytes (gzip likes that best)."""
    q = np.round(a * 10).astype(np.int32)
    q[:, 1:] = np.diff(q, axis=1)
    q[1:] = np.diff(q, axis=0)
    z = ((q << 1) ^ (q >> 31)).astype(np.uint16)
    return gzip.compress((z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes(), 9, mtime=0)


def write_tiles(height, cover, bare, wide):
    """Each tile carries one extra sample on every side, so slopes match across tile edges.

    bare: the same grid before water and roads; wide: the overview fitted on its own."""
    os.makedirs(os.path.join(OUT, 'tiles'), exist_ok=True)
    pad_h = np.pad(height, ((1, 2), (1, 2)), mode='edge')
    pad_c = np.pad(cover, ((1, 2), (1, 2)), mode='edge')

    def write(name, data):
        with open(os.path.join(OUT, name), 'wb') as f:
            f.write(data)

    pack_cover = lambda a: gzip.compress(a.tobytes(), 9, mtime=0)
    for j in range(NY):
        for i in range(NX):
            s = np.s_[j * CHUNK:(j + 1) * CHUNK + 3, i * CHUNK:(i + 1) * CHUNK + 3]
            write(f'tiles/{i}_{j}.h.gz', pack_height(pad_h[s]))
            write(f'tiles/{i}_{j}.c.gz', pack_cover(pad_c[s]))
    # In the overview summits and ridges keep their heights too, but shores stay as they are in the tiles.
    dry = ndimage.minimum_filter((cover & 7) != 7, 2 * 8 + 1)[::COARSE, ::COARSE]
    base = pad_h[1:-1:COARSE, 1:-1:COARSE].copy()
    base[:-1, :-1] += np.where(dry, wide - bare[::COARSE, ::COARSE], 0)
    write('base.h.gz', pack_height(base))
    write('base.c.gz', pack_cover(pad_c[1:-1:COARSE, 1:-1:COARSE]))


# ---- names and trails ----------------------------------------------------------
def sample(height, x, y):
    i, j = min(W - 1, max(0, round(x / CELL))), min(H - 1, max(0, round(y / CELL)))
    return float(height[j, i])


def kind(t):
    if t.get('tourism') in ('alpine_hut', 'wilderness_hut'):
        return 'hut'
    if t.get('waterway') == 'waterfall':
        return 'waterfall'
    n = t.get('natural')
    if n in ('peak', 'saddle', 'valley', 'cave_entrance', 'spring', 'cliff'):
        return {'cave_entrance': 'cave'}.get(n, n)
    if n in ('arete', 'ridge'):
        return 'ridge'
    if n == 'water':
        return 'lake'
    if t.get('place') in ('village', 'town', 'suburb', 'quarter', 'neighbourhood', 'hamlet', 'isolated_dwelling'):
        return 'village'
    if t.get('tourism') in ('viewpoint', 'museum'):
        return t['tourism']
    return 'clearing'


def places(height, inside):
    out, seen = [], {}
    # Of two with one name the described one stays.
    for e in sorted(geo.load('places'), key=lambda e: not {'wikipedia', 'wikidata'} & set(e.get('tags', {}))):
        t, c = e.get('tags', {}), e.get('center', e)
        if 'lon' not in c:
            continue
        (x, y), = geo.local([(c['lon'], c['lat'])])
        if not (0 <= x < W * CELL and 0 <= y < H * CELL):
            continue
        k = kind(t)
        name = t.get('name:pl') or t['name']
        same = seen.setdefault((k, name), [])
        if any(math.dist(q, (x, y)) < 500 for q in same):
            continue
        same.append((x, y))
        try:
            ele = float(t['ele'].replace(',', '.').split()[0])
        except (KeyError, ValueError, IndexError):
            ele = sample(height, x, y)
        p = {'n': name, 'k': k, 'x': round(x), 'y': round(y), 'e': round(ele)}
        for tag, key_ in (('name:sk', 'sk'), ('wikipedia', 'wp'), ('wikidata', 'wd')):
            if t.get(tag) and t[tag] != name:
                p[key_] = t[tag]
        if t.get('name') != name and 'sk' not in p:
            p['sk'] = t['name']
        out.append(p)
    return out


def valleys():
    out = []
    for e in geo.load('valleys'):
        pts = geo.line(e.get('geometry', []))[::3]
        if len(pts) > 1:
            t = e['tags']
            out.append({'n': t.get('name:pl') or t['name'], 'p': [[round(x), round(y)] for x, y in pts]})
    return out


def simplify(pts, tolerance=.7):
    """Douglas-Peucker."""
    keep, todo = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = pts[a], pts[b]
        dx, dy = bx - ax, by - ay
        far, at = tolerance, None
        for i in range(a + 1, b):
            px, py = pts[i][0] - ax, pts[i][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / (dx * dx + dy * dy or 1)))
            d = math.hypot(px - t * dx, py - t * dy)
            if d > far:
                far, at = d, i
        if at:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]


def coded(pts):
    """Decimetres: the first point, then steps."""
    q = [(round(x * 10), round(y * 10)) for x, y in pts]
    return [c for a, b in zip([(0, 0)] + q, q) for c in (b[0] - a[0], b[1] - a[1])]


def inside(pts):
    return len(pts) > 1 and any(0 <= x < W * CELL and 0 <= y < H * CELL for x, y in pts)


def trails():
    out = []
    for r in geo.load('trails'):
        t = r.get('tags', {})
        colour = t.get('osmc:symbol', '').split(':')[0] or t.get('colour', '')
        segs = [coded(simplify(pts)) for m in r.get('members', []) if m['type'] == 'way' and m.get('geometry')
                for pts in [geo.line(m['geometry'])] if inside(pts)]
        if segs:
            out.append({'n': t.get('name:pl') or t.get('name', ''), 'c': colour, 's': segs})
    # Painted in this order: routes without a colour of their own go under the others.
    return sorted(out, key=lambda t: t['c'] != '')


def houses():
    """Cells under a building."""
    plans = [polygon([pts]).Buffer(1.5, 2) for e in geo.load('buildings') for role, pts in geo.rings(e) if role == 'outer']
    return raster((H, W), (-CELL / 2, CELL, 0, -CELL / 2, 0, CELL), plans).ReadAsArray() > 0


def streams(height, cover, roads, paved):
    """Streams in the beds cut for them (see rivers.py); they widen with the length of water above.

    Returns them, the terrain with the beds, and the bridges to be built over them."""
    ways, open_ = [], set()                              # open_: not in a pipe under a road
    for e in geo.load('water'):
        t = e.get('tags', {})
        if t.get('waterway') and e.get('geometry') and inside(geo.line(e['geometry'])):
            if t.get('tunnel', 'no') == 'no':
                open_.add(len(ways))
            ways.append(geo.line(e['geometry']))
    # Some are drawn the wrong way round, up a slope from where nothing flows in.
    level, fed = ground(height), {p for w in ways for p in w[1:]}
    for k in sorted(open_):
        w = [p for p in ways[k] if 0 < p[0] < (W - 1) * CELL and 0 < p[1] < (H - 1) * CELL]
        climb = level(*w[-1]) - level(*w[0]) if len(w) > 1 else 0
        if climb > 1.5 and climb > .02 * sum(map(math.dist, w, w[1:])) and ways[k][0] not in fed:
            open_.remove(k)
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    after, length, arrivals = {}, {}, {}
    for w in ways:
        for a, b in zip(w, w[1:]):
            a_, b_ = key(a), key(b)
            if a_ != b_ and a_ not in after:
                after[a_] = b_, math.dist(a, b)
                arrivals[b_] = arrivals.get(b_, 0) + 1
    todo = [p for p in after if p not in arrivals]
    while todo:                                          # from the springs down
        p = todo.pop()
        if p in after:
            q, d = after[p]
            length[q] = length.get(q, 0) + length.get(p, 0) + d
            arrivals[q] -= 1
            if not arrivals[q]:
                todo.append(q)
    wide = lambda p: .7 + .9 * (length.get(key(p), 0) / 1000) ** .6
    ends = [(wide(w[0]), wide(w[-1]), sum(map(math.dist, w, w[1:])) or 1) for w in ways]
    width_at = lambda k, at: ends[k][0] + (ends[k][1] - ends[k][0]) * min(1, at / ends[k][2])
    built, area_ = houses(), rivers.drainage(height)
    gates, bridges, spans = ways_.meet(ways, open_, width_at, roads, area_, built)
    cuts = []
    for k, x, y, level, wet, pipe in rivers.route(ways, open_, length, height, cover, area_, gates, built, paved):
        width = np.linspace(wide(ways[k][0]), wide(ways[k][-1]), len(x))
        # Lakes and wide rivers have a bed and a surface of their own; in a pipe there is nothing to see.
        gone = wet + 2 * pipe
        start = 0
        for m in range(1, len(x) + 1):
            if m == len(x) or gone[m] != gone[start]:
                # Reach into the lake, but not into the pipe.
                a0, a1 = max(0, start - 1), min(len(x), m + 1)
                a0, a1 = start if pipe[a0] else a0, m if pipe[a1 - 1] else a1
                if not gone[start] and a1 - a0 > 1:
                    cuts.append([v[a0:a1] for v in (x, y, level, width / 2)])
                start = m
    # Roads keep their ground, except under their bridges.
    firm = paved.copy()
    for x, y, r in spans:
        j, i = np.ogrid[max(0, int((y - r) / CELL)):int((y + r) / CELL) + 2, max(0, int((x - r) / CELL)):int((x + r) / CELL) + 2]
        part = firm[j[0, 0]:j[-1, 0] + 1, i[0, 0]:i[0, -1] + 1]
        part[(np.hypot(i * CELL - x, j * CELL - y) < r)[:part.shape[0], :part.shape[1]]] = False
    height, dark = rivers.beds(cuts, height, cover, firm)
    out = []
    for (x, y, _, half), hidden in zip(cuts, dark):
        for part in np.split(np.arange(len(x)), np.flatnonzero(np.diff(hidden)) + 1):
            if not hidden[part[0]] and len(part) > 1:
                line = list(zip((x[part] * CELL).tolist(), (y[part] * CELL).tolist()))
                out.append({'w': [round(half[q] * 20) for q in (part[0], part[-1])], 'p': coded(simplify(line, .5))})
    return out, height, bridges


# ---- buildings -----------------------------------------------------------------
WOOD = {'cabin', 'shed', 'farm_auxiliary', 'outbuilding', 'hut', 'barn', 'bungalow', 'roof', 'garage', 'stable', 'sty'}
BLOCK = {'apartments', 'commercial', 'retail', 'industrial', 'school', 'office', 'hospital', 'supermarket', 'warehouse'}
HOUSE, HUT, FLAT, CHURCH, TIMBER = range(5)


def area(p):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2


def clip(p, axis, at, sign):
    """The part of polygon p on one side of the line p[axis] = at."""
    out = []
    for a, b in zip(p, p[1:] + p[:1]):
        da, db = (a[axis] - at) * sign, (b[axis] - at) * sign
        if da >= 0:
            out.append(a)
        if da * db < 0:
            t = da / (da - db)
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def box(p):
    xs, ys = [q[0] for q in p], [q[1] for q in p]
    return min(xs), min(ys), max(xs), max(ys)


def size(b):
    return (b[2] - b[0]) * (b[3] - b[1])


def boxes(p, depth=2):
    """Cut an L- or T-shaped plan into a few rectangles."""
    b = box(p)
    if depth == 0 or area(p) > .82 * size(b):
        return [b]
    best = None
    for axis in (0, 1):
        for q in p:
            if b[axis] + 2 < q[axis] < b[axis + 2] - 2:
                halves = [clip(p, axis, q[axis], s) for s in (1, -1)]
                if all(len(h) > 2 for h in halves):
                    total = sum(size(box(h)) for h in halves)
                    if best is None or total < best[0]:
                        best = total, halves
    if best is None or best[0] > .9 * size(b):
        return [b]
    return [r for h in best[1] for r in boxes(h, depth - 1)]


def buildings(lifts):
    """Rectangles: centre x, y, width, length (dm), turn (mrad), wall height (dm), type."""
    out, seats = [], marks_.stands()
    for e in geo.load('buildings'):
        t = e.get('tags', {})
        use = t.get('building', 'yes')
        if e['id'] in seats:                             # see marks.py
            continue
        hut = t.get('tourism') in ('alpine_hut', 'wilderness_hut')
        if use in ('ruins', 'construction', 'no'):
            continue
        # Towers and run-ups of ski jumps have shapes of their own: see marks.py.
        if t.get('man_made') in ('ski_jump', 'chimney', 'mast') or t.get('man_made') == 'tower' and t.get('tower:type') != 'bell_tower':
            continue
        for role, pts in geo.rings(e):
            pts = [tuple(q) for q in pts[:-1]]
            if role != 'outer' or len(pts) < 3 or area(pts) < 12:
                continue
            if not all(20 < x < W * CELL - 20 and 20 < y < H * CELL - 20 for x, y in pts):
                continue
            def turned(a):
                c, s_ = math.cos(a), math.sin(a)
                return [(x * c + y * s_, -x * s_ + y * c) for x, y in pts]
            angle = min((math.atan2(b[1] - a[1], b[0] - a[0]) for a, b in zip(pts, pts[1:] + pts[:1]) if a != b),
                        key=lambda a: size(box(turned(a))))
            plan = area(pts)
            try:
                levels = float(t['building:levels'].replace(',', '.'))
            except (KeyError, ValueError):
                levels = 2 if hut and plan > 90 else 3 if use in BLOCK | {'hotel'} and plan > 250 else 1.6 if plan > 60 else 1
            kind_ = (HUT if hut else CHURCH if use in ('church', 'chapel') else
                     TIMBER if use in WOOD or t.get('building:material') == 'wood' else
                     FLAT if t.get('roof:shape') == 'flat' or t.get('man_made') == 'observatory' or t.get('aerialway') == 'station' or 'Stanica' in t.get('name', '') or (use in BLOCK and plan > 400) or levels > 4 or plan > 1500 else HOUSE)
            tall = 2.4 if kind_ == TIMBER and plan < 80 else 6 if kind_ == CHURCH and plan > 80 else 2.8 * levels
            c, s_ = math.cos(angle), math.sin(angle)
            parts = boxes(turned(angle))
            for x0, y0, x1, y1 in parts:
                u, v, w, d, a = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, angle
                if min(w, d) < 1.5:
                    continue
                if w > d:                               # the ridge runs along the length
                    w, d, a = d, w, angle + math.pi / 2
                out.append((u * c - v * s_, u * s_ + v * c, w, d, a, tall, kind_))
            if kind_ == CHURCH and plan > 80:
                x0, y0, x1, y1 = max(parts, key=size)
                u, v = ((x0 + x1) / 2, y0) if y1 - y0 > x1 - x0 else (x0, (y0 + y1) / 2)
                out.append((u * c - v * s_, u * s_ + v * c, 5, 5, angle, 15, kind_))
    # The shed at the foot of a goods lift is not on the map.
    for q in lifts:
        if q['k'] == 'goods':
            (x, y, _, _), (u, v, _, _) = sorted((q['s'][0], q['s'][-1]), key=lambda p: p[2])
            out.append((x / 10, y / 10, 5, 7, math.atan2(v - y, u - x) - math.pi / 2, 3.4, TIMBER))
    a = np.array(out)
    a[:, 4] = np.mod(a[:, 4], math.pi) * 1000
    a[:, [0, 1, 2, 3, 5]] *= 10
    with open(os.path.join(OUT, 'buildings.gz'), 'wb') as f:
        f.write(gzip.compress(np.round(a).astype('<i4').T.tobytes(), 9, mtime=0))
    return len(a)


def dump(name, data):
    with open(os.path.join(OUT, name), 'w') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def ground(height):
    """Height at any point or points (metres from the grid origin)."""
    def at(x, y):
        z = rivers.sample(height, np.atleast_1d(x) / CELL, np.atleast_1d(y) / CELL)
        return z if np.ndim(x) else float(z[0])
    return at


def main():
    os.makedirs(OUT, exist_ok=True)
    height, holes, report = terrain()
    shape.model(slovak, height)
    height, half, wide = shape.fitted()
    bare = height.copy()
    cover = cover_grid() | canopy_grid() << 3
    roads, areas = ways_.roads(cover, inside)
    height, paved = ways_.shelves(height, roads)
    height, cover = waters(height, clearings(cover, sum(areas.values(), [])))
    banks = height.copy()                                # bridges end at the height of the road before the bed was cut
    water, height, bridges = streams(height, cover, roads, paved)
    # What detail.py needs: the bare grids, and where people have built.
    for name, a in (('bare', bare), ('half', half), ('built', paved | houses())):
        np.save(os.path.join(RAW, name + '.npy'), a)
    write_tiles(height, cover, bare, wide)
    dump('roads.json', ways_.packed(roads + bridges, areas, ground(banks), simplify, coded))
    lifts = ways_.lifts(ground(height), inside)
    dump('lifts.json', lifts)
    p = places(height, holes)
    # A named cable car or chair lift is a place too: its label hangs in the middle.
    for q in lifts:
        if q['n'] and q['k'] != 'drag_lift':
            x, y = ((q['s'][0][k] + q['s'][-1][k]) / 20 for k in (0, 1))
            p.append({'n': q['n'], 'k': 'lift', 'x': round(x), 'y': round(y), 'e': round(q['s'][-1][2] / 10)})
    p += marks_.landmarks(ground(height), p)
    dump('marks.json', marks_.marks(ground(height), [r['p'] for r in roads]))
    dump('places.json', p)
    dump('valleys.json', valleys())
    t = trails()
    dump('trails.json', t)
    dump('streams.json', water)
    count = buildings(lifts)
    meta = {'cell': CELL, 'chunk': CHUNK, 'nx': NX, 'ny': NY, 'coarse': COARSE, 'x0': X0, 'y0': Y0,
            'min': float(height.min()), 'max': float(height.max()), **report}
    dump('meta.json', meta)
    print(json.dumps(meta, indent=1))
    print('places', len(p), 'trails', len(t), 'buildings', count)


if __name__ == '__main__':
    main()
