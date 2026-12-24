#!/usr/bin/env python3
"""Fetch the Slovak 1 m LiDAR terrain model (DMR 5.0, UGKK SR, CC BY 4.0).

The national archive is 184 GB and its GeoTIFF is deflated inside the ZIP, so
a window cannot be read remotely. The overview file (.ovr: 2 m and coarser) is a
separate ZIP member of 46 GB, which is enough for a 10 m grid. This script
downloads only that member (resumable), inflates it and writes its georeference.
"""
import io, os, subprocess, sys, time, urllib.request, zipfile, zlib
from config import RAW

URL = 'https://opendata.skgeodesy.sk/static/LLS/DMR5/DMR5_0_sjtsk03_bpv.zip'
DIR = os.path.join(RAW, 'sk')


class Remote(io.RawIOBase):
    """Just enough of a seekable file for zipfile to read the central directory."""
    def __init__(self):
        head = urllib.request.urlopen(urllib.request.Request(URL, method='HEAD'), timeout=60)
        self.size, self.pos = int(head.headers['Content-Length']), 0

    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos

    def readinto(self, buf):
        if self.pos >= self.size:
            return 0
        end = min(self.size, self.pos + len(buf)) - 1
        req = urllib.request.Request(URL, headers={'Range': f'bytes={self.pos}-{end}'})
        data = urllib.request.urlopen(req, timeout=120).read()
        buf[:len(data)] = data
        self.pos += len(data)
        return len(data)


def main():
    os.makedirs(DIR, exist_ok=True)
    out = os.path.join(DIR, 'dmr5_jtsk03.tif.ovr')
    if os.path.exists(out):
        return print('already there:', out)
    remote = Remote()
    z = zipfile.ZipFile(io.BufferedReader(remote, 1 << 16))
    open(os.path.join(DIR, 'dmr5_jtsk03.tfw'), 'wb').write(z.read('dmr5_0/dmr5_jtsk03.tfw'))
    info = z.getinfo('dmr5_0/dmr5_jtsk03.tif.ovr')
    remote.seek(info.header_offset)
    head = bytearray(30)
    remote.readinto(head)
    start = info.header_offset + 30 + int.from_bytes(head[26:28], 'little') \
        + int.from_bytes(head[28:30], 'little')
    part = out + '.deflate'
    total = info.compress_size
    while (have := os.path.getsize(part) if os.path.exists(part) else 0) < total:
        print(f'{have / 1e9:.1f} / {total / 1e9:.1f} GB', flush=True)
        with open(part, 'ab') as f:
            rc = subprocess.run(['curl', '-sS', '--fail', '-r', f'{start + have}-{start + total - 1}',
                                 '--speed-limit', '10000', '--speed-time', '60', URL], stdout=f).returncode
        if rc:
            time.sleep(10)
    print('inflating', flush=True)
    dec, crc = zlib.decompressobj(-15), 0
    with open(part, 'rb') as src, open(out + '.tmp', 'wb') as dst:
        while block := src.read(1 << 22):
            data = dec.decompress(block)
            crc = zlib.crc32(data, crc)
            dst.write(data)
    if crc != info.CRC:
        sys.exit('CRC mismatch: delete ' + part + ' and run again')
    os.rename(out + '.tmp', out)
    os.remove(part)
    print('done', flush=True)


if __name__ == '__main__':
    main()
