// The hiker can make camp: a fire, a tent and a head torch.
import * as T from 'three';
import {LIGHT, AIR, PROJECT} from './shading.js';
import {Solid, solidMaterial} from './solid.js';
import {INSIDE} from './caves.js';
import {luggage} from './hiker.js';

const {sin, cos, PI, hypot, max, min, abs} = Math, TAU = PI * 2;
const BARK = [.085, .058, .038], CUT = [.34, .23, .12], ASH = [.12, .115, .11], STONE = [.2, .195, .185], CLOTH = [.62, .2, .025], PANEL = [.3, .1, .02], DOOR = [.16, .12, .07], POLE = [.25, .26, .27];
const ROOM = {fire: .75, tent: 1.75};

const glowing = {transparent: true, depthWrite: false, blending: T.AdditiveBlending};
const flameVertex = `${PROJECT} attribute vec3 card; uniform vec3 at; uniform float heat; varying vec3 vCard, vWorld;
  void main(){
    // Three sheets that turn towards the camera.
    vec3 to = at - cameraPosition; vec2 side = normalize(vec2(-to.z, to.x));
    float turn = card.z * 1.05, c = cos(turn), s = sin(turn); side = mat2(c, s, -s, c) * side;
    vec3 p = at + vec3(side.x, 0., side.y) * card.x * .52 + vec3(0., card.y * 1.35 * heat - .02, 0.);
    vCard = card; vWorld = p; gl_Position = project(p);
  }`;
const flameFragment = `uniform sampler2D grain; uniform float time, heat, wind; varying vec3 vCard, vWorld;
  void main(){
    float y = vCard.y, x = vCard.x + (texture2D(grain, vec2(time * .11 + vCard.z * .37, y * .1 - time * .45)).r - .5) * 1.5 * y + wind * .12 * y * y;
    float tongues = texture2D(grain, vec2(x * .13 + vCard.z * .31, y * .13 - time * .62)).r * .65 + texture2D(grain, vec2(x * .3 - vCard.z * .17, y * .24 - time * 1.05)).b * .5;
    float shape = (1. - abs(x) / mix(.72, .18, y)) * smoothstep(0., .08, y) * (1.12 - y) - smoothstep(.72, 1., y) * .9, f = shape * 1.35 + (tongues - .62) * (.7 + 1.3 * y);
    float body = smoothstep(.12, .5, f), core = smoothstep(.45, 1.05, f);
    vec3 c = mix(vec3(.9, .13, .01), mix(vec3(1., .42, .05), vec3(1., .82, .42), core), smoothstep(.15, .6, f));
    gl_FragColor = vec4(c * body * heat * .85, 1.);
    #include <colorspace_fragment>
  }`;
const sparkVertex = `${PROJECT} attribute vec4 seed; uniform vec3 at; uniform float time, wind, heat, pixels; varying float vGlow;
  void main(){
    float k = fract(time * (.22 + .3 * seed.x) + seed.y), a = seed.z * 6.283 + time * (seed.w - .5) * 2.;
    vec3 p = at + vec3(cos(a) * (.1 + .5 * k * seed.w) + wind * .7 * k * k, .25 + k * (1.6 + 2.6 * seed.x), sin(a) * (.1 + .5 * k * seed.w));
    vGlow = heat * (1. - k) * step(.45, fract(seed.w * 9.7 + floor(time * (.22 + .3 * seed.x) + seed.y) * .618));
    gl_Position = project(p); gl_PointSize = clamp(pixels * .022 / gl_Position.w, 1.2, 9.);
  }`;
const sparkFragment = `varying float vGlow; void main(){ gl_FragColor = vec4(vec3(1., .5, .14) * vGlow * smoothstep(.5, .1, length(gl_PointCoord - .5)), 1.); }`;
const smokeVertex = `${PROJECT} attribute vec4 seed; uniform vec3 at; uniform float time, wind, heat, pixels; varying float vFade; varying vec3 vWorld;
  void main(){
    float k = fract(time * .075 + seed.x), a = seed.z * 6.283;
    vWorld = at + vec3(cos(a + k * 2.) * .5 * k + wind * 1.9 * k * k, 1. + 6.5 * k, sin(a + k * 2.) * .5 * k);
    vFade = sin(PI_ * k) * heat; gl_Position = project(vWorld); gl_PointSize = min(pixels * (.35 + 2.4 * k) / gl_Position.w, 500.);
  }`.replace('PI_', '3.1416');
const smokeFragment = `${LIGHT} ${AIR} varying float vFade; varying vec3 vWorld;
  void main(){
    float a = smoothstep(.5, .05, length(gl_PointCoord - .5)) * vFade * .085 * (.4 + 1.2 * texture2D(grain, gl_PointCoord * .25 + time * .03).r);
    gl_FragColor = vec4(air(vec3(.3, .29, .28) * (sunColor * .4 + ambient()), vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor.a = a;
  }`;

// at: where it burns; heat: 0-1.
export function flames(uniforms, at, heat) {
  const card = [], cards = new T.BufferGeometry();
  for (const z of [-1, 0, 1]) card.push(-1, 0, z, 1, 0, z, 1, 1, z, -1, 0, z, 1, 1, z, -1, 1, z);
  cards.setAttribute('card', new T.Float32BufferAttribute(card, 3));
  cards.setAttribute('position', new T.Float32BufferAttribute(card, 3));
  return new T.Mesh(cards, new T.ShaderMaterial({uniforms: {...uniforms, at, heat}, vertexShader: flameVertex, fragmentShader: flameFragment, side: T.DoubleSide, ...glowing}));
}

function fireplace() {
  const s = new Solid(), ball = new T.IcosahedronGeometry(1, 1).attributes.position;
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * TAU + sin(k * 7) * .1, wide = .11 + .03 * sin(k * 5.1), tall = .085 + .025 * sin(k * 3.3), tone = STONE.map(c => c * (.8 + .3 * sin(k * 2.7) ** 2));
    // A pebble with dents of its own.
    const corners = Array.from({length: ball.count}, (_, i) => {
      const x = ball.getX(i), y = ball.getY(i), z = ball.getZ(i), dent = 1 + .13 * sin(x * 4 + k * 3) * cos(z * 5 + k) + .08 * sin(y * 6 + k * 2);
      return [sin(a) * .5 + (x * cos(a) * wide + z * sin(a) * .085) * dent, .045 + y * tall * dent, cos(a) * .5 + (z * cos(a) * .085 - x * sin(a) * wide) * dent];
    });
    for (let i = 0; i < corners.length; i += 3) s.quad(corners[i], corners[i + 1], corners[i + 2], corners[i + 2], tone);
  }
  // Ash, and logs leaning together.
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, b = a + TAU / 12; s.quad([sin(a) * .47, .02, cos(a) * .47], [sin(b) * .47, .02, cos(b) * .47], [0, .045, 0], [0, .045, 0], ASH); }
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU + .3, foot = [sin(a) * .34, .05, cos(a) * .34], tip = [sin(a + .5) * -.05, .36 + .06 * sin(k * 4), cos(a + .5) * -.05];
    s.beam(foot, tip, .075, .075, BARK);
    s.beam(foot.map((v, i) => v - (tip[i] - v) * .012), foot, .06, .06, CUT);
  }
  return s.done();
}

// Two sloping walls that meet at a ridge between two poles, closed by a triangle at each end.
function tentShape() {
  const LONG = 1.2, WIDE = .92, TALL = 1.18, M = 8, position = [], tint = [], index = [], s = new Solid(), sides = new Solid();
  // rows of points from the ground to the ridge
  const sheet = (columns, at, colour, turned) => {
    const first = position.length / 3, N = columns.length;
    for (let r = 0; r <= M; r++) for (const c of columns) {
      const p = at(c, r / M);
      position.push(...p);
      // A lantern inside shines through the cloth, most where it hangs.
      tint.push(...colour(c, r / M), .035 + .2 * Math.exp(-(p[2] ** 2) * 1.6 - ((p[1] - .5) ** 2) * 4));
    }
    for (let r = 1; r <= M; r++) for (let k = 1; k < N; k++) {
      const q = first + r * N + k, face = [q - N - 1, q - N, q, q - N - 1, q, q - 1];
      index.push(...(turned ? face : face.reverse()));
    }
  };
  // The cloth hangs a little between the poles and the pegs.
  const ridge = u => TALL - .035 * (1 - u * u), along = Array.from({length: 13}, (_, k) => k / 6 - 1);
  for (const e of [-1, 1]) {
    sheet(along, (u, v) => [e * (WIDE * (1 - v) - .06 * sin(PI * v) * (1 - .5 * u * u)), v * ridge(u), u * LONG], (u, v) => v < .1 ? PANEL : CLOTH, e < 0);
    // The door in front hangs in two halves, with a gap between them.
    const door = e > 0 ? [-1, -.62, -.6, -.07, -.05, .05, .07, .6, .62, 1] : [-1, -.5, 0, .5, 1];
    sheet(door, (c, v) => [c * WIDE * (1 - v), v * TALL, e * (LONG + .05 * sin(PI * v) * (1 - c * c))], c => e < 0 ? PANEL : abs(c) < .055 ? [.02, .018, .016] : abs(c) < .61 ? DOOR : PANEL, e < 0);
    s.beam([0, -.05, e * (LONG + .03)], [0, TALL + .07, e * (LONG + .03)], .028, .028, POLE);
    // Guy lines and pegs: one from each end of the ridge, two along each wall.
    const lines = [[[0, TALL, e * LONG], [0, .02, e * (LONG + 1.05)]], ...[-.55, .55].map(u => [[e * WIDE * .5, TALL * .48, u * LONG], [e * (WIDE + .5), .02, u * LONG * 1.25]])];
    for (const [from, to] of lines) {
      const o = from[0] ? sides : s;
      o.beam(from, to, .012, .012, [.6, .58, .5]);
      o.beam([to[0], .06, to[2]], [to[0] * 1.03, -.12, to[2] * 1.03], .02, .02, POLE);
    }
  }
  s.beam([0, TALL + .005, -LONG], [0, TALL + .005, LONG], .02, .012, PANEL);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('tint', new T.Float32BufferAttribute(tint, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return [g, s.done(), sides.done()];
}

// What shows when one looks into the tent: a groundsheet, the mat that was rolled up under the rucksack, a lantern under the ridge.
const BED = -.27;       // where the mat lies across the tent
function bedding() {
  const s = new Solid(), box = (x, z, wide, long, low, high, tint) => s.beam([x, (low + high) / 2, z - long / 2], [x, (low + high) / 2, z + long / 2], wide, high - low, tint);
  box(0, 0, 1.78, 2.36, 0, .07, [.055, .07, .075]);
  for (let k = 0; k < 46; k++) box(BED, (k - 22.5) * .04, .56, .04, .07, k % 2 ? .09 : .085, k % 2 ? [.47, .265, .043] : [.42, .235, .037]);
  s.beam([0, 1.13, 0], [0, 1.02, 0], .008, .008, POLE);
  s.beam([0, 1.02, 0], [0, .995, 0], .075, .075, POLE);
  s.beam([0, .995, 0], [0, .91, 0], .06, .06, [.75, .62, .4], .9);
  s.beam([0, .91, 0], [0, .895, 0], .075, .075, POLE);
  return s.done();
}
// The rucksack lies beside the mat, the boots stand by the door.
function belongings() {
  const [pack, boots] = luggage(), turn = new T.Matrix4();
  pack.applyMatrix4(turn.makeRotationX(PI / 2).multiply(new T.Matrix4().makeRotationZ(.12)).setPosition(.34, -.06, -1.72));
  boots.applyMatrix4(turn.makeRotationY(PI + .15).setPosition(.5, .07, .9));
  for (const g of [pack, boots]) {
    const {tint, position} = g.attributes;
    for (const name of ['fur', 'skinIndex', 'skinWeight']) g.deleteAttribute(name);
    g.setAttribute('tint', new T.Float32BufferAttribute(Float32Array.from({length: position.count * 4}, (_, i) => i % 4 < 3 ? tint.array[(i >> 2) * 3 + i % 4] : 0), 4));
  }
  return [pack, boots];
}

// open(x, n): metres to the nearest stream or path.
// A stick with a sausage: the tip at the origin, the stick running back along -z.
const RAW = [.4, .17, .13], ROAST = [.27, .085, .025], BURNT = [.022, .017, .014];
function skewer() {
  const s = new Solid(), rings = 9, sides = 9, at = (r, k) => {
    const t = r / rings, a = k / sides * TAU, wide = .0215 * Math.sqrt(max(0, 1 - (2 * t - 1) ** 6)) * (1 - .1 * (r % 3 === 1 ? 1 : 0));
    return [cos(a) * wide, sin(a) * wide + .012 * sin(PI * t) - .006, .015 - t * .19];
  };
  for (let r = 0; r < rings; r++) for (let k = 0; k < sides; k++) s.quad(at(r, k), at(r + 1, k), at(r + 1, k + 1), at(r, k + 1), RAW);
  const meat = s.position.length / 3;
  s.beam([0, 0, .035], [.004, -.004, -.8], .009, .009, CUT);
  s.beam([.004, -.004, -.8], [-.004, .004, -1.62], .013, .013, BARK);
  const first = s.done(), g = new T.InstancedBufferGeometry();
  for (const name in first.attributes) g.setAttribute(name, first.attributes[name]);
  g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(3), 3));
  g.setAttribute('ahead', new T.InstancedBufferAttribute(new Float32Array([0, 0, 1]), 3));
  g.instanceCount = 1;
  return {g, meat};
}

export function createCamp(scene, terrain, flora, buildings, uniforms, hiker, open) {
  const {fire, lamp, beam, camp, sunColor, within} = uniforms, up = new T.Vector3(0, 1, 0), pixels = {value: 900}, at = {value: new T.Vector3()}, heat = {value: 0};
  const shifts = {fire: {value: new T.Vector3()}, tent: {value: new T.Vector3()}}, places = {fire: null, tent: null}, objects = {fire: [], tent: []}, bed = [];
  const lean = new T.Quaternion(), dim = {value: new T.Color()};      // of the tent; the sun through its cloth
  let cloth = null, ropes = null, torch = false, head = null, burning = 0, bright = 0, roast = null, done = 0, held = 0;

  function hold(kind, mesh, order) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    if (order) mesh.renderOrder = order;
    scene.add(mesh);
    objects[kind].push(mesh);
  }
  // Built when first asked for.
  const make = {
    fire() {
      const own = {...uniforms, at, heat, pixels};
      const points = n => { const g = new T.BufferGeometry(), seed = Float32Array.from({length: n * 4}, Math.random); g.setAttribute('seed', new T.BufferAttribute(seed, 4)); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
      hold('fire', new T.Mesh(fireplace(), solidMaterial(uniforms, shifts.fire)));
      hold('fire', new T.Points(points(14), new T.ShaderMaterial({uniforms: own, vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false})), 6);
      hold('fire', flames(uniforms, at, heat), 7);
      hold('fire', new T.Points(points(46), new T.ShaderMaterial({uniforms: own, vertexShader: sparkVertex, fragmentShader: sparkFragment, ...glowing})), 8);
    },
    tent() {
      const [shape, frame, sides] = tentShape();
      cloth = new T.Mesh(shape, solidMaterial({...uniforms, indoors: within}, shifts.tent));
      cloth.material.side = T.DoubleSide;
      hold('tent', cloth);
      hold('tent', new T.Mesh(frame, solidMaterial(uniforms, shifts.tent)));
      ropes = new T.Mesh(sides, solidMaterial(uniforms, shifts.tent));
      hold('tent', ropes);
    }
  };
  // Bake the slope and the turn into the shape: the shader only moves it.
  function bake(kind, q) {
    for (const m of objects[kind]) if (m.isMesh && m.geometry.attributes.tint) {
      const g = m.geometry, first = g.userData.first ??= [g.attributes.position.clone(), g.attributes.normal.clone()], turn = new T.Matrix4().makeRotationFromQuaternion(q);
      g.setAttribute('position', first[0].clone().applyMatrix4(turn));
      g.setAttribute('normal', first[1].clone().applyMatrix4(turn));
    }
  }
  function band() {
    const s = new Solid(), g = [];
    s.beam([-.024, 0, 0], [.024, 0, 0], .03, .034, [.06, .065, .07]);
    s.beam([0, 0, .012], [0, 0, .024], .022, .022, [1.6, 1.55, 1.4]);
    for (let k = 0; k < 16; k++) { const p = a => [sin(a) * .082, .012 - .012 * cos(a), -.1 + cos(a) * .1]; s.beam(p(k / 16 * TAU), p((k + 1) / 16 * TAU), .004, .02, [.5, .1, .05]); }
    const mesh = new T.Mesh(s.done(), new T.MeshBasicMaterial({vertexColors: false}));
    mesh.geometry.setAttribute('color', new T.Float32BufferAttribute(mesh.geometry.attributes.tint.array.filter((_, i) => i % 4 < 3), 3));
    mesh.material.vertexColors = true;
    mesh.position.set(0, .135, .118);
    mesh.layers.enable(INSIDE);
    hiker.joints.head.add(mesh);
    return mesh;
  }

  // The most level free spot in front of the hiker, or farther and farther around, on ground that may be a little steeper; or null.
  function spot(kind, body, heading) {
    const r = ROOM[kind], far = kind === 'fire' ? 2.9 : 5;
    let best = null;
    for (let i = 0; i < 200 && !(best && i % 40 === 0); i++) {
      const k = i % 40, ring = (i - k) / 40, a = heading + (k % 2 ? 1 : -1) * (k >> 1) * .16 + (kind === 'tent' ? .62 : -.42), d = far + ring * 2.4 + (k % 5) * .35, x = body.x + sin(a) * d, n = -body.z + cos(a) * d, y = terrain.height(x, n);
      const slope = hypot(terrain.height(x + r, n) - terrain.height(x - r, n), terrain.height(x, n + r) - terrain.height(x, n - r)) / 2 / r;
      let bad = slope * 5 + k * .02 + abs(y - body.y) * .3;
      const p = flora.push({x, n}, r, true, y), h = buildings.push({x, n}, r + .3);
      if (p.x !== x || h.x !== x || terrain.top(x, n) > y || terrain.deck(x, n) > y || open(x, n) < r + .3 || terrain.water(x, n) > y || slope > (kind === 'fire' ? .5 : .32) + ring * .05 || abs(y - body.y) > 5) continue;
      const other = places[kind === 'fire' ? 'tent' : 'fire'];
      if (other && hypot(x - other.x, n - other.n) < 3.1) continue;
      for (let q = 0; q < 6; q++) bad += max(0, flora.solid(x + sin(q) * r * .7, n + cos(q) * r * .7) - terrain.height(x + sin(q) * r * .7, n + cos(q) * r * .7) - .05) * 3;
      if (!best || bad < best.bad) best = {bad, x, n, y};
    }
    return best;
  }

  return {
    places,
    get torch() { return torch; },
    // How loud the fire is at (x, n), 0-1.
    near(x, n) { return places.fire ? burning / (1 + (hypot(x - places.fire.x, n - places.fire.n) / 5) ** 2) : 0; },
    // Is a sausage over the fire, and how brown it is: 1 is just right.
    get roasting() { return Boolean(roast?.on); },
    get done() { return done; },
    // Close enough to a fire that burns well.
    warm: (x, n) => Boolean(places.fire) && burning > .5 && hypot(x - places.fire.x, n - places.fire.n) < 4,
    roast(state) {
      if (roast?.on) { roast.on = false; state.errand = null; return false; }
      if (!roast) {
        const {g, meat} = skewer(), shift = {value: new T.Vector3()}, mesh = new T.Mesh(g, solidMaterial(uniforms, shift, {pixel: {value: 0}, least: {value: 0}}));
        mesh.frustumCulled = false;
        scene.add(mesh);
        roast = {mesh, meat, shift, hand: new T.Vector4()};
      }
      roast.on = true;
      done = 0;
      state.errand = {x: places.fire.x, n: places.fire.n, near: 1.5, time: 0};
      return true;
    },
    // Returns whether it is there now; undefined when there is no room for it.
    toggle(kind, body, heading) {
      if (kind === 'torch') { head ??= band(); return torch = !torch; }
      if (places[kind]) { places[kind] = null; return false; }
      const p = spot(kind, body, heading);
      if (!p) return undefined;
      if (!objects[kind].length) make[kind]();
      places[kind] = p;
      const turn = kind === 'tent' ? Math.atan2(body.x - p.x, body.z + p.n) + .5 : 0, e = ROOM[kind] * .7;
      const tilt = new T.Vector3(terrain.height(p.x - e, p.n) - terrain.height(p.x + e, p.n), 2 * e, terrain.height(p.x, p.n + e) - terrain.height(p.x, p.n - e)).normalize();
      const q = new T.Quaternion().setFromUnitVectors(up, tilt).multiply(new T.Quaternion().setFromAxisAngle(up, turn));
      if (kind === 'tent') { lean.copy(q); p.turn = turn; }
      bake(kind, q);
      return true;
    },
    // Close enough to creep into the tent: how far it is, or null.
    entrance(x, n) { const p = places.tent, d = p ? hypot(x - p.x, n - p.n) : 9; return d < 3 ? d : null; },
    // How one lies in the tent, from where to look at it, and where one stands after getting up.
    lie() {
      if (!bed.length) {
        const own = {...uniforms, indoors: within, sunColor: dim, snowLine: {value: 1e5}};
        for (const g of [bedding(), ...belongings()]) { const m = new T.Mesh(g, solidMaterial(own, shifts.tent)); hold('tent', m); bed.push(m); }
        bake('tent', lean);
      }
      const p = places.tent, at = (x, y, z) => new T.Vector3(x, y, z).applyQuaternion(lean).add(new T.Vector3(p.x, p.y + .01, -p.n)), out = at(.5, 0, 2);
      return {feet: at(BED, .225, .9), middle: at(BED, .05, 0), turn: lean.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -PI / 2)), yaw: PI - p.turn - 2.1, out: [out.x, -out.z, PI - p.turn]};
    },
    // Keep whoever walks out of the fire and the tent.
    push(p, gap) {
      for (const kind of ['fire', 'tent']) {
        const o = places[kind];
        if (!o) continue;
        const dx = p.x - o.x, dn = p.n - o.n, d = hypot(dx, dn) || .01, r = (kind === 'fire' ? .55 : 1.25) + gap;
        if (d < r) { p.x = o.x + dx / d * r; p.n = o.n + dn / d * r; }
      }
      return p;
    },
    // After the camera has been placed.
    update(dt, time, camera, size, state) {
      camera.updateMatrixWorld();
      const e = camera.position, half = Math.tan(camera.fov * PI / 360);
      uniforms.sight.value.set(half * camera.aspect, half, size.x, size.y);
      pixels.value = size.y / 2 / half;
      for (const [i, kind] of ['fire', 'tent'].entries()) {
        const p = places[kind], away = p ? hypot(p.x - e.x, p.n + e.z) : Infinity;
        if (away > 1500) places[kind] = null;
        for (const m of objects[kind]) m.visible = Boolean(places[kind]) && (Boolean(state.asleep) || !bed.includes(m));
        camp.value[i].set(p?.x || 0, 0, -(p?.n || 0), p ? ROOM[kind] : 0);
        if (p) shifts[kind].value.set(p.x - e.x, p.y + .01 - e.y, -p.n - e.z);
      }
      // Close to a sleeper one looks through the near side of the tent.
      if (cloth) {
        const side = state.asleep && e.distanceTo(state.body) < 14 ? T.BackSide : T.DoubleSide;
        if (cloth.material.side !== side) { cloth.material.side = side; cloth.material.needsUpdate = true; }
        ropes.visible &&= side !== T.BackSide;
        dim.value.copy(sunColor.value).multiplyScalar(.35);
      }
      const p = places.fire;
      burning = p ? min(1, burning + dt * .45) : 0;
      heat.value = burning * burning * (3 - 2 * burning) * (uniforms.rain.value > .3 ? .7 : 1);
      if (p) {
        at.value.set(p.x, p.y + .06, -p.n);
        const flicker = .82 + .1 * sin(time * 11) + .07 * sin(time * 17.3 + 1) + .06 * sin(time * 29.7);
        fire.value.set(p.x + .05 * sin(time * 9), p.y + .75, -p.n + .05 * cos(time * 7), 0).setW(1);
        fire.value.applyMatrix4(camera.matrixWorldInverse).setW(2.6 * heat.value * flicker);
      } else fire.value.set(0, 0, 0, 0);
      // Whoever gets up, or lets the fire go, takes the sausage away.
      if (roast) {
        if (roast.on && (!p || !state.errand || state.mode !== 'hiker')) { roast.on = false; if (!p) state.errand = null; }
        held += ((roast.on && state.errand.sat ? 1 : 0) - held) * min(1, dt * (roast.on ? 1.6 : 6));
        roast.mesh.visible = held > .03 && Boolean(p) && state.mode === 'hiker';
        if (roast.mesh.visible) state.hold = roast.hand; else if (state.hold === roast.hand) state.hold = null;
        if (roast.mesh.visible) {
          const b = state.body, dx = p.x - b.x, dz = -p.n - b.z, d = hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, low = state.seated ? 1 : 0, sway = .012 * sin(time * 1.3);
          // From the hand beside the knee to the edge of the flames.
          roast.hand.set(b.x + fx * (.02 + .38 * (1 - low)) - fz * .2, b.y + .56 + .55 * (1 - low), b.z + fz * (.02 + .38 * (1 - low)) + fx * .2, held);
          const from = hiker.joints.handR.getWorldPosition(new T.Vector3()), tip = new T.Vector3(p.x - fx * .1, p.y + .66 + sway, -p.n - fz * .1), way = tip.clone().sub(from);
          tip.copy(from).addScaledVector(way, min(1, 1.45 / way.length()));
          roast.shift.value.copy(tip).sub(e);
          roast.mesh.geometry.attributes.ahead.array.set(way.normalize().toArray());
          roast.mesh.geometry.attributes.ahead.needsUpdate = true;
          if (roast.on && held > .8) done += dt / 32 * heat.value;
          const tint = roast.mesh.geometry.attributes.tint;
          for (let k = 0; k < roast.meat; k++) {
            // Not every side is done at once, and the cuts brown first.
            const own = done * (.8 + .45 * sin(k * .37) ** 2), a = min(1, own), c = max(0, min(1, own - 1.35));
            for (let m = 0; m < 3; m++) tint.array[k * 4 + m] = (RAW[m] + (ROAST[m] - RAW[m]) * a) * (1 - c) + BURNT[m] * c;
          }
          tint.needsUpdate = true;
        }
      }
      const worn = state.mode === 'hiker';
      bright += ((torch && (worn || state.inside) ? 1 : 0) - bright) * min(1, dt * 9);
      if (head) head.visible = torch;
      if (bright > .01) {
        // It shines where the head is turned, a little downwards, wherever the camera looks; without a hiker, where one looks.
        const from = worn ? hiker.joints.head.getWorldPosition(new T.Vector3()) : camera.position, ahead = worn ? hiker.joints.head.getWorldDirection(beam.value) : camera.getWorldDirection(beam.value);
        lamp.value.set(from.x + ahead.x * .12, from.y + .12, from.z + ahead.z * .12, 1).applyMatrix4(camera.matrixWorldInverse).setW(2.6 * bright);
        ahead.y -= .1;
        ahead.normalize().transformDirection(camera.matrixWorldInverse);
      } else lamp.value.set(0, 0, 0, 0);
    }
  };
}
