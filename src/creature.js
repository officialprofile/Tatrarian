// Bodies modelled like clay: tapered limbs melt into one skin (surface nets over a
// distance field), the skin follows a skeleton, and layered shells give it fur.
import * as T from 'three';
import {LIGHT, AIR} from './shading.js';
import {caster, OTHERS} from './shadows.js';

const {max, min, abs, floor, ceil, hypot, exp, log, sqrt} = Math;

// part: {bone, tag, a, b, r: [ra, rb], s: [sx, sy, sz], box: [hx, hy, hz], group, cut: true takes the shape away from its group}
// Negative groups are as soft as the body, but their skin never sticks to it.
// fine: true melts with its fine neighbours over a short distance only, for the features of a face.
const FINE = .4;
function distance(p, x, y, z) {
  if (p.box) {
    const qx = abs(x - p.a[0]) - p.box[0], qy = abs(y - p.a[1]) - p.box[1], qz = abs(z - p.a[2]) - p.box[2];
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - p.r[0];
  }
  const {a, d, l2, s} = p, wx = x - a[0], wy = y - a[1], wz = z - a[2];
  const t = l2 ? max(0, min(1, (wx * d[0] + wy * d[1] + wz * d[2]) / l2)) : 0;
  const vx = (wx - d[0] * t) / s[0], vy = (wy - d[1] * t) / s[1], vz = (wz - d[2] * t) / s[2];
  return (sqrt(vx * vx + vy * vy + vz * vz) - p.r[0] - (p.r[1] - p.r[0]) * t) * p.thin;
}

function prepare(parts) {
  for (const p of parts) {
    p.b ??= p.a;
    p.s ??= [1, 1, 1];
    p.r = Array.isArray(p.r) ? p.r : [p.r, p.r];
    p.d = p.b.map((v, i) => v - p.a[i]);
    p.l2 = p.d.reduce((n, v) => n + v * v, 0);
    p.thin = min(...p.s);
    p.lo = [0, 1, 2].map(i => min(p.a[i], p.b[i]) - (p.box ? p.box[i] + p.r[0] : max(...p.r) * p.s[i]));
    p.hi = [0, 1, 2].map(i => max(p.a[i], p.b[i]) + (p.box ? p.box[i] + p.r[0] : max(...p.r) * p.s[i]));
  }
}

// How deep a point lies under the skin: negative inside the body.
export function skinDepth(parts, blend) {
  prepare(parts);
  const skin = parts.filter(q => !q.group), sum = (list, p, k) => list.reduce((s, q) => s + exp(-distance(q, ...p) / k), 0), soft = skin.filter(q => !q.fine), fine = skin.filter(q => q.fine);
  return p => -blend * log(sum(soft, p, blend) + sum(fine, p, blend * FINE) ** FINE);
}

// Where a line from inside the body, starting at `from`, comes out through the skin.
export function surfacePoint(parts, blend, from, dir) {
  const depth = skinDepth(parts, blend), l = hypot(...dir), at = t => from.map((v, i) => v + dir[i] / l * t);
  let t = 0;
  while (depth(at(t)) < 0 && t < 3) t += blend * .08;
  return at(t);
}

// Runs a shape that is built in small steps to its end.
export function finish(steps) {
  for (;;) { const {done, value} = steps.next(); if (done) return value; }
}

export const sculpt = body => finish(sculpting(body));

// Building a body takes up to 0.3 s, so it stops at every `yield` to let a frame be drawn.
// sheets: thin parts given as ready triangles [{bone, tags, position, normal, index}], such as ears.
export function* sculpting({bones, parts, cell, blend, paint, sheets = []}) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  prepare(parts);
  for (const p of parts) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], p.lo[i]); hi[i] = max(hi[i], p.hi[i]); }
  const origin = lo.map(v => v - 3 * cell), n = hi.map((v, i) => ceil((v - origin[i]) / cell) + 4);
  const [nx, ny, nz] = n, size = nx * ny * nz, field = new Float32Array(size).fill(1);
  // Parts of one group melt together; groups only touch.
  for (const group of new Set(parts.map(p => p.group || 0))) {
    const k = blend / (group > 0 ? 3 : 1), sum = new Float32Array(size), reach = 5 * k + 2 * cell, own = parts.filter(q => (q.group || 0) === group), fine = own.some(q => q.fine) && new Float32Array(size);
    for (const p of own.filter(q => !q.cut)) {
      const into = p.fine ? fine : sum, soft = p.fine ? k * FINE : k;
      const from = p.lo.map((v, i) => max(0, floor((v - reach - origin[i]) / cell))), to = p.hi.map((v, i) => min(n[i] - 1, ceil((v + reach - origin[i]) / cell)));
      for (let c = from[2]; c <= to[2]; c++) {
        for (let b = from[1]; b <= to[1]; b++) for (let a = from[0]; a <= to[0]; a++) {
          into[(c * ny + b) * nx + a] += exp(-distance(p, origin[0] + a * cell, origin[1] + b * cell, origin[2] + c * cell) / soft);
        }
        yield;
      }
    }
    for (let i = 0; i < size; i++) {
      if (fine) sum[i] += fine[i] ** FINE;
      sum[i] = sum[i] > 1e-9 ? -k * log(sum[i]) : 1;
      if (i % 50000 === 0) yield;
    }
    for (const p of own.filter(q => q.cut)) {
      const [from, to] = [p.lo, p.hi].map(v => v.map((q, i) => max(0, min(n[i] - 1, ceil((q - origin[i]) / cell)))));
      for (let c = max(0, from[2] - 2); c <= to[2]; c++) for (let b = max(0, from[1] - 2); b <= to[1]; b++) for (let a = max(0, from[0] - 2); a <= to[0]; a++) {
        const i = (c * ny + b) * nx + a;
        sum[i] = max(sum[i], -distance(p, origin[0] + a * cell, origin[1] + b * cell, origin[2] + c * cell));
      }
    }
    for (let i = 0; i < size; i++) field[i] = min(field[i], sum[i]);
    yield;
  }

  // Surface nets: one vertex per cell that the skin passes through.
  const at = new Int32Array(size).fill(-1), position = [], normal = [], index = [], step = [1, nx, nx * ny];
  for (let c = 0; c < nz - 1; c++) for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++) {
    if (!a && !b) yield;
    const i = (c * ny + b) * nx + a;
    let mask = 0, x = 0, y = 0, z = 0, count = 0;
    const v = [];
    for (let q = 0; q < 8; q++) {
      const f = field[i + (q & 1) + (q >> 1 & 1) * step[1] + (q >> 2) * step[2]];
      v.push(f);
      if (f < 0) mask |= 1 << q;
    }
    if (!mask || mask === 255) continue;
    for (let q = 0; q < 8; q++) for (let ax = 0; ax < 3; ax++) {
      const o = q | 1 << ax;
      if (o === q || v[q] < 0 === v[o] < 0) continue;
      const t = v[q] / (v[q] - v[o]);
      x += (q & 1) + (ax === 0 ? t : 0);
      y += (q >> 1 & 1) + (ax === 1 ? t : 0);
      z += (q >> 2) + (ax === 2 ? t : 0);
      count++;
    }
    x /= count; y /= count; z /= count;
    const g = [0, 0, 0];
    for (let q = 0; q < 8; q++) {
      const wx = q & 1 ? x : 1 - x, wy = q >> 1 & 1 ? y : 1 - y, wz = q >> 2 ? z : 1 - z;
      g[0] += (q & 1 ? 1 : -1) * wy * wz * v[q];
      g[1] += (q >> 1 & 1 ? 1 : -1) * wx * wz * v[q];
      g[2] += (q >> 2 ? 1 : -1) * wx * wy * v[q];
    }
    const l = hypot(...g) || 1;
    at[i] = position.length / 3;
    position.push(origin[0] + (a + x) * cell, origin[1] + (b + y) * cell, origin[2] + (c + z) * cell);
    normal.push(g[0] / l, g[1] / l, g[2] / l);
  }
  for (let c = 1; c < nz - 1; c++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
    if (a === 1 && b === 1) yield;
    const i = (c * ny + b) * nx + a, inside = field[i] < 0;
    for (let ax = 0; ax < 3; ax++) {
      if (inside === field[i + step[ax]] < 0) continue;
      const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], quad = [at[i], at[i - u], at[i - u - w], at[i - w]];
      if (quad.some(q => q < 0)) continue;
      const [p, q, r, s] = inside ? quad : quad.reverse();
      index.push(p, q, r, p, r, s);
    }
  }

  const sheet = [];
  for (const s of sheets) {
    const from = position.length / 3;
    position.push(...s.position);
    normal.push(...s.normal);
    for (const i of s.index) index.push(from + i);
    s.tags.forEach((tag, i) => { sheet[from + i] = {tag, bone: s.bone}; });
  }
  const count = position.length / 3, names = bones.map(b => b.name), tint = new Float32Array(count * 3), fur = new Float32Array(count);
  const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4), colour = new T.Color();
  for (let i = 0; i < count; i++) {
    if (i % 100 === 0) yield;
    const p = position.slice(i * 3, i * 3 + 3), weight = new Float32Array(names.length);
    let best = 1e9, tag = sheet[i]?.tag, group;
    if (tag) weight[names.indexOf(sheet[i].bone)] = 1;
    else parts.map(q => { const v = q.cut ? 1 : distance(q, ...p); if (v < best) { best = v; tag = q.tag; group = q.group || 0; } return v; }).forEach((v, q) => { if ((parts[q].group || 0) === group || !(parts[q].group < 0) && !(group < 0)) weight[names.indexOf(parts[q].bone)] += exp(-(v - best) / (blend * .8)); });
    const top = [...weight.keys()].sort((a, b) => weight[b] - weight[a]).slice(0, 4), total = top.reduce((s, b) => s + weight[b], 0);
    top.forEach((b, j) => { skinIndex[i * 4 + j] = b; skinWeight[i * 4 + j] = weight[b] / total; });
    const [hex, hair = 1] = paint(p, normal.slice(i * 3, i * 3 + 3), tag);
    colour.set(hex);
    tint.set([colour.r, colour.g, colour.b], i * 3);
    fur[i] = hair;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('tint', new T.BufferAttribute(tint, 3));
  g.setAttribute('fur', new T.BufferAttribute(fur, 1));
  g.setAttribute('skinIndex', new T.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(skinWeight, 4));
  g.setIndex(index);
  return {geometry: g, bones};
}

// ---- drawing ----
const skinVertex = `
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec3 tint; attribute float fur; uniform float shell, hair;
  varying vec3 vTint, vNormal, vWorld, vRest; varying float vFur;
  void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    vec3 comb = vec3(0., -.35, -.94);
    comb -= normal * dot(comb, normal);
    vec3 transformed = position + (normal * (1. - shell * .45) + comb * shell * .95) * shell * hair * fur;
    #include <skinning_vertex>
    vTint = tint; vRest = position; vFur = fur;
    vNormal = normalize(mat3(modelMatrix) * objectNormal);
    vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
    vec4 seen = modelViewMatrix * vec4(transformed, 1.);
    gl_Position = projectionMatrix * seen;
    #ifdef SUNK
      // As near as the tips of the fur, which hide the skin otherwise.
      vec4 tip = projectionMatrix * vec4(seen.xyz * (1. - (hair + .004) / max(length(seen.xyz), .1)), 1.);
      gl_Position.z = tip.z / tip.w * gl_Position.w;
    #endif
  }`;
const skinFragment = `
  ${LIGHT} ${AIR}
  uniform float shell, strands, lit, wet, cloth, skin, level;
  varying vec3 vTint, vNormal, vWorld, vRest; varying float vFur;
  float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main(){
    #ifdef SUNK
      if (vWorld.y > level) discard;
    #endif
    vec3 q = vRest * strands, id = floor(q);
    float strand = hash(id);
    if (shell > 0.) {
      if (vFur < .02 || strand < shell * .92 || length(fract(q) - .5) > .8 * (1. - shell) + .12) discard;
    }
    vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld);
    // Short hair lies flat and even; long hair is ruffled.
    float ruffle = smoothstep(.2, 1., vFur);
    vec3 base = vTint * (.97 + (strand - .5) * mix(.14, .5, ruffle) * step(.02, vFur)) * mix(.55, 1.18, cloth > 0. ? .75 : shell);
    float bare = skin * (1. - step(.02, vFur));
    base = mix(base, vTint, bare);
    base *= 1. - .16 * cloth * texture2D(grain, vRest.xy * 5. + vRest.z * 3.).g;
    base *= 1. - .45 * wet;
    float direct = dot(n, sunDir), wrap = mix(.35, .08, cloth);
    vec3 light = sunColor * lit * max((direct + wrap) / (1. + wrap), 0.) + ambient() * (.62 + .38 * n.y);
    // Light shining through the tips of the fur.
    light += sunColor * lit * (1. - cloth) * pow(1. - max(dot(n, view), 0.), 3.) * max(dot(-view, sunDir) * .7 + .3, 0.) * .5;
    // Light seeps through skin and comes out red at the edge of the shadow.
    light += bare * sunColor * lit * vec3(.12, .03, .014) * smoothstep(-.35, .05, direct) * smoothstep(.55, .1, direct);
    light += bare * sunColor * lit * pow(max(dot(reflect(-view, n), sunDir), 0.), 14.) * .16;
    vec3 color = base * light + wet * sunColor * lit * pow(max(dot(reflect(-view, n), sunDir), 0.), 24.) * .05;
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #ifdef SUNK
      // Seen through the water above it.
      float path = (level - vWorld.y) / max(view.y, .22);
      gl_FragColor.rgb *= exp(-path * vec3(1.5, .35, .4));
      gl_FragColor.a = .9 * exp(-path * .75) * (1. - pow(1. - max(view.y, 0.), 5.)) * (.75 + .5 * texture2D(grain, vWorld.xz / 2.3 + time * .05).r);
    #endif
    #include <colorspace_fragment>
  }`;
export function embody({geometry, bones}, uniforms, {shells = 0, hair = .02, density = 260, cloth = 0, skin = 0, shadow = true} = {}) {
  const root = new T.Group(), joints = {}, list = bones.map(b => {
    const bone = new T.Bone(), parent = bones.find(q => q.name === b.parent);
    bone.name = b.name;
    bone.position.set(...b.at.map((v, i) => v - (parent ? parent.at[i] : 0)));
    bone.rest = b.at;
    return joints[b.name] = bone;
  });
  bones.forEach((b, i) => (b.parent ? joints[b.parent] : root).add(list[i]));
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(list), home = new T.Matrix4(), at = new T.Matrix4(), own = {level: {value: -1e9}, lit: {value: 1}, wet: {value: 0}};
  // Bones are placed relative to the body: so far from the middle of the map a graphics card loses whole millimetres.
  skeleton.update = () => {
    home.copy(root.matrixWorld).invert();
    list.forEach((bone, i) => at.multiplyMatrices(home, bone.matrixWorld).multiply(skeleton.boneInverses[i]).toArray(skeleton.boneMatrices, i * 16));
    if (skeleton.boneTexture) skeleton.boneTexture.needsUpdate = true;
  };
  const layer = material => {
    const m = new T.SkinnedMesh(geometry, material);
    m.frustumCulled = false;
    root.add(m);
    m.bindMode = T.DetachedBindMode;
    m.bind(skeleton, new T.Matrix4());
    return m;
  };
  const coat = (shell, more) => layer(new T.ShaderMaterial({vertexShader: skinVertex, fragmentShader: skinFragment, ...more,
    uniforms: {...uniforms, ...own, shell: {value: shell}, hair: {value: shells ? hair : 0}, strands: {value: density}, cloth: {value: cloth}, skin: {value: skin}}}));
  const coats = [];
  for (let k = 0; k <= shells; k++) coats.push(coat(shells ? k / shells : 0));
  let sunk = null;
  if (shadow) layer(caster).layers.set(OTHERS);
  // What is below the surface of the water, drawn over it.
  function submerge(level) {
    own.level.value = level;
    if (level > 0) (sunk ??= coat(0, {defines: {SUNK: 1}, transparent: true})).renderOrder = 3;
    if (sunk) sunk.visible = level > 0;
  }
  return {root, joints, own, submerge,
    // light: 0 in shade, 1 in the sun; fur is drawn only close by.
    shade(light, near) {
      own.lit.value = light;
      coats.forEach((m, k) => { m.visible = !k || near < 14 || near < 30 && k % 3 === 0; });
    },
    dispose() { root.traverse(o => { if (o.material !== caster) o.material?.dispose(); }); }
  };
}

// Glossy bead for eyes and noses.
export function bead(uniforms, radius, hex, scale = [1, 1, 1]) {
  const m = new T.Mesh(new T.SphereGeometry(radius, 12, 8).scale(...scale), new T.ShaderMaterial({
    uniforms: {...uniforms, hue: {value: new T.Color(hex)}},
    vertexShader: `varying vec3 vN, vWorld; void main(){ vN = mat3(modelMatrix) * normal; vWorld = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `${LIGHT} ${AIR} uniform vec3 hue; varying vec3 vN, vWorld; void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld);
      vec3 c = hue * (sunColor * max(dot(n, sunDir), 0.) + ambient()) + vec3(.9) * pow(max(dot(reflect(-v, n), normalize(sunDir + vec3(0., .4, 0.))), 0.), 24.) * (sunColor * .4 + skyColor * .5);
      gl_FragColor = vec4(air(c, vWorld), 1.);
      #include <colorspace_fragment>
    }`}));
  return m;
}
