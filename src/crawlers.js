// Cold-blooded animals of the ground, and a butterfly. Their skin is modelled like that of the mammals, but the spine follows a wave.
import * as T from 'three';
import {sculpting, finish, embody, bead} from './creature.js';
import {LIGHT, AIR} from './shading.js';

const {sin, cos, PI, max, min, abs, atan2} = Math, smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp;
const wave = (x, z, k) => sin(x * k + sin(z * k * .7) * 1.7) * sin(z * k * .8 + sin(x * k * .6 + 1.3) * 1.5);

// spine: [place along the body, half the width, half the height, how high its middle lies], from the nose to the tip of the tail; legs: [place, reach, thickness];
// sway: how far the body swings to the sides, turns: waves along it; eye: [x, y, z, size, colour]. All in metres.
export const CRAWLERS = {
  salamander: {cell: .0026, blend: .004, wet: .75, sway: .006, turns: 1.1, joints: 9, pace: 9,
    spine: [[.078, .0075, .0045, .010], [.069, .0118, .007, .0115], [.058, .0112, .0072, .012], [.048, .0095, .0072, .012], [.03, .0135, .0105, .0135], [0, .0145, .0112, .014], [-.022, .0115, .0095, .013], [-.045, .0078, .0078, .0105], [-.075, .0052, .0055, .0075], [-.105, .0016, .0018, .004]],
    legs: [[.036, .027, .0045], [-.017, .029, .0048]], eye: [.0098, .0165, .068, .0028, '#0b0807'],
    paint: ([x, y, z]) => y > .009 && (wave(abs(x) * 1.2 + (x > 0 ? .1 : 0), z, 150) > .28 || abs(x) > .0068 && abs(z - .061) < .0062) ? '#e8b90c' : '#131214'},
  lizard: {cell: .0017, blend: .0024, wet: .12, sway: .007, turns: 1.25, joints: 11, pace: 5,
    spine: [[.052, .0026, .0022, .0062], [.044, .005, .0042, .0068], [.034, .0052, .0044, .0068], [.026, .0044, .004, .0066], [.01, .0066, .0054, .0068], [-.008, .0064, .0052, .0066], [-.02, .005, .0046, .006], [-.045, .0031, .0031, .0044], [-.075, .0018, .0018, .003], [-.105, .0007, .0007, .002]],
    legs: [[.02, .018, .0017], [-.014, .021, .002]], eye: [.0043, .009, .0425, .0013, '#0d0a08'],
    paint([x, y, z], n) {
      const side = abs(x) / (z > -.02 ? .0062 : lerp(.0055, .001, (-z - .02) / .08));
      if (n[1] < -.35) return z > .02 ? '#b9b08c' : '#b58a4a';
      if (abs(side - .55) < .07 && sin(z * 900) > -.2) return '#c9b98a';
      return side > .6 ? '#5b442c' : side < .16 ? '#4a3824' : sin(z * 700 + x * 500) > .75 ? '#5a4630' : '#94794f';
    }},
  viper: {cell: .0044, blend: .0058, wet: .1, sway: .034, turns: 2.6, joints: 22, pace: 1, coil: true,
    spine: [[.3, .0062, .0045, .009], [.288, .0125, .0065, .010], [.272, .0142, .0078, .0105], [.258, .0088, .0072, .0095], [.23, .0105, .0095, .0105], [.12, .0148, .0132, .0135], [-.02, .0155, .0138, .014], [-.15, .0125, .0115, .012], [-.23, .0078, .0076, .008], [-.3, .0018, .002, .0025]],
    eye: [.0098, .0135, .284, .0022, '#a3261a'],
    paint([x, y, z], n) {
      if (n[1] < -.2) return '#4d4a46';
      // The zigzag along the back, spots beside it, and an angle on the head.
      const wide = .0052 * smooth(.3 - z, .04, .1) * smooth(z, -.3, -.1), zig = (abs((z * 24) % 1 + (z < 0 ? 1 : 0) - .5) * 4 - 1) * .0052;
      if (z > .252) return abs(abs(x) - (.284 - z) * .32) < .0016 && z < .28 || abs(x) > .0085 && z < .283 && y < .0125 ? '#201c18' : '#8d877b';
      return abs(x - zig) < .0026 + wide * .55 ? '#211d19' : y < .012 && abs(sin(z * 75)) < .35 ? '#3a352f' : '#8f887a';
    }}
};

function* bodyShape(d) {
  const long = d.spine[0][0] - d.spine.at(-1)[0], nose = d.spine[0][0], step = long / (d.joints - 1), bones = [], parts = [];
  for (let i = 0; i < d.joints; i++) bones.push({name: 'spine' + i, parent: null, at: [0, 0, nose - i * step]});
  const near = z => 'spine' + min(d.joints - 1, max(0, Math.round((nose - z) / step)));
  // Many short pieces, so that every one belongs to a joint close by.
  const at = z => { let k = 0; while (k < d.spine.length - 2 && d.spine[k + 1][0] > z) k++; const [a, b] = [d.spine[k], d.spine[k + 1]], t = (a[0] - z) / (a[0] - b[0]); return a.map((v, i) => lerp(v, b[i], t)); };
  const cuts = max(d.joints * 2, 18);
  for (let i = 0; i < cuts; i++) { const a = at(nose - i / cuts * long), b = at(nose - (i + 1) / cuts * long); parts.push({bone: near((a[0] + b[0]) / 2), tag: 'body', a: [0, a[3], a[0]], b: [0, b[3], b[0]], r: [a[2], b[2]], s: [a[1] / a[2], 1, 1]}); }
  for (const [l, [z, reach, r]] of (d.legs || []).entries()) for (const s of [1, -1]) {
    const name = `leg${l}${s}`, y = at(z)[3], back = l ? -1 : 1, knee = [s * reach * .62, y * .95, z + back * reach * .28], foot = [s * reach, r * .7, z + (l ? .05 : .32) * reach];
    bones.push({name, parent: near(z), at: [s * at(z)[1] * .6, y, z]});
    parts.push({bone: name, tag: 'leg', a: [s * at(z)[1] * .6, y, z], b: knee, r: [r * 1.25, r], group: -1, fine: true}, {bone: name, tag: 'leg', a: knee, b: foot, r: [r, r * .7], group: -1, fine: true});
    for (const q of [-.75, -.25, .25, .75]) parts.push({bone: name, tag: 'leg', a: foot, b: [foot[0] + s * cos(q) * r * 2.6, r * .3, foot[2] + sin(q + (l ? -.1 : .5)) * r * 3], r: [r * .42, r * .28], group: -1, fine: true});
  }
  return {bones, parts, step, long, ...yield* sculpting({bones, parts, cell: d.cell, blend: d.blend, paint: (p, n, tag) => [d.paint(p, n, tag), 0]})};
}

// The common frog: it sits folded up and leaps with its hind legs.
function* frogShape() {
  const bones = [{name: 'body', parent: null, at: [0, .016, 0]}], parts = [], P = (bone, tag, a, b, r, s, group) => parts.push({bone, tag, a, b, r, s, group, fine: Boolean(group)});
  P('body', 'body', [0, .019, -.018], [0, .0235, .006], [.0125, .0165], [1.12, .9, 1]);
  P('body', 'body', [0, .0245, .012], [0, .0245, .034], [.0145, .0072], [1.2, .78, 1]);
  for (const s of [1, -1]) {
    P('body', 'eye', [s * .0098, .0335, .0205], undefined, .0052);
    const hip = [s * .0095, .0165, -.0215], knee = [s * .0285, .0145, .0085], heel = [s * .0225, .0065, -.0245], toe = [s * .0335, .0026, .0065], shoulder = [s * .0135, .0175, .0165], elbow = [s * .0215, .0115, .0085], hand = [s * .0195, .0024, .0235];
    const side = s > 0 ? 'L' : 'R';
    bones.push({name: 'thigh' + side, parent: 'body', at: hip}, {name: 'shank' + side, parent: 'thigh' + side, at: knee}, {name: 'foot' + side, parent: 'shank' + side, at: heel}, {name: 'arm' + side, parent: 'body', at: shoulder});
    P('thigh' + side, 'thigh', hip, knee, [.0092, .0052], undefined, -1);
    P('shank' + side, 'shank', knee, heel, [.0052, .0034], undefined, -1);
    P('foot' + side, 'foot', heel, mixed(heel, toe, .5), [.0034, .0024], undefined, -1);
    for (const q of [-.5, -.18, .1, .36]) P('foot' + side, 'foot', mixed(heel, toe, .5), [toe[0] + s * q * .016, .0016, toe[2] - abs(q) * .012 + .004], [.0019, .0011], undefined, -1);
    P('arm' + side, 'arm', shoulder, elbow, [.0052, .0036], undefined, -1);
    P('arm' + side, 'arm', elbow, hand, [.0036, .0024], undefined, -1);
    for (const q of [-.8, -.2, .5]) P('arm' + side, 'arm', hand, [hand[0] + s * (.002 + q * .006), .0014, hand[2] + .0085 - abs(q) * .003], [.0017, .001], undefined, -1);
  }
  return {bones, parts, ...yield* sculpting({bones, parts, cell: .0019, blend: .0032, paint([x, y, z], n, tag) {
    const SKIN = '#7d6538', DARK = '#3a2a18', PALE = '#cdbf94';
    if (tag === 'thigh' || tag === 'shank' || tag === 'foot') return [sin(z * 520 + abs(x) * 260) > .45 ? DARK : n[1] < -.3 ? PALE : SKIN, 0];
    if (n[1] < -.25) return [PALE, 0];
    // A dark mask behind the eye.
    if (z > .004 && z < .02 && abs(x) > .0125 && y > .0215 && y < .0295) return ['#2b1d12', 0];
    return [wave(x, z, 260) > .5 && tag !== 'eye' ? DARK : abs(abs(x) - .0105) < .0012 && z < .012 ? '#a98c55' : SKIN, 0];
  }})};
}
const mixed = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

const shapes = new Map();
export function* shapingCrawler(kind) {
  if (!shapes.has(kind) && kind !== 'apollo') shapes.set(kind, kind === 'frog' ? yield* frogShape() : yield* bodyShape(CRAWLERS[kind]));
  return shapes.get(kind);
}

export function crawler(kind, uniforms) {
  if (kind === 'apollo') return butterfly(uniforms);
  const d = CRAWLERS[kind], shape = finish(shapingCrawler(kind)), it = embody(shape, uniforms, {shadow: false}), {joints: J, root} = it;
  it.own.wet.value = d ? d.wet : .3;
  const eye = (bone, at, r, hex) => { for (const s of [1, -1]) { const e = bead(uniforms, r, hex); e.position.set(s * at[0] - J[bone].rest[0], at[1] - J[bone].rest[1], at[2] - J[bone].rest[2]); J[bone].add(e); } };
  let phase = Math.random() * 6, clock = Math.random() * 40, move = 0, tilt = 0;
  // Lies on the slope below it; height(x, z): ground in scene coordinates.
  const lie = (height, long, dt) => { const s = sin(root.rotation.y), c = cos(root.rotation.y), {x, y, z} = root.position, a = atan2(height(x + s * long, z + c * long) - height(x - s * long, z - c * long), 2 * long); tilt += (a - tilt) * min(1, dt * 8 || 1); return tilt; };

  if (kind === 'frog') {
    eye('body', [.0128, .0348, .0222], .0036, '#a8782a');
    eye('body', [.0151, .0351, .0229], .0019, '#050403');
    const LEAP = .3;
    return {...it, update(dt, {speed = 0, height}) {
      clock += dt;
      // One leap takes the frog forward by LEAP; in between it stays where it landed.
      if (speed || phase % 1 > .02) phase += dt * max(speed, .3) / LEAP;
      const c = phase % 1, up = smooth(c, .5, .62) * (1 - smooth(c, .86, 1)), k = smooth(c, .5, .95);
      J.body.position.set(0, .016 + sin(PI * k) * .11 + sin(clock * 7) * .0004, speed ? LEAP * (k - c) : 0);
      J.body.rotation.x = -lie(height, .03, dt) - up * .5 * cos(PI * k);
      for (const [side, s] of [['L', 1], ['R', -1]]) {
        J['thigh' + side].rotation.y = s * 2.1 * up;
        J['shank' + side].rotation.y = -s * 2 * up;
        J['foot' + side].rotation.y = s * 2.5 * up;
        J['arm' + side].rotation.x = 1.1 * up;
      }
    }};
  }
  eye('spine' + Math.round((d.spine[0][0] - d.eye[2]) / shape.step), d.eye, d.eye[3], d.eye[4]);
  const k = d.turns * 2 * PI / shape.long, legs = Object.keys(J).filter(n => n.startsWith('leg'));
  return {...it, update(dt, {speed = 0, height}) {
    clock += dt;
    move += ((speed ? 1 : 0) - move) * min(1, dt * 4);
    // The wave runs back along the body as fast as the animal goes forward: a snake slides along its own track.
    phase += dt * speed * k;
    const slope = lie(height, shape.long * .3, dt), size = d.sway * (d.coil ? 1 : .35 + .65 * move);
    for (let i = 0; i < d.joints; i++) {
      const b = J['spine' + i], z = b.rest[2], far = i / (d.joints - 1), swing = size * (d.coil ? .25 + .9 * smooth(far, 0, .35) : .15 + 1.5 * far), a = k * z + phase;
      b.position.set(swing * sin(a), sin(slope) * z + (i < 2 ? move * .002 : 0), z);
      b.rotation.set(-slope, atan2(swing * k * cos(a), 1) * (i ? 1 : .4) + (i < 2 ? sin(clock * .6) * .25 * (1 - move) : 0), 0, 'YXZ');
    }
    legs.forEach((n, i) => { const s = i % 2 ? -1 : 1, q = sin(phase * d.pace * .35 + (i === 0 || i === 3 ? 0 : PI)); J[n].rotation.set(0, -s * q * .55 * move, s * max(0, cos(phase * d.pace * .35 + (i === 0 || i === 3 ? 0 : PI))) * .3 * move); });
  }};
}

// ---- the Apollo butterfly ----
let wings;
function painted() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const g = canvas.getContext('2d'), spot = (x, y, r, c, w = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * w, r, 0, 0, 7); g.fill(); };
  const outline = p => { g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length; i += 3) g.bezierCurveTo(...p[i], ...p[i + 1], ...p[i + 2]); g.closePath(); };
  // Fore wing on the left half, hind wing on the right; the body is at the left edge of each.
  g.save();
  outline([[4, 150], [60, 60], [150, 6], [232, 14], [254, 40], [236, 130], [196, 190], [130, 214], [50, 196], [4, 168]]);
  g.fillStyle = '#efeee2'; g.fill(); g.clip();
  const edge = g.createLinearGradient(150, 60, 250, 110);
  edge.addColorStop(.35, 'rgba(120,122,112,0)'); edge.addColorStop(.8, 'rgba(96,98,92,.75)');
  g.fillStyle = edge; g.fillRect(0, 0, 256, 256);
  for (const [x, y, r, w] of [[78, 106, 11, 1.2], [116, 82, 12, .8], [156, 66, 9, 1], [170, 92, 8, 1], [138, 168, 12, 1]]) spot(x, y, r, '#17161a', w);
  g.restore();
  g.save();
  g.translate(256, 0);
  outline([[4, 40], [60, 4], [150, 10], [190, 60], [214, 120], [170, 196], [96, 214], [50, 218], [14, 160], [4, 90]]);
  g.fillStyle = '#f1f0e6'; g.fill(); g.clip();
  g.fillStyle = 'rgba(40,38,40,.8)'; g.beginPath(); g.ellipse(4, 90, 26, 84, .2, 0, 7); g.fill();
  for (const [x, y, r] of [[118, 58, 21], [132, 134, 23]]) { spot(x, y, r, '#17161a'); spot(x, y, r * .78, '#c4251b'); spot(x - r * .1, y - r * .1, r * .34, '#f6efe6'); }
  g.restore();
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = 'rgba(90,88,80,.55)'; g.lineWidth = 1.4;
  for (const at of [0, 256]) for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(at + 4, at ? 80 : 160); g.lineTo(at + 250, -20 + i * 34); g.stroke(); }
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function butterfly(uniforms) {
  wings ??= painted();
  const root = new T.Group(), body = new T.Group(), lit = {value: 1}, material = new T.ShaderMaterial({side: T.DoubleSide, uniforms: {...uniforms, lit, map: {value: wings}},
    vertexShader: `varying vec2 vUv; varying vec3 vN, vWorld; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `${LIGHT} ${AIR} uniform sampler2D map; uniform float lit; varying vec2 vUv; varying vec3 vN, vWorld;
      void main(){ vec4 c = texture2D(map, vUv); if (c.a < .5) discard; vec3 n = normalize(vN); if (dot(n, cameraPosition - vWorld) < 0.) n = -n;
        float d = dot(n, sunDir); gl_FragColor = vec4(air(c.rgb / c.a * (sunColor * lit * (max(d, 0.) + .45 * max(-d, 0.)) + ambient() * .9), vWorld), 1.);
        #include <colorspace_fragment>
      }`});
  root.add(body);
  for (const [r, z, s] of [[.0042, .006, [1, 1, 1.7]], [.0036, -.008, [1, .9, 2.8]], [.003, .0155, [1, 1, 1]]]) { const b = bead(uniforms, r, '#2b2622', s); b.position.z = z; body.add(b); }
  const sides = [1, -1].map(s => {
    const pair = [[0, .005, .042, .042, .2], [.5, -.004, .036, .038, -.55]].map(([u, z, w, h, turn], hind) => {
      const g = new T.PlaneGeometry(w, h).translate(w / 2, hind ? -h * .32 : h * .14, 0).rotateX(-PI / 2), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) * .5);
      g.rotateY(hind ? .5 : -.24);
      const m = new T.Mesh(g, material), hinge = new T.Group();
      m.position.set(0, hind ? 0 : .0006, z);
      hinge.add(m);
      return hinge;
    });
    const side = new T.Group();
    side.scale.x = s;
    side.add(...pair);
    body.add(side);
    return side;
  });
  let phase = Math.random() * 6, open = 0;
  return {root, joints: {}, update(dt, {flies = 0}) {
    phase += dt * (flies ? 24 : 1.1);
    open += (flies - open) * min(1, dt * 6);
    const a = lerp(.12 + .22 * (1 + sin(phase)) * (sin(phase * .23) > 0 ? 1 : .1), .35 + sin(phase) * .95, open);
    for (const s of sides) s.rotation.z = a * s.scale.x;
    body.position.y = .006 - sin(phase) * .008 * open;
  }, shade(light) { lit.value = light; }, dispose() { root.traverse(o => { o.geometry?.dispose(); }); material.dispose(); }};
}
