// A hiker with a rucksack: sculpted body and clothes, steps and strokes on the real ground.
import * as T from 'three';
import {sculpt, embody} from './creature.js';
import {head, hands} from './person.js';

const {sin, cos, PI, max, min, abs, atan2, acos, hypot, floor} = Math, TAU = PI * 2;
const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp;

// The arms are modelled a little away from the body, SPREAD radians, so that the sleeves do not stick to the jacket.
const SPREAD = .35;
const BONES = [['hips', null, [0, .96, 0]], ['spine', 'hips', [0, 1.06, -.005]], ['chest', 'spine', [0, 1.24, -.01]], ['neck', 'chest', [0, 1.47, .0]], ['head', 'neck', [0, 1.56, .02]],
  ...[['L', 1], ['R', -1]].flatMap(([k, s]) => [
    ['arm' + k, 'chest', [s * .185, 1.42, -.01]], ['fore' + k, 'arm' + k, [s * .279, 1.162, -.02]], ['hand' + k, 'fore' + k, [s * .363, .936, .03]],
    ['thigh' + k, 'hips', [s * .09, .92, 0]], ['shin' + k, 'thigh' + k, [s * .098, .5, .012]], ['foot' + k, 'shin' + k, [s * .1, .095, -.012]]])]
  .map(([name, parent, at]) => ({name, parent, at}));

const PARTS = [
  {bone: 'hips', tag: 'trousers', a: [0, .95, -.012], b: [0, 1.01, -.01], r: [.142, .14], s: [1.12, 1, .84]},
  {bone: 'spine', tag: 'jacket', a: [0, .97, -.006], b: [0, 1.14, -.004], r: [.152, .142], s: [1.12, .75, .84]},
  {bone: 'chest', tag: 'jacket', a: [0, 1.2, -.004], b: [0, 1.36, -.012], r: [.147, .137], s: [1.22, .9, .84]},
  {bone: 'chest', tag: 'jacket', a: [-.12, 1.415, -.018], b: [.12, 1.415, -.018], r: [.069, .069]},
  {bone: 'neck', tag: 'collar', a: [0, 1.45, -.01], b: [0, 1.485, -.006], r: [.066, .059]},
  // Rucksack: body, lid, side pockets, rolled mat, straps.
  {bone: 'chest', tag: 'pack', a: [0, 1.25, -.225], box: [.105, .165, .045], r: .045, group: 2}, {bone: 'chest', tag: 'lid', a: [0, 1.475, -.215], box: [.095, .012, .045], r: .042, group: 3},
  {bone: 'chest', tag: 'pocket', a: [0, 1.17, -.325], box: [.07, .07, .008], r: .028, group: 3},
  ...[1, -1].map(s => ({bone: 'chest', tag: 'pocket', a: [s * .158, 1.1, -.215], b: [s * .158, 1.2, -.215], r: [.034, .034], group: 3})),
  {bone: 'chest', tag: 'mat', a: [-.17, 1.02, -.24], b: [.17, 1.02, -.24], r: [.056, .056], group: 4},
  ...[1, -1].flatMap(s => [
    {bone: 'chest', tag: 'strap', a: [s * .09, 1.47, -.1], b: [s * .098, 1.44, .075], r: [.026, .026], s: [1, .6, 1], group: 3},
    {bone: 'chest', tag: 'strap', a: [s * .098, 1.44, .08], b: [s * .125, 1.2, .1], r: [.026, .018], s: [1, 1, .55], group: 3},
    {bone: s > 0 ? 'armL' : 'armR', tag: 'jacket', a: [s * .178, 1.415, -.012], b: [s * .213, 1.343, -.014], r: [.054, .055]},
    {bone: s > 0 ? 'armL' : 'armR', tag: 'jacket', a: [s * .2, 1.38, -.013], b: [s * .277, 1.17, -.02], r: [.059, .048], group: s > 0 ? -1 : -2},
    {bone: s > 0 ? 'foreL' : 'foreR', tag: 'jacket', a: [s * .279, 1.162, -.02], b: [s * .347, .978, .021], r: [.047, .037], group: s > 0 ? -1 : -2},
    {bone: s > 0 ? 'thighL' : 'thighR', tag: 'trousers', a: [s * .087, .91, -.004], b: [s * .097, .52, .008], r: [.09, .062]},
    {bone: s > 0 ? 'shinL' : 'shinR', tag: 'trousers', a: [s * .098, .5, .008], b: [s * .1, .2, -.012], r: [.061, .05]},
    {bone: s > 0 ? 'shinL' : 'shinR', tag: 'sock', a: [s * .1, .2, -.012], b: [s * .1, .15, -.012], r: [.046, .046]},
    {bone: s > 0 ? 'footL' : 'footR', tag: 'boot', a: [s * .1, .16, -.014], b: [s * .1, .07, -.012], r: [.05, .05]},
    {bone: s > 0 ? 'footL' : 'footR', tag: 'boot', a: [s * .1, .05, -.02], b: [s * .104, .044, .135], r: [.048, .042], s: [.95, .9, 1]},
    {bone: s > 0 ? 'footL' : 'footR', tag: 'sole', a: [s * .102, .018, .055], box: [.03, .004, .095], r: .014, group: 5}])
];
const COLOURS = {trousers: '#3d4247', jacket: '#b23a25', collar: '#7d2618', skin: '#c98f6b', pack: '#2f6157', lid: '#234a43', pocket: '#28554c',
  mat: '#c79a3a', strap: '#1c2224', sock: '#9b9488', boot: '#5a3c25', sole: '#191512'};

// Breaststroke of the left side, [moment of the stroke, across, up the body, towards the belly, and the same for the direction of the elbow or knee].
// Hands are measured from the shoulder, ankles from the hip; feet: [moment, toes down, toes out].
const ARMS = [[0, -.11, .5, .03, 1, 0, -.25], [.22, -.1, .5, .04, 1, 0, -.3], [.36, .27, .38, .1, .6, 0, -.8], [.47, .3, .12, .22, .6, -.1, -.8], [.56, -.05, .03, .27, 1, -.5, .1], [.66, -.11, .16, .2, 1, -.6, .1], [.8, -.115, .47, .06, 1, -.1, -.1]];
const LEGS = [[0, -.03, -.81, -.02, .1, 0, 1], [.42, -.03, -.81, -.03, .1, 0, 1], [.56, .03, -.52, -.24, .5, 0, .85], [.67, .12, -.36, -.27, .6, 0, .8], [.74, .29, -.42, -.22, .45, 0, .9], [.83, .3, -.68, -.1, .3, 0, 1], [.92, .02, -.805, -.02, .1, 0, 1]];
const FEET = [[0, 1.15, 0], [.45, 1.15, 0], [.62, .1, .5], [.73, -.35, 1.1], [.84, .3, .6], [.94, 1.15, 0]];
const TRUNK = [[0, 1.34, -.16, -.5], [.3, 1.3, -.2, -.52], [.52, 1.1, -.36, -.32], [.66, 1.18, -.28, -.38], [.82, 1.32, -.16, -.48]];   // hips, back, neck
// A smooth loop through the moments of a stroke.
function loop(keys, t) {
  const N = keys.length, at = i => keys[(i % N + N) % N], when = i => at(i)[0] + floor(i / N);
  let i = N - 1;
  while (keys[i][0] > t) i--;
  const a = when(i), b = when(i + 1), k = (t - a) / (b - a);
  return at(i).slice(1).map((p, j) => {
    const q = at(i + 1)[j + 1], m = (q - at(i - 1)[j + 1]) / (b - when(i - 1)) * (b - a), n = (at(i + 2)[j + 1] - p) / (when(i + 2) - a) * (b - a);
    return p + k * (m + k * (3 * (q - p) - 2 * m - n + k * (2 * (p - q) + m + n)));
  });
}
// Bend a limb of two bones so that it ends at a point, with the joint towards `pole`.
const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), basis = new T.Matrix4();
const facing = (along, pole) => { Y.copy(along).normalize(); Z.copy(pole).addScaledVector(Y, -pole.dot(Y)).normalize(); X.crossVectors(Y, Z); return new T.Quaternion().setFromRotationMatrix(basis.makeBasis(X, Y, Z)); };
function limb(root, middle, end, back) {
  const at = b => new T.Vector3(...b.rest), upper = at(middle).sub(at(root)), lower = at(end).sub(at(middle)), pole = new T.Vector3(0, 0, back);
  const rest = [facing(upper, pole).invert(), facing(lower, pole).invert()], A = upper.length(), B = lower.length(), first = new T.Vector3(), second = new T.Vector3(), aim = new T.Vector3();
  return (x, y, z, px, py, pz, share) => {
    aim.set(x, y, z);
    const D = clamp(aim.length(), abs(A - B) + .01, (A + B) * .998), a = (A * A - B * B + D * D) / (2 * D);
    aim.normalize();
    pole.set(px, py, pz).addScaledVector(aim, -(px * aim.x + py * aim.y + pz * aim.z)).normalize();
    first.copy(aim).multiplyScalar(a).addScaledVector(pole, Math.sqrt(max(0, A * A - a * a)));
    second.copy(aim).multiplyScalar(D).sub(first);
    const p = facing(first, pole).multiply(rest[0]), q = facing(second, pole).multiply(rest[1]);
    root.quaternion.slerp(p, share);
    middle.quaternion.slerp(p.invert().multiply(q), share);
  };
}

const BACK = .44;      // how far behind the feet one sits
let shape;
export function hiker(uniforms) {
  shape ??= sculpt({bones: BONES, parts: PARTS, cell: .0125, blend: .015, paint(p, n, tag) {
    if (tag === 'jacket' && p[1] > 1.36 && abs(n[1]) > .1) return ['#8f2c1b', 0];
    if (tag === 'jacket' && abs(p[0]) < .009 && p[2] > .05) return ['#26120d', 0];
    if (tag === 'pack' && abs(abs(p[0]) - .06) < .009) return ['#16302b', 0];
    return [COLOURS[tag], 0];
  }});
  const it = embody(shape, uniforms, {cloth: 1}), {joints: J, root} = it;
  const face = head(uniforms);
  face.root.position.set(...J.head.rest.map(v => -v));
  J.head.add(face.root);
  const fists = hands(uniforms);
  fists.forEach((f, i) => { f.root.rotation.z = i ? -SPREAD : SPREAD; J['hand' + 'LR'[i]].add(f.root); });
  const limbs = [it, face, ...fists].map(l => ({...l}));
  const angle = (from, to) => { const a = atan2(to[1] - from[1], to[0] - from[0]); return a < 0 ? a + TAU : a; };   // [y, z]
  const yz = name => [J[name].rest[1], J[name].rest[2]];
  const legs = ['L', 'R'].map((k, i) => {
    const h = yz('thigh' + k), n = yz('shin' + k), a = yz('foot' + k);
    return {bones: [J['thigh' + k], J['shin' + k], J['foot' + k]], x: J['foot' + k].rest[0], ankle: a, offset: i * .5, down: true,
      lengths: [hypot(n[0] - h[0], n[1] - h[1]), hypot(a[0] - n[0], a[1] - n[1])], angles: [angle(h, n), angle(n, a)]};
  });
  const reach = ['L', 'R'].map(k => limb(J['arm' + k], J['fore' + k], J['hand' + k], -1)), kick = ['L', 'R'].map(k => limb(J['thigh' + k], J['shin' + k], J['foot' + k], 1));
  const v = new T.Vector3(), elbow = new T.Vector3(), wrap = q => atan2(sin(q), cos(q));
  let seat = 0, phase = 0, clock = 0, pace = 0, swimming = 0, flying = 0, pitch = 0, look = 0, still = 0, stroke = 0, low = 0;

  function update(dt, {speed = 0, turn = 0, air = false, swim = false, sit = false, hold, stoop = 0, height, onStep, onStroke}) {
    it.seat = seat = clamp(seat + (sit ? dt : -dt) / (swim ? .3 : .95), 0, 1);
    const down = smooth(seat, 0, 1);
    clock += dt;
    pace += (speed - pace) * min(1, dt * 8);
    still = speed ? 0 : still + dt;
    swimming += ((swim ? 1 : 0) - swimming) * min(1, dt * 3.5);
    flying += ((air ? 1 : 0) - flying) * min(1, dt * 12);
    const run = smooth(pace, 3.4, 5), S = 1 - swimming, move = smooth(pace, .05, .7) * S;
    const stride = lerp(lerp(1.05, 1.75, smooth(pace, .8, 3)), 2.75, run), duty = lerp(.62, .36, run), sweep = min(stride * duty, .98);
    if (!swim) phase += dt * pace / stride;
    const wave = phase * TAU, at = z => { v.set(0, 0, z); root.localToWorld(v); return height(v.x, v.z) - root.position.y; };
    const slope = atan2(at(.35) - at(-.35), .7);
    pitch += (slope * S - pitch) * min(1, dt * 6);

    // Feet first: where are they, and how low must the hips be to reach them?
    const feet = legs.map(l => {
      let c = phase + l.offset;
      c -= floor(c);
      const planted = c < duty, s = planted ? c / duty : (c - duty) / (1 - duty);
      if (planted && !l.down && move > .3 && !air && !swim) onStep?.(l);
      l.down = planted;
      const z = l.ankle[1] + move * sweep * (planted ? .52 - s : smooth(s, 0, 1) - .48), arc = planted ? 0 : sin(PI * s ** .8);
      v.set(l.x, 0, z);
      root.localToWorld(v);
      const ground = height(v.x, v.z) - root.position.y;
      const heel = planted ? max(0, s - .55) * 1.5 : lerp(.75, -.32, smooth(s, .05, .95));        // foot rolls: heel up, toes up
      return {ground, z, tilt: move * heel, y: ground + move * (arc * lerp(.13, .3, run) + max(0, heel) * .11)};
    });
    const lowest = min(feet[0].ground, feet[1].ground);
    low += (lowest - low) * min(1, dt * 9);
    const crouch = .006 + move * lerp(.035, .09, run) + abs(pitch) * .07, bob = move * lerp(.02, .055, run) * cos(wave * 2 - lerp(3.9, 5.4, run));      // highest over a straight leg, when running in the air
    // fore: 1 when the left foot is in front, over: 1 when the weight rests on the left leg.
    const h = J.hips, fore = cos(wave - .4) * move, over = sin(wave - .4) * move;
    h.position.set(over * lerp(.018, .008, run), h.rest[1] + low * S - crouch + bob, 0);
    // One stroke: glide, pull and breathe, heels up, kick. Without moving forward one treads water, more upright.
    const along = swimming * smooth(pace, .1, .7), before = stroke;
    stroke = (stroke + dt * (swim ? .4 + pace * .19 : 0)) % 1;
    if (swim && along > .3) [.34, .78].forEach((m, kick) => { if (before < m && stroke >= m) onStroke?.(kick); });
    it.surge = 1 + along * .42 * cos((stroke - .93) * TAU);
    const trunk = loop(TRUNK, stroke), tread = clock * 2.6, prone = [lerp(.62, trunk[0], along), lerp(-.06, trunk[1], along), lerp(-.22, trunk[2], along)];
    const lean = .05 * move + run * .16 + max(0, pitch) * .5 + min(0, pitch) * .22;
    h.position.y -= swimming * lerp(.36 + sin(tread) * .012, .235 - .025 * sin((stroke - .3) * TAU), along);
    // Under a low roof: knees bent, the back bowed, the eyes still on the way.
    h.position.y -= stoop * .3;
    h.position.z -= stoop * .12;
    h.rotation.set(lean * .4 + swimming * prone[0] + stoop * .5, fore * -.09, over * .035, 'YXZ');
    if (down) {
      // Sitting down: the hips go back and down behind the feet, the trunk leans over them on the way.
      h.position.y = lerp(h.position.y, at(-BACK) + .16, down);
      h.position.z = -BACK * down;
      h.rotation.x += down * -.12 + sin(PI * down) * .62;
    }
    J.spine.rotation.set(stoop * .28 + down * .2 + lean * .4 + swimming * prone[1] * .5, fore * .09, over * -.025);
    J.chest.rotation.set(stoop * .22 + down * .17 + lean * .35 + sin(clock * 1.6) * .008 + swimming * prone[1] * .5, fore * lerp(.1, .17, run) - turn * .04, over * -.01);
    const idle = 1 - move;
    look += ((idle * sin(clock * .27) * .6 * (still > 2 ? 1 : 0) + turn * .3) - look) * min(1, dt * 2.5);
    J.neck.rotation.set(stoop * -.4 - lean * .5 - down * .1 - sin(PI * down) * .25 + swimming * prone[2], look * .4 - fore * .1, 0);
    face.update(dt);
    J.head.rotation.set(stoop * -.45 - lean * .5 + pitch * -.15 * S + swimming * prone[2] * 1.1, look * .6, 0);

    for (const [i, k] of ['L', 'R'].entries()) {
      // Arms swing against the legs: back with the foot of their side in front. The forearm and the hand follow a little later.
      const s = i ? -1 : 1, w = wave + i * PI - .5, back = cos(w) * move, late = cos(w - .45) * move, brisk = smooth(pace, .3, 2.2);
      J['arm' + k].rotation.set(back * lerp(lerp(.2, .37, brisk), .62, run) + lerp(.09, .1, run) * move - .05 * (1 - move) * S - lean * .6 - flying * .5, s * -.18 * run, s * (.075 + back * .03 + flying * .5 - SPREAD));
      elbow.set(cos(SPREAD), s * sin(SPREAD), 0);
      J['fore' + k].quaternion.setFromAxisAngle(elbow, -lerp(.2 + move * .06 - late * .13, 1.5 - late * .22, run));
      J['hand' + k].rotation.set(.06 + late * .1, 0, 0);
      if (swimming < .01) continue;
      const pull = loop(ARMS, stroke), scull = [.17 + .13 * sin(tread), -.16, .36 - .05 * cos(tread), .7, -.7, -.3].map((q, j) => lerp(q, pull[j], along));
      // The hands keep to the water while the chest comes up to breathe.
      const up = (PI / 2 - prone[0] - prone[1]) * along, c = cos(up), d = sin(up), [a, y, z, e, f, g] = scull;
      reach[i](a * s, y * c - z * d, z * c + y * d + .05 * along, e * s, f * c - g * d, g * c + f * d, swimming);
      J['hand' + k].rotation.x *= S;
    }

    root.updateMatrixWorld(true);
    legs.forEach((l, i) => {
      const f = feet[i], hip = root.worldToLocal(l.bones[0].getWorldPosition(v)), base = h.rotation.x, H = [hip.y, hip.z];
      let ay = l.ankle[0] + f.y, az = f.z;
      if (flying > .01) { ay = lerp(ay, H[0] - .62, flying); az = lerp(az, H[1] + (i ? .3 : -.15), flying); }
      const [A, B] = l.lengths, far = (A + B) * .998;
      let D = hypot(ay - H[0], az - H[1]);
      if (D > far) { ay = H[0] + (ay - H[0]) * far / D; az = H[1] + (az - H[1]) * far / D; D = far; }
      const a1 = angle(H, [ay, az]) - acos(clamp((A * A + D * D - B * B) / (2 * A * D), -1, 1));
      const knee = [H[0] + cos(a1) * A, H[1] + sin(a1) * A], a2 = angle(knee, [ay, az]), t1 = a1 - l.angles[0], t2 = a2 - l.angles[1];
      l.bones[0].rotation.set(wrap(t1 - base), 0, 0);
      l.bones[1].rotation.set(wrap(t2 - t1), 0, 0);
      l.bones[2].rotation.set(wrap(f.tilt - pitch * (l.down ? 1 : .4) - t2), 0, 0);
      if (down) settle(i, f, down, at);
      if (swimming < .01) return;
      const s = i ? -1 : 1, turn_ = tread * .8 + i * PI, push = loop(LEGS, stroke), foot = loop(FEET, stroke);
      const paddle = [.1 + .07 * cos(turn_), -.62 + .07 * sin(turn_), .02 + .14 * cos(turn_), .3, 0, 1].map((q, j) => lerp(q, push[j], along));
      kick[i](paddle[0] * s, paddle[1], paddle[2], paddle[3] * s, paddle[4], paddle[5], swimming);
      l.bones[2].rotation.set(lerp(l.bones[2].rotation.x, lerp(.5, foot[0], along), swimming), foot[1] * s * along, 0);
    });
    // The right hand holds something out: hold is a point in the scene and how far the arm has got there.
    if (hold) {
      J.hips.updateMatrixWorld(true);
      J.chest.worldToLocal(v.copy(hold)).sub(J.armR.position);
      reach[1](v.x, v.y, v.z, -.7, -.7, -.4, hold.w);
      J.handR.rotation.x = lerp(J.handR.rotation.x, -.25, hold.w);
    }
  }
  // Knees up, feet on the ground, forearms on the knees.
  const Q = new T.Quaternion(), flat = new T.Quaternion(), SIDE = new T.Vector3(1, 0, 0);
  function settle(i, foot, down, at) {
    const s = i ? -1 : 1, l = legs[i], k = 'LR'[i], h = J.hips, arm = J['arm' + k], early = smooth(down, 0, .2), late = smooth(down, .45, 1), z = foot.z + .13 * down;
    h.updateMatrixWorld(true);
    v.set(s * lerp(.1, .15 + .02 * i, down), at(z) + l.ankle[0], z);
    h.worldToLocal(root.localToWorld(v)).sub(l.bones[0].position);
    kick[i](v.x, v.y, v.z, s * .3, .5, 1, early);
    flat.setFromAxisAngle(SIDE, -pitch);
    Q.copy(h.quaternion).multiply(l.bones[0].quaternion).multiply(l.bones[1].quaternion).invert().multiply(flat);
    l.bones[2].quaternion.slerp(Q, early);
    h.updateMatrixWorld(true);
    root.worldToLocal(l.bones[1].getWorldPosition(v));
    v.x += s * (i ? .0 : -.02);
    v.y += .105;
    v.z += .085 + .03 * i;
    J.chest.worldToLocal(root.localToWorld(v)).sub(arm.position);
    reach[i](v.x, v.y, v.z, s * .9, -.6, -.5, late);
    J['hand' + k].rotation.x = lerp(J['hand' + k].rotation.x, .55, late);
  }
  return Object.assign(it, {update, shade: (...a) => limbs.forEach(l => l.shade(...a)), submerge: level => limbs.forEach(l => l.submerge(level))});
}
