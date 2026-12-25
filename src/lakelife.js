// Under the surface of the lakes: the colour of the water, fish and newts, specks of plankton, air bubbles.
import * as T from 'three';
import {LIGHT, AIR, PROJECT} from './shading.js';
import {createSunken} from './sunken.js';

const {sin, cos, PI, max, min, hypot, atan2, exp, random: chance} = Math, {lerp, clamp} = T.MathUtils;

// Clear lakes let blue light through, those with more life in them green, forest ponds brown.
// clear: how deep a white disc can be seen; depth: of the eye.
const TINT = [[2, [.42, .52, 1.15]], [4, [.42, .17, .28]], [12, [.36, .06, .076]], [19, [.35, .058, .04]]];
export function sunkIn({inLake, drink}, level, clear, depth) {
  let k = 1;
  while (k < TINT.length - 1 && TINT[k][0] < clear) k++;
  const [a, from] = TINT[k - 1], [b, to] = TINT[k], t = clamp((clear - a) / (b - a), 0, 1), d = from.map((v, i) => lerp(v, to[i], t));
  drink.value.set(...d);
  const cloudy = 1 / clear;
  // The eye gets used to the dusk, though not to all of it.
  inLake.value.set(level, cloudy, min(60, 1.25 * exp((min(...d) * 1.15 + cloudy * .12) * max(0, depth - 2) * .92)), clear);
}

// What lives there; latin: also the name of the article with its photograph (see plants() in pipeline/fetch_wiki.py).
export const LIFE = {
  brown: {n: 'Pstrąg potokowy', latin: 'Salmo trutta', d: 'Czerwone plamki w jasnych obwódkach. Morskie Oko i Popradzki Staw to jedyne duże stawy Tatr, w których pstrągi żyły, zanim człowiek zaczął zarybiać inne.'},
  brook: {n: 'Pstrąg źródlany', latin: 'Salvelinus fontinalis', d: 'Przybysz z Ameryki Północnej, wpuszczony do stawów, w których ryb nigdy nie było. Wyjadł w nich część drobnych skorupiaków. Płetwy ma obrzeżone na biało.'},
  newt: {n: 'Traszka górska', latin: 'Ichthyosaura alpestris', d: 'Wiosną i latem żyje w płytkich, niżej położonych stawach, resztę roku spędza na lądzie. Brzuch ma jednolicie pomarańczowy.'},
  crowfoot: {n: 'Włosienicznik skąpopręcikowy', latin: 'Ranunculus trichophyllus', d: 'Jaskier, który żyje pod wodą. W Małym Stawie Polskim porasta większość dna, w Przednim trzyma się płytszego pasa przy brzegu.'},
  pondweed: {n: 'Rdestnica szczecinolistna', latin: 'Potamogeton friesii', d: 'Roślina jezior nizinnych, znaleziona także w Morskim Oku. Nurkowie co roku sprawdzają, czy się rozrasta, bo może to świadczyć o wpływie ludzi na staw.'},
  stonewort: {n: 'Ramienice', latin: 'Characeae', d: 'Glony podobne do małych skrzypów. Rosną głębiej niż inne rośliny, w Przednim Stawie Polskim do około 11 metrów.'},
  burreed: {n: 'Jeżogłówka pokrewna', latin: 'Sparganium angustifolium', d: 'Jej długie, wąskie liście kładą się na powierzchni wody. W Tatrach rośnie tylko w kilku stawach po słowackiej stronie.'}
};

// ---- shapes: nose at z = .5, tail at z = -.5 ----
// rows: place along the body 0-1, half its height, half its width, height of its middle.
const TROUT = [[0, .01, .008, -.012], [.03, .032, .024, -.008], [.1, .061, .044, 0], [.2, .088, .057, 0], [.35, .106, .062, 0], [.5, .099, .055, 0], [.65, .077, .039, .002], [.78, .052, .022, .004], [.86, .043, .013, .004], [.9, .045, .007, .004]];
const NEWT = [[0, .012, .022, 0], [.03, .026, .04, 0], [.09, .034, .05, .004], [.14, .03, .036, 0], [.2, .042, .046, 0], [.34, .048, .052, 0], [.46, .042, .042, 0], [.54, .046, .02, .004], [.7, .052, .01, .006], [.86, .036, .006, .004], [1, .004, .002, 0]];
function shape(rows, fins) {
  const p = [], part = [], index = [], SIDES = 12;
  rows.forEach(([t, h, w, y], r) => {
    for (let k = 0; k <= SIDES; k++) {
      const a = k / SIDES * PI * 2;
      p.push(sin(a) * w, y + cos(a) * h, .5 - t);
      part.push(t, (1 - cos(a)) / 2, 0);
      if (r && k) { const q = p.length / 3 - 1, o = q - SIDES - 1; index.push(o - 1, o, q, o - 1, q, q - 1); }
    }
  });
  // A fin: corners from its root in front, over the tip, to its root behind; second numbers: from the front edge, from the root.
  const add = (corners, kind) => {
    const first = p.length / 3;
    corners.forEach(([x, y, t, u, v]) => { p.push(x, y, .5 - t); part.push(u, v, kind); });
    for (let k = 2; k < corners.length; k++) index.push(first, first + k - 1, first + k);
  };
  fins(add);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const eyes = (add, t, x, y, r) => { for (const s of [-1, 1]) add([0, 1, 2, 3, 4, 5, 6, 7].map(k => [s * (x + .002), y + sin(k * PI / 4) * r, t + cos(k * PI / 4) * r, 1, 1]), 2); };
const trout = () => shape(TROUT, add => {
  add([[0, .004, .87, 0, 0], [0, .045, .87, 0, 0], [0, .118, .985, 0, 1], [0, .1, 1, .3, 1], [0, .02, .965, 1, .7], [0, -.012, .965, 1, .7], [0, -.092, 1, .3, 1], [0, -.11, .985, 0, 1], [0, -.037, .87, 0, 0]], 1);
  add([[0, .1, .4, 0, 0], [0, .172, .46, 0, 1], [0, .165, .5, .5, 1], [0, .082, .56, 1, 0]], 1);
  add([[0, .055, .73, 0, 0], [0, .08, .78, .5, 1], [0, .05, .77, 1, 0]], 1);
  add([[0, -.07, .67, 0, 0], [0, -.135, .74, 0, 1], [0, -.11, .77, .5, 1], [0, -.05, .78, 1, 0]], 1);
  for (const s of [-1, 1]) {
    add([[s * .03, -.088, .5, 0, 0], [s * .065, -.132, .57, 0, 1], [s * .045, -.125, .59, .5, 1], [s * .025, -.088, .55, 1, 0]], 1);
    add([[s * .045, -.05, .19, 0, 0], [s * .12, -.092, .28, 0, 1], [s * .1, -.095, .31, .5, 1], [s * .05, -.066, .23, 1, 0]], 1);
  }
  eyes(add, .062, .034, .012, .0125);
});
const newt = () => shape(NEWT, add => {
  for (const s of [-1, 1]) for (const [t, back] of [[.2, -.03], [.45, .035]]) {
    add([[s * .03, -.012, t - .012, 0, .5], [s * .1, -.035, t + back - .01, 0, .5], [s * .1, -.035, t + back + .01, 0, .5], [s * .03, -.012, t + .014, 0, .5]], 3);
    add([[s * .1, -.034, t + back - .01, 0, .5], [s * .125, -.05, t - .02, 0, .5], [s * .14, -.05, t + .005, 0, .5], [s * .1, -.034, t + back + .012, 0, .5]], 3);
  }
  eyes(add, .045, .04, .014, .009);
});

// spot: place and length; turn: heading, pitch, beat of the tail, how hard it beats.
const swimVertex = `${LIGHT} ${PROJECT}
  attribute vec3 part; attribute vec4 spot, turn; varying vec3 vWorld, vNormal, vPart, vShape; varying float vSeed;
  void main(){
    vec3 p = position, n = normal; float t = .5 - p.z;
    p.x += sin(t * 6. - turn.z) * (.008 + .085 * t * t) * turn.w;
    n = normalize(n + vec3(0., 0., cos(t * 6. - turn.z) * .5 * t * turn.w));
    float c = cos(turn.y), s = sin(turn.y); mat3 m = mat3(1., 0., 0., 0., c, s, 0., -s, c);
    float C = cos(turn.x), S = sin(turn.x); m = mat3(C, 0., -S, 0., 1., 0., S, 0., C) * m;
    vWorld = spot.xyz + m * p * spot.w; vNormal = m * n; vPart = part; vShape = position; vSeed = fract(spot.w * 91.7);
    gl_Position = project(vWorld);
  }`;
const swimFragment = `${LIGHT} ${AIR} varying vec3 vRel, vWorld, vNormal, vPart, vShape; varying float vSeed;
  // Round spots strewn over the flank: distance from the middle of the nearest one, and its chance.
  vec2 spots(vec2 q){ vec2 i = floor(q), f = fract(q); vec2 r = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3))) + vSeed * 40.) * 43758.5); return vec2(length((f - .5 - (r - .5) * .5)), r.x); }
  void main(){
    vec3 n = normalize(vNormal), view = normalize(-vRel); if (dot(n, view) < 0.) n = -n;
    float t = vPart.x, down = vPart.y; vec3 base;
    vec2 flank = vec2(vShape.z * 27. + 40., vShape.y * 30. + sign(vShape.x) * 9.5);
    #ifdef NEWT
      vec4 g = texture2D(grain, vec2(vShape.z * .9 + vSeed, vShape.x * 1.3 + vShape.y));
      base = mix(mix(vec3(.045, .06, .085), vec3(.13, .15, .17), smoothstep(.45, .6, g.r)), vec3(.62, .2, .02), smoothstep(.72, .8, down) * step(t, .58));
      base = mix(base, vec3(.42, .44, .42) * step(.5, fract(flank.x * .9)), smoothstep(.6, .66, down) * smoothstep(.76, .72, down) * step(t, .5) * .8);
      if (vPart.z > 2.5) base = vec3(.075, .085, .095);
    #else
      #ifdef BROOK
        vec3 back = vec3(.1, .11, .055), side = vec3(.23, .2, .115), belly = vec3(.42, .3, .19); vec3 fin = vec3(.32, .1, .03);
      #else
        vec3 back = vec3(.11, .1, .045), side = vec3(.36, .29, .13), belly = vec3(.6, .55, .36); vec3 fin = vec3(.16, .125, .055);
      #endif
      base = mix(mix(back, side, smoothstep(.12, .5, down)), belly, smoothstep(.62, .88, down));
      vec2 s = spots(flank); float on = step(.05, t) * step(t, .9);
      #ifdef BROOK
        // Pale winding marks on the back, a few red dots lower down.
        base = mix(base, vec3(.3, .29, .15), smoothstep(.06, .02, abs(texture2D(grain, flank * .017).r - .5)) * smoothstep(.55, .3, down) * on);
        base = mix(base, s.y > .8 ? vec3(.5, .07, .02) : vec3(.36, .31, .16), smoothstep(.2, .13, s.x) * step(.55, s.y) * smoothstep(.3, .4, down) * smoothstep(.8, .7, down) * on);
      #else
        float red = step(.74, s.y) * smoothstep(.32, .42, down);
        base = mix(base, vec3(.55, .5, .33), smoothstep(.34, .26, s.x) * smoothstep(.2, .35, down) * smoothstep(.8, .7, down) * on * .7);
        base = mix(base, mix(vec3(.02, .017, .012), vec3(.5, .05, .015), red), smoothstep(.21, .15, s.x) * step(.25, s.y) * smoothstep(.8, .7, down) * on);
      #endif
      base *= 1. - .35 * smoothstep(.012, .0, abs(t - .185 - .03 * sin(down * 3.14))) * step(vPart.z, .5);          // edge of the gill cover
      if (vPart.z > .5) {
        base = fin * (.75 + .35 * sin((vPart.x + vPart.y * .4) * 46.));
        #ifdef BROOK
          base = mix(base, vec3(.02), smoothstep(.25, .16, vPart.x) * step(vShape.y, 0.)); base = mix(base, vec3(.75), smoothstep(.13, .07, vPart.x) * step(vShape.y, 0.));
        #endif
      }
    #endif
    if (vPart.z > 1.5 && vPart.z < 2.5) base = vec3(.008);
    float lit = sunlit(vWorld);
    vec3 color = base * (sunColor * max(dot(n, sunDir) * .75 + .25, 0.) * lit + ambient() * (.75 + .25 * n.y));
    color += (sunColor * lit * .12 + .03) * pow(max(dot(reflect(-view, n), sunDir), 0.), 18.);
    #ifndef NEWT
      // Scales are small mirrors: the flank gives back the light of the water around, more so where it bends away.
      if (vPart.z < .5) color += ambient() * vec3(.5, .52, .42) * smoothstep(.2, .45, down) * smoothstep(1., .75, down) * (.35 + .65 * pow(1. - abs(dot(n, view)), 2.)) * (.7 + .6 * texture2D(grain, flank * .9).b);
    #endif
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

const speckVertex = `${PROJECT} attribute vec4 seed; uniform float time, pixels, crowd; varying vec3 vWorld; varying float vSeed, vFade;
  void main(){
    // A box of water that goes with the camera; the specks in it stay behind.
    vec3 p = seed.xyz * 9.; float hop = step(.7, seed.w) * crowd;
    p += vec3(sin(time * .13 + seed.y * 20.), -.02 * time * (.4 + seed.w) + hop * .035 * abs(sin(time * 3.1 + seed.x * 50.)), cos(time * .11 + seed.x * 20.)) * vec3(.35, 1., .35);
    p = mod(p - cameraPosition, 9.) - 4.5; float d = length(p);
    vWorld = cameraPosition + p; vSeed = hop; vFade = smoothstep(4.5, 3., d) * smoothstep(.15, .5, d);
    gl_Position = project(vWorld); gl_PointSize = clamp(pixels * mix(.004, .009, hop) / gl_Position.w, 1., 7.);
  }`;
const speckFragment = `${LIGHT} ${AIR} varying vec3 vWorld; varying float vSeed, vFade;
  void main(){
    if (vWorld.y > inLake.x) discard;
    vec3 color = mix(vec3(.32, .32, .27), vec3(.5, .2, .08), vSeed) * (sunColor * .5 * sunlit(vWorld) + ambient());
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor.a = smoothstep(.5, .2, length(gl_PointCoord - .5)) * vFade * mix(.3, .85, vSeed);
  }`;
const bubbleVertex = `${PROJECT} attribute float wide; uniform float pixels; varying vec3 vWorld;
  void main(){ vWorld = position; gl_Position = project(position); gl_PointSize = wide > 0. ? clamp(pixels * wide / gl_Position.w, 1.5, 60.) : 0.; }`;
const bubbleFragment = `${LIGHT} ${AIR} varying vec3 vWorld;
  void main(){
    vec2 q = (gl_PointCoord - .5) * vec2(2., 2.3); float r = length(q); if (r > 1.) discard;
    float rim = smoothstep(.55, .95, r), shine = smoothstep(.3, .1, length(q - vec2(-.3, -.4)));
    gl_FragColor = vec4(air((vec3(.35, .4, .42) + shine) * (sunColor * .6 + ambient()), vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor.a = clamp(rim * .75 + shine + .12, 0., 1.);
  }`;

// ---- behaviour ----
const REACH = 10, CROWD = {brown: 34, brook: 34, newt: 7};
export function createLakeLife(scene, terrain, uniforms, mouth, {onBreath}) {
  const pixels = {value: 900}, crowd = {value: 0}, own = {...uniforms, pixels, crowd}, all = [], kinds = {};
  for (const kind of ['brown', 'brook', 'newt']) {
    const g = new T.InstancedBufferGeometry(), first = kind === 'newt' ? newt() : trout(), n = CROWD[kind];
    for (const name in first.attributes) g.setAttribute(name, first.attributes[name]);
    g.setIndex(first.index);
    const spot = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), turn = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('spot', spot);
    g.setAttribute('turn', turn);
    const mesh = new T.Mesh(g, new T.ShaderMaterial({uniforms, side: T.DoubleSide, vertexShader: swimVertex, fragmentShader: `#define ${kind.toUpperCase()}\n${swimFragment}`}));
    mesh.frustumCulled = mesh.visible = false;
    scene.add(mesh);
    kinds[kind] = {mesh, spot, turn};
    for (let k = 0; k < n; k++) all.push({kind, k, there: false, wait: chance() * .5});
  }
  const points = (n, names, material) => {
    const g = new T.BufferGeometry();
    for (const [name, size, fill] of names) g.setAttribute(name, new T.BufferAttribute(Float32Array.from({length: n * size}, fill || (() => 0)), size));
    const mesh = new T.Points(g, new T.ShaderMaterial({uniforms: own, transparent: true, depthWrite: false, ...material}));
    mesh.frustumCulled = mesh.visible = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    return mesh;
  };
  const specks = points(700, [['position', 3], ['seed', 4, chance]], {vertexShader: speckVertex, fragmentShader: speckFragment});
  const bubbles = points(48, [['position', 3], ['wide', 1]], {vertexShader: bubbleVertex, fragmentShader: bubbleFragment}), air = Array.from({length: 48}, () => ({size: 0}));
  const {height, water} = terrain, from = new T.Vector3();
  const sunken = createSunken(scene, terrain, uniforms);
  let breath = 1.5, next = 0, met = null, ahead = 0;      // met: the lake whose fish are already around; ahead: where you look

  const deepAt = (x, n) => water(x, n) - height(x, n);
  function settle(f, you, fresh) {
    const x0 = you.x, n0 = -you.z;
    const small = f.kind === 'newt';
    for (let i = 0; i < 6; i++) {
      const a = chance() < .5 ? ahead + (chance() - .5) * 1.5 : chance() * 6.283, r = small ? (fresh ? 2 : 9) + chance() * 7 : fresh ? 2 + 8 * chance() : 5 + chance() * 4, x = x0 + sin(a) * r, n = n0 + cos(a) * r, deep = deepAt(x, n), lake = deep > (small ? .25 : 1.1) && terrain.lake(x, n);
      if (!lake || (small ? deep > 1.8 || lake.clear > 4 || lake.level > 1500 : lake.fish !== (f.kind === 'brown' ? 'b' : 's'))) continue;
      // About as deep as you are; in the dark below there are fewer of them.
      const bed = height(x, n), over = small ? .05 : clamp(you.y - bed + .5 + (chance() - .5) * 4.5, .35, max(.4, deep - .7));
      if (!small && chance() < (deep - over - 12) / 50) continue;
      Object.assign(f, {there: true, x, n, y: height(x, n) + over, over, size: small ? .1 + chance() * .03 : .27 + .3 * chance() ** 1.6, heading: chance() * 6.283, aim: chance() * 6.283, speed: 0, pitch: 0, beat: chance() * 6, rest: 0, scare: 0});
      return;
    }
    f.there = false;
    f.wait = .6 + chance();
  }
  function swim(f, dt, you) {
    const small = f.kind === 'newt', dx = f.x - you.x, dn = f.n + you.z, near = hypot(dx, dn, f.y - you.y);
    if (near < (small ? .7 : 1.5) && !f.scare) { f.scare = 1.3; f.aim = atan2(dx, dn) + (chance() - .5); }
    f.scare = max(0, f.scare - dt);
    if ((f.rest -= dt) < 0) { f.rest = 1.5 + chance() * 5; f.aim = near > 4.5 && !small && chance() < .6 ? atan2(-dx, -dn) + (chance() - .5) * 1.4 : f.heading + (chance() - .5) * 2.4; f.want = small ? (chance() < .55 ? 0 : .07) : .08 + .32 * chance() ** 2; }
    // Turn back where it gets too shallow.
    const far = small ? .25 : .9, x1 = f.x + sin(f.aim) * far, n1 = f.n + cos(f.aim) * far, least = small ? .16 : .55;
    if (deepAt(x1, n1) < least) {
      let best = -1;
      for (let a = 0; a < 6.2; a += .5) { const d = deepAt(f.x + sin(a) * far * 1.5, f.n + cos(a) * far * 1.5); if (d > best) { best = d; f.aim = a; } }
    }
    const want = f.scare ? (small ? .5 : 2.6) * f.scare : f.want || .1;
    f.speed += (want - f.speed) * min(1, dt * (f.scare ? 7 : 1.2));
    f.heading += clamp(atan2(sin(f.aim - f.heading), cos(f.aim - f.heading)), -1, 1) * min(1, dt * (f.scare ? 7 : 1.5));
    const x = f.x + sin(f.heading) * f.speed * dt, n = f.n + cos(f.heading) * f.speed * dt;
    if (deepAt(x, n) > least * .6) { f.x = x; f.n = n; }
    const bed = height(f.x, f.n), goal = min(bed + f.over + .12 * sin(f.beat * .07), water(f.x, f.n) - f.size * .8), was = f.y;
    f.y += (goal - f.y) * min(1, dt * .9);
    f.y = max(f.y, bed + f.size * .12);
    f.pitch += (clamp((f.y - was) / max(dt * max(f.speed, .1), 1e-4), -.6, .6) - f.pitch) * min(1, dt * 3);
    f.beat += dt * (small ? 2 + f.speed * 60 : 3 + f.speed * 13);
  }

  return {
    sunken,
    // The living thing nearest to the ray, within a hand's breadth.
    pick({ray}) {
      let best = null;
      for (const f of all) if (f.there) {
        from.set(f.x, f.y, -f.n);
        const d = from.distanceTo(ray.origin);
        if (ray.distanceToPoint(from) < .08 + f.size * .5 + d * .012 && (!best || d < best.d)) best = {kind: f.kind, d};
      }
      return best && best.d < 40 ? best.kind : null;
    },
    // you: where the hiker is; diving: whether air bubbles leave their mouth.
    update(dt, time, screen, camera, you, diving) {
      pixels.value = screen / 2 / Math.tan(camera.fov * PI / 360);
      const eye = camera.position, close = (x, n) => terrain.lake(x, n), here = close(you.x, -you.z) || [0, 1.57, 3.14, 4.71].map(a => close(you.x + sin(a) * 14, -you.z + cos(a) * 14)).find(Boolean), low = here && you.y - here.level < 25 && !terrain.frozen;
      const shown = {brown: 0, brook: 0, newt: 0};
      camera.getWorldDirection(from);
      ahead = atan2(from.x, -from.z);
      for (const f of all) {
        if (!low) { f.there = false; continue; }
        if (!f.there) { if ((f.wait -= dt) < 0) settle(f, you, met !== here); if (!f.there) continue; }
        const off = hypot(f.x - you.x, f.n + you.z, (f.y - you.y) * 1.6);
        if (off > REACH) { settle(f, you, off > 40); if (!f.there) continue; }
        swim(f, dt, you);
        f.y = min(f.y, water(f.x, f.n) - f.size * .3);
        if (deepAt(f.x, f.n) < .25) { f.there = false; continue; }
        const {spot, turn} = kinds[f.kind], k = shown[f.kind]++ * 4, hard = f.kind === 'newt' ? (f.speed > .02 ? .9 : .08) : .35 + min(1, f.speed * 1.1);
        spot.array.set([f.x, f.y, -f.n, f.size], k);
        turn.array.set([PI - f.heading, -f.pitch, f.beat, hard], k);
      }
      met = low ? here : null;
      sunken.update(eye, met);
      for (const kind in kinds) {
        const {mesh, spot, turn} = kinds[kind];
        mesh.visible = shown[kind] > 0;
        mesh.geometry.instanceCount = shown[kind];
        spot.needsUpdate = turn.needsUpdate = mesh.visible;
      }
      specks.visible = uniforms.inLake.value.x > 0;
      // Without fish the small crustaceans have the lake to themselves.
      crowd.value = here && !here.fish ? 1 : .25;

      if (diving && (breath -= dt) < 0) {
        breath = 3.2 + chance() * 2;
        onBreath();
        for (let i = 0, n = 7 + chance() * 6; i < n; i++) air[next++ % 48] = {size: .012 + .035 * chance() ** 2, wait: i * .07 * (.5 + chance()), age: 0};
      }
      let any = false;
      const {position, wide} = bubbles.geometry.attributes;
      air.forEach((b, i) => {
        if (b.size && b.wait > 0 && (b.wait -= dt) <= 0) { mouth(from); Object.assign(b, {x: from.x, y: from.y, z: from.z, top: water(from.x, -from.z)}); }
        if (b.size && !(b.wait > 0)) {
          b.age += dt;
          b.y += (.28 + b.size * 5) * dt;
          b.x += sin(b.age * 7 + i) * .12 * dt;
          b.z += cos(b.age * 6 + i * 2) * .12 * dt;
          if (!(b.y < b.top - .02) || b.age > 25) b.size = 0;
        }
        const live = b.size && !(b.wait > 0);
        if (live) { position.setXYZ(i, b.x, b.y, b.z); any = true; }
        wide.setX(i, live ? b.size * (1 + b.age * .05) : 0);
      });
      bubbles.visible = any;
      position.needsUpdate = wide.needsUpdate = any;
    }
  };
}
