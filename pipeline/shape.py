"""The working grids shaped after the 2 m models: every node is moved until the triangles that the app draws lie
closest to the terrain. A plain mean over each cell cuts summits and ridges down by metres."""
import glob, os
from multiprocessing import Pool
import numpy as np
from scipy import ndimage
from osgeo import gdal
from config import RAW, CRS, CELL, CHUNK, COARSE, W, H, X0, Y0, X1, Y1, NX, NY

FINE = 1.25                                    # metres between the nodes of the model that the grids are fitted to
F = int(CELL / FINE)                           # its nodes per cell
MODEL = os.path.join(RAW, 'model.npy')
MARGIN = 128
BOX = np.array([.5, 1, 1, 1, .5]) / 4


def warp(sources, src_srs):
    ds = gdal.Warp('', sources, format='MEM', dstSRS=CRS, srcSRS=src_srs,
                   outputBounds=(X0 - FINE / 2, Y0 - FINE / 2, X1 - FINE / 2, Y1 - FINE / 2), width=F * W, height=F * H,
                   resampleAlg='cubic', overviewLevel='NONE', outputType=gdal.GDT_Float32, dstNodata=-9999, multithread=True)
    a = ds.ReadAsArray()[::-1]
    a[~((a > 500) & (a < 3000))] = np.nan
    return a


def spread(a, w, f=1):
    """a weighed with w along both axes, at every f-th point."""
    return ndimage.convolve1d(ndimage.convolve1d(a, w, 0, mode='nearest')[::f], w, 1, mode='nearest')[:, ::f]


def model(slovak, mended):
    """Both national models on one grid, Polish where it reaches; the outermost 15 m are left out, then it fades over 100 m.
    mended: means of the cells of the working grid, without the wells and holes of the models (terrain() in build.py)."""
    if os.path.exists(MODEL):
        return
    pl = warp(sorted(glob.glob(os.path.join(RAW, 'pl2', '*.tif'))), CRS)
    sk = slovak(warp)
    ok = np.isfinite(pl)
    inside = ndimage.distance_transform_edt(ok[::8, ::8]).repeat(8, 0).repeat(8, 1) * 8 * FINE
    share = np.clip((inside - 15) / 100, 0, 1).astype(np.float32)
    share[~np.isfinite(sk)] = 1
    land = np.where(ok & (share > 0), share * np.nan_to_num(pl) + (1 - share) * np.nan_to_num(sk), np.where(np.isfinite(sk), sk, pl))
    gaps = np.isnan(land)
    land[gaps] = 0
    wrong = np.abs(mended - spread(land, BOX, F)) > 6
    print('mended cells:', int(wrong.sum()), 'gaps:', int(gaps.sum()))
    for j, i in np.argwhere(wrong):
        land[max(0, j * F - 2):j * F + 3, max(0, i * F - 2):i * F + 3] = mended[j, i]
    np.save(MODEL + '.tmp.npy', land.astype(np.float32))
    os.rename(MODEL + '.tmp.npy', MODEL)


def calm(land, n=11):
    """On walls that stand upright or lean over, points from their top and foot alternate in the models and stand there
    as teeth, up to 50 m high. Only what goes up and down again within n nodes is levelled; ridges and summits stay."""
    teeth = np.zeros_like(land)
    for a in (0, 1):
        d = np.diff(land, axis=a, append=np.take(land, [-1], a))
        teeth = np.maximum(teeth, n * (ndimage.uniform_filter1d(np.abs(d), n, a) - np.abs(ndimage.uniform_filter1d(d, n, a))))
    share = np.clip((teeth - 35) / 25, 0, 1)
    if not share.any():
        return land
    below = np.clip((ndimage.maximum_filter(land, 41) - land - 8) / 8, 0, 1)
    share = ndimage.gaussian_filter(ndimage.maximum_filter(share, 5) * ndimage.minimum_filter(below, 3), 1.5)
    return land + (ndimage.gaussian_filter(ndimage.median_filter(land, 13), 1.5) - land) * share


def drawn(g, f, free):
    """Heights of the triangles between the nodes g, at f points per cell. The diagonals alternate (index() in terrain.js);
    free: they join the two corners that are closer in height (joined() in detail.js)."""
    j, i = np.mgrid[:g.shape[0] - 1, :g.shape[1] - 1]
    a, b, c, d = (q.repeat(f, 0).repeat(f, 1) for q in (g[:-1, :-1], g[:-1, 1:], g[1:, :-1], g[1:, 1:]))
    up = np.arange(f, dtype=np.float32) / f
    u, v = np.tile(up, g.shape[1] - 1)[None], np.tile(up, g.shape[0] - 1)[:, None]
    rising = np.abs(a - d) <= np.abs(b - c) if free else ((i + j) % 2 == 0).repeat(f, 0).repeat(f, 1)
    return np.where(rising, np.where(u > v, a + (b - a) * u + (d - b) * v, a + (d - c) * u + (c - a) * v),
                    np.where(u + v < 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v)))


def fit(land, f, free=False, rounds=12):
    """Nodes every f points of land. Held a little to the mean of their cells, or the surface would ring at edges."""
    box = np.ones(f + 1)
    box[[0, -1]] = .5
    tent = f - np.abs(np.arange(-f + 1, f))
    mean = spread(land, box / box.sum(), f)
    g, miss = mean.copy(), np.zeros_like(land)
    for _ in range(rounds):
        miss[:-1, :-1] = land[:-1, :-1] - drawn(g, f, free)
        g += 1.6 * spread(miss, tent / tent.sum(), f) - .25 * (g - mean)
    return g


def piece(at):
    """The three grids of one chunk: 5 m, 2.5 m and the overview."""
    i, j = at
    size, source = CHUNK * F, np.load(MODEL, mmap_mode='r')
    r, c = (np.clip(np.arange(k * size - MARGIN, (k + 1) * size + MARGIN + 1), 0, n * F - 1) for k, n in ((j, H), (i, W)))
    land = calm(np.array(source[r[0]:r[-1] + 1, c[0]:c[-1] + 1]))[np.ix_(r - r[0], c - c[0])]
    cut = lambda f: np.s_[MARGIN // f:(MARGIN + size) // f, MARGIN // f:(MARGIN + size) // f]
    return i, j, [fit(land, f, free)[cut(f)] for f, free in ((F, False), (F // 2, True), (F * COARSE, False))]


def fitted():
    """The working grid, one twice as fine and the overview, for the whole area."""
    grids = [np.empty((H * 4 // k, W * 4 // k), np.float32) for k in (4, 2, 4 * COARSE)]
    with Pool(min(24, os.cpu_count() // 2)) as pool:
        for i, j, parts in pool.imap_unordered(piece, [(i, j) for j in range(NY) for i in range(NX)]):
            for grid, part in zip(grids, parts):
                n = part.shape[0]
                grid[j * n:(j + 1) * n, i * n:(i + 1) * n] = part
    return grids
