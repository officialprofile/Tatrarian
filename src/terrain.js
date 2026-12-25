// Streams the terrain: a 20 m overview everywhere, 5 m tiles near the camera.
import * as T from 'three';
import {bilinear, unpackHeight} from './geo.js';
import {LIGHT, AIR, ROCK, PROJECT} from './shading.js';
import {PAVING} from './paving.js';
import {WATER, lakeGeometry, lakeMaterial} from './water.js';

export async function bytes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const raw = await res.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
  // Some servers already undo the gzip; the magic number tells.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// Land cover (see pipeline/build.py): colour and how much bare stone shows, 0-1.
const COVER = [null, [.05, .085, .035, 0], [.085, .13, .045, 0], [.098, .152, .046, 0], [.12, .135, .07, .6],
  [.12, .13, .07, 1], [.105, .145, .05, 0], [.13, .13, .09, .45]], YARD = [.17, .165, .13, 0];
const byHeight = e => e < 950 ? COVER[3] : e < 1500 ? COVER[1] : e < 1800 ? COVER[2] : e < 2250 ? COVER[3] : COVER[5];
// Under and around houses and on paved areas (see clearings() in pipeline/build.py).
export const BUILT = 6 | 1 << 3;
const FAR = [[700, 1], [1900, 2], [5200, 4], [13000, 8], [Infinity, 16]];   // [distance, mesh step in cells]
const DETAIL = 5200, FORGET = 9000, DEEPEST = 12.3;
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
  uniform vec4 frame, lines; uniform float trailsOn, trailsNear;
  varying vec3 vWorld; varying vec2 vUv;
  void main(){
    vec2 uv = vUv * frame.xy + frame.zw, lineUv = vUv * lines.xy + lines.zw;
    vec4 r = texture2D(relief, uv), g = texture2D(ground, uv);
    vec3 n = vec3(r.x * 2.008 - 1.004, 0., r.y * 2.008 - 1.004);
    n.y = sqrt(max(.02, 1. - dot(n, n)));
    n = normalize(n);
    vec3 p = vWorld;
    float d = distance(cameraPosition, p), canopy = r.b;
    vec4 wide = texture2D(grain, p.xz / 610.), mid = texture2D(grain, p.xz / 47.), fine = texture2D(grain, p.xz / 6.1);

    // Soil and plants.
    vec3 base = g.rgb * (.25 + .5 * wide.r + .55 * mid.r + .55 * fine.b);
    float grassy = step(g.b, g.g * .55) * (1. - g.a);
    base = mix(base, base * vec3(1.18, 1.02, .78), grassy * smoothstep(.45, .75, wide.b + mid.r * .3 - .1));
    base = mix(base, meadow(base, p.y), grassy);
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
    float depth = r.a * ${DEEPEST.toFixed(1)}, wet = smoothstep(.0, .012, r.a);
    vec3 ribs = vec3(0.), stone = base, dx = dFdx(vRel), dy = dFdy(vRel);
    if (bare + wet > .01) stone = rock(p, n, dx, dy, ribs);
    float rubble = smoothstep(.75, .35, abs(g.a - .6) * 4.) * (1. - wall);
    vec4 stones = texture2D(grain, p.xz / 38.);
    stone = mix(stone, stone * (.62 + .75 * stones.a), rubble) * mix(1., .5 + .6 * close.b + .5 * close.a, exp(-d / 16.));
    base = mix(base, stone, bare);
    vec2 soil = (texture2D(slopes, p.xz / 47.).zw - .5) * 1.3 + (texture2D(slopes, p.xz / 6.1).zw - .5) * .8;
    vec3 nr = rough(n, mix(vec3(soil.x, 0., soil.y), ribs * mix(1., .45, rubble), bare));

    float snow = smoothstep(snowLine - 120., snowLine + 160., p.y + (mid.r - .5) * 260. + wide.r * 90.);
    snow *= smoothstep(.5, .74, nr.y + (fine.r - .5) * .25);
    base = mix(base, vec3(.55, .59, .66), snow);
    vec3 nn = normalize(mix(nr, n, snow * .7));

    // Roads and water: see GROUND in lines.js.
    vec4 way = texture2D(ways, lineUv), trail = texture2D(trails, lineUv);
    float road = max(way.r, way.g), rail = min(way.b, min(way.r, way.g)), stream = way.b * (1. - road);
    if (road > .01) {
      float loose = min(way.r, way.g) / road, hard = max(way.r - way.g, 0.) / road;
      vec3 top = mix(vec3(.2, .188, .17) * (.75 + .3 * fine.b + .3 * close.b) * (1. - .45 * (d < 60. && loose + hard < .5 ? joint(vRel.xz, d) : 0.)), vec3(.075, .077, .08) * (.75 + .3 * mid.r + .3 * close.b), hard);
      vec3 ballast = vec3(.13, .125, .12) * (.4 + 1.1 * close.a);
      if (rail > .3 && d < 75.) ballast = railway(ballast, vRel.xz, d, vec3(.2, .2, .21) + sunColor * .06);
      top = mix(top, mix(vec3(.2, .165, .115) * (.45 + .4 * fine.b + .6 * close.a), ballast, rail / road), loose);
      float cover = mix(smoothstep(.3, .7, road), road, smoothstep(250., 900., d));
      base = mix(base, top, cover * (1. - snow * mix(.45, .9, loose)));
      nn = normalize(mix(nn, n, cover * .8));
    }
    // Wet stones under a stream close by; from afar the painted line is the water.
    base = mix(base, mix(base * .45, vec3(.05, .11, .125) + .1 * smoothstep(.6, .8, fine.b), smoothstep(450., 800., d)), stream * .85 * (1. - snow));
    // Lake bed: the water above swallows red light first; sunlight dances on the stones.
    if (wet > 0.) {
      vec2 dance = vec2(texture2D(grain, p.xz / 7.3 + time * .013).g, texture2D(grain, p.zx / 6.1 - time * .017).g);
      base = mix(base, mix(vec3(.17, .16, .115), stone * .8, .6) * (.5 + .9 * stones.a), wet);
      base *= mix(vec3(1.), exp(-depth * vec3(.75, .22, .2)) * (1. + 1.4 * smoothstep(1.2, 1.75, dance.x + dance.y) * exp(-depth * .5)), wet) * mix(1., .75, wet);
      nn = normalize(mix(nn, vec3(0., 1., 0.), wet * .6));
    }
    float lit = sunlit(p) * uncovered(vRel) * smoothstep(-.02, .12, dot(n, sunDir));
    vec3 color = base * (sunColor * max(dot(nn, sunDir), 0.) * lit + ambient() * (.4 + .6 * nn.y) * (1. - .45 * under));
    // Close up the painted line narrows to a trodden path, with worn paint of its colour if that is to stay; far off it is the map colour.
    // Without the colours only the trodden path itself is left.
    float drawn = smoothstep(60., 450., d);
    vec4 gravel = texture2D(grain, p.xz / 9.);
    float worn = smoothstep(.4, .66, texture2D(grain, p.xz / 3.1).a * .6 + gravel.a * .4);
    float far = max(drawn, trailsNear * (.15 + .7 * worn)) * trailsOn;
    vec3 path = mix(vec3(.2, .165, .12) * (.35 + .5 * fine.b + .7 * gravel.a), trail.rgb * mix(.14 + .2 * fine.b + .3 * gravel.a, 1., drawn), far);
    color = mix(color, path * (sunColor * .7 * mix(max(dot(n, sunDir), 0.) * lit, 1., far) + skyColor * .8 + .04 * far * (1. - .8 * night)),
      mix(smoothstep(.84, 1., trail.a) * (1. - road * (1. - far)), trail.a, drawn) * mix(1. - .75 * smoothstep(200., 2500., d), 1., trailsOn) * (1. - snow * (1. - far) * .7));

    if (wet > 0. && d > 450.) {
      vec4 w = lake(p, 4.);
      color = mix(color, w.rgb + color * (1. - w.a), wet * smoothstep(450., 800., d));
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
function flood(height, cover, w) {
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
    height[k] -= DEPTH[cover[k] >> 3];
  }
  return level;
}

// Slopes, canopy and depth of water in one texture, land-cover colours in another.
function surface(height, cover, stride, apron, w, h, cell) {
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
      relief[k + 3] = cls === 7 ? 255 * DEPTH[high] / DEEPEST : 0;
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
  const [bHeight, bCover] = await Promise.all([bytes(base + 'base.h.gz'), bytes(base + 'base.c.gz')]);
  const overview = {height: unpackHeight(bHeight, bw), cover: new Uint8Array(bCover), w: bw, h: bh};
  overview.level = flood(overview.height, overview.cover, bw);
  const tiles = new Array(nx * ny).fill(null), loading = new Set();
  let far = 1;

  const tileAt = (x, n) => tiles[Math.floor(n / size) * nx + Math.floor(x / size)];
  function height(x, n) {
    const t = x >= 0 && x < width ? tileAt(x, n) : null;
    if (t) return onMesh(t.height, (x - t.x) / cell + 1, (n - t.n) / cell + 1);
    return bilinear(overview.height, bw, bh, x / cell / coarse, n / cell / coarse);
  }
  // Exactly the triangles that are drawn: see index() for the alternating diagonals.
  function onMesh(grid, gx, gn) {
    const i = Math.min(side - 2, Math.floor(gx)), j = Math.min(side - 2, Math.floor(gn)), u = gx - i, v = gn - j, k = j * side + i;
    const a = grid[k], b = grid[k + 1], c = grid[k + side], d = grid[k + side + 1];
    if ((i + j) & 1) return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
  }
  // Level of the lake at (x, n), also under its bank; -Infinity where there is none.
  function water(x, n) {
    const t = x >= 0 && x < width ? tileAt(x, n) : null;
    const y = t ? t.level && onMesh(t.level, (x - t.x) / cell + 1, (n - t.n) / cell + 1) : overview.level && bilinear(overview.level, bw, bh, x / cell / coarse, n / cell / coarse);
    return y > 0 ? y : -Infinity;
  }
  function ground(x, n) {
    const t = x >= 0 && x < width ? tileAt(x, n) : null;
    if (t) return t.cover[Math.round((n - t.n) / cell + 1) * side + Math.round((x - t.x) / cell + 1)];
    const q = coarse * cell, i = Math.max(0, Math.min(bw - 1, Math.round(x / q))), j = Math.max(0, Math.min(bh - 1, Math.round(n / q)));
    return overview.cover[j * bw + i];
  }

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

  function geometry(c, step) {
    const n = chunk / step, s = n + 3, spacing = step * cell, position = new Float32Array(s * s * 3);
    const tile = tiles[c.j * nx + c.i], q = step / coarse;
    let lo = Infinity, hi = -Infinity;
    for (let r = 0, k = 0; r < s; r++) {
      const v = Math.max(0, Math.min(n, r - 1));
      for (let i = 0; i < s; i++, k += 3) {
        // The outer ring hangs under the edge and hides cracks between levels.
        const u = Math.max(0, Math.min(n, i - 1)), skirt = i === 0 || r === 0 || i === s - 1 || r === s - 1;
        const h = tile ? tile.height[(v * step + 1) * side + u * step + 1]
          : q >= 1 ? overview.height[(c.j * chunk / coarse + v * q) * bw + c.i * chunk / coarse + u * q]
            : height(c.x + u * spacing, c.n + v * spacing);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        position[k] = c.x + u * spacing;
        position[k + 1] = h - (skirt ? spacing : 0);
        position[k + 2] = -(c.n + v * spacing);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(position, 3));
    g.setIndex(index(n));
    g.boundingSphere = new T.Sphere(new T.Vector3(c.x + size / 2, (lo + hi) / 2, -(c.n + size / 2)),
      Math.hypot(size / 2, size / 2, (hi - lo) / 2 + spacing));
    return g;
  }

  const whole = {...surface(overview.height, overview.cover, bw, 0, bw, bh, coarse * cell), ...painter(0, 0, width, depth, 4096)};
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
      const c = {i, j, x: i * size, n: j * size, step: 0, pixels: 0, own: null, painted: null, lake: null};
      // The overview textures seen through this chunk's window.
      const scale = [size / (bw * coarse * cell), size / (bh * coarse * cell)];
      c.frame = new T.Vector4(...scale, (c.x / coarse / cell + .5) / bw, (c.n / coarse / cell + .5) / bh);
      c.lines = new T.Vector4(size / width, size / depth, c.x / width, c.n / depth);
      const material = new T.ShaderMaterial({vertexShader, fragmentShader, uniforms: {...uniforms,
        origin: {value: new T.Vector2(c.x, c.n)}, size: {value: size},
        relief: {value: whole.relief}, ground: {value: whole.ground}, frame: {value: c.frame},
        trails: {value: whole.trails}, ways: {value: whole.ways}, lines: {value: c.lines}}});
      c.mesh = new T.Mesh(new T.BufferGeometry(), material);
      c.mesh.visible = false;
      c.mesh.matrixAutoUpdate = false;
      scene.add(c.mesh);
      chunks.push(c);
    }
  }
  const near = new T.Vector4(chunk / side, chunk / side, 1.5 / side, 1.5 / side), full = new T.Vector4(1, 1, 0, 0);

  async function load(c) {
    loading.add(c);
    try {
      const name = `${base}tiles/${c.i}_${c.j}`;
      const [h, cov] = await Promise.all([bytes(name + '.h.gz'), bytes(name + '.c.gz')]);
      const t = {x: c.x, n: c.n, height: unpackHeight(h, side), cover: new Uint8Array(cov)};
      t.level = flood(t.height, t.cover, side);
      tiles[c.j * nx + c.i] = t;
      const surface_ = t.level && lakeGeometry(t, chunk, cell);
      if (surface_) {
        c.lake = new T.Mesh(surface_, lakes);
        c.lake.renderOrder = 1;
        c.lake.matrixAutoUpdate = false;
        scene.add(c.lake);
      }
      c.fresh = true;
      api.grown++;
    } finally {
      loading.delete(c);
    }
  }

  // Swap between the chunk's own textures and the shared overview.
  function dress(c, on) {
    const u = c.mesh.material.uniforms, t = tiles[c.j * nx + c.i];
    c.own?.relief.dispose();
    c.own?.ground.dispose();
    c.own = on ? surface(t.height, t.cover, side, 0, side, side, cell) : null;
    u.relief.value = (c.own || whole).relief;
    u.ground.value = (c.own || whole).ground;
    u.frame.value = on ? near : c.frame;
  }
  function paint(c, pixels) {
    const u = c.mesh.material.uniforms;
    c.painted?.trails.dispose();
    c.painted?.ways.dispose();
    c.painted = pixels ? painter(c.x, c.n, size, size, pixels) : null;
    u.trails.value = (c.painted || whole).trails;
    u.ways.value = (c.painted || whole).ways;
    u.lines.value = pixels ? full : c.lines;
    c.pixels = pixels;
  }

  // Call every frame with the points that matter (where you are, where you are going);
  // works for at most `budget` milliseconds.
  let busy = true;
  function update(points, altitude, budget) {
    const until = performance.now() + budget;
    for (const c of chunks) {
      c.d = Infinity;
      for (const p of points) {
        const dx = Math.max(c.x - p.x, 0, p.x - c.x - size), dn = Math.max(c.n - p.n, 0, p.n - c.n - size);
        c.d = Math.min(c.d, Math.hypot(dx, dn, Math.max(0, altitude - 2600) * .6));
      }
      c.d /= far;
    }
    chunks.sort((a, b) => a.d - b.d);
    busy = false;
    for (const c of chunks) {
      const has = tiles[c.j * nx + c.i];
      if (c.lake) c.lake.visible = c.d < 1800;
      if (!has && c.d < DETAIL && !loading.has(c) && loading.size < 10) load(c).catch(console.error);
      if (has && c.d > FORGET && !c.step) continue;
      const step = FAR.find(([d]) => c.d < d)[1], pixels = c.d < 160 ? 2048 : c.d < 700 ? 1024 : c.d < 1900 ? 512 : 0;
      const dressed = Boolean(has) && c.d < (c.own ? FORGET : DETAIL);
      if (step === c.step && !c.fresh && pixels === c.pixels && dressed === Boolean(c.own)) continue;
      if (performance.now() > until) { busy = true; break; }
      if (step !== c.step || c.fresh) {
        c.mesh.geometry.dispose();
        c.mesh.geometry = geometry(c, step);
        c.mesh.visible = true;
        c.step = step;
        c.fresh = false;
      }
      if (dressed !== Boolean(c.own)) dress(c, dressed);
      if (pixels !== c.pixels) paint(c, pixels);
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

  const api = {deck: () => -Infinity, grown: 0, meta, width, depth, size, height, water, overview, update, castShadows, chunks,
    // The highest of ground and water.
    top: (x, n) => Math.max(height(x, n), water(x, n)),
    cover: (x, n) => ground(x, n) & 7,
    // 0 in the shadow of a mountain, 1 in the sun, at height y.
    light: (x, n, y) => 1 - T.MathUtils.smoothstep(edge[Math.min(sh - 1, Math.round(n / spacing)) * sw + Math.min(sw - 1, Math.round(x / spacing))] - y, 1, 22),
    canopy: (x, n) => (ground(x, n) & 7) === 7 ? 0 : (ground(x, n) >> 3) * 2,
    ground, fine: (i, j) => Boolean(tiles[j * nx + i]),
    set reach(v) { far = v; },
    ready: () => !busy && !loading.size && chunks.every(c => c.step)};
  return api;
}
