// The caves that tourists may enter: their walls, dripstones, chains and lamps inside, and their mouths on the hillside.
// The passages come from pipeline/caves.py, the shape of the rock from field.js.
import * as T from 'three';
import {LIGHT, AIR, ROCK} from './shading.js';
import {PLACE, Solid, solidMaterial} from './solid.js';
import {createField, skin} from './field.js';
import {random} from './patches.js';

const {sin, cos, PI, min, max, hypot, floor, sqrt, abs} = Math, {clamp} = T.MathUtils;
const BLOCK = 5.12, CELLS = 16, NEAR = 75, STEEL = [.2, .21, .22], RUST = [.16, .1, .06], LAMP = [1.5, 1.15, .7];
// Deeper than this nothing of the world outside is seen any more.
const DEEP = 34;
export const INSIDE = 5;           // the layer that is drawn there

// tone: white coat of moonmilk or dripstone, brown stain, trodden floor, open space around (0 in corners);
// glow: daylight from the openings, electric light, metres out of the nearest opening.
const vertex = `${LIGHT} ${PLACE}
  attribute vec4 tone; attribute vec3 glow; varying vec4 vTone; varying vec3 vNormal, vPlace, vGlow;
  void main(){ vTone = tone; vGlow = glow; vNormal = normal; vPlace = position; gl_Position = place(position); }`;
const fragment = `${LIGHT} ${AIR} ${ROCK.replace('varying vec3 vRel;', '')} varying vec3 vRel, vWorld, vNormal, vPlace, vGlow; varying vec4 vTone;
  uniform vec4 daylight, strata, has; uniform vec3 tint;
  // Hollows and lumps a few centimetres wide: the slope of the picture's cells at q, seen from the side n faces.
  vec3 cells(vec2 q, vec3 a){
    const float e = .004; float h = texture2D(grain, q).a; vec2 s = (vec2(texture2D(grain, q + vec2(e, 0.)).a, texture2D(grain, q + vec2(0., e)).a) - h) / e / 28.;
    return a.y > max(a.x, a.z) ? vec3(s.x, 0., s.y) : a.x > a.z ? vec3(0., s.y, s.x) : vec3(s, 0.); }
  // Flat cracks across n, some of those that stand w metres apart, open here and closed there.
  float crack(vec3 n, float w, vec2 q, float d){
    float s = dot(vPlace, n) / w + (texture2D(grain, q / 1.3).r - .5) * .1, k = floor(s + .5), lot = fract(sin(k * 78.233 + w) * 43758.5453);
    return step(.45, lot) * smoothstep(.004 + .008 * lot + d * .0012, .001, abs(s - k) * w) * smoothstep(.47, .58, texture2D(grain, q / 5.9 + lot).b); }
  void main(){
    if (vGlow.z > .5 * texture2D(grain, vPlace.xy / 3.1 + vPlace.z / 3.7).r + .2 * texture2D(grain, vPlace.zy / .9).b - .3) discard;
    vec3 n = normalize(vNormal), g, view = normalize(-vRel), p = vPlace * 1.7; float d = length(vRel);
    vec3 stone = rock(p, n, dFdx(vRel) * 1.7, dFdy(vRel) * 1.7, g) * tint, a = abs(n);
    vec4 fine = texture2D(grain, vPlace.xz / 1.9 + vPlace.y * .31), wide = texture2D(grain, vec2(vPlace.x + vPlace.z, vPlace.y * 1.6) / 11.);
    vec2 q = a.y > max(a.x, a.z) ? vPlace.xz : a.x > a.z ? vPlace.zy : vPlace.xy;
    // Beds one on another: each a little lighter or darker, with a worn seam between them.
    float level = dot(vPlace, strata.xyz) / strata.w; level += .3 * sin(level * 2.4) + .17 * sin(level * 5.3 + 1.) + (wide.r - .5) * .4;
    float layer = floor(level + .5), off = level - layer, lot = fract(sin(layer * 12.9898) * 43758.5453), worn = .15 + .85 * lot * lot;
    float seam = has.x * worn * smoothstep(.06 + .1 * fine.a, .0, abs(off));
    stone *= (1. - .34 * seam) * (1. + .5 * has.x * (fract(lot * 7.31) - .5));
    // Every bed stands out in the middle and falls back to its edges.
    g += strata.xyz * has.x * (off * abs(off) * 1.6 + sign(off) * seam * .35);
    // Cracks healed with white calcite.
    float vein = has.y * min(crack(vec3(.79, .34, .5), .47, q, d) + crack(vec3(-.33, .52, .79), .71, q, d) + .6 * crack(vec3(.42, -.78, .46), .31, q, d), 1.);
    stone = mix(stone, vec3(.46, .44, .4), vein * .55);
    // White moonmilk and flowstone, with ochre bands where iron came down with the water.
    float coat = smoothstep(.25, .75, vTone.x + (wide.r - .5) * .8 * step(.01, vTone.x));
    vec3 pale = mix(vec3(.62, .58, .5), vec3(.42, .27, .13), smoothstep(.45, .75, vTone.y + (texture2D(grain, vec2(vPlace.x * .3 + vPlace.z * .21, vPlace.y * .05)).r - .5) * 1.1)) * (.72 + .4 * fine.b);
    vec3 base = mix(stone, pale, coat);
    // Clay and grit on the floor, packed hard where people walk.
    float bed = smoothstep(.62, .85, n.y) * smoothstep(-.1, .25, vTone.w);
    vec3 clay = mix(vec3(.15, .105, .065), vec3(.21, .195, .17), vTone.z) * (.55 + .5 * fine.b + .35 * fine.a);
    float near = smoothstep(9., 3., d), gravel = has.w * bed * smoothstep(.4, .62, texture2D(grain, vPlace.xz / 4.3).b);
    if (gravel > 0.) { float c = texture2D(grain, vPlace.xz / 2.6).a; clay = mix(clay, tint * mix(.1, .23, texture2D(grain, vPlace.xz / 1.1).b) * smoothstep(.3, .75, c), gravel); }
    base = mix(base, clay, bed * mix(.85, .55, coat) );
    // Scallops in the walls, pebbles under the feet.
    if (near > 0.) {
      g += near * gravel * 1.2 * cells(vPlace.xz / 2.6, vec3(0., 1., 0.));
      g -= near * has.z * (1. - bed) * (1. - coat) * smoothstep(.35, .6, wide.b) * .55 * cells(q / 1.6, a);
    }
    vec3 nr = rough(n, g * mix(1., .35, coat) * mix(1., .5, bed));
    float open = mix(.32, 1., clamp(vTone.w, 0., 1.)), damp = mix(.35, 1., smoothstep(.35, .7, wide.r)) * (1. - bed * .5);
    vec3 sky = (skyColor * .9 + sunColor * .16) * vGlow.x * (.65 + .35 * nr.y), light = (sky + vec3(1., .72, .42) * vGlow.y * (.7 + .3 * dot(nr, n))) * open + vec3(.0035, .004, .005);
    vec3 shine = vec3(0.);
    if (lamp.w > 0.) {
      vec3 at = mat3(viewMatrix) * vRel, v = at - lamp.xyz, nv = mat3(viewMatrix) * nr; float l = length(v), c = dot(v / l, beam), face = max(-dot(nv, v / l), 0.);
      float cone = smoothstep(.72, .975, c) + .09 * smoothstep(.1, .8, c);
      vec3 lit = vec3(1., .96, .88) * lamp.w * cone * face / (1. + l * l * .035);
      // What the lit wall throws back fills the rest of the passage.
      light += lit + vec3(1., .9, .76) * lamp.w * .055 * open * (.6 + .4 * face) / (1. + l * l * .03);
      shine += lit * pow(max(dot(reflect(v / l, nv), -normalize(at)), 0.), 24.) * damp * .35;
    }
    vec3 color = base * light + shine;
    // The shadow at the feet.
    vec3 foot = vRel - (body - cameraPosition); color *= 1. - .55 * exp(-dot(foot.xz, foot.xz) * 7.) * exp(-abs(foot.y) * 5.) * step(.5, n.y);
    // Damp air.
    color = mix(color, vec3(.012, .014, .016) * (1. + 8. * vGlow.y) + sky * .04, 1. - exp(-d * .012));
    float seen = dot(color, vec3(.3, .55, .15));
    gl_FragColor = vec4(blend(color), 1.);
    #include <colorspace_fragment>
  }`.replace('uniform vec4 daylight, ', 'uniform vec3 body; uniform vec4 ');
// Still water: the lamps and the walls in it.
const poolFragment = `${LIGHT} ${AIR} varying vec3 vRel, vWorld, vNormal, vPlace, vGlow; varying vec4 vTone;
  void main(){
    vec2 s = vec2(texture2D(grain, vPlace.xz / 2.3 + time * .012).b, texture2D(grain, vPlace.zx / 1.9 - time * .015).b) - .5;
    vec3 n = normalize(vec3(s.x * .06, 1., s.y * .06)), view = normalize(-vRel); float edge = pow(1. - max(dot(n, view), 0.), 4.);
    vec3 color = vec3(.012, .03, .03) + edge * (vec3(1., .75, .45) * vGlow.y * .25 + skyColor * vGlow.x * .3);
    if (lamp.w > 0.) { vec3 at = mat3(viewMatrix) * vRel, v = at - lamp.xyz; float l = length(v); color += vec3(1., .96, .9) * lamp.w * smoothstep(.7, .97, dot(v / l, beam)) * (.05 + pow(max(dot(reflect(v / l, mat3(viewMatrix) * n), -normalize(at)), 0.), 90.) * 1.5) / (1. + l * l * .03); }
    gl_FragColor = vec4(color, .55 + .4 * edge);
    #include <colorspace_fragment>
  }`;
// The mouth seen from the hillside: rock in the light of day, night further in.
const mouthVertex = `${LIGHT} ${PLACE} attribute float deep; varying vec3 vNormal, vPlace; varying float vDeep, vLit;
  void main(){ vNormal = normal; vPlace = position; vDeep = deep; gl_Position = place(position); vLit = sunlit(vWorld); }`;
const mouthFragment = `${LIGHT} ${AIR} ${ROCK.replace('varying vec3 vRel;', '')} varying vec3 vRel, vWorld, vNormal, vPlace; varying float vDeep, vLit;
  void main(){
    vec3 n = normalize(vNormal), g, base = rock(vPlace * 1.4, n, dFdx(vRel) * 1.4, dFdy(vRel) * 1.4, g) * vec3(1.12, 1.07, .98); n = rough(n, g);
    float dark = exp(-max(vDeep, 0.) * 2.1) * smoothstep(3., 1.6, vDeep), snow = smoothstep(snowLine - 60., snowLine + 60., vWorld.y) * smoothstep(.55, .8, n.y) * step(vDeep, .05);
    vec3 color = mix(base, vec3(.55, .59, .66), snow) * (sunColor * max(dot(n, sunDir), 0.) * vLit * uncovered(vRel) * step(vDeep, .4) + ambient() * (.5 + .5 * n.y)) * dark;
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

export function createCaves(scene, terrain, uniforms, list) {
  const caves = list.map(c => ({...c, at: new T.Vector3(c.at[0], c.at[2], -c.at[1]), shift: {value: new T.Vector3()}, field: null, meshes: [], jobs: null}));
  const kinds = {};           // materials, made when first needed

  function dress(cave, mesh) {
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.layers.set(INSIDE);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    mesh.userData.ball = mesh.geometry.boundingSphere;
    scene.add(mesh);
    cave.meshes.push(mesh);
    return mesh;
  }
  const look = cave => {
    const {bed: [azimuth, dip, thick], tint, has} = cave.rock, a = azimuth * PI / 180, d = dip * PI / 180;
    return cave.look ??= new T.ShaderMaterial({vertexShader: vertex, fragmentShader: fragment, uniforms: {...uniforms, shift: cave.shift, tint: {value: tint}, has: {value: has}, strata: {value: [sin(d) * sin(a), cos(d), -sin(d) * cos(a), thick]}}});
  };

  // Everything about the cave that takes a moment: made on the first visit.
  function open(cave) {
    if (cave.field) return cave;
    const f = cave.field = createField(cave), ways = f.doors.filter(d => d.kind !== 'window');
    cave.exits = f.doors.filter(d => d.kind === 'door');
    cave.day = f.doors.map(d => ({d, far: f.paths([d.k]).far}));
    cave.out = f.paths(ways.map(d => d.k)).far;
    // Electric lamps low on the walls, first to the left, then to the right.
    cave.bulbs = [];
    if (cave.lit) for (const t of f.tubes) {
      if (t.ends.length < 2) continue;
      for (let i = 0, n = max(1, Math.round(sqrt(t.l3) / 7.5)); i < n; i++) {
        const u = (i + .5) / n, side = (cave.bulbs.length % 2 ? 1 : -1) * max(.3, t.half - .35), x = t.ax + t.dx * u + t.dn / (t.run || 1) * side, m = t.an + t.dn * u - t.dx / (t.run || 1) * side, y = t.ay + t.dy * u + .5;
        if (f.at(x, y, m) < -.05) cave.bulbs.push([x, y, m, 1.6 + t.high * .5]);
      }
    }
    return cave;
  }
  // Light at a point with normal n: from the openings, and from the lamps it sees.
  function shine(cave, x, y, n, normal) {
    const f = cave.field, on = f.nearest(x, y, n);
    let day = 0;
    for (const {d, far} of cave.day) {
      const [a, b] = on.t.ends, along = sqrt(on.t.l3), way = min(far[a] + along * on.u, far[b] + along * (1 - on.u)), wide = min(3, sqrt(d.half * d.high));
      if (way < 60) day += (d.kind === 'window' ? .35 : 1) / (1 + (max(0, way - wide) / (wide * 2.2)) ** 2) * (d.kind === 'shaft' ? 1.4 : 1);
    }
    let glow = 0;
    for (const [bx, by, bn, power] of cave.bulbs) {
      const dx = bx - x, dy = by - y, dn = bn - n, l = hypot(dx, dy, dn);
      if (l > 13) continue;
      const face = normal ? max(0, (dx * normal[0] + dy * normal[1] + dn * normal[2]) / l) * .85 + .15 : .6;
      let free = 1;
      for (let i = 1; i < 5 && free > 0; i++) { const t = (.25 + l * i / 5) / l; if (t < 1) free = min(free, clamp(.5 - f.at(x + dx * t, y + dy * t, n + dn * t) * 4, 0, 1)); }
      glow += face * (free * .92 + .08) * power / (1 + l * l * .55);
    }
    return [min(1, day), glow];
  }
  const local = (list, k) => [list[k * 3], list[k * 3 + 1], list[k * 3 + 2]];

  // One block of rock wall.
  function block(cave, corner) {
    const f = cave.field, s = skin(f.at, corner, BLOCK / CELLS, CELLS);
    // Nothing is drawn outside the openings.
    const beyond = (x, y, n) => { let out = -9; for (const o of f.doors) if (hypot(x - o.x, n - o.n) < 9 && abs(y - o.y) < 9) out = max(out, o.kind === 'shaft' ? y - o.y - 3 : (x - o.x) * o.s + (n - o.n) * o.c); return out; };
    if (!s || !s.index.length) return null;
    const count = s.points.length / 3, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), tone = new Float32Array(count * 4), glow = new Float32Array(count * 3), index = [];
    for (let k = 0; k < count; k++) {
      const [x, y, n] = local(s.points, k), [gx, gy, gn] = f.slope(x, y, n, .1), l = -hypot(gx, gy, gn) || -1, N = [gx / l, gy / l, gn / l], on = f.nearest(x, y, n), {t} = on;
      const aside = hypot(x - t.ax - t.dx * on.u, n - t.an - t.dn * on.u), style = t.style, up = (y - t.ay - t.dy * on.u) / t.high;
      position.set([x, y, -n], k * 3);
      normal.set([N[0], N[1], -N[2]], k * 3);
      tone.set([(style.includes('m') ? .8 : 0) + (style.includes('d') ? .55 + .2 * sin(x * 1.3 + n) : 0), style.includes('d') ? .55 : .15, style.includes('c') || style.includes('s') && !style.includes('b') || style.includes('d') && aside < .8 ? 1 : aside < .55 ? .4 : 0,
        clamp(-f.at(x + N[0] * .55, y + N[1] * .55, n + N[2] * .55) / .5, 0, 1) * (up < 0 ? .6 : 1)], k * 4);
      glow.set([...shine(cave, x + N[0] * .15, y + N[1] * .15, n + N[2] * .15, N), beyond(x, y, n)], k * 3);
    }
    // North is -z, so the corners go round the other way.
    for (let i = 0; i < s.index.length; i += 3) { const [a, b, c] = s.index.slice(i, i + 3); if (min(glow[a * 3 + 2], glow[b * 3 + 2], glow[c * 3 + 2]) < .6) index.push(a, c, b); }
    if (!index.length) return null;
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['tone', tone, 4], ['glow', glow, 3]]) g.setAttribute(name, new T.BufferAttribute(data, size));
    g.setIndex(index);
    g.computeBoundingSphere();
    return dress(cave, new T.Mesh(g, look(cave)));
  }

  // Dripstones along passage t: from the roof, from the floor, and grown together where it is low.
  function drips(cave, t, seed) {
    const f = cave.field, position = [], normal = [], tone = [], glow = [], index = [], SIDES = 7;
    for (let i = 0, count = sqrt(t.l3) * min(3, t.half) * 1.3; i < count; i++) {
      const r = q => random(seed * 131 + q, i * 17 + 3), u = r(1), side = (r(2) - .5) * 2, off = Math.sign(side) * (abs(side) ** .7) * (t.half * .95), x = t.ax + t.dx * u + t.dn / (t.run || 1) * off, n = t.an + t.dn * u - t.dx / (t.run || 1) * off, mid = t.ay + t.dy * u;
      if (f.at(x, mid + .8, n) > -.05) continue;
      const low = f.floor(x, n, mid), top = f.roof(x, n, mid, 25), room = top - low, light = shine(cave, x, mid + .8, n);
      const cone = (y0, y1, wide, tip) => {
        const first = position.length / 3, R = 6;
        for (let a = 0; a <= R; a++) for (let b = 0; b < SIDES; b++) {
          const v = a / R, q = b / SIDES * PI * 2, knob = 1 + .22 * sin(v * 23 + i * 5) * (1 - v) + .12 * sin(q * 3 + i), rad = max(.006, (wide * (1 - v) ** (tip ? .75 : 1.25) + (tip ? .012 : 0)) * knob);
          position.push(x + cos(q) * rad, y0 + (y1 - y0) * v, -n + sin(q) * rad);
          const k = [cos(q), (y0 < y1 ? 1 : -1) * wide / max(.2, abs(y1 - y0)), sin(q)], l = hypot(...k);
          normal.push(k[0] / l, k[1] / l, k[2] / l);
          tone.push(1, .25 + .6 * r(9), 0, .35 + .65 * v);
          glow.push(light[0], light[1] * (.8 + .4 * r(8)), -9);
          if (a) { const A = first + a * SIDES + b, B = first + a * SIDES + (b + 1) % SIDES, C = A - SIDES, D = B - SIDES; index.push(...(y0 < y1 ? [C, A, B, C, B, D] : [C, B, A, C, D, B])); }
        }
      };
      const wide = .035 + .11 * r(3) ** 2, clear = abs(off) > .75;
      if (room < 3.2 && clear && r(4) < .22) { cone(low - .1, low + room * .62, wide * 2.2 + .06); cone(top + .12, low + room * .45, wide * 1.6 + .04, true); continue; }
      const long = min(room - (clear ? .5 : 2), .15 + 1.3 * r(5) ** 2.2 * min(1.6, room / 3));
      if (long > .1) cone(top + .12, top - long, wide, true);
      if (clear && r(6) < .4) cone(low - .1, low + .12 + .9 * r(7) ** 2, wide * 1.7 + .03);
    }
    if (!index.length) return null;
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['tone', tone, 4], ['glow', glow, 3]]) g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    g.setIndex(index);
    g.computeBoundingSphere();
    return dress(cave, new T.Mesh(g, look(cave)));
  }

  // Steps, chains, ladders, lamps, water.
  function fittings(cave) {
    const f = cave.field, s = new Solid(), at = (x, y, n) => [x, y, -n];
    for (const t of f.tubes) if (t.style.includes('s') && t.ends.length > 1 && abs(t.dy) > .3) {
      const n = Math.round(abs(t.dy) / .19), e = min(.75, t.half - .1);
      const steps = Array.from({length: n}, (_, i) => {
        const u = (i + .5) / n, x = t.ax + t.dx * u, m = t.an + t.dn * u, wx = t.dn / t.run * e, wn = -t.dx / t.run * e, near = t.ay + t.dy * u, y = f.floor(x, m, near), on = q => f.floor(x + t.dx / t.run * q, m + t.dn / t.run * q, near);
        // None where the floor of a chamber is level, or falls another way.
        if (abs(on(.6) - on(-.6)) < abs(t.dy) / t.run * .8 || [-1, 1].some(q => abs(f.floor(x + wx * q, m + wn * q, near) - y) > .13 || abs(on(q * .9) - y - q * .9 * t.dy / t.run) > .16)) return null;
        return [at(x - wx, y, m - wn), at(x + wx, y, m + wn), min(.34, t.run / n * .95), .1, [.21, .205, .195]];
      });
      // Nor single ones: they come in flights.
      steps.forEach((q, i) => { if (q && [0, 1, 2, 3].some(k => [0, 1, 2, 3].every(l => steps[i - k + l]))) s.beam(...q); });
    }
    for (const [kind, ...a] of cave.props) {
      if (kind === 'chain') {
        // The chain hangs on whichever wall is nearer.
        const p = a.map(k => { const [x, n, y] = f.node(k); let best = [x, n, 9]; for (let q = 0; q < 12; q++) { const c = cos(q * PI / 6), d = sin(q * PI / 6), far = f.free(x, y + 1, n, c, 0, d, 4, .05); if (far < best[2]) best = [x + c * far, n + d * far, far]; } return [best[0], y + 1, best[1]]; });
        p.forEach((q, i) => {
          s.beam(at(q[0], q[1] - .06, q[2]), at(q[0], q[1] + .06, q[2]), .05, .05, STEEL);
          if (!i) return;
          const o = p[i - 1], n = max(4, Math.round(hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) / .07)), w = k => { const u = k / n, sag = .5 * u * (1 - u); return at(o[0] + (q[0] - o[0]) * u, o[1] + (q[1] - o[1]) * u - sag, o[2] + (q[2] - o[2]) * u); };
          for (let k = 0; k < n; k++) s.beam(w(k), w(k + 1), k % 2 ? .034 : .012, k % 2 ? .012 : .034, STEEL);
        });
      }
    }
    for (const l of f.ladders) {
      const run = hypot(l.dx, l.dn), wx = l.dn / run * .22, wn = -l.dx / run * .22, q = (u, e, up = 0) => at(l.x + l.dx * u + wx * e, l.y + l.dy * u + up, l.n + l.dn * u + wn * e);
      for (const e of [-1, 1]) s.beam(q(0, e, 1), q(1, e, -.05), .05, .05, RUST);
      for (let i = 0, n = Math.round(abs(l.dy) / .28); i <= n; i++) s.beam(q(i / n, -1), q(i / n, 1), .035, .035, RUST);
    }
    for (const [x, y, n] of cave.bulbs) { s.beam(at(x, y - .1, n), at(x, y + .02, n), .13, .13, [.05, .05, .05]); s.beam(at(x, y + .02, n), at(x, y + .07, n), .1, .1, LAMP); }
    if (!s.empty) {
      const g = s.done(), p = g.attributes.position, count = p.count, glow = new Float32Array(count * 2);
      for (let i = 0; i < count; i += 6) { const l = shine(cave, p.getX(i), p.getY(i) + .1, -p.getZ(i)); for (let k = 0; k < 6; k++) glow.set(l, (i + k) * 2); }
      g.setAttribute('glow', new T.BufferAttribute(glow, 2));
      kinds.metal ??= fitting(uniforms);
      dress(cave, new T.Mesh(g, kinds.metal(cave.shift)));
    }
    for (const p of f.pools) {
      const g = new T.CircleGeometry(p.r * .97, 40).rotateX(-PI / 2).translate(p.x, p.y - .06, -p.n), n = g.attributes.position.count, l = shine(cave, p.x, p.y + .4, p.n);
      g.setAttribute('tone', new T.BufferAttribute(new Float32Array(n * 4), 4));
      g.setAttribute('glow', new T.BufferAttribute(Float32Array.from({length: n * 3}, (_, i) => [...l, -9][i % 3]), 3));
      const mesh = dress(cave, new T.Mesh(g, new T.ShaderMaterial({vertexShader: vertex, fragmentShader: poolFragment, uniforms: {...uniforms, shift: cave.shift}, transparent: true, depthWrite: false})));
      mesh.renderOrder = 2;
    }
  }

  // What is still to be built, the nearest first.
  function plan(cave) {
    const f = open(cave).field;
    cave.jobs = f.blocks(BLOCK).map(c => ({at: c.map(v => v + BLOCK / 2), run: () => block(cave, c)}));
    f.tubes.forEach((t, k) => { if (t.style.includes('d') && t.ends.length > 1) cave.jobs.push({at: [t.ax + t.dx / 2, t.ay + t.dy / 2, t.an + t.dn / 2], run: () => drips(cave, t, k)}); });
    fittings(cave);
  }
  // Build for a few milliseconds around p (in the cave's own metres); returns whether all within `near` is there.
  function build(cave, p, budget, near) {
    if (!cave.jobs) plan(cave);
    const until = performance.now() + budget, far = j => hypot(j.at[0] - p[0], (j.at[1] - p[1]) * 1.5, j.at[2] - p[2]);
    if (!cave.sorted || hypot(p[0] - cave.sorted[0], p[2] - cave.sorted[2]) > 4) { cave.jobs.sort((a, b) => far(b) - far(a)); cave.sorted = p; }
    while (cave.jobs.length && performance.now() < until) {
      if (far(cave.jobs[cave.jobs.length - 1]) > NEAR) break;
      cave.jobs.pop().run();
    }
    return !cave.jobs.length || far(cave.jobs[cave.jobs.length - 1]) > near;
  }

  // ---- mouths on the hillside ----
  const mouths = [];
  for (const cave of caves) for (const [k, kind, yaw] of cave.doors) {
    const [x, n, y] = cave.nodes.slice(k * 3, k * 3 + 3).map(v => v / 10);
    mouths.push({cave, k, kind, yaw, x: cave.at.x + x, n: -cave.at.z + n, y: cave.at.y + y, mesh: null, shift: {value: new T.Vector3()}, hidden: false});
  }
  terrain.hollow(mouths.map(m => [m.x, m.n]));
  function mouth(m) {
    const {field} = open(m.cave), door = field.doors.find(d => d.k === m.k), {half, high} = door, s = sin(m.yaw), c = cos(m.yaw), wide = max(.8, half), tall = min(max(1.9, high), 4.5);
    // Its own metres: u to the right, y up, v out of the hill; the floor lies on the ground in front.
    const front = m.kind === 'window' ? m.y : terrain.height(m.x + s * .9, m.n + c * .9), lump = (u, y, v) => .3 * sin(u * 2.1 + v * 1.3 + m.k) * sin(y * 1.7 + v * 2.2) + .16 * sin(u * 4.7 + y * 3.9) * cos(v * 4.1 + u);
    const hole = (u, y) => { const up = y / tall, q = up > .45 ? hypot(u / wide, (up - .45) / .55) : abs(u) / wide * (1 + .1 * (.45 - up)); return (q - 1) * min(wide, tall / 2) + .12 * sin(y * 3.1 + u); };
    // Metres from the edge of the hole.
    const rim = (u, y) => { const h = hole(u, y), e = .05; return h / max(.25, hypot(hole(u + e, y) - h, hole(u, y + e) - h) / e); };
    // The hill itself, a little swollen around the hole.
    const hill = (u, v) => terrain.height(m.x + u * c + v * s, m.n + v * c - u * s) - front;
    const tilt = (hill(0, .5) - hill(0, -1.5)) / 2, steep = 1 / hypot(1, tilt, (hill(1, -.5) - hill(-1, -.5)) / 2);
    const solid = (u, y, v) => {
      const away = rim(u, max(y, 0)), body = max((y - hill(u, v)) * steep - .42 + .4 * max(0, away) - lump(u, y, v) * .7, away - 1.7, -2.8 - v);
      return max(body, v > -2.4 && y > -.3 ? -hole(u, y) : -9);
    };
    const cell = .22, M = Math.ceil((wide + 2.2) * 2 / cell), g = new T.BufferGeometry(), made = skin((u, y, v) => -solid(u, y, v), [-(wide + 2.2), -1.9, -3], cell, M, Math.ceil((tall + 4) / cell), Math.ceil(5 / cell));
    const count = made.points.length / 3, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), deep = new Float32Array(count), turn = (u, v) => [u * c + v * s, -(v * c - u * s)];
    for (let k = 0; k < count; k++) {
      const [u, y, v] = local(made.points, k), e = .06, a = solid(u + e, y, v) - solid(u - e, y, v), b = solid(u, y + e, v) - solid(u, y - e, v), d = solid(u, y, v + e) - solid(u, y, v - e), l = hypot(a, b, d) || 1, [px, pz] = turn(u, v), [nx, nz] = turn(a / l, d / l);
      position.set([px, y, pz], k * 3);
      normal.set([nx, b / l, nz], k * 3);
      deep[k] = hole(u, y) < .25 && y > -.6 ? max(0, (hill(u, v) - y) * steep * 1.3) : 0;
    }
    g.setAttribute('position', new T.BufferAttribute(position, 3));
    g.setAttribute('normal', new T.BufferAttribute(normal, 3));
    g.setAttribute('deep', new T.BufferAttribute(deep, 1));
    g.setIndex(made.index.map((_, i, a) => a[i - i % 3 + [0, 2, 1][i % 3]]));
    Object.assign(m, {front, wide, tall});
    m.mesh = new T.Mesh(g, new T.ShaderMaterial({vertexShader: mouthVertex, fragmentShader: mouthFragment, uniforms: {...uniforms, shift: m.shift}, side: T.DoubleSide}));
    m.mesh.frustumCulled = m.mesh.matrixAutoUpdate = false;
    scene.add(m.mesh);
  }

  const v = new T.Vector3();
  return {
    caves, mouths, open, build, shine,
    // Mouths near by; here: the cave one is in, or null.
    update(eye, here, deep) {
      let one = true;
      for (const m of mouths) {
        const away = hypot(m.x - eye.x, m.n + eye.z), near = away < 700 && !m.hidden && m.cave !== here && m.kind !== 'shaft';
        if (near && !m.mesh && one && terrain.fine(floor(m.x / terrain.size), floor(m.n / terrain.size))) { mouth(m); one = false; }
        if (!m.mesh) continue;
        m.mesh.visible = near;
        m.shift.value.set(m.x - eye.x, m.front - eye.y, -m.n - eye.z);
      }
      // The hill is cut open where the nearest of them are.
      const open_ = mouths.filter(m => m.mesh?.visible).sort((a, b) => hypot(a.x - eye.x, a.n + eye.z) - hypot(b.x - eye.x, b.n + eye.z));
      uniforms.mouthAt.value.forEach((at, i) => { const m = open_[i]; if (m) at.set(m.x, -m.n, sin(m.yaw), cos(m.yaw)); uniforms.mouthSize.value[i].set(m?.front || 0, m?.wide || 0, m?.tall || 1, m?.kind === 'window' ? -.32 : -.05); });
      for (const cave of caves) {
        if (!cave.meshes.length) continue;
        cave.shift.value.copy(cave.at).sub(eye);
        for (const mesh of cave.meshes) {
          const b = mesh.userData.ball;
          mesh.visible = cave === here && v.copy(b.center).add(cave.shift.value).length() < b.radius + NEAR;
        }
      }
    },
    deep: DEEP
  };
}

// Metal and lamps inside: lit by the head torch, by day and by the lamps.
function fitting(uniforms) {
  const material = solidMaterial(uniforms, null);
  return shift => new T.ShaderMaterial({side: T.DoubleSide, uniforms: {...uniforms, shift},
    vertexShader: material.vertexShader.replace('attribute vec4 tint;', 'attribute vec4 tint; attribute vec2 glow; varying vec2 vGlow;').replace('vTint = tint;', 'vTint = tint; vGlow = glow;'),
    fragmentShader: `${LIGHT} ${AIR} varying vec3 vRel, vWorld, vNormal; varying vec4 vTint; varying float vLit; varying vec2 vGlow;
      void main(){
        vec3 n = normalize(vNormal), light = (skyColor * .9 + sunColor * .16) * vGlow.x * (.7 + .3 * n.y) + vec3(1., .72, .42) * vGlow.y + lamps() + .004;
        gl_FragColor = vec4(blend(vTint.r > 1. ? vTint.rgb : vTint.rgb * light), 1.);
        #include <colorspace_fragment>
      }`});
}
