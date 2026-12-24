"""Coordinate transforms and OpenStreetMap geometry helpers."""
import json, os
from osgeo import osr
from config import RAW, X0, Y0

osr.UseExceptions()
_wgs, _grid = osr.SpatialReference(), osr.SpatialReference()
_wgs.ImportFromEPSG(4326)
_grid.ImportFromEPSG(2180)
for s in (_wgs, _grid):
    s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
_to_grid = osr.CoordinateTransformation(_wgs, _grid)


def load(name):
    with open(os.path.join(RAW, 'osm', name + '.json')) as f:
        return json.load(f)['elements']


def local(points):
    """[(lon, lat)] -> [(east, north)] in metres from the grid origin."""
    return [(x - X0, y - Y0) for x, y, _ in _to_grid.TransformPoints(points)] if points else []


def line(geometry):
    return local([(p['lon'], p['lat']) for p in geometry if p])


def rings(element):
    """Closed rings of a way or multipolygon relation as [(role, points)]."""
    if element['type'] == 'way':
        pts = line(element.get('geometry', []))
        return [('outer', pts)] if len(pts) > 3 else []
    out = []
    for role in ('outer', 'inner'):
        parts = [[(p['lon'], p['lat']) for p in m['geometry'] if p]
                 for m in element.get('members', []) if m.get('role') == role and m.get('geometry')]
        while parts:
            ring = parts.pop()
            while ring[0] != ring[-1]:
                for i, other in enumerate(parts):
                    if ring[-1] == other[0]:
                        ring += other[1:]
                    elif ring[-1] == other[-1]:
                        ring += other[::-1][1:]
                    else:
                        continue
                    parts.pop(i)
                    break
                else:
                    break
            if len(ring) > 3:
                out.append((role, local(ring)))
    return out
