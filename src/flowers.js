// Flowers of the Tatras: every species in its own months, height and kind of ground.
import * as T from 'three';
import {createPatches, material, random} from './patches.js';

const {sin, cos, PI, hypot} = Math, TAU = PI * 2;

// Collects coloured triangles; sizes in metres.
class Shape {
  position = []; normal = []; tint = [];
  tri(a, b, c, colours, n) {
    const [ca, cb, cc] = Array.isArray(colours) ? colours : [colours, colours, colours];
    if (!n) {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = hypot(...n) || 1;
      n = n.map(v => v / l);
    }
    for (const [p, h] of [[a, ca], [b, cb], [c, cc]]) { this.position.push(...p); this.normal.push(...n); const q = new T.Color(h); this.tint.push(q.r, q.g, q.b); }
  }
  // A petal or a leaf from `at`, pointing away at angle a and lifted by `lift` radians; it widens, then narrows.
  petal(at, a, length, width, lift, inner, outer = inner, curl = 0) {
    const go = (s, l) => { const r = cos(l) * s; return [at[0] + sin(a) * r, at[1] + sin(l) * s, at[2] + cos(a) * r]; };
    const mid = go(length * .58, lift), end = go(length, lift - curl), x = cos(a) * width / 2, z = -sin(a) * width / 2, cup = width * .16;
    const left = [mid[0] - x, mid[1] + cup, mid[2] - z], right = [mid[0] + x, mid[1] + cup, mid[2] + z];
    this.tri(at, right, left, [inner, outer, outer]);
    this.tri(left, right, end, outer);
  }
  // A larger leaf with a rounded outline, arching over.
  blade(at, a, length, width, lift, dark, light, curl = .6) {
    let p = at, before = null;
    for (const [t, w] of [[.12, .35], [.32, .85], [.55, 1], [.8, .62], [1, 0]]) {
      const l = lift - curl * t, step = length * (before ? t - before.t : t), r = cos(l) * step;
      p = [p[0] + sin(a) * r, p[1] + sin(l) * step, p[2] + cos(a) * r];
      const x = cos(a) * width / 2 * w, z = -sin(a) * width / 2 * w, now = {t, m: p, l: [p[0] - x, p[1] + w * width * .12, p[2] - z], r: [p[0] + x, p[1] + w * width * .12, p[2] + z]};
      if (!before) { this.tri(at, now.m, now.l, [dark, dark, light]); this.tri(at, now.r, now.m, [dark, light, dark]); }
      else if (w) for (const e of ['l', 'r']) { this.tri(before.m, now.m, before[e], [dark, dark, light]); this.tri(now.m, now[e], before[e], [dark, light, light]); }
      else for (const e of ['l', 'r']) this.tri(before.m, now.m, before[e], [dark, light, light]);
      before = now;
    }
  }
  leaves(at, count, length, width, lift, turn, curl) { for (let i = 0; i < count; i++) this.blade(at, turn + i / count * TAU, length, width, lift, DARK, GREEN, curl); }
  ring(at, count, length, width, lift, inner, outer, {turn = 0, curl = 0} = {}) { for (let i = 0; i < count; i++) this.petal(at, turn + i / count * TAU, length, width, lift, inner, outer, curl); }
  stem(a, b, r, colour) {
    for (let i = 0; i < 3; i++) {
      const p = [i, i + 1].map(k => [sin(k / 3 * TAU) * r, 0, cos(k / 3 * TAU) * r]), at = (o, k) => o.map((v, m) => v + p[k][m]);
      this.tri(at(a, 0), at(a, 1), at(b, 0), colour);
      this.tri(at(a, 1), at(b, 1), at(b, 0), colour);
    }
  }
  // A bell or a trumpet: a cone from `at` along `dir` ending in pointed lobes.
  bell(at, dir, length, r0, r1, inner, outer, lobes = 5) {
    const l = hypot(...dir), d = dir.map(v => v / l), u = Math.abs(d[1]) > .9 ? [1, 0, 0] : [d[2] / hypot(d[0], d[2]), 0, -d[0] / hypot(d[0], d[2])];
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const p = (a, r, s) => at.map((v, i) => v + (u[i] * sin(a) + w[i] * cos(a)) * r + d[i] * s);
    for (let i = 0; i < lobes; i++) {
      const a = i / lobes * TAU, b = (i + 1) / lobes * TAU;
      this.tri(p(a, r0, 0), p(b, r0, 0), p(a, r1, length), [inner, inner, outer]);
      this.tri(p(b, r0, 0), p(b, r1, length), p(a, r1, length), [inner, outer, outer]);
      this.tri(p(a, r1, length), p(b, r1, length), p((a + b) / 2, r1 * 1.55, length * 1.22), outer);
    }
  }
  dome(at, r, colour, flat = .6) {
    for (let i = 0; i < 6; i++) { const [a, b] = [i / 6 * TAU, (i + 1) / 6 * TAU]; this.tri([at[0] + sin(a) * r, at[1], at[2] + cos(a) * r], [at[0] + sin(b) * r, at[1], at[2] + cos(b) * r], [at[0], at[1] + r * flat, at[2]], colour); }
  }
  // Several stalks side by side.
  clump(count, spread, grow) { for (let i = 0; i < count; i++) { const a = i * 2.4, r = spread * Math.sqrt(i / count); grow([sin(a) * r, 0, cos(a) * r], .82 + .36 * random(i, count), a, i); } }
  done() {
    const g = new T.BufferGeometry();
    for (const name of ['position', 'normal', 'tint']) g.setAttribute(name, new T.Float32BufferAttribute(this[name], 3));
    return g;
  }
}
const shift = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
const GREEN = '#4c7330', DARK = '#2f5423', PALE = '#7f9b5c';

// months: when it blooms; at: where, from {height, grass, wood, stony, wet}; drift: size of its patches (m) and how much of the ground they take.
export const FLOWERS = {
  crocus: {months: [3, 4, 5], drift: [26, .5], gap: .55,
    at: e => e.grass && e.height > 820 && e.height < 1650, spot: '#8f63c9',
    draw: s => s.clump(6, .17, (p, k, a) => {
      const top = shift(p, sin(a) * .008, .062 * k, cos(a) * .008);
      s.stem(p, top, .0022, '#d9d3e6');
      s.ring(top, 3, .048 * k, .026, 1.12, '#d8c7ee', '#7d4fc0', {turn: a});
      s.ring(top, 3, .046 * k, .024, 1.0, '#e2d5f2', '#9a70d2', {turn: a + PI / 3});
      s.stem(top, shift(top, 0, .03 * k, 0), .0032, '#f08a10');
      for (let i = 0; i < 3; i++) s.petal(p, a + i * 2.1, .1, .005, 1.05, GREEN, GREEN, .5);
    })},
  pasque: {months: [5, 6], drift: [19, .33], gap: .95,
    at: e => e.grass && e.height > 1450 && e.height < 2200, spot: '#f1efe6',
    draw: s => s.clump(3, .13, (p, k, a) => {
      const top = shift(p, .01, .17 * k, 0);
      s.stem(p, top, .003, '#8c8a62');
      s.ring(top, 6, .034, .024, .45, '#f6f3e2', '#ffffff', {turn: a, curl: -.2});
      s.dome(shift(top, 0, .003, 0), .009, '#e3b51d', 1);
      s.ring(shift(p, 0, .09 * k, 0), 5, .05, .013, .5, DARK, GREEN, {turn: a});
      s.ring(p, 5, .09, .022, .55, DARK, GREEN, {turn: a + 1, curl: .5});
    })},
  gentian: {months: [5, 6, 7], drift: [13, .3], gap: .8,
    at: e => (e.grass || e.stony) && e.height > 1000 && e.height < 2200, spot: '#1c3fd0',
    draw: s => s.clump(7, .09, (p, k, a) => {
      const top = shift(p, 0, .05 * k, 0);
      s.stem(p, shift(p, 0, .025, 0), .002, DARK);
      s.bell(shift(p, 0, .022, 0), [0, 1, 0], .03 * k, .0025, .005, '#26379a', '#1b36c4');
      s.ring(top, 5, .017, .013, .12, '#f4f6ff', '#1e45e0', {turn: a});
      s.ring(p, 4, .028, .011, .3, DARK, GREEN, {turn: a});
    })},
  globe: {months: [5, 6, 7], drift: [15, .42], gap: .9,
    at: e => e.grass && e.wet && e.height > 850 && e.height < 1900, spot: '#f4c611',
    draw: s => s.clump(3, .14, (p, k, a) => {
      const top = shift(p, sin(a) * .03, .4 * k, cos(a) * .03);
      s.stem(p, top, .0034, GREEN);
      for (const [lift, l, w] of [[.1, .024, .024], [.65, .03, .026], [1.15, .031, .022]]) s.ring(top, 6, l, w, lift, '#d9a400', '#ffd21e', {turn: a + lift, curl: -1.1});
      s.leaves(shift(p, 0, .2 * k, 0), 4, .08, .03, .5, a, .8);
      s.leaves(p, 5, .17, .055, 1, a, 1.3);
    })},
  leopard: {months: [6, 7, 8], drift: [17, .33], gap: 1,
    at: e => (e.grass || e.stony || e.wood && e.wet) && e.height > 1100 && e.height < 2000 && (e.wet || e.stony), spot: '#f7c51c',
    draw: s => s.clump(4, .18, (p, k, a) => {
      const top = shift(p, sin(a) * .05, .5 * k, cos(a) * .05);
      s.stem(p, top, .0036, GREEN);
      s.ring(top, 17, .031, .0075, .12, '#e7a905', '#ffd42b', {turn: a});
      s.dome(top, .0115, '#b9760a');
      for (let i = 0; i < 4; i++) s.blade(shift(p, sin(a) * .05 * (.16 + .18 * i), (.08 + .09 * i) * k, cos(a) * .05 * (.16 + .18 * i)), a + i * 2.2, .13 - .02 * i, .05, .7, DARK, GREEN, 1);
    })},
  bellflower: {months: [6, 7, 8], drift: [15, .34], gap: .9,
    at: e => (e.grass || e.stony) && e.height > 1500 && e.height < 2400, spot: '#7f7fe0',
    draw: s => s.clump(3, .09, (p, k, a) => {
      const top = shift(p, 0, .12 * k, 0);
      s.stem(p, top, .0022, PALE);
      for (let i = 0; i < 4; i++) {
        const b = a + i * 1.9, from = shift(p, 0, (.055 + .02 * i) * k, 0), end = shift(from, sin(b) * .028, .016, cos(b) * .028);
        s.stem(from, end, .0014, PALE);
        s.bell(end, [sin(b) * .5, -.8, cos(b) * .5], .021, .0045, .0105, '#8e8fe8', '#6a68d4');
      }
      s.ring(p, 6, .055, .009, .4, GREEN, PALE, {turn: a});
    })},
  fireweed: {months: [7, 8], drift: [22, .24], gap: .95,
    at: e => (e.grass || e.wood && e.open) && e.height > 750 && e.height < 1650, spot: '#d0408f',
    draw: s => s.clump(4, .22, (p, k, a) => {
      const lean = [sin(a) * .1, cos(a) * .1], on = t => shift(p, lean[0] * t, 1.05 * k * t, lean[1] * t);
      s.stem(p, on(.6), .0036, '#6a5636');
      s.stem(on(.6), on(.97), .0022, '#8a3f58');
      for (let i = 0; i < 20; i++) {
        const t = .56 + i * .0195, b = i * 2.4, c = on(t), out = .05 * (1.25 - t), end = shift(c, sin(b) * out, .012, cos(b) * out);
        if (i < 15) s.ring(end, 4, .018 * (1.35 - t * .5), .015, .35, '#e58abf', '#c8308a', {turn: b});
        else s.petal(c, b, .022, .006, .8, '#a02868', '#8a2058');
      }
      for (let i = 0; i < 16; i++) s.blade(on(.08 + i * .028), i * 2.4 + a, .14, .02, .55, DARK, GREEN, .9);
    })},
  edelweiss: {months: [7, 8, 9], drift: [11, .16], gap: 1.1,
    at: e => e.stony && e.height > 1450 && e.height < 2100, spot: '#ece9dc',
    draw: s => s.clump(4, .08, (p, k, a) => {
      const top = shift(p, 0, .1 * k, 0);
      s.stem(p, top, .0025, '#a9ad90');
      for (let i = 0; i < 9; i++) s.petal(top, a + i / 9 * TAU, i % 2 ? .03 : .021, .0085, .14, '#e7e4d2', '#fbfaf2', .2);
      for (let i = 0; i < 6; i++) s.dome(shift(top, sin(i) * .006 * (i > 0), .002, cos(i) * .006 * (i > 0)), .0038, '#cdb75a', 1);
      s.ring(p, 5, .04, .007, .6, '#8b9670', '#a3ab88', {turn: a});
    })},
  thistle: {months: [7, 8, 9, 10], drift: [16, .2], gap: 1.3,
    at: e => e.grass && e.height > 850 && e.height < 1750, spot: '#ddd8c6',
    draw: s => {
      for (const [r, c, l] of [[.052, '#f2efe4', .2], [.045, '#dcd7c6', .42]]) s.ring([0, .022, 0], 22, r, .0062, l, '#b9ac8c', c, {turn: r * 90});
      s.dome([0, .024, 0], .023, '#8f7a55', .45);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU, at = [0, .012, 0];
        s.blade(at, a, .14, .034, .3, DARK, '#5d7f45', .45);
        for (const e of [-1, 1]) for (const t of [.05, .08, .105]) s.petal([sin(a) * t, .02, cos(a) * t], a + e * 1.1, .026, .009, .3, DARK, '#6b8a50');
      }
    }},
  willow: {months: [8, 9, 10], drift: [18, .36], gap: 1,
    at: e => (e.grass || e.wood) && e.height > 850 && e.height < 1700, spot: '#3346c4',
    draw: s => s.clump(4, .1, (p, k, a) => {
      const on = t => shift(p, sin(a) * .22 * t * t, .42 * k * t * (1.15 - .15 * t), cos(a) * .22 * t * t);
      for (let i = 0; i < 5; i++) s.stem(on(i / 5), on((i + 1) / 5), .0026, '#5a5a36');
      for (let i = 2; i < 11; i++) {
        const c = on(i / 11);
        for (const e of [0, PI]) s.blade(c, a + PI / 2 + e, .07, .022, .5, DARK, GREEN, .7);
        if (i > 5) s.bell(shift(c, 0, .004, 0), [sin(a + i * 2) * .5, 1, cos(a + i * 2) * .5], .032, .003, .0085, '#5a6cd8', '#2436b8');
      }
    })},
  butterbur: {months: [3, 4, 5], drift: [18, .3], gap: .9,
    at: e => e.wood && e.wet && e.height > 850 && e.height < 1450, spot: '#ece9d8',
    draw: s => s.clump(4, .16, (p, k, a) => {
      const on = t => shift(p, 0, .2 * k * t, 0);
      s.stem(p, on(.9), .0065, '#a9b97e');
      for (let i = 0; i < 26; i++) { const t = .5 + i * .02, b = i * 2.4, c = on(t), r = .034 * (1.35 - t), end = shift(c, sin(b) * r, .008, cos(b) * r); s.dome(end, .0085, '#ece9d8', 1.3); s.ring(shift(end, 0, .008, 0), 4, .009, .004, .7, '#ffffff', '#f6f4e8', {turn: b}); }
      for (let i = 0; i < 6; i++) s.petal(on(.06 + i * .07), a + i * 2.4, .05, .016, .95, '#8ba65e', '#b7c48c', .3);
      s.blade(p, a, .13, .1, .7, DARK, '#6f9150', 1);
    })},
  marigold: {months: [4, 5, 6], drift: [12, .42], gap: .7,
    at: e => e.wet && (e.grass || e.wood) && e.height > 800 && e.height < 1850, spot: '#f7c80c',
    draw: s => s.clump(4, .12, (p, k, a) => {
      const top = shift(p, sin(a) * .05, .17 * k, cos(a) * .05);
      s.stem(p, top, .0034, GREEN);
      s.ring(top, 5, .021, .019, .35, '#e8a800', '#ffd30f', {turn: a, curl: -.3});
      s.dome(shift(top, 0, .003, 0), .0065, '#d99a00', .8);
      s.leaves(p, 4, .12, .085, .8, a, 1.1);
    })},
  auricula: {months: [4, 5, 6], drift: [11, .24], gap: .9,
    at: e => e.stony && e.height > 1080 && e.height < 2000, spot: '#f6d73a',
    draw: s => s.clump(2, .09, (p, k, a) => {
      const top = shift(p, 0, .1 * k, 0);
      s.stem(p, top, .0028, PALE);
      for (let i = 0; i < 7; i++) { const b = a + i * TAU / 6, r = i ? .019 : 0, c = shift(top, sin(b) * r, .014 - r * .4, cos(b) * r); s.stem(top, c, .0012, PALE); s.ring(c, 5, .0115, .0105, .35, '#fff3b0', '#f7d21f', {turn: b}); }
      for (let i = 0; i < 7; i++) s.blade(p, a + i * TAU / 7, .07, .03, .55, '#7d9668', '#a8bb90', .5);
    })},
  saxifrage: {months: [4, 5, 6, 7], drift: [9, .22], gap: .8,
    at: e => e.stony && e.height > 1500 && e.height < 2250, spot: '#f3efe6',
    draw: s => {
      for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .065 * Math.sqrt(i / 16), c = [sin(a) * r, .018 * (1 - r * 9) + .004, cos(a) * r]; s.dome([c[0], 0, c[2]], .024, i % 3 ? '#4e7a34' : '#7d6a3a', 1.1); s.ring(c, 5, .013, .006, .8, DARK, '#79a04e', {turn: a}); }
      for (let i = 0; i < 9; i++) { const a = i * 2.4 + 1, r = .055 * Math.sqrt(i / 9), p = [sin(a) * r, .015, cos(a) * r], top = shift(p, 0, .035 + .012 * random(i, 3), 0); s.stem(p, top, .001, '#8a6a48'); s.ring(top, 5, .0085, .0068, .3, '#e9e6b0', '#fffdf6', {turn: a}); s.dome(top, .002, '#d8c94a', 1); }
    }},
  avens: {months: [5, 6, 7, 8], drift: [16, .3], gap: .85,
    at: e => e.grass && e.height > 1490 && e.height < 2100, spot: '#f5c81a',
    draw: s => s.clump(3, .1, (p, k, a) => {
      const top = shift(p, sin(a) * .015, .13 * k, cos(a) * .015);
      s.stem(p, top, .0022, '#7a6a3c');
      s.ring(top, 6, .019, .017, .3, '#e0a400', '#ffd522', {turn: a});
      s.dome(shift(top, 0, .002, 0), .0055, '#d8b23a', .9);
      for (let i = 0; i < 4; i++) { const b = a + i * TAU / 4 + .5, on = t => shift(p, sin(b) * .08 * t, .035 * sin(t * 2.2), cos(b) * .08 * t); s.blade(on(.75), b, .05, .042, .25, DARK, GREEN, .5); for (const t of [.25, .45, .62]) for (const e of [-1, 1]) s.petal(on(t), b + e * 1.3, .016, .011, .3, DARK, GREEN); }
    })},
  dryas: {months: [6, 7], drift: [12, .3], gap: .65,
    at: e => e.stony && e.height > 1370 && e.height < 2060, spot: '#f7f5ea',
    draw: s => {
      for (let i = 0; i < 30; i++) { const a = i * 2.4, r = .15 * Math.sqrt(i / 30); s.blade([sin(a) * r, .006 + .008 * random(i, 2), cos(a) * r], a + random(i, 5) * 2, .034, .014, .3, '#24451c', '#48703a', .5); }
      for (let i = 0; i < 4; i++) { const a = i * 2.4 + .7, r = .045 + .028 * i, p = [sin(a) * r, .008, cos(a) * r], top = shift(p, 0, .06 + .015 * random(i, 8), 0); s.stem(p, top, .0014, '#7d5a48'); s.ring(top, 8, .018, .0125, .28, '#f4f0d8', '#ffffff', {turn: a}); s.dome(shift(top, 0, .002, 0), .0056, '#e6b923', .8); }
    }},
  glacialis: {months: [6, 7, 8], drift: [13, .24], gap: .9,
    at: e => e.stony && e.height > 1880, spot: '#f3e4e2',
    draw: s => s.clump(4, .06, (p, k, a) => {
      const top = shift(p, sin(a) * .015, .07 * k, cos(a) * .015);
      s.stem(p, top, .0022, '#8a5a50');
      s.ring(top, 5, .017, .016, .38, '#fbf6ee', a % 2 > 1 ? '#ffffff' : '#ecc6c4', {turn: a});
      s.dome(shift(top, 0, .002, 0), .0055, '#e8b81c', .9);
      for (let i = 0; i < 4; i++) for (const e of [-.45, 0, .45]) s.petal(shift(p, 0, .006, 0), a + i * 1.6 + e, .034, .009, .35, '#34532a', '#56774a', .2);
    })},
  anemone: {months: [6, 7, 8], drift: [15, .28], gap: .95,
    at: e => e.grass && e.height > 1540 && e.height < 2040, spot: '#f8f6ee',
    draw: s => s.clump(2, .12, (p, k, a) => {
      const top = shift(p, 0, .24 * k, 0);
      s.stem(p, top, .003, '#8c9a62');
      s.ring(top, 7, .045, .013, .2, DARK, GREEN, {turn: a, curl: .3});
      for (let i = 0; i < 5; i++) { const b = a + i * TAU / 5, c = shift(top, sin(b) * .032, .05, cos(b) * .032); s.stem(top, c, .0014, '#8c9a62'); s.ring(c, 6, .0165, .0125, .35, '#f6f3e6', '#ffffff', {turn: b}); s.dome(shift(c, 0, .002, 0), .0048, '#d9c22e', .9); }
      for (let i = 0; i < 3; i++) for (const e of [-.5, 0, .5]) s.blade(shift(p, 0, .005, 0), a + i * 2.1 + e, .12, .024, .8, DARK, GREEN, .9);
    })},
  lily: {months: [6, 7, 8], drift: [20, .12], gap: 1.4,
    at: e => (e.grass || e.wood && e.open) && e.height > 810 && e.height < 1690, spot: '#c8669a',
    draw: s => {
      const on = t => [.03 * t * t, .85 * t, 0];
      s.stem(on(0), on(.55), .0042, GREEN);
      s.stem(on(.55), on(1), .003, '#6d5a4c');
      for (const [t, count, l] of [[.36, 8, .15], [.54, 6, .11]]) for (let i = 0; i < count; i++) s.blade(on(t), i / count * TAU + t * 5, l, .036, .3, DARK, GREEN, .7);
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4, from = on(.66 + i * .066), end = shift(from, sin(a) * .065, .012, cos(a) * .065), low = shift(end, 0, -.028, 0);
        s.stem(from, end, .0014, '#6d5a4c');
        s.stem(end, low, .0012, '#b06a86');
        // Petals rolled up into a turban, stamens hanging out below.
        for (let q = 0; q < 6; q++) { const b = q / 6 * TAU, out = shift(low, sin(b) * .017, .004, cos(b) * .017); s.petal(low, b, .02, .012, .25, '#e6b4cc', '#cf74a2'); s.petal(out, b, .024, .012, 1.9, '#c55c92', '#e19cbe', -.5); s.stem(low, shift(low, sin(b) * .012, -.02, cos(b) * .012), .0007, '#c9a0b0'); s.dome(shift(low, sin(b) * .012, -.022, cos(b) * .012), .0024, '#a8431f', 1); }
      }
    }},
  monkshood: {months: [6, 7, 8], drift: [15, .28], gap: 1,
    at: e => (e.grass || e.wood) && e.wet && e.height > 1140 && e.height < 1950, spot: '#3a3aa8',
    draw: s => s.clump(3, .16, (p, k, a) => {
      const on = t => shift(p, sin(a) * .05 * t, .95 * k * t, cos(a) * .05 * t);
      s.stem(p, on(.98), .004, '#4d6a38');
      for (let i = 0; i < 18; i++) {
        const t = .6 + i * .021, b = i * 2.4, r = .03 * (1.5 - t), c = shift(on(t), sin(b) * r, .008, cos(b) * r), z = 1.5 - t * .75;
        // The hood stands over two pairs of petals.
        s.stem(on(t), c, .0012, '#4d6a38');
        s.bell(shift(c, 0, .024 * z, 0), [sin(b) * .75, -1, cos(b) * .75], .019 * z, .005 * z, .0095 * z, '#2b2a86', '#4746bd', 5);
        for (const e of [-1, 1]) { s.petal(c, b + e * .9, .017 * z, .013 * z, .35, '#5553c8', '#3a39a6'); s.petal(c, b + e * .35, .015 * z, .008 * z, -.6, '#4543b4', '#2f2e90'); }
      }
      for (let i = 0; i < 7; i++) for (const e of [-.55, -.2, .2, .55]) s.blade(on(.12 + i * .065), a + i * 2.4 + e, .13 - .008 * i, .02, .4, DARK, GREEN, .8);
    })},
  rhodiola: {months: [6, 7, 8], drift: [10, .26], gap: 1,
    at: e => e.stony && e.height > 1450 && e.height < 2100, spot: '#cdb236',
    draw: s => s.clump(9, .08, (p, k, a) => {
      const on = t => shift(p, sin(a) * .06 * t, .17 * k * t, cos(a) * .06 * t);
      s.stem(p, on(1), .0032, '#8fa27c');
      for (let i = 0; i < 16; i++) s.petal(on(.1 + i * .054), a + i * 2.4, .026, .0115, .55, '#6f9474', '#93b08c', .2);
      for (let i = 0; i < 9; i++) { const b = i * 2.4, r = .0045 * Math.sqrt(i); s.ring(shift(on(1), sin(b) * r, .004, cos(b) * r), 4, .008, .0036, .8, '#b98a2a', i % 3 ? '#e4cf4a' : '#c8713a', {turn: b}); }
    })},
  foxglove: {months: [6, 7], drift: [17, .2], gap: 1.1,
    at: e => (e.grass || e.wood && e.open) && e.height > 850 && e.height < 1580, spot: '#ead98a',
    draw: s => s.clump(2, .14, (p, k, a) => {
      const on = t => shift(p, sin(a) * .06 * t * t, .72 * k * t, cos(a) * .06 * t * t);
      s.stem(p, on(1), .0036, GREEN);
      // All flowers look to the brighter side.
      for (let i = 0; i < 12; i++) { const t = .52 + i * .038, b = a + (i % 2 ? .5 : -.5) + random(i, 4) * .3, z = 1.35 - t * .7; s.bell(on(t), [sin(b), -.45, cos(b)], .036 * z, .0055 * z, .0115 * z, '#cdb257', '#f0e2a0', 5); }
      for (let i = 0; i < 9; i++) s.blade(on(.05 + i * .052), a + i * 2.4, .16 - .008 * i, .036, .6, DARK, GREEN, .9);
    })},
  scurvygrass: {months: [6, 7, 8, 9], drift: [8, .2], gap: .8,
    at: e => e.stony && e.wet && e.height > 1595, spot: '#f4f4ee',
    draw: s => s.clump(7, .07, (p, k, a) => {
      const top = shift(p, sin(a) * .02, .065 * k, cos(a) * .02);
      s.stem(p, top, .0014, '#6f8f4a');
      for (let i = 0; i < 6; i++) { const b = i * 2.4, r = .0055 * Math.sqrt(i); s.ring(shift(top, sin(b) * r, -r * .3, cos(b) * r), 4, .0062, .0052, .3, '#f0efc8', '#ffffff', {turn: b}); }
      s.ring(p, 5, .026, .016, .5, '#2f5a22', '#5c8a3a', {turn: a});
    })},
  houseleek: {months: [7, 8], drift: [9, .2], gap: .9,
    at: e => e.stony && e.height > 1520 && e.height < 2110, spot: '#b8507e',
    draw: s => {
      s.clump(5, .075, (p, k, a, i) => {
        for (const [count, l, lift, tip] of [[9, .024, .3, '#8f5a44'], [8, .02, .7, '#7f9a4c'], [5, .014, 1.1, '#9ab563']]) s.ring(shift(p, 0, .003, 0), count, l * k, .011 * k, lift, '#5f8a3a', tip, {turn: a + lift * 3, curl: -.3});
        if (i > 1) return;
        const top = shift(p, 0, .09 * k, 0);
        s.stem(p, top, .0038, '#9a5a50');
        for (let q = 0; q < 12; q++) s.petal(shift(p, 0, (.012 + q * .006) * k, 0), q * 2.4, .013, .006, .9, '#7d8a48', '#a2604c', .2);
        for (const [x, z] of [[0, 0], [.018, .006], [-.013, .015], [-.007, -.018]]) { const c = shift(top, x, .008, z); s.stem(top, c, .002, '#9a5a50'); s.ring(c, 13, .0145, .0036, .15, '#d98ab0', '#b03c74'); s.dome(c, .0036, '#7a3a56', 1); }
      });
    }},
  punctata: {months: [7, 8], drift: [15, .22], gap: 1.1,
    at: e => e.grass && e.height > 1520 && e.height < 2040, spot: '#e8dc7a',
    draw: s => s.clump(2, .12, (p, k, a) => {
      const on = t => shift(p, 0, .38 * k * t, 0);
      s.stem(p, on(1), .0052, '#7d8a50');
      for (let i = 0; i < 5; i++) for (const e of [0, PI]) s.blade(on(.06 + i * .17), a + i * PI / 2 + e, .13 - .014 * i, .055 - .005 * i, .65, DARK, '#6f9148', .8);
      for (const [t, count] of [[.76, 3], [1, 5]]) for (let i = 0; i < count; i++) {
        const b = a + i / count * TAU + t, c = shift(on(t), sin(b) * .008, .004, cos(b) * .008), d = [sin(b) * .55, 1, cos(b) * .55], l = hypot(...d);
        s.bell(c, d, .034, .0042, .0088, '#a9a24a', '#efe48c', 6);
        for (let q = 0; q < 6; q++) { const g = q * 2.4, r = .0078, at = .012 + q * .0042; s.dome(c.map((v, m) => v + d[m] / l * at + [sin(g) * r, 0, cos(g) * r][m]), .0011, '#3d2a3c', 1); }
      }
    })},
  rush: {months: [7, 8, 9, 10], drift: [28, .46], gap: .5,
    at: e => e.grass && e.height > 1640 && e.height < 2150, spot: '#8f4a2a',
    draw: s => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .05 * Math.sqrt(i / 26), at = [sin(a) * r, 0, cos(a) * r]; s.blade(at, a + random(i, 6), .15 + .08 * random(i, 9), .0045, 1.35 - .3 * random(i, 2), i % 4 ? '#7a4a26' : '#6b7a38', i % 3 ? '#a8502a' : '#c07a3a', .35); } }}
};

const vertex = `
  attribute vec3 tint; uniform float wind; varying vec3 vWorld, vNormal, vTint; varying float vLit;
  void main(){
    float snow = smoothstep(snowLine - 40., snowLine + 40., slot.y), size = slot.w * presence() * (1. - snow);
    vec3 p = turned(position); p.y -= dot(p.xz, look.yz);
    vWorld = slot.xyz + p * size;
    vWorld.xz += position.y * position.y * .16 * wind * vec2(sin(time * 2.3 + slot.x * .35 + position.x * 5.) + .4 * wind, cos(time * 1.9 + slot.z * .3));
    vNormal = turned(normal); vTint = tint; vLit = sunlit(slot.xyz);
    gl_Position = project(vWorld);
  }`;
const fragment = `
  varying vec3 vWorld, vNormal, vTint; varying float vLit;
  void main(){
    lens();
    vec3 n = normalize(vNormal);
    // Petals are thin: light also comes through them.
    float facing = dot(n, sunDir) * sign(-dot(n, vRel));
    vec3 color = vTint * (sunColor * (.32 + .5 * max(facing, 0.) + .3 * max(-facing, 0.)) * vLit * uncovered(vRel) + ambient());
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

// growth: createGrowth() in growth.js, which knows where they grow.
export function createFlowers(scene, terrain, shared, growth, nursery) {
  const layers = new Map(), {size} = growth.patches[Object.keys(FLOWERS)[0]];

  function layer(name) {
    const s = FLOWERS[name], near = new Shape(), far = new Shape();
    s.draw(near);
    const shape = near.done();
    shape.computeBoundingBox();
    // From a distance only specks of colour.
    const top = shape.boundingBox.max.y, wide = Math.max(.05, Math.min(.12, shape.boundingBox.max.x * .55));
    for (let i = 0; i < 3; i++) far.ring([sin(i * 2.1) * wide * .8, top * (.72 + .1 * i), cos(i * 2.1) * wide * .8], 3, wide * .5, wide * .5, .5, s.spot, s.spot, {turn: i});
    const level = (geometry, range, soft) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, soft, vertex, fragment, side: T.DoubleSide})});
    return createPatches(scene, terrain, {size, name, nursery, margin: 2, snow: () => shared.snowLine.value, levels: [level(shape, [0, 0, 22, 32], 0), level(far.done(), [22, 32, 70, 130], 30)]});
  }

  let blooming = [];
  return {
    // Only what is in bloom this month is planted.
    season(month) {
      blooming = Object.keys(FLOWERS).filter(k => FLOWERS[k].months.includes(month));
      for (const l of layers.values()) l.clear();
      for (const k of blooming) if (!layers.has(k)) layers.set(k, layer(k));
    },
    get blooming() { return blooming; },
    update(points, eye, reach, until, speed) { let missing = 0; for (const k of blooming) if (layers.get(k)(points, eye, reach, until, speed)) missing++; return missing; },
    // The kind of flower next to (x, n), if any.
    near(x, n, within) {
      let best = null;
      for (const k of blooming) {
        const kind = growth.kinds[k], I = Math.floor(x / kind.gap), J = Math.floor(n / kind.gap);
        for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
          const p = growth.flower(kind, i, j), d = p && hypot(p.x - x, p.n - n);
          if (p && d < within && (!best || d < best.d)) best = {kind: k, d, ...p};
        }
      }
      return best;
    }
  };
}
