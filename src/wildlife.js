// Animals that now and then show up where they really live.
import * as T from 'three';
import {quadruped, shaping, SPEC} from './quadruped.js';
import {bird, shapingBird} from './bird.js';

// group: how many live together; weight: how often they turn up; calls: how often one is heard then, from 0 to 1. The others come silently.
export const SPECIES = {
  bear: {n: 'Niedźwiedź brunatny', latin: 'Ursus arctos', weight: 2.2, sleeps: true, group: [1, 1],
    at: e => (e.forest || e.scrub || e.grass && e.height > 1000) && e.height < 1900,
    d: 'Największy drapieżnik Tatr. Zimę przesypia w gawrze. Spotkany: nie podchodź, nie karm, wycofaj się spokojnie.'},
  lynx: {n: 'Ryś euroazjatycki', latin: 'Lynx lynx', weight: 1.6, group: [1, 2],
    at: e => (e.forest || e.scrub || e.rock) && e.height < 1900,
    d: 'Największy kot Tatr. Samotnik polujący głównie na sarny, z podchodu i zwykle o zmierzchu. Szerokie łapy niosą go po śniegu jak rakiety.'},
  deer: {n: 'Jeleń szlachetny', latin: 'Cervus elaphus', weight: 1.6, group: [1, 3],
    at: e => (e.forest || e.grass) && e.height < 1700,
    d: 'Jesienią, podczas rykowiska, ryk byków niesie się po dolinach. Poroże zrzuca co roku na przełomie zimy i wiosny.'},
  chamois: {n: 'Kozica tatrzańska', latin: 'Rupicapra rupicapra tatrica', weight: 4, calls: .08, group: [3, 6],
    at: e => e.height > 1550 && !e.forest,
    d: 'Symbol Tatr i godło TPN. Osobny podgatunek, żyje stadami wśród turni i hal. Ostrzega innych ostrym świstem.'},
  marmot: {n: 'Świstak tatrzański', latin: 'Marmota marmota latirostris', weight: 4, calls: .2, sleeps: true, group: [2, 5],
    at: e => e.height > 1450 && e.height < 2250 && !e.forest,
    d: 'Mieszka w norach na halach. Od października do kwietnia hibernuje. Głośnym gwizdem ostrzega kolonię.'},
  fox: {n: 'Lis rudy', latin: 'Vulpes vulpes', weight: 1, group: [1, 1],
    at: e => e.height < 1900,
    d: 'Spotykany od dolin po hale, także w pobliżu schronisk.'},
  eagle: {n: 'Orzeł przedni', latin: 'Aquila chrysaetos', weight: .8, soars: true, group: [1, 2],
    at: e => e.height > 1400,
    d: 'W całych Tatrach gniazduje tylko kilkanaście par lub mniej. Rozpiętość skrzydeł ponad dwa metry.'},
  falcon: {n: 'Sokół wędrowny', latin: 'Falco peregrinus', weight: 1, soars: true, group: [1, 2],
    at: e => e.height > 1000,
    d: 'Wrócił w Tatry na początku XXI wieku i co roku gniazduje na skalnych półkach. Atakuje z góry, w locie nurkowym przekracza 300 km/h.'},
  raven: {n: 'Kruk', latin: 'Corvus corax', weight: 1.6, calls: .25, soars: true, group: [1, 3], at: () => true,
    d: 'Największy ptak wróblowy. Krąży nad graniami, odzywa się głębokim „krok, krok”.'},
  nutcracker: {n: 'Orzechówka', latin: 'Nucifraga caryocatactes', weight: 2, calls: .15, hops: true, group: [1, 3],
    at: e => (e.forest || e.scrub) && e.height > 900,
    d: 'Zakopuje na zimę tysiące nasion limby i pamięta większość kryjówek. Z zapomnianych wyrastają nowe drzewa.'},
  accentor: {n: 'Płochacz halny', latin: 'Prunella collaris', weight: 2, hops: true, group: [2, 5],
    at: e => e.height > 1650 && !e.forest,
    d: 'Ptak wielkości wróbla, mieszkaniec skał i piargów. Ufny, często żeruje tuż obok turystów na szczytach.'},
  wallcreeper: {n: 'Pomurnik', latin: 'Tichodroma muraria', weight: 1, hops: true, group: [1, 2],
    at: e => e.rock && e.height > 1200,
    d: 'Szary, dopóki nie rozłoży karminowych skrzydeł. Wspina się po pionowych ścianach w poszukiwaniu owadów.'}
};

const SHELLS = {lynx: 11, bear: 9, deer: 5, chamois: 7, marmot: 9, fox: 12};
// Walking speed (m/s), half the length and half the width of the body (m).
const BUILD = {lynx: [.8, .42, .15], bear: [.9, .72, .34], deer: [1, .8, .25], chamois: [.8, .5, .19], marmot: [.5, .2, .1], fox: [1.4, .3, .11]}, BIRD = [0, .06, .05];
const LONG = 1.5;      // from the middle of the body to the nose, at most

// you: {body, speed}, in scene coordinates.
export function createWildlife(scene, terrain, flora, buildings, bridges, uniforms, camera, you, {onAppear}) {
  let company = null;           // the hiker, when there is one on foot
  const living = [], ready = new Set(), waiting = Object.keys(SPECIES);
  let wait = 3, building;

  // Bodies are modelled a few milliseconds per frame, before the first animal of a kind shows up.
  function prepare(ms) {
    for (const end = performance.now() + ms; waiting.length && performance.now() < end;) {
      const kind = waiting[0];
      building ??= SPECIES[kind].soars || SPECIES[kind].hops ? shapingBird(kind) : shaping(kind);
      if (building.next().done) { ready.add(waiting.shift()); building = null; }
    }
  }

  const habitat = (x, n) => {
    const c = terrain.cover(x, n);
    return {height: terrain.height(x, n), forest: c === 1, scrub: c === 2, grass: c === 3 || c === 0, rock: c === 5 || c === 4, water: c === 7};
  };

  function add(kind, x, n, herd = {x, n}) {
    const s = SPECIES[kind], winged = s.soars || s.hops, body = winged ? bird(kind, uniforms, {shadow: s.hops}) : quadruped(kind, SPEC[kind], uniforms, SHELLS[kind]);
    const a = {kind, body, mesh: body.root, x, n, herd, heading: Math.random() * 7, age: 0, rest: Math.random() * 6, speed: 0, turn: 0, enjoys: 0, petted: false, leaves: 0, curious: Math.random() < .5, flight: null, hop: 1 + Math.random() * 3,
      radius: 50 + Math.random() * 70, alt: 18 + Math.random() * 40, phase: Math.random() * 7};
    // No two animals of a herd are the same size.
    a.mesh.scale.setScalar(winged ? 1 : .86 + Math.random() * .2);
    scene.add(a.mesh);
    living.push(a);
    move(a, 0);
    return a;
  }

  // Look for a suitable spot ahead of the camera and settle a whole family there.
  function spawn(yaw, winter) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const dir = yaw + (Math.random() - .5) * 1.5, d = 22 + Math.random() * 60;
      const x = camera.position.x + Math.sin(dir) * d, n = -camera.position.z + Math.cos(dir) * d, env = habitat(x, n);
      if (env.water || steepness(x, n) > 1.2) continue;
      const options = Object.entries(SPECIES).filter(([k, s]) => ready.has(k) && s.at(env) && !(winter && s.sleeps) && !living.some(a => a.kind === k));
      let r = Math.random() * options.reduce((sum, [, s]) => sum + s.weight, 0);
      const chosen = options.find(([, s]) => (r -= s.weight) <= 0);
      if (!chosen) continue;
      const [kind, s] = chosen, [least, most] = s.group, herd = {x, n}, wide = s.hops ? 5 : s.soars ? 30 : kind === 'marmot' ? 7 : 12;
      for (let k = Math.floor(least + Math.random() * (most - least + 1)), tries = 0; k > 0 && tries < 25; tries++) {
        const px = x + (Math.random() - .5) * wide * 2, pn = n + (Math.random() - .5) * wide * 2;
        if (!s.soars && (terrain.water(px, pn) > terrain.height(px, pn) || steepness(px, pn) > 1.4 || buildings.push({x: px, n: pn}, 1).x !== px || bridges.near(px, pn, terrain.height(px, pn), LONG + .3))) continue;
        add(kind, px, pn, herd);
        k--;
      }
      if (Math.random() < (s.calls || 0)) onAppear(kind, Math.sin(dir - yaw), d);
      return kind;
    }
  }

  const steepness = (x, n) => Math.hypot(terrain.height(x + 2, n) - terrain.height(x - 2, n), terrain.height(x, n + 2) - terrain.height(x, n - 2)) / 4;
  // Under a bridge an animal stays on the ground.
  const ground = (x, n) => flora.solid(x, n, -Infinity);
  function move(a, dt) {
    const s = SPECIES[a.kind], m = a.mesh, away = m.position.distanceTo(camera.position);
    if (s.hops) return flit(a, dt, away);
    if (s.soars) {
      a.phase += dt * 9 / a.radius;
      const x = a.x + Math.sin(a.phase) * a.radius, n = a.n + Math.cos(a.phase) * a.radius;
      m.position.set(x, Math.max(terrain.height(x, n), terrain.height(a.x, a.n)) + a.alt, -n);
      // Leaning into the circle.
      m.rotation.set(0, Math.PI - a.phase - Math.PI / 2, .32, 'YXZ');
      a.body.update(dt, {bank: .32, rate: {eagle: .5, falcon: 1.1}[a.kind] || .75, glide: {eagle: .8, falcon: .3}[a.kind] || .1});
      a.body.shade(terrain.light(x, n, m.position.y), away);
      return;
    }
    // They know no fear of the hiker: they look up, and the curious ones come closer. After a while with nobody stroking them they walk away.
    const [walk] = BUILD[a.kind], dx = you.body.x - a.x, dn = -you.body.z - a.n, far = company && dt && Math.abs(m.position.y - you.body.y) < 4 ? Math.hypot(dx, dn) : Infinity, met = far < 9;
    if (a.petted) a.rest = Math.max(a.rest, 1.5);
    else if (a.leaves > 0) { if (a.rest <= 0) { a.leaves -= dt; a.rest = -1; a.goal = Math.atan2(-dx, -dn); } }
    else if (far < 2.6) { a.rest = 4 + Math.random() * 3; a.leaves = 12 + Math.random() * 8; }
    else if (met && a.curious && you.speed < 2 && a.rest < 4) { a.rest = -1; a.goal = Math.atan2(dx, dn); }
    if ((a.rest -= dt) < -8) {
      a.rest = 4 + Math.random() * 9;
      // Graze on, but stay with the herd.
      const hx = a.herd.x - a.x, hn = a.herd.n - a.n;
      a.goal = Math.hypot(hx, hn) > 14 ? Math.atan2(hx, hn) + (Math.random() - .5) : a.heading + (Math.random() - .5) * 2.4;
    }
    // Look a few steps ahead: no lakes, walls, trunks, boulders or houses.
    const want = a.rest > 0 ? 0 : walk, limit = a.kind === 'chamois' ? 1.7 : 1.05, before = a.heading;
    if (want) {
      const bad = h => {
        const x = a.x + Math.sin(h) * 3, n = a.n + Math.cos(h) * 3, p = flora.push({x, n}, .3, true, terrain.height(x, n));
        return (terrain.water(x, n) > terrain.height(x, n) ? 4 : 0) + Math.max(0, steepness(x, n) - limit) * 3 + (p.x !== x ? 1 : 0) + (buildings.push({x, n}, 1).x !== x ? 3 : 0) + (bridges.near(x, n, m.position.y, LONG) ? 6 : 0);
      };
      let best = null;
      for (const o of [0, .5, -.5, 1, -1, 1.7, -1.7, 2.6]) { const c = bad((a.goal ?? a.heading) + o) + Math.abs(o) * .3; if (!best || c < best.c) best = {c, h: (a.goal ?? a.heading) + o}; }
      a.heading += Math.atan2(Math.sin(best.h - a.heading), Math.cos(best.h - a.heading)) * Math.min(1, dt * 2.5);
    }
    a.speed += (want / (1 + steepness(a.x, a.n) * .6) - a.speed) * Math.min(1, dt * 3);
    if (!want && a.speed < .05) a.speed = 0;
    a.turn += ((dt ? (a.heading - before) / dt : 0) - a.turn) * Math.min(1, dt * 4);
    const next = buildings.push(flora.push({x: a.x + Math.sin(a.heading) * a.speed * dt, n: a.n + Math.cos(a.heading) * a.speed * dt}, .35, true, m.position.y || terrain.height(a.x, a.n)), .4);
    const onto = bridges.near(next.x, next.n, m.position.y, LONG) && !bridges.near(a.x, a.n, m.position.y, LONG);
    if (onto || terrain.water(next.x, next.n) > terrain.height(next.x, next.n) + .1) a.goal = a.heading + Math.PI;
    else Object.assign(a, next);
    m.position.set(a.x, ground(a.x, a.n), -a.n);
    m.rotation.y = Math.PI - a.heading;
    a.body.update(dt, {speed: a.speed, turn: a.turn, height: (x, z) => ground(x, -z), rests: ['fox', 'marmot', 'lynx'].includes(a.kind), pet: a.enjoys += ((a.petted ? 1 : 0) - a.enjoys) * Math.min(1, dt * 3),
      gaze: met && !(a.leaves > 0 && a.rest < 0) ? -Math.atan2(Math.sin(Math.atan2(dx, dn) - a.heading), Math.cos(Math.atan2(dx, dn) - a.heading)) : undefined});
    a.body.shade(terrain.light(a.x, a.n, m.position.y) * (terrain.canopy(a.x, a.n) > 5 ? .4 : 1), away);
  }

  // Small birds: hop and peck, now and then fly up, settle on stones, houses' surroundings or treetops.
  function flit(a, dt, away) {
    const m = a.mesh, near = company && m.position.distanceTo(you.body) < 6;
    // One that was stroked flies away from the hiker.
    const leaves = a.leaves > 0 && !a.petted && a.rest <= dt;
    if (!a.flight && (leaves || !near && (a.hop -= dt * .06) < 0)) {
      const dir = leaves ? Math.atan2(a.x - you.body.x, a.n + you.body.z) + (Math.random() - .5) * 3 : Math.random() * 7, d = 12 + Math.random() * 22;
      const back = Math.hypot(a.herd.x - a.x, a.herd.n - a.n) > 45, x = back ? a.herd.x : a.x + Math.sin(dir) * d, n = back ? a.herd.n : a.n + Math.cos(dir) * d;
      const top = a.kind === 'nutcracker' && flora.treetop(x, n), to = top || {x, n, y: flora.solid(x, n)};
      if (terrain.water(to.x, to.n) > to.y) return;
      a.flight = {t: 0, from: m.position.clone(), to, time: Math.hypot(to.x - a.x, to.n - a.n) / 9 + .5};
      a.hop = .5 + Math.random();
      a.leaves = 0;
    }
    if (a.flight) {
      const f = a.flight, before = m.position.clone();
      f.t = Math.min(1, f.t + dt / f.time);
      const k = f.t, y = f.from.y + (f.to.y - f.from.y) * k + Math.sin(Math.PI * k) * 3.5 + Math.abs(Math.sin(k * f.time * 5)) * .25 * Math.sin(Math.PI * k);
      a.x = f.from.x + (f.to.x - f.from.x) * k;
      a.n = -f.from.z + (f.to.n + f.from.z) * k;
      m.position.set(a.x, Math.max(y, flora.solid(a.x, a.n)), -a.n);
      if (dt) a.heading = Math.atan2(m.position.x - before.x, before.z - m.position.z);
      a.body.update(dt, {climb: f.t < .4 ? 1 : .3, hover: Math.max(f.t < .15 ? .7 : 0, f.t > .85 ? .9 : 0), rate: 2.2, glide: -.2});
      if (f.t === 1) { a.flight = null; a.perch = f.to.y; }
    } else {
      // A quick hop now and then.
      if (!a.petted) a.rest -= dt;
      if (a.rest < 0 && a.perch === undefined) { a.rest = .6 + Math.random() * 3; a.heading += (Math.random() - .5) * 2; a.jump = .22; }
      if (a.jump > 0) { a.jump -= dt; a.x += Math.sin(a.heading) * dt * .9; a.n += Math.cos(a.heading) * dt * .9; }
      const ground = flora.solid(a.x, a.n);
      if (a.perch !== undefined && a.perch - ground < .3) a.perch = undefined;
      m.position.set(a.x, (a.perch ?? ground) + Math.max(0, Math.sin(Math.max(0, a.jump || 0) / .22 * Math.PI)) * .07, -a.n);
      a.body.update(dt, {perch: 1});
    }
    m.rotation.set(0, Math.PI - a.heading, 0);
    a.body.shade(terrain.light(a.x, a.n, m.position.y), away * 2);
  }

  // Where (x, n) lies next to the body of a: metres between them, and the way from its spine.
  function beside(a, x, n) {
    const [, long, wide] = BUILD[a.kind] || BIRD, k = a.mesh.scale.x, s = Math.sin(a.heading), c = Math.cos(a.heading), u = Math.min(long * k, Math.max(-long * k, (x - a.x) * s + (n - a.n) * c)), dx = x - a.x - s * u, dn = n - a.n - c * u, d = Math.hypot(dx, dn) || .001;
    return {gap: d - wide * k, dx, dn, d, u, wide: wide * k};
  }

  return {
    living, add, spawn,
    // walker: whether the hiker is about.
    update(dt, yaw, above, winter, walker) {
      company = walker;
      prepare(2.5);
      for (let i = living.length - 1; i >= 0; i--) {
        const a = living[i];
        move(a, dt);
        a.age += dt;
        // Those on the bed of a drained lake are gone when the water comes back.
        if (terrain.water(a.x, a.n) > a.mesh.position.y + .6 || a.mesh.position.distanceTo(camera.position) > 600 || a.age > 240 && a.mesh.position.distanceTo(camera.position) > 60) {
          scene.remove(a.mesh);
          a.body.dispose();
          living.splice(i, 1);
        }
      }
      // Animals only when you are down among them, not when flying high.
      if (above < 60 && (wait -= dt) < 0) {
        wait = 7 + Math.random() * 12;
        if (new Set(living.map(a => a.herd)).size < 4 && living.length < 14) spawn(yaw, winter);
      }
    },
    // Whoever stands within reach of a hiker at p, scene coordinates: {a, far} or null.
    closest(p, reach) {
      let best = null;
      for (const a of living) {
        if (SPECIES[a.kind].soars || a.flight || Math.abs(a.mesh.position.y - p.y) > 1.1) continue;
        const far = beside(a, p.x, -p.z).gap;
        if (far < reach && (!best || far < best.far)) best = {a, far};
      }
      return best;
    },
    // Keep a walker out of their bodies; p: {x, n}.
    push(p, gap, y) {
      for (const a of living) {
        if (SPECIES[a.kind].soars || a.flight || Math.abs(a.mesh.position.y - y) > 1.6 || Math.abs(a.x - p.x) > 3 || Math.abs(a.n - p.n) > 3) continue;
        const {gap: free, dx, dn, d} = beside(a, p.x, p.n);
        if (free < gap) { p.x += dx / d * (gap - free); p.n += dn / d * (gap - free); }
      }
      return p;
    },
    beside,
    // Points on the head, the nape and the back that a hand may stroke, scene coordinates.
    coat(a, out) {
      if (SPECIES[a.kind].hops) return out.map((v, i) => v.copy(a.mesh.position).add({x: Math.sin(a.heading) * (.03 - i * .03), y: .13 - i * .015, z: -Math.cos(a.heading) * (.03 - i * .03)}));
      const {joints: J, stroke} = a.body;
      return ['head', 'neck', 'chest'].map((k, i) => J[k].localToWorld(out[i].fromArray(stroke[i].map((v, c) => v - J[k].rest[c]))));
    },
    pick(raycaster) {
      // Generous hit spheres: the animals are small on screen.
      return living.find(a => raycaster.ray.distanceSqToPoint(a.mesh.position.clone().setY(a.mesh.position.y + .6)) < 2.5);
    }
  };
}
