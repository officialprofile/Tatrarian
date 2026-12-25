// Flowers of the Tatras: every species in its own months, height and kind of ground.
import * as T from 'three';
import {createPatches, material, noise, random} from './patches.js';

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
  crocus: {n: 'Krokus (szafran spiski)', latin: 'Crocus scepusiensis', months: [3, 4, 5], drift: [26, .5], gap: .55,
    at: e => e.grass && e.height > 820 && e.height < 1650, spot: '#8f63c9',
    d: 'Zakwita zaraz po stopnieniu śniegu. Najsłynniejsze krokusowe łąki są na Polanie Chochołowskiej; wyrosły tam dzięki dawnemu wypasowi owiec.',
    draw: s => s.clump(6, .17, (p, k, a) => {
      const top = shift(p, sin(a) * .008, .062 * k, cos(a) * .008);
      s.stem(p, top, .0022, '#d9d3e6');
      s.ring(top, 3, .048 * k, .026, 1.12, '#d8c7ee', '#7d4fc0', {turn: a});
      s.ring(top, 3, .046 * k, .024, 1.0, '#e2d5f2', '#9a70d2', {turn: a + PI / 3});
      s.stem(top, shift(top, 0, .03 * k, 0), .0032, '#f08a10');
      for (let i = 0; i < 3; i++) s.petal(p, a + i * 2.1, .1, .005, 1.05, GREEN, GREEN, .5);
    })},
  pasque: {n: 'Sasanka alpejska', latin: 'Pulsatilla alba', months: [5, 6], drift: [19, .33], gap: .95,
    at: e => e.grass && e.height > 1450 && e.height < 2200, spot: '#f1efe6',
    d: 'Biały kwiat hal. Po przekwitnięciu zostaje srebrzysta, włochata główka owoców.',
    draw: s => s.clump(3, .13, (p, k, a) => {
      const top = shift(p, .01, .17 * k, 0);
      s.stem(p, top, .003, '#8c8a62');
      s.ring(top, 6, .034, .024, .45, '#f6f3e2', '#ffffff', {turn: a, curl: -.2});
      s.dome(shift(top, 0, .003, 0), .009, '#e3b51d', 1);
      s.ring(shift(p, 0, .09 * k, 0), 5, .05, .013, .5, DARK, GREEN, {turn: a});
      s.ring(p, 5, .09, .022, .55, DARK, GREEN, {turn: a + 1, curl: .5});
    })},
  gentian: {n: 'Goryczka wiosenna', latin: 'Gentiana verna', months: [5, 6, 7], drift: [13, .3], gap: .8,
    at: e => (e.grass || e.stony) && e.height > 1000 && e.height < 2200, spot: '#1c3fd0',
    d: 'Jej szafirowy kolor należy do najczystszych błękitów wśród kwiatów. Otwiera się tylko w słońcu.',
    draw: s => s.clump(7, .09, (p, k, a) => {
      const top = shift(p, 0, .05 * k, 0);
      s.stem(p, shift(p, 0, .025, 0), .002, DARK);
      s.bell(shift(p, 0, .022, 0), [0, 1, 0], .03 * k, .0025, .005, '#26379a', '#1b36c4');
      s.ring(top, 5, .017, .013, .12, '#f4f6ff', '#1e45e0', {turn: a});
      s.ring(p, 4, .028, .011, .3, DARK, GREEN, {turn: a});
    })},
  globe: {n: 'Pełnik alpejski', latin: 'Trollius altissimus', months: [5, 6, 7], drift: [15, .42], gap: .9,
    at: e => e.grass && e.wet && e.height > 850 && e.height < 1900, spot: '#f4c611',
    d: 'Złote kule rosną nad potokami i na mokrych łąkach. Do środka wciskają się małe muchówki, które go zapylają.',
    draw: s => s.clump(3, .14, (p, k, a) => {
      const top = shift(p, sin(a) * .03, .4 * k, cos(a) * .03);
      s.stem(p, top, .0034, GREEN);
      for (const [lift, l, w] of [[.1, .024, .024], [.65, .03, .026], [1.15, .031, .022]]) s.ring(top, 6, l, w, lift, '#d9a400', '#ffd21e', {turn: a + lift, curl: -1.1});
      s.leaves(shift(p, 0, .2 * k, 0), 4, .08, .03, .5, a, .8);
      s.leaves(p, 5, .17, .055, 1, a, 1.3);
    })},
  leopard: {n: 'Omieg górski', latin: 'Doronicum austriacum', months: [6, 7, 8], drift: [17, .33], gap: 1,
    at: e => (e.grass || e.stony || e.wood && e.wet) && e.height > 1100 && e.height < 2000 && (e.wet || e.stony), spot: '#f7c51c',
    d: 'Wysoka żółta „stokrotka” z ziołorośli nad potokami i ze żlebów.',
    draw: s => s.clump(4, .18, (p, k, a) => {
      const top = shift(p, sin(a) * .05, .5 * k, cos(a) * .05);
      s.stem(p, top, .0036, GREEN);
      s.ring(top, 17, .031, .0075, .12, '#e7a905', '#ffd42b', {turn: a});
      s.dome(top, .0115, '#b9760a');
      for (let i = 0; i < 4; i++) s.blade(shift(p, sin(a) * .05 * (.16 + .18 * i), (.08 + .09 * i) * k, cos(a) * .05 * (.16 + .18 * i)), a + i * 2.2, .13 - .02 * i, .05, .7, DARK, GREEN, 1);
    })},
  bellflower: {n: 'Dzwonek alpejski', latin: 'Campanula alpina', months: [6, 7, 8], drift: [15, .34], gap: .9,
    at: e => (e.grass || e.stony) && e.height > 1500 && e.height < 2400, spot: '#7f7fe0',
    d: 'Niski, włochaty dzwonek z granitowych hal, endemit Karpat i wschodnich Alp.',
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
  fireweed: {n: 'Wierzbówka kiprzyca', latin: 'Chamaenerion angustifolium', months: [7, 8], drift: [22, .24], gap: .95,
    at: e => (e.grass || e.wood && e.open) && e.height > 750 && e.height < 1650, spot: '#d0408f',
    d: 'Pierwsza zarasta wiatrołomy i zręby. Z jej liści robiono napar podobny do herbaty.',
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
  edelweiss: {n: 'Szarotka alpejska', latin: 'Leontopodium alpinum', months: [7, 8, 9], drift: [11, .16], gap: 1.1,
    at: e => e.stony && e.height > 1450 && e.height < 2100, spot: '#ece9dc',
    d: 'Symbol gór, w Tatrach rzadka i pod ścisłą ochroną. Biały filc na listkach chroni ją przed słońcem i wysychaniem.',
    draw: s => s.clump(4, .08, (p, k, a) => {
      const top = shift(p, 0, .1 * k, 0);
      s.stem(p, top, .0025, '#a9ad90');
      for (let i = 0; i < 9; i++) s.petal(top, a + i / 9 * TAU, i % 2 ? .03 : .021, .0085, .14, '#e7e4d2', '#fbfaf2', .2);
      for (let i = 0; i < 6; i++) s.dome(shift(top, sin(i) * .006 * (i > 0), .002, cos(i) * .006 * (i > 0)), .0038, '#cdb75a', 1);
      s.ring(p, 5, .04, .007, .6, '#8b9670', '#a3ab88', {turn: a});
    })},
  thistle: {n: 'Dziewięćsił bezłodygowy', latin: 'Carlina acaulis', months: [7, 8, 9, 10], drift: [16, .2], gap: 1.3,
    at: e => e.grass && e.height > 850 && e.height < 1750, spot: '#ddd8c6',
    d: 'Srebrna gwiazda przy ziemi. Zamyka się przed deszczem, więc górale czytali z niej pogodę; jej kształt jest wzorem w góralskiej snycerce.',
    draw: s => {
      for (const [r, c, l] of [[.052, '#f2efe4', .2], [.045, '#dcd7c6', .42]]) s.ring([0, .022, 0], 22, r, .0062, l, '#b9ac8c', c, {turn: r * 90});
      s.dome([0, .024, 0], .023, '#8f7a55', .45);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU, at = [0, .012, 0];
        s.blade(at, a, .14, .034, .3, DARK, '#5d7f45', .45);
        for (const e of [-1, 1]) for (const t of [.05, .08, .105]) s.petal([sin(a) * t, .02, cos(a) * t], a + e * 1.1, .026, .009, .3, DARK, '#6b8a50');
      }
    }},
  willow: {n: 'Goryczka trojeściowa', latin: 'Gentiana asclepiadea', months: [8, 9, 10], drift: [18, .36], gap: 1,
    at: e => (e.grass || e.wood) && e.height > 850 && e.height < 1700, spot: '#3346c4',
    d: 'Kwitnie jako jedna z ostatnich, na skraju lasu i w borówczyskach. Jej granatowe kielichy zapowiadają w Tatrach jesień.',
    draw: s => s.clump(4, .1, (p, k, a) => {
      const on = t => shift(p, sin(a) * .22 * t * t, .42 * k * t * (1.15 - .15 * t), cos(a) * .22 * t * t);
      for (let i = 0; i < 5; i++) s.stem(on(i / 5), on((i + 1) / 5), .0026, '#5a5a36');
      for (let i = 2; i < 11; i++) {
        const c = on(i / 11);
        for (const e of [0, PI]) s.blade(c, a + PI / 2 + e, .07, .022, .5, DARK, GREEN, .7);
        if (i > 5) s.bell(shift(c, 0, .004, 0), [sin(a + i * 2) * .5, 1, cos(a + i * 2) * .5], .032, .003, .0085, '#5a6cd8', '#2436b8');
      }
    })}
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

export function createFlowers(scene, terrain, shared, {trail, stream}, onStone) {
  const {height, ground, level: water} = terrain, layers = new Map();

  function habitat(x, n) {
    const g = ground(x, n), cls = g & 7, tall = (g >> 3) * 2;
    return {height: height(x, n), grass: (cls === 3 || cls === 0) && tall < 3, wood: cls === 1 || tall >= 3, open: tall < 9, stony: cls === 5 || cls === 4, wet: stream(x, n) < 14};
  }
  // One plant of a kind, or nothing, in cell (I, J) of its lattice.
  function grow(s, salt, I, J) {
    const a = random(I + salt, J - 3), b = random(J + salt * 7, I + 5), x = (I + a) * s.gap, n = (J + b) * s.gap, [size, share] = s.drift;
    // Drifts with loose edges.
    const thick = noise(x + salt * 311, n, size) * .75 + noise(x, n + salt * 97, size / 4) * .25;
    if (random(I * 3 + salt, J) > T.MathUtils.smoothstep(thick, 1 - share - .12, 1 - share + .16)) return null;
    const e = habitat(x, n);
    if (e.height > shared.snowLine.value || !s.at(e) || trail(x, n) < .15 || stream(x, n) < .25 || water(x, n) > e.height || onStone(x, n, .1)) return null;
    return {x, n, y: e.height, size: .85 + .4 * random(I, J + salt), turn: a * TAU, seed: b};
  }

  function layer(kind, s, salt) {
    const near = new Shape(), far = new Shape();
    s.draw(near);
    const shape = near.done();
    shape.computeBoundingBox();
    // From a distance only specks of colour.
    const top = shape.boundingBox.max.y, wide = Math.max(.05, Math.min(.12, shape.boundingBox.max.x * .55));
    for (let i = 0; i < 3; i++) far.ring([sin(i * 2.1) * wide * .8, top * (.72 + .1 * i), cos(i * 2.1) * wide * .8], 3, wide * .5, wide * .5, .5, s.spot, s.spot, {turn: i});
    const size = 32, cells = Math.round(size / s.gap), gap = size / cells, kindOf = {...s, gap};
    const level = (geometry, range, soft) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, soft, vertex, fragment, side: T.DoubleSide})});
    return {s: kindOf, salt, update: createPatches(scene, terrain, {size, margin: 2, levels: [level(shape, [0, 0, 22, 32], 0), level(far.done(), [22, 32, 70, 130], 30)],
      fill(i, j) {
        const o = {slot: new Float32Array(cells * cells * 4), look: new Float32Array(cells * cells * 4), count: 0};
        for (let v = 0; v < cells; v++) for (let u = 0; u < cells; u++) {
          const p = grow(kindOf, salt, i * cells + u, j * cells + v);
          if (!p) continue;
          const lean = Math.min(1, 1.2 / (1 + hypot(height(p.x + 1, p.n) - height(p.x - 1, p.n), height(p.x, p.n + 1) - height(p.x, p.n - 1))));
          o.slot.set([p.x, p.y - .01, -p.n, p.size], o.count * 4);
          o.look.set([p.turn, -(height(p.x + 1, p.n) - height(p.x - 1, p.n)) / 2 * lean, (height(p.x, p.n + 1) - height(p.x, p.n - 1)) / 2 * lean, p.seed], o.count++ * 4);
        }
        return o;
      }})};
  }

  let blooming = [];
  return {
    // Only what is in bloom this month is planted.
    season(month) {
      blooming = Object.keys(FLOWERS).filter(k => FLOWERS[k].months.includes(month));
      for (const [k, l] of layers) l.update.clear();
      for (const k of blooming) if (!layers.has(k)) layers.set(k, layer(k, FLOWERS[k], Object.keys(FLOWERS).indexOf(k) + 1));
    },
    get blooming() { return blooming; },
    update(points, eye, reach, until) { let missing = 0; for (const k of blooming) if (layers.get(k).update(points, eye, reach, until)) missing++; return missing; },
    // The kind of flower next to (x, n), if any.
    near(x, n, within) {
      let best = null;
      for (const k of blooming) {
        const {s, salt} = layers.get(k), I = Math.floor(x / s.gap), J = Math.floor(n / s.gap);
        for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
          const p = grow(s, salt, i, j), d = p && hypot(p.x - x, p.n - n);
          if (p && d < within && (!best || d < best.d)) best = {kind: k, d, ...p};
        }
      }
      return best;
    }
  };
}
