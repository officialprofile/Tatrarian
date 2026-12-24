#!/usr/bin/env python3
"""Fetch the Polish terrain model (GUGiK NMT, WCS) at 2 m over the working grid."""
import os, subprocess
from concurrent.futures import ThreadPoolExecutor
from config import RAW, X0, Y0, X1, Y1

URL = ('https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF'
       '?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=DTM_PL-KRON86-NH_TIFF'
       '&FORMAT=image/tiff&SCALEFACTOR=0.5')
STEP = 2560
DIR = os.path.join(RAW, 'pl2')


def fetch(corner):
    x, y = corner
    path = os.path.join(DIR, f'{x}_{y}.tif')
    if os.path.exists(path):
        return
    url = f'{URL}&SUBSET=x({x},{x + STEP})&SUBSET=y({y},{y + STEP})'
    # Stalled requests are common; give up early and ask again.
    subprocess.run(['curl', '-sS', '--fail', '--retry', '15', '--retry-all-errors', '--retry-delay', '2',
                    '-m', '75', '-o', path + '.tmp', url], check=True)
    os.rename(path + '.tmp', path)
    print(path, flush=True)


os.makedirs(DIR, exist_ok=True)
with ThreadPoolExecutor(5) as pool:
    list(pool.map(fetch, [(x, y) for x in range(int(X0), int(X1), STEP) for y in range(int(Y0), int(Y1), STEP)]))
