"""Area, grid and paths shared by the pipeline scripts."""
import os

RAW = os.environ.get('TATRARIAN_RAW', os.path.join(os.path.dirname(__file__), '..', 'raw'))
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'data')

# Whole Tatras (Western, High, Belianske): lon/lat box.
LONLAT = (19.72, 49.10, 20.32, 49.32)

# Working grid: EPSG:2180 (metres), 5 m cells, chunks of 256 x 256 cells.
CRS = 'EPSG:2180'
CELL = 5.0
CHUNK = 256
X0, Y0 = 550_000.0, 135_000.0      # south-west corner
NX, NY = 36, 20                    # chunks east, north
COARSE = 4                         # the overview has every 4th node (20 m)
W, H = NX * CHUNK, NY * CHUNK      # cells
X1, Y1 = X0 + W * CELL, Y0 + H * CELL
