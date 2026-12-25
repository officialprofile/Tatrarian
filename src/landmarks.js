// What people know the mountains by: the cross on Giewont and other crosses, shrines, monuments,
// masts, lookout towers, chimneys, observatories, ski jumps and the symbolic cemetery.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {random} from './patches.js';

const {sin, cos, PI, hypot, max, min, round, floor, tan} = Math, TAU = PI * 2;
const IRON = [.1, .1, .105], STEEL = [.24, .25, .26], WHITE = [.55, .55, .53], RED = [.45, .04, .03], WOOD = [.17, .11, .065], LARCH = [.3, .18, .09], DECK = [.24, .17, .11];
const STONE = [.2, .195, .185], GRANITE = [.27, .265, .255], BRONZE = [.07, .075, .06], ROOF = [.12, .07, .045], PLASTER = [.52, .5, .45], DOME = [.56, .58, .6], TRACK = [.4, .41, .41], MATTING = [.06, .115, .05];
const CONCRETE = [.3, .295, .285], BENCH = [[.07, .13, .3], [.34, .05, .045]];
const PAINT = [[.42, .2, .04], [.35, .07, .03], [.2, .09, .04], [.12, .17, .3], [.45, .32, .08]];       // carved crosses
const SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const SMALL = 1800, FAR = 14000, KEY = 32;

// ---- parts; at(x, y, z) puts a point of the object into the scene ----
// A box girder: place(u, v, t) gives its corners (u, v = -1 or 1) along the way t from 0 to 1.
function girder(s, place, panels, leg, brace, tint) {
  const q = (c, k) => place(...SQUARE[c % 4], k / panels), paint = k => typeof tint === 'function' ? tint(k / panels) : tint;
  for (let k = 0; k < panels; k++) for (let c = 0; c < 4; c++) {
    s.beam(q(c, k), q(c, k + 1), leg, leg, paint(k));
    s.beam(q(c + k % 2, k), q(c + 1 - k % 2, k + 1), brace, brace, paint(k));
    s.beam(q(c, k + 1), q(c + 1, k + 1), brace, brace, paint(k));
  }
}
function tube(s, at, y0, y1, r0, r1, n, tint, glass) {
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU, b = (k + 1) / n * TAU;
    s.quad(at(cos(b) * r0, y0, sin(b) * r0), at(cos(a) * r0, y0, sin(a) * r0), at(cos(a) * r1, y1, sin(a) * r1), at(cos(b) * r1, y1, sin(b) * r1), tint, glass);
  }
}
const box = (s, at, x, y, z, wide, tall, deep, tint, glass) => s.beam(at(x, y + tall / 2, z - deep / 2), at(x, y + tall / 2, z + deep / 2), wide, tall, tint, glass);
function gable(s, at, y, wide, deep, tall, tint) {
  const w = wide / 2, d = deep / 2, top = [at(0, y + tall, -d), at(0, y + tall, d)];
  s.quad(at(-w, y, -d), at(-w, y, d), top[1], top[0], tint);
  s.quad(at(w, y, d), at(w, y, -d), top[0], top[1], tint);
  s.quad(at(-w, y, d), at(w, y, d), top[1], top[1], tint);
  s.quad(at(w, y, -d), at(-w, y, -d), top[0], top[0], tint);
}
function pyramid(s, at, y, half, tall, tint) {
  for (let c = 0; c < 4; c++) { const [a, b] = [SQUARE[c], SQUARE[(c + 1) % 4]]; s.quad(at(b[0] * half, y, b[1] * half), at(a[0] * half, y, a[1] * half), at(0, y + tall, 0), at(0, y + tall, 0), tint); }
}
function boulder(s, at, wide, tall, deep, seed) {
  const ball = new T.IcosahedronGeometry(1, 1).attributes.position, p = [];
  for (let i = 0; i < ball.count; i++) { const [x, y, z] = [ball.getX(i), ball.getY(i), ball.getZ(i)], k = 1 + .12 * sin(x * 4 + seed) * cos(z * 5 + seed * 2) + .07 * sin(y * 5 + seed); p.push(at(x * wide * k, tall * .42 + y * tall * .58 * k, z * deep * k)); }
  for (let i = 0; i < p.length; i += 3) s.quad(p[i], p[i + 1], p[i + 2], p[i + 2], GRANITE);
}
const cross = (s, at, h, thick, tint, arms = [[.74, .5]]) => {
  s.beam(at(0, -.8, 0), at(0, h, 0), thick, thick, tint);
  for (const [y, wide] of arms) s.beam(at(-h * wide / 2, h * y, 0), at(h * wide / 2, h * y, 0), thick, thick, tint);
};

// ---- shapes: near by, and for some a plain one for far away ----
const SHAPE = {
  // Angle iron riveted into a lattice, on a footing of concrete.
  iron(s, at, h) {
    const w = h * .03, y = h * .77, reach = h * .183;
    box(s, at, 0, -2.5, 0, w * 4.4, 3, w * 4.4, STONE);
    girder(s, (u, v, t) => at(u * w, .2 + (h - .2) * t, v * w), 20, h * .009, h * .0045, IRON);
    for (const e of [-1, 1]) girder(s, (u, v, t) => at(e * (w + (reach - w) * t), y + u * w, v * w), 4, h * .009, h * .0045, IRON);
  },
  cross(s, at, h) { boulder(s, at, .45, .35, .4, h * 7); cross(s, at, h, .055 * h ** .8, h > 3.5 ? STEEL : WOOD); },
  double(s, at, h) { boulder(s, at, .8, .6, .7, 3); cross(s, at, h, .17, STEEL, [[.62, .56], [.83, .36]]); },
  shrine(s, at, h) {
    box(s, at, 0, -.5, 0, .5, 1.75, .42, PLASTER);
    box(s, at, 0, 1.25, 0, .62, .75, .5, PLASTER);
    box(s, at, 0, 1.35, .24, .4, .5, .06, [.05, .07, .13], .5);
    gable(s, at, 2, .85, .72, .38, ROOF);
    const top = (x, y, z) => at(x, y + 2.3, z);
    s.beam(top(0, 0, 0), top(0, h - 2.2, 0), .04, .04, IRON);
    s.beam(top(-.11, .25, 0), top(.11, .25, 0), .035, .035, IRON);
  },
  stone(s, at, h) { boulder(s, at, .75, h, .42, at(0, 0, 0)[0]); box(s, at, 0, h * .45, .3, .5, .36, .1, BRONZE); },
  statue(s, at, h) {
    box(s, at, 0, -.4, 0, 1.3, .65, 1.3, GRANITE);
    box(s, at, 0, .25, 0, .75, 1.35, .75, GRANITE);
    const up = (x, y, z) => at(x, y + 1.6, z), k = h / 2;
    tube(s, up, 0, 1.05 * k, .3 * k, .2 * k, 8, BRONZE);
    tube(s, up, 1.05 * k, 1.42 * k, .25 * k, .27 * k, 8, BRONZE);
    tube(s, up, 1.42 * k, 1.56 * k, .27 * k, .07 * k, 8, BRONZE);
    tube(s, up, 1.58 * k, 1.72 * k, .07 * k, .12 * k, 8, BRONZE);
    tube(s, up, 1.72 * k, 1.86 * k, .12 * k, .02, 8, BRONZE);
  },
  mast(s, at, h) {
    const wide = max(.35, h * .042), slim = max(.2, h * .009), half = t => wide + (slim - wide) * min(1, t * 1.25), top = h * .92;
    girder(s, (u, v, t) => at(u * half(t), top * t - .5, v * half(t)), round(8 + h / 6), .07 + h * .002, .035 + h * .0009, h > 60 ? t => floor(t * 7) % 2 ? WHITE : RED : STEEL);
    s.beam(at(0, top, 0), at(0, h, 0), .1 + h * .002, .1 + h * .002, h > 60 ? RED : STEEL);
    box(s, at, 0, h, 0, .35, .35, .35, RED, 1);
    if (h < 15) return;
    for (let k = 0; k < 6; k++) { const a = k * TAU / 3 + (k > 2 ? .5 : 0), y = top * (k > 2 ? .84 : .95), r = half(y / top) + .35; box(s, at, cos(a) * r, y - 1, sin(a) * r, .32, 2, .2, WHITE); }
    for (const [a, y, r] of [[.6, .72, .55], [3.4, .66, .7], [5, .78, .45]]) { const q = half(y) + r * .6; box(s, at, cos(a) * q, top * y - r, sin(a) * q, r * 1.7, r * 1.7, r * 1.1, WHITE); }
  },
  lookout(s, at, h) {
    if (h >= 30) return spiral(s, at, h);
    const w = 1.6 + h * .035, deck = h - 2.7, levels = max(2, round(deck / 3.2)), half = t => w * (1.35 - .35 * t);
    girder(s, (u, v, t) => at(u * half(t), deck * t - .3, v * half(t)), levels, .26, .14, LARCH);
    for (let k = 0; k < levels; k++) { const e = k % 2 ? 1 : -1, y = deck / levels; s.beam(at(-e * w * .7, y * k, 0), at(e * w * .7, y * (k + 1), 0), .8, .12, DECK); if (k) box(s, at, 0, y * k - .1, 0, half(k / levels) * 2, .1, half(k / levels) * 2, DECK); }
    box(s, at, 0, deck - .1, 0, w * 2.5, .18, w * 2.5, DECK);
    for (let c = 0; c < 4; c++) {
      const [a, b] = [SQUARE[c], SQUARE[(c + 1) % 4]].map(q => q.map(v => v * w * 1.2));
      s.beam(at(a[0], deck, a[1]), at(a[0], h - .5, a[1]), .16, .16, LARCH);
      for (const y of [.45, 1.05]) s.beam(at(a[0], deck + y, a[1]), at(b[0], deck + y, b[1]), .09, .12, LARCH);
    }
    pyramid(s, at, h - .6, w * 1.6, 1.5, ROOF);
  },
  chimney(s, at, h) {
    const r = .5 + h * .022;
    for (let k = 0; k < 6; k++) tube(s, at, k ? h * k / 6 : -2, h * (k + 1) / 6, r * (1.25 - k * .07), r * (1.18 - k * .07), 12, h > 40 && k > 2 ? k % 2 ? RED : WHITE : h > 40 ? PLASTER : STEEL);
    tube(s, at, h, h, r * .83, 0, 12, IRON);
  },
  dome(s, at, h) {
    const r = h > 6 ? 3.6 : 2.4;
    tube(s, at, -3, h, r, r, 18, PLASTER);
    tube(s, at, h, h + .4, r * 1.05, r * 1.05, 18, STEEL);
    for (let k = 0; k < 5; k++) { const a = k / 10 * PI, b = (k + 1) / 10 * PI; tube(s, at, h + .4 + sin(a) * r, h + .4 + sin(b) * r, cos(a) * r, cos(b) * r, 18, DOME); }
    for (let k = 1; k < 5; k++) { const a = k / 10 * PI, b = (k + 1) / 10 * PI, p = (q, x) => at(x, h + .43 + sin(q) * r, cos(q) * r * 1.01); s.quad(p(a, -.45), p(a, .45), p(b, .45), p(b, -.45), IRON); }
  }
};
// A tower with a ramp winding up around it.
function spiral(s, at, h) {
  const r = h * .13, turns = h / 5.2, n = round(turns * 18), deck = h - 4;
  girder(s, (u, v, t) => at(u * r * .28, deck * t - .5, v * r * .28), round(h / 2.4), .2, .1, STEEL);
  for (let c = 0; c < 9; c++) { const a = c / 9 * TAU; s.beam(at(cos(a) * r, -1, sin(a) * r), at(cos(a) * r, h, sin(a) * r), .3, .3, LARCH); }
  const ring = (k, w, y = 0) => { const a = k / 18 * TAU; return at(cos(a) * w, deck * k / n + y, sin(a) * w); }, wide = r * .97, slim = r * .7;
  for (let k = 0; k < n; k++) {
    s.quad(ring(k, slim), ring(k + 1, slim), ring(k + 1, wide), ring(k, wide), DECK);
    s.quad(ring(k, wide, -.15), ring(k + 1, wide, -.15), ring(k + 1, slim, -.15), ring(k, slim, -.15), DECK);
    s.quad(ring(k, wide, -.15), ring(k, wide, .15), ring(k + 1, wide, .15), ring(k + 1, wide, -.15), LARCH);
    for (const w of [wide, slim]) s.beam(ring(k, w, 1.1), ring(k + 1, w, 1.1), .08, .1, LARCH);
    if (k % 2 === 0) s.beam(ring(k, slim * .4, -.1), ring(k, wide, -.1), .1, .14, STEEL);
  }
  for (const y of [deck, h]) { tube(s, at, y - .2, y, r * 1.08, r * 1.08, 18, LARCH); tube(s, at, y, y, r * 1.08, 0, 18, DECK); }
  tube(s, at, deck + .3, deck + 1.2, r * 1.06, r * 1.06, 18, LARCH);
}
const PLAIN = {
  iron(s, at, h) { box(s, at, 0, -8, 0, 3, 8.3, 3, STONE); s.beam(at(0, 0, 0), at(0, h, 0), 1, 1, IRON); s.beam(at(-h * .183, h * .77, 0), at(h * .183, h * .77, 0), 1, 1, IRON); },
  mast(s, at, h) { tube(s, at, -6, h * .6, h * .03, h * .013, 4, STEEL); tube(s, at, h * .6, h, h * .013, h * .006, 4, h > 60 ? RED : STEEL); box(s, at, 0, h, 0, 1, 1, 1, RED, 1); },
  lookout(s, at, h) { const w = h < 30 ? 1.6 + h * .035 : h * .115; tube(s, at, -5, h, w * 1.2, w, h < 30 ? 4 : 10, LARCH); if (h < 30) pyramid(s, at, h - .6, w * 1.6, 1.5, ROOF); }
};

// The run-up on its trestle, the hut at its top, and the matting of the landing slope.
function jump(s, line, terrain, o) {
  const [a, b, c] = line, L = hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], big = L > 60, w = big ? 2 : 1.3, drop = a[2] - b[2] - (big ? 2 : 1);
  const steep = tan(.63), flat = tan(.18), bend = max(.2, min(.85, (drop - flat * L) / (steep - flat) / L)), low = b[2] + (big ? 3 : 1.6), high = a[2] + 1.2;
  const at = (t, side, up) => {
    const x = a[0] + (b[0] - a[0]) * t, n = a[1] + (b[1] - a[1]) * t, k = (Math.sqrt(bend * bend + t * (1 - 2 * bend)) - bend) / (1 - 2 * bend + 1e-6), y = high * (1 - k) ** 2 + 2 * k * (1 - k) * (high - steep * bend * L) + low * k * k;
    return [x - dir[1] * side - o[0], max(y, terrain.height(x, n) + .5) + up - o[1], -(n + dir[0] * side) - o[2]];
  };
  const N = round(L / 4);
  for (let i = 0; i < N; i++) {
    const p = i / N, q = (i + 1) / N;
    s.quad(at(p, w, 0), at(p, -w, 0), at(q, -w, 0), at(q, w, 0), TRACK);
    s.quad(at(p, -w, -.5), at(p, w, -.5), at(q, w, -.5), at(q, -w, -.5), STEEL);
    for (const e of [-1, 1]) {
      s.beam(at(p, e * w, .25), at(q, e * w, .25), .14, 1.3, WHITE);
      s.beam(at(p, e * w * 1.25, 1.35), at(q, e * w * 1.25, 1.35), .07, .07, STEEL);
      const top = at(q, e * w, -.4), foot = terrain.height(top[0] + o[0], -top[2] - o[2]) - o[1] - 1;
      if (top[1] - foot > 1.8) s.beam([top[0], foot, top[2]], top, .22, .22, STEEL);
    }
  }
  const hut = (x, y, z) => { const q = at(0, x, 0); return [q[0] - dir[0] * (z + 2), q[1] + y, q[2] + dir[1] * (z + 2)]; }, size = big ? 5 : 3;
  s.beam(hut(0, size * .15, 0), hut(0, size * .15, size), size * 1.1, size, LARCH);
  s.beam(hut(0, size * .75, -.3), hut(0, size * .75, size + .3), size * 1.35, .3, ROOF);
  const run = hypot(c[0] - b[0], c[1] - b[1]), M = round(run / 5), edge = (i, side) => {
    const t = i / M, half = (big ? 4 + 9 * min(1, t * 1.6) : 2 + 5 * min(1, t * 1.6)) * side, x = b[0] + (c[0] - b[0]) * t - (c[1] - b[1]) / run * half, n = b[1] + (c[1] - b[1]) * t + (c[0] - b[0]) / run * half;
    return [x - o[0], terrain.height(x, n) + .16 - o[1], -n - o[2]];
  };
  for (let i = 0; i < M; i++) for (let k = -3; k < 3; k++) s.quad(edge(i, (k + 1) / 3), edge(i, k / 3), edge(i + 1, k / 3), edge(i + 1, (k + 1) / 3), MATTING);
}
// Rows of seats that rise away from the slope. Rays from the point the spectators look at cut the plan into a front and a back.
function stand(s, plan, [cx, cn], walk, terrain, o) {
  const cut = a => {
    const dx = sin(a), dn = cos(a), hits = [];
    plan.forEach(([bx, bn], i) => {
      const [ax, an] = plan[(i || plan.length) - 1], ux = bx - ax, un = bn - an, det = ux * dn - un * dx;
      if (Math.abs(det) < 1e-9) return;
      const t = ((cx - ax) * dn - (cn - an) * dx) / det, far = Math.abs(dx) > Math.abs(dn) ? (ax + ux * t - cx) / dx : (an + un * t - cn) / dn;
      if (t >= 0 && t <= 1 && far > 0) hits.push(far);
    });
    return hits.length > 1 ? [min(...hits), max(...hits)] : null;
  };
  // The widest gap between the corners is where the plan is open.
  const turns = plan.map(([x, n]) => Math.atan2(x - cx, n - cn)).sort((a, b) => a - b), gaps = turns.map((a, i) => (i ? a - turns[i - 1] : a - turns[turns.length - 1] + TAU)), open = gaps.indexOf(max(...gaps));
  const from = turns[open] + .004, whole = TAU - gaps[open] - .008, reach = hypot(plan[0][0] - cx, plan[0][1] - cn), N = max(4, round(whole * reach / 2.2)), rays = [];
  for (let i = 0; i <= N; i++) { const a = from + whole * i / N, hit = cut(a); if (hit) rays.push([a, ...hit]); }
  const place = ([a, r0, r1], t, y) => { const r = r0 + (r1 - r0) * t; return [cx + sin(a) * r - o[0], y, -(cn + cos(a) * r) - o[2]]; }, ground = ([a, r0, r1], t) => { const r = r0 + (r1 - r0) * t; return terrain.height(cx + sin(a) * r, cn + cos(a) * r) - o[1]; };
  const deep = rays.reduce((m, q) => max(m, q[2] - q[1]), 0), rows = walk ? 1 : max(3, round(deep / .95));
  // Every ray has its own first row, on the ground, and climbs half a metre with every metre it goes back.
  const low = rays.map(q => max(ground(q, 0), ground(q, .1)) + (walk ? 0 : .5)), high = rays.map((q, i) => walk ? max(ground(q, 0), ground(q, 1)) + 5.6 : max(low[i] + (q[2] - q[1]) * .5, ground(q, 1) + .4)), y = (i, k) => low[i] + (high[i] - low[i]) * (rows > 1 ? k / (rows - 1) : 1);
  for (let i = 1; i < rays.length; i++) {
    const a = rays[i - 1], b = rays[i], aisle = !walk && i % 6 === 3;
    for (let k = 0; k < rows; k++) {
      const p = k / rows, q = (k + 1) / rows, A = y(i - 1, k), B = y(i, k), under = k ? [y(i - 1, k - 1), y(i, k - 1)] : [ground(a, 0) - 1, ground(b, 0) - 1];
      s.quad(place(a, p, A), place(b, p, B), place(b, q, B), place(a, q, A), aisle ? CONCRETE.map(v => v * .8) : CONCRETE);
      s.quad(place(a, p, under[0]), place(b, p, under[1]), place(b, p, B), place(a, p, A), CONCRETE.map(v => v * .7));
      if (!walk && !aisle) s.beam(place(a, p + .55 / rows, A + .42), place(b, p + .55 / rows, B + .42), .38, .07, BENCH[floor(i / 6 + .5) % 2]);
    }
    const back = [ground(a, 1) - 1, ground(b, 1) - 1], A = y(i - 1, rows - 1), B = y(i, rows - 1);
    s.quad(place(b, 1, back[1]), place(a, 1, back[0]), place(a, 1, A), place(b, 1, B), CONCRETE.map(v => v * .85));
    for (const up of [.55, 1.1]) s.beam(place(a, 1, A + up), place(b, 1, B + up), .05, .05, STEEL);
    s.beam(place(a, 1, A), place(a, 1, A + 1.1), .06, .06, STEEL);
  }
  // The two ends are closed.
  for (const [i, e] of [[0, 1], [rays.length - 1, -1]]) for (let k = 0; k < rows; k++) {
    const q = rays[i], p = [place(q, k / rows, ground(q, k / rows) - 1), place(q, (k + 1) / rows, ground(q, (k + 1) / rows) - 1), place(q, (k + 1) / rows, y(i, k)), place(q, k / rows, y(i, k))];
    s.quad(...(e > 0 ? p : p.reverse()), CONCRETE.map(v => v * .85));
  }
}
// Painted crosses with little roofs, scattered under the trees.
function yard(s, line, terrain, o) {
  const inside = (x, n) => line.reduce((odd, [bx, bn], i) => { const [ax, an] = line[(i || line.length) - 1]; return an > n !== bn > n && x < (bx - ax) * (n - an) / (bn - an) + ax ? !odd : odd; }, false);
  const lo = [0, 1].map(i => min(...line.map(q => q[i]))), hi = [0, 1].map(i => max(...line.map(q => q[i]))), put = [];
  for (let k = 0; k < 900 && put.length < 52; k++) {
    const x = lo[0] + (hi[0] - lo[0]) * random(k, 11), n = lo[1] + (hi[1] - lo[1]) * random(k, 29);
    if (!inside(x, n) || put.some(q => hypot(q[0] - x, q[1] - n) < 3.2)) continue;
    put.push([x, n]);
    const h = 2 + 1.1 * random(k, 5), y = terrain.height(x, n), tint = PAINT[k % PAINT.length], turn = random(k, 3) * 1.2 - .6, at = (u, v, w) => [x + u * cos(turn) + w * sin(turn) - o[0], y + v - o[1], -n + w * cos(turn) - u * sin(turn) - o[2]];
    cross(s, at, h, .16, tint, [[.68, .5]]);
    s.beam(at(-h * .3, h * .8, .02), at(0, h * 1.08, .02), .24, .05, ROOF);
    s.beam(at(h * .3, h * .8, .02), at(0, h * 1.08, .02), .24, .05, ROOF);
  }
  return put;
}

// list: see marks() in pipeline/marks.py.
export function createLandmarks(scene, terrain, uniforms, buildings, list) {
  const pixel = {value: .001}, groups = new Map(), posts = new Map(), {size} = terrain, NARROW = {iron: 1, mast: .6, lookout: 0, dome: 3.6, shrine: .4, stone: .7, statue: .7, chimney: 1, cross: .3, double: .4};
  const post = (x, n, r) => { const key = `${floor(x / KEY)}_${floor(n / KEY)}`; if (!posts.has(key)) posts.set(key, []); posts.get(key).push([x, n, r]); };
  for (const m of list) {
    const l = m.l?.map(q => q.map(v => v / 10)), p = (m.p || m.l[0]).map(v => v / 10), i = floor(p[0] / size), j = floor(p[1] / size), alone = Boolean(PLAIN[m.k] || l || m.k === 'chimney' || m.k === 'dome');
    const key = alone ? groups.size : `${i}_${j}`;
    if (!groups.has(key)) groups.set(key, {i, j, alone, list: [], origin: [p[0], p[2], -p[1]], parts: null});
    groups.get(key).list.push({k: m.k, p, l, walk: m.walk, eye: m.c?.map(v => v / 10), turn: (m.t || 0) / 1000});
    if (NARROW[m.k]) post(p[0], p[1], NARROW[m.k]);
  }
  function add(s, shift, moving) {
    const g = s.done();
    if (moving) {
      const n = g.attributes.position.count, ahead = new Float32Array(n * 3).map((_, i) => i % 3 === 2 ? 1 : 0);
      g.setAttribute('spot', new T.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('ahead', new T.BufferAttribute(ahead, 3));
    }
    const mesh = new T.Mesh(g, solidMaterial(uniforms, shift, moving));
    mesh.material.side = T.DoubleSide;          // roofs are seen from below too
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  }
  function build(group) {
    const near = new Solid(), far = new Solid(), o = group.origin, shift = {value: new T.Vector3()};
    for (const {k, p, l, turn, eye, walk} of group.list) {
      if (k === 'jump') { jump(near, l, terrain, o); continue; }
      if (k === 'stand') { stand(near, l, eye, walk, terrain, o); continue; }
      if (k === 'yard') { for (const [x, n] of yard(near, l, terrain, o)) post(x, n, .25); continue; }
      const c = cos(turn), s = sin(turn), at = (x, y, z) => [p[0] - o[0] + x * c + z * s, p[2] - o[1] + y, -p[1] - o[2] + z * c - x * s];
      // The dome of an observatory stands on its roof.
      const tall = k === 'dome' ? max(p[3], buildings.roof(p[0], p[1]) - p[2] + 1.2) : p[3];
      SHAPE[k](near, at, tall);
      PLAIN[k]?.(far, at, tall);
    }
    const {k, p} = group.list[0];
    // From afar the cross on Giewont is a little larger than life, or nobody would see it.
    group.parts = {shift, near: add(near, shift), far: far.empty ? null : add(far, shift, k === 'iron' && {pixel, least: {value: .3}}), change: group.alone && PLAIN[k] ? 250 + p[3] * 9 : 0};
  }

  return {
    update(height, fov, eye) {
      pixel.value = 2 * tan(fov * PI / 360) / height;
      let one = true;
      for (const g of groups.values()) {
        const [x, y, z] = g.origin, away = hypot(x - eye.x, y - eye.y, z - eye.z), reach = g.alone ? FAR : SMALL + size;
        // Jumps and small things follow the ground, so they wait for its fine shape.
        if (!g.parts && one && away < reach && (g.alone && !g.list[0].l || terrain.fine(g.i, g.j))) { build(g); one = false; }
        if (!g.parts) continue;
        const {near, far, shift, change} = g.parts, close = !far || away < change;
        near.visible = away < reach && close;
        if (far) far.visible = away < reach && !close;
        shift.value.set(x - eye.x, y - eye.y, z - eye.z);
      }
    },
    // Move a point out of whatever stands there.
    push(p, gap) {
      for (const [x, n, r] of posts.get(`${floor(p.x / KEY)}_${floor(p.n / KEY)}`) || []) {
        const dx = p.x - x, dn = p.n - n, d = hypot(dx, dn) || .01;
        if (d < r + gap) { p.x = x + dx / d * (r + gap); p.n = n + dn / d * (r + gap); }
      }
      return p;
    }
  };
}
