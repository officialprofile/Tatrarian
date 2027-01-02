// Avalanches where snow lies on steep slopes, and stones that break off the walls.
import * as T from 'three';
import {LIGHT, AIR, PROJECT, BOULDER} from './shading.js';
import {blend} from './water.js';

const {random, hypot, min, max, floor, exp, sin, cos, sqrt, PI} = Math, {lerp, clamp, smoothstep} = T.MathUtils;
const PUFFS = 1600, STONES = 16, BLOCKS = 110, STEP = 5, G = 9.81;
const rnd = (a, b) => a + random() * (b - a);

// Clouds of snow or dust: each puff is thrown from one point to another, swells and thins out.
const puffVertex = `${PROJECT}
  attribute vec4 from, to, look; uniform float time, wind, pixels; varying float vFade, vSeed, vSnow, vAge; varying vec3 vWorld;
  void main(){
    float age = time - from.w, k = age / to.w;
    vWorld = mix(from.xyz, to.xyz, 1. - exp(-3.2 * k)); vFade = 0.; vSeed = look.y; vSnow = look.z; vAge = age;
    if (k <= 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
    float size = look.x * (.3 + .7 * sqrt(k));
    vWorld += vec3(.8 * wind * age * k, look.w * (1. - exp(-2. * k)) + size * .35, .5 * wind * age * k);
    vFade = smoothstep(0., .06, k) * pow(1. - k, mix(1.4, .8, look.z));
    gl_Position = project(vWorld);
    gl_PointSize = min(pixels * size * 2. / gl_Position.w, 1000.);
  }`;
const puffFragment = `${LIGHT} ${AIR} varying float vFade, vSeed, vSnow, vAge; varying vec3 vWorld;
  void main(){
    vec2 q = gl_PointCoord * 2. - 1., uv = gl_PointCoord * .21 + vSeed * vec2(7.31, 3.17);
    float r = length(q), lumps = texture2D(grain, uv + vAge * .004).r * .6 + texture2D(grain, uv * 2.9 - vAge * .006).r * .4;
    float a = smoothstep(1., .35, r + (lumps - .45) * 1.5) * smoothstep(1., .8, r) * vFade * mix(.6, 1., vSnow);
    if (a < .008) discard;
    vec2 tilt = q * .9 + (vec2(lumps, texture2D(grain, uv * 1.7 + .4).r) - .5) * 1.6;
    vec3 n = normalize(vec3(tilt.x, -tilt.y, .55)) * mat3(viewMatrix);
    float lit = sunlit(vWorld), direct = max((dot(n, sunDir) + .5) / 1.5, 0.);
    vec3 c = mix(vec3(.27, .25, .22), vec3(.6, .64, .7), vSnow) * (sunColor * lit * direct * (.35 + 1.05 * lumps) + ambient() * (.62 + .3 * n.y)) * mix(1., .6, smoothstep(-.4, 1., q.y));
    gl_FragColor = vec4(air(c, vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor *= a;
  }`;

// The path of an avalanche: churned snow, laid on the slope.
const trackVertex = `${PROJECT}
  attribute vec3 run; varying vec3 vWorld, vRun, vNormal;
  void main(){
    vWorld = position; vRun = run; vNormal = normal; gl_Position = project(position);
    // A little closer to the eye, for the ground far away is simpler than the real one.
    vec4 near = projectionMatrix * vec4(mat3(viewMatrix) * vRel * .991, 1.);
    gl_Position.z = near.z / near.w * gl_Position.w;
  }`;
const trackFragment = `${LIGHT} ${AIR} varying vec3 vWorld, vRun, vNormal; uniform sampler2D slopes; uniform float front, fade, total;
  void main(){
    vec4 g = texture2D(grain, vWorld.xz / 23.), h = texture2D(grain, vWorld.xz / 5.3);
    float rough_ = (g.r - .5) * .55 + (h.b - .5) * .25, end = smoothstep(.62, .95, vRun.y / total);
    float a = smoothstep(1., .78, abs(vRun.x) + rough_) * smoothstep(0., 3., vRun.y + rough_ * 9.) * smoothstep(0., 14., front - vRun.y) * smoothstep(total, total - 22., vRun.y + rough_ * 30.) * fade;
    if (a < .01) discard;
    vec2 t = (texture2D(slopes, vWorld.xz / 23.).zw - .5) * 1.5 + (texture2D(slopes, vWorld.xz / 5.3).zw - .5) * mix(1.2, 2.6, end);
    vec3 n = normalize(vNormal - vec3(t.x, 0., t.y));
    // Smooth bed above with furrows down the slope, lumps where the snow came to rest.
    float furrow = texture2D(grain, vec2(vRun.x * .9, vRun.y / 140.)).g;
    vec3 c = vec3(.5, .545, .62) * mix(.74 + .3 * furrow, .6 + .55 * h.a, end);
    c *= sunColor * sunlit(vWorld) * max(dot(n, sunDir), 0.) + ambient() * (.5 + .5 * n.y);
    gl_FragColor = vec4(air(c, vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor *= a;
  }`;

const stoneVertex = `${PROJECT} ${BOULDER}
  attribute vec4 slot, turn; attribute vec2 kind; varying vec3 vWorld, vNormal, vRest; varying vec2 vKind; varying float vEdge;
  vec3 rotated(vec3 v){ return v + 2. * cross(turn.xyz, cross(turn.xyz, v) + turn.w * v); }
  void main(){
    vec3 n, p = boulder(normalize(position), kind.x, n, vEdge);
    vRest = p * slot.w + kind.x * 9.; vNormal = rotated(n); vWorld = slot.xyz + rotated(p) * slot.w; vKind = kind;
    gl_Position = project(vWorld);
  }`;
const stoneFragment = `${LIGHT} ${AIR} varying vec3 vWorld, vNormal, vRest; varying vec2 vKind; varying float vEdge;
  void main(){
    vec3 n = normalize(vNormal);
    float a = texture2D(grain, vRest.xz * .23 + vRest.y * .11).r, b = texture2D(grain, vRest.xy * .7 + vRest.z * .5).b;
    vec3 c = mix(mix(vec3(.12, .12, .122), vec3(.32, .31, .285), a * .6 + b * .5) * (1. + .25 * vEdge), vec3(.55, .59, .66) * (.75 + .3 * b), vKind.y);
    c *= sunColor * sunlit(vWorld) * max(dot(n, sunDir), 0.) + ambient() * (.45 + .55 * n.y);
    gl_FragColor = vec4(air(c, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

export function createSlides(scene, terrain, uniforms, camera, body, sound) {
  const {height, water} = terrain, pixels = {value: 900}, time = uniforms.time;
  const steepness = (x, n, e) => [(height(x + e, n) - height(x - e, n)) / 2 / e, (height(x, n + e) - height(x, n - e)) / 2 / e];
  const attribute = (g, name, count, size) => { const a = new T.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const shown = (geometry, material, order) => { const m = new (geometry.attributes.from ? T.Points : T.Mesh)(geometry, material); m.frustumCulled = m.visible = false; m.renderOrder = order; scene.add(m); return m; };

  // ---- clouds ----
  const cloud = new T.BufferGeometry(), puffs = ['from', 'to', 'look'].map(name => { const a = new T.BufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(T.DynamicDrawUsage); cloud.setAttribute(name, a); return a; });
  cloud.setAttribute('position', puffs[0]);
  const haze = shown(cloud, new T.ShaderMaterial({...blend, uniforms: {...uniforms, pixels}, vertexShader: puffVertex, fragmentShader: puffFragment}), 6);
  let slot = 0, clears = 0;
  // from, to: [x, y, n]; rise: how far it climbs.
  function puff(from, to, size, life, rise, snow) {
    puffs[0].setXYZW(slot, from[0], from[1], -from[2], time.value);
    puffs[1].setXYZW(slot, to[0], to[1], -to[2], life);
    puffs[2].setXYZW(slot, size, random(), snow, rise);
    for (const a of puffs) a.needsUpdate = true;
    slot = (slot + 1) % PUFFS;
    clears = max(clears, time.value + life);
    haze.visible = true;
  }

  // ---- stones and blocks of snow ----
  const ball = new T.IcosahedronGeometry(1, 5), rubble = new T.InstancedBufferGeometry();
  rubble.setAttribute('position', ball.attributes.position);
  const place = attribute(rubble, 'slot', STONES + BLOCKS, 4), turn = attribute(rubble, 'turn', STONES + BLOCKS, 4), kind = attribute(rubble, 'kind', STONES + BLOCKS, 2);
  rubble.instanceCount = STONES + BLOCKS;
  const pile = shown(rubble, new T.ShaderMaterial({uniforms, vertexShader: stoneVertex, fragmentShader: stoneFragment}), 0);
  const put = (i, x, y, n, size, q) => { place.setXYZW(i, x, y, -n, size); turn.setXYZW(i, q.x, q.y, q.z, q.w); place.needsUpdate = turn.needsUpdate = true; pile.visible = true; };
  for (let i = 0; i < STONES + BLOCKS; i++) kind.setXY(i, random(), i < STONES ? 0 : 1);

  const to = new T.Vector3();
  // How something at a distance sounds: [loudness, delay, side].
  function heard(x, y, n, reach) {
    to.set(x, y, -n).sub(camera.position);
    const d = to.length(), e = camera.matrixWorld.elements;
    return [reach / (reach + d), d / 343, (to.x * e[0] + to.y * e[1] + to.z * e[2]) / d * .8];
  }

  // Down the slope with the speed of a mass that rubs against the ground.
  function route(x, n, rub, fastest) {
    const out = [{x, n, y: height(x, n), s: 0, t: 0, v: 0}];
    let dx = 0, dn = 0, energy = 0;
    for (let i = 1; i < 420; i++) {
      const last = out[i - 1], [gx, gn] = steepness(last.x, last.n, 12), g = hypot(gx, gn) || 1e-6, keep = i < 3 ? 0 : .72;
      dx = dx * keep - gx / g * (1 - keep);
      dn = dn * keep - gn / g * (1 - keep);
      const l = hypot(dx, dn) || 1, p = {x: last.x + dx / l * STEP, n: last.n + dn / l * STEP};
      p.y = height(p.x, p.n);
      energy = min(energy + G * (last.y - p.y - rub * STEP), fastest * fastest / 2);
      if (i > 6 && energy <= 2 || water(p.x, p.n) > p.y) break;
      p.v = sqrt(2 * max(energy, 8));
      p.s = i * STEP;
      p.t = last.t + STEP / p.v;
      p.dx = dx / l;
      p.dn = dn / l;
      out.push(p);
    }
    return out;
  }
  // Is the point in the open, seen from the camera?
  function seen(x, n) {
    const o = camera.position, y = height(x, n) + 6;
    for (let k = .02; k < .985; k += .02) if (height(lerp(o.x, x, k), -lerp(o.z, -n, k)) > lerp(o.y, y, k)) return false;
    return true;
  }
  // Places somewhere ahead where it can begin; the best is large, near and in full view.
  function search(what, tries, found) {
    const e = camera.matrixWorld.elements, ahead = Math.atan2(-e[8], e[10]), o = camera.position, snow = uniforms.snowLine.value, wide = Math.atan(Math.tan(camera.fov * PI / 360) * camera.aspect) * .75;
    for (let i = 0; i < tries; i++) {
      const a = ahead + rnd(-wide, wide), d = what === 'snow' ? rnd(260, 1700) : rnd(60, 480), x = o.x + sin(a) * d, n = -o.z + cos(a) * d;
      if (x < 300 || n < 300 || x > terrain.width - 300 || n > terrain.depth - 300) continue;
      const slope = hypot(...steepness(x, n, 10)), y = height(x, n);
      if (what === 'snow' ? y < snow + 130 || slope < .6 || slope > 1.15 || terrain.canopy(x, n) > 3 : terrain.cover(x, n) !== 5 || slope < 1.15) continue;
      if (!seen(x, n)) continue;
      const line = what === 'snow' ? route(x, n, .34, 42) : route(x, n, .5, 30), end = line.at(-1);
      const clear = line.every(p => hypot(p.x - body.x, p.n + body.z) > (what === 'snow' ? 150 : 45));
      if (!clear || end.s < (what === 'snow' ? 240 : 70) || line[0].y - end.y < (what === 'snow' ? 130 : 60)) continue;
      const middle = line[line.length >> 1], open_ = [.25, .5, .75, .95].filter(k => { const p = line[floor(k * (line.length - 1))]; return seen(p.x, p.n); }).length;
      if (open_ > 2) found.push({line, score: (line[0].y - end.y) / hypot(middle.x - o.x, middle.n + o.z, middle.y - o.y) * open_ * (.5 + terrain.light(middle.x, middle.n, middle.y))});
    }
  }

  // ---- an avalanche ----
  let track = null, slide = null;
  const churned = new T.ShaderMaterial({...blend, uniforms: {...uniforms, front: {value: 0}, fade: {value: 1}, total: {value: 1}}, vertexShader: trackVertex, fragmentShader: trackFragment, side: T.DoubleSide});
  const width = (p, total) => lerp(13, 27, smoothstep(p.s, 0, total * .8)) * (.85 + .3 * sin(p.s / 37));
  function avalanche(line) {
    const position = [], normals = [], run = [], index = [], across = 9, total = line.at(-1).s;
    line.forEach((p, i) => {
      const {dx, dn} = line[max(1, i)], w = width(p, total), [gx, gn] = steepness(p.x, p.n, 8), l = hypot(gx, gn, 1);
      for (let k = 0; k < across; k++) {
        const u = k / (across - 1) * 2 - 1, x = p.x + dn * u * w, n = p.n - dx * u * w;
        position.push(x, height(x, n) + .35, -n);
        normals.push(-gx / l, 1 / l, gn / l);
        run.push(u, p.s, 0);
        if (i && k) { const a = i * across + k; index.push(a - across - 1, a - across, a - 1, a - across, a, a - 1); }
      }
    });
    if (track) { scene.remove(track); track.geometry.dispose(); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    g.setAttribute('run', new T.Float32BufferAttribute(run, 3));
    g.setIndex(index);
    track = shown(g, churned, 1);
    track.visible = true;
    churned.uniforms.total.value = total;
    churned.uniforms.front.value = 0;
    churned.uniforms.fade.value = 1;
    // Lumps of snow: a few on the way, most of them at the end.
    const q = new T.Quaternion(), blocks = Array.from({length: BLOCKS}, (_, i) => {
      const p = line[floor((i % 6 ? 1 - .3 * random() ** 1.6 : random()) * (line.length - 1))], u = rnd(-.85, .85) * width(p, total), {dx = 0, dn = 0} = p, x = p.x + dn * u, n = p.n - dx * u;
      q.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
      put(STONES + i, x, height(x, n), n, 0, q);
      return {i: STONES + i, x, n, s: p.s, size: .25 + 1.5 * random() ** 3};
    });
    slide = {line, total, t: 0, blocks, due: 0, end: line.at(-1).t};
    const [loud, delay, pan] = heard(line[0].x, line[0].y, line[0].n, 900);
    sound.rumble(slide.end + 5, loud, delay, pan);
  }
  const stays = () => rate > 1 ? 40 : 150;      // seconds, then the next one may come
  function flow(dt) {
    const {line, total, end, blocks} = slide;
    slide.t += dt;
    let i = line.findIndex(p => p.t > slide.t);
    if (i < 0) i = line.length - 1;
    const a = line[max(0, i - 1)], b = line[i], s = slide.t > end ? total + (slide.t - end) * 12 : lerp(a.s, b.s, clamp((slide.t - a.t) / (b.t - a.t || 1), 0, 1));
    churned.uniforms.front.value = s;
    for (const k of blocks) if (!k.done && k.s < s - 8) { k.done = true; place.setW(k.i, k.size); place.needsUpdate = true; }
    if (slide.t < end) {
      const force = clamp(b.v / 26, .3, 1.3);
      for (slide.due += dt * 100; slide.due > 1; slide.due--) {
        // Dense at the front, a thin veil behind it.
        const j = max(0, i - floor(random() ** 2 * 12)), p = line[max(1, j)], w = width(p, total), u = rnd(-1, 1), forward = min(line.length - 1, j + floor(rnd(4, 14) * force)), f = line[forward], v = u * width(f, total) * rnd(1, 1.7);
        const x = p.x + p.dn * u * w * .8, n = p.n - p.dx * u * w * .8, X = f.x + (f.dn || 0) * v, N = f.n - (f.dx || 0) * v;
        puff([x, height(x, n), n], [X, height(X, N), N], (7 + 17 * random() ** 1.5) * lerp(.7, 1.6, smoothstep(s, 0, 400)) * force, rnd(6, 15), rnd(2, 20) * force, 1);
      }
    } else if (slide.t > end + stays()) churned.uniforms.fade.value = max(0, 1 - (slide.t - end - stays()) / 40);
    // Gone after a few minutes, or together with the snow when the month changes.
    if (slide.t > end + stays() + 40 || uniforms.snowLine.value > line[0].y) { track.visible = false; slide = null; for (const k of blocks) place.setW(k.i, 0); place.needsUpdate = true; }
  }

  // ---- falling stones ----
  const stones = [], normal = new T.Vector3(), spun = new T.Quaternion();
  let knocks = 0;
  // Beyond some 250 m nothing is heard.
  function knock(x, y, n, strong) {
    const [loud, delay, pan] = heard(x, y, n, 70);
    if (loud > .22) sound.knock(loud * loud * strong, delay, pan);
  }
  function rockfall(line) {
    const {x, n} = line[0], count = floor(rnd(7, STONES + 1));
    stones.length = 0;
    for (let i = 0; i < STONES; i++) {
      const r = i < count ? i ? .14 + .8 * random() ** 2 : rnd(.8, 1.7) : 0, X = x + rnd(-3, 3), N = n + rnd(-3, 3), q = new T.Quaternion(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
      const [gx, gn] = steepness(X, N, 3), y = height(X, N) + r * .6;
      put(i, X, y, N, r, q);
      if (r) stones.push({i, r, q, wait: i * rnd(.05, .22), p: new T.Vector3(X, y, -N), v: new T.Vector3(-gx, 1, gn).normalize().multiplyScalar(rnd(.8, 2.4)), spin: new T.Vector3(), calm: 0});
    }
    for (let i = 0; i < 16; i++) puff([x, height(x, n), n], [x + rnd(-9, 9), height(x, n) + rnd(-6, 1), n + rnd(-9, 9)], rnd(2, 6), rnd(4, 9), rnd(1, 5), 0);
    knock(x, line[0].y, n, 1);
  }
  function tumble(s, dt) {
    if ((s.wait -= dt) > 0) return;
    const {p, v, r} = s;
    v.y -= G * dt;
    p.addScaledVector(v, dt);
    const ground = height(p.x, -p.z) + r * .55;
    if (p.y < ground) {
      const [gx, gn] = steepness(p.x, -p.z, 2.5);
      normal.set(-gx, 1, gn).normalize();
      let hit = -v.dot(normal);
      p.y = ground;
      if (hit > 0) {
        v.addScaledVector(normal, hit * (1 + rnd(.2, .5))).multiplyScalar(1 - min(.35, hit * .03));
        if (hit > 1.5) v.add(to.set(rnd(-1, 1), rnd(-.2, .6), rnd(-1, 1)).multiplyScalar(hit * .16));
      }
      const speed = v.length();
      // Ledges and stones smaller than the map knows throw it up again.
      if (speed > 3 && random() < dt * 7) { v.addScaledVector(normal, speed * rnd(.12, .42)).multiplyScalar(.93); hit = max(hit, speed * rnd(.2, .7)); }
      v.multiplyScalar(max(0, 1 - .52 * G * normal.y * dt / max(speed, .01)));
      s.spin.crossVectors(normal, v).divideScalar(r);
      if (hit > 2.2) {
        const strong = min(1, hit / 12) * r ** .5, x = p.x, n = -p.z;
        for (let i = 0; i < 1 + 3 * strong; i++) puff([x, p.y - r * .5, n], [x + v.x * .12 + rnd(-2, 2), p.y - r * .5 + rnd(-.5, .5), n - v.z * .12 + rnd(-2, 2)], rnd(.8, 2) + 4 * strong, rnd(2, 6), rnd(.4, 3), uniforms.snowLine.value < p.y ? 1 : 0);
        if (knocks < time.value) { knocks = time.value + .05; knock(x, p.y, n, strong); }
      }
      s.calm = speed < .7 ? s.calm + dt : 0;
    }
    if (water(p.x, -p.z) > p.y) { put(s.i, p.x, p.y, -p.z, 0, s.q); s.calm = 9; for (let i = 0; i < 5; i++) puff([p.x, p.y, -p.z], [p.x + rnd(-1, 1), p.y, -p.z + rnd(-1, 1)], rnd(.5, 1.5) * (1 + r), 1.2, rnd(1, 3), 1); return; }
    const w = s.spin.length();
    if (w > .01) s.q.premultiply(spun.setFromAxisAngle(to.copy(s.spin).divideScalar(w), w * dt)).normalize();
    put(s.i, p.x, p.y, -p.z, r, s.q);
  }

  // rate: 0 never, 1 stones every few minutes at most, more: that many times as often.
  let rate = 1;
  const pause = () => rnd(300, 600) / rate;
  let next = 25, rest = pause() / 2, what = null, found = [], looks = 0;
  function begin() {
    const best = found.sort((a, b) => b.score - a.score)[0];
    if (best) what === 'snow' ? avalanche(best.line) : rockfall(best.line);
    if (best && what === 'rock') rest = pause();
    next = best ? rnd(45, 100) / rate : 6;
    what = null;
    found = [];
    looks = 0;
    return best?.line;
  }
  // At once, where the camera looks: for tests.
  const force = kind => { what = kind; search(kind, 4000, found); return begin(); };
  function update(dt, screen) {
    pixels.value = screen / Math.tan(camera.fov * PI / 360) / 2;
    rest -= dt;
    if (rate && (next -= dt) < 0) {
      // Look around for a second or so, a few places per frame.
      what ??= !slide && uniforms.snowLine.value < 2300 && random() < .7 ? 'snow' : 'rock';
      if (what === 'rock' && rest > 0) { what = null; next = 5; }
      else { search(what, 12, found); if (++looks > 60 || found.length > 5) begin(); }
    }
    if (slide) flow(dt);
    // Small steps, so that no stone flies through the ground.
    const parts = Math.ceil(dt / .012);
    for (const s of stones) for (let k = 0; k < parts && s.calm < 1; k++) tumble(s, dt / parts);
    if (time.value > clears) haze.visible = false;
  }
  // level: 0 never, 1 now and then, 2 often.
  const often = level => { rate = [0, 1, 5][level]; if (rate) { rest = min(rest, pause()); next = min(next, 25); } };
  return {update, force, often, get active() { return {slide, stones}; }};
}
