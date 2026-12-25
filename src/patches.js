// Plants, stones and houses live in square patches that are filled once, ahead of
// the camera. Every instance appears and changes its level of detail at its own distance.
import * as T from 'three';
import {LIGHT, AIR, ROCK, PROJECT, PEEK} from './shading.js';

export function random(i, j) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise 0-1 with waves of the given length in metres.
export function noise(x, n, length) {
  const u = x / length, v = n / length, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
  return (random(i, j) * (1 - s) + random(i + 1, j) * s) * (1 - t) + (random(i, j + 1) * (1 - s) + random(i + 1, j + 1) * s) * t;
}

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

// Those that are visible from furthest away come first, so that a distant patch draws only its beginning.
const BINS = 32, order = seed => BINS - 1 - Math.floor(seed * 7.31 % 1 * BINS);
function sorted({slot, look, more, door, count}) {
  const at = new Uint32Array(BINS + 1), out = [slot, look, more, door].map(a => a && new Float32Array(count * 4));
  for (let k = 0; k < count; k++) at[order(look[k * 4 + 3]) + 1]++;
  for (let b = 0; b < BINS; b++) at[b + 1] += at[b];
  for (let k = 0; k < count; k++) {
    const to = at[order(look[k * 4 + 3])]++;
    [slot, look, more, door].forEach((a, m) => { if (a) for (let c = 0; c < 4; c++) out[m][to * 4 + c] = a[k * 4 + c]; });
  }
  return {slot: out[0], look: out[1], more: out[2], door: out[3]};
}

// levels: [{geometry, material, from, to}]; fill(pi, pn, size) returns {slot, look, count}
// and, for houses, more and door: four further numbers each per instance.
export function createPatches(scene, terrain, {size, levels, fill, margin = 10}) {
  const live = new Map(), radius = Math.max(...levels.map(l => l.to)) * (1 + MELT), across = terrain.size / size;
  let queue = [], last = {x: 1e9, n: 1e9, reach: 0};

  function drop(key, p) {
    for (const m of p.meshes) { scene.remove(m); m.geometry.dispose(); }
    live.delete(key);
  }

  function build(i, j) {
    const ci = Math.floor(i / across), cj = Math.floor(j / across), fine = terrain.fine(ci, cj);
    const filled = fill(i, j, size), {count} = filled, {slot, look, more, door} = sorted(filled), meshes = [];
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
    return {i, j, ci, cj, fine, meshes, count};
  }

  function clear() {
    for (const [key, p] of live) drop(key, p);
    queue = [];
    last = {x: 1e9, n: 1e9, reach: 0};
  }

  // points: where plants are needed; returns true while patches are still missing.
  function update(points, eye, reach, until) {
    const p0 = points[0], r = shown(radius, reach), max = [terrain.width / size, terrain.depth / size];
    const away = (i, j, p) => Math.hypot(Math.max(i * size - p.x, 0, p.x - (i + 1) * size), Math.max(j * size - p.n, 0, p.n - (j + 1) * size));
    const near = (i, j) => Math.min(...points.map(p => away(i, j, p)));
    if (queue.length || points.length > 1 || reach !== last.reach || Math.hypot(p0.x - last.x, p0.n - last.n) > size / 6 || terrain.grown !== last.grown) {
      last = {x: p0.x, n: p0.n, reach, grown: terrain.grown};
      const wanted = new Map();
      for (const p of points) {
        for (let j = Math.max(0, Math.floor((p.n - r) / size)); j <= Math.min(max[1] - 1, (p.n + r) / size); j++) {
          for (let i = Math.max(0, Math.floor((p.x - r) / size)); i <= Math.min(max[0] - 1, (p.x + r) / size); i++) {
            const key = j * 65536 + i, has = live.get(key), d = away(i, j, p);
            if (d < r && (!has || has.fine !== terrain.fine(has.ci, has.cj))) wanted.set(key, {key, i, j, d: has ? d + 200 : d});
          }
        }
      }
      queue = [...wanted.values()].sort((a, b) => a.d - b.d);
      for (const [key, p] of live) if (near(p.i, p.j) > r * 1.15 + 20) drop(key, p);
    }
    let made = 0;
    while (made < queue.length && performance.now() < until) {
      const {key, i, j} = queue[made++], old = live.get(key);
      const fresh = build(i, j);
      if (old) drop(key, old);
      live.set(key, fresh);
    }
    queue.splice(0, made);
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
    return queue.length > 0;
  }
  return Object.assign(update, {clear});
}
