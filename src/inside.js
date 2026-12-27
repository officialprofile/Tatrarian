// Going in and out: the caves open to tourists and the houses. Everything else asks here where one is.
import {INSIDE} from './caves.js';

const {sin, cos, PI, hypot, min, max} = Math;
const REACH = {cave: 3.4, house: 2.6};

// curtain: a black sheet that covers the moment of passing.
export function createInside({scene, camera, terrain, uniforms, caves, rooms, buildings, controls, camp, curtain}) {
  const s = controls.state, {within, camp: bare, skyColor, sunColor, night} = uniforms, glow = [0, 0];
  let here = null, deep = false, busy = false, lent = false, target = null, clock = 0;
  const wrap = a => Math.atan2(sin(a), cos(a)), frame = () => new Promise(r => requestAnimationFrame(r)), pause = ms => new Promise(r => setTimeout(r, ms));

  // The cave as the hiker and the camera know it, in metres of the map.
  function space(cave) {
    const {x: X, y: Y, z: Z} = cave.at, f = cave.field, shut = f.doors.filter(d => d.kind !== 'door');
    return {
      floor: (x, n, y, up) => f.floor(x - X, n + Z, y - Y, up) + Y,
      roof: (x, n, y) => f.roof(x - X, n + Z, y - Y) + Y,
      push(p, gap, y) {
        const q = f.push({x: p.x - X, n: p.n + Z}, gap, y - Y);
        // One looks out of a window, but does not climb out of it.
        for (const d of shut) { const out = (q.x - d.x) * d.s + (q.n - d.n) * d.c + .5; if (out > 0 && out < 3 && hypot(q.x - d.x, q.n - d.n) < d.half + 1 && Math.abs(y - Y - d.y) < 4) { q.x -= d.s * out; q.n -= d.c * out; } }
        p.x = q.x + X;
        p.n = q.n - Z;
        return p;
      },
      // Whether a body can get from p to q, bent or on hands and knees: no rock all the way at one height at least.
      open(p, q) {
        const low = max(p.y, q.y) - Y;
        return [.45, .8, 1.2].some(up => [.15, .3, .45, .6, .75, .9, 1].every(k => f.at(p.x + (q.x - p.x) * k - X, low + up, -(p.z + (q.z - p.z) * k) + Z) < -.03));
      },
      free(from, dx, dy, dz, far) {
        const x = from.x - X, y = from.y - Y, n = -from.z + Z;
        // The camera does not go out before the hiker does.
        for (const d of f.doors) if (d.kind !== 'shaft') { const out = (x - d.x) * d.s + (n - d.n) * d.c, by = dx * d.s - dz * d.c; if (out < 0 && by > 0 && hypot(x - d.x, n - d.n) < 12) far = min(far, max(0, (-out - .15) / by)); }
        return f.free(x, y, n, dx, dy, -dz, far);
      }
    };
  }
  const local = cave => [s.body.x - cave.at.x, s.body.y - cave.at.y, -s.body.z + cave.at.z];
  const exit = cave => { const [x, , n] = local(cave); return cave.exits.reduce((a, b) => hypot(a.x - x, a.n - n) < hypot(b.x - x, b.n - n) ? a : b); };
  const mouthOf = (cave, d) => caves.mouths.find(m => m.cave === cave && m.k === d.k);

  // The hiker walks in; whoever one has become inside stays that on the way out too.
  function stand(x, y, n, yaw) {
    s.travel = null;
    if (!here) s.mode = 'hiker';
    s.perched = s.mode === 'eagle';
    s.body.set(x, y + (s.mode === 'ghost' ? 1.6 : 0), -n);
    s.velocity.set(0, 0, 0);
    s.yaw = s.heading = yaw;
    s.pitch = -.06;
    s.speed = 0;
    s.seated = s.diving = s.swimming = false;
    s.errand = s.asleep = null;
  }
  async function pass(change) {
    if (busy) return;
    busy = true;
    curtain.classList.add('down');
    await pause(260);
    try { await change(); } finally { await frame(); await frame(); curtain.classList.remove('down'); busy = false; }
  }
  // Settle in: light, layers and the lamp on the hiker's head.
  function arrive(next) {
    if (next?.kind !== 'house') rooms.close();
    here = next;
    s.inside = next ? next.space : null;
    const dark = next?.kind === 'cave' && !next.cave.lit;
    if (dark && !camp.torch) { camp.toggle('torch'); lent = true; }
    if (!dark && lent) { if (camp.torch) camp.toggle('torch'); lent = false; }
    if (!next) within.value.set(0, 0, 0, 0);
  }
  // via: the house one came through.
  async function toCave(cave, k, via) {
    caves.open(cave);
    const d = cave.exits.find(e => e.k === k) || cave.exits[0], f = cave.field;
    // The first spot behind the door with room for a head.
    const spots = [1.1, 1.5, 2, 2.6, 3.2].flatMap(far => [0, .4, -.4, .8, -.8].map(aside => { const x = d.x - d.s * far + d.c * aside, n = d.n - d.c * far - d.s * aside; return [x, f.floor(x, n, d.y), n]; }));
    const [x, y, n] = spots.find(([x, y, n]) => f.at(x, y + 1.4, n) < -.3 && f.at(x, y + .8, n) < -.3) || spots[0];
    while (!caves.build(cave, [x, y, n], 12, 22)) await frame();
    // Face the passage, which often turns aside right behind the door.
    const long = o => f.free(x, y + 1.3, n, sin(d.yaw + PI + o), 0, cos(d.yaw + PI + o), 9) - Math.abs(o) * .8;
    const aside = [0, .25, -.25, .5, -.5, .75, -.75, 1, -1, 1.3, -1.3].reduce((a, b) => long(b) > long(a) ? b : a);
    stand(cave.at.x + x, cave.at.y + y, -cave.at.z + n, wrap(d.yaw + PI + aside));
    arrive({kind: 'cave', cave, via, space: space(cave)});
  }
  // The ground must be there before one stands on it.
  async function land(x, n) { for (let i = 0; i < 400 && !terrain.fine(Math.floor(x / terrain.size), Math.floor(n / terrain.size)); i++) { terrain.update([{x, n}], 1500, 8); await frame(); } }
  async function toHouse(house, back) {
    await land(house.x ?? s.body.x, house.n ?? -s.body.z);
    const room = rooms.open(house, caves.mouths.find(m => houseAt(m)?.k === house.k)), [x, y, n, yaw] = room.enter(back);
    stand(x, y, n, yaw);
    arrive({kind: 'house', room, house, space: room});
  }
  function toTent() {
    const bed = camp.lie();
    stand(bed.middle.x, bed.middle.y, -bed.middle.z, bed.yaw);
    s.pitch = -.5;
    s.asleep = bed;
    arrive({kind: 'tent', out: bed.out});
  }
  async function toMap(x, n, yaw) {
    await land(x, n);
    stand(x, terrain.top(x, n), n, yaw);
    arrive(null);
  }
  const outside = m => toMap(m.x + sin(m.yaw) * 2.1, m.n + cos(m.yaw) * 2.1, m.yaw);

  function enter(t) {
    if (t.kind === 'tent') return pass(toTent);
    if (t.kind === 'cave') return pass(() => toCave(t.mouth.cave, t.mouth.k));
    return pass(() => toHouse(t.house));
  }
  // Out through door d of the cave, or the nearest one.
  function leave(d) {
    if (here.kind === 'tent') { const {out} = here; return pass(() => toMap(...out)); }
    if (here.kind === 'house') { const {house} = here; return pass(() => toMap(...rooms.step(house))); }
    const {cave} = here;
    d ??= exit(cave);
    const m = mouthOf(cave, d), near = houseAt(m), house = near && (m.hidden || near.k === here.via) && near;
    return pass(() => house ? toHouse(house, true) : outside(m));
  }
  // The house whose back door leads into this mouth.
  const known = new Map();
  function houseAt(m) {
    if (!terrain.fine(Math.floor(m.x / terrain.size), Math.floor(m.n / terrain.size))) return known.get(m) || null;
    if (!known.has(m)) known.set(m, buildings.at(m.x, m.n, 5));
    m.hidden = Boolean(known.get(m)) && Boolean(buildings.at(m.x, m.n, .3));
    return known.get(m);
  }

  // What one could walk into from (x, n).
  function around(x, n) {
    let best = null;
    for (const mouth of caves.mouths) {
      if (mouth.kind !== 'door' || mouth.hidden) continue;
      const d = hypot(mouth.x - x, mouth.n - n);
      if (d < REACH.cave && (!best || d < best.d)) best = {kind: 'cave', mouth, d};
    }
    const house = buildings.door(x, n, REACH.house);
    if (house && (!best || house.d < best.d)) best = {kind: 'house', house, d: house.d};
    const tent = camp.entrance(x, n);
    if (tent && (!best || tent < best.d)) best = {kind: 'tent', d: tent};
    return best;
  }

  return {
    // First the world outside, unless one is too deep in to see it, then, over it, the cave or the room: a hill
    // or a tree that reaches into it does not show, and each has a range of depth that suits it.
    draw(renderer) {
      if (!this.shut) return renderer.render(scene, camera);
      const {near, far} = camera, look = (layer, from, to) => { camera.layers.set(layer); camera.near = from; camera.far = to; camera.updateProjectionMatrix(); renderer.render(scene, camera); };
      if (!deep) { look(0, .6, far); renderer.autoClear = false; renderer.clearDepth(); }
      look(INSIDE, .05, 400);
      renderer.autoClear = true;
      Object.assign(camera, {near, far});
      camera.layers.set(0);
      camera.updateProjectionMatrix();
    },
    get here() { return here; },
    // The same, unless it is the tent, from where one sees and hears the world outside.
    get shut() { return here?.kind === 'tent' ? null : here; },
    get busy() { return busy; },
    // Whether something can be entered or left here, for the button.
    get choice() { return here ? 'out' : target ? 'in' : null; },
    use() { if (busy) return; if (here) leave(); else if (target) enter(target); },
    // The way into place p, for its card: a function, or null.
    way(p) {
      const cave = p.k === 'cave' && caves.caves.find(c => c.places.includes(p.n) || c.n === p.n);
      if (cave) { const far = m => hypot(m.x - p.x, m.n - p.y), door = caves.mouths.filter(m => m.cave === cave && m.kind === 'door').reduce((a, b) => far(a) < far(b) ? a : b); return Object.assign(() => this.visit(cave, door.k), {door}); }
      const at = ['hut', 'museum', 'landmark'].includes(p.k) && (buildings.at(p.x, p.y, 0) || buildings.at(p.x, p.y, 14));
      return at && buildings.room(at.k).door ? () => this.call({k: at.k, x: p.x, n: p.y}) : null;
    },
    // What there is to tell about the spot one stands on: the nearest part of the cave.
    get part() {
      if (here?.kind !== 'cave') return null;
      const {cave} = here, p = local(cave), far = q => { const [x, n, y] = cave.field.node(q[1]); return hypot(x - p[0], n - p[2], (y - p[1]) * 2); };
      return cave.parts.length ? cave.parts.reduce((a, b) => far(a) < far(b) ? a : b) : null;
    },
    visit(cave, k = cave.doors[0][0]) { return pass(() => toCave(cave, k)); },
    call(house) { return pass(() => toHouse(house)); },
    // Close to the mouth of a cave, seen from outside.
    update(dt, eye) {
      if (here && !s.inside && !s.asleep && !busy) arrive(null);           // flew away
      const x = s.body.x, n = -s.body.z, walks = s.mode === 'hiker' && !s.travel;
      deep = false;
      if (here?.kind === 'cave') {
        const {cave} = here, p = local(cave), f = cave.field;
        caves.build(cave, p, 5, 0);
        const on = f.nearest(...p), way = min(...on.t.ends.map(e => cave.out[e]));
        deep = way > caves.deep && !cave.day.some(({d}) => hypot(d.x - p[0], d.n - p[2]) < caves.deep);
        if ((clock += dt) > .1) { clock = 0; [glow[0], glow[1]] = caves.shine(cave, p[0], p[1] + 1, p[2]); }
        const sky = skyColor.value, sun = sunColor.value, w = within.value, k = min(1, dt * 4), aim = ['r', 'g', 'b'].map((c, i) => (sky[c] * .9 + sun[c] * .16) * glow[0] + [1, .72, .42][i] * glow[1] * .8 + .006 + (camp.torch ? [.13, .122, .11][i] : 0));
        w.set(w.x + (aim[0] - w.x) * k, w.y + (aim[1] - w.y) * k, w.z + (aim[2] - w.z) * k, 1);
        if (!busy) for (const d of cave.exits) if ((p[0] - d.x) * d.s + (p[2] - d.n) * d.c > -.15 && hypot(p[0] - d.x, p[2] - d.n) < d.half + 1.2 && Math.abs(p[1] - d.y) < 3) { leave(d); break; }
      } else if (here?.kind === 'tent') {
        // Daylight through orange cloth, a lantern at night.
        const sky = skyColor.value, sun = sunColor.value, lit = night.value;
        within.value.set(sky.r * .75 + sun.r * .13 + .3 * lit, sky.g * .55 + sun.g * .08 + .17 * lit, sky.b * .4 + sun.b * .04 + .07 * lit, 1);
        // Any step wakes one up.
        if (!busy && (!camp.places.tent || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'Space', 'touch-forward'].some(k => controls.keys.has(k)))) leave();
      } else if (here?.kind === 'house') {
        const {room} = here;
        rooms.update(dt, eye, s.body);
        room.light(within.value);
        const out = !busy && room.through(x, n);
        if (out === 'door') leave();
        else if (out === 'back') { const m = caves.mouths.find(m => houseAt(m) && houseAt(m).k === here.house.k); if (m) pass(() => toCave(m.cave, m.k, here.house.k)); }
      }
      caves.update(eye, here?.kind === 'cave' ? here.cave : null);

      let near = null;
      for (const m of caves.mouths) {
        const d = hypot(m.x - eye.x, m.n + eye.z);
        if (d < 400) houseAt(m);
        if (d < 260 && m.kind !== 'shaft' && !m.hidden && (!near || d < near.d)) near = {m, d};
      }
      s.grip = !here && Boolean(near) && hypot(near.m.x - x, near.m.n - n) < 30;
      if (here?.kind === 'house') bare.value[2].copy(rooms.shell(here.house));
      else if (near) bare.value[2].set(near.m.x - sin(near.m.yaw) * .4, 0, -near.m.n + cos(near.m.yaw) * .4, 1.9 + (near.m.wide || .8) * .6);
      else bare.value[2].set(0, 0, 0, 0);
      target = here || !walks || busy || s.swimming ? null : around(x, n);
      // Walking straight into the dark is enough.
      if (target?.kind === 'cave' && !busy && ['KeyW', 'ArrowUp', 'touch-forward'].some(k => controls.keys.has(k))) {
        const {mouth: m} = target, out = (x - m.x) * sin(m.yaw) + (n - m.n) * cos(m.yaw), aside = Math.abs((x - m.x) * cos(m.yaw) - (n - m.n) * sin(m.yaw));
        if (out < (s.speed > .6 ? 1.7 : 2.8) && out > -1.5 && aside < 1.4 && cos(s.heading - m.yaw) < -.4) enter(target);
      }
    }
  };
}
