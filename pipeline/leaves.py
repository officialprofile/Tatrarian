#!/usr/bin/env python3
"""Where the forest loses its green for the winter: the share of broad-leaved trees and of larches in every square of 20 m.

Spruce, fir and limba are as green in April as in July. What is green only in summer is broad-leaved, and brighter in the near
infrared than larch. Written to public/data/leaves.gz, one byte per square from the south-west corner: broad-leaved * 16 + larch, 0-15 each.
"""
import gzip, os
import numpy as np
from osgeo import gdal
from config import RAW, OUT, X0, Y0, X1, Y1
from fetch_leaves import SCENES

gdal.UseExceptions()
SUN = np.radians(155), np.radians(61)      # azimuth and height in the summer pictures


def scene(name):
    ds = gdal.Open(os.path.join(RAW, 'sentinel', name + '.tif'))
    offset = float(ds.GetMetadataItem('OFFSET') or 0)
    green, red, nir, swir = [(ds.GetRasterBand(k).ReadAsArray()[::-1].astype(np.float32) - offset) / 1e4 for k in (1, 2, 3, 4)]
    seen = ~np.isin(ds.GetRasterBand(5).ReadAsArray()[::-1], (0, 1, 3, 8, 9, 10))
    snow = ((green - swir) / np.maximum(green + swir, .001) > .2) & (green > .12)
    return np.where(seen & ~snow, (nir - red) / np.maximum(nir + red, .001), np.nan), nir


def ramp(x, a, b):
    return np.clip((x - a) / (b - a), 0, 1)


if __name__ == '__main__':
    summer, spring = [[scene(name) for name in SCENES[k]] for k in ('summer', 'spring')]
    green, bright = np.fmax(summer[0][0], summer[1][0]), np.maximum(summer[0][1], summer[1][1])
    lost = np.nan_to_num(green - np.fmin(spring[0][0], spring[1][0]))
    tall = gdal.Warp('', os.path.join(RAW, 'canopy.tif'), format='MEM', outputBounds=(X0, Y0, X1, Y1), xRes=10, yRes=10, resampleAlg='average').ReadAsArray()[::-1]
    height = np.load(os.path.join(RAW, 'bare.npy'), mmap_mode='r')[::2, ::2].astype(np.float32)
    # A slope turned to the sun is brighter, whatever grows on it.
    n, e = np.gradient(height, 10.)
    a, h = SUN
    facing = np.clip((-e * np.sin(a) * np.cos(h) - n * np.cos(a) * np.cos(h) + np.sin(h)) / np.sqrt(e * e + n * n + 1), 0, 1)
    bright = bright * (np.sin(h) + .35) / (facing + .35)
    # Near the tree line grass and bilberry between the trees turn brown too.
    bare = ramp(lost, .2, .42) * (1 - .55 * ramp(height, 1350, 1500))
    broad = bare * ramp(bright, .27, .34) * (1 - .4 * ramp(height, 1350, 1500))
    wood = ((tall > 4) & (np.nan_to_num(green) > .6)).astype(np.float32)
    square = lambda v: (v * wood).reshape(v.shape[0] // 2, 2, v.shape[1] // 2, 2).sum((1, 3)) / np.maximum(wood.reshape(v.shape[0] // 2, 2, v.shape[1] // 2, 2).sum((1, 3)), 1)
    b, l = square(broad), square(bare - broad)
    out = (np.rint(b * 15).astype(np.uint8) << 4 | np.rint(l * 15).astype(np.uint8))
    with gzip.GzipFile(os.path.join(OUT, 'leaves.gz'), 'wb', 9, mtime=0) as f:
        f.write(out.tobytes())
    some = square(wood) > 0
    print(out.shape, f'broad-leaved {b[some].mean():.0%}, larch {l[some].mean():.0%} of the wood,', os.path.getsize(os.path.join(OUT, 'leaves.gz')) >> 10, 'kB')
