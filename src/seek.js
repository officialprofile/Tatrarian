// The nearest place where a species can be seen, and from which side: first around the hiker, then along the trails.
import {SPECIES, LOOK} from './wildlife.js';
import {TREES} from './trees.js';

const {floor, hypot, sin, cos, max, abs, PI} = Math;
const STONY = ['owl', 'tengmalm', 'pygmy', 'redstart', 'dipper', 'wallcreeper', 'accentor', 'wren'];      // shown on a boulder
const SIZE = {limba: [8, 16], rowan: [6, 12], alder: [8, 17], birch: [9, 19], larch: [9, 22]};                 // of a tree worth showing, metres
const EDGE = 1500, LIMIT = 250, WORTH = 700;                    // metres; milliseconds; how many metres more a view without one bush in it is worth

// How far from it the hiker is put.
export const distance = (kind, group) => kind === 'pine' ? 5 : group === 'plant' ? 1.6 : SPECIES[kind] ? LOOK(kind)[0] : 17;

// species: of atlas.json; trail, street, stream: metres to the nearest one; snowLine: {value}.
export function createSeek({species, terrain, flora, trails, trail, street, stream, buildings, bridges, snowLine}) {
  const {height, cover, width, depth} = terrain, {growth} = flora, path = trails.flatMap(t => t.s.flat());
  const cell = (x, n, size, reach, visit) => { const I = floor(x / size), J = floor(n / size); for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) visit(I + i, J + j); };

  // Places in the order of their distance.
  function* outwards(x, n) {
    yield [x, n];
    for (let r = 4; r < 120; r += 5) for (let k = 0, m = Math.ceil(r * 1.2); k < m; k++) yield [x + sin(k / m * 2 * PI + r) * r, n + cos(k / m * 2 * PI + r) * r];
    const far = path.map(p => hypot(p[0] - x, p[1] - n)), order = Uint32Array.from(path, (_, i) => i).sort((a, b) => far[a] - far[b]);
    for (const i of order) { yield path[i]; for (let k = 0; k < 3; k++) yield [path[i][0] + sin(i + k * 2.1) * (4 + k * 5), path[i][1] + cos(i + k * 2.1) * (4 + k * 5)]; }
  }

  // own: the tree that is looked at; trunk: whether it is only its trunk, so that one stands below the crowns.
  const trees = (x, n, gap, own, trunk) => { let c = 0; cell(x, n, growth.GAP, 2, (I, J) => { const o = growth.tree(I, J); if (o && !(own && hypot(o.x - own.x, o.n - own.n) < .1) && hypot(o.x - x, o.n - n) < (o.wide && trunk ? .02 : o.wide || .19) * o.size + gap) c++; }); return c; };
  const shrubs = (x, n) => { let c = 0; cell(x, n, 2.5, 1, (I, J) => { const o = growth.shrubAt(I, J, 2.5); if (o && hypot(o.x - x, o.n - n) < 2.2) c++; }); return c; };

  // The best side to look from, or the given one, and how much is in the way there (0: nothing).
  function view(spot, near, tall, side) {
    const {x, n, own, trunk} = spot, foot = height(x, n), aim = tall ? foot + 4 : flora.solid(x, n) + .1;
    let best = null;
    for (let k = 0; k < 16; k++) {
      // Where the hiker and the camera behind them are: see goTo() in controls.js.
      const yaw = side ?? k * PI / 8 - PI, hx = x - sin(yaw + .55) * near, hn = n - cos(yaw + .55) * near, cx = hx - sin(yaw) * 4.5, cn = hn - cos(yaw) * 4.5, h = height(hx, hn), eye = max(height(cx, cn), h) + 2.1;
      let fault = max(0, abs(h - foot) - (tall ? 1.5 : .3)) * (tall ? .5 : 2) + (stream(hx, hn) < .4 || terrain.water(hx, hn) > h ? 4 : 0);
      for (const [a, b] of [[hx, hn], [cx, cn]]) fault += (buildings.push({x: a, n: b}, 1.5).x !== a ? 4 : 0) + trees(a, b, trunk ? .8 : 2, own, trunk) * 2.5 + shrubs(a, b);
      for (let i = 1; i <= 8 && fault < 3; i++) {
        const u = i / 8, a = x + (cx - x) * u, b = n + (cn - n) * u, y = aim + (eye - aim) * u;
        fault += max(0, height(a, b) + .15 - y) * 4 + (flora.solid(a, b) > y ? 1.5 : 0) + trees(a, b, trunk ? .3 : .6, own, trunk) * (u < .2 && !tall ? .7 : 1.6) + shrubs(a, b) * .8;
      }
      // With the sun in the back, if there is a choice.
      if (!best || fault - cos(yaw) * .2 < best.fault - cos(best.yaw) * .2) best = {yaw, fault};
      if (side !== undefined) break;
    }
    return best;
  }

  // For birds that soar: where the sky is open.
  function sky({x, n}, near) {
    let best = null;
    for (let k = 0; k < 16; k++) {
      const yaw = k * PI / 8 - PI, hx = x - sin(yaw + .55) * near, hn = n - cos(yaw + .55) * near, h = height(hx, hn);
      let fault = trees(hx, hn, 3) * 2 + (terrain.water(hx, hn) > h ? 4 : 0);
      for (const r of [10, 25, 50, 85, 130]) fault += max(0, (height(hx + sin(yaw) * r, hn + cos(yaw) * r) + terrain.canopy(hx + sin(yaw) * r, hn + cos(yaw) * r) - h - 2) / r - .1) * 3;
      if (!best || fault - cos(yaw) * .2 < best.fault - cos(best.yaw) * .2) best = {yaw, fault};
    }
    return best;
  }

  // What stands or could stand at (x, n): {x, n} or nothing.
  function find(kind, x, n) {
    const s = SPECIES[kind], e = () => { const c = cover(x, n); return {height: height(x, n), forest: c === 1, scrub: c === 2, grass: c === 3 || c === 0, rock: c === 5 || c === 4, water: c === 7, get stream() { return stream(x, n); }}; };
    if (TREES[kind] && kind !== 'pine') {
      const [least, most] = SIZE[kind] || [11, 24], o = growth.tree(floor(x / growth.GAP), floor(n / growth.GAP));
      return o?.kind === kind && o.size > least && o.size < most && trees(o.x, o.n, .3, o) < 2 ? {x: o.x, n: o.n, own: o} : null;
    }
    if (kind === 'pine') { const o = growth.shrubAt(floor(x / 2.5), floor(n / 2.5), 2.5); return o && {x: o.x, n: o.n}; }
    if (kind === 'bilberry') return growth.berry(x, n) && growth.berry(x + 1.2, n) && growth.berry(x, n + 1.2) && !shrubs(x, n) ? {x, n} : null;
    if (!s) {
      // A flower in the middle of others.
      const k = growth.kinds[kind], o = growth.flower(k, floor(x / k.gap), floor(n / k.gap));
      let count = 0;
      if (o && o.y < snowLine.value - 120) cell(o.x, o.n, k.gap, 2, (I, J) => { if (growth.flower(k, I, J)) count++; });
      return count > 5 && !shrubs(o.x, o.n) ? {x: o.x, n: o.n} : null;
    }
    const here = e();
    if (here.water || !s.at(here)) {
      // A trail through a wood is not wood itself.
      if (here.water || !(s.creeps || s.small || s.hops) || [0, 1, 2, 3].filter(a => cover(x + sin(a * PI / 2) * 8, n + cos(a * PI / 2) * 8) === 1).length < 2 || !s.at(Object.assign(here, {forest: true}))) return null;
    }
    if (s.soars) return {x, n};
    if (STONY.includes(kind)) {
      let top = null;
      cell(x, n, growth.BOULDER, 0, (I, J) => { top = growth.boulder(I, J); });
      if (!top || stream(top.x, top.n) < 0 || kind === 'dipper' && stream(top.x, top.n) > 1.5) return null;
      const high = flora.solid(top.x, top.n) - height(top.x, top.n);
      return high > .35 && high < 1.3 && abs(flora.solid(top.x + .15, top.n) - flora.solid(top.x - .15, top.n)) + abs(flora.solid(top.x, top.n + .15) - flora.solid(top.x, top.n - .15)) < .2 ? {x: top.x, n: top.n} : null;
    }
    if (s.clings) { const o = flora.trunk(x, n); return o && {x: o.x, n: o.n, own: o, trunk: true}; }
    // The small ones would vanish in the grass: on the bare trail.
    if (LOOK(kind)[0] < 9) return trail(x, n) < -.3 && flora.solid(x, n) - height(x, n) < .05 && stream(x, n) > 1.5 ? {x, n} : null;
    return trail(x, n) > .5 && stream(x, n) > 2 && !growth.berry(x, n) && !shrubs(x, n) ? {x, n} : null;
  }

  // In a lake: where one can dive, with the plants or the shallows of the newts in front.
  function lake(kind, x, n) {
    const fish = {brown: 'b', brook: 's'}[kind], size = terrain.meta.cell, deep = (a, b) => terrain.water(a, b) - height(a, b), away = l => hypot((l.i + l.w / 2) * size - x, (l.j + l.h / 2) * size - n);
    const fits = l => fish ? l.fish === fish : kind === 'newt' ? l.clear <= 4 && l.level < 1500 : l.plants?.some(p => p[0] === kind);
    for (const l of terrain.lakes.filter(fits).sort((a, b) => away(a) - away(b))) {
      const belt = l.plants?.find(p => p[0] === kind), [from, to] = belt ? [belt[1], belt[2]] : [.5, 1.75];
      let best = null;
      for (let j = 0; j < l.h; j += .6) for (let i = 0; i < l.w; i += .6) {
        const a = (l.i + i) * size, b = (l.j + j) * size, d = deep(a, b);
        if (terrain.lake(a, b) !== l || d < 2.1 || d > (fish ? 6 : max(2.6, to))) continue;
        for (let k = 0; k < 8; k++) {
          const yaw = k * PI / 4;
          let score = 0;
          for (const r of [2, 4, 6]) for (const u of [-.35, 0, .35]) { const e = deep(a + sin(yaw + u) * r, b + cos(yaw + u) * r); score += fish ? e > 2 ? 1 : 0 : e > from && e < to ? 1 : 0; }
          const worth = score - hypot(a - x, b - n) * .01;
          if (score > 3 && (!best || worth > best.worth)) best = {worth, x: a, n: b, yaw};
        }
      }
      if (best) return best;
    }
    return null;
  }

  const tall = kind => Boolean(TREES[kind]) && kind !== 'pine';
  const slope = (x, n) => hypot(height(x + 2, n) - height(x - 2, n), height(x, n + 2) - height(x, n - 2)) / 4;
  // {x, n, yaw} of the species nearest to (x, n), or null if none was found in time.
  function seek(kind, x, n) {
    const {height: [low, high], group} = species[kind], until = performance.now() + LIMIT;
    if (group === 'water' || kind === 'newt') return lake(kind, x, n);
    const near = distance(kind, group), soars = SPECIES[kind]?.soars;
    let best = null, tried = 0;
    for (const [a, b] of outwards(x, n)) {
      const far = hypot(a - x, b - n) / WORTH;
      if (best && far > best.cost || !(++tried & 63) && performance.now() > until) break;
      if (a < EDGE || b < EDGE || a > width - EDGE || b > depth - EDGE) continue;
      const h = height(a, b);
      if (h < low || h > high) continue;
      const spot = find(kind, a, b);
      if (!spot) continue;
      if (slope(spot.x, spot.n) > .7 || street(spot.x, spot.n) < 10 || bridges.near(spot.x, spot.n, h, 8) || buildings.push({x: spot.x, n: spot.n}, 8).x !== spot.x) continue;
      const {yaw, fault} = soars ? sky(spot, near) : view(spot, near, tall(kind)), cost = far + fault;
      if (fault < (soars ? .8 : 2.5) && (!best || cost < best.cost)) best = {x: spot.x, n: spot.n, yaw, cost, fault};
    }
    return best;
  }
  // From afar only the rough ground is known: whether it is still as good a place now that one is there.
  function holds(kind, {x, n, yaw, fault}) {
    const spot = find(kind, x, n);
    return Boolean(spot) && view(spot, distance(kind, species[kind].group), tall(kind), yaw).fault < fault + .8;
  }
  return {seek, holds};
}
