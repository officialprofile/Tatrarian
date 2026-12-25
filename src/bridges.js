// Road bridges and footbridges: a deck from bank to bank with railings.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {decode} from './paths.js';

const WOOD = [.2, .135, .08], DECK = [WOOD, [.2, .15, .1], [.085, .087, .09]], CONCRETE = [.3, .3, .285], STEEL = [.2, .215, .22];
const NEAR = 3500, STEP = 3, KEY = 32;

// bridges: [kind, width, height at both ends, steps...] in decimetres (see pipeline/ways.py).
export function createBridges(scene, terrain, uniforms, bridges) {
  // cells: one mesh each, made when you come near.
  const cells = new Map(), buckets = new Map(), {size} = terrain;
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
    const bridge = {p, kind: b[0], half: b[1] / 20}, i = Math.floor(p[0][0] / size), j = Math.floor(p[0][1] / size), key = `${i}_${j}`;
    if (!cells.has(key)) cells.set(key, {i, j, list: []});
    cells.get(key).list.push(bridge);
    for (let i = 1; i < p.length; i++) {
      const [a, c] = [p[i - 1], p[i]], r = bridge.half + 1, found = new Set();
      for (const x of [a[0] - r, a[0] + r, c[0] - r, c[0] + r]) for (const n of [a[1] - r, a[1] + r, c[1] - r, c[1] + r]) found.add(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`);
      for (const k of found) { if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push([a, c, bridge.half]); }
    }
  }
  // Never below the ground it crosses.
  const level = q => Math.max(q[2], terrain.height(q[0], q[1]) + .1);

  function build(list) {
    const o = list[0].p[0], origin = [o[0], o[2], -o[1]], s = new Solid();
    for (const {p, kind, half} of list) {
      const at = p.map((q, i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, side = [(b[1] - a[1]) / l, (b[0] - a[0]) / l], y = level(q) - origin[1];
        return (w, up) => [q[0] - origin[0] + side[0] * w, y + up, -q[1] - origin[2] + side[1] * w];
      });
      const road = kind === 2 || half > 2, edge = road ? CONCRETE : WOOD, thick = road ? .7 : .28, rail = road ? STEEL : WOOD, w = half + (road ? .5 : .1), bar = road ? .09 : .1;
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1], b = at[i];
        s.quad(a(-half, 0), a(half, 0), b(half, 0), b(-half, 0), DECK[kind]);
        s.quad(a(w, -thick), a(-w, -thick), b(-w, -thick), b(w, -thick), edge);
        for (const e of [-1, 1]) {
          const q = [a(w * e, -thick), b(w * e, -thick), b(w * e, .16), a(w * e, .16)], t = [a(half * e, .16), a(w * e, .16), b(w * e, .16), b(half * e, .16)], u = [a(half * e, 0), a(half * e, .16), b(half * e, .16), b(half * e, 0)];
          for (const face of [q, t, u]) s.quad(...(e > 0 ? face : face.reverse()), edge);
          for (const y of [.55, 1.05]) s.beam(a(w * e * .97, y), b(w * e * .97, y), bar, bar, rail);
          s.beam(b(w * e * .97, 0), b(w * e * .97, 1.05), bar, bar, rail);
          if (i === 1) s.beam(a(w * e * .97, 0), a(w * e * .97, 1.05), bar, bar, rail);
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
      for (const [a, b, half] of buckets.get(`${Math.floor(x / KEY)}_${Math.floor(n / KEY)}`) || []) {
        const dx = b[0] - a[0], dn = b[1] - a[1], l = dx * dx + dn * dn || 1, t = ((x - a[0]) * dx + (n - a[1]) * dn) / l;
        if (t < 0 || t > 1 || Math.abs((x - a[0]) * dn - (n - a[1]) * dx) / Math.sqrt(l) > half) continue;
        y = Math.max(y, level(a) + (level(b) - level(a)) * t);
      }
      return y;
    }
  };
}
