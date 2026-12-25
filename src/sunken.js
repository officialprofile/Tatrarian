// What has sunk in the lakes: trees brought down by avalanches, and one boat.
import * as T from 'three';
import {Solid, solidMaterial} from './solid.js';
import {random} from './patches.js';

const {sin, cos, PI, max, min, hypot, atan2} = Math;
const lerp = T.MathUtils.lerp;

// The Syrena carried tourists over Morskie Oko at the beginning of the 20th century. Divers of the mountain rescue
// found her in 2015; how deep and where exactly was not published, so here she lies off the landing by the hut.
export const WRECK = {n: 'Syrena', x: 28015, y: 13634, kind: 'łódź na dnie Morskiego Oka', link: 'https://divers24.pl/45313-wrak-lodzi-syrena-i-nurkowanie-w-morskim-oku-film/',
  d: 'Jedna z dwóch szalup, którymi od początku XX wieku wożono turystów po Morskim Oku. Druga nazywała się Świstak. Nie wiadomo, jak Syrena zatonęła. W 2015 roku natrafili na nią podczas ćwiczeń nurkowie TOPR. Miejsce na dnie jest tu przybliżone.'};
export const TRUNK = {n: 'Zatopione drzewo', kind: 'świerk', d: 'Drzewa zrywają i spychają do stawów lawiny, część przewraca się z brzegu. W zimnej wodzie drewno rozkłada się bardzo powoli, więc pnie leżą na dnie przez dziesiątki lat.'};
const LONG = 6.2, WOOD = [.34, .275, .16], GREEN = [.2, .215, .09], MUD = [.15, .125, .08];

const old = material => { for (const part of ['vertexShader', 'fragmentShader']) material[part] = '#define OLD\n' + material[part]; return material; };

function boat() {
  const s = new Solid(), N = 22, STRAKES = 7;
  let count = 0;
  // Old wood, unevenly overgrown; what lies flat catches more.
  const wood = (green = .4, dark = 1, board = ++count) => { const g = min(1, max(0, green + (random(board, 9) - .5) * .4)); return WOOD.map((c, i) => lerp(c, GREEN[i], g) * dark * (.75 + .35 * random(board, 5) + .1 * random(count, 5))); };
  const wide = t => .97 * min(1, (t / .5 + .02) ** .62) * (t > .5 ? 1 - .36 * ((t - .5) * 2) ** 2.2 : 1), keel = t => .42 * max(0, 1 - t / .2) ** 2.2, sheer = t => .74 + .3 * max(0, 1 - t / .55) ** 2 + .07 * max(0, t - .6) * 2;
  // A point of the hull: t from bow to stern, q from the keel up to the rim, out: metres outside the planks.
  const at = (t, q, side, out = 0) => { const a = q * PI / 2, w = wide(t) * sin(a) ** .72, y = lerp(keel(t), sheer(t), (1 - cos(a)) ** .85); return [side * max(.012, w + out * sin(a)), y - out * cos(a), (.5 - t) * LONG]; };
  for (const side of [-1, 1]) {
    const face = (a, b, c, d, tint) => side > 0 ? s.quad(a, b, c, d, tint) : s.quad(d, c, b, a, tint);
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      for (let j = 0; j < STRAKES; j++) {
        const q0 = j / STRAKES, q1 = (j + 1) / STRAKES;
        // The boards overlap: the lower edge of each lies outside the one below.
        face(at(t1, q0, side, .03), at(t0, q0, side, .03), at(t0, q1, side, .008), at(t1, q1, side, .008), wood(.35 + .4 * q0, 1, 900 + j * 2 + (side > 0)));
        if (j) face(at(t1, q0, side, .008), at(t0, q0, side, .008), at(t0, q0, side, .03), at(t1, q0, side, .03), wood(.2, .4));
        face(at(t0, q0, side, -.02), at(t1, q0, side, -.02), at(t1, q1, side, -.02), at(t0, q1, side, -.02), wood(.25, .75, 950 + j));
      }
      const [a, b] = [at(t0, 1, side), at(t1, 1, side)];
      if (i !== 13 || side > 0) s.beam(a, b, .085, .05, wood(.6));       // a piece of the rim is missing
    }
    for (let i = 1; i < 11; i++) for (let j = 0; j < 5; j++) s.beam(at(.1 + i * .08, j / 5, side, -.045), at(.1 + i * .08, (j + 1) / 5, side, -.045), .05, .04, wood(.3, .8));
  }
  // Benches; one has come loose.
  [.28, .45, .62, .79].forEach((t, i) => { const w = wide(t) * .9, y = sheer(t) - .25, slip = i === 2 ? .22 : 0; s.beam([-w, y - slip, (.5 - t) * LONG], [w * .97, y, (.5 - t) * LONG + slip], .27, .04, wood(.75)); });
  s.beam([-wide(.5) * .8, sheer(.5) + .02, .2], [wide(.7) * .1, .3, -1.5], .05, .05, wood(.5));       // an oar
  for (let i = 0; i < 5; i++) s.quad(at(i / 30, 1, 1), at(i / 30, 1, -1), at((i + 1) / 30, 1, -1), at((i + 1) / 30, 1, 1), wood(.8));
  const stern = [0, 1, 2, 3, 4, 5, 6].map(j => at(1, j / 6, 1)), port = stern.map(([x, y, z]) => [-x, y, z]);
  for (let j = 0; j < 6; j++) { s.quad(port[j], port[j + 1], stern[j + 1], stern[j], wood(.6)); const inside = p => [p[0] * .97, p[1], p[2] + .04]; s.quad(...[stern[j], stern[j + 1], port[j + 1], port[j]].map(inside), wood(.4, .8)); }
  s.beam([0, -.06, -LONG / 2], [0, -.05, LONG * .32], .07, .13, wood(.4));
  s.beam([0, -.05, LONG * .32], [0, .42, LONG / 2], .07, .12, wood(.4));
  s.beam([0, .4, LONG / 2 + .01], [0, 1.2, LONG / 2 + .06], .1, .09, wood(.6));
  // Silt has gathered inside.
  for (let i = 3; i < N; i++) { const [a, b] = [i / N, (i + 1) / N], y = t => keel(t) + .17 + .03 * sin(t * 23), w = t => wide(t) * .62; s.quad([w(a), y(a), (.5 - a) * LONG], [-w(a), y(a), (.5 - a) * LONG], [-w(b), y(b), (.5 - b) * LONG], [w(b), y(b), (.5 - b) * LONG], MUD.map(c => c * (.85 + .3 * random(i, 3)))); }
  return s;
}

function trunk(long, thick, branches) {
  const s = new Solid(), rows = 9, sides = 7, ring = r => { const t = r / rows, wide = thick * (1 - .75 * t) * (r ? 1 : 1.5); return Array.from({length: sides + 1}, (_, k) => { const a = k / sides * PI * 2; return [cos(a) * wide + .05 * sin(t * 5), sin(a) * wide + .03 * sin(t * 7), (t - .5) * long]; }); };
  const bark = k => WOOD.map((c, i) => lerp(c, GREEN[i], random(k, 21)) * (.42 + .4 * random(k, 23)));
  for (let r = 0; r < rows; r++) { const a = ring(r), b = ring(r + 1); for (let k = 0; k < sides; k++) s.quad(a[k], a[k + 1], b[k + 1], b[k], bark(r * 9 + k)); }
  for (let k = 0; k < branches; k++) {
    const t = .25 + .72 * k / branches, a = k * 2.4, out = (.35 + .9 * random(k, 31)) * (1.15 - t), z = (t - .5) * long, tip = [cos(a) * out, sin(a) * out * .8 + .1, z + out * .5];
    s.beam([0, 0, z], tip, .035, .035, bark(k + 90));
    if (out > .5) for (const m of [-1, 1]) s.beam(tip.map((c, i) => [0, 0, z][i] + (c - [0, 0, z][i]) * .6), [tip[0] + m * .22, tip[1] + .06, tip[2] + .22], .017, .017, bark(k + 120));
  }
  // The roots.
  for (let k = 0; k < 7; k++) { const a = k * .9; s.beam([0, 0, -long / 2 + .1], [cos(a) * thick * 3.4, sin(a) * thick * 3.4, -long / 2 - .25 * random(k, 41)], .07, .07, bark(k + 60)); }
  return s.done();
}

export function createSunken(scene, terrain, uniforms) {
  const shift = {value: new T.Vector3()}, origin = new T.Vector3(), hull = {value: new T.Vector3()}, place = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  let lying = [];        // both ends of every tree
  let logs = null, wreck = null, lake = null, grown = -1;

  function strew(l) {
    logs ??= [trunk(7.5, .17, 16), trunk(4.2, .11, 11)].map(first => {
      const g = new T.InstancedBufferGeometry();
      for (const name in first.attributes) g.setAttribute(name, first.attributes[name]);
      g.setAttribute('own', first.attributes.position);
      const mesh = new T.Mesh(g, old(solidMaterial(uniforms, shift, {pixel: {value: 0}, least: {value: 0}})));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    origin.set(l.i * terrain.meta.cell, l.level, -l.j * terrain.meta.cell);
    const cell = terrain.meta.cell, many = min(110, l.w * l.h * cell * cell / 1e4 * 9 * l.wood);
    lying = [];
    logs.forEach((mesh, m) => {
      const spot = [], ahead = [], long = m ? 4.2 : 7.5;
      for (let k = 0; k < many * 2; k++) {
        const x = (l.i + random(k * 3 + m, l.i) * l.w) * cell, n = (l.j + random(k * 5 + 1, l.j + m) * l.h) * cell, deep = terrain.level(x, n) - terrain.height(x, n);
        if (terrain.lake(x, n) !== l || deep < 1 || random(k, 77) > Math.exp(-deep / 24)) continue;
        // They slid down and mostly point that way.
        const a = atan2(terrain.height(x - 6, n) - terrain.height(x + 6, n), terrain.height(x, n - 6) - terrain.height(x, n + 6)) + (random(k, 51) - .5) * 2.2, dx = sin(a) * long / 2, dn = cos(a) * long / 2;
        const from = terrain.height(x - dx, n - dn), to = terrain.height(x + dx, n + dn);
        if (max(from, to) > l.level - .5) continue;
        spot.push(x - origin.x, max((from + to) / 2, terrain.height(x, n)) + .06 - l.level, -n - origin.z);
        ahead.push(dx * 2, to - from, -dn * 2);
        const y = max((from + to) / 2, terrain.height(x, n)) + .06;
        lying.push([new T.Vector3(x - dx, y - (to - from) / 2, dn - n), new T.Vector3(x + dx, y + (to - from) / 2, -n - dn)]);
      }
      mesh.geometry.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spot), 3));
      mesh.geometry.setAttribute('ahead', new T.InstancedBufferAttribute(new Float32Array(ahead), 3));
      mesh.geometry.instanceCount = spot.length / 3;
    });
  }
  function founder() {
    const {x, y: n} = WRECK, h = terrain.height, e = 2.2, tilt = new T.Vector3(h(x - e, n) - h(x + e, n), 2 * e, h(x, n + e) - h(x, n - e)).normalize();
    // Along the slope, leaning towards the deep, her keel in the silt.
    const turn = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(up, tilt).multiply(new T.Quaternion().setFromEuler(new T.Euler(.03, 1.15, .2, 'YXZ'))));
    if (!wreck) {
      wreck = new T.Mesh(new T.BufferGeometry(), old(solidMaterial(uniforms, hull)));
      wreck.material.side = T.DoubleSide;
      wreck.frustumCulled = false;
      wreck.shape = boat().done();
      wreck.shape.setAttribute('own', wreck.shape.attributes.position.clone());
      scene.add(wreck);
    }
    wreck.geometry.dispose();
    wreck.geometry = wreck.shape.clone().applyMatrix4(turn);
    wreck.axis = new T.Vector3(0, 0, 1).transformDirection(turn);
    place.set(x, h(x, n) - .1, -n);
  }

  return {
    // here: the lake close by, if any.
    update(eye, here) {
      if (here && (here !== lake || grown !== terrain.grown)) {
        lake = here;
        grown = terrain.grown;
        if (here.wood > .08) strew(here);
        if (here.n === 'Morskie Oko') founder();
      }
      for (const m of logs || []) m.visible = Boolean(here) && here.wood > .08;
      if (wreck) wreck.visible = here?.n === 'Morskie Oko';
      shift.value.copy(origin).sub(eye);
      hull.value.copy(place).sub(eye);
    },
    // What the ray meets: the boat, a tree or nothing.
    pick({ray}) {
      const boat = place.clone().setY(place.y + .45);
      if (wreck?.visible && ray.origin.distanceTo(boat) < 30 && ray.distanceSqToSegment(boat.clone().addScaledVector(wreck.axis, -2.6), boat.clone().addScaledVector(wreck.axis, 2.6)) < .9) return WRECK;
      return logs?.[0].visible && lying.some(([a, b]) => ray.origin.distanceTo(a) < 25 && ray.distanceSqToSegment(a, b) < .16) ? TRUNK : null;
    },
    // Swim around the boat, not through its planks.
    push(p, gap, y) {
      if (!wreck?.visible || y > place.y + 1.5 || hypot(p.x - place.x, p.n + place.z) > 5) return p;
      const a = wreck.axis, t = max(-2.6, min(2.6, (p.x - place.x) * a.x - (p.n + place.z) * a.z)), x = place.x + a.x * t, n = -place.z - a.z * t, dx = p.x - x, dn = p.n - n, d = hypot(dx, dn) || .01, r = .95 + gap;
      if (d < r) { p.x = x + dx / d * r; p.n = n + dn / d * r; }
      return p;
    }
  };
}
