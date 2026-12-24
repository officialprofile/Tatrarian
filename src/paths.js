// Trails and streams: decoding, and quick answers to "how far is the nearest one?".
import {segmentDistance} from './geo.js';

// Decimetre steps (see coded() in pipeline/build.py) to points in metres.
export function decode(steps) {
  const out = [];
  let x = 0, n = 0;
  for (let i = 0; i < steps.length; i += 2) out.push([(x += steps[i]) / 10, (n += steps[i + 1]) / 10]);
  return out;
}

// lines: [{p: points, w: [width at the start, at the end]}]. The answer is the distance to
// the edge of the nearest line, or FAR when it is more than about 12 m away.
export const FAR = 99;
export function distanceIndex(lines, width) {
  const CELL = 32, REACH = 12, across = Math.ceil(width / CELL) + 1, buckets = new Map(), seg = [];
  for (const {p, w} of lines) {
    for (let i = 1; i < p.length; i++) {
      const [ax, an] = p[i - 1], [bx, bn] = p[i], half = (w[0] + (w[1] - w[0]) * i / p.length) / 2, r = REACH + half, id = seg.length;
      seg.push(ax, an, bx, bn, half);
      for (let j = Math.floor((Math.min(an, bn) - r) / CELL); j <= (Math.max(an, bn) + r) / CELL; j++) {
        for (let k = Math.floor((Math.min(ax, bx) - r) / CELL); k <= (Math.max(ax, bx) + r) / CELL; k++) {
          const key = j * across + k, list = buckets.get(key);
          if (list) list.push(id); else buckets.set(key, [id]);
        }
      }
    }
  }
  return (x, n) => {
    let best = FAR;
    for (const i of buckets.get(Math.floor(n / CELL) * across + Math.floor(x / CELL)) || []) {
      best = Math.min(best, segmentDistance(x, n, seg[i], seg[i + 1], seg[i + 2], seg[i + 3]) - seg[i + 4]);
    }
    return best;
  };
}
