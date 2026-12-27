// A hiker with a rucksack: sculpted body and clothes, steps and strokes on the real ground. A foot that stands stays where it is;
// the body rides over it on springy knees.
import * as T from 'three';
import {sculpt, embody} from './creature.js';
import {head, hands} from './person.js';

const {sin, cos, PI, max, min, abs, atan2, hypot, floor} = Math, TAU = PI * 2;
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
// For the night the rucksack and the boots come off.
const PACK = ['pack', 'lid', 'pocket'], BOOTS = ['boot', 'sole'], of = tags => PARTS.filter(p => tags.includes(p.tag));
const BARE = PARTS.filter(p => ![...PACK, ...BOOTS, 'strap', 'mat'].includes(p.tag)).concat(of(['boot']).map(p => ({...p, tag: 'sock', r: p.r.map(r => r - .008)})));
const model = parts => sculpt({bones: BONES, parts, cell: .0125, blend: .015, paint(p, n, tag) {
  if (tag === 'jacket' && parts !== BARE && p[1] > 1.36 && abs(n[1]) > .1) return ['#8f2c1b', 0];
  if (tag === 'jacket' && abs(p[0]) < .009 && p[2] > .05) return ['#26120d', 0];
  if (tag === 'pack' && abs(abs(p[0]) - .06) < .009) return ['#16302b', 0];
  return [COLOURS[tag], 0];
}});
// The things that lie in the tent: [rucksack, boots].
export const luggage = () => [of(PACK), of(BOOTS)].map(parts => model(parts).geometry);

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

// How a foot that rolls carries the ankle, [up, forward]: a > 0 over the ball with the heel up, a < 0 over the heel with the toes up.
const roll = a => { const b = abs(a), r = a > 0 ? .107 : .062; return [r * sin(b) - .095 * (1 - cos(b)), Math.sign(a) * (r * (1 - cos(b)) + .095 * sin(b))]; };
const SHIFT = .34;     // seconds for a small step of someone who stands
const KNEES = 13;      // how stiff the knees are: the height of the hips follows the ground like a damped spring

const BACK = .44;      // how far behind the feet one sits
let shape, bare;
export function hiker(uniforms) {
  shape ??= model(PARTS);
  const it = embody(shape, uniforms, {cloth: 1}), {joints: J, root} = it;
  const face = head(uniforms);
  face.root.position.set(...J.head.rest.map(v => -v));
  J.head.add(face.root);
  const fists = hands(uniforms);
  fists.forEach((f, i) => { f.root.rotation.z = i ? -SPREAD : SPREAD; J['hand' + 'LR'[i]].add(f.root); });
  const limbs = [it, face, ...fists].map(l => ({...l}));
  const yz = name => [J[name].rest[1], J[name].rest[2]];
  const legs = ['L', 'R'].map((k, i) => {
    const h = yz('thigh' + k), n = yz('shin' + k), a = yz('foot' + k), x = J['foot' + k].rest[0];
    // down: it stands at spot, turned by yaw; else it flies there from `from`, s: how much of the way is done. x, z: where it is, seen from the body.
    return {bones: [J['thigh' + k], J['shin' + k], J['foot' + k]], side: x, ankle: a, offset: i * .5, down: true, s: 1, x, z: a[1], yaw: 0, was: 0, tilt: 0, spot: new T.Vector3(), from: new T.Vector3(),
      length: (hypot(n[0] - h[0], n[1] - h[1]) + hypot(a[0] - n[0], a[1] - n[1])) * .995};
  });
  const reach = ['L', 'R'].map(k => limb(J['arm' + k], J['fore' + k], J['hand' + k], -1)), kick = ['L', 'R'].map(k => limb(J['thigh' + k], J['shin' + k], J['foot' + k], 1));
  const v = new T.Vector3(), elbow = new T.Vector3(), wrap = q => atan2(sin(q), cos(q));
  const last = new T.Vector3(1e9, 0, 0), velocity = new T.Vector3(), to = new T.Vector3(), tip = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
  let seat = 0, phase = 0, clock = 0, pace = 0, swimming = 0, flying = 0, pitch = 0, look = 0, still = 0, stroke = 0;
  let asleep = false, walking = false, faced = 0, spin = 0, thrust = 0, ride = 0, rising = 0, base = 0, sag = 0;      // ride: height of the ground under the hips, in the scene

  function undress(on) {
    if (on) bare ??= model(BARE);
    root.traverse(o => { if (o.geometry === (on ? shape : bare).geometry) o.geometry = (on ? bare : shape).geometry; });
    asleep = on;
  }
  // Turn a hand so that its palm looks along `palm` and its fingers along `ahead`, seen from the body.
  function palmOn(i, palm, ahead) {
    const k = 'LR'[i], {x, y, z} = axis;
    y.set(...ahead).normalize();
    x.set(...palm).addScaledVector(y, -y.dot(z.set(...palm))).normalize().multiplyScalar(i ? 1 : -1);
    y.negate();
    flat.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)));
    J['fore' + k].updateWorldMatrix(true, false);
    J['hand' + k].quaternion.copy(J['fore' + k].getWorldQuaternion(Q).invert()).multiply(root.quaternion).multiply(flat).multiply(tip.copy(fists[i].root.quaternion).invert());
  }
  // On the back, a hand on the belly and one knee aside; the chest rises slowly.
  function sleep(dt) {
    if (!asleep) undress(true);
    clock += dt;
    const breath = sin(clock * 1.35), h = J.hips;
    h.position.set(...h.rest);
    h.rotation.set(0, 0, 0);
    J.spine.rotation.set(-.01 - breath * .008, 0, .02);
    J.chest.rotation.set(-.01 - breath * .014, 0, .02);
    J.neck.rotation.set(-.05, .12, -.03);
    J.head.rotation.set(-.02 + breath * .006, .3, -.05);
    face.update(dt, true);
    reach[0](.17, -.47, -.05, 1, 0, -.4, 1);
    reach[1](.16, -.31, .185 + breath * .006, -1, -.2, -.55, 1);
    palmOn(0, [0, 0, -1], [.25, -1, 0]);
    palmOn(1, [.1, 0, -1], [1, .2, -.12]);
    kick[0](.07, -.81, -.03, .5, 0, 1, 1);
    kick[1](.03, -.66, -.035, -1, .1, .25, 1);
    J.footL.rotation.set(.45, .45, 0);
    J.footR.rotation.set(.5, -.3, 0);
  }

  // loose: the feet slide with the body.
  function update(dt, {speed = 0, turn = 0, air = false, swim = false, loose = false, sit = false, hold, stoop = 0, height, onStep, onStroke}) {
    if (asleep) { undress(false); last.x = 1e9; swimming = pace = seat = 0; }
    it.seat = seat = clamp(seat + (sit ? dt : -dt) / (swim ? .3 : .95), 0, 1);
    const down = smooth(seat, 0, 1);
    clock += dt;
    thrust += ((dt ? clamp((speed - pace) * 8, -7, 7) : 0) - thrust) * min(1, dt * 8);
    pace += (speed - pace) * min(1, dt * 8);
    still = speed ? 0 : still + dt;
    swimming += ((swim ? 1 : 0) - swimming) * min(1, dt * 3.5);
    flying += ((air ? 1 : 0) - flying) * min(1, dt * 12);
    const run = smooth(pace, 3.4, 5), S = 1 - swimming, move = smooth(pace, .05, .7) * S;
    // One step of a leg: stride metres until it is back in the same place, on the ground for the share duty of it, landing `ahead` of the hip.
    const stride = lerp(lerp(1.05, 1.75, smooth(pace, .8, 3)), 3.1, run) / (1 + abs(pitch) * .6), duty = lerp(.56, .3, run), front = stride * duty * lerp(.46, .36, run);
    // Where the body goes and how it turns. Carried to another place it stands there anew.
    const p = root.position, yaw = root.rotation.y, moved = hypot(p.x - last.x, p.z - last.z), anew = moved > 1.5;
    if (dt) velocity.lerp(to.set(p.x - last.x, 0, p.z - last.z).multiplyScalar(anew ? 0 : 1 / dt), min(1, dt * 14));
    spin += ((dt && !anew ? clamp(wrap(yaw - faced) / dt, -4, 4) : 0) - spin) * min(1, dt * 8);
    last.copy(p);
    faced = yaw;
    // Feet first. Walking begins with the foot that is behind, or already in the air.
    const free = air || swim || loose || anew, goes = !free && speed > .1 && pace > .2;
    if (goes && !walking) {
      const l = legs.find(l => !l.down) || (legs[0].z < legs[1].z ? legs[0] : legs[1]);
      phase = duty + (1 - duty) * (l.down ? 0 : l.s) - l.offset;
    } else if (goes) phase += dt * pace / stride;
    walking = goes;
    const wave = phase * TAU, at = z => { v.set(0, 0, z); root.localToWorld(v); return height(v.x, v.z) - p.y; };
    const slope = atan2(at(.35) - at(-.35), .7);
    pitch += (slope * S - pitch) * min(1, dt * 6);
    const feet = legs.map((l, i) => {
      const c = phase + l.offset - floor(phase + l.offset);
      let tilt = 0, up = 0;
      if (free) {
        const k = anew ? 1 : min(1, dt * 7);
        l.x += (l.side - l.x) * k;
        l.z += (l.ankle[1] - l.z) * k;
        root.localToWorld(l.spot.set(l.x, 0, l.z));
        l.spot.y = height(l.spot.x, l.spot.z);
        l.yaw = yaw;
        l.down = true;
      } else if (l.down) {
        // One who stands with the feet apart or twisted brings them together, one at a time.
        const twist = abs(wrap(l.yaw - yaw)), apart = hypot(l.x - l.side, l.z - l.ankle[1]) + twist * .2, rest = legs[1 - i];
        if (walking ? c >= duty : still > .05 && rest.down && apart > .08 && apart >= hypot(rest.x - rest.side, rest.z - rest.ankle[1]) + abs(wrap(rest.yaw - yaw)) * .2) {
          l.down = false;
          l.s = 0;
          l.from.copy(l.spot);
          l.was = l.yaw;
        } else if (walking) tilt = max(0, c / duty - .5) * lerp(1.4, 2, run) - .32 * (1 - smooth(c / duty, 0, .16));       // rolls from the heel to the toes
      }
      if (!l.down) {
        l.s = walking ? c >= duty ? (c - duty) / (1 - duty) : 1 : min(1, l.s + dt / SHIFT);
        // To where the hip will be when it lands, and half a step ahead.
        const left = (1 - l.s) * (walking ? (1 - duty) * stride / max(pace, .3) : SHIFT), k = smooth(l.s, 0, 1);
        root.localToWorld(to.set(l.side, 0, l.ankle[1] + (walking ? front : 0))).addScaledVector(velocity, left);
        to.y = height(to.x, to.z);
        l.spot.lerpVectors(l.from, to, k);
        l.yaw = l.was + wrap(yaw + spin * left * .7 - l.was) * k;
        const lift = sin(PI * l.s ** .8) * (walking ? max(.05, move * lerp(.13, .3, run)) : .05);
        up = max(lift, height(l.spot.x, l.spot.z) + lift * .4 - l.spot.y);
        if (walking) tilt = lerp(lerp(.7, 1, run), -.32, smooth(l.s, .05, .95));
        if (l.s === 1) { l.down = true; onStep?.(l); }
      }
      root.worldToLocal(to.copy(l.spot));
      // As far as a leg can reach; further the foot is dragged along.
      l.z = clamp(to.z, l.ankle[1] - .62, l.ankle[1] + .62);
      l.x = clamp(to.x, l.side - (i ? .22 : .13), l.side + (i ? .13 : .22));
      if (l.down && (l.x !== to.x || l.z !== to.z)) { root.localToWorld(l.spot.set(l.x, 0, l.z)); l.spot.y = height(l.spot.x, l.spot.z); }
      const bent = clamp(wrap(l.yaw - yaw), -.8, .8);
      if (l.down) l.yaw = yaw + bent;
      l.tilt += (tilt * (walking ? move : 1) - l.tilt) * min(1, dt * 26);
      const [high, ahead] = roll(l.tilt);
      // load: how much of the weight it takes, for the reach of the hips.
      return {load: l.down ? walking ? 1 - smooth(c, duty * .8, duty) : 1 : smooth(l.s, .55, 1), x: l.x + ahead * sin(bent), z: l.z + ahead * cos(bent), y: max(l.spot.y - p.y, -.5) + up + high, bent};
    });
    // The hips ride along the slope through the feet that carry the weight; in the air and in water they go with the body.
    const [f, g] = feet.map(f => f.load + .02), [a, b] = legs.map(l => max(l.spot.y, p.y - .5) - clamp(Math.tan(pitch), -1.3, 1.3) * l.z), under = air || swim ? p.y : (a * f + b * g) / (f + g);
    if (anew || abs(under - ride) > 1.2) { ride = base = under; rising = 0; }
    const climb = dt ? clamp((under - base) / dt, -9, 9) : 0, stiff = air || swim ? 34 : KNEES;
    base = under;
    for (let t = dt; t > 1e-6; t -= .012) {
      const step = min(t, .012);
      rising += ((under - ride) * stiff * stiff + (climb - rising) * 2 * stiff) * step;
      ride += rising * step;
    }
    ride = clamp(ride, under - .38, under + .3);
    const low = ride - p.y;
    const crouch = .006 + move * lerp(.055, .09, run) + abs(pitch) * .07, bob = move * lerp(.027, .05, run) * cos(wave * 2 - lerp(3.24, 5, run));      // highest over a straight leg, when running in the air
    // fore: 1 when the left foot is in front, over: 1 when the weight rests on the left leg.
    const h = J.hips, fore = cos(wave - .4) * move, over = sin(wave - .4) * move;
    h.position.set(over * lerp(.018, .008, run), h.rest[1] + low - crouch + bob, 0);
    // One stroke: glide, pull and breathe, heels up, kick. Without moving forward one treads water, more upright.
    const along = swimming * smooth(pace, .1, .7), before = stroke;
    stroke = (stroke + dt * (swim ? .4 + pace * .19 : 0)) % 1;
    if (swim && along > .3) [.34, .78].forEach((m, kick) => { if (before < m && stroke >= m) onStroke?.(kick); });
    it.surge = 1 + along * .42 * cos((stroke - .93) * TAU);
    const trunk = loop(TRUNK, stroke), tread = clock * 2.6, prone = [lerp(.62, trunk[0], along), lerp(-.06, trunk[1], along), lerp(-.22, trunk[2], along)];
    // One leans forward to speed up, back to slow down, and into a bend.
    const lean = .05 * move + run * .16 + max(0, pitch) * .5 + min(0, pitch) * .22 + thrust * .028 * S, bow = clamp(spin * pace * .035, -.16, .16) * S;
    h.position.y -= swimming * lerp(.36 + sin(tread) * .012, .235 - .025 * sin((stroke - .3) * TAU), along);
    // Under a low roof: knees bent, the back bowed, the eyes still on the way.
    h.position.y -= stoop * .3;
    h.position.z -= stoop * .12;
    h.rotation.set(lean * .4 + swimming * prone[0] + stoop * .5, fore * -.09, over * .035 - bow, 'YXZ');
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
    J.head.rotation.set(stoop * -.45 - lean * .5 + pitch * -.15 * S + swimming * prone[2] * 1.1, look * .6, bow * .6);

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

    // No higher than both legs can reach.
    let excess = 0;
    if (!down) feet.forEach((f, i) => {
      const l = legs[i];
      excess = max(excess, f.load * (h.position.y - .04 - l.ankle[0] - f.y - Math.sqrt(max(.2, l.length ** 2 - (f.z - h.position.z) ** 2))));
    });
    sag += (min(excess, .4) * S * (1 - flying) - sag) * min(1, dt * 22);
    h.position.y -= sag;

    root.updateMatrixWorld(true);
    legs.forEach((l, i) => {
      const f = feet[i], [thigh, shin, foot] = l.bones, hip = root.worldToLocal(thigh.getWorldPosition(v)), hy = hip.y, hz = hip.z;
      v.set(f.x, lerp(l.ankle[0] + f.y, hy - .62, flying), lerp(f.z, hz + (i ? .3 : -.15), flying));
      h.worldToLocal(root.localToWorld(v)).sub(thigh.position);
      kick[i](v.x, v.y, v.z, sin(f.bent * .6), 0, cos(f.bent * .6), 1);
      // The sole lies on the slope, turned as it was put down.
      tip.setFromAxisAngle(UP, f.bent).multiply(flat.setFromAxisAngle(SIDE, l.tilt - pitch * (l.down ? 1 : .4)));
      foot.quaternion.copy(h.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert().multiply(tip);
      if (down) settle(i, f, down, at);
      if (swimming < .01) return;
      const s = i ? -1 : 1, turn_ = tread * .8 + i * PI, push = loop(LEGS, stroke), toes = loop(FEET, stroke);
      const paddle = [.1 + .07 * cos(turn_), -.62 + .07 * sin(turn_), .02 + .14 * cos(turn_), .3, 0, 1].map((q, j) => lerp(q, push[j], along));
      kick[i](paddle[0] * s, paddle[1], paddle[2], paddle[3] * s, paddle[4], paddle[5], swimming);
      foot.rotation.set(lerp(foot.rotation.x, lerp(.5, toes[0], along), swimming), toes[1] * s * along, 0);
    });
    // A hand holds something out: hold is a point in the scene and how far the arm has got there; the right one, unless hold.left.
    if (hold) {
      const i = hold.left ? 0 : 1, m = i ? -1 : 1, k = 'LR'[i], arm = J['arm' + k], hand = J['hand' + k];
      J.hips.updateMatrixWorld(true);
      v.copy(hold);
      if (hold.flat) {
        // The palm lies on what is stroked, with the fingers away from the body: the wrist is behind it and a little higher.
        const from = arm.getWorldPosition(axis.y), ahead = axis.z.set(v.x - from.x, 0, v.z - from.z).normalize();
        ahead.y = -.12;
        ahead.normalize();
        axis.x.set(0, -1, 0).addScaledVector(ahead, ahead.y).normalize();
        v.addScaledVector(ahead, -.075).addScaledVector(axis.x, -.02);
        axis.y.copy(ahead).negate();
        axis.x.multiplyScalar(-m);
        flat.setFromRotationMatrix(basis.makeBasis(axis.x, axis.y, axis.z.crossVectors(axis.x, axis.y)));
      }
      J.chest.worldToLocal(v).sub(arm.position);
      reach[i](v.x, v.y, v.z, m * .7, -.7, -.4, hold.w);
      if (hold.flat) {
        J['fore' + k].updateWorldMatrix(true, false);
        hand.quaternion.slerp(J['fore' + k].getWorldQuaternion(Q).invert().multiply(flat).multiply(tip.copy(fists[i].root.quaternion).invert()), hold.w);
        // Crouching, one leans the other hand on the knee.
        const rest = hold.w * smooth(stoop, .35, 1), o = 1 - i, side = 'LR'[o];
        if (rest > 0) {
          root.worldToLocal(J['shin' + side].getWorldPosition(v));
          v.y += .1;
          v.z -= .01;
          J.chest.worldToLocal(root.localToWorld(v)).sub(J['arm' + side].position);
          reach[o](v.x, v.y, v.z, -m * .7, -1, .1, rest);
          J['hand' + side].rotation.x = lerp(J['hand' + side].rotation.x, -.7, rest);
        }
      } else hand.rotation.x = lerp(hand.rotation.x, -.25, hold.w);
    }
  }
  // Knees up, feet on the ground, forearms on the knees.
  const Q = new T.Quaternion(), flat = new T.Quaternion(), SIDE = new T.Vector3(1, 0, 0), basis = new T.Matrix4(), axis = {x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3()};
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
  return Object.assign(it, {update, sleep, shade: (...a) => limbs.forEach(l => l.shade(...a)), submerge: level => limbs.forEach(l => l.submerge(level))});
}
