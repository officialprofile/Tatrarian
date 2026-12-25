// Road bridges and footbridges: a deck from bank to bank with railings.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {decode} from './paths.js';

const WOOD = [.2, .135, .08], DECK = [WOOD, [.2, .15, .1], [.085, .087, .09]], CONCRETE = [.3, .3, .285], STEEL = [.2, .215, .22];
const NEAR = 3500, STEP = 3, KEY = 32, RAIL = .97;      // RAIL: where the railing stands, in shares of half the width

// bridges: [kind, width, height at both ends, steps...] in decimetres (see pipeline/ways.py).
export function createBridges(scene, terrain, uniforms, bridges) {
  // cells: one mesh each, made when you come near.
  const cells = new Map(), buckets = new Map(), rails = new Map(), all = [], {size} = terrain;
  const file = (map, a, c, r, item) => {
    const found = new Set();
    for (const x of [a[0] - r, a[0] + r, c[0] - r, c[0] + r]) for (const n of [a[1] - r, a[1] + r, c[1] - r, c[1] + r]) found.add(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`);
    for (const k of found) { if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
  };
  const at = (map, x, n) => map.get(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`) || [];
  for (const b of bridges) {
    const raw = decode(b.slice(4)), whole = raw.reduce((s, q, i) => i ? s + Math.hypot(q[0] - raw[i - 1][0], q[1] - raw[i - 1][1]) : 0, 0), p = [];
    // A point every few metres, a little beyond both ends: [x, n, height].
    for (let i = 1, run = 0; i < raw.length; i++) {
      const [ax, an] = raw[i - 1], [bx, bn] = raw[i], l = Math.hypot(bx - ax, bn - an) || .01, n = Math.ceil(l / STEP);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const out = i === 1 && !k ? -1.2 : i === raw.length - 1 && k === n ? 1.2 : 0, t = k / n + out / l;
        p.push([ax + (bx - ax) * t, an + (bn - an) * t, (b[2] + (b[3] - b[2]) * Math.min(1, (run + l * k / n) / whole)) / 10 + .1]);
      }
      run += l;
    }
    const bridge = {p, kind: b[0], half: b[1] / 20, open: new Set()}, i = Math.floor(p[0][0] / size), j = Math.floor(p[0][1] / size), key = `${i}_${j}`;
    if (!cells.has(key)) cells.set(key, {i, j, list: []});
    cells.get(key).list.push(bridge);
    bridge.side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, (c[0] - a[0]) / l]; });
    bridge.edge = bridge.half + (bridge.kind === 2 || bridge.half > 2 ? .5 : .1);
    for (let i = 1; i < p.length; i++) file(buckets, p[i - 1], p[i], bridge.edge + 1, [p[i - 1], p[i], bridge.edge]);
    all.push(bridge);
  }
  // Never below the ground it crosses.
  const level = q => Math.max(q[2], terrain.height(q[0], q[1]) + .1);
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
  function build(list) {
    const o = list[0].p[0], origin = [o[0], o[2], -o[1]], s = new Solid();
    for (const {p, kind, half, side, open, edge: w} of list) {
      const at = p.map((q, i) => {
        const y = level(q) - origin[1];
        return (w, up) => [q[0] - origin[0] + side[i][0] * w, y + up, -q[1] - origin[2] + side[i][1] * w];
      });
      const road = kind === 2 || half > 2, edge = road ? CONCRETE : WOOD, thick = road ? .7 : .28, rail = road ? STEEL : WOOD, bar = road ? .09 : .1;
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1], b = at[i];
        s.quad(a(-half, 0), a(half, 0), b(half, 0), b(-half, 0), DECK[kind]);
        s.quad(a(w, -thick), a(-w, -thick), b(-w, -thick), b(w, -thick), edge);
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
    update(eye) {
      let one = true;
      for (const c of cells.values()) {
        const {i, j} = c, away = Math.hypot(Math.max(i * size - eye.x, 0, eye.x - (i + 1) * size), Math.max(j * size + eye.z, 0, -eye.z - (j + 1) * size));
        if (!c.built && one && away < NEAR && terrain.fine(i, j)) { c.built = build(c.list); one = false; }
        const b = c.built;
        if (!b) continue;
        b.mesh.visible = away < NEAR;
        b.shift.value.set(b.origin[0] - eye.x, b.origin[1] - eye.y, b.origin[2] - eye.z);
      }
    },
    // Height of the deck at (x, n), -Infinity where there is no bridge.
    deck(x, n) {
      let y = -Infinity;
      for (const [a, b, half] of at(buckets, x, n)) {
        const dx = b[0] - a[0], dn = b[1] - a[1], l = dx * dx + dn * dn || 1, t = ((x - a[0]) * dx + (n - a[1]) * dn) / l;
        if (t < 0 || t > 1 || Math.abs((x - a[0]) * dn - (n - a[1]) * dx) / Math.sqrt(l) > half) continue;
        y = Math.max(y, level(a) + (level(b) - level(a)) * t);
      }
      return y;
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
