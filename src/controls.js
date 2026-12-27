// You are a hiker on the ground, an eagle in the air, or a ghost that nobody sees.
import * as T from 'three';
import {bird} from './bird.js';
import {hiker} from './hiker.js';
import {YOU, OTHERS} from './shadows.js';
import {INSIDE} from './caves.js';
import {BUILT} from './ground.js';

const {sin, cos, tan, PI, max, min, abs, hypot, atan2, exp} = Math, {clamp, lerp, smoothstep} = T.MathUtils;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0]];
const ease = (dt, rate) => 1 - exp(-dt * rate), wrap = a => atan2(sin(a), cos(a));

export const MODES = ['eagle', 'hiker', 'ghost'];
// draft: how deep the body sinks when swimming; climb: the steepest slope it stands on (rise over run);
// up: what the camera looks at above the feet; range: camera distances for the keys 1, 2, 3.
const WALK = {
  hiker: {walk: 2.3, run: 5.6, swim: 1.1, jump: 3, gap: .3, draft: .98, climb: 1.35, up: 1.42, range: [2, 3.9, 9]}
};
// In m/s²: gravity, how fast one gets going, slows down, and turns without falling over.
const G = 9.81, PUSH = 4, BRAKE = 6.5, GRIP = 9;
// Middle of the body above the feet and its radius, for looking through plants.
const PEEK = {hiker: [.95, .85], eagle: [.1, .9], ghost: [0, 0]};
const TALL = {hiker: 1.8};
const SIZE = {hiker: [.42, 0, 1.85], eagle: [1.15, -.6, .5]};      // half the width, bottom, top
const RANGE = {eagle: [3.4, 6.5, 17], ghost: [0, 0, 0], hiker: WALK.hiker.range};

// How far the wheel takes the camera away: closest, furthest, in shares of the chosen distance; FOV: the narrowest and the usual view.
const ZOOM = [.55, 14], FOV = [18, 62];

export function createControls(canvas, camera, scene, terrain, flora, buildings, bridges, uniforms, {onStep, onSplash, onStroke}) {
  // body: where you are (scene coordinates); yaw and pitch: where the camera looks.
  const state = {mode: 'eagle', yaw: 0, pitch: -.15, heading: 0, speed: 0, travel: null, range: 1, zoom: 1, swimming: false, diving: false, under: 0, perched: false, seated: false, errand: null, hold: null, bend: 0, crowd: null, grip: false, inside: null, asleep: null,
    body: new T.Vector3(), velocity: new T.Vector3()};
  // inside: the cave or the room one is in (see inside.js); asleep: how one lies in the tent, {feet, turn, middle}; grip: near the mouth of a cave there are chains to hold on to.
  const bodies = {hiker: hiker({...uniforms, indoors: uniforms.within}), eagle: bird('eagle', {...uniforms, indoors: uniforms.within}, {shadow: true})};
  for (const b of Object.values(bodies)) {
    scene.add(b.root);
    b.root.traverse(o => { if (o.layers.isEnabled(OTHERS)) o.layers.set(YOU); else o.layers.enable(INSIDE); });
  }
  bodies.hiker.root.rotation.order = 'YXZ';
  const keys = new Set();
  let drag = null, tapped = null, falling = null, bank = 0, tilt = 0, hover = 0, perch = 0, lastYaw = 0, distance = 4, up = .4, tuck = 0, wet = 0, wake = 0, plunge = 0, rising = false, nose = 0, bow = 0, shoulder = 0, folded = 0, peer = null;

  addEventListener('keydown', e => {
    if (e.target.closest?.('input')) return;
    keys.add(e.code);
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyF') become(MODES[(MODES.indexOf(state.travel?.mode || state.mode) + 1) % MODES.length]);
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) sit();
    const digit = /^(?:Digit|Numpad)([123])$/.exec(e.code);
    if (digit) { state.range = digit[1] - 1; state.zoom = 1; peer = null; view(FOV[1]); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', e => {
    drag = {x: e.clientX, y: e.clientY, far: 0};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far += abs(dx) + abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    state.yaw -= dx * .0035;
    state.pitch = clamp(state.pitch + dy * .0035, -1.35, 1.2);
  });
  canvas.addEventListener('pointerup', e => {
    // Two clicks or taps on one spot ask what is there.
    const still = drag && drag.far < 6, again = still && tapped && e.timeStamp - tapped.t < 450 && hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 24;
    if (again) canvas.dispatchEvent(new CustomEvent('pick', {detail: {x: e.clientX, y: e.clientY}}));
    tapped = still && !again ? {t: e.timeStamp, x: e.clientX, y: e.clientY} : null;
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    peer = null;
    // The camera moves away or closer; from the closest place, and for the ghost, the picture is enlarged.
    const step = clamp(e.deltaY, -240, 240);
    if (state.mode === 'ghost' || camera.fov < FOV[1] || step < 0 && state.zoom <= ZOOM[0]) view(clamp(camera.fov + step * .03, FOV[0], state.mode === 'ghost' ? 85 : FOV[1]));
    else state.zoom = clamp(state.zoom * exp(step * .0014), ...ZOOM);
  }, {passive: false});
  const view = fov => { camera.fov = fov; camera.updateProjectionMatrix(); };
  const held = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0, fast = () => held('ShiftLeft', 'ShiftRight');
  const ground = terrain.height;
  // What feet stand on: ground, stones, and the ice of a frozen lake.
  const solid = (x, n, y) => terrain.frozen ? max(flora.solid(x, n, y), terrain.water(x, n)) : flora.solid(x, n, y);
  const above = (x, n, y) => max(flora.solid(x, n, y), terrain.water(x, n));

  function fly(to, pitch, mode, time, ride) {
    state.travel = {t: 0, time, from: state.body.clone(), to, pitch: state.pitch, aim: pitch, mode};
    state.mode = ride;
    state.seated = state.diving = false;
    state.errand = state.inside = state.asleep = climbing = null;
    falling = null;
    if (peer) peer.shut = true;
  }
  // Animals change into each other through a glide; the ghost starts where the eye is.
  function become(mode) {
    const p = state.body, was = state.mode;
    if (state.travel) { state.travel.mode = mode; return; }
    if (mode === was) return;
    // In a cave or a house one stays where one is.
    if (state.inside) {
      const room = state.inside;
      if (mode === 'ghost' || was === 'ghost') view(FOV[1]);
      if (mode === 'ghost') p.copy(camera.position);
      else {
        const y = room.floor(p.x, -p.z, p.y), q = room.push({x: p.x, n: -p.z}, .2, y);
        p.set(q.x, room.floor(q.x, q.n, y), -q.n);
      }
      if (was === 'ghost') { distance = .3; up = .3; }
      climbing = falling = null;
      state.velocity.set(0, 0, 0);
      Object.assign(state, {mode, speed: 0, seated: false, perched: mode === 'eagle', heading: state.yaw});
      return;
    }
    const floor = above(p.x, -p.z);
    state.seated = state.perched = state.diving = false;
    state.asleep = null;
    if (mode === 'ghost' || was === 'ghost') view(FOV[1]);
    state.velocity.set(0, 0, 0);
    if (mode === 'ghost') { p.copy(camera.position); state.pitch = camera.rotation.x; state.mode = mode; distance = up = tuck = 0; }
    else if (mode === 'eagle' && was === 'ghost') state.mode = mode;
    else if (mode === 'eagle') fly(new T.Vector3(p.x, floor + 26, p.z), -.12, mode, 1.4, 'eagle');
    else if (was === 'eagle' || was === 'ghost') fly(new T.Vector3(p.x, floor, p.z), -.12, mode, clamp((p.y - floor) / 260, .7, 2.6), was);
    else state.mode = mode;
    state.speed = 0;
  }

  // Sit down, or get up again. An eagle comes down to stand on the ground, and takes off.
  function sit() {
    if (state.travel || state.asleep || state.mode === 'ghost' || state.inside && state.mode === 'eagle') return;
    if (state.mode !== 'eagle') { if (!state.swimming && !falling) state.seated = !state.seated; return; }
    if (state.perched) { state.perched = false; state.velocity.y = 9; return; }
    const spot = landing();
    if (!spot) return;
    fly(new T.Vector3(spot.x, above(spot.x, spot.n), -spot.n), -.12, 'eagle', clamp(spot.far / 20, 1.8, 6), 'eagle');
    Object.assign(state.travel, {turn: spot.yaw, low: true});
  }
  // Open, fairly level ground ahead: nearest to a gentle glide.
  function landing() {
    const p = state.body, x0 = p.x, n0 = -p.z, high = max(4, p.y - ground(x0, n0));
    let best = null;
    for (const share of [1.1, .7, 1.6, .35, 2.4, 3.5]) for (let k = 0; k < 13; k++) {
      const turn = (k % 2 ? 1 : -1) * (k + 1 >> 1) * .5, yaw = state.yaw + turn, d = max(5, high * share), x = clamp(x0 + sin(yaw) * d, 60, terrain.width - 60), n = clamp(n0 + cos(yaw) * d, 60, terrain.depth - 60);
      const slope = hypot(ground(x + 1.5, n) - ground(x - 1.5, n), ground(x, n + 1.5) - ground(x, n - 1.5)) / 3;
      if (!terrain.frozen && terrain.water(x, n) > ground(x, n) || slope > 1 || buildings.push({x, n}, 1).x !== x || flora.push({x, n}, .8, true).x !== x) continue;
      const bad = slope * 2 + abs(turn) * .7 + abs(share - 1.1) * .5 + (terrain.canopy(x, n) > 2 ? 3 : 0);
      if (!best || bad < best.bad) best = {bad, x, n, yaw, far: hypot(d, high)};
    }
    return best;
  }

  // Where one would stand to look at (x, n): open ground, nothing in the way.
  function lookout(x, n, around) {
    let best = null;
    for (const back of around) {
      for (let k = 0; k < 16; k++) {
        const yaw = state.yaw + k * PI / 8 * (k % 2 ? 1 : -1), dx = sin(yaw), dn = cos(yaw);
        let blocked = back / 100;
        for (let d = min(14, back - 2); d <= back + 6; d += 4) {
          const q = {x: x - dx * d, n: n - dn * d}, g = terrain.ground(q.x, q.n);
          if (flora.push({...q}, .3).x !== q.x) blocked += 1;
          blocked += (terrain.canopy(q.x, q.n) > 2 ? 1 : 0) + (d > back - 4 && ((g & 7) === 7 || g === BUILT) ? 6 : 0);
        }
        // Neither under a wall nor in the bushes.
        const ex = x - dx * back, en = n - dn * back, steep = hypot(ground(ex + 2, en) - ground(ex - 2, en), ground(ex, en + 2) - ground(ex, en - 2)) / 4, low = terrain.ground(ex, en) & 7;
        blocked += abs(ground(ex, en) - ground(x, n)) / (back < 30 ? 5 : 12) + max(0, steep - .7) * 3 + (low === 1 || low === 2 ? 1.5 : 0);
        if (!best || blocked < best.blocked) best = {blocked, yaw, back};
      }
    }
    return best;
  }

  // The nearest dry and fairly level ground around a lake, and where to look from there to see the water.
  function shore(x, n) {
    let best = null;
    for (let k = 0; k < 24; k++) {
      const yaw = k * PI / 12, s = sin(yaw), c = cos(yaw);
      let d = 3;
      while (d < 2500 && terrain.water(x - s * d, n - c * d) > ground(x - s * d, n - c * d)) d += 3;
      const bad = d + 60 * abs(ground(x - s * (d + 7), n - c * (d + 7)) - ground(x - s * (d + 1), n - c * (d + 1))) / 6 + ((terrain.ground(x - s * (d + 3), n - c * (d + 3)) & 7) < 3 ? 150 : 0);
      if (!best || bad < best.bad) best = {bad, yaw, back: d + 2};
    }
    return best;
  }
  // From the air: the side from which no hill or tree stands in the way, the present one if it is as good.
  function vantage(x, n, high, back) {
    let best = null;
    for (let k = 0; k < 16; k++) {
      const yaw = state.yaw + k * PI / 8 * (k % 2 ? 1 : -1), s = sin(yaw), c = cos(yaw), low = ground(x, n) + 3, y = max(low + high, ground(x - s * back, n - c * back) + terrain.canopy(x - s * back, n - c * back) + 8);
      let bad = k * .02 + (y - low - high) / high;
      for (let t = .2; t < 1; t += .1) { const qx = x - s * back * t, qn = n - c * back * t; bad += clamp((ground(qx, qn) + terrain.canopy(qx, qn) - low - (y - low) * t) / 4, 0, 1); }
      if (!best || bad < best.bad) best = {bad, yaw, y, back};
    }
    return best;
  }

  // Glide to a viewpoint near point (x, n), looking at it; near: how close a hiker comes, if not where the view is best, around: the distances to choose from, yaw: from which side first of all.
  // The picture is enlarged to this angle until the hiker walks on.
  const look = fov => { peer = {fov: max(fov, 2 * atan2(tan(.31), camera.aspect) * 180 / PI), shut: false}; };
  function goTo(x, n, high = 260, back = 650, near, around = [30, 45, 65], yaw) {
    const mode = state.travel ? state.travel.mode : state.mode, walks = Boolean(WALK[mode]), lake = near === undefined && !terrain.frozen && terrain.water(x, n) > ground(x, n) && shore(x, n);
    if (yaw !== undefined) state.yaw = yaw;
    let spot = lake || (near === undefined ? lookout(x, n, around) : {yaw: state.yaw, back: near});
    if (!walks) spot = lake ? {...lake, back: lake.back + back / 2} : vantage(x, n, high, back);
    state.yaw = spot.yaw;
    back = spot.back;
    // Close up it lies a little to the side, not behind the back of the hiker, and the look is on the ground.
    const from = state.yaw + (walks && near ? .55 : 0), tx = clamp(x - sin(from) * back, 60, terrain.width - 60), tn = clamp(n - cos(from) * back, 60, terrain.depth - 60);
    const y = walks ? above(tx, tn) : spot.y || max(ground(tx, tn) + terrain.canopy(tx, tn) + 8, terrain.top(x, n) + high);
    const to = new T.Vector3(tx, y, -tn);
    fly(to, walks ? near === undefined ? -.08 : near < 1.7 ? -.46 : near < 3 ? -.41 : near < 12 ? -.12 : .2 : atan2(ground(x, n) - y, back), mode, clamp(state.body.distanceTo(to) / 2500, 2.2, 5), mode === 'eagle' ? 'eagle' : 'ghost');
  }

  function travel(dt) {
    const p = state.body, v = state.velocity, tr = state.travel, before = p.clone();
    tr.t = min(1, tr.t + dt / tr.time);
    const k = tr.t * tr.t * (3 - 2 * tr.t);
    p.lerpVectors(tr.from, tr.to, k);
    if (!tr.low) p.y += sin(PI * k) * min(1800, hypot(tr.from.x - tr.to.x, tr.from.z - tr.to.z) * .12);
    if (tr.turn !== undefined) state.yaw += wrap(tr.turn - state.yaw) * ease(dt, 2.5);
    p.y = max(p.y, above(p.x, -p.z) + (state.mode === 'ghost' ? .6 : .1) * (1 - k));
    state.pitch = lerp(tr.pitch, tr.aim, k);
    if (dt) v.copy(p).sub(before).divideScalar(dt);
    if (tr.t < 1 && !(held('KeyW', 'ArrowUp', 'touch-forward') && !WALK[tr.mode] && tr.t > .3)) return;
    if (tr.t < 1) return void (state.travel = null, state.mode = tr.mode);
    state.travel = null;
    state.mode = tr.mode;
    if (WALK[tr.mode]) { p.y = above(p.x, -p.z); distance = max(distance, 1.2); }
    v.set(0, 0, 0);
    state.speed = 0;
    state.heading = state.yaw;
  }

  function inside(p) {
    p.x = clamp(p.x, 50, terrain.width - 50);
    p.z = -clamp(-p.z, 50, terrain.depth - 50);
  }

  function moveGhost(dt) {
    const p = state.body, v = state.velocity, was = p.y;
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA'), rise = held('KeyE', 'Space') - held('KeyQ');
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.4;
    const top = (state.under ? 3.5 : clamp((p.y - above(p.x, -p.z)) * .7, 5, 420)) * (fast() ? 3 : 1);
    const want = new T.Vector3(sin(state.yaw) * cos(state.pitch) * forward + cos(state.yaw) * side, sin(state.pitch) * forward + rise * .7,
      -cos(state.yaw) * cos(state.pitch) * forward + sin(state.yaw) * side).multiplyScalar(top);
    v.lerp(want, ease(dt, 5));
    p.addScaledVector(v, dt);
    inside(p);
    // It dives as well, but never stays right in the surface; ice stops it.
    const level = terrain.water(p.x, -p.z), bed = flora.solid(p.x, -p.z), wet = level - bed > 1.2 && !terrain.frozen;
    p.y = clamp(p.y, (wet ? bed : max(bed, level)) + .5, 8000);
    if (wet && abs(p.y - level) < .45) p.y = level + (p.y < was || p.y === was && p.y < level ? -.45 : .45);
    if (wet && (was < level) !== (p.y < level)) onSplash(.25);
    state.speed = v.length();
    state.heading = state.yaw;
  }

  // Walls turn the flight aside: what went into them is taken from the speed, the rest slides along.
  const wall = new T.Vector3();
  function brush() {
    const p = state.body, v = state.velocity, off = () => { const into = v.dot(wall); if (into < 0) v.addScaledVector(wall, -into); };
    for (let i = 0; i < 3; i++) {
      const x = p.x, n = -p.z, gx = (ground(x + 2, n) - ground(x - 2, n)) / 4, gn = (ground(x, n + 2) - ground(x, n - 2)) / 4, steep = hypot(gx, gn), l = hypot(steep, 1), deep = (ground(x, n) - p.y) / l + min(1.6, .5 * steep);
      if (steep < .6 || deep <= 0) break;
      wall.set(-gx / l, 1 / l, gn / l);
      p.addScaledVector(wall, deep);
      off();
    }
    const top = buildings.roof(p.x, -p.z, 1);
    if (top && p.y < top - .6) {
      const q = buildings.push({x: p.x, n: -p.z}, 1), dx = q.x - p.x, dz = -q.n - p.z, far = hypot(dx, dz);
      if (far > 1e-4) { wall.set(dx / far, 0, dz / far); p.x = q.x; p.z = -q.n; off(); }
    }
  }

  function moveEagle(dt) {
    const p = state.body, v = state.velocity, forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown') * .4;
    if (!state.travel) {
      state.yaw += (held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')) * dt * 1.25;
      const rise = held('KeyE', 'Space') - held('KeyQ'), clear = p.y - ground(p.x, -p.z), dive = max(0, -sin(state.pitch));
      const top = clamp(clear * .55, 22, 420) * (1 + dive * .8) * (fast() ? 3 : 1);
      if (state.perched && (forward > 0 || rise > 0)) { state.perched = false; v.y = 6; }
      if (state.perched) v.set(0, 0, 0);
      else {
        const want = new T.Vector3(sin(state.yaw) * cos(state.pitch), sin(state.pitch), -cos(state.yaw) * cos(state.pitch)).multiplyScalar(forward * top);
        want.y += rise * min(top * .6, 4 + clear);
        v.lerp(want, ease(dt, forward ? 2.2 : 1.3));
      }
      // In short steps, so that it never flies through a wall of rock or of a house.
      for (let i = 0, steps = max(1, Math.ceil(v.length() * dt / 2.5)); i < steps; i++) { p.addScaledVector(v, dt / steps); brush(); }
      inside(p);
      // Skim the ground and the water; coming down slowly, land on a stone or in the grass.
      const n = -p.z, house = buildings.roof(p.x, n), floor = max(flora.solid(p.x, n, p.y), house && p.y > house - 1.2 ? house : 0), level = terrain.water(p.x, n), slow = v.length() < 7 && !forward && !(level > floor && !terrain.frozen);
      const lowest = max(floor + (slow ? 0 : 1.7), level + (slow ? 0 : 1.7));
      if (p.y <= lowest + .02) {
        p.y += (lowest - p.y) * (p.y < floor + .3 ? 1 : ease(dt, 9));
        v.y = max(v.y, 0);
        if (slow) state.perched = true;
      }
      p.y = min(p.y, 8000);
    }
    state.speed = v.length();
    const flat = hypot(v.x, v.z), turning = dt ? clamp((state.yaw - lastYaw) / dt, -2, 2) : 0;
    bank += (turning * .55 - bank) * ease(dt, 4);
    const landing = smoothstep(3.5 - (p.y - ground(p.x, -p.z)), 0, 3);
    perch += ((state.perched ? 1 : 0) - perch) * ease(dt, 6);
    hover += (max(state.speed < 7 ? 1 - state.speed / 7 : 0, state.speed < 12 ? landing : 0) * (state.perched ? 0 : 1) - hover) * ease(dt, 4);
    const aim = state.speed > 7 ? atan2(v.y, flat) : 0;
    tilt += (aim - tilt) * ease(dt, 5);
    state.heading += wrap((flat > 7 && state.travel ? atan2(v.x, -v.z) : state.yaw) - state.heading) * ease(dt, 7);
    const {root, update} = bodies.eagle;
    root.position.copy(p);
    // Turning right, the right wing goes down.
    root.rotation.set(-tilt * .9, PI - state.heading, bank, 'YXZ');
    update(dt, {dive: smoothstep(-tilt, .35, .8), climb: clamp(tilt * 2, 0, 1), bank, hover, perch: state.perched ? 1 : 0, rate: .62, glide: .45});
  }

  // Go under, or come up again: wherever the water covers a body that lies on the bottom.
  const SHALLOW = .8;
  const deep = () => state.mode === 'hiker' && !state.travel && !state.inside && !terrain.frozen && terrain.water(state.body.x, -state.body.z) - flora.solid(state.body.x, -state.body.z) > SHALLOW;
  function dive() {
    if (state.diving) { rising = true; return; }
    if (falling || !deep()) return;
    state.diving = true;
    rising = false;
    plunge = 1.7;
    onSplash(.5);
  }
  const MIDDLE = .72;        // of a swimming body above its feet
  function moveDiver(dt) {
    const k = WALK.hiker, p = state.body, v = state.velocity, {root, update, own} = bodies.hiker, before = state.heading;
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.4;
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA'), lift = held('KeyE', 'Space') - held('KeyQ');
    if ((forward || side || lift) && plunge < 1.1) plunge = 0;
    if (lift < 0) rising = false;
    const want = new T.Vector3(sin(state.yaw) * cos(state.pitch) * forward + cos(state.yaw) * side, sin(state.pitch) * forward + lift * .8, -cos(state.yaw) * cos(state.pitch) * forward + sin(state.yaw) * side);
    want.multiplyScalar(fast() ? 2.6 : 1.3);
    if (rising) want.y = 1.3;
    if (plunge > 0) { plunge -= dt; want.set(sin(state.yaw) * .7, -1.3, -cos(state.yaw) * .7); }
    v.lerp(want, ease(dt, 2.2));
    const next = flora.push({x: clamp(p.x + v.x * dt, 50, terrain.width - 50), n: clamp(-p.z - v.z * dt, 50, terrain.depth - 50)}, .45, false, p.y + .1);
    const surface = terrain.frozen ? -Infinity : terrain.water(next.x, next.n), top = surface - k.draft;
    // Round a stone that reaches up to the surface; where there is no way on, one stands up.
    const way = [[next.x, next.n], [next.x, -p.z], [p.x, next.n]].find(q => surface - flora.solid(...q) > .55), shore = !way || surface - ground(next.x, next.n) < .65;
    if (way) { p.x = way[0]; p.z = -way[1]; }
    const floor = flora.solid(p.x, -p.z), low = min(floor - .35, top);
    if (p.y + v.y * dt < low) { v.y = max(v.y, 0); p.y = min(low, p.y + 2 * dt); } else p.y += v.y * dt;
    if (shore || p.y >= top - .02 && v.y > 0 && plunge <= 0) {
      p.y = max(top, floor);
      state.diving = rising = false;
      onSplash(.35);
    }
    state.speed = v.length();
    state.swimming = true;
    const flat = hypot(v.x, v.z);
    if (forward || side) state.heading += wrap(state.yaw + (forward < 0 ? 0 : atan2(side, max(forward, .01))) - state.heading) * ease(dt, 4);
    const rate = dt ? clamp(wrap(state.heading - before) / dt, -3, 3) : 0;
    bank += (rate * .3 - bank) * ease(dt, 5);
    nose += ((state.speed > .25 ? clamp(atan2(v.y, max(flat, .15)), -1.25, 1.25) : 0) - nose) * ease(dt, 3);
    // The head stays off the bottom.
    nose = max(nose, atan2(flora.solid(p.x + sin(state.heading), -p.z + cos(state.heading)) + .3 - p.y - MIDDLE, 1));
    wake += (0 - wake) * ease(dt, 3);
    wet = 1;
    // The body turns about its middle.
    root.rotation.set(-nose, PI - state.heading, bank * .5);
    root.position.set(0, -MIDDLE, 0).applyEuler(root.rotation).add(p).y += MIDDLE;
    own.wet.value = wet;
    bodies.hiker.submerge(-1);
    update(dt, {speed: min(state.speed, 1.5), turn: bank, swim: true, height: (x, z) => flora.solid(x, -z)});
  }

  function sleep(dt) {
    const {root, own, submerge} = bodies.hiker, {feet, turn, middle} = state.asleep;
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.4;
    state.body.copy(middle);
    state.velocity.set(0, 0, 0);
    state.speed = wake = 0;
    wet += -wet * ease(dt, .12);
    root.position.copy(feet);
    root.quaternion.copy(turn);
    own.wet.value = wet;
    submerge(-1);
    bodies.hiker.sleep(dt);
  }

  // Turning towards aim takes time, and more of it at speed; one slows down before a sharp turn. Returns the speed for it.
  function steer(dt, aim, want) {
    const turn = wrap(aim - state.heading), most = min(7, GRIP / max(state.speed, .1)) * dt;
    state.heading += clamp(turn * ease(dt, 9), -most, most);
    return want * clamp(1.2 - abs(turn) * .6, .12, 1);
  }
  function gain(dt, want) {
    state.speed += clamp((want - state.speed) * ease(dt, 9), -BRAKE * dt, PUSH * dt);
    if (!want && state.speed < .06) state.speed = 0;
  }

  // slip: sliding down, m/s east and north; hill: the slope one walks up; rise: how fast the ground takes one up; rest: seconds before the next jump.
  const slip = new T.Vector2();
  let hill = 0, rise = 0, rest = 0;
  function moveWalker(dt, kind) {
    const k = WALK[kind], p = state.body, v = state.velocity, {root, update} = bodies[kind];
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.7;
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA');
    const n = -p.z, before = state.heading, level = terrain.frozen ? -Infinity : terrain.water(p.x, n), swim = state.swimming;
    let want = 0;
    if (forward || side || held('Space') || swim || falling) state.seated = false;
    if (held('KeyQ')) dive();
    // Walk up to something, turn to it and sit down, or stand beside it; any step of your own ends that.
    let errand = state.errand;
    if (errand && (forward || side || held('Space') || swim || falling)) errand = state.errand = null;
    if (errand) {
      const goal = errand.there && errand.face || errand, ex = goal.x - p.x, en = goal.n - n, far = hypot(ex, en), turn = wrap(atan2(ex, en) - state.heading);
      errand.there ||= far < errand.near || (errand.time += dt) > 5;
      if (!(bodies[kind].seat > .1)) state.heading += turn * ease(dt, 6);
      if (!errand.there) want = abs(turn) < .7 ? k.walk * .55 : 0;
      else if (errand.stand) errand.ready ||= abs(turn) < .3;
      else if (!errand.sat && abs(turn) < .15 && state.speed < .2) state.seated = errand.sat = true;
    }
    if ((forward || side) && !(bodies[kind].seat > .45)) {
      const aim = state.yaw + atan2(side, forward);
      want = swim ? k.swim * (fast() ? 1.6 : 1) : fast() ? k.run : k.walk;
      if (swim || falling) state.heading += wrap(aim - state.heading) * ease(dt, swim ? 4 : 2);
      else want = steer(dt, aim, want);
    }
    // Slope ahead slows you down; on a wall you slide.
    const fx = sin(state.heading), fn = cos(state.heading), e = 1.3, deck = terrain.deck(p.x, n), flat = deck > 0 && deck < p.y + .9 ? 0 : .5 / e;      // a bridge is level
    const gx = (ground(p.x + e, n) - ground(p.x - e, n)) * flat, gn = (ground(p.x, n + e) - ground(p.x, n - e)) * flat, slope = gx * fx + gn * fn, steep = hypot(gx, gn), climb = k.climb * (state.grip ? 2.6 : 1);
    const wading = clamp((level - solid(p.x, n, p.y)) / k.draft, 0, 1);
    hill += (slope - hill) * ease(dt, 6);
    // Fastest a little downhill, slower the steeper it gets, up or down.
    if (!swim) want *= exp(-1.15 * max(0, hill, -hill - .15)) / (1 + max(0, slope / climb - .8) * 6) / (1 + wading * 1.3);
    if (swim) state.speed += (want - state.speed) * ease(dt, 2.5);
    else if (!falling) gain(dt, want);
    const surge = swim && bodies[kind].surge || 1;       // a breaststroke moves in pushes
    let dx = fx * state.speed * surge, dn = fn * state.speed * surge;
    // Where the boots do not hold, gravity takes one down until friction on gentler ground stops it.
    if (swim || falling) slip.set(0, 0);
    else if (steep > climb || slip.x || slip.y) {
      const press = G * dt / (1 + steep * steep), v = slip.addScaledVector({x: gx, y: gn}, -press).length();
      slip.setLength(clamp(v - press * climb * .75, 0, 7));
      dx += slip.x;
      dn += slip.y;
    }
    // In the air one goes on as one jumped, and can steer only a little.
    if (falling) {
      falling.x += (fx * want - falling.x) * ease(dt, want ? 1.2 : .1);
      falling.n += (fn * want - falling.n) * ease(dt, want ? 1.2 : .1);
      dx = falling.x;
      dn = falling.n;
    }
    const next = buildings.push(flora.push({x: clamp(p.x + dx * dt, 50, terrain.width - 50), n: clamp(n + dn * dt, 50, terrain.depth - 50)}, k.gap, true, p.y), k.gap + .1);
    state.crowd?.(next, k.gap * .8, p.y);
    bridges.rail({x: p.x, n}, next, k.gap, p.y, TALL[kind]);
    // What stands in the way takes the speed.
    const made = dt ? hypot(next.x - p.x, next.n - n) / dt : 0;
    if (falling && dt) { falling.x = (next.x - p.x) / dt; falling.n = (next.n - n) / dt; }
    else if (!swim && dt) state.speed = min(state.speed, made + .4);
    p.x = next.x;
    p.z = -next.n;
    const floor = solid(next.x, next.n, p.y), surface = terrain.frozen ? -Infinity : terrain.water(next.x, next.n), target = max(floor, surface - k.draft);
    rise = falling || swim ? 0 : hill * state.speed;
    rest = max(0, rest - dt);
    if (held('Space') && !rest && !falling && !swim && !(bodies[kind].seat > .45)) falling = {v: k.jump, x: dx, n: dn};
    if (falling) {
      falling.v -= G * dt;
      p.y += falling.v * dt;
      if (p.y <= target) {
        if (surface > floor + .15) onSplash(min(1, -falling.v / 8));
        else onStep(kind, clamp(.8 - falling.v * .15, 1, 1.6), p.x, next.n, 0);
        // The knees take the fall, and some of the speed is lost.
        state.speed = max(0, falling.x * fx + falling.n * fn) * clamp(1.15 + falling.v * .07, .3, 1);
        rest = .15;
        falling = null;
        p.y = target;
      }
    } else if (p.y - target > .3 + hypot(dx, dn) * dt * 2.5) falling = {v: min(0, rise), x: dx, n: dn};
    else p.y = max(p.y + (target - p.y) * ease(dt, 22), target - .05);
    state.swimming = !falling && surface - floor > k.draft * .97;
    if (state.swimming && !swim) onSplash(.4);
    v.set(dx, 0, -dn);
    wet += ((surface > floor + .1 ? 1 : 0) - wet) * ease(dt, surface > floor + .1 ? 4 : .12);
    wake += ((surface > floor + .03 ? clamp(.15 + state.speed * .6, 0, 1.2) : 0) - wake) * ease(dt, 3);
    const rate = dt ? clamp(wrap(state.heading - before) / dt, -3, 3) : 0;
    bank += (rate * .4 - bank) * ease(dt, 6);
    root.position.copy(p);
    root.rotation.set(0, PI - state.heading, 0);
    bodies[kind].own.wet.value = wet;
    bodies[kind].submerge(surface > floor + .12 ? surface : -1);
    update(dt, {speed: falling ? hypot(dx, dn) : swim ? state.speed : min(state.speed, made), turn: bank, air: Boolean(falling), loose: slip.length() > .4, swim: state.swimming, sit: state.seated, hold: state.hold, stoop: state.bend, height: (x, z) => solid(x, -z, p.y), onStroke: kick => onStroke(state.speed / k.swim, kick),
      onStep: leg => onStep(kind, clamp(.35 + state.speed / k.walk * .45, 0, 1.1), p.x, next.n, (leg.offset ? .12 : -.12))});
  }

  // Where one can climb to from p in the direction one faces: a place within arm's reach, not above the head, with room to crouch.
  let climbing = null, blocked = 0;
  function ledge(room, p) {
    for (const turn of [0, .35, -.35, .7, -.7, 1.05, -1.05]) {
      const s = sin(state.heading + turn), c = cos(state.heading + turn);
      for (const far of [.45, .7, .95, 1.25]) for (const up of [1.6, 1.15, .75]) {
        const x = p.x + s * far, n = -p.z + c * far, y = room.floor(x, n, p.y, up), high = y - p.y;
        if (high < -.45 || high > 1.55 || high > up + .02 || room.roof(x, n, y) - y < 1.05) continue;
        const q = room.push({x, n}, .16, y);
        if (hypot(q.x - x, q.n - n) > .3) continue;
        const to = new T.Vector3(q.x, room.floor(q.x, q.n, y + .1, .4), -q.n);
        // It has to lead on in that direction, not back to where one stands.
        if (abs(to.y - y) > .4 || (to.x - p.x) * sin(state.heading) + (-to.z + p.z) * cos(state.heading) < .22) continue;
        if (!room.open(p, to)) continue;
        return {t: 0, time: .35 + abs(to.y - p.y) * .75 + far * .25, from: p.clone(), to};
      }
    }
    return null;
  }

  // Inside, the walls of the cave or of the room decide where one may go.
  function moveInside(dt) {
    const k = WALK.hiker, room = state.inside, p = state.body, v = state.velocity, {root, update} = bodies.hiker, before = state.heading;
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.7;
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA');
    let want = 0;
    if (forward || side) state.seated = false;
    bow += (clamp((1.86 - room.roof(p.x, -p.z, p.y) + p.y) / .62, 0, 1.4) - bow) * ease(dt, 6);
    if ((forward || side) && !(bodies.hiker.seat > .45)) {
      want = steer(dt, state.yaw + atan2(side, forward), (fast() ? k.run * .62 : k.walk * .75) * (1 - .4 * bow));
    }
    gain(dt, want);
    const was = {x: p.x, n: -p.z}, next = room.push({x: p.x + sin(state.heading) * state.speed * dt, n: -p.z + cos(state.heading) * state.speed * dt}, .2, p.y);
    if (climbing) {
      // Up onto the ledge: first the body rises, then it goes forward.
      climbing.t = min(1, climbing.t + dt / climbing.time);
      const c = climbing, rise = smoothstep(c.t, 0, .7), over = smoothstep(c.t, .35, 1);
      p.set(lerp(c.from.x, c.to.x, over), lerp(c.from.y, c.to.y, rise), lerp(c.from.z, c.to.z, over));
      bow += (.9 * sin(PI * c.t) - bow) * ease(dt, 10);
      if (c.t === 1) climbing = null;
    } else if (room.floor(next.x, next.n, p.y) - p.y < .6) { p.x = next.x; p.z = -next.n; }
    // Stopped by a boulder or a step: look for a place to stand on top of it, or just behind.
    const made = hypot(p.x - was.x, -p.z - was.n);
    blocked = want && !climbing && !falling && made < state.speed * dt * .45 ? blocked + dt : max(0, blocked - dt * 2);
    if (blocked > .12 && room.open) { climbing = ledge(room, p); if (climbing) blocked = 0; }
    const floor = room.floor(p.x, -p.z, p.y);
    if (climbing || state.inside !== room) falling = null;
    else if (falling) {
      falling.v -= G * dt;
      p.y += falling.v * dt;
      if (p.y <= floor) { p.y = floor; falling = null; onStep('hiker', 1.2, p.x, -p.z, 0); }
    } else if (floor < p.y - .5) falling = {v: 0};
    else p.y += clamp((floor - p.y) * ease(dt, 16), -3 * dt, 1.7 * dt);
    state.swimming = false;
    v.set((p.x - was.x) / (dt || 1), 0, -(-p.z - was.n) / (dt || 1));
    const pace = min(state.speed, v.length() + .1), rate = dt ? clamp(wrap(state.heading - before) / dt, -3, 3) : 0;
    bank += (rate * .4 - bank) * ease(dt, 6);
    root.position.copy(p);
    root.rotation.set(0, PI - state.heading, 0);
    bodies.hiker.submerge(-1);
    update(dt, {speed: pace, turn: bank, air: Boolean(falling), sit: state.seated, stoop: bow, height: (x, z) => room.floor(x, -z, p.y),
      onStep: leg => onStep('hiker', clamp(.35 + pace / k.walk * .45, 0, 1), p.x, -p.z, leg.offset ? .12 : -.12)});
  }
  // There the ghost floats, and the eagle flies slowly, folds its wings where it is narrow and lands as soon as it stops.
  function floatInside(dt) {
    const room = state.inside, p = state.body, v = state.velocity, ghost = state.mode === 'ghost';
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA'), rise = held('KeyE', 'Space') - held('KeyQ');
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.6;
    if (forward || side || rise > 0) state.perched = false;
    const top = (ghost ? 1.9 : 2.8) * (fast() ? 2 : 1), idle = !ghost && !forward && !side && !rise;
    if (state.perched) v.set(0, 0, 0);
    else v.lerp(new T.Vector3(sin(state.yaw) * cos(state.pitch) * forward + cos(state.yaw) * side, sin(state.pitch) * forward + rise * .6 - (idle ? .35 : 0),
      -cos(state.yaw) * cos(state.pitch) * forward + sin(state.yaw) * side).multiplyScalar(top), ease(dt, 4));
    const low = ghost ? .4 : idle ? 0 : .4, next = room.push({x: p.x + v.x * dt, n: -p.z - v.z * dt}, .2, max(room.floor(p.x, -p.z, p.y), p.y - .95));
    // The space over the floor at (x, n): where it is too low, one does not get in.
    const gap = (x, n) => { const low = room.floor(x, n, p.y); return [low, room.roof(x, n, max(low + .3, min(p.y, low + 1)) - .9)]; };
    let [floor, high] = gap(next.x, next.n);
    if (floor - p.y < .6 && high - floor > .7) { p.x = next.x; p.z = -next.n; } else [floor, high] = gap(p.x, -p.z);
    p.y = clamp(p.y + v.y * dt, floor, max(floor + .4, high - .35));
    if (p.y < floor + low) p.y = min(p.y + 1.5 * dt, floor + low);
    if (idle && p.y < floor + .03) { p.y = floor; state.perched = true; }
    state.swimming = false;
    state.speed = v.length();
    const turning = dt ? clamp((state.yaw - lastYaw) / dt, -2, 2) : 0;
    state.heading += wrap(state.yaw - state.heading) * ease(dt, 7);
    if (ghost) return;
    bank += (turning * .3 - bank) * ease(dt, 4);
    perch += ((state.perched ? 1 : 0) - perch) * ease(dt, 6);
    const rx = cos(state.heading), rz = sin(state.heading), wide = min(room.free(p, rx, 0, rz, 2), room.free(p, -rx, 0, -rz, 2));
    folded += (1 - smoothstep(wide, .35, 1.2) - folded) * ease(dt, 5);
    bodies.eagle.root.position.copy(p);
    bodies.eagle.root.rotation.set(0, PI - state.heading, bank, 'YXZ');
    bodies.eagle.update(dt, {dive: folded * .9, bank, hover: .3 * (1 - perch), perch: state.perched ? 1 : 0, rate: .9, glide: .15});
  }
  // The camera stays in the same room, close behind.
  function followInside(dt) {
    const p = state.body, room = state.inside, seen = state.mode !== 'ghost', high = room.roof(p.x, -p.z, p.y - (state.mode === 'hiker' ? 0 : .9)) - p.y - .16;
    up += ((state.mode === 'eagle' ? .5 : WALK.hiker.up * (state.seated ? .56 : 1) - bow * .42) - up) * ease(dt, 5);
    pivot.set(p.x, p.y + (seen ? min(up, high) : 0), p.z);
    // Close behind the back one looks past the shoulder.
    const wide = seen ? .55 * (1 - clamp((distance - 1) / 1.6, 0, 1)) : 0, rx = cos(state.yaw), rz = sin(state.yaw), right = room.free(pivot, rx, 0, rz, wide + .1), left = right < wide * .7 ? room.free(pivot, -rx, 0, -rz, wide + .1) : 0;
    shoulder += ((left > right ? -min(wide, left) : min(wide, right)) - shoulder) * ease(dt, 5);
    pivot.x += rx * shoulder;
    pivot.z += rz * shoulder;
    const far = seen ? min(8, RANGE.hiker[state.range] * state.zoom * .68) : 0, dx = -sin(state.yaw) * cos(state.pitch), dy = -sin(state.pitch), dz = cos(state.yaw) * cos(state.pitch), reach = room.free(pivot, dx, dy, dz, far);
    // Quickly in, slowly out again.
    distance = reach < distance ? reach : distance + (reach - distance) * ease(dt, 4);
    camera.position.set(pivot.x + dx * distance, pivot.y + dy * distance, pivot.z + dz * distance);
    camera.rotation.set(state.pitch, -state.yaw, 0, 'YXZ');
    camera.near = .05;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    state.under = 0;
  }

  // ---- camera ----
  const eye = new T.Vector3(), pivot = new T.Vector3();
  let stand = 0;         // of the feet, for the camera
  const along = (tilt_, t) => eye.set(pivot.x - sin(state.yaw) * cos(tilt_) * t, pivot.y - sin(tilt_) * t, pivot.z + cos(state.yaw) * cos(tilt_) * t);
  // How far back from the pivot the view stays clear of ground, water, stones and houses.
  // With the camera inside a lake its surface is not in the way.
  const roof = (x, n, y) => state.under ? flora.solid(x, n, y) : above(x, n, y);
  function clear(tilt_, far, everything) {
    const step = max(.3, far / 24);
    for (let t = step; t < far + step; t += step) {
      const q = along(tilt_, min(t, far));
      if (state.under && ground(q.x, -q.z) > state.under - .5) return max(0, t - step);
      const gap = min(.32, .12 + t * .1);
      if (q.y < (everything ? roof(q.x, -q.z, q.y) : (state.under ? ground : terrain.top)(q.x, -q.z)) + gap || everything && buildings.inside(q.x, q.y, -q.z, .3)) return max(0, t - step);
    }
    return far;
  }
  function follow(dt) {
    const mode = state.travel && state.travel.t > .8 ? state.travel.mode : state.mode, p = state.body, walks = Boolean(WALK[mode]);
    const wanted = RANGE[state.mode === 'ghost' ? 'ghost' : mode][state.range] * state.zoom * (1 + min(.5, state.speed * (walks ? .012 : .0035))) * (state.asleep ? .75 : 1);
    distance += (wanted - distance) * ease(dt, 3.5);
    const lift = state.mode === 'ghost' ? 0 : walks ? WALK[mode].up * (state.asleep ? .15 : state.seated ? .56 : state.diving ? .6 : state.swimming ? .85 : 1) : lerp(.75, .4, perch);
    up += (lift - up) * ease(dt, 4);
    // The eye goes evenly over stones and steps.
    if (walks && !state.travel && !state.swimming && !state.diving && abs(p.y - stand) < 1.5) stand += rise * dt + (p.y - stand - rise * dt) * ease(dt, falling ? 14 : 6);
    else stand = p.y;
    pivot.set(p.x, stand + up, p.z);
    const level = state.diving || state.mode === 'ghost' && !terrain.frozen ? terrain.water(p.x, -p.z) : 0;
    state.under = pivot.y < level - (state.diving ? .12 : .3) ? level : 0;
    let orbit = state.pitch, reach = 0;
    if (distance > .05) {
      // Ground in the way: swing the camera up over it rather than through it.
      let need = state.pitch;
      while (need > -1.3 && clear(need, distance, false) < distance) need -= .06;
      const extra = state.pitch - need;
      tuck += (extra - tuck) * ease(dt, extra > tuck ? 16 : 3);
      orbit = max(-1.45, state.pitch - tuck);
      reach = clear(orbit, distance, true);
    }
    along(orbit, reach);
    if (state.under) eye.y = min(eye.y, state.under - .25);
    const floor = roof(eye.x, -eye.z, eye.y);
    eye.y = max(eye.y, floor + (state.under ? .2 : .3));
    camera.position.copy(eye);
    // Keep the animal in the picture, unless you deliberately look up.
    camera.rotation.set(min(state.pitch, orbit + .34 + max(0, state.pitch)), -state.yaw, 0, 'YXZ');
    camera.near = clamp(min(eye.y - floor, reach > .05 ? reach * .5 : 99, state.under ? state.under - eye.y : 99) * .38, .07, 1.5);
    // Next to a wall the corners of the picture must not cut into it either.
    for (let k = 0; k < 7; k++) {
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (CORNERS.every(([x, y]) => { eye.set(x, y, -1).unproject(camera); return eye.y > (state.under ? ground : terrain.top)(eye.x, -eye.z) + .01; })) break;
      camera.near *= .55;
    }
  }

  function update(dt) {
    if (state.travel) travel(dt);
    if (state.inside && state.mode !== 'hiker') floatInside(dt);
    else if (state.mode === 'ghost') { if (!state.travel) moveGhost(dt); }
    else if (state.mode === 'eagle') moveEagle(dt);
    else if (state.inside) moveInside(dt);
    else if (state.asleep) sleep(dt);
    else if (state.diving) moveDiver(dt);
    else moveWalker(dt, state.mode);
    if (!WALK[state.mode]) { state.swimming = state.diving = false; wake = 0; }
    lastYaw = state.yaw;
    if (peer && (peer.shut || !state.travel)) {
      peer.shut ||= state.mode !== 'hiker' || keys.size > 0 || Boolean(state.inside);
      const fov = peer.shut ? FOV[1] : min(FOV[1], peer.fov);
      view(camera.fov + (fov - camera.fov) * ease(dt, 3));
      if (peer.shut && abs(camera.fov - fov) < .1) { view(fov); peer = null; }
    }
    if (state.inside) followInside(dt); else follow(dt);
    const p = state.body, n = -p.z, floor = above(p.x, n, p.y), light = state.inside ? 0 : (state.asleep ? .35 : 1) * terrain.light(p.x, n, p.y) * (p.y - floor < 12 && terrain.canopy(p.x, n) > 5 ? .4 : 1);
    for (const [mode, b] of Object.entries(bodies)) {
      b.root.visible = mode === state.mode && camera.position.distanceTo(pivot) > (state.inside ? .55 : .35);
      if (b.root.visible) b.shade(light, camera.position.distanceTo(p));
    }
    uniforms.ripple.value = wake;
    // Plants between the camera and the animal open up around its body.
    uniforms.peek.value.set(p.x, p.y + PEEK[state.mode][0] * (state.asleep ? .3 : state.seated ? .55 : 1), p.z, state.inside ? 0 : PEEK[state.mode][1]);
  }

  // Where detail is needed: here, a moment ahead, and at the end of a glide.
  function focus() {
    const p = state.body, v = state.velocity, list = [{x: p.x, n: -p.z}];
    // The end of a glide comes first: what is passed on the way is gone before it could grow.
    if (state.travel) { list[0].late = true; list.unshift({x: state.travel.to.x, n: -state.travel.to.z}); }
    else if (state.speed > 20) list.push({x: p.x + v.x * 2.5, n: -(p.z + v.z * 2.5), ahead: true});
    return list;
  }

  // Where the body is on the screen: [left, top, right, bottom], or null.
  const middle = new T.Vector3();
  function outline() {
    const mode = state.mode;
    if (!bodies[mode]?.root.visible) return null;
    const [wide, low, high] = state.swimming && mode === 'hiker' ? [.95, .6, 1.35] : SIZE[mode];
    middle.copy(state.body);
    middle.y += (low + high) / 2;
    const scale = innerHeight / 2 / Math.tan(camera.fov * PI / 360) / max(.3, middle.distanceTo(camera.position));
    middle.project(camera);
    const x = (middle.x + 1) * innerWidth / 2, y = (1 - middle.y) * innerHeight / 2, w = wide * scale, h = (high - low) / 2 * scale;
    return [x - w, y - h, x + w, y + h];
  }

  // The middle of the body that is seen, or null.
  const trunk = () => bodies[state.mode]?.root.visible ? {root: bodies[state.mode].root, middle: middle.copy(state.body).setY(state.body.y + PEEK[state.mode][0])} : null;

  return {state, keys, bodies, update, goTo, look, become, dive, get deep() { return deep(); }, focus, outline, trunk};
}
