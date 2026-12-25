// Animals that now and then show up where they really live.
import * as T from 'three';
import {quadruped, shaping, SPEC} from './quadruped.js';
import {bird, shapingBird} from './bird.js';

// group: how many live together; weight: how often they turn up.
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
  chamois: {n: 'Kozica tatrzańska', latin: 'Rupicapra rupicapra tatrica', weight: 4, group: [3, 6],
    at: e => e.height > 1550 && !e.forest,
    d: 'Symbol Tatr i godło TPN. Osobny podgatunek, żyje stadami wśród turni i hal. Ostrzega innych ostrym świstem.'},
  marmot: {n: 'Świstak tatrzański', latin: 'Marmota marmota latirostris', weight: 4, sleeps: true, group: [2, 5],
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
  raven: {n: 'Kruk', latin: 'Corvus corax', weight: 1.6, soars: true, group: [1, 3], at: () => true,
    d: 'Największy ptak wróblowy. Krąży nad graniami, odzywa się głębokim „krok, krok”.'},
  nutcracker: {n: 'Orzechówka', latin: 'Nucifraga caryocatactes', weight: 2, hops: true, group: [1, 3],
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
// Walking speed, fleeing speed (m/s) and how close you may come (m).
const ALARM = {marmot: 1, chamois: 1};
const PACE = {lynx: [.8, 9, 16], bear: [.9, 5, 14], deer: [1, 9, 28], chamois: [.8, 8, 22], marmot: [.5, 3.2, 12], fox: [1.4, 8, 14]};

export function createWildlife(scene, terrain, flora, buildings, uniforms, camera, {onAppear}) {
  let calm = false;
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
    const a = {kind, body, mesh: body.root, x, n, herd, heading: Math.random() * 7, age: 0, rest: Math.random() * 6, speed: 0, turn: 0, flight: null, hop: 1 + Math.random() * 3,
      radius: 50 + Math.random() * 70, alt: 18 + Math.random() * 40, phase: Math.random() * 7, spot: {at: new T.Vector3(), up: new T.Vector3(0, 1, 0)}};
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
        if (!s.soars && (terrain.water(px, pn) > terrain.height(px, pn) || steepness(px, pn) > 1.4 || buildings.push({x: px, n: pn}, 1).x !== px)) continue;
        add(kind, px, pn, herd);
        k--;
      }
      onAppear(kind);
      return kind;
    }
  }

  const steepness = (x, n) => Math.hypot(terrain.height(x + 2, n) - terrain.height(x - 2, n), terrain.height(x, n + 2) - terrain.height(x, n - 2)) / 4;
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
      a.body.shade(terrain.light(x, n, m.position.y), a.spot, away, 99);
      return;
    }
    const [walk, run, shy] = PACE[a.kind], dx = a.x - camera.position.x, dn = a.n + camera.position.z, flee = !calm && Math.hypot(dx, dn) < shy;
    if ((a.rest -= dt) < -8) {
      a.rest = 4 + Math.random() * 9;
      // Graze on, but stay with the herd.
      const hx = a.herd.x - a.x, hn = a.herd.n - a.n;
      a.goal = Math.hypot(hx, hn) > 14 ? Math.atan2(hx, hn) + (Math.random() - .5) : a.heading + (Math.random() - .5) * 2.4;
    }
    if (flee) {
      if (!a.alarmed && a.kind in ALARM) onAppear(a.kind);
      a.goal = Math.atan2(dx, dn);
      a.rest = -4;
      for (const b of living) if (b.herd === a.herd) { b.alarmed = true; b.herd.x = a.x + Math.sin(a.goal) * 45; b.herd.n = a.n + Math.cos(a.goal) * 45; if (b.rest > 0) b.rest = -2; }
    }
    // Look a few steps ahead: no lakes, walls, trunks, boulders or houses.
    const want = flee ? run : a.rest > 0 ? 0 : walk, limit = a.kind === 'chamois' ? 1.7 : 1.05, before = a.heading;
    if (want) {
      const bad = h => {
        const x = a.x + Math.sin(h) * 3, n = a.n + Math.cos(h) * 3, p = flora.push({x, n}, .3, true, terrain.height(x, n));
        return (terrain.water(x, n) > terrain.height(x, n) ? 4 : 0) + Math.max(0, steepness(x, n) - limit) * 3 + (p.x !== x ? 1 : 0) + (buildings.push({x, n}, 1).x !== x ? 3 : 0);
      };
      let best = null;
      for (const o of [0, .5, -.5, 1, -1, 1.7, -1.7, 2.6]) { const c = bad((a.goal ?? a.heading) + o) + Math.abs(o) * .3; if (!best || c < best.c) best = {c, h: (a.goal ?? a.heading) + o}; }
      a.heading += Math.atan2(Math.sin(best.h - a.heading), Math.cos(best.h - a.heading)) * Math.min(1, dt * 2.5);
    }
    a.speed += (want / (1 + steepness(a.x, a.n) * .6) - a.speed) * Math.min(1, dt * 3);
    if (a.speed < .05) a.speed = 0;
    a.turn += ((dt ? (a.heading - before) / dt : 0) - a.turn) * Math.min(1, dt * 4);
    const next = buildings.push(flora.push({x: a.x + Math.sin(a.heading) * a.speed * dt, n: a.n + Math.cos(a.heading) * a.speed * dt}, .35, true, m.position.y || terrain.height(a.x, a.n)), .4);
    if (terrain.water(next.x, next.n) > terrain.height(next.x, next.n) + .1) a.goal = a.heading + Math.PI;
    else Object.assign(a, next);
    m.position.set(a.x, flora.solid(a.x, a.n), -a.n);
    m.rotation.y = Math.PI - a.heading;
    a.body.update(dt, {speed: a.speed, turn: a.turn, height: (x, z) => flora.solid(x, -z), rests: ['fox', 'marmot', 'lynx'].includes(a.kind)});
    a.spot.at.copy(m.position);
    a.spot.up.set(terrain.height(a.x - 1, a.n) - terrain.height(a.x + 1, a.n), 2, terrain.height(a.x, a.n + 1) - terrain.height(a.x, a.n - 1)).normalize();
    a.body.shade(terrain.light(a.x, a.n, m.position.y) * (terrain.canopy(a.x, a.n) > 5 ? .4 : 1), a.spot, away);
  }

  // Small birds: hop and peck, fly up when you come close, settle on stones, houses' surroundings or treetops.
  function flit(a, dt, away) {
    const m = a.mesh, near = !calm && away < (a.kind === 'accentor' ? 4 : 9);
    if (!a.flight && (near || (a.hop -= dt * .06) < 0)) {
      const dir = near ? Math.atan2(a.x - camera.position.x, a.n + camera.position.z) + (Math.random() - .5) * 1.4 : Math.random() * 7, d = 12 + Math.random() * 22;
      const back = Math.hypot(a.herd.x - a.x, a.herd.n - a.n) > 45, x = back ? a.herd.x : a.x + Math.sin(dir) * d, n = back ? a.herd.n : a.n + Math.cos(dir) * d;
      const top = a.kind === 'nutcracker' && flora.treetop(x, n), to = top || {x, n, y: flora.solid(x, n)};
      if (terrain.water(to.x, to.n) > to.y) return;
      a.flight = {t: 0, from: m.position.clone(), to, time: Math.hypot(to.x - a.x, to.n - a.n) / 9 + .5};
      a.hop = .5 + Math.random();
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
      a.rest -= dt;
      if (a.rest < 0 && a.perch === undefined) { a.rest = .6 + Math.random() * 3; a.heading += (Math.random() - .5) * 2; a.jump = .22; }
      if (a.jump > 0) { a.jump -= dt; a.x += Math.sin(a.heading) * dt * .9; a.n += Math.cos(a.heading) * dt * .9; }
      const ground = flora.solid(a.x, a.n);
      if (a.perch !== undefined && a.perch - ground < .3) a.perch = undefined;
      m.position.set(a.x, (a.perch ?? ground) + Math.max(0, Math.sin(Math.max(0, a.jump || 0) / .22 * Math.PI)) * .07, -a.n);
      a.body.update(dt, {perch: 1});
    }
    m.rotation.set(0, Math.PI - a.heading, 0);
    a.spot.at.set(a.x, flora.solid(a.x, a.n), -a.n);
    a.body.shade(terrain.light(a.x, a.n, m.position.y), a.spot, away * 2, m.position.y - a.spot.at.y);
  }

  return {
    living, add, spawn,
    // unseen: nobody is afraid of a ghost.
    update(dt, yaw, above, winter, unseen) {
      calm = unseen;
      prepare(2.5);
      for (let i = living.length - 1; i >= 0; i--) {
        const a = living[i];
        move(a, dt);
        a.age += dt;
        if (a.mesh.position.distanceTo(camera.position) > 600 || a.age > 240 && a.mesh.position.distanceTo(camera.position) > 60) {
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
    pick(raycaster) {
      // Generous hit spheres: the animals are small on screen.
      return living.find(a => raycaster.ray.distanceSqToPoint(a.mesh.position.clone().setY(a.mesh.position.y + .6)) < 2.5);
    }
  };
}
