// Streams the terrain: a 20 m overview everywhere, 5 m tiles near the camera.
import * as T from 'three';
import {unpackHeight} from './geo.js';
import {BUILT, createGround} from './ground.js';
import {bytes, joined} from './detail.js';
import {LIGHT, AIR, ROCK, PROJECT} from './shading.js';
import {PAVING} from './paving.js';
import {WATER, lakeGeometry, lakeMaterial} from './water.js';

// Land cover (see pipeline/build.py): colour and how much bare stone shows, 0-1.
const COVER = [null, [.05, .085, .035, 0], [.085, .13, .045, 0], [.098, .152, .046, 0], [.12, .135, .07, .6],
  [.12, .13, .07, 1], [.105, .145, .05, 0], [.13, .13, .09, .45]], YARD = [.17, .165, .13, 0];
const byHeight = e => e < 950 ? COVER[3] : e < 1500 ? COVER[1] : e < 1800 ? COVER[2] : e < 2250 ? COVER[3] : COVER[5];
const FAR = [[700, 1], [1900, 2], [5200, 4], [13000, 8], [Infinity, 16]];   // [distance, mesh step in cells]
const TRACE = [[900, 1024], [1900, 512], [6000, 256], [Infinity, 0]];      // [distance, pixels of a tile's trails]
const DETAIL = 5200, FORGET = 9000, DEEPEST = 82;
// Tiles with rock have a 2.5 m grid as well (see detail.js): within ROCKY metres it is loaded, and drawn in blocks, those within CLOSE metres in full.
const ROCKY = 1900, CLOSE = 600, BLOCKS = 4;
const DEPTH = Float32Array.from({length: 32}, (_, code) => .12 * code ** 1.35);   // as in pipeline/build.py

const vertexShader = `
  ${PROJECT}
  uniform vec2 origin; uniform float size;
  varying vec3 vWorld; varying vec2 vUv;
  void main(){
    vWorld = position;
    vUv = (vec2(position.x, -position.z) - origin) / size;
    gl_Position = project(position);
  }`;

const fragmentShader = `
  ${LIGHT} ${AIR} ${ROCK} ${WATER.replace('reliefMap, slopes;', 'reliefMap;')} ${PAVING}
  uniform sampler2D relief, ground, trails, ways;
  uniform vec4 frame, lines, traced; uniform vec3 film; uniform float trailsOn, trailsNear, reach;
  varying vec3 vWorld; varying vec2 vUv;
  #ifdef HOLLOW
    // Mouths of caves: place and direction (sine, cosine), height of the floor, half the width, height; see mouth() in caves.js.
    uniform vec4 mouthAt[8], mouthSize[8];
    bool hollow(vec3 p){
      for (int i = 0; i < 8; i++) {
        vec4 m = mouthAt[i], s = mouthSize[i]; vec2 q = p.xz - m.xy; float u = q.x * m.w + q.y * m.z, v = q.x * m.z - q.y * m.w, y = p.y - s.x;
        if (s.y <= 0. || v < -2.5 || v > 1.4 || y < s.w) continue;
        float up = y / s.z, r = up > .45 ? length(vec2(u / s.y, (up - .45) / .55)) : abs(u) / s.y * (1. + .1 * (.45 - up));
        if ((r - 1.) * min(s.y, s.z / 2.) + .12 * sin(y * 3.1 + u) < .12) return true;
      }
      return false;
    }
  #endif
  void main(){
    #ifdef HOLLOW
      if (hollow(vWorld)) discard;
    #endif
    vec2 uv = vUv * frame.xy + frame.zw, lineUv = vUv * lines.xy + lines.zw;
    vec4 r = texture2D(relief, uv), g = texture2D(ground, uv);
    vec3 n = vec3(r.x * 2.008 - 1.004, 0., r.y * 2.008 - 1.004);
    n.y = sqrt(max(.02, 1. - dot(n, n)));
    n = normalize(n);
    vec3 p = vWorld;
    float d = distance(cameraPosition, p), canopy = r.b;
    vec2 ax = dFdx(vRel.xz), ay = dFdy(vRel.xz);
    vec4 wide = loose(grain, p.xz, ax, ay, 610., 0.), mid = loose(grain, p.xz, ax, ay, 47., .13), fine = loose(grain, p.xz, ax, ay, 6.1, .29);

    // Soil and plants.
    vec3 base = g.rgb * (.25 + .5 * wide.r + .55 * mid.r + .55 * fine.b);
    float grassy = step(g.b, g.g * .55) * (1. - g.a);
    if (grassy > .01) base = mix(base, meadow(grown(base, sward(p, n, ax, ay, wide, mid)), p.y), grassy);
    // Close by: roots, soil and litter between the blades.
    vec4 close = texture2D(grain, p.xz / .83);
    base *= mix(1., .5 + .6 * close.b + .35 * close.a, exp(-d / 22.)) * mix(1., .5, grassy * exp(-d / 30.));
    float under = smoothstep(.08, .3, canopy);
    base = mix(base, vec3(.034, .05, .022) * (.6 + .9 * mid.r), under);
    base = mix(base, vec3(.078, .058, .037) * (.4 + 1.1 * fine.b), under * exp(-d / 90.) * smoothstep(.35, .65, fine.r + mid.b * .3));

    // Bare stone: walls by slope, rocky ground from the land cover, turf in its cracks.
    float slope = 1. - n.y;
    float wall = smoothstep(.27, .40, slope + (mid.r - .5) * .16 + (wide.b - .5) * .1);
    float bare = smoothstep(.42, .62, g.a * .8 + wall * .5 + (fine.r - .5) * .3 + (mid.g - .5) * .35 - under * .2);
    bare = max(bare, wall * (1. - under * .5));
    // brim: depth of the full lake, depth: what is left of it.
    float brim = r.a * r.a * ${DEEPEST.toFixed(1)}, wet = smoothstep(.0, .04, r.a), depth = max(brim - gone.x, 0.), full = gone.x > 0. ? smoothstep(0., .15, depth) : 1.;
    vec3 ribs = vec3(0.), stone = base, dx = dFdx(vRel), dy = dFdy(vRel);
    if (bare + wet > .01) stone = rock(p, n, dx, dy, ribs);
    float rubble = smoothstep(.75, .35, abs(g.a - .6) * 4.) * (1. - wall);
    vec4 stones = texture2D(grain, p.xz / 38.);
    stone = mix(stone, stone * (.62 + .75 * stones.a), rubble) * mix(1., .5 + .6 * close.b + .5 * close.a, exp(-d / 16.));
    base = mix(base, stone, bare);
    vec2 soil = (loose(slopes, p.xz, ax, ay, 47., .13).zw - .5) * 1.5 + (loose(slopes, p.xz, ax, ay, 6.1, .29).zw - .5) * .8 * mix(.35, 1., exp(-d / 250.));
    vec3 nr = rough(n, mix(vec3(soil.x, 0., soil.y), ribs * mix(1., .45, rubble), bare));

    float snow = smoothstep(snowLine - 120., snowLine + 160., p.y + (mid.r - .5) * 260. + wide.r * 90.);
    snow *= smoothstep(.5, .74, nr.y + (fine.r - .5) * .25);
    base = mix(base, vec3(.55, .59, .66), snow);
    vec3 nn = normalize(mix(nr, n, snow * .7));

    // Roads and water: see GROUND in lines.js.
    vec4 way = texture2D(ways, lineUv), trail = texture2D(trails, vUv * traced.xy + traced.zw);
    float road = max(way.r, way.g), rail = min(way.b, min(way.r, way.g)), stream = way.b * (1. - road);
    if (road > .01) {
      float loose = min(way.r, way.g) / road, hard = max(way.r - way.g, 0.) / road;
      vec3 top = mix(vec3(.2, .188, .17) * (.75 + .3 * fine.b + .3 * close.b) * (1. - .45 * (d < 60. && loose + hard < .5 ? joint(vRel.xz, d) : 0.)), vec3(.075, .077, .08) * (.75 + .3 * mid.r + .3 * close.b), hard);
      vec3 ballast = vec3(.13, .125, .12) * (.4 + 1.1 * close.a);
      if (rail > .3 && d < 75.) ballast = railway(ballast, vRel.xz, d, vec3(.2, .2, .21) + sunColor * .06);
      top = mix(top, mix(vec3(.2, .165, .115) * (.45 + .4 * fine.b + .6 * close.a), ballast, rail / road), loose);
      float cover = mix(smoothstep(.3, .7, road), road, smoothstep(250., 900., d));
      // Tracks are lost to the eye far off, asphalt is not.
      cover *= 1. - (loose - rail / road) * smoothstep(400., 2200., d);
      base = mix(base, top, cover * (1. - snow * mix(.45, .9, loose)));
      nn = normalize(mix(nn, n, cover * .8));
    }
    // Wet stones under a stream close by; from afar the painted line is the water.
    vec3 running = mix(base * .45, vec3(.05, .11, .125) + .1 * smoothstep(.6, .8, fine.b), smoothstep(450., 800., d));
    // Without water a bed of pebbles is left.
    if (gone.y > 0.) running = mix(running, vec3(.2, .19, .165) * (.35 + .5 * fine.b + .75 * close.a), gone.y);
    base = mix(base, running, stream * .85 * (1. - snow));
    // Lake bed: the water above swallows red light first; sunlight dances on the stones.
    if (wet > 0.) {
      vec2 dance = vec2(texture2D(grain, p.xz / 7.3 + time * .013).g, texture2D(grain, p.zx / 6.1 - time * .017).g);
      float below = inLake.x > 0. ? max(inLake.x - p.y, 0.) : brim;
      // Stones with a film of algae on the slopes, silt where the bed is level and in the dark.
      float silt = max(smoothstep(.09, .02, slope + (mid.b - .5) * .06 + (fine.r - .5) * .04) * smoothstep(1.5, 9., below), smoothstep(30., 44., below) * .92);
      vec3 rocky = mix(vec3(.17, .16, .115), stone * .8, .6) * (.5 + .9 * stones.a) * mix(1., .55 + .6 * close.b + .5 * close.a, exp(-d / 12.));
      rocky = mix(rocky, film * (.45 + .9 * fine.b + .4 * close.b), .62 * smoothstep(.3, .62, mid.r * .5 + fine.a * .3 + fine.b * .25) * exp(-below * .07));
      base = mix(base, mix(rocky, vec3(.098, .083, .055) * (.62 + .35 * fine.b + .3 * mid.r + .18 * close.b), silt), wet);
      float web = smoothstep(1.2, 1.75, dance.x + dance.y);
      if (inLake.x > 0.) base *= 1. + 1.8 * exp(-below * .13) * (.55 * web + .6 * smoothstep(1.15, 1.7, texture2D(grain, p.xz / 2.7 + time * .021).g + texture2D(grain, p.zx / 2.2 - time * .027).g));
      else base *= mix(vec3(1.), exp(-depth * vec3(.75, .22, .2)) * (1. + 1.4 * web * exp(-depth * .5) * full), wet) * mix(1., mix(1.25, .75, full), wet);
      if (full < 1. && d < 90.) {
        // Mud that has fallen dry: pebbles and a net of cracks.
        vec4 grit = texture2D(grain, p.xz / 1.9), big = texture2D(grain, p.zx / 5.3);
        float crack = smoothstep(.028, .004, abs(grit.r - big.g)) + .6 * smoothstep(.03, .006, abs(texture2D(grain, p.zx / 1.3).g - big.r));
        base *= mix(1., (.72 + .56 * grit.a) * (1. - .42 * min(crack, 1.) * silt), (1. - full) * wet * smoothstep(90., 25., d));
      }
      base = mix(base, vec3(.55, .59, .66), snow * wet * (1. - full));
      nn = normalize(mix(nn, vec3(0., 1., 0.), wet * .6 * full));
    }
    float lit = sunlit(p) * uncovered(vRel) * smoothstep(-.02, .12, dot(n, sunDir));
    vec3 color = base * (sunColor * max(dot(nn, sunDir), 0.) * lit + ambient() * (.4 + .6 * nn.y) * (1. - .45 * under));
    // Close up the painted line narrows to a trodden path, with worn paint of its colour if that is to stay; far off it is the map colour.
    // Without the colours only the trodden path itself is left.
    float drawn = smoothstep(60., 450., d);
    // Metres from the middle of the trail; from afar the line is equally wide everywhere on the screen. Where the texture
    // knows of no trail (alpha 0) nothing is drawn, however wide the line: after a fast flight a tile may still be painted for close by.
    // painted: 1 where the trails have their colours. In the mode 3 only around the viewer.
    float painted = trailsOn * (trailsNear > 2.5 ? smoothstep(900., 250., d) : 1.);
    float off = (1. - trail.a) * reach, broad = clamp(d * mix(.0009, .0021, painted), 1.5, 45.), soft = max(fwidth(off), .3 * broad) * .7;
    float line = smoothstep(broad + soft, broad - soft, off) * smoothstep(.02, .12, trail.a) * mix(1., .62, painted);
    vec4 gravel = texture2D(grain, p.xz / 9.);
    float worn = smoothstep(.4, .66, texture2D(grain, p.xz / 3.1).a * .6 + gravel.a * .4);
    // trailsNear: 0 the colour fades from afar, 1 only a few steps away, 2 and 3 never.
    float far = max(drawn, (trailsNear > 1.5 ? 1. : trailsNear * smoothstep(5., 25., d)) * (.15 + .7 * worn)) * painted;
    vec3 path = mix(vec3(.2, .165, .12) * (.35 + .5 * fine.b + .7 * gravel.a), trail.rgb * mix(.14 + .2 * fine.b + .3 * gravel.a, 1., drawn), far);
    color = mix(color, path * (sunColor * .7 * mix(max(dot(n, sunDir), 0.) * lit, 1., far) + skyColor * .8 + .04 * far * (1. - .8 * night)),
      mix(smoothstep(2., 1.4, off) * (1. - road * (1. - far)), line, drawn) * mix(1. - smoothstep(150., 1500., d), 1., painted) * (1. - snow * (1. - far) * .7));

    if (wet * full > 0. && d > 450. && inLake.x <= 0.) {
      vec4 w = lake(p, 4.);
      color = mix(color, w.rgb + color * (1. - w.a), wet * full * smoothstep(450., 800., d));
    }
    gl_FragColor = vec4(air(color, p), 1.);
    #include <colorspace_fragment>
  }`;

function dataTexture(data, w, h) {
  const t = new T.DataTexture(data, w, h);
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Water cells arrive with the water level as height and a depth code: note the level, dig the bed.
// The level reaches one cell onto the shore, so that the surface can run into the bank.
// bed(k): the measured depth of cell k, if its lake is known.
function flood(height, cover, w, bed) {
  let level = null;
  const wet = [];
  for (let k = 0; k < cover.length; k++) if ((cover[k] & 7) === 7) wet.push(k);
  if (!wet.length) return level;
  level = new Float32Array(height.length).fill(NaN);
  for (const k of wet) {
    for (const o of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) {
      const m = k + o;
      if (m >= 0 && m < cover.length && (cover[m] & 7) !== 7 && !(level[m] >= height[k])) level[m] = height[k];
    }
  }
  for (const k of wet) {
    level[k] = height[k];
    height[k] -= bed(k) || DEPTH[cover[k] >> 3];
  }
  return level;
}

// Slopes, canopy and depth of water in one texture, land-cover colours in another.
function surface(height, cover, level, stride, apron, w, h, cell) {
  const relief = new Uint8Array(w * h * 4), ground = new Uint8Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 4) {
      const at = (j + apron) * stride + i + apron;
      const west = at - (apron || i ? 1 : 0), east = at + (apron || i < w - 1 ? 1 : 0);
      const south = at - (apron || j ? stride : 0), north = at + (apron || j < h - 1 ? stride : 0);
      const dx = (height[east] - height[west]) / (east - west) / cell;
      const dn = (height[north] - height[south]) / ((north - south) / stride) / cell;
      const len = Math.sqrt(dx * dx + dn * dn + 1), cls = cover[at] & 7, high = cover[at] >> 3;
      relief[k] = 127.5 - dx / len * 127;
      relief[k + 1] = 127.5 + dn / len * 127;
      relief[k + 2] = cls === 7 ? 0 : high * 17;
      relief[k + 3] = cls === 7 ? 255 * Math.sqrt(Math.min(1, (level[at] - height[at]) / DEEPEST)) : 0;
      const c = cover[at] === BUILT ? YARD : COVER[cls] || byHeight(height[at]);
      for (let m = 0; m < 4; m++) ground[k + m] = c[m] * 255;
    }
  }
  return {relief: dataTexture(relief, w, h), ground: dataTexture(ground, w, h)};
}

export async function createTerrain(scene, uniforms, painter, base = 'data/') {
  const meta = await (await fetch(base + 'meta.json')).json();
  const {cell, chunk, nx, ny, coarse} = meta;
  const size = chunk * cell, width = nx * size, depth = ny * size, side = chunk + 3;
  const bw = nx * chunk / coarse + 1, bh = ny * chunk / coarse + 1;
  const [bHeight, bCover, bLeaves, beds, lakeList] = await Promise.all([bytes(base + 'base.h.gz'), bytes(base + 'base.c.gz'), bytes(base + 'leaves.gz'), bytes(base + 'lakes.gz'), fetch(base + 'lakes.json').then(r => r.json())]);
  // Mountain lakes with the depth of every cell.
  let at = 0;
  for (const l of lakeList) {
    const n = l.w * l.h * 2;
    l.bed = unpackHeight(beds.slice(at, at += n), l.w);
  }
  const overview = {height: unpackHeight(bHeight, bw), cover: new Uint8Array(bCover), leaves: new Uint8Array(bLeaves), w: bw, h: bh};
  const land = createGround(meta, overview, lakeList), {tiles, height, level, ground, basin} = land, loading = new Set();
  overview.level = flood(overview.height, overview.cover, bw, k => basin(k % bw * coarse, (k / bw | 0) * coarse));
  let far = 1;

  // What it is now: the lakes can be drained.
  const {gone} = uniforms, dry = DEEPEST + 8, water = (x, n) => gone.value.x < dry ? level(x, n) - gone.value.x : -Infinity;

  // ---- meshes ----
  const indices = new Map();
  function index(n) {
    if (!indices.has(n)) {
      const s = n + 3, a = new Uint32Array((s - 1) ** 2 * 6);
      for (let r = 0, t = 0; r < s - 1; r++) {
        for (let c = 0; c < s - 1; c++, t += 6) {
          const k = r * s + c;
          // Alternate the diagonal: ridges do not turn into saw teeth.
          a.set((r + c) & 1 ? [k, k + 1, k + s, k + 1, k + s + 1, k + s] : [k, k + 1, k + s + 1, k, k + s + 1, k + s], t);
        }
      }
      indices.set(n, new T.BufferAttribute(a, 1));
    }
    return indices.get(n);
  }

  // Every cell with the diagonal that suits it (see joined() in detail.js).
  function suited(position, s) {
    const a = new Uint16Array((s - 1) ** 2 * 6), h = k => position[k * 3 + 1];
    for (let r = 0, t = 0; r < s - 1; r++) for (let c = 0; c < s - 1; c++, t += 6) {
      const k = r * s + c, along = joined(h(k), h(k + 1), h(k + s), h(k + s + 1));
      a[t] = k; a[t + 1] = k + 1; a[t + 2] = along ? k + s + 1 : k + s;
      a[t + 3] = along ? k : k + 1; a[t + 4] = k + s + 1; a[t + 5] = k + s;
    }
    return new T.BufferAttribute(a, 1);
  }

  // n x n cells from (x, n0); at(u, v): the height of a node.
  function geometry(x, n0, n, spacing, skirt, at, rock) {
    const s = n + 3, position = new Float32Array(s * s * 3);
    let lo = Infinity, hi = -Infinity;
    for (let r = 0, k = 0; r < s; r++) {
      const v = Math.max(0, Math.min(n, r - 1));
      for (let i = 0; i < s; i++, k += 3) {
        // The outer ring hangs under the edge and hides cracks between levels.
        const u = Math.max(0, Math.min(n, i - 1)), h = at(u, v);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        position[k] = x + u * spacing;
        position[k + 1] = h - (i === 0 || r === 0 || i === s - 1 || r === s - 1 ? skirt : 0);
        position[k + 2] = -(n0 + v * spacing);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(position, 3));
    g.setIndex(rock ? suited(position, s) : index(n));
    const half = n * spacing / 2;
    g.boundingSphere = new T.Sphere(new T.Vector3(x + half, (lo + hi) / 2, -(n0 + half)), Math.hypot(half, half, (hi - lo) / 2 + skirt));
    return g;
  }
  function sheet(c, step) {
    const tile = tiles[c.j * nx + c.i], q = step / coarse, spacing = step * cell;
    // The overview is made to be drawn at 20 m; every fourth node of a tile is not.
    return geometry(c.x, c.n, chunk / step, spacing, spacing, q >= 1 ? (u, v) => overview.height[(c.j * chunk / coarse + v * q) * bw + c.i * chunk / coarse + u * q]
      : tile ? (u, v) => tile.height[(v * step + 1) * side + u * step + 1] : (u, v) => height(c.x + u * spacing, c.n + v * spacing));
  }
  function block(b, tile, rock) {
    const k = rock ? 2 : 1, grid = rock ? tile.fine : tile.height, w = k * chunk + 3, n = k * chunk / BLOCKS;
    return geometry(b.x, b.n, n, cell / k, 6, (u, v) => grid[(b.v * n + v + 1) * w + b.u * n + u + 1], rock);
  }

  const whole = {...surface(overview.height, overview.cover, overview.level, bw, 0, bw, bh, coarse * cell), ways: painter.ways(0, 0, width, depth, 4096), trails: painter.trails(0, 0, width, depth, 4096)};
  uniforms.extent.value.set(width, depth);
  // Relief with the forest on top, for the mirror images in the lakes.
  const tops = new Uint16Array(bw * bh);
  for (let k = 0; k < tops.length; k++) {
    const c = overview.cover[k];
    tops[k] = T.DataUtils.toHalfFloat(overview.height[k] + ((c & 7) === 7 ? 0 : (c >> 3) * 2));
  }
  const heights = new T.DataTexture(tops, bw, bh, T.RedFormat, T.HalfFloatType);
  heights.minFilter = heights.magFilter = T.LinearFilter;
  heights.unpackAlignment = 1;
  heights.needsUpdate = true;
  Object.assign(uniforms, {heights: {value: heights}, groundMap: {value: whole.ground}, reliefMap: {value: whole.relief}});
  const lakes = lakeMaterial(uniforms);
  const chunks = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = {i, j, x: i * size, n: j * size, step: 0, pixels: 0, trace: 0, look: 0, own: null, ways: null, trails: null, lake: null, blocks: null};
      // The overview textures seen through this chunk's window.
      const scale = [size / (bw * coarse * cell), size / (bh * coarse * cell)];
      c.frame = new T.Vector4(...scale, (c.x / coarse / cell + .5) / bw, (c.n / coarse / cell + .5) / bh);
      c.lines = new T.Vector4(size / width, size / depth, c.x / width, c.n / depth);
      const material = new T.ShaderMaterial({vertexShader, fragmentShader, uniforms: {...uniforms,
        origin: {value: new T.Vector2(c.x, c.n)}, size: {value: size},
        relief: {value: whole.relief}, ground: {value: whole.ground}, frame: {value: c.frame},
        trails: {value: whole.trails[0]}, reach: {value: whole.trails[1]}, traced: {value: c.lines}, ways: {value: whole.ways}, lines: {value: c.lines}}});
      c.mesh = new T.Mesh(new T.BufferGeometry(), material);
      c.mesh.visible = false;
      c.mesh.matrixAutoUpdate = false;
      scene.add(c.mesh);
      chunks.push(c);
    }
  }
  const rocky = new Set(meta.detail), asked = new Set();
  const near = new T.Vector4(chunk / side, chunk / side, 1.5 / side, 1.5 / side), full = new T.Vector4(1, 1, 0, 0);

  async function load(c) {
    loading.add(c);
    try {
      const name = `${base}tiles/${c.i}_${c.j}`;
      const [h, cov] = await Promise.all([bytes(name + '.h.gz'), bytes(name + '.c.gz')]);
      const t = {x: c.x, n: c.n, height: unpackHeight(h, side), cover: new Uint8Array(cov), rocky: rocky.has(c.j * nx + c.i), fine: null};
      const list = land.basins(c.i, c.j);
      t.level = flood(t.height, t.cover, side, k => list ? basin(c.i * chunk + k % side - 1, c.j * chunk + (k / side | 0) - 1, list) : 0);
      land.add(c.i, c.j, t);
      api.arrived?.(c.i, c.j, t);
      const surface_ = t.level && lakeGeometry(t, chunk, cell);
      if (surface_) {
        c.lake = new T.Mesh(surface_, lakes);
        c.lake.renderOrder = 1;
        c.lake.matrixAutoUpdate = false;
        scene.add(c.lake);
      }
      c.fresh = true;
      api.grown = land.grown;
    } finally {
      loading.delete(c);
    }
  }

  // look: 0 the shared overview, 1 the chunk's own textures, 2 with the relief of its 2.5 m grid.
  function dress(c, look) {
    const u = c.mesh.material.uniforms, t = tiles[c.j * nx + c.i];
    if (look < 2 || !c.own) {
      c.own?.relief.dispose();
      c.own?.ground.dispose();
      c.own = look ? surface(t.height, t.cover, t.level, side, 0, side, side, cell) : null;
    }
    if (look === 2) {
      c.own.relief.dispose();
      c.own.relief = dataTexture(t.relief, 2 * side, 2 * side);
    }
    u.relief.value = (c.own || whole).relief;
    u.ground.value = (c.own || whole).ground;
    u.frame.value = look ? near : c.frame;
    c.look = look;
  }
  // Draw a chunk in blocks; false if time ran out, then the old picture stays until all of them are there.
  function split(c, tile, away, until) {
    c.blocks ||= Array.from({length: BLOCKS ** 2}, (_, k) => ({u: k % BLOCKS, v: k / BLOCKS | 0, x: c.x + k % BLOCKS * size / BLOCKS, n: c.n + (k / BLOCKS | 0) * size / BLOCKS}));
    for (const b of c.blocks) {
      const rock = away(b.x, b.n, size / BLOCKS) < CLOSE;
      if (b.rock === rock) continue;
      if (performance.now() > until) return false;
      b.mesh?.geometry.dispose();
      if (!b.mesh) {
        b.mesh = new T.Mesh(undefined, c.mesh.material);
        b.mesh.visible = b.mesh.matrixAutoUpdate = false;
        scene.add(b.mesh);
      }
      b.mesh.geometry = block(b, tile, b.rock = rock);
    }
    if (c.mesh.visible) for (const b of c.blocks) b.mesh.visible = true;
    c.mesh.visible = false;
    return true;
  }
  function join(c) {
    for (const {mesh} of c.blocks) if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    c.blocks = null;
  }
  function paint(c, pixels) {
    const u = c.mesh.material.uniforms;
    c.ways?.dispose();
    c.ways = pixels ? painter.ways(c.x, c.n, size, size, pixels) : null;
    u.ways.value = c.ways || whole.ways;
    u.lines.value = pixels ? full : c.lines;
    c.pixels = pixels;
  }
  function trace(c, pixels) {
    const u = c.mesh.material.uniforms;
    c.trails?.[0].dispose();
    c.trails = pixels ? painter.trails(c.x, c.n, size, size, pixels) : null;
    [u.trails.value, u.reach.value] = c.trails || whole.trails;
    u.traced.value = pixels ? full : c.lines;
    c.trace = pixels;
  }

  // Call every frame with the points that matter (where you are, where you are going);
  // works for at most `budget` milliseconds.
  let busy = true;
  function update(points, altitude, budget) {
    const until = performance.now() + budget;
    const away = (x, n, s) => Math.min(...points.map(p => Math.hypot(Math.max(x - p.x, 0, p.x - x - s), Math.max(n - p.n, 0, p.n - n - s), Math.max(0, altitude - 2600) * .6))) / far;
    for (const c of chunks) c.d = away(c.x, c.n, size);
    chunks.sort((a, b) => a.d - b.d);
    busy = false;
    for (const c of chunks) {
      const has = tiles[c.j * nx + c.i];
      if (c.lake) c.lake.visible = c.d < 1800 && gone.value.x < dry;
      if (!has && c.d < DETAIL && !loading.has(c) && loading.size < 10 && !(c.rest > performance.now())) load(c).catch(error => { c.rest = performance.now() + 5000; console.error(error); });
      if (has && c.d > FORGET && !c.step) continue;
      if (has?.rocky && !has.fine && c.look && c.d * far < ROCKY && !asked.has(c) && !(c.rest > performance.now())) {
        asked.add(c);
        api.sharpen(c.i, c.j, new URL(`${base}tiles/${c.i}_${c.j}.f.gz`, document.baseURI).href, c.own.relief.image.data);
      }
      if (has?.fine && c.d * far > ROCKY * 2) {
        has.relief = null;
        land.sharpen(c.i, c.j, null);
        api.sharpen(c.i, c.j);
      }
      const step = FAR.find(([d]) => c.d < d)[1], pixels = c.d < 160 ? 2048 : c.d < 700 ? 1024 : c.d < 1900 ? 512 : 0;
      // A pixel of the texture must never be wider than the line at that distance.
      const line = TRACE.find(([d]) => c.d * far < d)[1];
      const look = has && c.d < (c.own ? FORGET : DETAIL) ? has.fine ? 2 : 1 : 0, rock = step === 1 && look === 2;
      if (rock && !split(c, has, away, until)) { busy = true; break; }
      if (step === c.step && !c.fresh && pixels === c.pixels && line === c.trace && look === c.look && !(c.blocks && !rock)) continue;
      if (performance.now() > until) { busy = true; break; }
      if (!rock && (step !== c.step || c.fresh || c.blocks)) {
        c.mesh.geometry.dispose();
        c.mesh.geometry = sheet(c, step);
        c.mesh.visible = true;
        if (c.blocks) join(c);
      }
      c.step = step;
      c.fresh = false;
      if (look !== c.look) dress(c, look);
      if (pixels !== c.pixels) paint(c, pixels);
      if (line !== c.trace) trace(c, line);
    }
  }

  // Mountain shadows: sweep the 40 m grid away from the sun, carrying the shadow's edge along.
  const sw = (bw - 1) / 2 + 1, sh = (bh - 1) / 2 + 1, spacing = coarse * cell * 2, floor = new Float32Array(sw * sh);
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) floor[j * sw + i] = overview.height[j * 2 * bw + i * 2];
  const edge = new Float32Array(sw * sh), light = new Uint8Array(sw * sh);
  const shade = new T.DataTexture(light, sw, sh, T.RedFormat);
  shade.minFilter = shade.magFilter = T.LinearFilter;
  shade.unpackAlignment = 1;
  uniforms.shade.value = shade;
  function castShadows(sun) {
    const flat = Math.hypot(sun.x, sun.z) || 1e-6, sx = sun.x / flat, sn = -sun.z / flat, tan = sun.y / flat;
    const wide = Math.abs(sx) >= Math.abs(sn), major = wide ? sx : sn, minor = wide ? sn : sx;
    const length = wide ? sw : sh, across = wide ? sh : sw, a = wide ? 1 : sw, b = wide ? sw : 1;
    const dir = Math.sign(major), shift = minor / Math.abs(major), drop = spacing / Math.abs(major) * tan;
    for (let m = 0; m < length; m++) {
      const u = dir > 0 ? length - 1 - m : m;
      for (let v = 0; v < across; v++) {
        const k = u * a + v * b, q = v + shift, v0 = Math.floor(q), f = q - v0;
        let s = floor[k];
        if (m && v0 >= 0 && v0 + 1 < across) {
          const before = (u + dir) * a;
          s = Math.max(s, edge[before + v0 * b] * (1 - f) + edge[before + (v0 + 1) * b] * f - drop);
        }
        edge[k] = s;
        light[k] = 255 * (1 - T.MathUtils.smoothstep(s - floor[k], 1, 22));
      }
    }
    shade.needsUpdate = true;
  }

  // arrived(i, j, tile): called for every tile that has been loaded; sharpen(i, j, url, relief): asks for its 2.5 m grid, without url forgets it.
  const api = {deck: () => -Infinity, arrived: null, sharpen: null,
    sharpened({i, j, fine, relief}) {
      const c = chunks.find(c => c.i === i && c.j === j);
      asked.delete(c);
      if (!fine) { c.rest = performance.now() + 5000; return; }
      tiles[j * nx + i].relief = relief;
      land.sharpen(i, j, fine);
      api.grown = land.grown;
    },
    // Chunks with mouths of caves in them ([x, n], ...) are drawn with holes; the others need not pay for that.
    hollow(places) { for (const c of chunks) if (places.some(([x, n]) => x > c.x - 6 && x < c.x + size + 6 && n > c.n - 6 && n < c.n + size + 6)) c.mesh.material.defines = {HOLLOW: 1}; },
    grown: 0, meta, width, depth, size, height, level, water, lakes: lakeList, lake: land.lake, dry, overview, update, castShadows, chunks,
    // Seen from inside a lake its surface hides all that is above.
    set sunk(on) { lakes.depthWrite = on; },
    // The highest of ground and water.
    top: (x, n) => Math.max(height(x, n), water(x, n)),
    cover: (x, n) => ground(x, n) & 7,
    // 0 in the shadow of a mountain, 1 in the sun, at height y.
    light: (x, n, y) => 1 - T.MathUtils.smoothstep(edge[Math.min(sh - 1, Math.round(n / spacing)) * sw + Math.min(sw - 1, Math.round(x / spacing))] - y, 1, 22),
    canopy: (x, n) => (ground(x, n) & 7) === 7 ? 0 : (ground(x, n) >> 3) * 2,
    ground, leaves: land.leaves, fine: land.fine, detail: land.detail,
    set reach(v) { far = v; },
    ready: () => !busy && !loading.size && !asked.size && chunks.every(c => c.step)};
  return api;
}
