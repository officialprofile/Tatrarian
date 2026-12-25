// Cable cars, gondolas, chair lifts, ski tows, goods lifts of mountain huts and funiculars: ropes, pylons and cars on the move.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {ropeGeometry, ropeMaterial} from './ropes.js';

const {sin, cos, PI, hypot, max, min, sqrt} = Math;
// gauge: from the ascending rope to the descending one; gap: between cars; speed: metres per second; least: see solid.js.
const KIND = {
  cable_car: {gauge: 9, speed: 9, rope: .07, least: 1.3}, gondola: {gauge: 6, gap: 75, speed: 5, rope: .05, least: 1.5},
  chair_lift: {gauge: 5.4, gap: 26, speed: 2.5, rope: .045}, drag_lift: {gauge: 2.6, gap: 15, speed: 2.6, rope: .025},
  goods: {gauge: 1.8, speed: 4, rope: .035, least: 1.2}, funicular: {gauge: 3.4, speed: 7}
};
const STEEL = [.2, .215, .22], DARK = [.045, .05, .055], GLASS = [.03, .045, .055], WHITE = [.5, .5, .48], RED = [.42, .035, .03], YELLOW = [.55, .36, .03], BLUE = [.05, .14, .32], WOOD = [.16, .1, .055];
const FAR = 9000, MOVING = 5200, WAIT = 40;
// As in pipeline/ways.py.
const sag = span => .012 * span * max(1, sqrt(span / 100));

// Cars hang from the rope at the origin and face +z.
const CAR = {
  chair_lift(s, seats) {
    const w = seats * .5;
    s.beam([0, .1, 0], [0, -1.7, .12], .07, .07, STEEL);
    s.beam([-w / 2, -1.7, .12], [w / 2, -1.7, .12], .07, .07, STEEL);
    for (const x of [-w / 2, w / 2]) { s.beam([x, -1.7, .12], [x, -2.45, -.22], .05, .05, STEEL); s.beam([x, -2.45, -.22], [x, -2.6, .3], .05, .05, STEEL); }
    s.beam([0, -2.6, -.2], [0, -2.62, .32], w, .07, DARK);
    s.beam([0, -2.58, -.22], [0, -2, -.34], w, .06, seats > 3 ? BLUE : WOOD);
    s.beam([-w / 2, -2.32, .34], [w / 2, -2.32, .34], .05, .05, YELLOW);
  },
  gondola(s) { cabin(s, 1.75, 2, 2.1, 1.7, WHITE, RED); },
  cable_car(s, seats) { const l = min(5.2, 2 + seats * .055); cabin(s, 2.4, l, 2.5, 4.2, WHITE, RED); s.beam([0, .05, -l * .45], [0, .05, l * .45], .3, .3, DARK); },
  goods(s) {
    // An open crate with a load under a tarpaulin.
    for (const z of [-.7, .7]) s.beam([0, .05, 0], [0, -1.3, z], .05, .05, STEEL);
    s.beam([0, -1.95, -.85], [0, -1.95, .85], 1.1, .1, STEEL);
    for (const x of [-.52, .52]) s.beam([x, -1.62, -.85], [x, -1.62, .85], .06, .56, WOOD);
    for (const z of [-.82, .82]) s.beam([-.52, -1.62, z], [.52, -1.62, z], .06, .56, WOOD);
    s.beam([0, -1.5, -.72], [0, -1.5, .72], .9, .6, BLUE);
  },
  drag_lift(s) { s.beam([0, .05, 0], [0, -1.9, .5], .035, .035, DARK); s.beam([-.35, -1.95, .5], [.35, -1.95, .5], .06, .06, WOOD); },
  funicular(s) {
    // Runs on the ground: three stepped compartments.
    for (const z of [-3.6, 0, 3.6]) {
      s.beam([0, .55, z - 1.7], [0, .55, z + 1.7], 2.5, .5, DARK);
      s.beam([0, 1.2, z - 1.7], [0, 1.2, z + 1.7], 2.5, .8, RED);
      s.beam([0, 2.1, z - 1.65], [0, 2.1, z + 1.65], 2.42, 1, GLASS, 1);
      s.beam([0, 2.72, z - 1.72], [0, 2.72, z + 1.72], 2.55, .24, WHITE);
    }
  }
};
function cabin(s, wide, long, tall, arm, paint, stripe) {
  s.beam([0, .1, 0], [0, -arm, 0], .12, .12, STEEL);
  const top = -arm, box = (y0, y1, w, l, tint, glass) => s.beam([0, top - (y0 + y1) / 2, -l / 2], [0, top - (y0 + y1) / 2, l / 2], w, y1 - y0, tint, glass);
  box(0, .14, wide * .92, long * .94, DARK);
  box(.14, .3, wide, long, paint);
  box(.3, tall * .6, wide * .97, long * .97, GLASS, 1);
  box(tall * .6, tall * .72, wide, long, stripe);
  box(tall * .72, tall, wide, long, paint);
}

function pylon(s, kind, foot, top, across, ahead, gauge) {
  const at = (x, y, z) => [top[0] + across[0] * x + ahead[0] * z, y, top[2] + across[1] * x + ahead[1] * z], y = top[1], half = gauge / 2, base = foot - 5;
  if (kind === 'cable_car') {
    // A tower of four legs and crossed braces.
    const tall = y - foot, wide = t => (1 - t) * tall * .1 + 1.1, corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]], step = Math.max(4, Math.round(tall / 4.5));
    const leg = (c, t) => at(corner[c][0] * wide(t), foot + tall * t, corner[c][1] * wide(t));
    for (let c = 0; c < 4; c++) {
      s.beam([...leg(c, 0)].map((v, i) => i === 1 ? base : v), leg(c, 1), .34, .34, STEEL);
      for (let k = 0; k < step; k++) {
        const a = k / step, b = (k + 1) / step, d = (c + 1) % 4;
        s.beam(leg(c, a), leg(d, b), .13, .13, STEEL);
        s.beam(leg(d, a), leg(c, b), .13, .13, STEEL);
        s.beam(leg(c, b), leg(d, b), .13, .13, STEEL);
      }
    }
    s.beam(at(-half - .9, y - .55, 0), at(half + .9, y - .55, 0), 1, .7, STEEL);
    for (const x of [-half, half]) s.beam(at(x, y - .15, -2.6), at(x, y - .15, 2.6), .3, .24, DARK);
    return;
  }
  const r = {gondola: .75, chair_lift: .6}[kind] || .24, long = {gondola: 2.3, chair_lift: 1.5}[kind] || .4;
  s.beam(at(0, base, 0), at(0, y + .1, 0), r, r, STEEL);
  s.beam(at(-half - .3, y + .35, 0), at(half + .3, y + .35, 0), r * .55, r * .55, STEEL);
  for (const x of [-half, half]) {
    s.beam(at(x, y - .14, -long), at(x, y - .14, long), .16, .22, DARK);
    s.beam(at(x, y - .1, 0), at(x, y + .35, 0), .12, .12, STEEL);
  }
}

export function createLifts(scene, terrain, uniforms, list) {
  const pixel = {value: .001}, lifts = [];

  function make({k: kind, o: seats, s: supports}) {
    const {gauge, gap, rope} = KIND[kind], onRails = kind === 'funicular', half = gauge / 2;
    const p = supports.map(([x, n, y, tower]) => ({x: x / 10, n: n / 10, y: y / 10, tower})), o = p[0], origin = [o.x, o.y, -o.n];
    const ways = p.map((q, i) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)], l = hypot(b.x - a.x, b.n - a.n) || 1; return [(b.x - a.x) / l, (b.n - a.n) / l]; });
    // The middle of the line from the bottom to the top: place relative to the origin, direction to the right.
    const middle = [];
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], span = hypot(b.x - a.x, b.n - a.n), n = onRails ? 1 : max(4, Math.ceil(span / 10)), deep = onRails ? 0 : 4 * sag(span);
      for (let m = i === 1 ? 0 : 1; m <= n; m++) {
        const t = m / n, u = ways[i - 1].map((v, c) => v + (ways[i][c] - v) * t), l = hypot(...u) || 1;
        middle.push([a.x + (b.x - a.x) * t - o.x, a.y + (b.y - a.y) * t - deep * t * (1 - t) - o.y, -(a.n + (b.n - a.n) * t - o.n), u[1] / l, u[0] / l]);
      }
    }
    // Up one side, round the wheel, and down the other.
    const total = middle.length, side = (q, w) => [q[0] + q[3] * w, q[1], q[2] + q[4] * w];
    // The cars of a funicular pass each other on a loop half-way.
    const apart = i => onRails ? half * T.MathUtils.smoothstep(.06 - Math.abs(i / (total - 1) - .5), 0, .025) : half;
    const loop = middle.map((q, i) => side(q, apart(i)));
    const round = (q, turn) => { for (let a = 1; a < 8 && !onRails; a++) { const w = PI * a / 8, f = [q[4], -q[3]]; loop.push([q[0] + q[3] * cos(w) * half * turn + f[0] * sin(w) * half * turn, q[1], q[2] + q[4] * cos(w) * half * turn + f[1] * sin(w) * half * turn]); } };
    round(middle.at(-1), 1);
    const back = loop.length;
    for (let i = total - 1; i >= 0; i--) loop.push(side(middle[i], -apart(i)));
    round(middle[0], -1);
    loop.push(loop[0]);
    const run = [0];
    for (let i = 1; i < loop.length; i++) run.push(run[i - 1] + hypot(...loop[i].map((v, c) => v - loop[i - 1][c])));

    const s = new Solid(), shift = {value: new T.Vector3()}, group = [];
    p.forEach((q, i) => {
      if (onRails) return;
      const [u, v] = ways[i], top = [q.x - o.x, q.y - o.y, o.n - q.n], foot = terrain.height(q.x, q.n) - o.y;
      if (q.tower) return pylon(s, kind, foot, top, [v, u], [u, -v], gauge);
      // A wheel on a post at each end.
      const y = top[1] - .1, r = kind === 'cable_car' ? .8 : .4;
      s.beam([top[0], foot - 5, top[2]], [top[0], y, top[2]], r, r, STEEL);
      for (let a = 0; a < 6; a++) { const w = a / 6 * PI, d = [cos(w) * half * .97, sin(w) * half * .97]; s.beam([top[0] - d[0], y, top[2] - d[1]], [top[0] + d[0], y, top[2] + d[1]], half * .52, .16, DARK); }
    });
    const add = mesh => { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh); group.push(mesh); return mesh; };
    if (!s.empty) add(new T.Mesh(s.done(), solidMaterial(uniforms, shift)));
    // Two rails, doubled where the cars pass each other; elsewhere the ropes.
    const lines = onRails ? [1, -1].flatMap(e => [-.55, .55].map(w => middle.map((q, i) => { const r = side(q, apart(i) * e + w); r[1] += .28; return r; }))) : [loop];
    add(new T.Mesh(ropeGeometry(lines), ropeMaterial(uniforms, shift, pixel, rope || .09, onRails ? [.16, .14, .13] : [.05, .052, .055]))).renderOrder = 3;

    const shuttle = !gap, count = shuttle ? 2 : max(2, Math.floor(run.at(-1) / gap)), car = new Solid();
    CAR[kind](car, seats);
    const shape = car.done(), g = new T.InstancedBufferGeometry(), spot = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3), ahead = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    for (const name in shape.attributes) g.setAttribute(name, shape.attributes[name]);
    g.setAttribute('spot', spot);
    g.setAttribute('ahead', ahead);
    g.instanceCount = count;
    const cars = add(new T.Mesh(g, solidMaterial(uniforms, shift, {pixel, least: {value: KIND[kind].least || 0}})));
    const ball = new T.Sphere().setFromPoints(loop.map(q => new T.Vector3(q[0] + origin[0], q[1] + origin[1], q[2] + origin[2])));
    return {kind, origin, loop, run, back, shift, group, cars, count, shuttle, spot, ahead, ball, start: Math.random() * 400};
  }

  // Where the car is after s metres of the loop.
  function put(lift, k, s, backwards) {
    const {loop, run, spot, ahead, kind} = lift;
    let a = 0, b = run.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (run[m] <= s) a = m; else b = m; }
    const t = (s - run[a]) / (run[b] - run[a] || 1), p = loop[a], q = loop[b], w = backwards ? -1 : 1;
    spot.setXYZ(k, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
    ahead.setXYZ(k, (q[0] - p[0]) * w, kind === 'funicular' ? (q[1] - p[1]) * w : 0, (q[2] - p[2]) * w);
  }
  // Slow start and slow arrival.
  const glide = x => { const a = .07; return x < a ? x * x / (2 * a * (1 - a)) : x > 1 - a ? 1 - (1 - x) ** 2 / (2 * a * (1 - a)) : (x - a / 2) / (1 - a); };
  function move(lift, clock, still) {
    const {speed} = KIND[lift.kind], {run, back} = lift, whole = run.at(-1);
    if (lift.shuttle) {
      const long = run.findLast((_, i) => i < back && i <= back - (lift.kind === 'funicular' ? 1 : 8)), ride = long / speed, turn = ride + WAIT, t = (clock + lift.start) % (2 * turn);
      const up = t < turn ? glide(min(1, t / ride)) : 1 - glide(min(1, (t - turn) / ride));
      put(lift, 0, up * long, false);
      put(lift, 1, run[back] + up * (whole - run[back] - (lift.kind === 'funicular' ? 0 : whole - run[back + lift.loop.length - 1 - back - 8])), lift.kind === 'funicular');
    } else for (let k = 0; k < lift.count; k++) put(lift, k, (k / lift.count * whole + (still ? 0 : clock * speed)) % whole, false);
    lift.spot.needsUpdate = lift.ahead.needsUpdate = true;
  }

  const waiting = list.map(l => ({l, x: l.s[0][0] / 10, n: l.s[0][1] / 10}));
  let clock = 0;
  // winter: ski tows run only when there is snow.
  return function update(dt, screen, fov, eye, winter) {
    clock += dt;
    pixel.value = 2 * Math.tan(fov * PI / 360) / screen;
    // Build one lift at a time, the nearest ones when their ground is there.
    const next = waiting.findIndex(w => hypot(w.x - eye.x, w.n + eye.z) < FAR);
    if (next >= 0) lifts.push(make(waiting.splice(next, 1)[0].l));
    for (const lift of lifts) {
      const away = max(0, lift.ball.center.distanceTo(eye) - lift.ball.radius), shown = away < FAR;
      for (const m of lift.group) m.visible = shown;
      if (!shown) continue;
      lift.shift.value.set(lift.origin[0] - eye.x, lift.origin[1] - eye.y, lift.origin[2] - eye.z);
      lift.cars.visible = away < MOVING;
      if (away < MOVING) move(lift, clock, lift.kind === 'drag_lift' && !winter);
    }
  };
}
