// The small clouds of a cloudy day: heaps of soft balls with frayed edges that drift with the wind.
// Some hang so low that they catch on ridges and slopes.
import * as T from 'three';
import {LIGHT, AIR, PROJECT} from './shading.js';
import {random} from './patches.js';

const {sin, cos, floor, hypot, PI} = Math, {smoothstep, lerp} = T.MathUtils;
const SPAN = 17000, COUNT = 110, WIND = [6.5, 2];          // metres: the square around the camera that they fill; metres per second east and north

const vertexShader = `${LIGHT} ${PROJECT}
  attribute vec4 puff, own; varying vec3 vWorld; varying vec2 vAt; varying vec4 vOwn; varying float vSize;
  void main(){
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vAt = position.xy; vOwn = own; vSize = puff.w;
    vWorld = puff.xyz + (right * position.x + up * position.y) * puff.w;
    gl_Position = own.w > .003 ? project(vWorld) : vec4(2., 2., 2., 1.);
  }`;
// own: chance, height within the cloud 0-1, how frayed, how dense.
const fragmentShader = `${LIGHT} ${AIR} varying vec3 vRel, vWorld; varying vec2 vAt; varying vec4 vOwn; varying float vSize;
  uniform sampler2D heights;
  void main(){
    float r = dot(vAt, vAt); if (r > .999) discard;
    float z = sqrt(1. - r), d = length(vRel);
    vec2 u = vAt * vSize, o = fract(vOwn.x * vec2(17.3, 41.9));
    vec4 a = texture2D(grain, u / 890. + o + time * .0004), b = texture2D(grain, u / 370. + o.yx - time * .0008), c = texture2D(grain, vec2(u.x * .94 + u.y * .34, (u.y * .94 - u.x * .34) * 1.7) / 260. + o - time * vec2(.0015, .0005));
    float n = mix(a.r * .5 + b.r * .34 + c.r * .16, a.r * .38 + b.r * .32 + c.r * .3, vOwn.z);
    float dense = smoothstep(0., mix(.62, .95, vOwn.z), z * 1.35 - n * mix(1.15, 1.45, vOwn.z) - .08);
    // Thin where it touches the ground and right in front of the eye.
    float clear = vWorld.y - texture2D(heights, vec2(vWorld.x, -vWorld.z) / extent).r;
    dense *= vOwn.w * smoothstep(-8., 60., clear) * smoothstep(12., 60. + vSize * .8, d);
    if (dense < .004) discard;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 N = normalize(right * (vAt.x + (a.g - .5) * 1.3 + (b.g - .5) * .5) + up * (vAt.y + (a.b - .5) * 1.3 + (b.b - .5) * .5) + back * z);
    // White in the light, grey below; the edges glow when the sun stands behind them.
    float lit = dot(N, sunDir) * .5 + .5, high = mix(.62, 1., vOwn.y), rim = pow(max(dot(vRel / d, sunDir), 0.), 10.) * (1. - dense / max(vOwn.w, .01));
    vec3 color = sunColor * (.12 + .46 * lit * lit * high + .8 * rim) + mix(skyColor, vec3(dot(skyColor, vec3(.34))), .45) * (.86 + .3 * N.y) * high;
    gl_FragColor = vec4(air(color, vWorld), dense * .92);
    #include <colorspace_fragment>
  }`;

export function createClouds(scene, terrain, uniforms) {
  const clouds = Array.from({length: COUNT}, (_, i) => {
    const r = q => random(i * 13 + q, q * 7 + 3), low = r(0) < .66, turn = r(1) * PI, long = low ? lerp(300, 850, r(2)) : lerp(450, 1100, r(2)), wide = long * lerp(.35, .7, r(3)), tall = low ? lerp(50, 150, r(4)) : lerp(200, 420, r(4));
    const puffs = Array.from({length: low ? 14 : 18}, (_, k) => {
      const p = q => random(i * 31 + k * 5 + q, k * 17 + q + 40), t = p(0) * 2 * PI, out = Math.sqrt(p(1)), u = cos(t) * out, v = sin(t) * out, up = p(2) ** 1.3 * (1 - out * out * .8), size = (low ? lerp(110, 260, p(3)) : lerp(190, 400, p(3))) * (1 - .35 * up) * (1 - .3 * out);
      return {x: (u * cos(turn) - v * sin(turn) * wide / long) * long, n: (u * sin(turn) + v * cos(turn) * wide / long) * long, y: up * tall + size * .35, size, up, seed: p(4)};
    });
    return {x: r(5) * SPAN, n: r(6) * SPAN, y: low ? lerp(1350, 1900, r(7)) : lerp(2550, 3300, r(7)), at: 0, hang: low && lerp(-30, 130, r(9)), low, puffs, frayed: low ? .65 + .35 * r(8) : .15 + .3 * r(8), speed: low ? .75 : 1.25};
  });
  const all = clouds.flatMap(c => c.puffs.map(p => ({c, p})));
  const g = new T.InstancedBufferGeometry(), puff = new T.InstancedBufferAttribute(new Float32Array(all.length * 4), 4), own = new T.InstancedBufferAttribute(new Float32Array(all.length * 4), 4);
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('puff', puff.setUsage(T.DynamicDrawUsage));
  g.setAttribute('own', own.setUsage(T.DynamicDrawUsage));
  const mesh = new T.Mesh(g, new T.ShaderMaterial({uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false}));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  const wrap = v => v - SPAN * floor(v / SPAN + .5);
  let sorted = 0, gone = 0;
  // amount: 0 none, 1 all of them.
  return function update(dt, amount, wind, eye) {
    mesh.visible = amount > .01;
    if (!mesh.visible) return;
    gone += dt * wind;
    clouds.forEach((c, i) => {
      const x = wrap(c.x + gone * WIND[0] * c.speed - eye.x), n = wrap(c.n + gone * WIND[1] * c.speed + eye.z);
      c.east = x + eye.x; c.north = n - eye.z;
      // The low ones rise over the ridges in their way and sink behind them.
      const y = c.low ? Math.max(c.y, terrain.height(c.east, c.north) + c.hang) : c.y;
      c.at = c.dense ? c.at + (y - c.at) * Math.min(1, dt * .12) : y;
      c.dense = smoothstep(amount * 1.12, i / COUNT, i / COUNT + .12) * smoothstep(-hypot(x, n), -SPAN * .5, -SPAN * .38);
    });
    all.forEach(q => {
      const {c, p} = q;
      q.x = c.east + p.x; q.y = c.at + p.y + 12 * sin(gone * .031 + p.seed * 6); q.z = -(c.north + p.n);
      q.size = p.size * (1 + .1 * sin(gone * .05 + p.seed * 20));
      q.far = hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z);
    });
    if ((sorted -= dt) < 0) { all.sort((a, b) => b.far - a.far); sorted = .25; }
    all.forEach((q, k) => { puff.setXYZW(k, q.x, q.y, q.z, q.size); own.setXYZW(k, q.p.seed, q.p.up, q.c.frayed, q.c.dense); });
    puff.needsUpdate = own.needsUpdate = true;
  };
}
