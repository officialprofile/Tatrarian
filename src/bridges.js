// Road bridges and footbridges: a deck from bank to bank with railings.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {decode} from './paths.js';
import {segmentDistance} from './geo.js';

const WOOD = [.2, .135, .08], DECK = [WOOD, [.2, .15, .1], [.085, .087, .09]], CONCRETE = [.3, .3, .285], STEEL = [.2, .215, .22];
const NEAR = 3500, STEP = 1.5, KEY = 32, RAIL = .97, FOOT = 1.6, RAMP = .3;      // RAIL: where the railing stands, in shares of half the width; RAMP: how fast a ramp nears the ground
const STONE = [.16, .155, .145], GRAVEL = [.21, .155, .095], PLANK = .3, LONG = 90, SPAN = 40;      // a footpath on piles longer than LONG has a support every SPAN metres

// Ways cut in two in the middle of a bridge become one again.
function joined(list) {
  for (let i = 0; i < list.length; i++) for (let k = 0; k < list.length; k++) {
    const a = list[i], b = list[k], [x, n] = a.raw.at(-1);
    if (i === k || a.head[0] !== b.head[0]) continue;
    const meets = q => Math.hypot(q[0] - x, q[1] - n) < 1, turn = !meets(b.raw[0]);
    if (turn && !meets(b.raw.at(-1))) continue;
    const next = turn ? b.raw.toReversed() : b.raw;
    list[i] = {head: [a.head[0], Math.max(a.head[1], b.head[1]), a.head[2], b.head[turn ? 2 : 3]], raw: [...a.raw, ...next.slice(1)]};
    list.splice(k, 1);
    return joined(list);
  }
  return list;
}

// bridges: [kind, width, height at both ends, steps...] in decimetres (see pipeline/ways.py).
// stream(x, n): distance to the edge of the nearest stream, negative in the water.
export function createBridges(scene, terrain, uniforms, bridges, stream) {
  // cells: one mesh each, made when you come near.
  const cells = new Map(), buckets = new Map(), rails = new Map(), all = [], {size} = terrain;
  const file = (map, a, c, r, item) => {
    const found = new Set();
    for (const x of [a[0] - r, a[0] + r, c[0] - r, c[0] + r]) for (const n of [a[1] - r, a[1] + r, c[1] - r, c[1] + r]) found.add(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`);
    for (const k of found) { if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
  };
  const at = (map, x, n) => map.get(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`) || [];
  for (const b of joined(bridges.map(b => ({head: b.slice(0, 4), raw: decode(b.slice(4))})))) {
    const {raw, head} = b;
    // Both ends stand on the bank.
    for (const [end, next] of [[0, 1], [raw.length - 1, raw.length - 2]]) {
      const [x, n] = raw[end], l = Math.hypot(x - raw[next][0], n - raw[next][1]) || 1, ux = (x - raw[next][0]) / l, un = (n - raw[next][1]) / l;
      const dry = d => stream(x + ux * d, n + un * d) > .8, more = [...Array(12).keys()].find(d => dry(d) && dry(d + 1.5) && dry(d + 3)) ?? 0;
      raw[end] = [x + ux * more, n + un * more];
    }
    const whole = raw.reduce((s, q, i) => i ? s + Math.hypot(q[0] - raw[i - 1][0], q[1] - raw[i - 1][1]) : 0, 0), p = [];
    // A point every few metres, a little beyond both ends: [x, n, height].
    for (let i = 1, run = 0; i < raw.length; i++) {
      const [ax, an] = raw[i - 1], [bx, bn] = raw[i], l = Math.hypot(bx - ax, bn - an) || .01, n = Math.ceil(l / STEP);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const out = i === 1 && !k ? -1.2 : i === raw.length - 1 && k === n ? 1.2 : 0, t = k / n + out / l;
        p.push([ax + (bx - ax) * t, an + (bn - an) * t, (head[2] + (head[3] - head[2]) * Math.min(1, (run + l * k / n) / whole)) / 10 + .1]);
      }
      run += l;
    }
    const bridge = {p, kind: head[0], half: head[1] / 20, open: new Set()}, i = Math.floor(p[0][0] / size), j = Math.floor(p[0][1] / size), key = `${i}_${j}`;
    if (!cells.has(key)) cells.set(key, {i, j, list: [], under: new Map()});
    cells.get(key).list.push(bridge);
    for (const [x, n] of p) { const c = [Math.floor(x / size), Math.floor(n / size)]; cells.get(key).under.set(c.join(), c); }
    bridge.side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, (c[0] - a[0]) / l]; });
    bridge.edge = bridge.half + (bridge.kind === 2 || bridge.half > 2 ? .5 : .1);
    // Segments reach a little into each other: no gaps on the outer side of a bend.
    for (let i = 1; i < p.length; i++) file(buckets, p[i - 1], p[i], bridge.edge + 2, [p[i - 1], p[i], bridge.edge, i > 1 ? bridge.edge : 0, i < p.length - 1 ? bridge.edge : 0]);
    all.push(bridge);
  }
  // Height of the deck at a point of the bridge; a first guess until the ground there is known exactly.
  const level = q => q[3] ?? Math.max(q[2], terrain.height(q[0], q[1]) + .1);
  // The deck runs straight from support to support, above the ground and the waves everywhere under its whole width.
  function settle(bridge) {
    const {p, side, edge, kind} = bridge;
    const last = p.length - 1, at = [0], least = p.map(() => -Infinity), across = Math.ceil(edge / .4);
    for (let i = 1; i <= last; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const need = (i, t) => {
      let y = -Infinity;
      for (let k = -across; k <= across; k++) {
        const o = k / across * edge, [x, n] = [0, 1].map(m => { const e = m ? -1 : 1; return (p[i - 1][m] + side[i - 1][m] * o * e) * (1 - t) + (p[i][m] + side[i][m] * o * e) * t; });
        // Water stands highest in mid-stream, and wilder where it is steep.
        const h = terrain.height(x, n), wet = Math.max(0, Math.min(1, (1.4 - stream(x, n)) / 2)), steep = wet && Math.min(1, Math.hypot(terrain.height(x + 1, n) - h, terrain.height(x, n + 1) - h));
        y = Math.max(y, h + .07 + wet * (.9 + .7 * steep));
      }
      return y;
    };
    const steps = 4, ends = [[0, 1, 1], [last, last, 0]];
    for (const [end, i, first] of ends) for (let k = 0; k <= steps / 2; k++) least[end] = Math.max(least[end], need(i, first ? k / steps : 1 - k / steps));
    for (let i = 1; i <= last; i++) for (let k = 0; k <= steps; k++) {
      const t = k / steps, y = need(i, t);
      if (i > 1) least[i - 1] = Math.max(least[i - 1], y);
      if (i < last) least[i] = Math.max(least[i], y);
      if (i === 1 && t > .5) least[1] = Math.max(least[1], least[0] + (y - least[0]) / t);
      if (i === last && t < .5) least[last - 1] = Math.max(least[last - 1], least[last] + (y - least[last]) / (1 - t));
    }
    // The tightest line above all of them, from one support to the next.
    const slope = (a, c) => (least[c] - least[a]) / (at[c] - at[a]);
    let hull = [0], support = 0;
    for (let i = 1; i <= last; i++) {
      while (hull.length > 1 && slope(hull.at(-2), hull.at(-1)) <= slope(hull.at(-1), i)) hull.pop();
      hull.push(i);
      if (i < last && (kind || at[last] < LONG || at[i] - support < SPAN)) continue;
      for (let k = 1; k < hull.length; k++) for (let m = hull[k - 1]; m <= hull[k]; m++) p[m][3] = least[hull[k - 1]] + slope(hull[k - 1], hull[k]) * (at[m] - at[hull[k - 1]]);
      hull = [i];
      support = at[i];
    }
    // A ramp down to the path where the deck ends above it.
    bridge.ramps = [];
    for (const [end, next] of [[p[0], p[1]], [p[last], p[last - 1]]]) {
      const l = Math.hypot(end[0] - next[0], end[1] - next[1]) || 1, ux = (end[0] - next[0]) / l, un = (end[1] - next[1]) / l, out = d => [end[0] + ux * d, end[1] + un * d];
      const step = end[3] - terrain.height(end[0], end[1]);
      if (step < .2) continue;
      let d = .5;
      while (d < Math.min(6, step / RAMP) && stream(...out(d + .5)) > .3) d += .5;
      const foot = out(d);
      foot.push(0, terrain.height(...foot) + .04);
      bridge.ramps.push([end, foot, [un, ux]]);
      file(buckets, end, foot, edge + 2, [end, foot, edge, .1, 0]);
    }
  }
  // Railings, left open where another bridge joins or crosses at the same height, and inside sharp bends.
  const across = (a, c, y, [u, w, edge]) => {
    const dx = w[0] - u[0], dn = w[1] - u[1], l = Math.hypot(dx, dn) || .01;
    for (let k = 0; k <= 1; k += .1) {
      const x = a[0] + (c[0] - a[0]) * k - u[0], n = a[1] + (c[1] - a[1]) * k - u[1], t = (x * dx + n * dn) / l / l;
      if (t >= 0 && t <= 1 && Math.abs(x * dn - n * dx) / l < Math.max(edge - .35, edge * .5) && Math.abs(level(u) + (level(w) - level(u)) * t - y) < 1.5) return true;
    }
  };
  for (const bridge of all) for (let i = 1; i < bridge.p.length; i++) for (const e of [-1, 1]) {
    const {p, side, edge} = bridge, [a, c] = [i - 1, i].map(k => [p[k][0] + side[k][0] * edge * RAIL * e, p[k][1] - side[k][1] * edge * RAIL * e]);
    if (at(buckets, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2).some(q => across(a, c, level(p[i]), q))) bridge.open.add(i * e);
    else file(rails, a, c, 1, [a, c, p[i - 1], p[i], edge]);
  }
  // The sides of a footing.
  const footing = (s, a, b, w, thick) => {
    s.quad(b(w, -FOOT), a(w, -FOOT), a(w, -thick), b(w, -thick), STONE);
    s.quad(a(-w, -FOOT), b(-w, -FOOT), b(-w, -thick), a(-w, -thick), STONE);
  };
  function build(list) {
    list.forEach(settle);
    const o = list[0].p[0], origin = [o[0], o[2], -o[1]], s = new Solid();
    for (const {p, kind, half, side, open, ramps, edge: w} of list) {
      const at = p.map((q, i) => {
        const y = level(q) - origin[1];
        return (w, up) => [q[0] - origin[0] + side[i][0] * w, y + up, -q[1] - origin[2] + side[i][1] * w];
      });
      for (const [end, foot, across] of ramps) {
        const [a, b] = [end, foot].map(q => (w, up) => [q[0] - origin[0] + across[0] * w, q[3] - origin[1] + up, -q[1] - origin[2] + across[1] * w]);
        s.quad(a(-w, 0), a(w, 0), b(w, 0), b(-w, 0), kind ? DECK[kind] : GRAVEL);
        s.quad(b(w, -FOOT), a(w, -FOOT), a(w, 0), b(w, 0), STONE);
        s.quad(a(-w, -FOOT), b(-w, -FOOT), b(-w, 0), a(-w, 0), STONE);
        s.quad(b(-w, -FOOT), b(w, -FOOT), b(w, 0), b(-w, 0), STONE);
      }
      const road = kind === 2 || half > 2, edge = road ? CONCRETE : WOOD, thick = road ? .7 : .28, rail = road ? STEEL : WOOD, bar = road ? .09 : .1;
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1], b = at[i];
        // Planks of different age, or one smooth surface.
        const planks = kind ? 1 : Math.round(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / PLANK) || 1, on = (t, w) => a(w, 0).map((v, m) => v + (b(w, 0)[m] - v) * t);
        for (let k = 0; k < planks; k++) {
          const tone = kind ? 1 : .8 + .4 * Math.abs(Math.sin((i * 7 + k) * 12.9898) * 43758.5 % 1);
          s.quad(on(k / planks, -half), on(k / planks, half), on((k + 1) / planks, half), on((k + 1) / planks, -half), DECK[kind].map(v => v * tone));
        }
        s.quad(a(w, -thick), a(-w, -thick), b(-w, -thick), b(w, -thick), edge);
        // A stone footing under each end, and the end of the deck itself.
        if (i === 1) { s.quad(a(w, -FOOT), a(-w, -FOOT), a(-w, 0), a(w, 0), STONE); footing(s, a, b, w, thick); }
        if (i === at.length - 1) { s.quad(b(-w, -FOOT), b(w, -FOOT), b(w, 0), b(-w, 0), STONE); footing(s, a, b, w, thick); }
        for (const e of [-1, 1]) {
          const q = [a(w * e, -thick), b(w * e, -thick), b(w * e, .16), a(w * e, .16)], t = [a(half * e, .16), a(w * e, .16), b(w * e, .16), b(half * e, .16)], u = [a(half * e, 0), a(half * e, .16), b(half * e, .16), b(half * e, 0)];
          for (const face of [q, t, u]) s.quad(...(e > 0 ? face : face.reverse()), edge);
          if (open.has(i * e)) continue;
          for (const y of [.55, 1.05]) s.beam(a(w * e * RAIL, y), b(w * e * RAIL, y), bar, bar, rail);
          s.beam(b(w * e * RAIL, 0), b(w * e * RAIL, 1.05), bar, bar, rail);
          if (i === 1 || open.has((i - 1) * e)) s.beam(a(w * e * RAIL, 0), a(w * e * RAIL, 1.05), bar, bar, rail);
        }
      }
    }
    const shift = {value: new T.Vector3()}, mesh = new T.Mesh(s.done(), solidMaterial(uniforms, shift));
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return {mesh, shift, origin, radius: mesh.geometry.boundingSphere.radius};
  }

  return {
    all, settle,
    update(eye) {
      let one = true;
      for (const c of cells.values()) {
        const {i, j} = c, away = Math.hypot(Math.max(i * size - eye.x, 0, eye.x - (i + 1) * size), Math.max(j * size + eye.z, 0, -eye.z - (j + 1) * size));
        if (!c.built && one && away < NEAR && [...c.under.values()].every(q => terrain.fine(...q))) { c.built = build(c.list); one = false; }
        const b = c.built;
        if (!b) continue;
        b.mesh.visible = away < NEAR;
        b.shift.value.set(b.origin[0] - eye.x, b.origin[1] - eye.y, b.origin[2] - eye.z);
      }
    },
    // Height of the deck at (x, n), -Infinity where there is no bridge.
    deck(x, n) {
      let y = -Infinity;
      for (const [a, b, half, back, on] of at(buckets, x, n)) {
        const dx = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(dx, dn) || .01, d = ((x - a[0]) * dx + (n - a[1]) * dn) / l;
        if (d < -back || d > l + on || Math.abs((x - a[0]) * dn - (n - a[1]) * dx) / l > half) continue;
        y = Math.max(y, level(a) + (level(b) - level(a)) * Math.max(0, Math.min(1, d / l)));
      }
      return y;
    },
    // Is there a bridge within `gap` metres, too low to walk under at height y?
    near(x, n, y, gap) {
      return at(buckets, x, n).some(([a, b, half]) => segmentDistance(x, n, a[0], a[1], b[0], b[1]) < half + gap && level(a) < y + 3);
    },
    // Railings keep you on the bridge or off it: p, reached from `from`, is moved back to its side of them.
    // y: height of the feet, tall: of the body above them.
    rail(from, p, gap, y, tall) {
      for (let pass = 0; pass < 2; pass++) for (const [a, b, u, w, edge] of at(rails, p.x, p.n)) {
        const dx = b[0] - a[0], dn = b[1] - a[1], l = Math.hypot(dx, dn) || .01, along = q => ((q.x - a[0]) * dx + (q.n - a[1]) * dn) / l / l, off = q => ((q.x - a[0]) * dn - (q.n - a[1]) * dx) / l;
        const t = along(p), r = Math.min(gap, edge * .5);
        if (t < -r / l || t > 1 + r / l) continue;
        const h = level(u) + (level(w) - level(u)) * Math.max(0, Math.min(1, t));
        if (y > h + 1 || y + tall < h - .3) continue;
        if (t >= 0 && t <= 1) {
          const start = along(from), side = Math.sign(start >= 0 && start <= 1 ? off(from) : off(p)) || 1, d = off(p) * side;
          if (d < r) { p.x += dn / l * side * (r - d); p.n -= dx / l * side * (r - d); }
        } else {
          const post = t < 0 ? a : b, ex = p.x - post[0], en = p.n - post[1], d = Math.hypot(ex, en) || .01;
          if (d < r) { p.x = post[0] + ex / d * r; p.n = post[1] + en / d * r; }
        }
      }
      return p;
    }
  };
}
