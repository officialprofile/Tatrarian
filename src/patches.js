// Plants, stones and houses live in square patches that are filled once, ahead of
// the camera. Every instance appears and changes its level of detail at its own distance.
import * as T from 'three';
import {LIGHT, AIR, ROCK, PROJECT, PEEK} from './shading.js';
import {BINS, sorted} from './lattice.js';

export {noise, random} from './lattice.js';

// slot: position and size in metres; look: turn, lean x, lean z, seed.
// range: the level is shown from x-y to z-w metres from the camera. Levels melt into each other pixel by
// pixel, always at full size; only the last one (soft > 0) shrinks away over `soft` metres.
const MELT = .1, NEAR = 100;
// Slow machines (reach < 1) shorten only what lies beyond NEAR metres.
const shown = (d, reach) => d < NEAR ? d : NEAR + (d - NEAR) * reach;
export const INSTANCE = `
  attribute vec4 slot, look, more;
  uniform vec4 range, camp[3]; uniform float soft, reach;
  varying vec2 vMelt;
  float presence(){
    // Nothing grows under the campfire or the tent, or in the mouth of a cave; the house one is in is not seen from inside.
    if (distance(slot.xz, camp[0].xz) < camp[0].w || distance(slot.xz, camp[1].xz) < camp[1].w || distance(slot.xz, camp[2].xz) < camp[2].w) { vMelt = vec2(0.); return 0.; }
    float d = distance(cameraPosition, slot.xyz), seed = fract(look.w * 7.31), a = mix(range.x, range.y, seed), b = mix(range.z, range.w, seed);
    d = d < ${NEAR}. ? d : ${NEAR}. + (d - ${NEAR}.) / reach;
    vMelt = vec2(a > 0. ? smoothstep(a * ${1 - MELT}, a * ${1 + MELT}, d) : 1., soft > 0. ? 0. : smoothstep(b * ${1 - MELT}, b * ${1 + MELT}, d));
    return vMelt.x > 0. && vMelt.y < 1. ? soft > 0. ? clamp((b - d) / soft, 0., 1.) : 1. : 0.;
  }
  vec3 turned(vec3 v){ float c = cos(look.x), s = sin(look.x); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`;

// cut: the edges come from the transparency of a picture.
export function material(uniforms, {range, soft = 0, vertex, fragment, side = T.FrontSide, own = {}, cut = false}) {
  return new T.ShaderMaterial({side, alphaToCoverage: cut,
    uniforms: {...uniforms, range: {value: new T.Vector4(...range)}, soft: {value: soft}, ...own},
    vertexShader: `${LIGHT} ${PROJECT} ${INSTANCE}\n${vertex}`,
    fragmentShader: `${LIGHT} ${AIR} ${ROCK} ${PEEK}\n${fragment}`});
}

// levels: [{geometry, material, from, to}]; fill(pi, pn) returns {slot, look, count}
// and, for houses, more and door: four further numbers each per instance.
// With a nursery the patches are filled by its worker, and `name` says with what (patches in growth.js).
export function createPatches(scene, terrain, {size, levels, fill, margin = 10, nursery, name, snow = () => 0}) {
  const live = new Map(), sent = new Map(), radius = Math.max(...levels.map(l => l.to)) * (1 + MELT), across = terrain.size / size;
  // What is seen only from afar can wait; what is seen from further away shows more when it is missing.
  const nearest = Math.min(...levels.map(l => l.from)) * (1 - MELT), weight = 1 / Math.sqrt(radius);
  let queue = [], last = {x: 1e9, n: 1e9, reach: 0};

  function drop(key, p) {
    for (const m of p.meshes) { scene.remove(m); m.geometry.dispose(); }
    live.delete(key);
  }

  function build({i, j, detail}, {slot, look, more, door, count}) {
    const meshes = [];
    if (count) {
      let lo = Infinity, hi = -Infinity;
      for (let k = 1; k < count * 4; k += 4) { lo = Math.min(lo, slot[k]); hi = Math.max(hi, slot[k]); }
      const a = new T.InstancedBufferAttribute(slot, 4), b = new T.InstancedBufferAttribute(look, 4);
      const ball = new T.Sphere(new T.Vector3((i + .5) * size, (lo + hi) / 2, -(j + .5) * size),
        Math.hypot(size / 2, size / 2, (hi - lo) / 2) + margin);
      for (const l of levels) {
        const g = new T.InstancedBufferGeometry();
        for (const name in l.geometry.attributes) g.setAttribute(name, l.geometry.attributes[name]);
        g.setIndex(l.geometry.index);
        g.setAttribute('slot', a);
        g.setAttribute('look', b);
        if (more) g.setAttribute('more', new T.InstancedBufferAttribute(more, 4));
        if (door) g.setAttribute('door', new T.InstancedBufferAttribute(door, 4));
        g.instanceCount = count;
        g.boundingSphere = ball;
        const mesh = new T.Mesh(g, l.material);
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        meshes.push(mesh);
      }
    }
    return {i, j, detail, meshes, count};
  }
  function place(patch, filled) {
    const old = live.get(patch.key);
    if (old) drop(patch.key, old);
    live.set(patch.key, build(patch, filled));
  }

  function clear() {
    for (const [key, p] of live) drop(key, p);
    queue = [];
    sent.clear();
    last = {x: 1e9, n: 1e9, reach: 0};
  }

  // points: where plants are needed (late: only when there is nothing else to do; ahead: on the way there).
  // Returns true while patches are still missing.
  function update(places, eye, reach, until, speed = 0) {
    // At great speed small things are gone before they could be seen.
    const p0 = places[0], r = shown(radius, reach), rest = speed > radius * 1.5, max = [terrain.width / size, terrain.depth / size];
    // Look ahead, but leave no gap between here and there.
    const points = places.map(p => {
      const k = p.ahead ? Math.min(1, r / (Math.hypot(p.x - p0.x, p.n - p0.n) || 1)) : 1;
      return k < 1 ? {x: p0.x + (p.x - p0.x) * k, n: p0.n + (p.n - p0.n) * k} : p;
    });
    const away = (i, j, p) => Math.hypot(Math.max(i * size - p.x, 0, p.x - (i + 1) * size), Math.max(j * size - p.n, 0, p.n - (j + 1) * size));
    const near = (i, j) => Math.min(...points.map(p => away(i, j, p)));
    if (queue.length || points.length > 1 || reach !== last.reach || rest !== last.rest || Math.hypot(p0.x - last.x, p0.n - last.n) > size / 6 || terrain.grown !== last.grown) {
      last = {x: p0.x, n: p0.n, reach, rest, grown: terrain.grown};
      const wanted = new Map();
      if (!rest) for (const p of points) {
        for (let j = Math.max(0, Math.floor((p.n - r) / size)); j <= Math.min(max[1] - 1, (p.n + r) / size); j++) {
          for (let i = Math.max(0, Math.floor((p.x - r) / size)); i <= Math.min(max[0] - 1, (p.x + r) / size); i++) {
            const d = away(i, j, p);
            if (d >= r) continue;
            const key = j * 65536 + i, has = live.get(key), detail = terrain.detail(Math.floor(i / across), Math.floor(j / across));
            if (has?.detail >= detail || sent.get(key)?.detail >= detail) continue;
            // Nearest first; what stands on the coarse ground of the overview has to be planted again later.
            const rank = Math.max(d, nearest) * weight + (has ? 4 : 0) + (detail ? 0 : 6) + (p.late ? 100 : 0);
            if (!(wanted.get(key)?.rank <= rank)) wanted.set(key, {key, i, j, detail, rank});
          }
        }
      }
      queue = [...wanted.values()].sort((a, b) => a.rank - b.rank);
      for (const [key, p] of live) if (near(p.i, p.j) > r * 1.15 + 20) drop(key, p);
    }
    if (!nursery) while (queue.length && performance.now() < until) { const p = queue.shift(); place(p, sorted(fill(p.i, p.j))); }
    for (const p of live.values()) {
      if (!p.meshes.length) continue;
      const close = away(p.i, p.j, {x: eye.x, n: -eye.z}), ball = p.meshes[0].geometry.boundingSphere;
      const low = Math.max(close, ball.center.distanceTo(eye) - ball.radius), high = low + ball.radius * 2;
      p.meshes.forEach((m, k) => {
        const {from, to, material: {uniforms: {range: {value: r}}}} = levels[k], first = shown(r.z * (1 + MELT), reach), last = shown(to * (1 + MELT), reach);
        m.visible = low < last && high > shown(from * (1 - MELT), reach);
        // One bin more than the share of instances that reach this far.
        m.geometry.instanceCount = Math.min(p.count, Math.ceil(p.count * (Math.min(1, (last - low) / (last - first)) + 2 / BINS)));
      });
    }
    return queue.length + sent.size > 0;
  }
  nursery?.join({name, snow, first: () => queue[0],
    take() { const p = queue.shift(); sent.set(p.key, p); return p; },
    // A patch that was ordered again, or forgotten, in the meantime is not wanted any more.
    place(patch, filled) { if (sent.get(patch.key) === patch) { sent.delete(patch.key); place(patch, filled); } }});
  return Object.assign(update, {clear});
}
