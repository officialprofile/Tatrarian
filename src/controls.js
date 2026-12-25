// You are a fox or a hiker on the ground, an eagle in the air, or a ghost that nobody sees.
import * as T from 'three';
import {quadruped, SPEC} from './quadruped.js';
import {bird} from './bird.js';
import {hiker} from './hiker.js';
import {YOU, OTHERS} from './shadows.js';

const {sin, cos, PI, max, min, abs, hypot, atan2, exp} = Math, {clamp, lerp, smoothstep} = T.MathUtils;
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0]];
const ease = (dt, rate) => 1 - exp(-dt * rate), wrap = a => atan2(sin(a), cos(a));

export const MODES = ['fox', 'eagle', 'hiker', 'ghost'];
// draft: how deep the body sinks when swimming; climb: the steepest slope it stands on (rise over run);
// up: what the camera looks at above the feet; range: camera distances for the keys 1, 2, 3.
const WALK = {
  fox: {walk: 4.6, run: 13, swim: 1.7, jump: 4.9, gap: .22, draft: .25, climb: 1.9, up: .42, range: [1.35, 2.5, 6]},
  hiker: {walk: 2.3, run: 5.6, swim: 1.1, jump: 3.6, gap: .3, draft: .98, climb: 1.35, up: 1.42, range: [2, 3.9, 9]}
};
// Middle of the body above the feet and its radius, for looking through plants.
const PEEK = {fox: [.25, .5], hiker: [.95, .85], eagle: [.1, .9], ghost: [0, 0]};
const TALL = {fox: .7, hiker: 1.8};
const SIZE = {fox: [.55, 0, .75], hiker: [.42, 0, 1.85], eagle: [1.15, -.6, .5]};      // half the width, bottom, top
const RANGE = {eagle: [3.4, 6.5, 17], ghost: [0, 0, 0], fox: WALK.fox.range, hiker: WALK.hiker.range};

// How far the wheel takes the camera away: closest, furthest, in shares of the chosen distance; FOV: the narrowest and the usual view.
const ZOOM = [.55, 14], FOV = [18, 62];

export function createControls(canvas, camera, scene, terrain, flora, buildings, bridges, uniforms, {onStep, onSplash, onStroke}) {
  // body: where you are (scene coordinates); yaw and pitch: where the camera looks.
  const state = {mode: 'eagle', yaw: 0, pitch: -.15, heading: 0, speed: 0, travel: null, range: 1, zoom: 1, swimming: false, perched: false, seated: false,
    body: new T.Vector3(), velocity: new T.Vector3()};
  const bodies = {fox: quadruped('fox', SPEC.fox, uniforms, 14), hiker: hiker(uniforms), eagle: bird('eagle', uniforms, {shadow: true})};
  for (const b of Object.values(bodies)) {
    scene.add(b.root);
    b.root.traverse(o => { if (o.layers.isEnabled(OTHERS)) o.layers.set(YOU); });
  }
  const keys = new Set();
  let drag = null, falling = null, bank = 0, tilt = 0, hover = 0, perch = 0, lastYaw = 0, distance = 4, up = .4, tuck = 0, wet = 0, wake = 0, beat = 0;

  addEventListener('keydown', e => {
    if (e.target.closest?.('input,select')) return;
    keys.add(e.code);
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyF') become(MODES[(MODES.indexOf(state.travel?.mode || state.mode) + 1) % MODES.length]);
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) sit();
    const digit = /^(?:Digit|Numpad)([123])$/.exec(e.code);
    if (digit) { state.range = digit[1] - 1; state.zoom = 1; view(FOV[1]); }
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
    if (drag && drag.far < 6) canvas.dispatchEvent(new CustomEvent('pick', {detail: {x: e.clientX, y: e.clientY}}));
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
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
    state.seated = false;
    falling = null;
  }
  // Animals change into each other through a glide; the ghost starts where the eye is.
  function become(mode) {
    const p = state.body, was = state.mode;
    if (state.travel) { state.travel.mode = mode; return; }
    if (mode === was) return;
    const floor = above(p.x, -p.z);
    state.seated = state.perched = false;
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
    if (state.travel || state.mode === 'ghost') return;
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
  function lookout(x, n) {
    let best = null;
    for (const back of [30, 45, 65]) {
      for (let k = 0; k < 16; k++) {
        const yaw = state.yaw + k * PI / 8 * (k % 2 ? 1 : -1), dx = sin(yaw), dn = cos(yaw);
        let blocked = back / 100;
        for (let d = 14; d <= back + 6; d += 4) {
          const q = {x: x - dx * d, n: n - dn * d}, g = terrain.ground(q.x, q.n);
          if (flora.push({...q}, .3).x !== q.x) blocked += 1;
          blocked += (terrain.canopy(q.x, q.n) > 2 ? 1 : 0) + (d > back - 4 && ((g & 7) === 7 || g === BUILT) ? 6 : 0);
        }
        blocked += abs(ground(x - dx * back, n - dn * back) - ground(x, n)) / 12;
        if (!best || blocked < best.blocked) best = {blocked, yaw, back};
      }
    }
    return best;
  }

  // Glide to a viewpoint near point (x, n), looking at it.
  function goTo(x, n, high = 260, back = 650) {
    const mode = state.travel ? state.travel.mode : state.mode, walks = Boolean(WALK[mode]);
    if (walks) {
      const spot = lookout(x, n);
      state.yaw = spot.yaw;
      back = spot.back;
    }
    const tx = clamp(x - sin(state.yaw) * back, 60, terrain.width - 60), tn = clamp(n - cos(state.yaw) * back, 60, terrain.depth - 60);
    const y = walks ? above(tx, tn) : max(ground(tx, tn) + 60, ground(x, n) + high);
    const to = new T.Vector3(tx, y, -tn);
    fly(to, walks ? -.08 : atan2(ground(x, n) - y, back), mode, clamp(state.body.distanceTo(to) / 2500, 2.2, 5), mode === 'fox' || mode === 'eagle' ? 'eagle' : 'ghost');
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
    if (WALK[tr.mode]) { p.y = above(p.x, -p.z); if (tr.mode === 'hiker') distance = max(distance, 1.2); }
    v.set(0, 0, 0);
    state.heading = state.yaw;
  }

  function inside(p) {
    p.x = clamp(p.x, 50, terrain.width - 50);
    p.z = -clamp(-p.z, 50, terrain.depth - 50);
  }

  function moveGhost(dt) {
    const p = state.body, v = state.velocity, floor = above(p.x, -p.z);
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA'), rise = held('KeyE', 'Space') - held('KeyQ');
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.4;
    const top = clamp((p.y - floor) * .7, 5, 420) * (fast() ? 3 : 1);
    const want = new T.Vector3(sin(state.yaw) * cos(state.pitch) * forward + cos(state.yaw) * side, sin(state.pitch) * forward + rise * .7,
      -cos(state.yaw) * cos(state.pitch) * forward + sin(state.yaw) * side).multiplyScalar(top);
    v.lerp(want, ease(dt, 5));
    p.addScaledVector(v, dt);
    inside(p);
    p.y = clamp(p.y, above(p.x, -p.z) + .5, 8000);
    state.speed = v.length();
    state.heading = state.yaw;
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
      p.addScaledVector(v, dt);
      inside(p);
      // Skim the ground and the water; coming down slowly, land on a stone or in the grass.
      const n = -p.z, floor = flora.solid(p.x, n, p.y), level = terrain.water(p.x, n), slow = v.length() < 7 && !forward && !(level > floor && !terrain.frozen);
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

  function moveWalker(dt, kind) {
    const k = WALK[kind], p = state.body, v = state.velocity, {root, update} = bodies[kind];
    state.yaw += (held('ArrowRight') - held('ArrowLeft')) * dt * 1.7;
    const forward = held('KeyW', 'ArrowUp', 'touch-forward') - held('KeyS', 'ArrowDown'), side = held('KeyD') - held('KeyA');
    const n = -p.z, before = state.heading, level = terrain.frozen ? -Infinity : terrain.water(p.x, n), swim = state.swimming;
    let want = 0;
    if (forward || side || held('Space') || swim || falling) state.seated = false;
    if ((forward || side) && !(bodies[kind].seat > .45)) {
      state.heading += wrap(state.yaw + atan2(side, forward) - state.heading) * ease(dt, swim ? 4 : 8);
      want = swim ? k.swim * (fast() ? 1.6 : 1) : fast() ? k.run : k.walk;
    }
    // Slope ahead slows you down; on a wall you slide.
    const fx = sin(state.heading), fn = cos(state.heading), e = 1.3, deck = terrain.deck(p.x, n), flat = deck > 0 && deck < p.y + .9 ? 0 : .5 / e;      // a bridge is level
    const gx = (ground(p.x + e, n) - ground(p.x - e, n)) * flat, gn = (ground(p.x, n + e) - ground(p.x, n - e)) * flat, slope = gx * fx + gn * fn, steep = hypot(gx, gn);
    const wading = clamp((level - solid(p.x, n, p.y)) / k.draft, 0, 1);
    if (!swim) want /= (1 + max(0, slope) * 1.1 + max(0, slope / k.climb - .8) * 6 + max(0, -slope - .7) * .7) * (1 + wading * 1.3);
    state.speed += (want - state.speed) * ease(dt, swim ? 2.5 : 7);
    if (!want && state.speed < .04) state.speed = 0;
    const surge = swim && bodies[kind].surge || 1;       // a breaststroke moves in pushes
    let dx = fx * state.speed * surge, dn = fn * state.speed * surge;
    if (!swim && !falling && steep > k.climb) {
      const slide = min(7, (steep - k.climb) * 6) / steep;
      dx -= gx * slide;
      dn -= gn * slide;
    }
    const next = buildings.push(flora.push({x: clamp(p.x + dx * dt, 50, terrain.width - 50), n: clamp(n + dn * dt, 50, terrain.depth - 50)}, k.gap, true, p.y), k.gap + .1);
    bridges.rail({x: p.x, n}, next, k.gap, p.y, TALL[kind]);
    p.x = next.x;
    p.z = -next.n;
    const floor = solid(next.x, next.n, p.y), surface = terrain.frozen ? -Infinity : terrain.water(next.x, next.n), target = max(floor, surface - k.draft);
    if (held('Space') && !falling && !swim && !(bodies[kind].seat > .45)) falling = {v: k.jump};
    if (falling) {
      falling.v -= 14 * dt;
      p.y += falling.v * dt;
      if (p.y <= target) {
        if (surface > floor + .15) onSplash(min(1, -falling.v / 8));
        else onStep(kind, 1.3, p.x, next.n, 0);
        falling = null;
        p.y = target;
      }
    } else if (p.y - target > .3 + hypot(dx, dn) * dt * 2.5) falling = {v: 0};
    else p.y = max(p.y + (target - p.y) * ease(dt, 22), target - .05);
    state.swimming = !falling && surface - floor > k.draft * .97;
    if (state.swimming && !swim) onSplash(.4);
    v.set(dx, 0, -dn);
    wet += ((surface > floor + .1 ? 1 : 0) - wet) * ease(dt, surface > floor + .1 ? 4 : .12);
    wake += ((surface > floor + .03 ? clamp(.15 + state.speed * .6, 0, 1.2) : 0) - wake) * ease(dt, 3);
    if (state.swimming && kind === 'fox' && (beat += dt * (1.1 + state.speed * .5)) > 1) { beat = 0; onStroke(state.speed / k.swim); }
    const rate = dt ? clamp(wrap(state.heading - before) / dt, -3, 3) : 0;
    bank += (rate * .4 - bank) * ease(dt, 6);
    root.position.copy(p);
    root.rotation.set(0, PI - state.heading, 0);
    bodies[kind].own.wet.value = wet;
    bodies[kind].submerge(surface > floor + .12 ? surface : -1);
    const paws = kind === 'fox' ? .55 : 1;
    update(dt, {speed: state.speed, turn: bank, air: Boolean(falling), swim: state.swimming, sit: state.seated, height: (x, z) => solid(x, -z, p.y), onStroke: kick => onStroke(state.speed / k.swim, kick),
      onStep: leg => onStep(kind, paws * clamp(.55 + state.speed / k.run * .6, 0, 1.1), p.x, next.n, (leg?.offset || leg?.left ? .12 : -.12))});
  }

  // ---- camera ----
  const eye = new T.Vector3(), pivot = new T.Vector3();
  const along = (tilt_, t) => eye.set(pivot.x - sin(state.yaw) * cos(tilt_) * t, pivot.y - sin(tilt_) * t, pivot.z + cos(state.yaw) * cos(tilt_) * t);
  // How far back from the pivot the view stays clear of ground, water, stones and houses.
  function clear(tilt_, far, everything) {
    const step = max(.3, far / 24);
    for (let t = step; t < far + step; t += step) {
      const q = along(tilt_, min(t, far)), gap = min(.32, .12 + t * .1);
      if (q.y < (everything ? above(q.x, -q.z, q.y) : terrain.top(q.x, -q.z)) + gap || everything && buildings.inside(q.x, q.y, -q.z, .3)) return max(0, t - step);
    }
    return far;
  }
  function follow(dt) {
    const mode = state.travel && state.travel.t > .8 ? state.travel.mode : state.mode, p = state.body, walks = Boolean(WALK[mode]);
    const wanted = RANGE[state.mode === 'ghost' ? 'ghost' : mode][state.range] * state.zoom * (1 + min(.5, state.speed * (walks ? .012 : .0035)));
    distance += (wanted - distance) * ease(dt, 3.5);
    const lift = state.mode === 'ghost' ? 0 : walks ? WALK[mode].up * (mode === 'hiker' ? state.seated ? .56 : state.swimming ? .85 : 1 : 1) : lerp(.75, .4, perch);
    up += (lift - up) * ease(dt, 4);
    pivot.set(p.x, p.y + up, p.z);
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
    const floor = above(eye.x, -eye.z, eye.y);
    eye.y = max(eye.y, floor + .3);
    camera.position.copy(eye);
    // Keep the animal in the picture, unless you deliberately look up.
    camera.rotation.set(min(state.pitch, orbit + .34 + max(0, state.pitch)), -state.yaw, 0, 'YXZ');
    camera.near = clamp(min(eye.y - floor, reach > .05 ? reach * .5 : 99) * .38, .07, 1.5);
    // Next to a wall the corners of the picture must not cut into it either.
    for (let k = 0; k < 7; k++) {
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (CORNERS.every(([x, y]) => { eye.set(x, y, -1).unproject(camera); return eye.y > terrain.top(eye.x, -eye.z) + .01; })) break;
      camera.near *= .55;
    }
  }

  function update(dt) {
    if (state.travel) travel(dt);
    if (state.mode === 'ghost') { if (!state.travel) moveGhost(dt); }
    else if (state.mode === 'eagle') moveEagle(dt);
    else moveWalker(dt, state.mode);
    if (!WALK[state.mode]) { state.swimming = false; wake = 0; }
    lastYaw = state.yaw;
    follow(dt);
    const p = state.body, n = -p.z, floor = above(p.x, n, p.y), light = terrain.light(p.x, n, p.y) * (p.y - floor < 12 && terrain.canopy(p.x, n) > 5 ? .4 : 1);
    for (const [mode, b] of Object.entries(bodies)) {
      b.root.visible = mode === state.mode && camera.position.distanceTo(pivot) > .35;
      if (b.root.visible) b.shade(light, camera.position.distanceTo(p));
    }
    uniforms.ripple.value = wake;
    // Plants between the camera and the animal open up around its body.
    uniforms.peek.value.set(p.x, p.y + PEEK[state.mode][0] * (state.seated ? .55 : 1), p.z, PEEK[state.mode][1]);
  }

  // Where detail is needed: here, a moment ahead, and at the end of a glide.
  function focus() {
    const p = state.body, v = state.velocity, list = [{x: p.x, n: -p.z}];
    if (state.travel) list.push({x: state.travel.to.x, n: -state.travel.to.z});
    else if (state.speed > 20) list.push({x: p.x + v.x * 2.5, n: -(p.z + v.z * 2.5)});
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

  return {state, keys, bodies, update, goTo, become, sit, focus, outline, trunk};
}
