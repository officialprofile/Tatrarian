#!/usr/bin/env bash
# Whole pipeline: download (resumable), build, describe, test.
# Heavy files go to $TATRARIAN_RAW (default raw/ in the project).
set -euo pipefail
cd "$(dirname "$0")"
PY=${PYTHON:-/usr/bin/python3}    # needs GDAL (osgeo), numpy, scipy, numba and ffmpeg
$PY fetch_pl.py
$PY fetch_sk.py
$PY fetch_osm.py
$PY fetch_canopy.py
$PY fetch_leaves.py
$PY build.py
$PY leaves.py
$PY lakes.py
$PY caves.py
$PY stars.py
$PY detail.py
$PY fetch_wiki.py
$PY weight.py
$PY atlas.py
$PY voices.py
cd .. && npm test
