// The hiker's head and hands: an older man with fair hair and a short beard, sculpted finer than the body, with eyelids and living eyes.
import * as T from 'three';
import {sculpt, embody, skinDepth} from './creature.js';
import {LIGHT, AIR} from './shading.js';

const {abs, floor, hypot, max, min, sin, cos, sign, random, PI} = Math, smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
// Everything is given relative to the middle of the head, in metres; x: to its left, z: forward.
const O = [0, 1.65, .02], EYE = [.0315, 0, .0625], BALL = .0125, MELT = .008, both = make => [1, -1].flatMap(make);
const part = (tag, a, b, r, s, more) => ({bone: 'head', tag, a: a.map((v, i) => v + O[i]), b: b?.map((v, i) => v + O[i]), r, s, ...more});

const FACE = [
  part('skin', [0, .034, -.02], null, .08, [.925, 1, 1.19]),                                      // skull
  part('skin', [0, .024, .028], null, .06, [1.06, 1.05, .97]),                                    // forehead
  part('skin', [0, -.035, .026], null, .052, [1.06, 1.06, .98]),
  part('skin', [-.03, .0195, .069], [.03, .0195, .069], .0112, [1, .72, 1.05]),                  // brow
  part('skin', [0, -.17, -.032], [0, -.06, -.02], [.056, .052]),                                  // neck
  part('skin', [0, -.056, .066], null, .021, [1.25, .8, 1]),                                      // above the mouth
  part('skin', [0, -.098, .062], null, .021, [1.3, .85, .95]),                                    // chin
  part('skin', [0, .013, .0825], [0, -.031, .1035], [.0055, .0078], [1, 1, 1.1], {fine: true}),   // nose
  part('skin', [0, -.0345, .1045], null, .0095, [1.1, .86, 1], {fine: true}),
  part('skin', [0, -.0722, .083], null, .005, [2.1, .75, 1], {fine: true}),                      // lower lip
  ...both(m => [
    part('skin', [m * .018, .0215, .0805], [m * .035, .0255, .0765], .0036, undefined, {fine: true}),   // the ridge under an eyebrow
    part('skin', [m * .054, -.055, .004], [m * .022, -.099, .05], [.0205, .019]),                  // jaw
    part('skin', [m * .0425, -.017, .0475], null, .021, [1.05, .78, 1]),                           // cheekbone
    part('skin', [m * .037, -.045, .044], null, .02, [1, 1, .95]),                                 // cheek
    part('skin', [m * .05, -.008, -.012], [m * .049, -.036, -.01], [.0185, .0175]),               // the bone round the ear
    part('skin', [m * .0105, -.0365, .0935], null, .0062, [.95, .85, 1.15], {fine: true})           // nostrils
  ])
];
const depth = skinDepth(FACE, MELT);
// How far forward the face reaches at x, y.
function front(x, y) {
  let near = .03, far = .125;
  for (let i = 0; i < 11; i++) { const z = (near + far) / 2; if (depth([x + O[0], y + O[1], z + O[2]]) < 0) near = z; else far = z; }
  return (near + far) / 2;
}
// And how far to the side at y, z.
function aside(y, z) {
  let near = .03, far = .1;
  for (let i = 0; i < 11; i++) { const x = (near + far) / 2; if (depth([x + O[0], y + O[1], z + O[2]]) < 0) near = x; else far = x; }
  return (near + far) / 2;
}
const HEAD = [...FACE,
  ...both(m => [
    part('skin', [m * .032, .001, .083], null, .017, [1.1, .55, 1], {cut: true}),                // eye socket
    ...[0, -6].map(group => part('skin', [m * .0795, -.007, -.0145], null, .0165, [1, .79, .67], {group, cut: true})),      // room for the hollow of the ear
    // Moustache and beard.
    part('beard', [m * .004, -.0535, front(0, -.0535) - .003], [m * .0275, -.0615, front(.0275, -.0615) - .001], [.0074, .0046], [1, .95, .85], {group: -4}),
    part('beard', [m * .0712, .034, .005], [m * .067, -.046, .0085], [.0062, .0095], [.68, 1, 1], {group: -5}),
    part('beard', [m * .0615, -.054, .008], [m * .0265, -.101, .053], [.0165, .0195], undefined, {group: -5}),
    part('beard', [m * .0375, -.0715, .0545], [m * .02, -.095, .0655], [.0095, .0125], undefined, {group: -5}),
    // Hair: short at the sides, longer on top and combed back from the forehead.
    part('hair', [m * .0635, .034, -.02], [m * .0665, .004, -.016], [.021, .0125], [.6, 1, 1.4], {group: -6}),
    part('hair', [m * .036, -.004, -.058], [m * .026, -.048, -.054], [.036, .032], undefined, {group: -6}),
    part('hair', [m * .1065, .002, -.017], null, .036, [1, 1.56, .9], {group: -6, cut: true})      // cropped round the ear
  ]),
  part('beard', [0, -.103, .0645], null, .022, [1.45, .9, .92], {group: -5}),
  part('beard', [-.014, -.0895, .0765], [.014, -.0895, .0765], .0095, [1, 1, .9], {group: -5}),
  part('hair', [0, -.01, -.074], [0, -.05, -.06], [.05, .036], undefined, {group: -6}),
  part('hair', [0, .044, -.03], null, .0815, [.955, .985, 1.13], {group: -6}),
  part('hair', [-.028, .09, .036], [.036, .094, .03], [.0185, .0175], [1, .95, 1.3], {group: -6}), part('hair', [0, .1, -.002], null, .024, [1.75, .8, 1.5], {group: -6}),
  part('hair', [0, .018, .1], null, .06, [1.02, .93, .96], {group: -6, cut: true}),
  ...both(m => [part('hair', [m * .043, .054, .092], null, .034, [.9, .9, 1.2], {group: -6, cut: true})])
];
const TONE = Object.fromEntries(Object.entries({skin: '#ca9579', red: '#bd6450', lips: '#b57a69', dark: '#8a5a45', lash: '#2a1c16', hair: '#6d5231', shade: '#3a2817', beard: '#644a2d'}).map(([k, v]) => [k, new T.Color(v)]));

// Smooth lids around a narrow opening; appended to the head. add(points, colours, how much each has the shading of the face)
function lids(add) {
  const steps = 40, rings = [[1, BALL - .0002], [1.05, BALL + .0012], [1.25, BALL + .0019], [1.5, BALL + .0017], [1.75, BALL + .0014], [2, BALL + .001], [2.3, BALL], [2.55, BALL]];
  const own = [0, 0, .1, .3, .6, .85, 1, 1], rim = TONE.skin.clone().lerp(TONE.dark, .55);
  for (const m of [1, -1]) {
    // A point of the opening: f = 0..1 around it, k times its size, on a ball of radius r.
    const at = (f, k, r) => {
      const a = f * 2 * PI, c = cos(a), s = sin(a), wide = .0126 * min(k, .7 + k * .5), high = (s > 0 ? .0045 : .0033) * (k < 1.1 ? k : 1.1 + (k - 1.1) * 1.9);
      // The outer corners hang a little.
      const x = c * wide + .0004, y = sign(s) * abs(s) ** 1.15 * high - .0009 * c, d = min(.985, hypot(x, y) / r), z = EYE[2] + Math.sqrt(1 - d * d) * r, melt = smooth(k, 1.1, 2);
      const p = [m * (EYE[0] + x), EYE[1] + y, z];
      if (melt) p[2] = lerp(z, front(p[0], p[1]) - (k > 2.2 ? .0006 : 0), melt);
      return p;
    };
    const grid = rings.map(([k, r]) => Array.from({length: steps}, (_, i) => at(i / steps, k, r)));
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < steps; i++) {
      const q = (i + 1) % steps, up = i < steps / 2, tone = o => o > 1 ? complexion(...grid[o][i]) : up ? rim.clone().lerp(TONE.lash, .8) : rim;
      const [a, b, c, d] = [grid[j][i], grid[j][q], grid[j + 1][i], grid[j + 1][q]];
      const put = (p, o) => add(p, o.map(tone), o.map(o => own[o]));
      m > 0 ? put([a, c, b], [j, j + 1, j]) : put([a, b, c], [j, j, j + 1]);
      m > 0 ? put([b, c, d], [j, j + 1, j + 1]) : put([b, d, c], [j, j + 1, j + 1]);
    }
  }
}

// The auricle in millimetres, seen from the side: u towards the back of the head, v up. First its outline, then its folds.
const MM = .00104, beside = (u, v) => [-.004 + .987 * v * MM, -.005 - (.896 * (u + 10) + .16 * v) * MM];
const OUTLINE = [[-10, 11], [-9.5, 21], [-5, 29], [3, 33], [12, 31.5], [19, 25.5], [22.5, 16], [22, 5], [18.5, -6], [13, -16], [8.5, -24], [3, -30], [-3.5, -31], [-8, -27], [-9.5, -19], [-10.5, -10], [-11, 0]];
const ANTIHELIX = [[4, -13], [10, -9.5], [13, -1], [12.5, 8], [9.5, 15], [7, 23]], FORK = [[11.5, 10], [5, 13.5], [-3, 14.5]], ROOT = [[-10, 9], [-5, 5], [2, 2.5]];
const bump = (...v) => Math.exp(-v.reduce((t, q) => t + q * q, 0));
const along = (line, u, v) => min(...line.slice(1).map(([c, d], i) => { const [a, b] = line[i], t = T.MathUtils.clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); return hypot(u - lerp(a, c, t), v - lerp(b, d, t)); }));
// Ears: a front with its folds, a round rim and a back that runs into the head; appended to the head like the lids.
function ears(add) {
  const round = 84, curve = new T.CatmullRomCurve3(OUTLINE.map(([u, v]) => new T.Vector3(u, v, 0)), true).getPoints(round), [cu, cv] = [3, 1];
  const ks = [...Array.from({length: 17}, (_, i) => i / 17 * .82), .82, .855, .885, .91, .935, .955, .972, .987, 1], back = [[.4, -2.6], [2.2, -4.2], [6, -6], [11, -10], [15, -17]];
  const flare = .46, skin = Array.from({length: 15}, (_, i) => { const [y, z] = beside(-10, i * 5 - 35); return aside(y, z); });
  const grid = Array.from({length: round}, (_, i) => {
    const {x: a, y: b} = curve[i], far = hypot(a - cu, b - cv), helix = a > 0 ? smooth(b, -22, -6) : smooth(b, 4, 12);
    const front = ks.map(k => {
      const u = lerp(cu, a, k), v = lerp(cv, b, k), e = (1 - k) * far, bowl = 1 - smooth(hypot((u - 1.5) / 10.5, (v + 1.5) / 12.5), .25, 1.1), canal = bump((u + 3.5) / 3, (v + 3) / 3.4);
      const fold = 3.3 * bump(along(ANTIHELIX, u, v) / 3) + 1.8 * bump(along(FORK, u, v) / 2.3) * (1 - bowl), groove = helix * bump((e - 6.3) / 1.9) * smooth(hypot(u - 4, v), 9, 15);
      const h = 3.7 * helix * bump((e - 2.5) / 2.2) + fold - 6.8 * bowl - .8 * canal + 2.6 * bump(along(ROOT, u, v) / 2.8) + 5.4 * bump((u + 6.8) / 3, (v + 3.5) / 5.5) + 2.3 * bump((u - 3) / 4, (v + 14.5) / 3.4)
        + 2.4 * bump((u - 3) / 9, (v + 21) / 8) - 2.4 * max(0, 1 - e / 2.4) ** 2 - .8 * groove;
      return [u, v, h, min(.95, .3 * bowl + .75 * canal + .28 * groove)];
    });
    const h = front.at(-1)[2];
    return [...front, ...back.map(([e, down]) => [lerp(a, cu, e / far), lerp(b, cv, e / far), h + down, .1, 1])];
  });
  for (const m of [1, -1]) {
    // It grows out of the cheek in front and stands off the head behind.
    const at = ([u, v, h, , back]) => {
      const [y, z] = beside(u - h * sin(flare), v), k = min(13.999, max(0, v / 5 + 7)), i = floor(k), x = lerp(skin[i], skin[i + 1], k - i) + (sin(flare) * (u + 10) + cos(flare) * h) * MM;
      const melt = back ? 0 : smooth(-u, 5.5, 9.6);
      return [m * (melt ? lerp(x, aside(y, z) + .0003, melt) : x), y, z];
    };
    const points = grid.map(line => line.map(q => {
      const [u, v, , dark] = q, p = at(q);
      return [p, complexion(...p).lerp(TONE.red, .2 + .16 * smooth(v, 20, 32) + .14 * smooth(-v, 16, 28)).lerp(TONE.dark, min(1, dark * 1.5)).lerp(TONE.shade, max(0, dark - .5)), q[4] ? 0 : smooth(-u, 6, 9.6)];
    }));
    for (let i = 0; i < round; i++) for (let j = 0, one = points[i], two = points[(i + 1) % round]; j + 1 < one.length; j++) for (const t of [[one[j], one[j + 1], two[j + 1]], [one[j], two[j + 1], two[j]]]) {
      if (m > 0) t.reverse();
      add(...[0, 1, 2].map(k => t.map(q => q[k])));
    }
  }
}

function append(geometry, build) {
  const position = [], tint = [], melt = [];
  build((p, c, m) => { p.forEach((q, i) => { position.push(...q.map((v, k) => v + O[k])); tint.push(c[i].r, c[i].g, c[i].b); melt.push(m[i]); }); });
  // Shared normals make the lids smooth; towards their outer edge they take the shading of the face.
  const n = position.length / 3, normals = new Map(), place = i => position.slice(i * 3, i * 3 + 3), key = i => place(i).map(v => Math.round(v * 2e5)).join();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  for (let i = 0; i < n; i++) { const k = key(i), v = normals.get(k) || normals.set(k, new T.Vector3()).get(k); v.add(new T.Vector3().fromBufferAttribute(g.attributes.normal, i)); }
  const done = new Set(), normal = Array.from({length: n}, (_, i) => {
    const k = key(i), v = normals.get(k), p = place(i), e = .002;
    if (!done.has(k)) {
      done.add(k);
      v.normalize();
      if (melt[i]) v.lerp(new T.Vector3(...[0, 1, 2].map(a => depth(p.map((q, j) => q + (j === a ? e : 0))) - depth(p.map((q, j) => q - (j === a ? e : 0))))).normalize(), melt[i]).normalize();
    }
    return v.toArray();
  }).flat(), old = geometry.attributes, base = old.position.count;
  const join = (name, extra, Type, size) => { const a = new Type(old[name].array.length + extra.length); a.set(old[name].array); a.set(extra, old[name].array.length); geometry.setAttribute(name, new T.BufferAttribute(a, size)); };
  join('position', position, Float32Array, 3);
  join('normal', normal, Float32Array, 3);
  join('tint', tint, Float32Array, 3);
  join('fur', new Array(n).fill(0), Float32Array, 1);
  join('skinIndex', new Array(n * 4).fill(0), Uint16Array, 4);
  join('skinWeight', Array.from({length: n * 4}, (_, i) => i % 4 ? 0 : 1), Float32Array, 4);
  geometry.setIndex([...geometry.index.array, ...Array.from({length: n}, (_, i) => base + i)]);
}

const STUBBLE = TONE.skin.clone().lerp(TONE.shade, .42), BROW = TONE.hair.clone().lerp(TONE.shade, .85);
// The colour of the skin at a point of the face.
function complexion(x, y, z) {
  const m = abs(x), c = TONE.skin.clone(), near = (a, b, d, r) => max(0, 1 - hypot(m - a, y - b, z - d) / r), line = (at, wide) => 1 - smooth(abs(at), wide * .4, wide);
  c.lerp(TONE.red, .28 * near(.042, -.026, .064, .034) + .3 * near(0, -.037, .108, .022));
  // The shade in the corners of the eyes, the lower lip, the line of the mouth.
  c.lerp(TONE.dark, .4 * near(.0165, -.001, .068, .011));
  if (z > .06) c.lerp(TONE.lips, .7 * smooth(.018 - m, 0, .006) * line(y + .0722, .005)).lerp(TONE.lash, .9 * smooth(.024 - m, 0, .004) * line(y + .0675 - m * m * 7, .003));
  // Eyebrows.
  const mid = lerp(.0205, .0265, smooth(m, .014, .034)) - .0065 * smooth(m, .036, .053), thick = lerp(.0055, .0028, smooth(m, .026, .054));
  if (z > .04) c.lerp(BROW, .95 * smooth(m, .011, .017) * (1 - smooth(m, .05, .056)) * (1 - smooth(abs(y - mid), thick * .5, thick * 1.25)));
  // Wrinkles: two across the forehead, some by the eyes.
  if (z > .03) c.lerp(TONE.dark, .4 * smooth(.036 - m, 0, .014) * (line(y - .047 - .003 * cos(m * 60), .0026) + line(y - .059 - .003 * cos(m * 60), .0026)));
  if (m > .049 && m < .064) c.lerp(TONE.dark, .5 * (line(y - .003 - (m - .049) * .45, .0022) + line(y + .0035 + (m - .049) * .35, .0022)));
  return c;
}
// Hair has no sharp edge: colours and shading run into each other from one vertex to the next.
function soften({index, attributes}) {
  for (const name of ['tint', 'tint', 'normal', 'normal']) {
    const {array} = attributes[name], sum = Float32Array.from(array), count = new Float32Array(array.length / 3).fill(1);
    for (let i = 0; i < index.count; i++) {
      const a = index.getX(i), b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
      for (let k = 0; k < 3; k++) sum[a * 3 + k] += array[b * 3 + k];
      count[a]++;
    }
    for (let i = 0; i < array.length; i++) array[i] = sum[i] / count[i / 3 | 0];
  }
}
function carve() {
  const edge = new T.CatmullRomCurve3(OUTLINE.map(([u, v]) => new T.Vector3(u, v, 0)), true).getPoints(40);
  // Millimetres from the edge of the ear; behind and under it lies its shadow, and the hair round it is short.
  const gap = (y, z) => { const v = (y + .004) / .987 / MM, u = (-(z + .005) / MM - .16 * v) / .896 - 10; return [min(...edge.map(p => hypot(p.x - u, p.y - v))), smooth(u, -9, 0)]; };
  const made = sculpt({bones: [{name: 'head', parent: null, at: [0, 1.56, .02]}], parts: HEAD, cell: .0028, blend: MELT, paint(q, n, tag) {
    const [x, y, z] = q.map((v, i) => v - O[i]), m = abs(x);
    const [off, behind] = m > .045 ? gap(y, z) : [99, 0], shadow = .42 * behind * (1 - smooth(off, 1, 10)), crop = .5 * (1 - smooth(off, 3, 17));
    if (tag === 'hair') return [TONE.hair.clone().lerp(TONE.shade, .2 + (.2 * sin(x * 330 + sin(z * 40) * 1.5) + .16 * sin(x * 790 + z * 60)) * smooth(y, .02, .07) * smooth(z, -.09, .02) + .06 * sin(x * 210 + sin(y * 70 + x * 40) * 2) + .5 * smooth(-y, -.05, .05)).lerp(STUBBLE, crop).lerp(TONE.shade, shadow), 0];
    if (tag === 'beard') return [TONE.beard.clone().lerp(TONE.shade, .1 + .12 * sin(x * 700 + y * 90) + .3 * smooth(m, .045, .07)), 0];
    return [complexion(x, y, z).lerp(TONE.dark, shadow * 1.4), 0];
  }});
  soften(made.geometry);
  append(made.geometry, lids);
  append(made.geometry, ears);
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
    vec3 c = mix(vec3(.54, .52, .5), vec3(.48, .33, .29), smoothstep(.7, 1.2, r));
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
  const it = embody(shape, uniforms, {skin: 1}), {joints: {head: bone}} = it;
  const ball = new T.SphereGeometry(BALL, 28, 20), white = new T.ShaderMaterial({uniforms: {...uniforms, lit: it.own.lit, hue: {value: new T.Color('#5f7f96')}}, vertexShader: eyeVertex, fragmentShader: eyeFragment});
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
  return {...it, update(dt, asleep) {
    if ((blink -= dt) < -.16) blink = 1.5 + random() * 4.5;
    const closed = asleep ? 1 : blink < 0 ? sin(min(1, -blink / .16) * PI) : 0;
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
