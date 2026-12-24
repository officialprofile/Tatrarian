// The hiker's head and hands: sculpted finer than the body, with eyelids, living eyes and strands of hair.
import * as T from 'three';
import {sculpt, embody} from './creature.js';
import {LIGHT, AIR} from './shading.js';

const {abs, hypot, max, min, sin, cos, sign, random, PI} = Math, smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
// Everything is given relative to the middle of the head, in metres; x: to its left, z: forward.
const O = [0, 1.65, .02], EYE = [.0315, -.001, .0645], BALL = .0121, both = make => [1, -1].flatMap(make);
const part = (tag, a, b, r, s, more) => ({bone: 'head', tag, a: a.map((v, i) => v + O[i]), b: b?.map((v, i) => v + O[i]), r, s, ...more});

const HEAD = [
  part('skin', [0, .032, -.01], null, .083, [.885, 1, 1.07]),                                      // skull
  part('skin', [0, .006, .012], null, .064, [.98, 1, 1]),                                          // face
  part('skin', [0, -.03, .018], [0, -.074, .032], [.055, .036], [.95, 1, 1]),
  part('skin', [0, -.17, -.026], [0, -.06, -.016], [.054, .046]),                                  // neck
  part('skin', [0, -.0975, .07], null, .0135, [1.25, .85, 1]),                                    // chin
  part('skin', [0, -.0635, .0612], null, .018, [1.15, .95, 1]),
  part('skin', [0, .003, .0775], [0, -.031, .0945], [.0034, .0034]),                               // nose
  part('skin', [0, -.0368, .0985], null, .0042, [1, .9, 1]),
  part('skin', [0, -.0622, .0825], null, .003, [2, .8, .8]), part('skin', [0, -.0715, .0815], null, .0036, [1.9, .8, .8]),
  ...both(m => [
    part('skin', [m * .0435, -.052, .0], [m * .017, -.091, .052], [.0125, .0125]),                 // jaw
    part('skin', [m * .042, -.0235, .0425], null, .015, [1.1, .8, 1]),                            // cheekbone
    part('skin', [m * .01, .0145, .0755], [m * .046, .0145, .0505], [.0052, .005]),                // brow
    part('skin', [m * .0078, -.0398, .0888], null, .002, [.9, .9, 1.2]),                              // nostrils
    part('skin', [m * .032, -.05, .034], null, .027, [.95, 1.1, .95]),                             // cheek
    part('skin', [m * .0044, -.0455, .0925], null, .0026, [1, 1, 1.5], {cut: true}),
    part('skin', [m * .0325, -.0015, .086], null, .0172, [1.12, .78, 1], {cut: true}),              // eye socket
    // Ears.
    part('ear', [m * .0765, .004, -.012], [m * .0735, -.024, -.004], [.0215, .0125], [.26, 1, .72], {group: 2}),
    part('ear', [m * .0845, -.004, -.004], null, .0115, [.45, 1.25, .8], {group: 2, cut: true})
  ]),
  // Hair: a cap cut open over the face.
  part('hair', [0, .0385, -.018], null, .0885, [.9, .965, 1.045], {group: 3}), part('hair', [0, .0, -.048], [0, -.055, -.042], [.071, .048], [.93, 1, .74], {group: 3}),
  ...both(m => [part('hair', [m * .0665, .03, .012], [m * .07, -.01, .014], [.013, .004], [.6, 1, .8], {group: 3}),
    part('hair', [m * .087, -.014, -.004], null, .021, [.8, 1.15, 1], {group: 3, cut: true})]),
  part('hair', [0, -.028, .1], null, .0835, [.85, 1, .83], {group: 3, cut: true})
];
const TONE = Object.fromEntries(Object.entries({skin: '#d3a88c', red: '#bf7159', lips: '#a9665a', dark: '#93644f', stubble: '#96806f', hair: '#33211a', light: '#5e412c', lash: '#17100c'}).map(([k, v]) => [k, new T.Color(v)]));

// Smooth lids around an almond-shaped opening, with lashes; appended to the head.
function lids(add) {
  const steps = 44, rings = [[1, BALL - .0002, 'wet'], [1.03, BALL + .0012, 'rim'], [1.2, BALL + .0017, 'lid'], [1.5, BALL + .0014, 'lid'], [1.8, BALL + .0006, 'skin'], [2.3, BALL + .0002, 'skin']];
  for (const m of [1, -1]) {
    // A point of the opening: f = 0..1 around it, k times its size, on a ball of radius r.
    const at = (f, k, r) => {
      const a = f * 2 * PI, c = cos(a), s = sin(a), up = s > 0, wide = .0129 * k, high = (up ? .0049 : .0041) * (k < 1.1 ? k : 1.1 + (k - 1.1) * 1.75);
      const x = c * wide + .0004, y = sign(s) * abs(s) ** 1.12 * high * (1 + .16 * c) + .0008 * c, d = min(.985, hypot(x, y) / r), z = Math.sqrt(1 - d * d) * r - max(0, k - 1.45) * max(0, c) * .009;
      return [m * (EYE[0] + x), EYE[1] + y, EYE[2] + z];
    };
    const grid = rings.map(([k, r]) => Array.from({length: steps}, (_, i) => at(i / steps, k, r)));
    const hue = {wet: TONE.red.clone().lerp(TONE.skin, .45), rim: TONE.skin.clone().lerp(TONE.dark, .5), lid: TONE.skin.clone().lerp(TONE.dark, .22), skin: TONE.skin.clone().lerp(TONE.red, .1)};
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < steps; i++) {
      const own = [0, 0, .1, .6, 1, 1], q = (i + 1) % steps, up = i < steps / 2, tone = o => up && rings[o][2] === 'rim' ? hue.rim.clone().lerp(TONE.lash, .75) : hue[rings[o][2]];
      const [a, b, c, d] = [grid[j][i], grid[j][q], grid[j + 1][i], grid[j + 1][q]];
      const put = (p, o) => add(p, o.map(tone), o.map(o => own[o]));
      m > 0 ? put([a, c, b], [j, j + 1, j]) : put([a, b, c], [j, j, j + 1]);
      m > 0 ? put([b, c, d], [j, j + 1, j + 1]) : put([b, d, c], [j, j + 1, j + 1]);
    }
    for (let i = 0; i < 60; i++) {
      const up = i < 40, f = up ? .02 + i / 39 * .44 : .54 + (i - 40) / 19 * .4, a = at(f - .0012, 1.02, BALL + .0011), b = at(f + .0012, 1.02, BALL + .0011), out = cos(f * 2 * PI), l = up ? .0045 + .001 * sin(i * 2.7) : .0022;
      const tip = [a[0] + m * out * l * .5, a[1] + (up ? l * .55 : -l * .5), a[2] + l * .8];
      add([a, b, tip], [TONE.lash, TONE.lash, TONE.lash]);
      add([b, a, tip], [TONE.lash, TONE.lash, TONE.lash]);
    }
  }
}

function append(geometry, build) {
  const position = [], tint = [], melt = [];
  build((p, c, m = [0, 0, 0]) => { p.forEach((q, i) => { position.push(...q.map((v, k) => v + O[k])); tint.push(c[i].r, c[i].g, c[i].b); melt.push(m[i]); }); });
  // Shared normals make the lids smooth.
  const n = position.length / 3, normals = new Map(), key = i => position.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 2e5)).join();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  for (let i = 0; i < n; i++) { const k = key(i), v = normals.get(k) || new T.Vector3(); v.add(new T.Vector3().fromBufferAttribute(g.attributes.normal, i)); normals.set(k, v); }
  const normal = Array.from({length: n}, (_, i) => normals.get(key(i)).clone().normalize().toArray()).flat(), old = geometry.attributes, base = old.position.count;
  // Towards their outer edge the lids take the colour and the shading of the face around them.
  const known = new Map(), near = [...Array(base).keys()].filter(i => abs(old.position.getY(i) - O[1] - EYE[1]) < .035 && old.position.getZ(i) - O[2] > .03 && old.fur.getX(i) < .01);
  const face = i => {
    const k = key(i), sum = new Array(7).fill(0);
    if (!known.has(k)) {
      for (const j of near) {
        const d = hypot(...[0, 1, 2].map(a => old.position.array[j * 3 + a] - position[i * 3 + a])), w = d < .012 ? Math.exp(-((d / .0035) ** 2)) : 0;
        if (w) { for (let a = 0; a < 3; a++) { sum[a] += w * old.normal.array[j * 3 + a]; sum[a + 3] += w * old.tint.array[j * 3 + a]; } sum[6] += w; }
      }
      known.set(k, sum);
    }
    return known.get(k);
  };
  melt.forEach((m, i) => {
    const f = m && face(i);
    if (!f || !f[6]) return;
    const q = new T.Vector3(f[0], f[1], f[2]).normalize().multiplyScalar(m).add(new T.Vector3(...normal.slice(i * 3, i * 3 + 3)).multiplyScalar(1 - m)).normalize();
    [q.x, q.y, q.z].forEach((v, a) => { normal[i * 3 + a] = v; tint[i * 3 + a] = lerp(tint[i * 3 + a], f[a + 3] / f[6], m); });
  });
  const join = (name, extra, Type, size) => { const a = new Type(old[name].array.length + extra.length); a.set(old[name].array); a.set(extra, old[name].array.length); geometry.setAttribute(name, new T.BufferAttribute(a, size)); };
  join('position', position, Float32Array, 3);
  join('normal', normal, Float32Array, 3);
  join('tint', tint, Float32Array, 3);
  join('fur', new Array(n).fill(0), Float32Array, 1);
  join('skinIndex', new Array(n * 4).fill(0), Uint16Array, 4);
  join('skinWeight', Array.from({length: n * 4}, (_, i) => i % 4 ? 0 : 1), Float32Array, 4);
  geometry.setIndex([...geometry.index.array, ...Array.from({length: n}, (_, i) => base + i)]);
}

function carve() {
  const made = sculpt({bones: [{name: 'head', parent: null, at: [0, 1.56, .02]}], parts: HEAD, cell: .003, blend: .0072, paint(q, n, tag) {
    const [x, y, z] = q.map((v, i) => v - O[i]), m = abs(x), c = new T.Color(), speck = sin(x * 1900) * sin(y * 2300) * sin(z * 2100);
    if (tag === 'hair') return [c.copy(TONE.hair).lerp(TONE.light, .3 + .3 * sin(x * 170 + y * 60) * sin(z * 130) + .25 * speck), min(1, .3 + hypot(y - .02, max(0, .06 - z)) * 9)];
    c.copy(TONE.skin).offsetHSL(0, 0, speck * .01);
    const near = (a, b, d, r) => max(0, 1 - hypot(m - a, y - b, z - d) / r);
    c.lerp(TONE.red, .3 * near(.043, -.032, .055, .034) + .35 * near(0, -.037, .1, .018) + (tag === 'ear' ? .25 : 0));
    // Shaved in the morning.
    if (z > -.01 && tag === 'skin') c.lerp(TONE.stubble, .38 * smooth(-y, .046, .066) * smooth(y, -.13, -.11));
    // Lips, darker where they meet and in the corners.
    const from = y + .0668, rim = from > 0 ? from / (.0063 * max(.02, 1 - (m / .0245) ** 2) * (1 - .16 * max(0, 1 - m / .005))) : -from / (.0074 * max(.02, 1 - (m / .0225) ** 2));
    if (z > .066 && m < .0245) c.lerp(TONE.lips, .8 * (1 - smooth(rim, .7, 1.15))).lerp(TONE.lash, .62 * (1 - smooth(abs(from), .0004, .0024)));
    if (hypot(m - .0046, y + .0462, (z - .094) * .6) < .0036) c.lerp(TONE.lash, .7);
    // Shade in the corners of the eyes.
    c.lerp(TONE.dark, .45 * near(.0165, -.002, .068, .01) + .28 * near(EYE[0], .009, .07, .011) + .16 * near(.027, -.013, .07, .01));
    const arch = .0165 + .0048 * smooth(m, .012, .035) - .0055 * smooth(m, .037, .052), brow = smooth(m, .009, .013) * (1 - smooth(m, .044, .053)) * (1 - smooth(abs(y - arch), .0014, .0046));
    if (brow > .08 && z > .035) return [c.lerp(TONE.hair, .8 * brow), .2 * brow];
    return [c, 0];
  }});
  append(made.geometry, lids);
  return made;
}

// A relaxed left (m = 1) or right hand hanging from the wrist, palm towards the thigh.
function palm(m) {
  const p = (a, b, r, s) => ({bone: 'hand', tag: 'skin', a: [m * a[0], ...a.slice(1)], b: b && [m * b[0], ...b.slice(1)], r, s}), parts = [
    p([0, .03, -.002], [0, -.03, .004], [.0235, .024], [.78, 1, 1]), p([.002, -.052, .021], [0, -.088, .026], [.0135, .0125], [.85, 1, 1]), p([.002, -.052, -.004], [0, -.086, -.014], [.0135, .0115], [.85, 1, 1]), p([.002, -.05, .008], [0, -.088, .006], [.015, .0125], [.8, 1, 1]),
    p([-.002, -.03, .02], [-.012, -.066, .044], [.014, .0095]), p([-.012, -.066, .044], [-.018, -.095, .047], [.0088, .0068])];
  [[.0285, .95], [.0115, 1.06], [-.0045, 1], [-.0195, .78]].forEach(([z, l], i) => {
    const a = [0, -.09, z], b = [-.003, -.09 - .04 * l, z * .98], c = [-.013, -.09 - .064 * l, z * .94], d = [-.026, -.09 - .078 * l, z * .92], r = i === 3 ? .87 : 1;
    parts.push(p(a, b, [.0086 * r, .0078 * r]), p(b, c, [.0077 * r, .007 * r]), p(c, d, [.007 * r, .0058 * r]));
  });
  return sculpt({bones: [{name: 'hand', parent: null, at: [0, 0, 0]}], parts, cell: .0036, blend: .0028, paint: q => [new T.Color().copy(TONE.skin).lerp(TONE.red, .12 + .3 * smooth(-q[1], .1, .17) + .1 * sin(q[1] * 700) * smooth(-q[1], .09, .12)), 0]});
}

const eyeVertex = `varying vec3 vRest, vNormal, vWorld; void main(){ vRest = position; vNormal = mat3(modelMatrix) * normal; vWorld = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const eyeFragment = `${LIGHT} ${AIR} uniform vec3 hue; uniform float lit; varying vec3 vRest, vNormal, vWorld;
  float hash(float x){ return fract(sin(x * 91.7) * 4375.5); }
  void main(){
    vec3 p = normalize(vRest), n = normalize(vNormal), v = normalize(cameraPosition - vWorld);
    float r = acos(clamp(p.z, -1., 1.)), a = atan(p.y, p.x) + 3.1416, pixel = fwidth(r);
    // White with a warm corner; iris with fibres and a dark rim; pupil.
    vec3 c = mix(vec3(.66, .64, .61), vec3(.55, .36, .31), smoothstep(.7, 1.2, r));
    float k = a * 11.1408, i = floor(k), fibre = mix(hash(i), hash(mod(i + 1., 70.)), smoothstep(0., 1., fract(k)));
    vec3 iris = hue * (.6 + .8 * fibre) * mix(1.45, .75, smoothstep(.2, .46, r));
    iris = mix(iris, vec3(.25, .15, .06), .6 * smoothstep(.33, .2, r)) * (1. - .8 * smoothstep(.41, .5, r));
    c = mix(iris, c, smoothstep(.49 - pixel, .5 + pixel + .02, r));
    c = mix(vec3(.004), c, smoothstep(.195 - pixel, .195 + pixel, r));
    // The upper lid throws a shadow on the ball.
    c *= mix(.38, 1., smoothstep(.46, .1, p.y)) * mix(.7, 1., smoothstep(1.05, .6, abs(p.x)));
    vec3 color = c * (sunColor * lit * (max(dot(n, sunDir), 0.) * .7 + .1) + ambient() * .9);
    color += (sunColor * lit * .8 + skyColor * .7) * pow(max(dot(reflect(-v, n), normalize(sunDir + vec3(0., .5, 0.))), 0.), 110.);
    color += skyColor * .1 * pow(1. - max(dot(n, v), 0.), 3.);
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

let shape, palms;
export function head(uniforms) {
  shape ??= carve();
  const it = embody(shape, uniforms, {shells: 12, hair: .015, density: 900, skin: 1}), {joints: {head: bone}} = it;
  const ball = new T.SphereGeometry(BALL, 28, 20), white = new T.ShaderMaterial({uniforms: {...uniforms, lit: it.own.lit, hue: {value: new T.Color('#5b7a80')}}, vertexShader: eyeVertex, fragmentShader: eyeFragment});
  // A lid that closes over the ball for a blink.
  const lid = new T.SphereGeometry(BALL + .0006, 20, 8, 0, PI * 2, 0, PI / 2), cover = new T.ShaderMaterial({side: T.DoubleSide, uniforms: {...uniforms, lit: it.own.lit, hue: {value: TONE.skin.clone().lerp(TONE.dark, .22)}},
    vertexShader: eyeVertex, fragmentShader: `${LIGHT} ${AIR} uniform vec3 hue; uniform float lit; varying vec3 vRest, vNormal, vWorld;
      void main(){ vec3 c = mix(vec3(.02, .01, .008), hue, smoothstep(.0, .0016, vRest.y)); gl_FragColor = vec4(air(c * (sunColor * lit * max(dot(normalize(vNormal), sunDir), 0.) + ambient() * .9), vWorld), 1.);
      #include <colorspace_fragment>
    }`});
  const eyes = [1, -1].map(m => {
    const eye = new T.Mesh(ball, white), shut = new T.Mesh(lid, cover);
    for (const o of [eye, shut]) { o.position.set(m * EYE[0], EYE[1] + O[1] - bone.rest[1], EYE[2] + O[2] - bone.rest[2]); bone.add(o); }
    eye.scale.setScalar(.968);         // well behind the lids
    return {eye, shut, m};
  });
  let blink = 2, gaze = {x: 0, y: 0, to: [0, 0], wait: 1};
  return {...it, update(dt) {
    if ((blink -= dt) < -.16) blink = 1.5 + random() * 4.5;
    const closed = blink < 0 ? sin(min(1, -blink / .16) * PI) : 0;
    // Eyes jump from one thing to another.
    if ((gaze.wait -= dt) < 0) { gaze.wait = .6 + random() * 2.6; gaze.to = [(random() - .5) * .5, (random() - .5) * .14]; }
    gaze.x = lerp(gaze.x, gaze.to[0], min(1, dt * 22));
    gaze.y = lerp(gaze.y, gaze.to[1], min(1, dt * 22));
    for (const {eye, shut, m} of eyes) {
      eye.rotation.set(gaze.y, gaze.x + m * .03, 0);
      shut.rotation.x = -.35 + closed * 1.95;
      shut.visible = closed > .02;
    }
  }};
}

export function hands(uniforms) {
  palms ??= [1, -1].map(palm);
  return palms.map(p => embody(p, uniforms, {skin: 1}));
}
