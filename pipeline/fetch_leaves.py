#!/usr/bin/env python3
"""Cut the Tatras out of cloud-free Sentinel-2 pictures of summer, spring and autumn (Copernicus, free and open)."""
import json, os, urllib.request
from osgeo import gdal
from config import RAW, CRS, X0, Y0, X1, Y1

gdal.UseExceptions()
gdal.SetConfigOption('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
gdal.SetConfigOption('GDAL_HTTP_MAX_RETRY', '10')
gdal.SetConfigOption('GDAL_HTTP_USERAGENT', 'Mozilla/5.0')
SCENES = {'summer': ['S2C_34UDV_20250702_0_L2A', 'S2C_34UDV_20260816_0_L2A'],
          'spring': ['S2B_34UDV_20190420_0_L2A', 'S2B_34UDV_20250428_0_L2A'],
          'autumn': ['S2A_34UDV_20211031_0_L2A', 'S2A_34UDV_20241025_0_L2A']}
BANDS = ['green', 'red', 'nir', 'swir16', 'scl']

if __name__ == '__main__':
    os.makedirs(os.path.join(RAW, 'sentinel'), exist_ok=True)
    for name in sum(SCENES.values(), []):
        path = os.path.join(RAW, 'sentinel', name + '.tif')
        if os.path.exists(path):
            continue
        request = urllib.request.Request(f'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{name}', headers={'User-Agent': 'Mozilla/5.0'})
        item = json.load(urllib.request.urlopen(request, timeout=60))
        stack = [gdal.Warp('', '/vsicurl/' + item['assets'][b]['href'], format='MEM', dstSRS=CRS, outputBounds=(X0, Y0, X1, Y1), xRes=10, yRes=10,
                           resampleAlg='near' if b == 'scl' else 'bilinear', overviewLevel='NONE') for b in BANDS]
        out = gdal.GetDriverByName('GTiff').Create(path + '.tmp', stack[0].RasterXSize, stack[0].RasterYSize, len(BANDS), gdal.GDT_UInt16, ['COMPRESS=DEFLATE', 'TILED=YES', 'PREDICTOR=2'])
        out.SetGeoTransform(stack[0].GetGeoTransform())
        out.SetProjection(stack[0].GetProjection())
        for k, ds in enumerate(stack):
            out.GetRasterBand(k + 1).WriteArray(ds.ReadAsArray())
        # Since 2022 the reflectances carry an offset of 1000, unless it has been taken away already.
        out.SetMetadataItem('OFFSET', str(0 if item['properties'].get('earthsearch:boa_offset_applied', True) else 1000))
        out = None
        os.rename(path + '.tmp', path)
        print(name, os.path.getsize(path) >> 20, 'MB', item['properties'].get('earthsearch:boa_offset_applied'), item['properties'].get('s2:processing_baseline'), flush=True)
