// Four-legged animals: one skeleton with different proportions, walking on the real ground.
import * as T from 'three';
import {sculpting, finish, surfacePoint, embody, bead} from './creature.js';

const {sin, cos, PI, max, min, abs, atan2, acos, hypot, exp} = Math, TAU = PI * 2;
const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

// d: hip and shoulder height, distance between them, radii of the trunk [half width, half height].
function anatomy(d) {
  const {hip, shoulder, len, chest, belly, rump, neck, head, legs, tail} = d;
  const zh = -len / 2, zs = len / 2, bones = [], parts = [];
  const bone = (name, parent, at) => bones.push({name, parent, at});
  const add = (bone_, tag, a, b, r, more) => parts.push({bone: bone_, tag, a, b, r, ...more});
  const spineY = (hip + shoulder) / 2;
  bone('trunk', null, [0, spineY, 0]);
  bone('hips', 'trunk', [0, hip, zh * .55]);
  bone('chest', 'trunk', [0, shoulder, zs * .35]);
  const n0 = [0, shoulder + chest[1] * .25, zs * .95], n1 = [0, n0[1] + neck.len * sin(neck.up), n0[2] + neck.len * cos(neck.up)];
  bone('neck', 'chest', n0);
  bone('head', 'neck', n1);
  // Trunk: rump, loins, belly, deep chest.
  const oval = ([w, h]) => ({r: h, s: [w / h, 1, 1]});
  const body = (bone_, tag, a, b, size) => { const o = oval(size); add(bone_, tag, a, b, o.r, {s: o.s}); };
  body('hips', 'rump', [0, hip + rump[1] * .05, zh - rump[1] * .1], [0, hip + rump[1] * .1, zh * .45], rump);
  body('trunk', 'belly', [0, spineY - belly[1] * .02, zh * .5], [0, spineY, zs * .4], belly);
  body('chest', 'chest', [0, shoulder - chest[1] * .1, zs * .35], [0, shoulder - chest[1] * .12, zs * .85], chest);
  if (d.hump) body('chest', 'chest', [0, shoulder + chest[1] * .55, zs * .55], [0, shoulder + chest[1] * .5, zs * .8], d.hump);
  add('chest', 'neck', [0, shoulder, zs * .75], mix(n0, n1, .45), [neck.r[0], (neck.r[0] + neck.r[1]) / 2], {s: [.82, 1, 1]});
  add('neck', 'neck', mix(n0, n1, .2), mix(n0, n1, 1.02), neck.r, {s: [.85, 1, 1]});
  // Head: skull, cheeks, muzzle.
  const [hx, hy, hz] = n1, L = head.len, R = head.r, drop = head.drop || .12;
  add('head', 'skull', [0, hy + R * .12, hz + R * .1], [0, hy + R * .1, hz + R * .75], [R, R * .92], {s: [head.wide || .95, .95, 1]});
  const m0 = [0, hy - R * .12, hz + R * .9], m1 = [0, hy - R * .12 - L * drop, hz + L];
  add('head', 'muzzle', m0, m1, head.muzzle, {s: [head.snub || .9, 1, 1]});
  add('head', 'jaw', [0, hy - R * .42, hz + R * .5], [0, m1[1] - head.muzzle[1] * .55, m1[2] - head.muzzle[1] * .9], [head.muzzle[0] * .8, head.muzzle[1] * .62], {s: [.85, .8, 1]});
  for (const s of [1, -1]) {
    add('head', 'cheek', [s * R * .5, hy - R * .15, hz + R * .35], null, R * (head.cheek || .55));
    const e = head.ear, root = [s * R * (e.x || .55), hy + R * .7, hz + R * .15], tip = [root[0] + s * e.len * (e.out || .25), root[1] + e.len * (e.up ?? .95), root[2] - e.len * (e.back || .08)];
    add('head', 'ear', root, mix(root, tip, .55), [e.r, e.r * .8], {s: [1, 1, .45], group: 1});
    add('head', 'ear', mix(root, tip, .5), tip, [e.r * .82, e.r * (e.tip || .18)], {s: [1, 1, .4], group: 1});
  }
  // Legs. Front: shoulder, elbow (points back), wrist, toes. Hind: hip, knee (points forward), hock, toes.
  const feet = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const w = legs.wide, F = legs.front, H = legs.hind, fy = shoulder - chest[1] * .25;
    const f = [[s * w, fy, zs * .72], [s * w * 1.02, fy * .66, zs * .72 - fy * .13], [s * w * .95, fy * .22, zs * .72 + fy * .01], [s * w * .95, legs.paw * .8, zs * .72 + fy * .05]];
    const hy_ = hip - rump[1] * .1;
    const h = [[s * w * .98, hy_, zh * .85], [s * w * 1.08, hy_ * .62, zh * .85 + hy_ * .2], [s * w * .98, hy_ * .31, zh * .85 - hy_ * .16], [s * w * .98, legs.paw * .8, zh * .85 - hy_ * .09]];
    for (const [key, j, r, up] of [['f', f, F, 'chest'], ['h', h, H, 'hips']]) {
      const [A, B, C] = ['U', 'M', 'D'].map(k => key + side + k);
      bone(A, up, j[0]);
      bone(B, A, j[1]);
      bone(C, B, j[2]);
      if (key === 'h') add(up, 'thigh', [j[0][0] * .75, j[0][1] + rump[1] * .1, j[0][2] + .02 * len], mix(j[0], j[1], .75), [r[0] * 1.25, r[0] * .8], {s: [.62, 1, 1.15]});
      else add(up, 'chest', [j[0][0] * .8, j[0][1] + chest[1] * .25, j[0][2]], mix(j[0], j[1], .6), [r[0] * 1.2, r[0] * .85], {s: [.65, 1, 1]});
      add(A, 'upper', mix(j[0], j[1], .15), j[1], [r[0], r[1]], {s: [.85, 1, 1]});
      add(B, 'lower', j[1], j[2], [r[1], r[2]]);
      add(C, 'foot', j[2], j[3], [r[2], r[2] * .95]);
      add(C, 'paw', [j[3][0], legs.paw * .75, j[3][2]], [j[3][0], legs.paw * .62, j[3][2] + legs.paw * 1.5], [legs.paw * .95, legs.paw * .75], {s: [.9, .8, 1]});
      feet[key + side] = {names: [A, B, C], j, front: key === 'f'};
    }
  }
  if (tail) {
    let from = [0, hip + rump[1] * .35, zh - rump[1] * .75], parent = 'hips';
    tail.r.slice(0, -1).forEach((r, i) => {
      const to = [0, from[1] - tail.len / (tail.r.length - 1) * (tail.fall?.[i] ?? .5), from[2] - tail.len / (tail.r.length - 1) * .86];
      bone('tail' + i, parent, from);
      add('tail' + i, 'tail', from, to, [r, tail.r[i + 1]], {tip: i / (tail.r.length - 2)});
      parent = 'tail' + i;
      from = to;
    });
  }
  const core = [0, hy + R * .1, hz + R * .45];
  return {bones, parts, feet, nose: surfacePoint(parts, d.blend, m1, [0, .35, 1]), eye: surfacePoint(parts, d.blend, core, [head.eye || .78, .3, .62])};
}

const cache = new Map();
// Shapes are built once per species and shared by all its members.
export function* shaping(species, d = SPEC[species]) {
  if (!cache.has(species)) {
    const a = anatomy(d);
    cache.set(species, {...a, ...yield* sculpting({bones: a.bones, parts: a.parts, cell: d.cell, blend: d.blend, paint(p, n, tag) {
      // Short hair around the eyes and the nose, dark lids.
      const [hex, hair] = d.paint(p, n, tag, a, d), R = d.head.r, eye = hypot(abs(p[0]) - a.eye[0], p[1] - a.eye[1], p[2] - a.eye[2]) / R, nose = hypot(p[0] - a.nose[0], p[1] - a.nose[1], p[2] - a.nose[2]) / R;
      return [eye < .27 ? '#120c08' : hex, hair * smooth(eye, .2, .6) * smooth(nose, .15, .6)];
    }})});
  }
  return cache.get(species);
}

export function quadruped(species, d, uniforms, shells = 0) {
  const shape = finish(shaping(species, d)), it = embody(shape, uniforms, {shells, hair: d.fur, density: d.density});
  const {joints: J, root} = it, eyes = [];
  for (const s of [1, -1]) {
    const eye = bead(uniforms, d.head.r * .165, d.head.iris || '#1a0f06'), pupil = bead(uniforms, d.head.r * .11, '#050302');
    eye.position.set(...shape.eye.map((v, i) => (i ? v : (v - d.head.r * .05) * s) - J.head.rest[i]));
    pupil.position.set(s * d.head.r * .055, .0, d.head.r * .055);
    eye.add(pupil);
    J.head.add(eye);
    eyes.push(eye);
  }
  const nose = bead(uniforms, d.head.muzzle[1] * .62, '#0d0a09', [1.1, .8, .8]);
  nose.position.set(0, shape.nose[1] - J.head.rest[1], shape.nose[2] - J.head.rest[2] - d.head.muzzle[1] * .1);
  J.head.add(nose);
  d.extras?.(J, shape, uniforms);

  // ---- movement ----
  const angle = (from, to) => { const a = atan2(to[2] - from[2], to[1] - from[1]); return a < 0 ? a + TAU : a; };
  const legs = Object.entries(shape.feet).map(([key, {names, j, front}]) => ({key, front, left: key[1] === 'L', bones: names.map(n => J[n]),
    rest: j, lengths: [0, 1, 2].map(i => hypot(j[i + 1][1] - j[i][1], j[i + 1][2] - j[i][2])), angles: [0, 1, 2].map(i => angle(j[i], j[i + 1])), down: true}));
  const legLength = d.hip * .92, v = new T.Vector3(), tails = Object.keys(J).filter(n => /^tail/.test(n)).map(n => J[n]);
  let phase = 0, clock = Math.random() * 50, idle = 0, pitch = 0, roll = 0, sit = 0, swimming = 0, flying = 0, pace = 0, look = 0;

  // speed (m/s), turn (rad/s), air (airborne), depth (m of water), rise (vertical speed),
  // height(x, z): ground in scene coordinates. onStep(leg) is called as a paw lands.
  function update(dt, {speed = 0, turn = 0, air = false, swim = false, height, rests = true, onStep}) {
    clock += dt;
    pace += (speed - pace) * min(1, dt * 8);
    idle = speed || air || swim ? 0 : idle + dt;
    sit += ((rests && idle > 7 ? 1 : 0) - sit) * min(1, dt * 2.5);
    swimming += ((swim ? 1 : 0) - swimming) * min(1, dt * 5);
    flying += ((air ? 1 : 0) - flying) * min(1, dt * 12);
    const f = pace / legLength;                                   // speed in leg lengths per second
    const run = smooth(f, 9, 20), trot = smooth(f, 3, 6), move = smooth(f, .1, 1.2);
    const stride = legLength * lerp(lerp(1.5, 2.6, trot), 6.2, run), sweep = min(stride * .62, legLength * lerp(.95, 1.25, run)), duty = sweep / stride;
    if (!swim) phase += dt * pace / stride; else phase += dt * (1.1 + pace * .4);
    const wave = phase * TAU;

    // Lean with the ground under the four feet.
    const under = legs.map(l => { v.set(l.rest[0][0], 0, l.rest[3][2]); root.localToWorld(v); return height(v.x, v.z) - root.position.y; });
    const mean = pick => { let s = 0, c = 0; legs.forEach((l, i) => { if (pick(l)) { s += under[i]; c++; } }); return s / c; };
    const front = mean(l => l.front), back = mean(l => !l.front), left = mean(l => l.left), right = mean(l => !l.left);
    const calm = 1 - max(swimming, flying * .7), ease = min(1, dt * 10);
    pitch += (atan2(front - back, d.len) * calm - pitch) * ease;
    roll += (atan2(left - right, d.legs.wide * 2) * .55 * calm - roll) * ease;
    const bounce = move * (abs(sin(wave)) * .025 * trot * (1 - run) + run * .07 * sin(wave + .6)) * legLength * 3;
    const breath = sin(clock * 2.1) * .004 * d.hip;
    const y = (front + back) / 2 * calm - abs(sin(pitch)) * legLength * .12 + bounce + breath - sit * d.hip * .2 - move * .03 * legLength - run * .06 * legLength;
    J.trunk.position.y = J.trunk.rest[1] + y * calm + (swimming ? swimming * breath * 3 : 0);
    // Marmots stand up on their hind legs to keep watch.
    const upright = d.rear ? sit : 0, lift = sit * (d.rear || .62) + run * sin(wave + .4) * .1 + swimming * .16 + flying * .12;
    const flex = run * sin(wave - .5) * .2;
    J.trunk.rotation.set(-pitch * .96 - lift, 0, roll - turn * .06 * (1 + run), 'YXZ');
    J.hips.rotation.x = -flex + sit * -.15;
    J.chest.rotation.x = flex * .6 + sit * .2;
    J.chest.rotation.y = turn * .1;

    // Look around when standing, steady the head when moving.
    const gaze = (1 - move) * (sin(clock * .31) * .55 + sin(clock * .83) * .2) * (sin(clock * .11) > -.3 ? 1 : .2);
    look += (gaze + turn * .35 - look) * min(1, dt * 3);
    J.neck.rotation.set((pitch + lift) * (d.rear ? .45 : .55) + run * .16 - sit * .12 - swimming * .35 + sin(wave * 2) * .03 * trot, look * .5, 0);
    J.head.rotation.set((pitch + lift) * .4 + run * .12 - swimming * .05 + (1 - move) * sin(clock * .19) * .1, look * .5, sin(clock * .23) * .06 * (1 - move));
    tails.forEach((b, i) => {
      const k = i / max(1, tails.length - 1);
      b.rotation.x = (d.tail.carry ?? 0) * (i ? .3 : 1) * (1 - .8 * run) + run * (i ? .02 : .12) * sin(wave - i * .8) + sin(clock * 1.3 - i) * .03 - sit * (i ? -.28 : .1) + swimming * (i ? .16 : .35);
      b.rotation.y = sin(clock * 1.5 - i * .7) * .1 * (1 - run) + sin(wave - i * .9) * .09 * move - turn * .22 + sit * (.3 + .35 * k);
    });

    // Every foot stays where it lands: the leg is solved from hip to ground.
    root.updateMatrixWorld(true);
    const trunk = J.trunk.rotation.x, base = {f: trunk + J.chest.rotation.x, h: trunk + J.hips.rotation.x};
    legs.forEach((l, i) => {
      const walk = (l.left ? 0 : .5) + (l.front ? .25 : 0), trotting = l.front === l.left ? 0 : .5, gallop = (l.front ? .48 : 0) + (l.left ? 0 : .12);
      let c = phase + lerp(lerp(walk, trotting, trot), gallop, run);
      c -= Math.floor(c);
      const planted = c < duty, s = planted ? c / duty : (c - duty) / (1 - duty);
      if (planted && !l.down && move > .3 && !air && !swim) onStep?.(l);
      l.down = planted;
      const reach = planted ? .5 - s : smooth(s, 0, 1) - .5, arc = planted ? 0 : sin(s * PI);
      let z = l.rest[3][2] + move * reach * sweep, h = move * arc * legLength * lerp(.17, .34, run), tilt = move * (planted ? max(0, s - .6) * 1.1 : (1 - s) * 1.25 * (l.front ? -1 : 1) * .9);
      v.set(l.rest[0][0], 0, z);
      root.localToWorld(v);
      let ground = height(v.x, v.z) - root.position.y;
      if (swimming > .01) {                                       // paddle
        const w = wave + (l.left === l.front ? 0 : PI);
        z = lerp(z, l.rest[3][2] + cos(w) * legLength * .35, swimming);
        ground = lerp(ground, legLength * .1 + max(0, sin(w)) * legLength * .3, swimming);
        h *= 1 - swimming;
      }
      if (flying > .01) {
        ground = lerp(ground, legLength * .3, flying);
        z = lerp(z, l.rest[3][2] + (l.front ? .5 : -.62) * legLength, flying);
      }
      if (l.front && upright > .01) {                             // paws held at the chest
        ground = lerp(ground, y + shape.feet.fL.j[0][1] * .95, upright);
        z = lerp(z, d.len * .28, upright);
      }
      if (!l.front) z += sit * d.len * .3;
      const parent = l.front ? J.chest : J.hips, joint = l.bones[0].getWorldPosition(v);
      root.worldToLocal(joint);
      const hip = [0, joint.y, joint.z], toe = [0, ground + h + d.legs.paw * .8, z];
      // Pastern: from ankle to toes, tilting as the paw rolls off.
      const a3 = l.angles[2] + tilt * (l.front ? .8 : -.55) + (l.front ? 0 : sit * .95) + (l.front ? upright * .8 : 0);
      let ay = toe[1] - cos(a3) * l.lengths[2], az = toe[2] - sin(a3) * l.lengths[2];
      const [A, B] = l.lengths;
      let D = hypot(ay - hip[1], az - hip[2]);
      const far = (A + B) * .995;
      if (D > far) { ay = hip[1] + (ay - hip[1]) * far / D; az = hip[2] + (az - hip[2]) * far / D; D = far; }
      D = max(D, abs(A - B) + .002);
      const to = angle(hip, [0, ay, az]), bend = acos(clamp((A * A + D * D - B * B) / (2 * A * D), -1, 1));
      const a1 = to + (l.front ? bend : -bend), knee = [0, hip[1] + cos(a1) * A, hip[2] + sin(a1) * A], a2 = angle(knee, [0, ay, az]);
      const t1 = a1 - l.angles[0], t2 = a2 - l.angles[1], t3 = a3 - l.angles[2], p = l.front ? base.f : base.h;
      const wrap = q => atan2(sin(q), cos(q));
      l.bones[0].rotation.x = wrap(t1 - p);
      l.bones[1].rotation.x = wrap(t2 - t1);
      l.bones[2].rotation.x = wrap(t3 - t2);
    });
  }
  return {...it, update, get sitting() { return sit; }, height: d.hip + d.rump[1]};
}

// ---- species (metres) ----
const inside = (n, up = -.25) => n[1] < up;
const between = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t, 0, 1));
export const SPEC = {
  fox: {hip: .335, shoulder: .325, len: .36, chest: [.062, .092], belly: [.055, .07], rump: [.062, .078],
    neck: {len: .15, up: .72, r: [.066, .052]}, head: {len: .168, r: .05, wide: 1.02, muzzle: [.03, .0125], drop: .2, cheek: .62, ear: {len: .092, r: .029, out: .18, tip: .12, x: .62}, iris: '#6b3c0c'},
    legs: {wide: .052, paw: .0165, front: [.032, .0195, .0125], hind: [.043, .021, .0125]},
    tail: {len: .43, r: [.026, .046, .06, .05, .012], fall: [.75, .62, .4, .3], carry: -.16},
    cell: .0085, blend: .0125, fur: .026, density: 235,
    paint(p, n, tag, a) {
      const RUST = '#a5562a', DEEP = '#7d3f20', CREAM = '#e4dac9', SOOT = '#1d1613';
      if (tag === 'tail') { const z = -p[2]; return [z > .53 ? '#efe8dc' : z > .47 ? '#6d3216' : n[1] > .2 ? DEEP : RUST, z > .56 ? .9 : 1.55]; }
      if (tag === 'ear') return n[2] > .25 ? ['#d8c3a8', .35] : [p[1] > a.eye[1] + .062 ? SOOT : '#8a4520', .12];
      if (tag === 'muzzle' || tag === 'jaw') return [n[1] < .1 || p[1] < a.nose[1] - .004 ? CREAM : '#a9552a', .12];
      if (tag === 'skull' || tag === 'cheek') return [n[1] < -.15 || tag === 'cheek' && p[1] < a.eye[1] - .028 ? CREAM : RUST, tag === 'cheek' && p[1] < a.eye[1] - .01 ? .8 : .28];
      if (tag === 'paw' || tag === 'foot') return [SOOT, .1];
      if (tag === 'lower') return [p[1] < .16 ? SOOT : '#7b3a1a', .16];
      if (tag === 'upper' || tag === 'thigh') return [n[1] < -.3 ? '#a8663c' : RUST, tag === 'thigh' ? .7 : .35];
      if (tag === 'neck') return n[1] < -.05 && n[2] > -.6 ? [CREAM, 1.2] : [RUST, 1.05];
      if (tag === 'chest' && n[2] > .45 && n[1] < .3) return [CREAM, 1.1];
      return [between(between(RUST, '#cbb49a', (-.45 - n[1]) * 4), DEEP, (n[1] - .35) * 1.6), .85];
    }},
  bear: {hip: .8, shoulder: .82, len: .92, chest: [.3, .36], belly: [.31, .35], rump: [.29, .33], hump: [.16, .2],
    neck: {len: .3, up: .18, r: [.25, .19]}, head: {len: .37, r: .15, wide: 1.08, muzzle: [.082, .047], drop: .16, cheek: .62, ear: {len: .085, r: .052, out: .3, tip: .8, x: .72}},
    legs: {wide: .19, paw: .062, front: [.15, .095, .072], hind: [.17, .1, .07]}, tail: {len: .1, r: [.05, .03]},
    cell: .032, blend: .05, fur: .06, density: 85,
    paint: (p, n, tag) => tag === 'muzzle' ? ['#6d5038', .12] : tag === 'paw' || tag === 'foot' ? ['#20150f', .25] : [between('#3f2b1c', '#75543a', n[1] * .9 + .1), tag === 'chest' || tag === 'neck' ? 1.2 : .9]},
  deer: {hip: 1.02, shoulder: 1.0, len: .98, chest: [.17, .27], belly: [.18, .235], rump: [.18, .22],
    neck: {len: .52, up: .95, r: [.17, .098]}, head: {len: .36, r: .088, wide: .9, muzzle: [.055, .034], drop: .42, cheek: .55, ear: {len: .19, r: .042, out: .85, up: .5, back: .3, tip: .2, x: .8}},
    legs: {wide: .125, paw: .03, front: [.09, .046, .026], hind: [.125, .052, .027]}, tail: {len: .15, r: [.035, .018], fall: [1.2]},
    cell: .027, blend: .034, fur: .016, density: 150,
    paint: (p, n, tag, a) => tag === 'paw' ? ['#17110d', .1] : tag === 'neck' ? ['#5b3b25', 2.2] : tag === 'tail' || tag === 'rump' && n[2] < -.75 ? ['#c9a67c', 1] : ['lower', 'foot'].includes(tag) ? ['#5d4330', .4] : [between('#8a5832', '#b09372', -n[1] * 1.6 - .3), .8],
    extras(J, a, uniforms) { antlers(J.head, a, uniforms); }},
  chamois: {hip: .72, shoulder: .7, len: .62, chest: [.125, .195], belly: [.13, .165], rump: [.125, .16],
    neck: {len: .29, up: .95, r: [.115, .072]}, head: {len: .225, r: .064, wide: .95, muzzle: [.043, .024], drop: .5, cheek: .55, ear: {len: .115, r: .026, out: .5, up: .85, back: .3, tip: .2, x: .75}},
    legs: {wide: .088, paw: .024, front: [.062, .036, .022], hind: [.085, .038, .022]}, tail: {len: .08, r: [.026, .014], fall: [1.2]},
    cell: .02, blend: .026, fur: .022, density: 150,
    paint(p, n, tag, a) {
      const top = p[1] > a.eye[1] - .02;
      if (tag === 'skull' || tag === 'muzzle' || tag === 'cheek' || tag === 'jaw') return [abs(p[0]) > .03 && abs(p[1] - a.eye[1] + (p[2] - a.eye[2]) * .45) < .018 ? '#1c1410' : top ? '#a88055' : '#dcc7a2', .25];
      if (['lower', 'foot', 'paw', 'tail'].includes(tag)) return ['#1f1713', .3];
      return [between(between('#7f5a3a', '#c3a57d', (-.4 - n[1]) * 3), '#2e2018', (n[1] - .72) * 7), .9];
    },
    extras(J, a, uniforms) { hooks(J.head, a, uniforms); }},
  lynx: {hip: .6, shoulder: .56, len: .6, chest: [.098, .145], belly: [.1, .125], rump: [.1, .135],
    neck: {len: .17, up: .62, r: [.098, .078]}, head: {len: .15, r: .086, wide: 1.08, muzzle: [.05, .03], drop: .16, cheek: .78, ear: {len: .1, r: .034, out: .3, tip: .15, x: .68}, iris: '#b98a2c'},
    legs: {wide: .082, paw: .034, front: [.058, .038, .03], hind: [.08, .04, .029]}, tail: {len: .17, r: [.034, .036, .024], fall: [.5, .7]},
    cell: .0155, blend: .021, fur: .024, density: 190,
    paint(p, n, tag, a) {
      const [x, y, z] = p, spot = Math.sin(x * 61 + z * 17) * Math.sin(y * 57 - z * 23) * Math.sin(z * 49 + y * 11) > .22;
      if (tag === 'tail') return [z < -.44 ? '#17120e' : '#a98a63', .9];
      if (tag === 'ear') return n[2] > .25 ? ['#d9cbb2', .4] : ['#2a211a', .15];
      if (tag === 'muzzle' || tag === 'jaw') return ['#dfd3bf', .15];
      if (tag === 'cheek') return [n[1] < .1 ? '#e2d8c6' : '#a88a66', 2.1];                  // ruff
      if (tag === 'skull') return [n[1] > .2 ? '#a88a66' : '#cdbd9f', .35];
      const base = between('#a5865f', '#e0d5c2', -n[1] * 1.7 - .25);
      return [spot && n[1] > -.5 ? base.lerp(new T.Color('#33271c'), .72) : base, ['paw', 'foot', 'lower'].includes(tag) ? .45 : .95];
    },
    extras(J, a, uniforms) {
      for (const s of [1, -1]) J.head.add(horn([[s * .075, .155, .0], [s * .083, .18, -.004], [s * .086, .205, -.012]], [.0065, .0015], '#0e0b09', uniforms));
    }},
  marmot: {rear: 1.05, hip: .13, shoulder: .13, len: .23, chest: [.075, .08], belly: [.088, .088], rump: [.088, .086],
    neck: {len: .07, up: .35, r: [.066, .054]}, head: {len: .105, r: .05, wide: 1.1, muzzle: [.032, .02], drop: .1, cheek: .7, ear: {len: .024, r: .013, out: .5, tip: .8, x: .8}},
    legs: {wide: .058, paw: .015, front: [.032, .022, .015], hind: [.042, .024, .015]}, tail: {len: .16, r: [.026, .03, .014], fall: [.5, .5]},
    cell: .011, blend: .016, fur: .018, density: 260,
    paint: (p, n, tag) => tag === 'paw' || tag === 'tail' && p[2] < -.25 ? ['#241a13', .7] : tag === 'muzzle' ? ['#a89880', .2] : tag === 'skull' ? ['#4d4237', .4] : [between('#8f7859', '#a87b46', .3 - n[1] * 1.5), 1]}
};

function horn(points, radii, hex, uniforms) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), g = new T.TubeGeometry(curve, 14, 1, 7), p = g.attributes.position, c = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 8) / 14, r = lerp(radii[0], radii[1], t);
    curve.getPointAt(t, c);
    q.fromBufferAttribute(p, i).sub(c).multiplyScalar(r).add(c);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  const m = bead(uniforms, 1, hex);
  m.geometry = g;
  return m;
}
function antlers(head, a, u) {
  for (const s of [1, -1]) {
    const o = [s * .045, .1, .02], beam = [o, [s * .16, .26, -.12], [s * .33, .5, -.14], [s * .34, .78, .02]];
    head.add(horn(beam, [.02, .008], '#8d7350', u));
    for (const [from, to] of [[[s * .06, .13, 0], [s * .1, .2, .24]], [[s * .17, .28, -.12], [s * .24, .36, .13]], [[s * .31, .5, -.13], [s * .42, .68, -.05]], [[s * .34, .62, -.08], [s * .26, .84, -.14]]]) {
      head.add(horn([from, mix(from, to, .5).map((v, i) => i === 1 ? v - .02 : v), to], [.013, .004], '#b9a27c', u));
    }
  }
}
function hooks(head, a, u) {
  for (const s of [1, -1]) head.add(horn([[s * .026, .055, .045], [s * .034, .15, .06], [s * .042, .215, .045], [s * .046, .225, -.005], [s * .047, .185, -.03]], [.0105, .0035], '#0f0c0a', u));
}
