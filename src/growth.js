// What grows and lies where: every tree, shrub, tuft, flower and stone has its place on a lattice, given by
// chance and by the ground. No three.js here: the worker in grower.js fills the patches with these functions,
// and the app asks the same ones what stands in the way.
import {noise, random} from './lattice.js';
import {BUILT} from './ground.js';
import {CONES, CROWNS, TREES, which} from './trees.js';

const smoothstep = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// terrain: createGround() or the terrain itself. trail(x, n), street(x, n), stream(x, n): metres to the nearest path
// or road, to the nearest street and to the nearest running water. snowLine: {value}; flowers: FLOWERS in flowers.js.
export function createGrowth(terrain, {trail, street, stream}, snowLine, flowers) {
  const {height, ground, level: water} = terrain;
  const buffers = n => ({slot: new Float32Array(n * n * 4), look: new Float32Array(n * n * 4), count: 0});
  const put = (o, x, y, n, size, turn, lx, lz, seed) => {
    o.slot.set([x, y, -n, size], o.count * 4);
    o.look.set([turn, lx, lz, seed], o.count++ * 4);
  };
  const steep = (x, n) => [(height(x + 4, n) - height(x - 4, n)) / 8, (height(x, n + 4) - height(x, n - 4)) / 8];

  // Stones are asked for again and again (by trees, feet and the camera).
  function remember(find) {
    let known = new Map(), grown = -1;
    return (I, J) => {
      if (grown !== terrain.grown || known.size > 60000) { known = new Map(); grown = terrain.grown; }
      const key = I * 65536 + J;
      let o = known.get(key);
      if (o === undefined) known.set(key, o = find(I, J));
      return o;
    };
  }

  // Lawns along the streets of the towns, not along mountain roads.
  const tended = (x, n) => street(x, n) < 11 && height(x, n) < 1000;

  // ---- trees: one lattice, so near and far levels show the very same trees ----
  const GAP = 160 / 32, ROOM = {beech: .4, sycamore: .4, alder: .2}, LEAFY = CROWNS.filter(k => TREES[k].shape === 'leafy');
  const tree = remember((I, J) => {
    const a = random(I, J), b = random(J + 911, I - 17), x = (I + .1 + a * .8) * GAP, n = (J + .1 + b * .8) * GAP;
    const g = ground(x, n), cls = g & 7, tall = (g >> 3) * 2, c = random(I + 57, J + 31);
    if (cls === 7 || cls === 6 && tall < 5) return null;
    let size = 0;
    if (tall >= 3) size = tall * (.72 + .5 * c);
    else if (cls === 1) size = c < .45 ? 2 + 9 * c : 0;
    else if (cls === 2 && c < .4) size = height(x, n) < 1350 ? 1.6 + 8 * c : c < .03 ? 3 : 0;
    // Spruce shrinks towards the tree line.
    size = Math.min(34, size);
    // Paths stay open below the branches; roots need soil, not water or a boulder.
    if (size < 1.2 || trail(x, n) < 1 + size * .11 || stream(x, n) < .6 + size * .03 || water(x, n) > height(x, n) - .2 || onStone(x, n, .3 + size * .03)) return null;
    const [sx, sn] = steep(x, n), p = random(I - 71, J + 5), q = random(J * 3 + 7, I - 29), leaves = terrain.leaves(x, n);
    const kind = which({x, n, h: height(x, n), size, slope: Math.hypot(sx, sn), stream: stream(x, n), leaves, lucky: k => 2 * noise(x + k * 977, n, 70)}, p, q), {most, wide} = TREES[kind];
    // Broad crowns need more room.
    if (kind in ROOM && random(I + 13, J * 7) < ROOM[kind] && tall > 9) return null;
    return {x, n, size: Math.min(size, most || size), seed: c * .37 + a * .63, kind, wide: wide && wide * (.85 + .4 * q)};
  });
  // look: turn; for a cone its number in CONES, for a crown its radius / height and its number in CROWNS.
  const wood = (cells, stride, names, wanted = names) => (i, j) => {
    const o = buffers(cells);
    for (let v = 0; v < cells; v++) {
      for (let u = 0; u < cells; u++) {
        const t = tree((i * cells + u) * stride, (j * cells + v) * stride), k = t ? names.indexOf(t.kind) : -1;
        if (k >= 0 && wanted.includes(t.kind)) put(o, t.x, height(t.x, t.n) - .4, t.n, t.size, t.seed * 40, t.wide || k, t.wide ? k : 0, t.seed);
      }
    }
    return o;
  };

  // ---- dwarf pine ----
  // One shrub of the lattice with the given gap, or nothing.
  function shrubAt(I, J, gap) {
    const a = random(I + 5, J * 3), b = random(J + 77, I - 9), x = (I + a) * gap, n = (J + b) * gap, h = height(x, n);
    if ((ground(x, n) & 7) !== 2 || h < 1300 || random(I >> 2, J >> 2) < .12) return null;
    const wide = (.8 + .9 * random(I - 3, J + 8)) * (h > 1750 ? .75 : 1);
    if (trail(x, n) < .3 + wide * 1.2 || stream(x, n) < wide * .8 || water(x, n) > h - .2 || onStone(x, n, .3)) return null;
    const [sx, sn] = steep(x, n), slope = Math.hypot(sx, sn), k = slope > 1 ? 1 / slope : 1;
    // Not on walls; on ledges it does not lean as far as the ground does.
    return slope > .9 + .5 * random(I + 41, J - 23) ? null : {x, n, h, wide, turn: a * 7, seed: b, lx: -sx * k, ln: sn * k};
  }
  const pine = (cells, gap, scale) => (i, j) => {
    const o = buffers(cells);
    for (let v = 0; v < cells; v++) {
      for (let u = 0; u < cells; u++) {
        const s = shrubAt(i * cells + u, j * cells + v, gap);
        if (s) put(o, s.x, s.h - .25, s.n, s.wide * scale, s.turn, s.lx, s.ln, s.seed);
      }
    }
    return o;
  };

  // ---- stones ----
  const stones = (gap, small, large, power, chance) => remember((I, J) => {
    const a = random(I + 31, J - 5), b = random(J - 71, I + 13), c = random(I * 3 + 1, J * 5 + 2);
    const x = (I + a) * gap, n = (J + b) * gap, g = ground(x, n), cls = g & 7;
    if (cls === 6 || tended(x, n)) return null;
    const [sx, sn] = steep(x, n), slope = Math.hypot(sx, sn), sunk = cls === 7;
    if (sunk) {
      // In the lakes of the mountains boulders lie along the shore and under steep slopes; silt covers those on the floor.
      const deep = water(x, n) - height(x, n);
      if (deep < .3 || !terrain.lake(x, n) || c > (small < .3 ? .13 + slope * 1.1 : small < 3 ? .05 + slope * .6 : (slope - .35) * .16) * Math.exp(-deep / (small < .3 ? 14 : 26))) return null;
    }
    // Loose stones do not lie on walls.
    if (slope > .8 + .4 * a) return null;
    const wooded = !sunk && g >> 3 > 1, wash = small < 1 && stream(x, n) < 2.5 ? small < .3 ? .85 : .4 : 0;                    // boulders line the streams
    if (!sunk && c > Math.max(wash, wooded ? chance[2] : cls === 4 ? chance[0] : cls === 5 ? chance[1] : slope > .85 ? chance[1] * .7 : chance[2])) return null;
    const size = small + (large - small) * random(I + 3, J * 7) ** power;
    if (trail(x, n) < (size > .3 ? .3 + size * 1.3 : 0)) return null;
    return {x, n, size, sink: slope > .9 ? .5 : .16, lx: -sx, ln: sn, turn: b * 7, seed: a};
  });
  // Height of the stones' surface at (x, n): the shape in stoneVertex as a flattened dome.
  function dome(o, x, n, inward = 0) {
    const dx = x - o.x, dz = o.n - n, s = Math.sin(o.turn), c = Math.cos(o.turn), half = o.size * .92;
    const r = Math.max(0, Math.hypot((dx * s + dz * c) / (.8 + .6 * (o.seed * 11.9 % 1)), dx * c - dz * s) - inward) / half;
    return r < 1 ? height(o.x, o.n) - o.size * o.sink - dx * o.lx - dz * o.ln + o.size * .9 * (.55 + .5 * (o.seed * 5.3 % 1)) * Math.sqrt(1 - r ** 4) * Math.hypot(o.lx, 1, o.ln) : -Infinity;
  }
  function around(find, step, x, n, visit) {
    const I = Math.floor(x / step), J = Math.floor(n / step);
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) { const o = find(i, j); if (o) visit(o); }
  }
  function onStone(x, n, gap) {
    let hit = false;
    const test = o => { hit ||= Math.hypot(x - o.x, n - o.n) < o.size * 1.05 + gap; };
    around(boulder, BOULDER, x, n, test);
    if (!hit) around(crag, CRAG, x, n, test);
    return hit;
  }
  const scatter = (cells, stone) => (i, j) => {
    const o = buffers(cells);
    for (let v = 0; v < cells; v++) {
      for (let u = 0; u < cells; u++) {
        const s = stone(i * cells + u, j * cells + v);
        if (s) put(o, s.x, height(s.x, s.n) - s.size * s.sink, s.n, s.size, s.turn, s.lx, s.ln, s.seed);
      }
    }
    return o;
  };
  const PEBBLE = 40 / 26, BOULDER = 160 / 24, CRAG = 16;
  const pebble = stones(PEBBLE, .12, .85, 3, [.75, .4, .02]), boulder = stones(BOULDER, .7, 3.6, 3, [.5, .6, .008]), crag = stones(CRAG, 3, 11, 3, [.06, .34, 0]);

  // ---- plants of the lakes, only where botanists have found them (see PLANTS in pipeline/lakes.py) ----
  const WEEDS = {crowfoot: [.75, .5, 1.5], pondweed: [.8, .35, 1.1], stonewort: [.42, .14, .34], burreed: [.55, .7, 1.9]};      // gap, shortest, tallest in metres
  function weed(kind, I, J) {
    const [gap, short, tall] = WEEDS[kind], a = random(I * 7 + 3, J - 41), b = random(J * 5 - 9, I + 23), x = (I + a) * gap, n = (J + b) * gap;
    const belt = terrain.lake(x, n)?.plants?.find(p => p[0] === kind), y = height(x, n), deep = water(x, n) - y;
    if (!belt || deep < belt[1] || deep > belt[2] || noise(x, n, 5.5) * .75 + random(I + 91, J - 13) * .25 > belt[3] * .8 + .1 || onStone(x, n, 0)) return null;
    return {x, n, y, deep, tall: Math.min(short + (tall - short) * random(I - 7, J + 19), kind === 'burreed' ? 9 : deep * .93), turn: a * 6.3, seed: b};
  }
  const pond = kind => {
    const cells = Math.round(20 / WEEDS[kind][0]);
    WEEDS[kind][0] = 20 / cells;
    return (i, j) => {
      const o = buffers(cells);
      if (![.5, 10, 19.5].some(u => [.5, 10, 19.5].some(v => terrain.lake(i * 20 + u, j * 20 + v)?.plants?.some(p => p[0] === kind)))) return o;
      for (let v = 0; v < cells; v++) for (let u = 0; u < cells; u++) {
        const w = weed(kind, i * cells + u, j * cells + v);
        if (w) put(o, w.x, w.y - .03, w.n, w.tall, w.turn, w.deep, 0, w.seed);
      }
      return o;
    };
  };

  // ---- grass, and bilberry under the trees and on the slopes above them ----
  const low = (cells, gap, plant) => (i, j) => {
    const o = buffers(cells);
    for (let v = 0; v < cells; v++) {
      for (let u = 0; u < cells; u++) {
        const I = i * cells + u, J = j * cells + v, a = random(I, J + 3), b = random(J, I + 9), c = random(I + 2, J + 6);
        const x = (I + a) * gap, n = (J + b) * gap, g = ground(x, n), h = height(x, n), size = plant(g & 7, (g >> 3) > 1 || (g & 7) === 1, h, b, c, x, n);
        if (!size || g === BUILT || trail(x, n) < .1 || stream(x, n) < .2 || water(x, n) > h) continue;
        const [sx, sn] = steep(x, n), slope = Math.hypot(sx, sn);
        // Tufts hold on to ledges, not to walls.
        if (slope > .8 + .7 * b) continue;
        const k = slope > 1 ? 1 / slope : 1;
        put(o, x, h - .03, n, size, a * 7, -sx * k, sn * k, c);
      }
    }
    return o;
  };
  // Mown around the houses.
  const grass = (cls, wood, h, b, c, x, n) => cls > 3 && cls !== 6 && !(cls === 5 && c < .25 || cls === 4 && c < .06) || h > 2350 || wood && c < .72 ? 0
    : cls === 6 || tended(x, n) ? .1 + .08 * b : (wood ? .16 : .19) + .2 * b * (h > 1800 ? .7 : 1);
  const berries = (cls, wood, h, b, c, x, n) => {
    const drift = noise(x, n, 23) * .65 + noise(x + 400, n, 7) * .35;
    return wood ? cls < 4 && drift > .42 && h > 850 && c < .8 && .26 + .16 * b : cls < 4 && h > 1350 && h < 1950 && drift > .57 && c < .8 && .16 + .1 * b;
  };

  // Whether a bilberry bush stands within a step of (x, n).
  function berry(x, n) {
    const gap = 32 / 36, I = Math.floor(x / gap), J = Math.floor(n / gap);
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
      const px = (i + random(i, j + 3)) * gap, pn = (j + random(j, i + 9)) * gap, g = ground(px, pn);
      if (Math.hypot(px - x, pn - n) < .5 && berries(g & 7, (g >> 3) > 1 || (g & 7) === 1, height(px, pn), random(j, i + 9), random(i + 2, j + 6), px, pn)) return true;
    }
    return false;
  }

  // ---- flowers ----
  function habitat(x, n) {
    const g = ground(x, n), cls = g & 7, tall = (g >> 3) * 2;
    return {height: height(x, n), grass: (cls === 3 || cls === 0) && tall < 3, wood: cls === 1 || tall >= 3, open: tall < 9, stony: cls === 5 || cls === 4, wet: stream(x, n) < 14};
  }
  // One plant of a kind, or nothing, in cell (I, J) of its lattice.
  function flower({s, gap, salt}, I, J) {
    const a = random(I + salt, J - 3), b = random(J + salt * 7, I + 5), x = (I + a) * gap, n = (J + b) * gap, [size, share] = s.drift;
    // Drifts with loose edges.
    const thick = noise(x + salt * 311, n, size) * .75 + noise(x, n + salt * 97, size / 4) * .25;
    if (random(I * 3 + salt, J) > smoothstep(thick, 1 - share - .12, 1 - share + .16)) return null;
    const e = habitat(x, n);
    if (e.height > snowLine.value || !s.at(e) || trail(x, n) < .15 || stream(x, n) < .25 || water(x, n) > e.height || onStone(x, n, .1)) return null;
    return {x, n, y: e.height, size: .85 + .4 * random(I, J + salt), turn: a * Math.PI * 2, seed: b};
  }

  const kinds = {}, meadow = k => {
    const s = flowers[k], cells = Math.round(32 / s.gap), kind = kinds[k] = {s, gap: 32 / cells, salt: Object.keys(flowers).indexOf(k) + 1};
    return (i, j) => {
      const o = buffers(cells);
      for (let v = 0; v < cells; v++) for (let u = 0; u < cells; u++) {
        const p = flower(kind, i * cells + u, j * cells + v);
        if (!p) continue;
        const lean = Math.min(1, 1.2 / (1 + Math.hypot(height(p.x + 1, p.n) - height(p.x - 1, p.n), height(p.x, p.n + 1) - height(p.x, p.n - 1))));
        put(o, p.x, p.y - .01, p.n, p.size, p.turn, -(height(p.x + 1, p.n) - height(p.x - 1, p.n)) / 2 * lean, (height(p.x, p.n + 1) - height(p.x, p.n - 1)) / 2 * lean, p.seed);
      }
      return o;
    };
  };

  // Every kind of patch: its size in metres and what it holds in square (i, j).
  const each = (names, size, make) => Object.fromEntries(names.map(k => [k, {size, fill: make(k)}]));
  return {GAP, PEBBLE, BOULDER, CRAG, WEEDS, tree, shrubAt, pebble, boulder, crag, dome, around, weed, berry, flower, kinds, patches: {
    trees: {size: 40, fill: wood(8, 1, CONES)}, grove: {size: 80, fill: wood(16, 1, CONES)}, forest: {size: 160, fill: wood(32, 1, CONES)}, woods: {size: 640, fill: wood(64, 2, CONES)},
    crowns: {size: 40, fill: wood(8, 1, CROWNS, LEAFY)}, copse: {size: 80, fill: wood(16, 1, CROWNS, LEAFY)}, limbas: {size: 40, fill: wood(8, 1, CROWNS, ['limba'])}, stand: {size: 80, fill: wood(16, 1, CROWNS, ['limba'])},
    foliage: {size: 160, fill: wood(32, 1, CROWNS)}, canopies: {size: 640, fill: wood(64, 2, CROWNS)},
    pines: {size: 80, fill: pine(32, 2.5, 1)}, scrub: {size: 320, fill: pine(56, 320 / 56, 2.1)},
    pebbles: {size: 40, fill: scatter(26, pebble)}, boulders: {size: 160, fill: scatter(24, boulder)}, crags: {size: 640, fill: scatter(40, crag)},
    grass: {size: 32, fill: low(58, 32 / 58, grass)}, turf: {size: 16, fill: low(44, 16 / 44, grass)}, berries: {size: 32, fill: low(36, 32 / 36, berries)},
    ...each(Object.keys(WEEDS), 20, pond), ...each(Object.keys(flowers), 32, meadow)}};
}
