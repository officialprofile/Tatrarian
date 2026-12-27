// What lies where: heights, water and land cover, from the tiles that have arrived and from the overview elsewhere.
// No three.js here: the worker in grower.js asks the same questions.
import {bilinear} from './geo.js';
import {joined} from './detail.js';

// Under and around houses and on paved areas (see clearings() in pipeline/build.py).
export const BUILT = 6 | 1 << 3;

// overview: {height, cover, level, leaves, w, h}; lakes: lakes.json, each with the depth of its cells (bed).
export function createGround({cell, chunk, nx, ny, coarse}, overview, lakes) {
  const size = chunk * cell, width = nx * size, depth = ny * size, side = chunk + 3, {w: bw, h: bh} = overview;
  // Mountain lakes sorted by the chunks they lie in.
  const basins = new Map(), tiles = new Array(nx * ny).fill(null);
  for (const l of lakes) for (let j = Math.floor((l.j - 2) / chunk); j <= (l.j + l.h + 2) / chunk; j++) for (let i = Math.floor((l.i - 2) / chunk); i <= (l.i + l.w + 2) / chunk; i++) {
    const key = j * nx + i;
    if (!basins.has(key)) basins.set(key, []);
    basins.get(key).push(l);
  }
  const bedAt = (l, i, j) => i >= l.i && i < l.i + l.w && j >= l.j && j < l.j + l.h ? l.bed[(j - l.j) * l.w + i - l.i] : 0;

  const tileAt = (x, n) => tiles[Math.floor(n / size) * nx + Math.floor(x / size)];
  // Exactly the triangles that are drawn: see index() in terrain.js for the alternating diagonals.
  function onMesh(grid, gx, gn) {
    const i = Math.min(side - 2, Math.floor(gx)), j = Math.min(side - 2, Math.floor(gn)), u = gx - i, v = gn - j, k = j * side + i;
    const a = grid[k], b = grid[k + 1], c = grid[k + side], d = grid[k + side + 1];
    if ((i + j) & 1) return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
  }
  // The same for the 2.5 m grid of a tile with rock.
  const wide = 2 * chunk + 3;
  function onRock(grid, gx, gn) {
    const i = Math.min(wide - 2, Math.floor(gx)), j = Math.min(wide - 2, Math.floor(gn)), u = gx - i, v = gn - j, k = j * wide + i;
    const a = grid[k], b = grid[k + 1], c = grid[k + wide], d = grid[k + wide + 1];
    if (joined(a, b, c, d)) return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  return {size, width, depth, tiles, grown: 0,
    // t: {x, n, height, cover, level} with one more sample on every side; rocky: there is a 2.5 m grid for it.
    add(i, j, t) { tiles[j * nx + i] = t; this.grown++; },
    // fine: the heights at 2.5 m (see detail.js), or null when they are too far away to matter.
    sharpen(i, j, fine) { tiles[j * nx + i].fine = fine; this.grown++; },
    // 0 the overview, 1 the 5 m grid, 2 the 2.5 m one; fine: nothing better is to come.
    detail: (i, j) => { const t = tiles[j * nx + i]; return t ? t.fine ? 2 : 1 : 0; },
    fine: (i, j) => { const t = tiles[j * nx + i]; return Boolean(t && (t.fine || !t.rocky)); },
    height(x, n) {
      const t = x >= 0 && x < width ? tileAt(x, n) : null;
      if (t) return t.fine ? onRock(t.fine, (x - t.x) / cell * 2 + 1, (n - t.n) / cell * 2 + 1) : onMesh(t.height, (x - t.x) / cell + 1, (n - t.n) / cell + 1);
      return bilinear(overview.height, bw, bh, x / cell / coarse, n / cell / coarse);
    },
    // Level of the full lake at (x, n), also under its bank; -Infinity where there is none.
    level(x, n) {
      const t = x >= 0 && x < width ? tileAt(x, n) : null;
      const y = t ? t.level && onMesh(t.level, (x - t.x) / cell + 1, (n - t.n) / cell + 1) : overview.level && bilinear(overview.level, bw, bh, x / cell / coarse, n / cell / coarse);
      return y > 0 ? y : -Infinity;
    },
    ground(x, n) {
      const t = x >= 0 && x < width ? tileAt(x, n) : null;
      if (t) return t.cover[Math.round((n - t.n) / cell + 1) * side + Math.round((x - t.x) / cell + 1)];
      const q = coarse * cell, i = Math.max(0, Math.min(bw - 1, Math.round(x / q))), j = Math.max(0, Math.min(bh - 1, Math.round(n / q)));
      return overview.cover[j * bw + i];
    },
    // Shares of broad-leaved trees and of larches in the wood at (x, n), 0-1.
    leaves(x, n) {
      const c = overview.leaves?.[Math.floor(n / cell / coarse) * (bw - 1) + Math.floor(x / cell / coarse)] || 0;
      return [(c >> 4) / 15, (c & 15) / 15];
    },
    basins: (i, j) => basins.get(j * nx + i),
    // Measured depth of a cell, 0 where no lake is known.
    basin(i, j, list = basins.get(Math.floor(j / chunk) * nx + Math.floor(i / chunk))) {
      if (list) for (const l of list) { const d = bedAt(l, i, j); if (d) return d; }
      return 0;
    },
    // The mountain lake at (x, n), as in lakes.json.
    lake(x, n) {
      const i = Math.round(x / cell), j = Math.round(n / cell);
      return basins.get(Math.floor(j / chunk) * nx + Math.floor(i / chunk))?.find(l => bedAt(l, i, j) || bedAt(l, i + 1, j) || bedAt(l, i - 1, j) || bedAt(l, i, j + 1) || bedAt(l, i, j - 1));
    }};
}
