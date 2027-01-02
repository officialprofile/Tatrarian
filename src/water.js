// Lakes that mirror the mountains, streams that run downhill, spray under the waterfalls.
import * as T from 'three';
import {LIGHT, AIR, PROJECT} from './shading.js';

// 1 when lakes and streams are hard (terrain.frozen in main.js): nothing moves on them any more.
const FROZEN = 'float frozen(){ return smoothstep(1100., 975., snowLine); }';

// The water surface as premultiplied colour and opacity. (Multiply by the opacity again only after the
// colour-space conversion: the blending happens in sRGB.)
export const WATER = `
  uniform sampler2D heights, groundMap, reliefMap, slopes;
  uniform vec3 zenith, body; uniform float clouds, rain, ripple, wind;
  vec3 skyTo(vec3 d){
    vec3 c = mix(fogColor, zenith, pow(max(d.y, 0.), .55));
    return mix(c, fogColor * .75 + sunColor * .2 * (1. - clouds), clouds * .55);
  }
  ${FROZEN}
  // The mirrored ray walks over the 20 m relief until it meets a mountain or a forest.
  vec3 mirror(vec3 p, vec3 d){
    float t = 9., last = 0.; bool hit = false; vec3 q;
    for (int i = 0; i < 27; i++) {
      q = p + d * t;
      if (q.y > 2700.) break;
      if (q.y < textureLod(heights, vec2(q.x, -q.z) / extent, 0.).r) { hit = true; break; }
      last = t; t *= 1.26;
    }
    if (!hit) return skyTo(d);
    for (int i = 0; i < 4; i++) {
      float m = (last + t) * .5; q = p + d * m;
      if (q.y < textureLod(heights, vec2(q.x, -q.z) / extent, 0.).r) t = m; else last = m;
    }
    vec2 uv = vec2(q.x, -q.z) / extent;
    vec4 g = textureLod(groundMap, uv, 0.), r = textureLod(reliefMap, uv, 0.);
    vec3 n = vec3(r.x * 2.008 - 1.004, 0., r.y * 2.008 - 1.004);
    n.y = sqrt(max(.02, 1. - dot(n, n)));
    float wall = smoothstep(.27, .4, 1. - n.y);
    vec3 c = mix(g.rgb * 1.1, vec3(.24, .235, .22), max(wall, g.a * .7));
    c = mix(c, vec3(.03, .048, .022), smoothstep(.08, .3, r.b));
    c = mix(c, vec3(.55, .59, .66), smoothstep(snowLine - 120., snowLine + 160., q.y) * smoothstep(.5, .74, n.y));
    c *= sunColor * max(dot(n, sunDir), 0.) * textureLod(shade, uv, 0.).r + ambient() * (.4 + .5 * n.y);
    return mix(c, fogColor, 1. - exp(-t * density * .7));
  }
  // Rings of raindrops: one drop per cell and beat.
  vec2 drops(vec2 q, float beat){
    vec2 id = floor(q), f = fract(q) - .5; float n = floor(beat + fract(id.x * .37 + id.y * .71)), k = fract(beat + fract(id.x * .37 + id.y * .71));
    vec2 at = f - (fract(sin(vec2(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1))) + n) * 4375.5) - .5) * .5;
    float r = length(at);
    return at / max(r, .01) * sin((r - k * .45) * 55.) * smoothstep(.09, 0., abs(r - k * .45)) * (1. - k);
  }
  // A tile of noise read from another place wherever key passes a whole number, so that it never repeats in rows.
  vec2 leap(float k){ return fract(sin(vec2(k * 5.13 + .7, k * 2.71 + 3.1)) * 91.7); }
  vec4 roam(sampler2D map, vec2 u, float key){
    float k = floor(key); vec2 dx = dFdx(u), dy = dFdy(u);
    return mix(textureGrad(map, u + leap(k), dx, dy), textureGrad(map, u + leap(k + 1.), dx, dy), smoothstep(.25, .75, key - k));
  }
  // Ice in winter: snow blown into drifts, and swept places where the dark ice shows with its cracks and bubbles.
  vec3 iced(vec2 q, float depth, float d, float lit, vec3 view, vec3 seen){
    vec2 u = mat2(.8, .6, -.6, .8) * q, w = mat2(.28, .96, -.96, .28) * q;            // u.x runs with the wind
    vec4 a = roam(grain, w / 290., texture2D(grain, q / 910.).r * 7.);
    vec4 b = roam(grain, (u + (a.br - .5) * 46.) / vec2(118., 61.), a.r * 9.), c = roam(grain, (u + (b.br - .5) * 9.) / vec2(31., 9.), b.r * 8.);
    vec4 e = roam(grain, w / 4.3, c.r * 6.);
    float bare = (a.r - .5) * 1.25 + (b.r - .5) * .95 + (c.r - .5) * .4 + (e.r - .5) * .12;
    bare = smoothstep(.10, .19, bare) * smoothstep(.15, 1.1, depth);
    vec2 rise = (roam(slopes, u / vec2(27., 7.), b.r * 8.).zw - .5) * vec2(.2, .8) + (roam(slopes, u / vec2(6.1, 2.3), c.r * 6.).zw - .5) * vec2(.12, .3) * exp(-d / 120.);
    vec3 n = normalize(vec3(-dot(rise, vec2(.8, -.6)), 1., -dot(rise, vec2(.6, .8))));
    vec3 snow = vec3(.55, .59, .66) * (.93 + .1 * b.b + .06 * e.b) * (sunColor * max(dot(n, sunDir), 0.) * lit + ambient() * (.98 + dot(rise, vec2(.5, .25))));
    if (bare < .004) return snow;
    // Long cracks where two noises are equal, and a finer net of them.
    float near = exp(-d / 170.);
    float x = roam(grain, w / 43., a.r * 7.).r - texture2D(grain, u / 37.).r, y = roam(grain, u / 15., b.r * 6.).r - texture2D(grain, w / 11.).r;
    float cracks = max(smoothstep(.009, .001, abs(x)), smoothstep(.011, .002, abs(y)) * .5) * near;
    float bubbles = smoothstep(.84, .95, roam(grain, w / 1.7, c.r * 7.).a) * smoothstep(.45, .7, c.b) * exp(-d / 14.);
    vec3 ice = mix(vec3(.05, .105, .115), vec3(.012, .036, .05), smoothstep(.4, 5., depth)) * (.6 + .8 * b.b);
    ice = mix(ice, vec3(.3, .4, .44), clamp(cracks * .75 + bubbles * .5 + smoothstep(.5, .8, c.b) * .12, 0., 1.));
    ice *= sunColor * max(sunDir.y, 0.) * lit + ambient();
    ice = mix(ice, seen, .03 + .72 * pow(1. - max(view.y, 0.), 4.));
    return mix(snow, ice, bare);
  }
  vec4 lake(vec3 p, float depth){
    float d = distance(cameraPosition, p), lit = sunlit(p) * uncovered(p - cameraPosition), ice = frozen();
    vec3 view = normalize(cameraPosition - p);
    vec2 q = p.xz, breeze = vec2(.8, .6) * time;
    vec4 broad = texture2D(grain, q / 260. + breeze * .004);
    float force = (.35 + .65 * wind) * smoothstep(.1, .8, depth) * (.35 + 1.1 * broad.r);
    vec2 w = (texture2D(slopes, q / 21. + breeze * .021).zw + texture2D(slopes, q.yx / 13. - breeze * .026).wz - 1.) * .30;
    w += (texture2D(slopes, q / 5.1 + breeze.yx * .07).zw + texture2D(slopes, q.yx / 3.3 - breeze * .085).wz - 1.) * .36;
    w *= force;
    if (rain > .01 && d < 60.) w += (drops(q * 1.6, time * 1.7) + drops(q * 2.3 + 7.3, time * 2.1)) * .5 * min(rain, 1.) * (1. - d / 60.);
    vec2 away = q - body.xz; float r = length(away);
    if (ripple > .01 && r < 14.) w += away / max(r, .05) * sin(r * 5.5 - time * 7.) * exp(-r * .38) * ripple * smoothstep(.1, .5, r) * .28;
    w *= 1. - ice;
    vec3 n = normalize(vec3(-w.x, 1., -w.y));
    float cosine = max(dot(view, n), .02), fresnel = .02 + .98 * pow(1. - cosine, 5.);
    vec3 out_ = reflect(-view, n); out_.y = abs(out_.y) + .004;
    vec3 seen = mirror(p, normalize(out_));
    // Emerald close to the shore, blue-green where it is deep.
    float through = exp(-max(depth, 0.) * .62 / max(view.y, .25));
    vec3 deep = mix(vec3(.018, .115, .10), vec3(.006, .045, .06), smoothstep(.8, 7., depth)) * (sunColor * .55 * lit + ambient() * 1.1);
    float shine = mix(700., 130., smoothstep(20., 500., d));
    // Close by the waves break up the sun themselves. Further away they are finer than a pixel: sparks, and in the end a pale sheen.
    vec2 turned = mat2(.81, .59, -.59, .81) * q;
    float spark = smoothstep(.3, .42, texture2D(grain, turned / 23. + breeze * .02).b * texture2D(grain, q.yx / 8.1 - breeze * .04).r) * smoothstep(.3, .7, texture2D(grain, turned.yx / 61. + breeze * .01).r + .15);
    float broken = mix(1., mix(.06 + .7 * spark, .05, smoothstep(500., 1500., d)), smoothstep(40., 200., d));
    vec3 glint = sunColor * lit * pow(max(dot(normalize(out_), sunDir), 0.), shine) * shine * .012 * broken;
    float alpha = 1. - through * (1. - fresnel);
    vec3 color = mix(deep * (1. - through), seen, fresnel) + glint;
    // Lapping foam along the shore.
    float lap = depth - .05 - .035 * sin(time * 1.1 + broad.b * 30.) , froth = texture2D(grain, q / 1.7 + breeze * .02).b;
    float foam = smoothstep(.07, .0, abs(lap)) * smoothstep(.45, .75, froth) * .5 * min(wind, 1.6);
    color = mix(color, vec3(.7) * (sunColor * .5 * lit + ambient()), foam); alpha = mix(alpha, 1., foam);
    if (ice > 0.) { color = mix(color, iced(q, depth, d, lit, view, seen), ice); alpha = mix(alpha, 1., ice); }
    alpha *= smoothstep(-.02, .06, depth);
    return vec4(color * smoothstep(-.02, .06, depth), alpha);
  }`;

// The surface from below: the world above squeezed into a round window, and around it the mirrored deep.
const BELOW = `
  vec3 surface(vec3 p){
    vec3 d = normalize(p - cameraPosition); vec2 q = p.xz, breeze = vec2(.8, .6) * time;
    vec2 w = (texture2D(slopes, q / 21. + breeze * .021).zw + texture2D(slopes, q.yx / 13. - breeze * .026).wz - 1.) * .3 + (texture2D(slopes, q / 5.1 + breeze.yx * .07).zw + texture2D(slopes, q.yx / 3.3 - breeze * .085).wz - 1.) * .36;
    w *= .3 + .6 * wind;
    if (rain > .01) w += (drops(q * 1.6, time * 1.7) + drops(q * 2.3 + 7.3, time * 2.1)) * .5 * min(rain, 1.);
    vec3 n = normalize(vec3(-w.x, 1., -w.y)), r = refract(d, -n, 1.333), back = reflect(d, -n);
    vec3 deep = veil(normalize(vec3(back.x, min(back.y, -.05), back.z)), 60., 0.) / inLake.z;
    if (dot(r, r) < .1) return deep;
    r = normalize(vec3(r.x, max(r.y, .01), r.z));
    vec3 seen = mirror(p, r) + sunColor * (pow(max(dot(r, sunDir), 0.), 900.) * 14. + pow(max(dot(r, sunDir), 0.), 24.) * .5);
    return mix(seen, deep, .02 + .98 * pow(1. - r.y, 5.));
  }`;

export const blend = {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4};

export function lakeMaterial(uniforms) {
  return new T.ShaderMaterial({...blend, uniforms, side: T.DoubleSide,
    vertexShader: `uniform vec2 gone; ${PROJECT} attribute float depth; varying vec3 vWorld; varying float vDepth;
      void main(){ vWorld = position; vWorld.y -= gone.x; vDepth = depth - gone.x; gl_Position = project(vWorld); }`,
    fragmentShader: `${LIGHT} ${AIR} ${WATER} ${BELOW} varying vec3 vWorld; varying float vDepth;
      void main(){
        if (vDepth < -.02) discard;
        if (inLake.x > 0.) {
          gl_FragColor = vec4(sunken(surface(vWorld), vWorld), 1.);
          #include <colorspace_fragment>
          return;
        }
        vec4 w = lake(vWorld, vDepth);
        float alpha = max(w.a, min(1., max(w.r, max(w.g, w.b))));      // glints stay bright in the shallows
        gl_FragColor = vec4(air(w.rgb / max(alpha, .01), vWorld), 1.);
        #include <colorspace_fragment>
        gl_FragColor *= alpha;
      }`});
}

// Water surface of one terrain tile: every cell with a known water level.
export function lakeGeometry(tile, cells, cell) {
  const side = cells + 3, at = new Int32Array(side * side).fill(-1), position = [], depth = [], index = [], {level, height} = tile;
  const vertex = k => {
    if (at[k] < 0) {
      at[k] = depth.length;
      position.push(tile.x + (k % side - 1) * cell, level[k], -(tile.n + ((k / side | 0) - 1) * cell));
      depth.push(level[k] - height[k]);
    }
    return at[k];
  };
  for (let j = 1; j <= cells; j++) {
    for (let i = 1; i <= cells; i++) {
      const k = j * side + i, corner = [k, k + 1, k + side, k + side + 1];
      if (corner.some(c => Number.isNaN(level[c])) || corner.every(c => height[c] > level[c])) continue;
      const [a, b, c, d] = corner.map(vertex);
      // The same diagonal as in the terrain mesh.
      index.push(...(i + j) & 1 ? [a, b, c, b, d, c] : [a, b, d, a, d, c]);
    }
  }
  if (!index.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

// ---- streams ----
const NEAR = 900, STEP = 1.5, CLOSE = 80, CLOSE_STEP = .5, FADE = [58, 76], BACKWATER = 60;      // metres

// Two copies of the pattern slide downstream in turns, so it never tears.
const SLIDING = `
  vec4 sliding(sampler2D map, vec2 st, float speed, vec2 scale, float beat){
    float a = fract(time / beat), b = fract(time / beat + .5);
    vec4 A = texture2D(map, (st - vec2(0., speed * beat * a)) / scale), B = texture2D(map, (st - vec2(0., speed * beat * b)) / scale + vec2(.37, .61));
    return speed > 0. ? mix(B, A, 1. - abs(2. * a - 1.)) : A;
  }`;

// WAVES: the fine surface close by, which really rises and falls.
// flow: across (-1..1), along (m), speed, whiteness; dir: down the stream; rock: a stone just below, a stone just above this point.
const streamVertex = `${LIGHT} ${PROJECT} ${SLIDING} ${FROZEN}
  attribute vec4 flow; attribute float half_;
  varying vec3 vWorld; varying vec4 vFlow; varying float vHalf; uniform float wind;
  #ifdef WAVES
    attribute vec3 dir; attribute vec2 rock; varying vec3 vUp; varying vec3 vRise;
    float amp(){ return min(.42, (.05 + .075 * flow.z) * min(1., half_ / 1.1)) * (1. + .5 * flow.w); }
    // Humps standing over hidden stones, smaller waves running down with the water.
    float wave(vec2 st){
      float run = 1. - frozen(), u = st.x / half_;
      float h = (texture2D(grain, st / vec2(9., 12.)).r - .5) * 1.7 + (texture2D(grain, st / vec2(3.4, 4.6) + .31).r - .5) * .9;
      h += (sliding(grain, st, flow.z * .55, vec2(6., 7.5), 1.9).r - .5) * 1.3 + (sliding(grain, st + 5.3, flow.z * .9, vec2(2.1, 2.7), .9).r - .5) * .7;
      return h * run * (1. - .75 * u * u);
    }
  #endif
  void main(){
    vWorld = position; vFlow = flow; vHalf = half_;
    #ifdef WAVES
      vec2 st = vec2(flow.x * half_, flow.y); float a = amp() * (1. - smoothstep(${FADE[0] - 25}., ${FADE[1]}., distance(cameraPosition, position))), h = wave(st), e = .22;
      float x = (wave(st + vec2(e, 0.)) - h) / e * a, y = (wave(st + vec2(0., e)) - h) / e * a;
      // Water piles up in front of a stone and drops behind it.
      float pile = rock.x * min(.3, .05 * flow.z + .02) - rock.y * min(.16, .03 * flow.z);
      vec3 ahead = normalize(dir), across = normalize(cross(ahead, vec3(0., 1., 0.))), up = cross(across, ahead);
      vWorld.y += h * a + a * .3 + pile * step(.001, a);
      vUp = normalize(up - across * x - ahead * (y - rock.x * .25)); vRise = vec3(h, rock * step(.001, a));
    #endif
    gl_Position = project(vWorld);
  }`;
const streamFragment = `${LIGHT} ${AIR} ${WATER} ${SLIDING}
  varying vec3 vWorld, vRel; varying vec4 vFlow; varying float vHalf;
  #ifdef WAVES
    varying vec3 vUp; varying vec3 vRise;
  #endif
  void main(){
    float d = distance(cameraPosition, vWorld), speed = vFlow.z, white = vFlow.w, lit = sunlit(vWorld) * uncovered(vRel), ice = frozen();
    vec2 st = vec2(vFlow.x * vHalf, vFlow.y);
    float run = 1. - ice;
    vec4 streaks = sliding(grain, st, speed * run, vec2(1.9, mix(3., 11., white)), 1.3), fine = sliding(grain, st, speed * 1.25 * run, vec2(.8, mix(1.1, 4.5, white)), .9);
    vec4 tilt = sliding(slopes, st, speed * run, vec2(2.3, 3.4), 1.1);
    vec3 view = normalize(cameraPosition - vWorld), n = normalize(vec3((tilt.z - .5) * 1.1, 1., (tilt.w - .5) * 1.1));
    float crest = 0., stir = 0.;
    #ifdef WAVES
      vec4 small = sliding(slopes, st + 1.7, speed * 1.1 * run, vec2(.9, 1.2), .7);
      n = normalize(vUp + vec3((tilt.z - .5) * .8 + (small.z - .5) * .5, 0., (tilt.w - .5) * .8 + (small.w - .5) * .5));
      crest = smoothstep(.1, .75, vRise.x); stir = max(vRise.y * .75, vRise.z);
    #endif
    float body_ = streaks.r * .6 + fine.b * .5 + fine.r * .12;
    float foam = smoothstep(mix(.92, .42, white), mix(1.1, .72, white), body_ + crest * .22 * smoothstep(.8, 2.4, speed) + stir * .42) * mix(.55, 1., max(white, stir));
    foam += .35 * smoothstep(.55, .95, abs(vFlow.x)) * smoothstep(.5, .75, fine.b) * smoothstep(.04, .2, white + speed * .06);
    float fresnel = .03 + .97 * pow(1. - max(dot(view, n), 0.), 5.);
    vec3 out_ = reflect(-view, n); out_.y = abs(out_.y) + .01;
    vec3 water = mix(vec3(.022, .075, .075), vec3(.05, .12, .115), streaks.b) * (sunColor * .5 * lit + ambient());
    vec3 seen = skyTo(out_) * vec3(.42, .46, .46);
    #ifdef WAVES
      seen = mix(seen, mirror(vWorld, normalize(out_)), .8);
      // Light shines through the crests.
      water *= .75 + .5 * smoothstep(-.6, .5, vRise.x);
      water += vec3(.03, .12, .1) * crest * (sunColor * lit * (.35 + .8 * pow(max(dot(-view, sunDir), 0.), 2.)) + ambient() * .4);
    #endif
    vec3 color = mix(water, seen, fresnel);
    // From afar the ripples are finer than a pixel: they scatter the sun, so that a whole reach never flashes white.
    float scatter = smoothstep(40., 400., d);
    color += sunColor * lit * pow(max(dot(normalize(out_), sunDir), 0.), mix(90., 24., scatter)) * mix(.9, .09, scatter);
    vec3 froth = vec3(.5, .55, .59) * (.35 + .85 * fine.b * streaks.r * 2.) * (sunColor * (.2 + .35 * max(dot(n, sunDir), 0.)) * lit + ambient());
    color = mix(color, froth, clamp(foam, 0., 1.));
    color = mix(color, mix(vec3(.3, .42, .5), vec3(.55, .59, .66), streaks.r) * (sunColor * max(sunDir.y, 0.) * lit + ambient()), ice);
    float ragged = abs(vFlow.x) + (texture2D(grain, vWorld.xz / 6.).r - .5) * .6 + (streaks.r - .5) * .15 + gone.y * 1.4;
    float alpha = smoothstep(1., .7, ragged) * smoothstep(1., .9, abs(vFlow.x)) * mix(.55, 1., clamp(foam + fresnel + ice + crest * .15, 0., 1.)) * (1. - smoothstep(${NEAR - 300}., ${NEAR - 50}., d));
    // The fine surface close by and the plain one further away take over from each other.
    float far = smoothstep(${FADE[0]}., ${FADE[1]}., d);
    #ifdef WAVES
      alpha *= 1. - far;
    #else
      alpha *= far;
    #endif
    if (alpha < .004) discard;
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor *= alpha;
  }`;

// Spray: soft puffs thrown up where the water lands.
const mistVertex = `${PROJECT}
  attribute vec4 puff; uniform vec2 gone; uniform float time, wind, snowLine, pixels; ${FROZEN} varying float vFade; varying vec3 vWorld;
  void main(){
    float k = fract(time * (.16 + .12 * puff.x) + puff.y), run = 1. - frozen();
    vec3 p = position;
    p.x += (puff.x - .5) * puff.w * 2. + k * 1.6 * wind;
    p.z += (puff.z - .5) * puff.w * 2. + k * .7 * wind;
    p.y += (.15 + k * (1.1 + puff.z)) * puff.w * .8;
    vWorld = p; vFade = sin(k * 3.1416) * run * (1. - gone.y);
    gl_Position = project(p);
    gl_PointSize = min(pixels * puff.w * (.5 + 1.1 * k) / gl_Position.w, 420.);
  }`;
const mistFragment = `${LIGHT} ${AIR} varying float vFade; varying vec3 vWorld;
  void main(){
    vec2 q = gl_PointCoord - .5; float a = smoothstep(.5, .05, length(q)) * vFade * .16;
    a *= .4 + 1.2 * texture2D(grain, gl_PointCoord * .3 + vWorld.xz * .01).r;
    vec3 c = vec3(.6, .65, .7) * (sunColor * .3 * sunlit(vWorld) + ambient() * .9);
    gl_FragColor = vec4(air(c, vWorld), 1.);
    #include <colorspace_fragment>
    gl_FragColor *= a;
  }`;

// solid(x, n): height of the ground or of the stone lying there.
export function createStreams(scene, terrain, uniforms, streams, solid) {
  const {size, height, level, chunks} = terrain, lists = new Map(), live = new Map(), pixels = {value: 900}, cells = new Map(), closeUp = new Map();
  streams.forEach((s, w) => s.p.forEach((p, i) => {
    if (!i) return;
    const q = s.p[i - 1], key = Math.floor((p[1] + q[1]) / 2 / size) * terrain.meta.nx + Math.floor((p[0] + q[0]) / 2 / size);
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push([w, i]);
    // The same pieces of stream sorted into small squares; long pieces belong to several.
    const n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 20);
    for (let k = 0; k <= n; k++) {
      const cell = `${Math.floor((q[0] + (p[0] - q[0]) * k / n) / CLOSE)}_${Math.floor((q[1] + (p[1] - q[1]) * k / n) / CLOSE)}`;
      if (!cells.has(cell)) cells.set(cell, []);
      const list = cells.get(cell);
      if (!list.length || list.at(-1)[0] !== w || list.at(-1)[1] !== i) list.push([w, i]);
    }
  }));
  const [water, waves] = ['', '#define WAVES\n'].map(d => new T.ShaderMaterial({...blend, uniforms, vertexShader: d + streamVertex, fragmentShader: d + streamFragment, side: T.DoubleSide}));
  const spray = new T.ShaderMaterial({...blend, uniforms: {...uniforms, pixels}, vertexShader: mistVertex, fragmentShader: mistFragment});

  // Points every STEP metres along part of a stream (a smooth curve through the mapped points).
  function course({p, w}, from, to, spacing) {
    const out = [], at = i => p[Math.max(0, Math.min(p.length - 1, i))];
    let v = 0;
    for (let i = 1; i <= to; i++) {
      const a = at(i - 2), b = at(i - 1), c = at(i), d = at(i + 1), length = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (i >= from) {
        const n = Math.max(1, Math.ceil(length / spacing));
        for (let k = i === from ? 0 : 1; k <= n; k++) {
          const t = k / n, m = [0, 1].map(o => {
            const s0 = (c[o] - a[o]) / 2, s1 = (d[o] - b[o]) / 2, limit = q => Math.max(-length, Math.min(length, q));
            return (2 * t ** 3 - 3 * t * t + 1) * b[o] + (t ** 3 - 2 * t * t + t) * limit(s0) + (3 * t * t - 2 * t ** 3) * c[o] + (t ** 3 - t * t) * limit(s1);
          });
          out.push({i, x: m[0], n: m[1], v: v + length * t, w: w[0] + (w[1] - w[0]) * (i - 1 + t) / (p.length - 1)});
        }
      }
      v += length;
    }
    return out;
  }

  // cell: a small square to be built finely, with everything the waves need.
  function build(list, cell) {
    const position = [], flow = [], half = [], dir = [], rock = [], index = [], puffs = [], base = [], across = cell ? [-1, -.8, -.6, -.4, -.2, 0, .2, .4, .6, .8, 1] : [-1, -.5, 0, .5, 1], wide = across.length;
    const inside = q => q.x >= cell[0] * CLOSE && q.x < (cell[0] + 1) * CLOSE && q.n >= cell[1] * CLOSE && q.n < (cell[1] + 1) * CLOSE;
    for (let a = 0; a < list.length;) {
      let b = a;
      while (b + 1 < list.length && list[b + 1][0] === list[a][0] && list[b + 1][1] === list[b][1] + 1) b++;
      // Farther than is drawn here, to know how high the water stands.
      const {p} = streams[list[a][0]], last = list[b][1];
      let end = last;
      for (let more = 0; more < BACKWATER && end < p.length - 1; end++) {
        const [x, n] = p[end + 1];
        if (!terrain.detail(Math.floor(x / size), Math.floor(n / size))) break;
        more += Math.hypot(x - p[end][0], n - p[end][1]);
      }
      const line = course(streams[list[a][0]], list[a][1], end, cell ? CLOSE_STEP : STEP), far = cell ? 6 : 2;
      a = b + 1;
      // Water does not climb: before a sill, or a lake, it stands as high as that.
      for (let i = line.length - 1, over = -Infinity; i >= 0; i--) {
        const q = line[i], bed = height(q.x, q.n);
        q.y = over = Math.max(bed, over, level(q.x, q.n) - .2);
        q.pool = q.y - bed;
      }
      // The current changes gradually, even where the ground breaks from one plane to the next.
      const smoothly = 4 * far, fallAt = i => { const p = line[Math.max(0, i - far)], q = line[Math.min(line.length - 1, i + far)]; return Math.max(0, (p.y - q.y) / (Math.hypot(q.x - p.x, q.n - p.n) || 1)); }, raw = line.map((_, i) => fallAt(i));
      for (let pass = 0; pass < 2; pass++) { let sum = 0, count = 0; const from = raw.slice(); for (let i = -smoothly; i < line.length; i++) { if (i + smoothly < line.length) { sum += from[i + smoothly]; count++; } if (i - smoothly - 1 >= 0) { sum -= from[i - smoothly - 1]; count--; } if (i >= 0) raw[i] = sum / count; } }
      let fall = null;
      line.forEach((q, i) => {
        if (q.i > last) return;
        const back = line[Math.max(0, i - far)], ahead = line[Math.min(line.length - 1, i + far)], run = Math.hypot(ahead.x - back.x, ahead.n - back.n) || 1;
        const slope = raw[i], tx = (ahead.x - back.x) / run, tn = (ahead.n - back.n) / run;
        const steep = T.MathUtils.smoothstep(slope, .5, 1.3), hw = q.w * .5 * (1 + .25 * Math.sin(q.v * .31) + .8 * steep) + .15, deep = Math.min(.4, .12 + .1 * hw), first = position.length / 3;
        for (const u of across) {
          const x = q.x + tn * u * hw, n = q.n - tx * u * hw, g = height(x, n);
          // Level from bank to bank and thin at the edges; higher ground simply stands out of it.
          position.push(x, Math.min(q.y + deep, g + .06 + (deep + q.pool + steep * .3) * (1 - u ** 4)), -n);
          flow.push(u, q.v, .55 + 4.2 * Math.sqrt(Math.min(slope, 2.4)), T.MathUtils.smoothstep(slope, .06, .85));
          half.push(hw);
          if (!cell) continue;
          const y = position[position.length - 2], stone = m => solid(x + tx * m, n + tn * m) > y + .02 ? 1 : 0;
          dir.push(tx, -slope, -tn);
          rock.push(Math.max(stone(.45), stone(.85) * .6), Math.max(stone(-.5), stone(-1) * .8, stone(-1.6) * .5));
        }
        if (i && (!cell || inside(q))) for (let k = 0; k < wide - 1; k++) index.push(first + k - wide, first + k - wide + 1, first + k, first + k - wide + 1, first + k + 1, first + k);
        if (cell) return;
        if (slope > .8) fall ??= {top: q.y};
        else if (fall && slope < .35) {
          const drop = fall.top - q.y;
          for (let k = 0; drop > 5 && k < 8 + Math.min(14, drop / 3); k++) {
            const up = Math.random() ** 3 * drop * .4, r = Math.min(4, 1 + q.w * .3 + drop * .04);
            base.push(q.x - tx * up / Math.max(slope, .8), q.y + up, -(q.n - tn * up / Math.max(slope, .8)));
            puffs.push(Math.random(), Math.random(), Math.random(), r);
          }
          fall = null;
        }
      });
    }
    const made = [];
    const add = (object, attributes) => {
      for (const [name, data, n] of attributes) object.geometry.setAttribute(name, new T.Float32BufferAttribute(data, n));
      object.geometry.computeBoundingSphere();
      object.geometry.boundingSphere.radius += 8;
      scene.add(object);
      made.push(object);
      return object;
    };
    if (index.length) {
      const g = new T.BufferGeometry();
      g.setIndex(index);
      add(new T.Mesh(g, cell ? waves : water), [['position', position, 3], ['flow', flow, 4], ['half_', half, 1], ...cell ? [['dir', dir, 3], ['rock', rock, 2]] : []]).renderOrder = 2;
    }
    if (puffs.length) add(new T.Points(new T.BufferGeometry(), spray), [['position', base, 3], ['puff', puffs, 4]]).renderOrder = 4;
    return made;
  }

  const free = (map, key) => { for (const m of map.get(key).made) { scene.remove(m); m.geometry.dispose(); } map.delete(key); };
  // Call every frame; builds at most one piece of a stream.
  return function update(screen, fov, eye) {
    pixels.value = screen / Math.tan(fov * Math.PI / 360);
    const x = eye.x, n = -eye.z, away = (i, j) => Math.hypot(Math.max(i * CLOSE - x, 0, x - (i + 1) * CLOSE), Math.max(j * CLOSE - n, 0, n - (j + 1) * CLOSE)), I = Math.floor(x / CLOSE), J = Math.floor(n / CLOSE);
    for (const [key, {cell}] of closeUp) if (away(...cell) > FADE[1] * 1.4) free(closeUp, key);
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
      const key = `${i}_${j}`;
      if (!cells.has(key) || closeUp.has(key) || away(i, j) > FADE[1] || !terrain.fine(Math.floor((i + .5) * CLOSE / size), Math.floor((j + .5) * CLOSE / size))) continue;
      closeUp.set(key, {cell: [i, j], made: build(cells.get(key), [i, j])});
      return;
    }
    for (const c of chunks) {
      const key = c.j * terrain.meta.nx + c.i, has = live.get(key);
      if (has && c.d > NEAR * 1.3) {
        free(live, key);
      } else if (!has && c.d < NEAR && terrain.fine(c.i, c.j)) {
        live.set(key, {made: build(lists.get(key) || [])});
        return;
      }
    }
  };
}
