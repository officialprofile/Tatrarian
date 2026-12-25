// Walls and ribs at 2.5 m: what pipeline/detail.py has found on top of the 5 m grid, for the tiles that have rock.
// No three.js here: the worker in grower.js does this, so that the picture keeps moving.
export async function bytes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const raw = await res.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
  // Some servers already undo the gzip; the magic number tells.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// The diagonal of a cell joins the corners that are closer in height: along a ridge, not across it.
export const joined = (a, b, c, d) => Math.abs(a - d) <= Math.abs(b - c);

// height: a 5 m tile with one more node on every side; more: the packed difference. Both grids have their first
// node one step outside the chunk. Returns the heights at 2.5 m and the relief texture, 2 texels for each of the 5 m one.
export function sharpen(tile, more, chunk, cell) {
  const {height, relief} = tile, side = chunk + 3, n = 2 * chunk + 3, w = 2 * side, b = new Uint8Array(more);
  const extra = new Float32Array(n * n), fine = new Float32Array(n * n), rock = new Float32Array(side * side);
  for (let r = 0, k = 0; r < n; r++) {
    const j = r + 1 >> 1, odd = r + 1 & 1;
    for (let c = 0; c < n; c++, k++) {
      const z = b[k] | b[k + n * n] << 8, i = c + 1 >> 1, q = j * side + i, e = extra[k] = ((z >>> 1) ^ -(z & 1)) / 20;
      // On the triangles of the 5 m grid (see onMesh in ground.js).
      const even = !(i + j & 1);
      fine[k] = e + (odd ? c + 1 & 1 ? even ? (height[q] + height[q + side + 1]) / 2 : (height[q + 1] + height[q + side]) / 2 : (height[q] + height[q + side]) / 2
        : c + 1 & 1 ? (height[q] + height[q + 1]) / 2 : height[q]);
      const a = Math.abs(e);
      if (a) for (const m of [q, q + (c + 1 & 1), q + odd * side, q + odd * side + (c + 1 & 1)]) if (a > rock[m]) rock[m] = a;
    }
  }
  // Slopes of the fine cells where there is rock; elsewhere the smooth ones of the 5 m grid, or its triangles would show.
  const out = new Uint8Array(w * w * 4), mix = [0, 0, 0, 0];
  for (let r = 0, k = 0; r < w; r++) {
    const v = Math.max(0, r / 2 - .25), j = Math.min(side - 2, v | 0), t = v - j;
    for (let c = 0; c < w; c++, k += 4) {
      const u = Math.max(0, c / 2 - .25), i = Math.min(side - 2, u | 0), s = u - i, q = j * side + i;
      const w0 = (1 - s) * (1 - t), w1 = s * (1 - t), w2 = (1 - s) * t, w3 = s * t;
      for (let m = 0; m < 4; m++) mix[m] = relief[q * 4 + m] * w0 + relief[q * 4 + 4 + m] * w1 + relief[(q + side) * 4 + m] * w2 + relief[(q + side) * 4 + 4 + m] * w3;
      const much = Math.min(1, (rock[q] * w0 + rock[q + 1] * w1 + rock[q + side] * w2 + rock[q + side + 1] * w3) * 5);
      if (much > 0 && r > 1 && c > 1 && r < w - 2 && c < w - 2) {
        const o = (r - 2) * n + c - 2, dx = (fine[o + 1] + fine[o + n + 1] - fine[o] - fine[o + n]) / cell, dn = (fine[o + n] + fine[o + n + 1] - fine[o] - fine[o + 1]) / cell;
        const len = Math.sqrt(dx * dx + dn * dn + 1);
        mix[0] += (127.5 - dx / len * 127 - mix[0]) * much;
        mix[1] += (127.5 + dn / len * 127 - mix[1]) * much;
      }
      for (let m = 0; m < 4; m++) out[k + m] = mix[m] + .5;
    }
  }
  return {fine, relief: out};
}
