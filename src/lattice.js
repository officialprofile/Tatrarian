// Chance, noise and order for everything that is scattered over the ground. No three.js here:
// the worker in grower.js uses it too.
export function random(i, j) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise 0-1 with waves of the given length in metres.
export function noise(x, n, length) {
  const u = x / length, v = n / length, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
  return (random(i, j) * (1 - s) + random(i + 1, j) * s) * (1 - t) + (random(i, j + 1) * (1 - s) + random(i + 1, j + 1) * s) * t;
}

// Instances that are visible from furthest away come first, so that a distant patch draws only its beginning.
export const BINS = 32;
const order = seed => BINS - 1 - Math.floor(seed * 7.31 % 1 * BINS);
export function sorted({slot, look, more, door, count}) {
  const at = new Uint32Array(BINS + 1), out = [slot, look, more, door].map(a => a && new Float32Array(count * 4));
  for (let k = 0; k < count; k++) at[order(look[k * 4 + 3]) + 1]++;
  for (let b = 0; b < BINS; b++) at[b + 1] += at[b];
  for (let k = 0; k < count; k++) {
    const to = at[order(look[k * 4 + 3])]++;
    [slot, look, more, door].forEach((a, m) => { if (a) for (let c = 0; c < 4; c++) out[m][to * 4 + c] = a[k * 4 + c]; });
  }
  return {slot: out[0], look: out[1], more: out[2], door: out[3], count};
}
