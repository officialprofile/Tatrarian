#!/usr/bin/env python3
"""Cut the Tatras out of the 1 m canopy height map (Meta / World Resources Institute, CC BY 4.0)."""
import os
from osgeo import gdal
from config import RAW, CRS, X0, Y0, X1, Y1

gdal.UseExceptions()
TILE = '120213322'       # zoom-9 quadkey that holds the whole box
URL = f'/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{TILE}.tif'
path = os.path.join(RAW, 'canopy.tif')
if not os.path.exists(path):
    gdal.SetConfigOption('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    gdal.SetConfigOption('GDAL_HTTP_MAX_RETRY', '10')
    gdal.Warp(path + '.tmp', URL, format='GTiff', dstSRS=CRS, outputBounds=(X0, Y0, X1, Y1), xRes=2, yRes=2,
              resampleAlg='average', overviewLevel='NONE', warpMemoryLimit=1000,
              creationOptions=['COMPRESS=DEFLATE', 'TILED=YES'])
    os.rename(path + '.tmp', path)
print(gdal.Info(path, stats=True)[-900:])
