// Light, air and rock shared by the terrain, plants, boulders and buildings.
import * as T from 'three';

// Tileable noise: R soft clouds, G cracks, B fine grain, A cells (stones).
// Mipmaps fade each scale out with distance, so nothing flickers far away.
function grainTextures(size = 512) {
  const data = new Uint8Array(size * size * 4), rnd = (i, j, s) => {
    let h = Math.imul(i + 1, 374761393) ^ Math.imul(j + 1, 668265263) ^ Math.imul(s + 1, 2147483629);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const layer = (channel, frequency, octaves, shape) => {
    const sum = new Float32Array(size * size);
    for (let o = 0, f = frequency, a = 1; o < octaves; o++, f *= 2, a *= .55) {
      const lattice = Float32Array.from({length: f * f}, (_, k) => rnd(k % f, k / f | 0, channel * 31 + o));
      for (let y = 0; y < size; y++) {
        const v = y / size * f, j = v | 0, w = v - j, t = w * w * (3 - 2 * w), r0 = j * f, r1 = (j + 1) % f * f;
        for (let x = 0; x < size; x++) {
          const u = x / size * f, i = u | 0, q = u - i, s = q * q * (3 - 2 * q), i1 = (i + 1) % f;
          const n = (lattice[r0 + i] * (1 - s) + lattice[r0 + i1] * s) * (1 - t) + (lattice[r1 + i] * (1 - s) + lattice[r1 + i1] * s) * t;
          sum[y * size + x] += a * (shape ? 1 - Math.abs(2 * n - 1) : n);
        }
      }
    }
    put(channel, sum);
  };
  const put = (channel, sum) => {
    let lo = Infinity, hi = -Infinity;
    for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let k = 0; k < sum.length; k++) data[k * 4 + channel] = (sum[k] - lo) / (hi - lo) * 255;
  };
  layer(0, 4, 6);
  layer(1, 5, 5, true);
  layer(2, 24, 4);
  const cells = 28, stones = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * cells, v = y / size * cells, i = u | 0, j = v | 0;
      let best = 2;
      for (let b = j - 1; b <= j + 1; b++) {
        for (let a = i - 1; a <= i + 1; a++) {
          const m = (a + cells) % cells, n = (b + cells) % cells;
          best = Math.min(best, Math.hypot(a + rnd(m, n, 7) - u, b + rnd(m, n, 8) - v));
        }
      }
      stones[y * size + x] = -best;
    }
  }
  put(3, stones);
  // Slopes of G and B per texture width, for shading without screen-space derivatives.
  const slopes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (i, j, c) => data[(((j + size) % size) * size + (i + size) % size) * 4 + c] / 255;
      [[1, 0], [2, 2]].forEach(([c, o]) => {
        const du = (at(x + 2, y, c) - at(x - 2, y, c)) * size / 4, dv = (at(x, y + 2, c) - at(x, y - 2, c)) * size / 4;
        slopes[(y * size + x) * 4 + o] = Math.max(0, Math.min(255, 127.5 + du * 127 / SLOPE));
        slopes[(y * size + x) * 4 + o + 1] = Math.max(0, Math.min(255, 127.5 + dv * 127 / SLOPE));
      });
    }
  }
  return [data, slopes].map(d => tiled(d, size));
}

const SLOPE = 40;
function tiled(data, size) {
  const t = new T.DataTexture(data, size, size);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function shadingUniforms() {
  const lit = new T.DataTexture(new Uint8Array([255]), 1, 1, T.RedFormat);
  lit.needsUpdate = true;
  const [grain, slopes] = grainTextures();
  return {grain: {value: grain}, slopes: {value: slopes}, shade: {value: lit}, extent: {value: new T.Vector2(1, 1)},
    wind: {value: 1}, gone: {value: new T.Vector2()}, body: {value: new T.Vector3()}, peek: {value: new T.Vector4()}, rain: {value: 0}, ripple: {value: 0},
    fire: {value: new T.Vector4()}, lamp: {value: new T.Vector4()}, beam: {value: new T.Vector3(0, 0, -1)}, sight: {value: new T.Vector4(1, 1, 1, 1)}, camp: {value: [new T.Vector4(), new T.Vector4(), new T.Vector4()]},
    mouthAt: {value: Array.from({length: 8}, () => new T.Vector4())}, mouthSize: {value: Array.from({length: 8}, () => new T.Vector4(0, 0, 0, 0))},
    indoors: {value: new T.Vector4(0, 0, 0, 0)}, within: {value: new T.Vector4(0, 0, 0, 0)},
    castYou: {value: null}, castOthers: {value: null}, youFrom: {value: new T.Matrix4()}, othersFrom: {value: new T.Matrix4()}, casting: {value: new T.Vector4()},
    inLake: {value: new T.Vector4()}, drink: {value: new T.Vector3(.35, .06, .06)}, film: {value: new T.Color(.1, .115, .045)}};
}

export const LIGHT = `
  uniform vec3 sunDir, sunColor, skyColor, fogColor;
  uniform float snowLine, autumn, dry, fresh, leaves, time, density, seaTop, flash, night;
  // gone: metres that the lakes have fallen, how far the streams have dried up (0-1).
  uniform sampler2D grain, shade; uniform vec2 extent, gone;
  // 0 where a mountain stands between this ground and the sun.
  float sunlit(vec3 p){ return texture2D(shade, vec2(p.x, -p.z) / extent).r; }
  // Grass through the year: fresh in spring, rusty in autumn (first high up), straw before the snow.
  // patches: see sward().
  vec3 grown(vec3 base, vec4 patches){
    base *= .66 + .68 * patches.w;
    base = mix(base, base * vec3(1.42, 1.2, 1.05), patches.z * .7);
    base = mix(base, dot(base, vec3(.4, .5, .1)) * vec3(.5, .8, .42), patches.y * .8);
    return mix(base, dot(base, vec3(.4, .5, .1)) * vec3(1.55, 1.02, .42), patches.x * (.42 + .48 * max(autumn, dry)));
  }
  vec3 meadow(vec3 base, float y){
    base = mix(base, base * vec3(.88, 1.22, .7), fresh);
    base = mix(base, base * vec3(1.75, .95, .55), autumn * mix(.3, 1., smoothstep(1250., 1700., y)));
    return mix(base, dot(base, vec3(.35, .5, .15)) * vec3(1.55, 1.24, .76), dry * .85);
  }
`;

// Positions relative to the camera: 32-bit floats are too coarse 30 km from the origin.
export const PROJECT = `
  varying vec3 vRel;
  vec4 project(vec3 world){ vRel = world - cameraPosition; return projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.); }`;

// Thickness of the sea of clouds in metres.
export const LAYER = 150;

// The underside of the sea of clouds in direction d: mountains fade into the same grey that the sky shows there.
export const CEILING = `
  vec3 ceiling(vec3 d){
    float up = max(d.y, 0.);
    vec2 q = cameraPosition.xz + d.xz / (up + .16) * 160.;
    float b = texture2D(grain, q / 1900. + time * .0006).r * .65 + texture2D(grain, q / 610. - time * .0009).r * .35;
    return fogColor * (mix(1., 1.2, smoothstep(0., .8, up)) + (b - .5) * .5 * smoothstep(.02, .35, up));
  }`;

// inLake: level of its surface (0: the camera is above water), light scattered per metre, how far
// the eye has got used to the dark; drink: light swallowed per metre.
export const SUNK = `
  uniform vec4 inLake; uniform vec3 drink;
  // Less than one step of brightness of the screen, different in every pixel: without it a dark gradient falls apart into bands.
  vec3 blend(vec3 c){
    vec2 q = gl_FragCoord.xy; float a = fract(52.9829189 * fract(dot(q, vec2(.06711056, .00583715)))), b = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453);
    return max(c + (a + b - 1.) / 255. * max(2.2 * pow(max(c, 0.), vec3(.55)), 1. / 12.92), 0.);
  }
  vec3 fading(){ return drink * 1.15 + inLake.y * .12; }        // of the daylight on its way down
  // Rays between the waves, where the sun gets through.
  float shafts(vec3 dir, float d){
    vec3 l = normalize(vec3(sunDir.x * .7, max(sunDir.y, .3), sunDir.z * .7)); float sum = 0., far = min(d, 15.), turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
    for (float i = 0.; i < 10.; i++) {
      vec3 q = cameraPosition + dir * far * (i + turn) / 10.; float h = max(inLake.x - q.y, 0.); vec2 at = q.xz + l.xz / l.y * h;
      sum += smoothstep(.62, 1., texture2D(grain, at / 9.7 + time * .011).g * .62 + texture2D(grain, at.yx / 4.3 - time * .017).g * .5) * exp(-h * .09);
    }
    return sum / 10.;
  }
  // Colour of d metres of water in direction dir.
  vec3 veil(vec3 dir, float d, float eye){
    vec3 k = fading(), b = max(drink + inLake.y - k * dir.y, .012);
    vec3 sun = sunColor * max(sunDir.y, 0.);
    return (sun * (.55 + 2.6 * shafts(dir, d) * (1. - exp(-d * .3))) + skyColor) * .125 * inLake.y * exp(-k * eye) * (1. - exp(-b * d)) / b * inLake.z;
  }`;

// 0 in the shadow of an animal or the hiker (see shadows.js); rel: place relative to the camera.
// casting: is there a picture of you, half its width in metres, and the same for the others.
const SHADOWS = `
  uniform sampler2DShadow castYou, castOthers; uniform mat4 youFrom, othersFrom; uniform vec4 casting;
  float peer(sampler2DShadow map, vec3 q, float soft){
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283;
    vec2 a = vec2(cos(turn), sin(turn)) * soft, b = vec2(-a.y, a.x);
    float sum = texture(map, vec3(q.xy + a, q.z)) + texture(map, vec3(q.xy - a, q.z)) + texture(map, vec3(q.xy + b, q.z)) + texture(map, vec3(q.xy - b, q.z));
    // All round lit or all round dark: only the edge of a shadow needs a closer look.
    if (sum < .01 || sum > 3.99) return sum / 4.;
    a = (a + b) * .5; b = vec2(-a.y, a.x);
    sum += texture(map, vec3(q.xy + a, q.z)) + texture(map, vec3(q.xy - a, q.z)) + texture(map, vec3(q.xy + b, q.z)) + texture(map, vec3(q.xy - b, q.z));
    return (sum + texture(map, q)) / 9.;
  }
  float uncovered(vec3 rel){
    float light = 1.;
    // Water scatters the light until no shadow is left.
    float murk = inLake.x > 0. ? exp(-max(inLake.x - rel.y - cameraPosition.y, 0.) * .3) : 1.;
    if (murk < .03) return 1.;
    if (casting.x > 0.) {
      vec3 q = (youFrom * vec4(rel, 1.)).xyz; vec2 e = abs(q.xy - .5);
      if (max(e.x, e.y) < .5 && q.z > 0.) {
        // The sun is a disc: the further away the ground, the softer and fainter the shadow.
        float away = max(q.z - .5, 0.) * casting.y * 3.;
        light = mix(peer(castYou, vec3(q.xy, min(q.z, .9999)), (.008 + away * .005) / casting.y / 2.), 1., smoothstep(12., 80., away));
      }
    }
    if (casting.z > 0.) {
      vec3 q = (othersFrom * vec4(rel, 1.)).xyz; vec2 e = abs(q.xy - .5);
      if (max(e.x, e.y) < .5 && q.z > 0. && q.z < 1.) light = min(light, peer(castOthers, q, .02 / casting.w / 2. + .0004));
    }
    return mix(1., light, murk);
  }`;

export const AIR = `${CEILING} ${SUNK} ${SHADOWS}
  // A campfire and a head torch: where they are in front of the camera, and how strong. sight: tangents of half
  // the field of view and the size of the picture, from which every pixel knows its own place.
  uniform vec4 fire, lamp, sight, indoors; uniform vec3 beam; float shone = 0.;
  vec3 lamps(){
    if (fire.w + lamp.w <= 0.) return vec3(0.);
    float z = 1. / gl_FragCoord.w;
    vec3 p = vec3((gl_FragCoord.xy / sight.zw * 2. - 1.) * sight.xy * z, -z), n = normalize(cross(dFdx(p), dFdy(p)) + vec3(0., 0., 1e-9)), light = vec3(0.);
    if (fire.w > 0.) { vec3 v = fire.xyz - p; float d = length(v); light += vec3(1., .42, .13) * fire.w * (.3 + .7 * max(dot(n, v) / d, 0.)) / (.5 + d * d * .16); }
    if (lamp.w > 0.) { vec3 v = p - lamp.xyz; float d = length(v), c = dot(v / d, beam); light += vec3(1., .97, .9) * lamp.w * (smoothstep(.8, .985, c) + .05 * smoothstep(.3, .9, c)) * (.35 + .65 * max(-dot(n, v) / d, 0.)) / (1. + d * d * .006); }
    shone = light.r;
    return light;
  }
  // Light of the sky and of the ground around (less blue than the sky itself), and of the lamps.
  // indoors: light inside a cave or a house, and whether one is there (only the shader of the hiker knows).
  vec3 ambient(){ vec3 near_ = lamps(); shone = max(shone, indoors.a * dot(indoors.rgb, vec3(1.))); return mix(mix(skyColor, vec3(dot(skyColor, vec3(.34))) * vec3(1.05, 1., .92), .5), indoors.rgb, indoors.a) + near_; }
  vec3 sunken(vec3 color, vec3 p){
    vec3 way = p - cameraPosition; float d = length(way), deep = max(inLake.x - p.y, 0.);
    // Lamps shine from here, not from above.
    float own = shone / (shone + dot(sunColor, vec3(.2)) + .3);
    color *= mix(exp(-fading() * deep), vec3(1.), own) * exp(-(drink + inLake.y) * d) * inLake.z;
    return blend(color + veil(way / max(d, .001), d, max(inLake.x - cameraPosition.y, 0.)));
  }
  // Aerial perspective, thinner higher up; in an inversion a sea of clouds fills the valleys.
  vec3 air(vec3 color, vec3 p){
    if (inLake.x > 0.) return sunken(color, p);
    float d = distance(cameraPosition, p);
    // Snow in full sun keeps its shapes instead of turning plain white.
    color = mix(color, 1. - .45 * exp(-(color - .55) / .45), step(.55, color));
    // The eye loses colours in the dark.
    float seen = dot(color, vec3(.3, .55, .15));
    color = mix(color, seen * vec3(.72, .92, 1.3), night * .7 * (1. - smoothstep(.08, .4, seen)) * (1. - smoothstep(.02, .3, shone)));
    color = mix(color * (1. + flash * 2.), fogColor, 1. - exp(-d * density * exp(-(p.y - 900.) / 2600.)));
    if (seaTop > 0.) {
      float billow = texture2D(grain, p.xz / 1400. + time * .0008).r * .7 + texture2D(grain, p.xz / 330.).r * .3;
      float eye = cameraPosition.y, y = p.y - (billow - .5) * 140., low = seaTop - ${LAYER}.;
      // How much of the way to p leads through the cloud.
      float inside = abs(y - eye) > 1. ? abs(clamp(y, low, seaTop) - clamp(eye, low, seaTop)) / abs(y - eye) : step(low, eye) * step(eye, seaTop);
      float veil = 1. - exp(-d * inside * .022), over = smoothstep(seaTop - 40., seaTop + 30., eye);
      veil = mix(veil, max(veil, smoothstep(seaTop + 25., seaTop - 90., y)), over);
      vec3 cloud = sunColor * (.22 + .12 * billow) + skyColor * .75;
      color = mix(color, mix(ceiling((p - cameraPosition) / d), cloud, smoothstep(low, seaTop, eye)), veil);
    }
    return color;
  }`;

// Plants open up in front of the lens and in a small window around the animal; they never vanish whole.
export const PEEK = `
  uniform vec4 peek; varying vec2 vMelt;
  float dither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
  // Two levels of detail share the pixels while one takes over from the other.
  void melt(){ float q = dither(); if (q >= vMelt.x || q < vMelt.y) discard; }
  void thin(float hide){ melt(); if (hide > dither()) discard; }
  void lens(){ thin(smoothstep(.5, .15, length(vRel))); }
  void open_(){
    float hide = smoothstep(.5, .15, length(vRel));
    if (peek.w > 0.) {
      vec3 b = peek.xyz - cameraPosition; float l2 = dot(b, b), t = dot(vRel, b) / l2, r = peek.w * (.3 + .7 * t);
      hide = max(hide, .9 * smoothstep(r * 1.3, r * .6, length(vRel - b * t)) * smoothstep(1., 1. - .5 * peek.w / sqrt(l2), t) * step(0., t));
    }
    thin(hide);
  }`;

// Boulders: a ball cut by a dozen planes that differ from stone to stone, with worn edges.
export const BOULDER = `
  float chance(float i, float seed){ return fract(sin(i * 12.9898 + seed * 78.233) * 43758.5453); }
  // v: direction from the middle; returns the point on the surface, n its normal, edge how close to a break.
  vec3 boulder(vec3 v, float seed, out vec3 n, out float edge){
    float sum = pow(.86, 40.), most = 0.; n = v * sum;
    for (float i = 0.; i < 12.; i++) {
      float a = chance(i, seed), b = chance(i + 31., seed), c = chance(i + 67., seed), turn = (i - 2. + (a - .5) * .8) * 1.5708;
      vec3 q = i < 1. ? vec3((a - .5) * .5, 1., (b - .5) * .5) : i < 2. ? vec3(0., -1., 0.)
        : i < 6. ? vec3(sin(turn), (b - .5) * .8, cos(turn)) : vec3(sin(a * 6.283), -.35 + 1.5 * b, cos(a * 6.283));
      q = normalize(q);
      float far = i < 1. ? .82 : i < 6. ? .7 + .26 * c : .8 + .18 * c, w = pow(max(dot(v, q), 0.) / far, 40.);
      sum += w; n += q * w; most = max(most, w);
    }
    n = normalize(n); edge = 1. - most / sum;
    return v * pow(sum, -1. / 40.);
  }`;

// Needs LIGHT.
export const SWARD = `
  vec2 hop(float k){ return fract(sin(vec2(k * 3.17 + .3, k * 7.31 + 1.7)) * 43.7); }
  // The grain read so that it never repeats, however far one sees: from another place in every patch, as below.
  vec4 loose(sampler2D map, vec2 p, vec2 dx, vec2 dy, float size, float seed){
    float s = 7.7 * size, l = textureGrad(grain, p / s + seed, dx / s, dy / s).r * 9., k = floor(l), f = smoothstep(.25, .75, l - k);
    return mix(textureGrad(map, p / size + hop(k + seed), dx / size, dy / size), textureGrad(map, p / size + hop(k + 1. + seed), dx / size, dy / size), f);
  }
  // What grows on open slopes, in patches drawn out downhill: rusty rushes on the ridges, dark bilberry lower down and
  // on the shady side, pale mat-grass in the sun, lush green in between. x, y, z: how much of the first three; w: streaks.
  vec4 sward(vec3 p, vec3 n, vec2 dx, vec2 dy, vec4 wide, vec4 mid){
    float a = atan(n.z, n.x) * 2.5465, k = floor(a), f = smoothstep(.15, .85, a - k), run = smoothstep(.02, .2, 1. - n.y), streak = 0.;
    for (float i = 0.; i < 2.; i++) {
      float t = (k + i) / 2.5465; vec2 down = vec2(cos(t), sin(t)); mat2 m = mat2(-down.y / 11., down.x / 130., down.x / 11., down.y / 130.);
      streak += (i < .5 ? 1. - f : f) * textureGrad(grain, m * p.xz + hop(mod(k + i, 16.)), m * dx, m * dy).r;
    }
    streak = mix(.5, streak, run);
    vec2 q = p.xz + 90. * (wide.gb - .5) + 22. * (mid.rg - .5);
    vec4 big = loose(grain, q, dx, dy, 370., .37), small = loose(grain, q, dx, dy, 83., .71);
    float edge = (streak - .5) * .55 + (mid.b - .5) * .3 + (small.g - .5) * .35, shade = -n.z / max(length(n.xz), .1) * run;
    return vec4(smoothstep(.02, .16, big.r - .5 + edge + clamp((p.y - 1900.) / 900., -.5, .16)),
      smoothstep(.03, .13, big.g - .5 + edge + .07 * shade) * smoothstep(1250., 1450., p.y) * smoothstep(2060., 1820., p.y),
      smoothstep(.04, .2, big.b - .5 - edge * .8 - .06 * shade), streak);
  }`;

export const ROCK = `${SWARD}
  varying vec3 vRel; uniform sampler2D slopes;
  vec3 rough(vec3 n, vec3 g){ return normalize(n - (g - n * dot(g, n))); }
  // The rock seen from one of three sides. Repeating pictures would show on a wall a kilometre wide,
  // so every patch of it reads them from another place, and neighbouring patches melt together.
  void side(vec2 p, vec2 dx, vec2 dy, float w, float steep, inout vec4 tones, inout vec4 marks, inout vec2 rise){
    if (w < .03) return;
    vec2 s = vec2(1., mix(1., .42, steep)) / 170., t = vec2(1., mix(1., .7, steep)) / 31.;
    float l = textureGrad(grain, p / 1370., dx / 1370., dy / 1370.).r * 9., k = floor(l), f = smoothstep(.2, .8, l - k);
    vec2 u = p * s, ux = dx * s, uy = dy * s, o = hop(k), q = hop(k + 1.);
    vec4 a = mix(textureGrad(grain, u + o, ux, uy), textureGrad(grain, u + q, ux, uy), f);
    vec2 ga = mix(textureGrad(slopes, u + o, ux, uy).xy, textureGrad(slopes, u + q, ux, uy).xy, f) - .5;
    l = a.r * 9.; k = floor(l); f = smoothstep(.2, .8, l - k); o = hop(k + .5); q = hop(k + 1.5);
    u = p * t; ux = dx * t; uy = dy * t;
    vec4 b = mix(textureGrad(grain, u + o, ux, uy), textureGrad(grain, u + q, ux, uy), f);
    vec2 gb = mix(textureGrad(slopes, u + o, ux, uy).xy, textureGrad(slopes, u + q, ux, uy).xy, f) - .5;
    ux = dx / 5.3; uy = dy / 5.3; u = p / 5.3;
    vec4 c = mix(textureGrad(grain, u + o, ux, uy), textureGrad(grain, u + q, ux, uy), f);
    vec2 gc = mix(textureGrad(slopes, u + o, ux, uy).xy, textureGrad(slopes, u + q, ux, uy).xy, f) - .5;
    vec4 e = textureGrad(grain, p / 1.3, dx / 1.3, dy / 1.3), ge = textureGrad(slopes, p / 1.3, dx / 1.3, dy / 1.3) - .5;
    // Dark streaks where water runs down.
    vec2 r = vec2(1. / 23., 1. / 210.);
    float wet = steep * smoothstep(.5, .85, textureGrad(grain, p * r + o, dx * r, dy * r).g) * smoothstep(.35, .6, a.b);
    tones += w * vec4(a.r, b.r, c.b, e.b);
    marks += w * vec4(b.g, c.g, b.b, wet);
    rise += w * ${2 * SLOPE}. * (ga * s * 5. + gb * t * 1.3 + gc / 5.3 * .16 + (ge.xy + ge.zw * .5) / 1.3 * .035);
  }
  // Colour of bare rock and the slopes of its ribs and cracks (rise per metre).
  // dx, dy: change of the position from pixel to pixel.
  vec3 rock(vec3 p, vec3 n, vec3 dx, vec3 dy, out vec3 g){
    vec3 w = n * n; w *= w; w /= w.x + w.y + w.z;
    vec4 tones = vec4(0.), marks = vec4(0.); vec2 x = vec2(0.), y = vec2(0.), z = vec2(0.);
    side(p.zy, dx.zy, dy.zy, w.x, 1., tones, marks, x);
    side(p.xz, dx.xz, dy.xz, w.y, 0., tones, marks, y);
    side(p.xy, dx.xy, dy.xy, w.z, 1., tones, marks, z);
    g = vec3(y.x + z.x, x.y + z.y, x.x + y.y);
    float tone = dot(tones, vec4(.4, .28, .2, .12));
    vec3 colour = mix(vec3(.095, .096, .098), vec3(.315, .305, .285), smoothstep(.3, .68, tone));
    colour = mix(colour, vec3(.21, .215, .11), .4 * smoothstep(.5, .75, marks.z) * smoothstep(.45, .7, tones.x));   // lichen
    colour *= 1. - .5 * marks.w;
    return colour * mix(1.08, .5, smoothstep(.62, .95, marks.x) * .6 + smoothstep(.65, .95, marks.y) * .4) * (.8 + .4 * tones.w);
  }`;
