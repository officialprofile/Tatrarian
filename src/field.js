// The inside of a cave: a field that is negative in the air and positive in the rock, made of its passages.
// Walking, the camera and the drawn walls all follow it. Places are [x, y, n]: metres east, up and north of the cave's own origin.
import {random} from './patches.js';

const {min, max, abs, hypot, floor, sqrt, sin, cos} = Math, clamp = (v, a, b) => max(a, min(b, v));
const CELL = 3, REACH = 1.2, FAR = 1.5;
const dice = (i, j, k) => random(i * 73 + k * 31, j * 57 - k * 113);

// Smooth noise from -1 to 1 with lumps about a metre wide.
function lumps(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const row = (j, k) => dice(i, j, k) * (1 - u) + dice(i + 1, j, k) * u, face = k => row(j, k) * (1 - v) + row(j + 1, k) * v;
  return (face(k) * (1 - w) + face(k + 1) * w) * 2 - 1;
}

export function createField(cave) {
  const node = i => cave.nodes.slice(i * 3, i * 3 + 3).map(v => v / 10), tubes = [], cells = new Map(), stones = [], kettles = [], ladders = [], pools = [];
  const {bed: [azimuth, dip], lean = 0} = cave.rock, fall = Math.tan(dip * Math.PI / 180) * lean, fx = sin(azimuth * Math.PI / 180) * fall, fn = cos(azimuth * Math.PI / 180) * fall;
  const add = (from, to, wide, high, style, ends) => {
    const [ax, an, ay] = from, [bx, bn, by] = to, dx = bx - ax, dn = bn - an, dy = by - ay, run = hypot(dx, dn);
    const t = {ax, ay, an, dx, dy, dn, run, l2: dx * dx + dn * dn || 1e-9, l3: dx * dx + dn * dn + dy * dy, half: wide / 2, high, style, ends, steep: abs(dy) > run * 1.5};
    // What water dissolved under pressure is smooth.
    t.rough = style.includes('c') ? 0 : clamp((t.half - .4) * .42, .06, .38) * (style.includes('k') ? .5 : 1);
    // Along the beds the roof falls to one side as they do: metres per metre to the right of the passage.
    t.tilt = style.includes('c') || t.steep || t.half < 1.2 ? 0 : (fn * dx - fx * dn) / (run || 1);
    tubes.push(t);
    const m = t.half + REACH;
    for (let i = floor((min(ax, bx) - m) / CELL); i <= (max(ax, bx) + m) / CELL; i++) for (let j = floor((min(an, bn) - m) / CELL); j <= (max(an, bn) + m) / CELL; j++) {
      const u = clamp((((i + .5) * CELL - ax) * dx + ((j + .5) * CELL - an) * dn) / t.l2, 0, 1);
      if (hypot((i + .5) * CELL - ax - dx * u, (j + .5) * CELL - an - dn * u) > m + CELL * .71) continue;
      const key = i * 8192 + j;
      if (!cells.has(key)) cells.set(key, {tubes: [], stones: [], kettles: [], pools: []});
      cells.get(key).tubes.push(t);
    }
    return t;
  };
  const spread = (list, x, n, r, what) => { for (let i = floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = floor((n - r) / CELL); j <= (n + r) / CELL; j++) cells.get(i * 8192 + j)?.[list].push(what); };
  for (const [a, b, w, h, style] of cave.edges) add(node(a), node(b), w / 10, h / 10, style, [a, b]);
  // The passage goes on a little way out of every opening, so that its wall does not close there.
  const doors = cave.doors.map(([k, kind, yaw]) => {
    const [x, n, y] = node(k), widest = tubes.filter(t => t.ends.includes(k)).sort((a, b) => b.half - a.half)[0], s = sin(yaw), c = cos(yaw), up = kind === 'shaft';
    add([x, n, y], up ? [x + s * 2, n + c * 2, y + 6] : [x + s * 6, n + c * 6, y], widest.half * 2, widest.high, widest.style.replace('v', ''), [k]);
    return {k, kind, yaw, x, n, y, s, c, half: widest.half, high: widest.high};
  });
  for (const [kind, ...a] of cave.props) {
    if (kind === 'ladder') { const [f, t] = a.map(node); ladders.push({x: f[0], n: f[1], y: f[2], dx: t[0] - f[0], dn: t[1] - f[1], dy: t[2] - f[2]}); }
    if (kind === 'pool') { const [x, n, y] = node(a[0]), p = {x: x + a[1] * .75, n, y: y - .06, r: a[1]}; pools.push(p); spread('pools', p.x, n, p.r + .5, p); }
  }
  // Fallen blocks along the walls of wide passages; a way stays free in the middle.
  tubes.forEach((t, k) => {
    if (!t.style.includes('b') || t.half < .9) return;
    for (let i = 0, count = t.run * t.half * .35; i < count; i++) {
      const u = dice(k, i, 1), side = dice(k, i, 2) < .5 ? -1 : 1, r = .3 + .55 * dice(k, i, 3) ** 2 * min(1.6, t.half / 1.5), off = side * (.75 + r + (t.half - .75 - r) * dice(k, i, 4)), x = t.ax + t.dx * u + t.dn / (t.run || 1) * off, n = t.an + t.dn * u - t.dx / (t.run || 1) * off;
      const s = {x, n, y: t.ay + t.dy * u + r * .25, a: r * (.8 + .6 * dice(k, i, 5)), b: r * (.6 + .35 * dice(k, i, 6)), c: r, turn: dice(k, i, 7) * 6.3, seed: k * 31 + i};
      if (tubes.some(o => o !== t && !o.steep && (() => { const w = clamp(((x - o.ax) * o.dx + (n - o.an) * o.dn) / o.l2, 0, 1); return hypot(x - o.ax - o.dx * w, n - o.an - o.dn * w) < r + .7; })())) continue;
      stones.push(s);
      spread('stones', x, n, r * 1.5 + .3, s);
    }
  });

  // Kettles: round hollows in the roof.
  tubes.forEach((t, k) => {
    if (!t.style.includes('k')) return;
    for (let i = 0, count = t.run * t.half * .45; i < count; i++) {
      const u = dice(k, i, 11), off = (dice(k, i, 12) - .5) * 1.4 * t.half, r = min(.35 + .75 * dice(k, i, 13) ** 2, t.half * .6), x = t.ax + t.dx * u + t.dn / (t.run || 1) * off, n = t.an + t.dn * u - t.dx / (t.run || 1) * off;
      const s = {x, n, y: t.ay + t.dy * u + height(t, off) * (.4 + .6 * sqrt(1 - (off / t.half) ** 2)) - .1 * r, r};
      kettles.push(s);
      spread('kettles', x, n, r + .5, s);
    }
  });

  for (const t of tubes) t.kin = tubes.filter(o => !o.steep && (o === t || o.ends.some(e => t.ends.includes(e))));
  let stamp = 0;
  // How high the roof is `off` metres to the right of the middle.
  function height(t, off) { return t.high + clamp(t.tilt * off, -max(0, t.high - 2.3), t.high * .5); }

  // Of the passages near (x, n) at() has just noted r, how far out to the side of them this is, and base, the height of their floor.
  function tube(t, x, y, n) {
    if (t.steep) {
      const u = clamp(((x - t.ax) * t.dx + (n - t.an) * t.dn + (y - .8 - t.ay) * t.dy) / t.l3, 0, 1);
      return hypot(x - t.ax - t.dx * u, y - .8 - t.ay - t.dy * u, n - t.an - t.dn * u) - (t.style.includes('v') ? t.half * (1 - .45 * u) : .9);
    }
    // The floors of passages that meet run into one another without steps.
    let sum = 0, base = 0;
    for (const o of t.kin) if (o.stamp === stamp && o.r < 1) { const w = (1 - o.r) ** 2 + 1e-6; sum += w; base += w * o.base; }
    base = t.floor = sum ? base / sum : t.base;
    const {r} = t, up = (y - base) / t.tall;
    const q = up > .4 ? hypot(r, (up - .4) / .6) : r * (1 + .12 * (.4 - up)), wall = (q - 1) * min(t.half, t.high * .6), under = base - y;
    // The wall meets the floor in a curve.
    const h = max(0, .3 - abs(wall - under)) / .3;
    return max(wall, under) + h * h * .075;
  }
  // Metres to the wall, roughly; below zero in the air.
  function at(x, y, n) {
    const cell = cells.get(floor(x / CELL) * 8192 + floor(n / CELL));
    if (!cell) return FAR;
    let d = FAR, rough = 0, sum = 0;
    stamp++;
    for (const t of cell.tubes) {
      if (t.steep) continue;
      const u = clamp(((x - t.ax) * t.dx + (n - t.an) * t.dn) / t.l2, 0, 1);
      t.r = hypot(x - t.ax - t.dx * u, n - t.an - t.dn * u) / t.half;
      t.base = t.ay + t.dy * u;
      t.tall = t.tilt ? height(t, ((x - t.ax) * t.dn - (n - t.an) * t.dx) / t.run) : t.high;
      t.stamp = stamp;
    }
    for (const t of cell.tubes) {
      const v = tube(t, x, y, n), w = max(0, 1 - max(0, v) / .8);
      if (v > FAR) continue;
      rough += t.rough * w;
      sum += w;
      const h = max(0, .5 - abs(d - v)) / .5;
      d = min(d, v) - h * h * .125;
    }
    for (const s of cell.kettles) { const v = hypot(x - s.x, y - s.y, n - s.n) - s.r, h = max(0, .25 - abs(d - v)) / .25; d = min(d, v) - h * h * .0625; }
    if (d > .7 || d < -1.6) return d;
    if (sum) {
      const a = rough / sum;
      // Lumps in the walls and in the roof; the floor is trodden smooth.
      if (a > 0) d += a * (.75 * lumps(x / 1.5, y / 1.9, n / 1.5) + .4 * lumps(x / .62 + 7, y / .62, n / .62)) * (.25 + .75 * clamp(over(cell, x, y, n) / .7, 0, 1));
    }
    for (const p of cell.pools) d = min(d, (hypot((x - p.x) / p.r, (y - p.y) / .45, (n - p.n) / p.r) - 1) * .4);
    for (const s of cell.stones) {
      const c = cos(s.turn), k = sin(s.turn), dx = x - s.x, dn = n - s.n, u = (dx * c + dn * k) / s.a, v = (y - s.y) / s.b, w = (dn * c - dx * k) / s.c;
      // Flat faces rather than balls.
      const q = max(hypot(u, v, w), abs(u) * .9 + abs(v) * .45, abs(w) * .9 + abs(v) * .5, abs(v) * 1.15) - 1;
      d = max(d, -q * s.b * .8);
    }
    return d;
  }
  // Height above the floor of the nearest passage.
  function over(cell, x, y, n) {
    let best = 9, high = 9;
    for (const t of cell.tubes) {
      if (t.steep) continue;
      const {r} = t, h = y - t.floor;
      if (h > -.6 && r + max(0, h / t.high - 1) < best) { best = r + max(0, h / t.high - 1); high = h; }
    }
    return high;
  }
  const slope = (x, y, n, e = .08) => [at(x + e, y, n) - at(x - e, y, n), at(x, y + e, n) - at(x, y - e, n), at(x, y, n + e) - at(x, y, n - e)];

  function march(x, y, n, dir, far) {
    let t = 0, last = 0;
    while (t < far) {
      const d = at(x, y + dir * t, n);
      if (d > 0) {
        for (let i = 0; i < 6; i++) { const m = (last + t) / 2; if (at(x, y + dir * m, n) > 0) t = m; else last = m; }
        return y + dir * last;
      }
      last = t;
      t += max(.05, -d * .6);
    }
    return y + dir * far;
  }
  const field = {
    at, slope, node, tubes, doors, pools, ladders, stones,
    // What feet stand on at (x, n), for someone standing at height y who can lift a foot `up` metres.
    floor(x, n, y, up = .6) {
      let from = y + up;
      while (from > y - .3 && at(x, from, n) > 0) from -= .1;
      let best = from > y - .3 ? march(x, from, n, -1, 40) : y;
      for (const l of ladders) {
        const l2 = l.dx * l.dx + l.dn * l.dn, u = ((x - l.x) * l.dx + (n - l.n) * l.dn) / l2, aside = abs((x - l.x) * l.dn - (n - l.n) * l.dx) / sqrt(l2), h = l.y + l.dy * clamp(u, 0, 1);
        if (u * sqrt(l2) > -1.1 && u < 1.05 && aside < .75 && abs(h - y) < 1.3) best = max(best, h);
      }
      return best;
    },
    roof: (x, n, y, far = 6) => march(x, y + .9, n, 1, far),
    // Keep a body `gap` away from the walls; p: {x, n}.
    push(p, gap, y) {
      for (let i = 0; i < 5; i++) {
        let worst = -9, h = 0;
        for (const up of [.5, .95, 1.3]) { const d = at(p.x, y + up, p.n); if (d > worst && !(up > 1.2 && d > .1)) { worst = d; h = up; } }
        if (worst < -gap) break;
        const [gx, , gn] = slope(p.x, y + h, p.n, .12), l = hypot(gx, gn);
        if (l < .02) break;
        const step = min(.25, worst + gap + .01);
        p.x -= gx / l * step;
        p.n -= gn / l * step;
      }
      return p;
    },
    // How far one sees from here in direction (dx, dy, dn) before a wall is `gap` close.
    free(x, y, n, dx, dy, dn, far, gap = .22) {
      let t = 0;
      while (t < far) {
        const d = at(x + dx * t, y + dy * t, n + dn * t);
        if (d > -gap) return max(0, t - .06);
        t += max(.05, (-d - gap) * .7);
      }
      return far;
    }
  };
  // Metres of walking from every node to the nearest opening, and from a given node.
  field.paths = starts => {
    const count = cave.nodes.length / 3, far = new Float64Array(count).fill(Infinity), via = new Int32Array(count).fill(-1), open = new Set(starts);
    for (const s of starts) far[s] = 0;
    while (open.size) {
      let k = -1;
      for (const o of open) if (k < 0 || far[o] < far[k]) k = o;
      open.delete(k);
      for (const t of tubes) {
        if (t.ends.length < 2 || !t.ends.includes(k)) continue;
        const o = t.ends[0] === k ? t.ends[1] : t.ends[0], d = far[k] + sqrt(t.l3);
        if (d < far[o]) { far[o] = d; via[o] = k; open.add(o); }
      }
    }
    return {far, via};
  };
  // Where along the passages a place lies: the nearest one, and how far along it.
  field.nearest = (x, y, n) => {
    let best = null;
    for (const t of tubes) {
      if (t.ends.length < 2) continue;
      const u = clamp(((x - t.ax) * t.dx + (n - t.an) * t.dn + (t.steep ? (y - t.ay) * t.dy : 0)) / (t.steep ? t.l3 : t.l2), 0, 1), d = hypot((x - t.ax - t.dx * u) / max(1, t.half), (y - t.ay - t.dy * u - min(1, t.high / 2)) / max(1, t.high / 2), (n - t.an - t.dn * u) / max(1, t.half));
      if (!best || d < best.d) best = {t, u, d};
    }
    return best;
  };
  // Blocks of space that hold some wall: corners in metres.
  field.blocks = size => {
    const found = new Map();
    for (const t of tubes) {
      const m = t.half + .9, steps = Math.ceil(sqrt(t.l3) / (size / 2)) || 1;
      for (let s = 0; s <= steps; s++) {
        const x = t.ax + t.dx * s / steps, y = t.ay + t.dy * s / steps, n = t.an + t.dn * s / steps;
        for (let i = floor((x - m) / size); i <= (x + m) / size; i++) for (let j = floor((y - .9) / size); j <= (y + max(t.high + min(abs(t.tilt) * t.half, t.high * .5), 1.6) + .9) / size; j++) for (let k = floor((n - m) / size); k <= (n + m) / size; k++) found.set(`${i}_${j}_${k}`, [i * size, j * size, k * size]);
      }
    }
    return [...found.values()];
  };
  return field;
}

// The surface where f(x, y, n) = 0 within a cube of N cells: one point in every cell it crosses (surface nets).
// Neighbouring cubes fit together without a seam. Returns places [x, y, n] in a row and the corners of triangles, seen from where f < 0.
export function skin(f, [x0, y0, n0], cell, N, M = N, K = N) {
  const I = N + 2, J = M + 2, L = K + 2, v = new Float32Array(I * J * L), id = new Int32Array(I * J * L).fill(-1), points = [], index = [];
  let lo = 1, hi = -1;
  for (let k = 0, q = 0; k < L; k++) for (let j = 0; j < J; j++) for (let i = 0; i < I; i++, q++) { const d = v[q] = f(x0 + i * cell, y0 + j * cell, n0 + k * cell); lo = min(lo, d); hi = max(hi, d); }
  if (lo > 0 || hi < 0) return null;
  const steps = [1, I, I * J], corners = [0, 1, I, I + 1, I * J, I * J + 1, I * J + I, I * J + I + 1];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k <= K; k++) for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const q = i + I * (j + J * k);
    let x = 0, y = 0, z = 0, count = 0;
    for (const [a, b] of EDGES) {
      const p = v[q + corners[a]], r = v[q + corners[b]];
      if (p < 0 === r < 0) continue;
      const t = p / (p - r);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t;
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      count++;
    }
    if (!count) continue;
    id[q] = points.length / 3;
    points.push(x0 + (i + x / count) * cell, y0 + (j + y / count) * cell, n0 + (k + z / count) * cell);
  }
  for (let k = 1; k <= K; k++) for (let j = 1; j <= M; j++) for (let i = 1; i <= N; i++) {
    const q = i + I * (j + J * k);
    for (let a = 0; a < 3; a++) {
      const air = v[q] < 0;
      if (air === v[q + steps[a]] < 0) continue;
      const s = steps[(a + 1) % 3], t = steps[(a + 2) % 3], A = id[q], B = id[q - s], C = id[q - s - t], D = id[q - t];
      if (air) index.push(A, C, B, A, D, C); else index.push(A, B, C, A, C, D);
    }
  }
  return {points, index};
}
