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
  // Head: skull, forehead, cheeks, a muzzle over the jaw. Its parts melt over short distances only.
  const [hx, hy, hz] = n1, L = head.len, R = head.r, drop = head.drop || .12, face = (tag, a, b, r, s_) => add('head', tag, a, b, r, {s: s_, fine: true});
  const wide = head.wide || .95, [r0, r1] = head.muzzle, m0 = [0, hy - R * (head.low ?? .14), hz + R * .7], m1 = [0, m0[1] - L * drop, hz + L - r1];
  face('skull', [0, hy + R * .1, hz + R * .02], [0, hy + R * .06, hz + R * .55], [R, R * .84], [wide, .95, 1]);
  if (head.brow) face('skull', [0, hy + R * .52, hz + R * .4], null, R * head.brow, [1.25, .85, 1]);
  face('muzzle', m0, m1, head.muzzle, [head.snub || .9, 1, 1]);
  face('jaw', [0, m0[1] - r0 * .5, hz + R * .35], [0, m1[1] - r1 * .6, m1[2] - r1 * .5], [r0 * .72, r1 * .62], [.88, .8, 1]);
  if (head.pads) for (const s of [1, -1]) face('muzzle', [s * r1 * .55, m1[1] - r1 * .15, m1[2] + r1 * .1], null, r1 * head.pads, [1, .85, 1]);
  for (const s of [1, -1]) face('cheek', [s * R * .48, hy - R * .18, hz + R * .25], null, R * (head.cheek || .55), [1, 1, 1]);
  const ears = [1, -1].map(s => {
    const {len: l, at: [x, y, z], out = .25, back = .1, ...e} = head.ear, name = s > 0 ? 'earL' : 'earR', root = [s * R * x, hy + R * y, hz + R * z];
    bone(name, 'head', root);
    return {...leaf(name, root, [s * out, 1, -back], [s * (e.turn ?? .4), 0, 1], l, e), tip: [root[0] + s * l * out / hypot(out, 1, back), root[1] + l / hypot(out, 1, back), root[2] - l * back / hypot(out, 1, back)]};
  });
  // Legs. Front: shoulder, elbow (points back), wrist, toes; from the elbow down a straight column.
  // Hind: hip, knee (points forward), hock, toes. Hoofed animals stand on long, upright feet: wrist and hock are high.
  const [wrist, hock] = legs.hoofed ? [.36, .4] : [.22, .31];
  const feet = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const w = legs.wide, F = legs.front, H = legs.hind, fy = shoulder - chest[1] * .25;
    const f = [[s * w, fy, zs * .72], [s * w * 1.02, fy * .67, zs * .72 - fy * .1], [s * w * .95, fy * wrist, zs * .72 - fy * .08], [s * w * .95, legs.paw * .8, zs * .72 - fy * .06]];
    const hy_ = hip - rump[1] * .1;
    const h = [[s * w * .98, hy_, zh * .85], [s * w * 1.08, hy_ * .66, zh * .85 + hy_ * .12], [s * w * .98, hy_ * hock, zh * .85 - hy_ * .13], [s * w * .98, legs.paw * .8, zh * .85 - hy_ * .1]];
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
      if (!legs.hoofed) add(B, 'lower', j[2], null, r[2] * 1.15);
      if (legs.toes) for (let t = 0; t < legs.toes; t++) {
        const q = (t + .5) / legs.toes * 2 - 1;
        add(C, 'paw', [j[3][0] + q * legs.paw * .78, legs.paw * .46, j[3][2] + legs.paw * (2.15 - q * q * .4)], null, legs.paw * 1.15 / legs.toes + legs.paw * .12, {fine: true});
      }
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
  // Points on the skin: the nose, an eye, and the line of the mouth from corner to corner.
  const skin = (from, dir) => surfacePoint(parts, d.blend, from, dir), look = head.look || [.78, .3, .62], lip = t => [0, lerp(m0[1] - r0 * .52, m1[1] - r1 * .5, t), lerp(m0[2] + r0 * .1, m1[2], t)];
  const side = [head.grin ?? .15, .45, .75, 1].map(t => skin(lip(t), [1, -.12, t > .9 ? .55 : 0])), mouth = [...side, skin(lip(1), [0, -.12, 1]), ...side.reverse().map(([x, y, z]) => [-x, y, z])];
  return {bones, parts, feet, ears, mouth, look, nose: skin(m1, [0, .42, 1]), stroke: [skin([0, hy, hz], [0, 1, -.25]), skin(mix(n0, n1, .45), [0, 1, 0]), skin([0, spineY, zs * .1], [0, 1, 0])], eye: skin([0, hy + R * .1, hz + R * .4], look)};
}

// An ear: a cupped leaf with a back and a hollow front. base: width at the root, belly: where it is
// widest, round: shape of the tip (1 pointed, 2 round), all in shares.
function leaf(bone, root, axis, open, len, {wide, base = .7, belly = .35, round = 1.2, cup = .5}) {
  const A = new T.Vector3(...axis).normalize(), O = new T.Vector3(...open), S = new T.Vector3(), rows = 10, cols = 8;
  O.addScaledVector(A, -O.dot(A)).normalize();
  S.crossVectors(A, O);
  const position = [], index = [], tags = [];
  for (const front of [0, 1]) for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const u = i / rows, v = j / cols * 2 - 1, w = wide * (u < belly ? lerp(base, 1, sin(u / belly * PI / 2)) : max(0, 1 - ((u - belly) / (1 - belly)) ** round) ** (1 / round));
    const deep = w * (-cup * (1 - v * v) + front * .22 * (1 - v ** 4)), q = new T.Vector3(...root).addScaledVector(A, len * (u * 1.15 - .15)).addScaledVector(S, w * v).addScaledVector(O, deep), k = position.length / 3;
    position.push(q.x, q.y, q.z);
    tags.push(front && abs(v) < .9 ? 'inner' : 'ear');
    if (i && j) index.push(...front ? [k, k - 1, k - cols - 2, k, k - cols - 2, k - cols - 1] : [k, k - cols - 2, k - 1, k, k - cols - 1, k - cols - 2]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const normal = [...g.attributes.normal.array];
  for (let i = 0; i < normal.length; i += 3) if (hypot(normal[i], normal[i + 1], normal[i + 2]) < .5) normal.splice(i, 3, A.x, A.y, A.z);      // the very tip
  return {bone, tags, position, index, normal};
}

const cache = new Map(), DARK = new T.Color('#120c08');
// Shapes are built once per species and shared by all its members.
export function* shaping(species, d = SPEC[species]) {
  if (!cache.has(species)) {
    const a = anatomy(d);
    const R = d.head.r, ball = (d.head.eyes || .15) * R, hue = new T.Color();
    cache.set(species, {...a, ...yield* sculpting({bones: a.bones, parts: a.parts, cell: d.cell, blend: d.blend, sheets: a.ears, paint(p, n, tag) {
      // Short hair and dark skin around the eyes and the nose; no coat is of one even colour.
      const [hex, hair] = d.paint(p, n, tag, a, d), eye = hypot(abs(p[0]) - a.eye[0], p[1] - a.eye[1], p[2] - a.eye[2]), nose = hypot(p[0] - a.nose[0], p[1] - a.nose[1], p[2] - a.nose[2]) / R;
      const [x, y, z] = p.map(v => v / d.hip), patch = sin(x * 9 + sin(z * 7) * 1.7) * sin(y * 11 + sin(x * 8 + z * 5)) * sin(z * 10 + 1.3);
      hue.set(hex).multiplyScalar(1 + patch * .16).lerp(DARK, 1 - smooth(eye, ball * 1.05, ball * 1.75));
      return [hue, hair * smooth(eye, ball, ball * 3) * smooth(nose, .15, .6)];
    }})});
  }
  return cache.get(species);
}

export function quadruped(species, d, uniforms, shells = 0) {
  const shape = finish(shaping(species, d)), it = embody(shape, uniforms, {shells, hair: d.fur, density: d.density});
  const {joints: J, root} = it;
  const R = d.head.r, ball = R * (d.head.eyes || .15);
  for (const s of [1, -1]) {
    // The eyeball sits in the skull between two lids; the pupil looks out along its axis.
    const socket = new T.Group(), out = new T.Vector3(s * shape.look[0] * .75, shape.look[1] * .3, shape.look[2]).normalize(), pupil = bead(uniforms, 1, '#050302'), P = pupil.geometry = new T.SphereGeometry(1, 16, 5, 0, TAU, 0, d.head.pupil || .75).rotateX(PI / 2);
    socket.position.set(...shape.eye.map((v, i) => (i ? v : v * s) - J.head.rest[i])).addScaledVector(out, -ball * .6);
    socket.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), out);
    // A cap lying on the eyeball, narrowed to a slit in some.
    for (let i = 0, a = P.attributes.position; i < a.count; i++) { const q = new T.Vector3(a.getX(i) * (d.head.slit || 1), a.getY(i), a.getZ(i)).setLength(ball * 1.03); a.setXYZ(i, q.x, q.y, q.z); }
    socket.add(bead(uniforms, ball, d.head.iris || '#1a0f06'), pupil);
    for (const [turn, open] of [[-.32, d.head.calm || .42], [PI + .3, .31]]) {
      const lid = bead(uniforms, 1, d.head.lid || '#1b130d');
      lid.geometry = new T.SphereGeometry(ball * 1.2, 14, 6, 0, TAU, 0, PI * open).rotateX(turn);
      lid.material.side = T.DoubleSide;
      socket.add(lid);
    }
    J.head.add(socket);
  }
  const nose = bead(uniforms, d.head.muzzle[1] * d.head.nose, d.head.pink || '#0d0a09', [1.2, .85, .7]);
  nose.position.set(0, shape.nose[1] - J.head.rest[1], shape.nose[2] - J.head.rest[2] - d.head.muzzle[1] * d.head.nose * .35);
  const local = q => q.map((v, i) => v - J.head.rest[i]), lips = shape.mouth, chin = lips[4];
  J.head.add(nose, horn(lips.map(local), [R * .022, R * .022], '#0e0806', uniforms), horn([shape.nose, mix(shape.nose, chin, .5), chin].map(local), [R * .02, R * .02], '#0e0806', uniforms, 4));
  d.extras?.(J, shape, uniforms);

  // ---- movement ----
  const angle = (from, to) => { const a = atan2(to[2] - from[2], to[1] - from[1]); return a < 0 ? a + TAU : a; };
  const legs = Object.entries(shape.feet).map(([key, {names, j, front}]) => ({key, front, left: key[1] === 'L', bones: names.map(n => J[n]),
    rest: j, lengths: [0, 1, 2].map(i => hypot(j[i + 1][1] - j[i][1], j[i + 1][2] - j[i][2])), angles: [0, 1, 2].map(i => angle(j[i], j[i + 1])), lean: atan2(j[3][2] - j[0][2], j[0][1] - j[3][1]), root: J[names[0]].position.z}));
  const legLength = d.hip * .92, v = new T.Vector3(), tails = Object.keys(J).filter(n => /^tail/.test(n)).map(n => J[n]);
  let phase = 0, clock = Math.random() * 50, idle = 0, pitch = 0, roll = 0, sit = 0, pace = 0, look = 0;

  // speed (m/s), turn (rad/s), height(x, z): ground in scene coordinates; rests: sits down when it has stood for a while.
  // gaze: angle to what it looks at; pet: how much it enjoys being stroked, 0-1.
  function update(dt, {speed = 0, turn = 0, height, rests = true, gaze: aim, pet = 0}) {
    clock += dt;
    pace += (speed - pace) * min(1, dt * 8);
    idle = speed ? 0 : idle + dt;
    sit += ((rests && idle > 7 ? 1 : 0) - sit) * min(1, dt * 2.5);
    const f = pace / legLength;                                   // speed in leg lengths per second
    const run = smooth(f, 9, 20), trot = smooth(f, 3, 6), move = smooth(f, .1, 1.2);
    const stride = legLength * lerp(lerp(1.06, 2, trot), 5.2, run), sweep = legLength * lerp(lerp(.66, .8, trot), 1.1, run), duty = sweep / stride;
    phase += dt * pace / stride;
    const wave = phase * TAU;

    // Lean with the ground under the four feet.
    const under = legs.map(l => { v.set(l.rest[0][0], 0, l.rest[3][2]); root.localToWorld(v); return height(v.x, v.z) - root.position.y; });
    const mean = pick => { let s = 0, c = 0; legs.forEach((l, i) => { if (pick(l)) { s += under[i]; c++; } }); return s / c; };
    const front = mean(l => l.front), back = mean(l => !l.front), left = mean(l => l.left), right = mean(l => !l.left);
    const ease = min(1, dt * 10);
    pitch += (atan2(front - back, d.len) - pitch) * ease;
    roll += (atan2(left - right, d.legs.wide * 2) * .55 - roll) * ease;
    const bounce = move * (abs(sin(wave)) * .025 * trot * (1 - run) + run * .07 * sin(wave + .6)) * legLength * 3;
    const breath = sin(clock * 2.1) * .004 * d.hip;
    const y = (front + back) / 2 - abs(sin(pitch)) * legLength * .12 + bounce + breath - sit * d.hip * (d.rear ? .2 : .3) - move * .03 * legLength - run * .06 * legLength;
    J.trunk.position.y = J.trunk.rest[1] + y;
    // Marmots stand up on their hind legs to keep watch.
    const upright = d.rear ? sit : 0, lift = sit * (d.rear || .85) + run * sin(wave + .4) * .1;
    const flex = run * sin(wave - .5) * .2;
    J.trunk.rotation.set(-pitch * .96 - lift, 0, roll - turn * .06 * (1 + run), 'YXZ');
    J.hips.rotation.x = -flex + sit * -.15;
    J.chest.rotation.x = flex * .6 + sit * .2;
    J.chest.rotation.y = turn * .1;

    // Look around when standing, steady the head when moving.
    const gaze = (1 - move) * (sin(clock * .31) * .55 + sin(clock * .83) * .2) * (sin(clock * .11) > -.3 ? 1 : .2);
    look += ((aim === undefined ? gaze : clamp(aim, -1.15, 1.15)) + turn * .35 - look) * min(1, dt * 3);
    J.neck.rotation.set((pitch + lift) * (d.rear ? .45 : .55) + run * .16 - sit * .12 + sin(wave * 2) * .03 * trot, look * .5, 0);
    J.head.rotation.set((pitch + lift) * .4 + run * .12 + (1 - move) * sin(clock * .19) * .1 + pet * (.14 + .05 * sin(clock * 1.9)), look * .5, sin(clock * .23) * .06 * (1 - move) + pet * .13 * sin(clock * .9));
    // Ears turn to a sound now and then and lie back in a run.
    [J.earL, J.earR].forEach((b, i) => { b.rotation.set(-run * .5 - pet * .35, 0, (i ? 1 : -1) * run * .15 + (sin(clock * .7 + i * 2.1) > .9 ? sin(clock * 24) * .12 : 0)); });
    tails.forEach((b, i) => {
      const k = i / max(1, tails.length - 1);
      b.rotation.x = (d.tail.carry ?? 0) * (i ? .3 : 1) * (1 - .8 * run) + run * (i ? .02 : .12) * sin(wave - i * .8) + sin(clock * 1.3 - i) * .03 + sit * (i ? -.08 : lift + .15 + atan2(d.tail.fall?.[0] ?? .5, .86));
      b.rotation.y = sin(clock * 1.5 - i * .7) * .1 * (1 - run) + pet * sin(clock * 7 - i * .6) * .16 + sin(wave - i * .9) * .09 * move - turn * .22 + sit * (.3 + .35 * k);
    });

    // Every foot stays where it lands: the leg is solved from hip to ground.
    root.updateMatrixWorld(true);
    const trunk = J.trunk.rotation.x, base = {f: trunk + J.chest.rotation.x, h: trunk + J.hips.rotation.x};
    legs.forEach((l, i) => {
      const walk = (l.left ? 0 : .5) + (l.front ? .25 : 0), trotting = l.front === l.left ? 0 : .5, gallop = (l.front ? .48 : 0) + (l.left ? 0 : .12);
      let c = phase + lerp(lerp(walk, trotting, trot), gallop, run);
      c -= Math.floor(c);
      const planted = c < duty, s = planted ? c / duty : (c - duty) / (1 - duty);
      const reach = planted ? .5 - s : smooth(s, 0, 1) - .5, arc = planted ? 0 : sin(s * PI);
      let z = l.rest[3][2] + move * reach * sweep; const h = move * arc * legLength * lerp(.17, .34, run), fold = planted ? 0 : move * sin(PI * s ** .75) * (l.front ? lerp(.95, 1.3, run) : lerp(.6, .9, run));
      v.set(l.rest[0][0], 0, z);
      root.localToWorld(v);
      let ground = height(v.x, v.z) - root.position.y;
      if (l.front && upright > .01) {                             // paws held at the chest
        ground = lerp(ground, y + shape.feet.fL.j[0][1] * .95, upright);
        z = lerp(z, d.len * .28, upright);
      }
      if (!l.front) z += sit * d.len * (d.rear ? .3 : .5);
      // The shoulder blade glides along the ribs with the leg.
      l.bones[0].position.z = l.root + move * reach * sweep * (l.front ? .24 : .08);
      l.bones[0].updateWorldMatrix(false, false);
      const joint = l.bones[0].getWorldPosition(v);
      root.worldToLocal(joint);
      const hip = [0, joint.y, joint.z], toe = [0, ground + h + d.legs.paw * .8, z];
      // The foot leans with the whole leg while it carries and folds back when it swings forward.
      const lean = atan2(toe[2] - hip[2], hip[1] - toe[1]) - l.lean, a3 = l.angles[2] - lean * move + fold + (l.front ? 0 : sit * (d.rear ? .95 : -1.15)) + (l.front ? upright * .8 : 0);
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
  return {...it, stroke: shape.stroke, update, get sitting() { return sit; }, height: d.hip + d.rump[1]};
}

// ---- species (metres) ----
const mixed = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t, 0, 1));
const FACE = ['skull', 'cheek', 'muzzle', 'jaw'], LEG = ['upper', 'lower', 'foot', 'paw'];
// How far along the muzzle a point of the head lies: 0 at the eye, 1 at the nose.
const ahead = (p, a) => clamp((p[2] - a.eye[2]) / (a.nose[2] - a.eye[2]), -1, 1);
export const SPEC = {
  fox: {hip: .335, shoulder: .325, len: .36, chest: [.062, .092], belly: [.055, .07], rump: [.062, .078],
    neck: {len: .15, up: .72, r: [.066, .052]}, head: {len: .168, r: .05, wide: 1.0, muzzle: [.027, .0125], low: .2, drop: .1, cheek: .6, look: [.66, .3, .7], slit: .4, eyes: .155, nose: .75, iris: '#8a5a1c',
      ear: {len: .088, wide: .031, at: [.62, .6, -.02], out: .2, turn: .3, base: .9, belly: .22, round: 1.15, cup: .5}},
    legs: {wide: .052, paw: .0165, front: [.032, .0195, .0125], hind: [.043, .021, .0125]},
    tail: {len: .43, r: [.026, .046, .06, .05, .012], fall: [.75, .62, .4, .3], carry: -.16},
    cell: .0085, blend: .0125, fur: .026, density: 235,
    paint(p, n, tag, a) {
      const RUST = '#8a5232', DEEP = '#5f3826', CREAM = '#ded5c7', SOOT = '#1b1512';
      if (tag === 'tail') { const z = -p[2]; return [mixed(mixed(n[1] > .2 ? DEEP : RUST, '#4d2a1a', smooth(z, .4, .52)), '#efe8dc', smooth(z, .53, .56)), z > .56 ? .9 : 1.55]; }
      if (tag === 'ear') return [mixed('#8a4a2a', SOOT, (p[1] - a.eye[1] - .035) / .03), .14];
      if (tag === 'inner') return ['#cbbba6', .3];
      if (FACE.includes(tag)) {
        // White cheeks and lips, a dark smudge from the eye to the whiskers.
        const t = ahead(p, a), line = lerp(a.eye[1] - .027, a.nose[1] - .007, max(0, t)), white = smooth(line - p[1], -.003, .004), smudge = (1 - smooth(abs(t - .5), .12, .4)) * smooth(abs(p[0]), .006, .014);
        return [mixed(mixed(RUST, SOOT, smudge * .5), CREAM, white), tag === 'cheek' && t < 0 ? lerp(.35, .85, white) : lerp(.28, .1, smooth(t, 0, .4))];
      }
      if (tag === 'paw' || tag === 'foot') return [SOOT, .1];
      if (tag === 'lower') return [mixed(SOOT, '#7b3a1a', smooth(p[1], .13, .2)), .16];
      if (tag === 'upper' || tag === 'thigh') return [n[1] < -.3 ? '#a8663c' : RUST, tag === 'thigh' ? .7 : .35];
      if (tag === 'neck') return n[1] < -.05 && n[2] > -.6 ? [CREAM, 1.2] : [RUST, 1.05];
      if (tag === 'chest' && n[2] > .45 && n[1] < .3) return [CREAM, 1.1];
      return [mixed(mixed(RUST, '#cbb49a', (-.45 - n[1]) * 4), DEEP, (n[1] - .35) * 1.6), .85];
    }},
  bear: {hip: .84, shoulder: .87, len: .98, chest: [.225, .285], belly: [.245, .295], rump: [.225, .26], hump: [.13, .16],
    neck: {len: .42, up: .22, r: [.2, .125]}, head: {len: .4, r: .165, wide: 1.08, brow: .6, muzzle: [.092, .073], low: .36, drop: .05, cheek: .62, snub: .92, look: [.5, .32, .8], eyes: .09, nose: .5, iris: '#3a2010',
      ear: {len: .118, wide: .063, at: [.8, .72, -.15], out: .5, turn: .3, base: .8, belly: .5, round: 2, cup: .45}},
    legs: {wide: .17, paw: .075, toes: 5, front: [.125, .088, .078], hind: [.18, .108, .08]}, tail: {len: .1, r: [.05, .03]},
    cell: .024, blend: .045, fur: .055, density: 110,
    paint(p, n, tag, a) {
      const DARK_ = '#281b12', BROWN = '#4a3321', GOLD = '#7d5d3e', t = ahead(p, a);
      if (tag === 'ear') return ['#5a4029', .5];
      if (tag === 'inner') return ['#9a7c5a', .6];
      if (FACE.includes(tag)) return [mixed(mixed(BROWN, GOLD, .25 + n[1] * .3), '#8f7253', smooth(t, .12, .5) * .85), lerp(.42, .1, smooth(t, -.1, .45))];
      if (LEG.includes(tag)) return [mixed(DARK_, BROWN, (p[1] - .2) / .4), tag === 'paw' ? .12 : tag === 'foot' ? .35 : .75];
      return [mixed(mixed(DARK_, BROWN, n[1] + .9), GOLD, (n[1] - .1) * .7 * smooth(p[2], -.3, .5)), tag === 'neck' ? .75 : tag === 'chest' ? 1.05 : .9];
    },
    extras(J, a, uniforms) {
      // Long, slightly bent claws.
      for (const {names, j} of Object.values(a.feet)) for (const q of [-.8, -.4, 0, .4, .8]) {
        const o = [j[3][0] + q * .06, .042, j[3][2] + .2 - q * q * .03].map((v, i) => v - J[names[2]].rest[i]);
        J[names[2]].add(horn([o, [o[0], o[1] - .004, o[2] + .03], [o[0], o[1] - .03, o[2] + .055]], [.009, .002], '#2b2119', uniforms, 5));
      }
    }},
  deer: {hip: 1.04, shoulder: 1.03, len: 1.0, chest: [.155, .265], belly: [.16, .215], rump: [.16, .2],
    neck: {len: .52, up: .95, r: [.16, .088]}, head: {len: .35, r: .086, wide: .86, muzzle: [.062, .042], low: .16, drop: .3, cheek: .56, snub: .82, look: [.86, .24, .44], eyes: .17, nose: .56,
      ear: {len: .2, wide: .047, at: [.78, .5, -.3], out: 1, back: .3, turn: .8, base: .4, belly: .45, round: 1.5, cup: .6}},
    legs: {hoofed: true, wide: .12, paw: .026, front: [.085, .043, .025], hind: [.12, .05, .026]}, tail: {len: .15, r: [.035, .018], fall: [1.2]},
    cell: .021, blend: .032, fur: .016, density: 150,
    paint(p, n, tag, a) {
      const RED = '#7c5133', GREY = '#5c4636', t = ahead(p, a);
      if (tag === 'ear') return ['#6b5140', .25];
      if (tag === 'inner') return ['#c4b096', .5];
      if (FACE.includes(tag)) return [mixed(mixed('#6f5240', '#8a6c52', smooth(t, 0, .7)), '#cbb99f', smooth(a.nose[1] - .03 - p[1] + (1 - t) * -.09, 0, .02) * smooth(t, .5, .8)), .22];
      if (tag === 'paw') return ['#17110d', .1];
      if (tag === 'neck') return [mixed('#4a3324', '#694a33', n[1] + .2), 2.1];
      if (tag === 'tail' || tag === 'rump' && n[2] < -.7) return ['#c9ae88', 1];
      if (LEG.includes(tag)) return [mixed(GREY, RED, (p[1] - .45) / .3), .4];
      return [mixed(mixed(RED, '#a58a6c', -n[1] * 1.6 - .5), '#5a3c28', (n[1] - .75) * 3), .8];
    },
    extras(J, a, uniforms) { antlers(J.head, a, uniforms); }},
  chamois: {hip: .72, shoulder: .7, len: .62, chest: [.122, .19], belly: [.125, .16], rump: [.122, .155],
    neck: {len: .29, up: .95, r: [.112, .07]}, head: {len: .21, r: .062, wide: .92, muzzle: [.044, .029], low: .18, drop: .35, cheek: .54, snub: .84, look: [.8, .28, .52], eyes: .18, nose: .52,
      ear: {len: .115, wide: .027, at: [.7, .55, -.45], out: .4, back: .3, turn: .5, base: .45, belly: .4, round: 1.4, cup: .6}},
    legs: {hoofed: true, wide: .088, paw: .024, front: [.06, .035, .021], hind: [.083, .038, .021]}, tail: {len: .08, r: [.026, .014], fall: [1.2]},
    cell: .0165, blend: .024, fur: .022, density: 150,
    paint(p, n, tag, a) {
      if (tag === 'ear') return ['#5b4431', .25];
      if (tag === 'inner') return ['#cdb998', .4];
      if (FACE.includes(tag)) {
        // Pale face with a dark band from the horn through the eye to the lips.
        const t = ahead(p, a), band = abs(p[1] - lerp(a.eye[1], a.nose[1] - .012, t)) / (.015 + .007 * (1 - abs(t))), front = smooth(abs(p[0]), .012, .024);
        return [mixed(mixed('#d9c6a4', '#8b6748', smooth(p[1] - a.eye[1], .012, .045)), '#1f1611', (1 - smooth(band, .7, 1.25)) * front * smooth(t, -1, -.5) * (1 - smooth(t, .8, .95))), .22];
      }
      if (['lower', 'foot', 'paw', 'tail'].includes(tag)) return ['#1f1713', .3];
      return [mixed(mixed('#76553a', '#bda37f', (-.4 - n[1]) * 3), '#2a1e17', (n[1] - .72) * 7), .9];
    },
    extras(J, a, uniforms) { hooks(J.head, a, uniforms); }},
  lynx: {hip: .6, shoulder: .56, len: .6, chest: [.092, .14], belly: [.092, .118], rump: [.096, .13],
    neck: {len: .17, up: .62, r: [.095, .075]}, head: {len: .148, r: .084, wide: 1.06, brow: .5, muzzle: [.044, .03], low: .34, drop: .02, cheek: .66, snub: 1.15, pads: .68, look: [.5, .24, .82], eyes: .15, calm: .5, pupil: .6, grin: .75, nose: .46, pink: '#5a332a', iris: '#94793a',
      ear: {len: .098, wide: .042, at: [.62, .6, -.1], out: .35, turn: .25, base: .95, belly: .15, round: 1.25, cup: .45}},
    legs: {wide: .08, paw: .034, toes: 4, front: [.056, .038, .031], hind: [.08, .04, .03]}, tail: {len: .17, r: [.034, .036, .024], fall: [.5, .7]},
    cell: .0145, blend: .02, fur: .024, density: 190,
    paint(p, n, tag, a) {
      const [x, y, z] = p, SAND = '#977d5d', PALE = '#d8cdbb', INK = '#2a2019', wild = sin(x * 21 + y * 13) * 1.4;
      if (tag === 'tail') return [mixed(SAND, '#15100d', smooth(-z, .4, .45)), .9];
      if (tag === 'ear') return [mixed(INK, '#8d8273', 1 - abs((y - a.eye[1] - .075) / .03)), .15];
      if (tag === 'inner') return ['#cfc2ad', .45];
      if (FACE.includes(tag)) {
        // White around the eyes and the lips, dark lines over the brow and across the cheeks.
        const t = ahead(p, a), eye = hypot((abs(x) - a.eye[0]) * .8, y - a.eye[1], z - a.eye[2]), low = smooth(a.eye[1] - .03 - y, -.012, .02);
        const line = tag === 'cheek' ? smooth(sin((y - a.eye[1]) * 150 + z * 60), .75, .95) * .55 : smooth(cos(x * 170), .6, .95) * smooth(y - a.eye[1], .02, .04) * .6;
        return [mixed(mixed(SAND, PALE, max(low, (1 - smooth(eye, .02, .036)) * .85, smooth(t, .4, .7) * .6)), INK, line), tag === 'cheek' && t < .1 ? 1.9 : lerp(.35, .12, smooth(t, 0, .6))];
      }
      const spot = smooth(sin(x * 74 + z * 29 + wild) * sin(y * 71 - z * 33 + wild) * sin(z * 63 + y * 17), .16, .34) * smooth(n[1], -.6, -.2) * (LEG.includes(tag) ? .85 : .6);
      return [mixed(mixed(mixed(SAND, '#6f583f', (n[1] - .5) * 1.4), PALE, -n[1] * 1.7 - .25), INK, spot), LEG.includes(tag) ? .4 : .95];
    },
    extras(J, a, uniforms) {
      a.ears.forEach(({bone, tip}) => { for (const q of [-1, 0, 1]) J[bone].add(horn([[0, 0, 0], [q * .003, .02, -.002], [q * .006, .042, -.01]].map(o => o.map((v, i) => v + tip[i] - J[bone].rest[i] - (i === 1 ? .008 : 0))), [.004, .0008], '#0e0b09', uniforms, 5)); });
    }},
  marmot: {rear: 1.05, hip: .13, shoulder: .13, len: .25, chest: [.068, .075], belly: [.08, .082], rump: [.08, .08],
    neck: {len: .075, up: .4, r: [.06, .046]}, head: {len: .098, r: .044, wide: 1.12, brow: .5, muzzle: [.03, .024], low: .26, drop: .04, cheek: .7, look: [.8, .34, .5], eyes: .14, nose: .34,
      ear: {len: .04, wide: .0185, at: [.95, .5, -.35], out: .75, turn: .7, base: .8, belly: .45, round: 2, cup: .5}},
    legs: {wide: .055, paw: .016, toes: 4, front: [.03, .021, .015], hind: [.04, .023, .016]}, tail: {len: .16, r: [.024, .032, .014], fall: [.5, .5]},
    cell: .009, blend: .014, fur: .017, density: 260,
    paint(p, n, tag, a) {
      if (tag === 'ear' || tag === 'inner') return ['#6e5a45', .2];
      if (FACE.includes(tag)) { const t = ahead(p, a); return [mixed(mixed('#3b332b', '#8b765c', smooth(a.eye[1] - .012 - p[1], 0, .02)), '#b3a48b', smooth(t, .25, .6)), lerp(.5, .15, smooth(t, 0, .5))]; }
      if (tag === 'tail') return [mixed('#6f5840', '#1f1712', smooth(-p[2], .2, .27)), 1.1];
      if (LEG.includes(tag)) return [tag === 'paw' ? '#2a2019' : '#8a6d49', .4];
      return [mixed('#77654e', '#a07848', .35 - n[1] * 1.3), 1];
    },
    extras(J, a, uniforms) {
      for (const s of [1, -1]) {
        const tooth = bead(uniforms, 1, '#d8b06c', [.0024, .005, .0018]), at = a.mouth[4];
        tooth.position.set(s * .0025, at[1] - J.head.rest[1] - .001, at[2] - J.head.rest[2] + .0005);
        J.head.add(tooth);
      }
    }},
  wolf: {hip: .75, shoulder: .77, len: .8, chest: [.112, .18], belly: [.1, .135], rump: [.108, .145],
    neck: {len: .27, up: .5, r: [.135, .1]}, head: {len: .255, r: .097, wide: 1.04, muzzle: [.057, .036], low: .2, drop: .08, cheek: .62, look: [.62, .3, .74], slit: .8, eyes: .125, nose: .72, iris: '#b58a34',
      ear: {len: .118, wide: .044, at: [.62, .62, -.1], out: .22, turn: .3, base: .9, belly: .25, round: 1.35, cup: .5}},
    legs: {wide: .09, paw: .036, toes: 4, front: [.062, .037, .028], hind: [.086, .04, .028]},
    tail: {len: .44, r: [.036, .056, .062, .05, .016], fall: [1.3, 1.3, 1.2, 1], carry: -.05},
    cell: .0175, blend: .025, fur: .042, density: 165,
    paint(p, n, tag, a) {
      const GREY = '#746a5c', DARK_ = '#3a342e', PALE = '#cfc5b2', OCHRE = '#7d6c56';
      if (tag === 'tail') return [mixed(mixed(GREY, DARK_, n[1] * .7 + .1), '#1c1815', smooth(-p[2], .72, .8)), 1.2];
      if (tag === 'ear') return ['#6b5a45', .2];
      if (tag === 'inner') return ['#b9aa92', .35];
      if (FACE.includes(tag)) { const t = ahead(p, a), line = lerp(a.eye[1] - .035, a.nose[1] - .012, max(0, t)), white = smooth(line - p[1], -.012, .012); return [mixed(mixed(mixed(GREY, OCHRE, .5 + t * .4), DARK_, smooth(p[1] - a.eye[1], .01, .05) * .55), PALE, white), tag === 'cheek' && t < .1 ? 1.1 : lerp(.35, .12, smooth(t, 0, .5))]; }
      if (LEG.includes(tag)) return [mixed(OCHRE, '#aea08a', n[1] < -.2 ? .8 : .3), tag === 'paw' || tag === 'foot' ? .14 : tag === 'lower' ? .22 : .6];
      const saddle = smooth(n[1], .15, .8) * (tag === 'neck' ? .6 : 1);
      return [mixed(mixed(GREY, PALE, (-.2 - n[1]) * 1.6), DARK_, saddle * .8 + sin(p[2] * 40 + p[0] * 22) * .08), tag === 'neck' || tag === 'chest' ? 1.25 : .95];
    }},
  roe: {hip: .73, shoulder: .67, len: .64, chest: [.093, .152], belly: [.1, .13], rump: [.104, .13],
    neck: {len: .35, up: 1.02, r: [.082, .05]}, head: {len: .2, r: .056, wide: .9, muzzle: [.037, .026], low: .16, drop: .3, cheek: .56, snub: .84, look: [.86, .26, .44], eyes: .21, nose: .7,
      ear: {len: .135, wide: .036, at: [.72, .6, -.3], out: .75, back: .2, turn: .7, base: .45, belly: .45, round: 1.5, cup: .6}},
    legs: {hoofed: true, wide: .074, paw: .018, front: [.05, .026, .0155], hind: [.076, .031, .016]}, tail: {len: .045, r: [.022, .014], fall: [1.2]},
    cell: .0142, blend: .021, fur: .013, density: 180,
    paint(p, n, tag, a) {
      const RED = '#7a4f31', t = ahead(p, a);
      if (tag === 'ear') return ['#7a5a40', .22];
      if (tag === 'inner') return ['#d8c9b0', .4];
      if (FACE.includes(tag)) return [t > .62 ? mixed('#241a14', '#efe6d6', smooth(a.nose[1] - .012 - p[1], 0, .012)) : mixed('#8a6242', '#7d746a', smooth(t, 0, .5)), .18];
      if (tag === 'paw') return ['#17110d', .08];
      // A white patch behind.
      if (tag === 'tail' || (tag === 'rump' || tag === 'thigh') && n[2] < -.62) return ['#ece2d0', .9];
      if (LEG.includes(tag)) return [mixed('#8f6a48', RED, (p[1] - .3) / .3), .35];
      return [mixed(mixed(RED, '#cfae86', -n[1] * 1.5 - .45), '#6f4426', (n[1] - .75) * 2.5), .8];
    },
    extras(J, a, u) {
      for (const s of [1, -1]) {
        const o = [s * .024, .05, .008], fork = [s * .058, .17, .004];
        J.head.add(horn([o, [s * .044, .11, .0], fork, [s * .056, .225, -.012]], [.0095, .0025], '#6f5a40', u));
        J.head.add(horn([[s * .049, .125, .002], [s * .054, .155, .03], [s * .056, .18, .046]], [.006, .002], '#8d785a', u, 6), horn([fork, [s * .058, .19, -.022], [s * .06, .21, -.038]], [.005, .002], '#8d785a', u, 6));
      }
    }},
  squirrel: {rear: .95, hip: .082, shoulder: .072, len: .125, chest: [.03, .034], belly: [.032, .036], rump: [.036, .04],
    neck: {len: .036, up: .6, r: [.028, .022]}, head: {len: .052, r: .0235, wide: .96, muzzle: [.0135, .0095], low: .26, drop: .12, cheek: .66, look: [.82, .34, .46], eyes: .24, nose: .42,
      ear: {len: .026, wide: .0095, at: [.6, .7, -.2], out: .25, turn: .5, base: .8, belly: .35, round: 1.5, cup: .5}},
    legs: {wide: .026, paw: .0085, toes: 4, front: [.0145, .0092, .0062], hind: [.024, .0125, .0072]}, tail: {len: .2, r: [.009, .021, .028, .027, .01], fall: [-1.1, -1.5, -1.1, -.2], carry: -.12},
    cell: .0052, blend: .0075, fur: .011, density: 420,
    paint(p, n, tag, a) {
      const BROWN = '#35231a', RUST = '#513122', WHITE = '#e9e2d6', t = FACE.includes(tag) ? ahead(p, a) : 0;
      if (tag === 'tail') return [mixed(BROWN, '#24160f', abs(sin(p[1] * 60)) * .5), 1.9];
      if (tag === 'ear') return [BROWN, .7];
      if (tag === 'inner') return ['#8a6a55', .3];
      if (FACE.includes(tag)) return [mixed(mixed(BROWN, RUST, .4), WHITE, smooth(a.eye[1] - .012 - p[1], 0, .006)), lerp(.35, .12, smooth(t, 0, .6))];
      if (LEG.includes(tag)) return [RUST, .25];
      return [mixed(mixed(BROWN, RUST, .3 - n[1] * .4), WHITE, smooth(-n[1], .25, .5) * (tag === 'rump' ? .4 : 1)), .65];
    },
    extras(J, a, uniforms) {
      a.ears.forEach(({bone, tip}) => { for (const q of [-1, 0, 1]) J[bone].add(horn([[0, 0, 0], [q * .0015, .009, -.001], [q * .003, .019, -.004]].map(o => o.map((v, i) => v + tip[i] - J[bone].rest[i] - (i === 1 ? .004 : 0))), [.0022, .0004], '#2a1911', uniforms, 5)); });
    }},
  ermine: stoat((p, n, tag, a) => n[1] < -.25 || tag === 'paw' || FACE.includes(tag) && p[1] < lerp(a.eye[1] - .006, a.nose[1] - .002, max(0, ahead(p, a))) ? '#ece2c4' : mixed('#674631', '#523727', n[1])),
  whiteErmine: stoat(() => '#f3efe4'),
  vole: {rear: .6, hip: .024, shoulder: .023, len: .052, chest: [.0165, .0175], belly: [.0185, .019], rump: [.018, .018],
    neck: {len: .014, up: .25, r: [.0155, .0145]}, head: {len: .027, r: .013, wide: 1.05, muzzle: [.0082, .0062], low: .22, drop: .1, cheek: .7, look: [.8, .4, .45], eyes: .16, nose: .4, pink: '#6a4a44',
      ear: {len: .009, wide: .005, at: [.75, .6, -.35], out: .6, turn: .6, base: .8, belly: .45, round: 2, cup: .5}},
    legs: {wide: .0135, paw: .004, toes: 4, front: [.0065, .0044, .003], hind: [.0085, .005, .0034]}, tail: {len: .038, r: [.0028, .0022, .0012], fall: [.5, .3]},
    cell: .0029, blend: .0042, fur: .0065, density: 700,
    paint(p, n, tag) {
      if (tag === 'ear' || tag === 'inner') return ['#6b5644', .3];
      if (tag === 'tail' || tag === 'paw' || tag === 'foot') return ['#7d6a58', .1];
      return [mixed(mixed('#5c4a39', '#a89a88', -n[1] * 1.6 - .3), '#43352a', (n[1] - .4) * 1.4), FACE.includes(tag) ? .45 : 1];
    }}
};

// The stoat in its summer or winter coat; the tip of its tail is always black.
function stoat(coat) {
  return {rear: 1.25, hip: .062, shoulder: .06, len: .175, chest: [.0225, .025], belly: [.022, .0235], rump: [.0225, .024],
    neck: {len: .055, up: .55, r: [.0205, .0185]}, head: {len: .046, r: .0195, wide: 1.02, muzzle: [.0125, .0095], low: .22, drop: .1, cheek: .66, look: [.74, .38, .56], eyes: .19, nose: .5,
      ear: {len: .0135, wide: .0085, at: [.72, .62, -.25], out: .6, turn: .5, base: .9, belly: .45, round: 2.2, cup: .5}},
    legs: {wide: .02, paw: .0072, toes: 4, front: [.0125, .0085, .0062], hind: [.016, .0095, .0065]}, tail: {len: .11, r: [.007, .0078, .0088, .006], fall: [.4, .2, .1]},
    cell: .0044, blend: .0062, fur: .0072, density: 520,
    paint(p, n, tag, a) { return tag === 'tail' && p[2] < -.155 ? ['#17120f', 1.7] : tag === 'inner' ? ['#c9b8a4', .2] : [coat(p, n, tag, a), LEG.includes(tag) ? .35 : FACE.includes(tag) ? .3 : .85]; }};
}

export function horn(points, radii, hex, uniforms, steps = 14) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), g = new T.TubeGeometry(curve, steps, 1, 7), p = g.attributes.position, c = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 8) / steps, r = lerp(radii[0], radii[1], t);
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
