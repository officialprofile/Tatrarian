// Animals that now and then show up where they really live.
import * as T from 'three';
import {quadruped, shaping, SPEC} from './quadruped.js';
import {bird, shapingBird, BIRDS} from './bird.js';
import {crawler, shapingCrawler} from './crawlers.js';
import {during} from './atlas.js';

// group: how many live together; weight: how often they turn up; calls: how often one is heard then, from 0 to 1. The others come silently.
// months: when they are about, all year without them; small: met a few steps away; creeps: a cold-blooded one, seen only close by; tops: how often a bird flies up into a tree; clings: to a trunk; strolls: walks instead of hopping.
export const SPECIES = {
  bear: {weight: 2.2, sleeps: true, group: [1, 1],
    at: e => (e.forest || e.scrub || e.grass && e.height > 1000) && e.height < 1900},
  lynx: {weight: 1.6, group: [1, 2],
    at: e => (e.forest || e.scrub || e.rock) && e.height < 1900},
  deer: {weight: 1.6, group: [1, 3],
    at: e => (e.forest || e.grass) && e.height < 1700},
  chamois: {weight: 4, calls: .08, group: [3, 6],
    at: e => e.height > 1550 && !e.forest},
  marmot: {weight: 4, calls: .2, sleeps: true, group: [2, 5],
    at: e => e.height > 1450 && e.height < 2250 && !e.forest},
  fox: {weight: 1, group: [1, 1],
    at: e => e.height < 1900},
  eagle: {weight: .8, soars: true, group: [1, 2],
    at: e => e.height > 1400},
  falcon: {weight: 1, soars: true, group: [1, 2],
    at: e => e.height > 1000},
  raven: {weight: 1.6, calls: .25, soars: true, group: [1, 3], at: () => true},
  nutcracker: {weight: 2, calls: .15, hops: true, group: [1, 3],
    at: e => (e.forest || e.scrub) && e.height > 900},
  accentor: {weight: 2, hops: true, group: [2, 5],
    at: e => e.height > 1650 && !e.forest},
  wallcreeper: {weight: 1, hops: true, group: [1, 2],
    at: e => e.rock && e.height > 1200},
  wolf: {weight: .9, group: [2, 4], at: e => (e.forest || e.grass) && e.height < 1700},
  roe: {weight: 1.6, group: [1, 3], at: e => (e.forest || e.grass) && e.height < 1450},
  squirrel: {weight: 1.4, small: true, group: [1, 2], at: e => e.forest && e.height < 1510},
  ermine: {weight: .8, small: true, group: [1, 1], at: e => (e.rock || e.grass) && e.height < 2200},
  vole: {weight: .6, small: true, group: [1, 3], at: e => (e.grass || e.scrub) && e.height > 850 && e.height < 2350},
  dunnock: {weight: 1, hops: true, group: [1, 2], at: e => (e.scrub || e.forest && e.height > 1300) && e.height < 1800},
  ouzel: {weight: 1, hops: true, tops: .5, months: [3, 10], group: [1, 2], at: e => !e.rock && e.height > 1200 && e.height < 1910},
  pipit: {weight: 1.6, hops: true, months: [4, 10], group: [2, 4], at: e => e.grass && e.height > 1390 && e.height < 2110},
  redstart: {weight: 1.2, hops: true, months: [3, 10], group: [1, 2], at: e => e.rock && e.height < 1950},
  wren: {weight: .7, hops: true, group: [1, 1], at: e => e.forest && e.height < 1300 && e.stream < 60},
  tit: {weight: .8, hops: true, tops: .8, group: [2, 4], at: e => e.forest && e.height < 1640},
  crested: {weight: .6, hops: true, tops: .8, group: [2, 2], at: e => e.forest && e.height > 950 && e.height < 1600},
  goldcrest: {weight: .6, hops: true, tops: .8, group: [2, 4], at: e => e.forest && e.height > 900 && e.height < 1600},
  robin: {weight: .9, hops: true, months: [3, 11], group: [1, 1], at: e => e.forest && e.height < 1570},
  thrush: {weight: .6, hops: true, tops: .4, months: [3, 10], group: [1, 2], at: e => (e.forest || e.grass) && e.height < 1330},
  chaffinch: {weight: 1, hops: true, tops: .4, months: [3, 10], group: [2, 5], at: e => e.forest && e.height < 1500},
  cuckoo: {weight: .4, hops: true, tops: .9, months: [5, 8], group: [1, 1], at: e => (e.forest || e.grass) && e.height < 1300},
  dipper: {weight: 3, hops: true, group: [1, 2], at: e => e.stream < 4 && e.height < 1630},
  woodpecker: {weight: .8, hops: true, clings: true, group: [1, 1], at: e => e.forest && e.height < 1490},
  threetoed: {weight: .5, hops: true, clings: true, group: [1, 1], at: e => e.forest && e.height > 900 && e.height < 1550},
  owl: {weight: .4, hops: true, tops: 1, group: [1, 1], at: e => e.forest && e.height < 1200},
  tengmalm: {weight: .4, hops: true, tops: 1, group: [1, 1], at: e => e.forest && e.height > 900 && e.height < 1550},
  pygmy: {weight: .4, hops: true, tops: 1, group: [1, 1], at: e => e.forest && e.height > 800 && e.height < 1550},
  capercaillie: {weight: .7, hops: true, strolls: true, group: [1, 1], at: e => e.forest && e.height > 950 && e.height < 1500},
  grouse: {weight: .8, hops: true, strolls: true, group: [2, 4], at: e => (e.scrub || e.grass) && e.height > 1300 && e.height < 1800},
  salamander: {weight: .7, creeps: true, months: [4, 10], group: [1, 2], at: e => e.forest && e.height < 1100},
  frog: {weight: 1, creeps: true, months: [3, 10], group: [1, 3], at: e => (e.forest || e.grass) && e.stream < 50 && e.height < 1700},
  lizard: {weight: .8, creeps: true, months: [4, 9], group: [1, 2], at: e => (e.grass || e.rock || e.scrub) && e.height < 1830},
  viper: {weight: .4, creeps: true, months: [4, 10], group: [1, 1], at: e => (e.grass || e.rock) && e.height < 1330},
  apollo: {weight: 1.2, creeps: true, flutters: true, months: [7, 8], group: [1, 3], at: e => (e.grass || e.rock) && e.height > 1060 && e.height < 1990}
};

const SHELLS = {lynx: 11, bear: 9, deer: 5, chamois: 7, marmot: 9, fox: 12, wolf: 12, roe: 5, squirrel: 11, ermine: 7, whiteErmine: 7, vole: 7};
// Walking speed (m/s), half the length and half the width of the body (m).
const BUILD = {lynx: [.8, .42, .15], bear: [.9, .72, .34], deer: [1, .8, .25], chamois: [.8, .5, .19], marmot: [.5, .2, .1], fox: [1.4, .3, .11],
  wolf: [1.3, .62, .16], roe: [.9, .5, .14], squirrel: [.8, .1, .045], ermine: [1.1, .14, .03], vole: [.3, .045, .025], frog: [.22, .04, .03], salamander: [.05, .1, .02], lizard: [.22, .08, .01], viper: [.14, .3, .03]};

// None, some, many: families around at once, of one kind among them, animals in all, and how much faster they come.
const CROWD = [[0, 0, 0, 1], [5, 1, 16, 1], [11, 2, 36, 2.5]];
const LONG = 1.5;      // from the middle of the body to the nose, at most

// How far from it the hiker is put to see it, and how much the picture is enlarged then (the angle of view).
const LOW = ['marmot', 'fox'];
export const LOOK = kind => { const {soars, hops, creeps, small, strolls, clings} = SPECIES[kind]; return soars ? [12, 50] : creeps ? [kind === 'viper' ? 2.4 : 1.8, 22] : clings ? [3.2, 30] : strolls || LOW.includes(kind) ? [5, 36] : hops || small ? [2.4, 23] : [9, 46]; };

// you: {body, speed}, in scene coordinates.
export function createWildlife(scene, terrain, flora, buildings, bridges, uniforms, camera, you, {onAppear, stream}) {
  let company = null;           // the hiker, when there is one on foot
  // The ermine has two coats, so two bodies.
  const living = [], ready = new Set(), waiting = [...Object.keys(SPECIES), 'whiteErmine'];
  let wait = 3, building, next, asked, month = 7, crowd = CROWD[1];
  const dressed = kind => kind === 'ermine' && during([11, 3], month) ? 'whiteErmine' : kind, about = s => !s.months || during(s.months, month);

  // Bodies are modelled a few milliseconds per frame, before the first animal of a kind shows up. Only those that live around here
  // in this month: all of them together would take minutes.
  function prepare(ms) {
    for (const end = performance.now() + ms; waiting.length && performance.now() < end;) {
      if (!building) {
        const near = () => (Math.random() - .5) * 160, here = habitat(camera.position.x + near(), near() - camera.position.z);
        next = waiting.find(k => k === asked) || waiting.find(k => { const kind = k === 'whiteErmine' ? 'ermine' : k, s = SPECIES[kind]; return dressed(kind) === k && about(s) && s.at(here); });
        if (!next) return;
        const s = SPECIES[next] || {};
        building = s.creeps ? shapingCrawler(next) : s.soars || s.hops ? shapingBird(next) : shaping(next);
      }
      if (building.next().done) { ready.add(next); waiting.splice(waiting.indexOf(next), 1); building = null; }
    }
  }

  const families = list => new Set(list.map(a => a.herd)).size;
  const habitat = (x, n) => {
    const c = terrain.cover(x, n);
    return {height: terrain.height(x, n), forest: c === 1, scrub: c === 2, grass: c === 3 || c === 0, rock: c === 5 || c === 4, water: c === 7, get stream() { return stream(x, n); }};
  };

  // aloft: birds of the treetops begin there.
  function add(kind, x, n, herd = {x, n}, aloft) {
    const s = SPECIES[kind], winged = s.soars || s.hops, look = dressed(kind), body = s.creeps ? crawler(kind, uniforms) : winged ? bird(kind, uniforms, {shadow: s.hops}) : quadruped(look, SPEC[look], uniforms, SHELLS[look]);
    const a = {kind, body, mesh: body.root, x, n, herd, heading: Math.random() * 7, age: 0, rest: Math.random() * 6, speed: 0, turn: 0, enjoys: 0, petted: false, leaves: 0, curious: Math.random() < .5, flight: null, hop: 1 + Math.random() * 3,
      radius: 50 + Math.random() * 70, alt: 18 + Math.random() * 40, phase: Math.random() * 7};
    // No two animals of a herd are the same size.
    a.mesh.scale.setScalar(winged ? 1 : .86 + Math.random() * .2);
    scene.add(a.mesh);
    if (s.clings) a.trunk = flora.trunk(x, n);
    if (a.trunk) settle(a);
    const top = aloft && !a.trunk && Math.random() < (s.tops || 0) && flora.treetop(x, n);
    if (top) Object.assign(a, {x: top.x, n: top.n, perch: top.y});
    living.push(a);
    move(a, 0);
    return a;
  }

  // Look for a suitable spot ahead of the camera and settle a whole family there.
  // only: of this kind, wherever that is, small ones a few steps from the hiker; birds that soar circle in front of the eyes; spot: right there.
  function spawn(yaw, winter, only, spot) {
    if (spot && !SPECIES[only].soars) {
      const {group: [least, most], creeps, strolls, hops, small, clings} = SPECIES[only], wide = clings ? 0 : creeps ? .25 : strolls || LOW.includes(only) ? 1.4 : hops || small ? .5 : 3;
      if (!ready.has(dressed(only))) return;
      for (let k = Math.min(3, Math.floor(least + Math.random() * (most - least + 1))); k > 0; k--) add(only, spot.x + (Math.random() - .5) * wide * 2, spot.n + (Math.random() - .5) * wide * 2, spot);
      asked = null;
      return only;
    }
    asked = only || asked;
    for (let attempt = 0; attempt < 30; attempt++) {
      const {hops, soars} = SPECIES[only] || {}, small = hops || only === 'marmot', from = small ? you.body : camera.position;
      const dir = yaw + (only && !soars ? (small ? .5 : .2) * (.9 + Math.random() * .7) * (Math.random() < .5 ? -1 : 1) : (Math.random() - .5) * (only ? .3 : 1.5));
      const d = !only ? 22 + Math.random() * 60 : soars ? 85 : hops ? 3 + Math.random() : small ? 5 + Math.random() * 2 : 11 + Math.random() * 12;
      let x = from.x + Math.sin(dir) * d, n = -from.z + Math.cos(dir) * d;
      const env = habitat(x, n);
      if (env.water || steepness(x, n) > 1.2) continue;
      const options = Object.entries(SPECIES).filter(([k, s]) => (only ? k === only : families(living.filter(a => a.kind === k)) < crowd[1]) && ready.has(dressed(k)) && (only || s.at(env) && about(s) && (company || !s.creeps)) && !(winter && s.sleeps));
      let r = Math.random() * options.reduce((sum, [, s]) => sum + s.weight, 0);
      const chosen = options.find(([, s]) => (r -= s.weight) <= 0);
      if (!chosen) continue;
      const [kind, s] = chosen, [least, most] = s.group, wide = hops ? 1 : small ? 2 : s.creeps ? 2 : s.small ? 4 : soars ? 10 : s.hops ? 5 : s.soars ? 30 : kind === 'marmot' ? 7 : 12;
      // Frogs and lizards come out just ahead of the hiker: from afar nobody would see them.
      if (s.creeps) { const near = 5 + Math.random() * 6; x = you.body.x + Math.sin(dir) * near; n = -you.body.z + Math.cos(dir) * near; if (!s.at(habitat(x, n))) continue; }
      const herd = {x, n};
      for (let k = Math.floor(least + Math.random() * (most - least + 1)), tries = 0; k > 0 && tries < 25; tries++) {
        const px = x + (Math.random() - .5) * wide * 2, pn = n + (Math.random() - .5) * wide * 2;
        if (!s.soars && (terrain.water(px, pn) > terrain.height(px, pn) || steepness(px, pn) > 1.4 || buildings.push({x: px, n: pn}, 1).x !== px || bridges.near(px, pn, terrain.height(px, pn), LONG + .3))) continue;
        const a = add(kind, px, pn, herd, !only);
        // Above the one who looks, also when that is on a summit.
        if (only && soars) Object.assign(a, {radius: 30 + Math.random() * 20, alt: 14 + Math.random() * 16, level: you.body.y});
        k--;
      }
      if (Math.random() < (s.calls || 0)) onAppear(kind, Math.sin(dir - yaw), d);
      if (only) asked = null;
      return kind;
    }
  }

  const steepness = (x, n) => Math.hypot(terrain.height(x + 2, n) - terrain.height(x - 2, n), terrain.height(x, n + 2) - terrain.height(x, n - 2)) / 4;
  // Under a bridge an animal stays on the ground.
  const ground = (x, n) => flora.solid(x, n, -Infinity);
  function move(a, dt) {
    const s = SPECIES[a.kind], m = a.mesh, away = m.position.distanceTo(camera.position);
    if (s.flutters) return flutter(a, dt, away);
    if (s.creeps) return creep(a, dt, away);
    if (s.hops) return flit(a, dt, away);
    if (s.soars) {
      a.phase += dt * 9 / a.radius;
      const x = a.x + Math.sin(a.phase) * a.radius, n = a.n + Math.cos(a.phase) * a.radius;
      m.position.set(x, Math.max(terrain.height(x, n), a.level ?? terrain.height(a.x, a.n)) + a.alt, -n);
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
    a.body.update(dt, {speed: a.speed, turn: a.turn, height: (x, z) => ground(x, -z), rests: ['fox', 'marmot', 'lynx', 'wolf', 'squirrel', 'ermine', 'vole'].includes(a.kind), pet: a.enjoys += ((a.petted ? 1 : 0) - a.enjoys) * Math.min(1, dt * 3),
      gaze: met && !(a.leaves > 0 && a.rest < 0) ? -Math.atan2(Math.sin(Math.atan2(dx, dn) - a.heading), Math.cos(Math.atan2(dx, dn) - a.heading)) : undefined});
    a.body.shade(terrain.light(a.x, a.n, m.position.y) * (terrain.canopy(a.x, a.n) > 5 ? .4 : 1), away);
  }

  // Frogs, lizards and snakes: long rests and short ways.
  function creep(a, dt, away) {
    const m = a.mesh;
    if ((a.rest -= dt) < -2.5) { a.rest = 3 + Math.random() * 9; a.goal = Math.hypot(a.herd.x - a.x, a.herd.n - a.n) > 4 ? Math.atan2(a.herd.x - a.x, a.herd.n - a.n) : a.heading + (Math.random() - .5) * 2.5; }
    const speed = a.rest > 0 ? 0 : BUILD[a.kind][0], x = a.x + Math.sin(a.heading) * speed * dt, n = a.n + Math.cos(a.heading) * speed * dt;
    if (speed) a.heading += Math.atan2(Math.sin((a.goal ?? a.heading) - a.heading), Math.cos((a.goal ?? a.heading) - a.heading)) * Math.min(1, dt * 2);
    if (terrain.water(x, n) > terrain.height(x, n) || steepness(x, n) > 1.3 || buildings.push({x, n}, .3).x !== x) a.goal = a.heading + Math.PI;
    else { a.x = x; a.n = n; }
    m.position.set(a.x, ground(a.x, a.n), -a.n);
    m.rotation.y = Math.PI - a.heading;
    a.body.update(dt, {speed, height: (x, z) => ground(x, -z)});
    a.body.shade(terrain.light(a.x, a.n, m.position.y) * (terrain.canopy(a.x, a.n) > 5 ? .5 : 1), away);
  }

  // The butterfly: from flower to flower in a restless zigzag.
  function flutter(a, dt, away) {
    const m = a.mesh;
    a.rest -= dt;
    if (a.rest < 0 && !a.flight) {
      const dir = Math.hypot(a.herd.x - a.x, a.herd.n - a.n) > 9 ? Math.atan2(a.herd.x - a.x, a.herd.n - a.n) : Math.random() * 7, d = 3 + Math.random() * 6, x = a.x + Math.sin(dir) * d, n = a.n + Math.cos(dir) * d;
      if (terrain.water(x, n) > terrain.height(x, n)) return;
      a.flight = {t: 0, x: a.x, n: a.n, to: {x, n}, time: d / 1.5, high: .4 + Math.random() * .9};
    }
    if (a.flight) {
      const f = a.flight, before = {x: a.x, n: a.n};
      f.t = Math.min(1, f.t + dt / f.time);
      const k = f.t, loose = Math.sin(Math.PI * k), q = k * f.time;
      a.x = f.x + (f.to.x - f.x) * k + Math.sin(q * 3.1 + a.phase) * .35 * loose;
      a.n = f.n + (f.to.n - f.n) * k + Math.cos(q * 2.6 + a.phase * 2) * .35 * loose;
      a.up = loose * f.high * (1 + .25 * Math.sin(q * 5));
      if (dt) a.heading += Math.atan2(Math.sin(Math.atan2(a.x - before.x, a.n - before.n) - a.heading), Math.cos(Math.atan2(a.x - before.x, a.n - before.n) - a.heading)) * Math.min(1, dt * 7);
      if (f.t === 1) { a.flight = null; a.rest = 3 + Math.random() * 7; }
    }
    // It sits on the flowers, above the grass.
    m.position.set(a.x, ground(a.x, a.n) + .16 + (a.up || 0), -a.n);
    m.rotation.set(0, Math.PI - a.heading, 0);
    a.body.update(dt, {flies: a.flight ? 1 : 0});
    a.body.shade(terrain.light(a.x, a.n, m.position.y), away);
  }

  // Onto the bark, on the side of the hiker, with the head up.
  function settle(a) {
    const {x, n, r, size} = a.trunk, dir = Math.atan2(you.body.x - x, -you.body.z - n) + (Math.random() - .5) * 1.2, off = r + .06 * BIRDS[a.kind].body;
    Object.assign(a, {x: x + Math.sin(dir) * off, n: n + Math.cos(dir) * off, heading: dir + Math.PI, up: Math.min(size * .1, 1.2 + Math.random() * .7)});
  }

  // Small birds: hop and peck, now and then fly up, settle on stones, houses' surroundings or treetops.
  function flit(a, dt, away) {
    const s = SPECIES[a.kind], m = a.mesh, near = company && m.position.distanceTo(you.body) < 6;
    // One that was stroked flies away from the hiker.
    const leaves = a.leaves > 0 && !a.petted && a.rest <= dt;
    if (!a.flight && (leaves || !near && (a.hop -= dt * .06) < 0)) {
      const dir = leaves ? Math.atan2(a.x - you.body.x, a.n + you.body.z) + (Math.random() - .5) * 3 : Math.random() * 7, d = 12 + Math.random() * 22;
      const back = Math.hypot(a.herd.x - a.x, a.herd.n - a.n) > 45, x = back ? a.herd.x : a.x + Math.sin(dir) * d, n = back ? a.herd.n : a.n + Math.cos(dir) * d;
      const trunk = s.clings && flora.trunk(x, n), top = !trunk && Math.random() < (a.kind === 'nutcracker' ? 1 : s.tops || 0) && flora.treetop(x, n), to = top || {x, n, y: flora.solid(x, n)};
      if (trunk) { a.trunk = trunk; settle(a); Object.assign(to, {x: a.x, n: a.n, y: ground(trunk.x, trunk.n) + a.up, trunk}); a.x = m.position.x; a.n = -m.position.z; }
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
      if (f.t === 1) { a.flight = null; a.perch = f.to.y; a.trunk = f.to.trunk; if (a.trunk) a.heading = Math.atan2(a.trunk.x - a.x, a.trunk.n - a.n); }
    } else if (a.trunk) {
      // Up the trunk in short jerks, hammering in between.
      a.rest -= dt;
      if (a.rest < 0) { a.rest = 1 + Math.random() * 3; if (a.up < a.trunk.size * .14 && a.up < 2.4) a.jump = .16; }
      if (a.jump > 0) { a.jump -= dt; a.up += dt * .45; }
      m.position.set(a.x, ground(a.trunk.x, a.trunk.n) + a.up, -a.n);
      a.body.update(dt, {perch: 1, cling: 1, peck: a.rest > .8 && a.rest < 1.5});
    } else {
      // A quick hop now and then; the big ones walk.
      if (!a.petted) a.rest -= dt;
      if (a.rest < 0 && a.perch === undefined && s.tops !== 1) { a.rest = .6 + Math.random() * 3; a.heading += (Math.random() - .5) * 2; a.jump = s.strolls ? 1.5 : .22; }
      const pace = s.strolls ? .35 : .9;
      if (a.jump > 0) { a.jump -= dt; a.x += Math.sin(a.heading) * dt * pace; a.n += Math.cos(a.heading) * dt * pace; }
      const ground = flora.solid(a.x, a.n);
      if (a.perch !== undefined && a.perch - ground < .3) a.perch = undefined;
      m.position.set(a.x, (a.perch ?? ground) + (s.strolls ? 0 : Math.max(0, Math.sin(Math.max(0, a.jump || 0) / .22 * Math.PI)) * .07), -a.n);
      a.body.update(dt, {perch: 1, step: s.strolls && a.jump > 0 ? a.jump * 9 : 0});
    }
    m.rotation.set(0, Math.PI - a.heading, 0);
    a.body.shade(terrain.light(a.x, a.n, m.position.y), away * 2);
  }

  // Where (x, n) lies next to the body of a: metres between them, and the way from its spine.
  function beside(a, x, n) {
    const size = BIRDS[a.kind]?.body, [, long, wide] = BUILD[a.kind] || [0, .1 * size, .08 * size], k = a.mesh.scale.x, s = Math.sin(a.heading), c = Math.cos(a.heading), u = Math.min(long * k, Math.max(-long * k, (x - a.x) * s + (n - a.n) * c)), dx = x - a.x - s * u, dn = n - a.n - c * u, d = Math.hypot(dx, dn) || .001;
    return {gap: d - wide * k, dx, dn, d, u, wide: wide * k};
  }

  function drop(i) {
    const [a] = living.splice(i, 1);
    scene.remove(a.mesh);
    a.body.dispose();
  }

  return {
    living, add, spawn,
    // 0 none (but for those the atlas shows), 1 some, 2 many.
    many(level) {
      crowd = CROWD[level];
      wait = Math.min(wait, 3);
      while (living.length > crowd[2]) drop(living.length - 1);
    },
    // Its body will be needed soon.
    expect(kind) { asked = ready.has(dressed(kind)) ? null : dressed(kind); },
    // walker: whether the hiker is about.
    update(dt, yaw, above, winter, walker, now) {
      company = walker;
      month = now;
      prepare(asked ? 7 : 2.5);
      for (let i = living.length - 1; i >= 0; i--) {
        const a = living[i];
        move(a, dt);
        a.age += dt;
        // Those on the bed of a drained lake are gone when the water comes back.
        if (terrain.water(a.x, a.n) > a.mesh.position.y + .6 || a.mesh.position.distanceTo(camera.position) > 600 || a.age > 240 && a.mesh.position.distanceTo(camera.position) > 60) drop(i);
      }
      // Animals only when you are down among them, not when flying high.
      if (above < 60 && (wait -= dt) < 0) {
        wait = (7 + Math.random() * 12) / crowd[3];
        if (families(living) < crowd[0] && living.length < crowd[2]) spawn(yaw, winter);
      }
    },
    // Whoever stands within reach of a hiker at p, scene coordinates: {a, far} or null.
    closest(p, reach) {
      let best = null;
      for (const a of living) {
        const {soars, creeps, hops, small} = SPECIES[a.kind];
        if (soars || creeps || hops || small || a.kind === 'marmot' || Math.abs(a.mesh.position.y - p.y) > 1.1) continue;
        const far = beside(a, p.x, -p.z).gap;
        if (far < reach && (!best || far < best.far)) best = {a, far};
      }
      return best;
    },
    // Keep a walker out of their bodies; p: {x, n}.
    push(p, gap, y) {
      for (const a of living) {
        if (SPECIES[a.kind].soars || SPECIES[a.kind].creeps || a.flight || a.trunk || Math.abs(a.mesh.position.y - y) > 1.6 || Math.abs(a.x - p.x) > 3 || Math.abs(a.n - p.n) > 3) continue;
        const {gap: free, dx, dn, d} = beside(a, p.x, p.n);
        if (free < gap) { p.x += dx / d * (gap - free); p.n += dn / d * (gap - free); }
      }
      return p;
    },
    beside,
    // Points on the head, the nape and the back that a hand may stroke, scene coordinates.
    coat(a, out) {
      if (SPECIES[a.kind].hops) { const k = BIRDS[a.kind].body * .05; return out.map((v, i) => v.copy(a.mesh.position).add({x: Math.sin(a.heading) * (1 - i) * k, y: (4.3 - i * .5) * k, z: -Math.cos(a.heading) * (1 - i) * k})); }
      const {joints: J, stroke} = a.body;
      return ['head', 'neck', 'chest'].map((k, i) => J[k].localToWorld(out[i].fromArray(stroke[i].map((v, c) => v - J[k].rest[c]))));
    },
    pick(raycaster) {
      // Generous hit spheres, more so for the big ones: the animals are small on screen.
      let best = null;
      for (const a of living) {
        const {creeps, hops, small} = SPECIES[a.kind], r = creeps || hops || small ? .5 : 1.58, far = raycaster.ray.distanceToPoint(a.mesh.position.clone().setY(a.mesh.position.y + (r < 1 ? .08 : .6))) / r;
        if (far < 1 && (!best || far < best.far)) best = {a, far};
      }
      return best?.a;
    }
  };
}
