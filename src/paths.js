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
const CELL = 32, REACH = 12;
export function distanceIndex(lines, width) {
  const across = Math.ceil(width / CELL) + 1, count = lines.reduce((v, l) => v + l.p.length - 1, 0), seg = new Float64Array(count * 5), cells = [];
  let id = 0, most = 0;
  for (const {p, w} of lines) {
    for (let i = 1; i < p.length; i++, id++) {
      const [ax, an] = p[i - 1], [bx, bn] = p[i], half = (w[0] + (w[1] - w[0]) * i / p.length) / 2, r = REACH + half;
      seg.set([ax, an, bx, bn, half], id * 5);
      for (let j = Math.max(0, Math.floor((Math.min(an, bn) - r) / CELL)); j <= (Math.max(an, bn) + r) / CELL; j++) {
        for (let k = Math.max(0, Math.floor((Math.min(ax, bx) - r) / CELL)); k <= Math.min(across - 1, (Math.max(ax, bx) + r) / CELL); k++) {
          cells.push(j * across + k, id);
          most = Math.max(most, j * across + k);
        }
      }
    }
  }
  // The segments of cell c are list[start[c]] to list[start[c + 1] - 1].
  const start = new Uint32Array(most + 3), list = new Uint32Array(cells.length / 2);
  for (let k = 0; k < cells.length; k += 2) start[cells[k] + 2]++;
  for (let c = 2; c < start.length; c++) start[c] += start[c - 1];
  for (let k = 0; k < cells.length; k += 2) list[start[cells[k] + 1]++] = cells[k + 1];
  return distances({across, seg, start, list});
}

// The answers from the packed index, which can be sent to a worker as it is (data).
export function distances(data) {
  const {across, seg, start, list} = data;
  return Object.assign((x, n) => {
    const i = Math.floor(x / CELL), c = Math.floor(n / CELL) * across + i;
    let best = FAR;
    if (i < 0 || i >= across || !(c >= 0 && c < start.length - 2)) return best;
    for (let k = start[c]; k < start[c + 1]; k++) {
      const s = list[k] * 5;
      best = Math.min(best, segmentDistance(x, n, seg[s], seg[s + 1], seg[s + 2], seg[s + 3]) - seg[s + 4]);
    }
    return best;
  }, {data});
}
