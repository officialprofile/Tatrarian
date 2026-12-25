// Mountain huts, shelters and houses from OpenStreetMap plans, with gabled roofs.
import * as T from 'three';
import {createPatches, material} from './patches.js';
import {bytes} from './detail.js';

// Each vertex: place = (across, level, along) on the unit house, kind = part and wall axis.
// Parts: 0 wall, 1 roof, 2 chimney, 3 dormer wall, 4 dormer roof.
function house() {
  const place = [], kind = [];
  const tri = (part, axis, ...pts) => pts.forEach(p => { place.push(p[0], p[1], p[2]); kind.push(part, axis, p[3] || 0, p[4] || 0); });
  const quad = (part, axis, a, b, c, d) => tri(part, axis, a, b, c, a, c, d);
  for (const s of [1, -1]) {
    quad(0, 1, [s, 0, s], [s, 0, -s], [s, 1, -s], [s, 1, s]);
    quad(0, 0, [-s, 0, s], [s, 0, s], [s, 1, s], [-s, 1, s]);
    tri(0, 0, [-s, 1, s], [s, 1, s], [0, 2, s]);
    quad(1, 1, [s, 1, s], [s, 1, -s], [0, 2, -s], [0, 2, s]);
    quad(2, 0, [-s, 0, s], [s, 0, s], [s, 1, s], [-s, 1, s]);
    quad(2, 1, [s, 0, s], [s, 0, -s], [s, 1, -s], [s, 1, s]);
    for (const at of [-.55, 0, .55]) {
      const p = (x, y, z) => [x, y, z, s, at];
      quad(3, 1, p(1, 0, s), p(1, 0, -s), p(1, 1, -s), p(1, 1, s));
      for (const e of [1, -1]) tri(3, 0, p(1, 0, e), p(1, 1, e), p(0, 1, e));
      quad(4, 1, p(1, 1, s), p(1, 1, -s), p(0, 1, -s), p(0, 1, s));
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(place, 3));
  g.setAttribute('kind', new T.Float32BufferAttribute(kind, 4));
  return g;
}

const vertex = `
  // door: number of its wall (-1: none), place along the wall, its sill below the eaves, half its width (the fraction)
  // and the height of a storey in centimetres.
  attribute vec4 kind, door;
  varying vec3 vWorld; varying vec2 vFace; varying float vPart, vType, vSeed, vLit, vSpan, vRows; varying vec3 vFoot; varying vec4 vDoor; varying float vRow;
  // more: height of the ground at the four corners above slot.y.
  float footing(float x, float z){ return mix(mix(more.z, more.w, x), mix(more.x, more.y, x), z); }
  void main(){
    float type = mod(floor(look.w), 8.), part = kind.x, wall = slot.w, hw = look.y * .5, hl = look.z * .5;
    float pitch = type == 1. ? 1.05 : type == 2. ? .04 : type == 3. ? (look.y < 5.5 ? 2.6 : 1.3) : type == 4. ? .75 : .85;
    float ridge = min(hw * pitch, 14.), over = min(hw * .25, type == 2. ? .1 : .7);
    vec3 p = position, q;
    vRow = part > 2.5 ? 2.75 : floor(door.w) / 100.;
    vDoor = vec4(door.yz, fract(door.w), part < .5 && abs(door.x - (kind.y > .5 ? step(p.x, 0.) : 2. + step(p.z, 0.))) < .5 ? 1. : 0.);
    if (part < .5) {
      q = vec3(p.x * hw, min(p.y, 1.) * wall + max(p.y - 1., 0.) * ridge, p.z * hl);
      vFace = vec2(mix(q.x, q.z, kind.y), wall - q.y);
      vSpan = mix(hw, hl, kind.y);
      float sx = step(0., p.x), sz = step(0., p.z);
      // Ground at both ends of this wall and the height of its eaves.
      vFoot = kind.y < .5 ? vec3(footing(0., sz), footing(1., sz), wall) : vec3(footing(sx, 0.), footing(sx, 1.), wall);
    } else if (part < 1.5) {
      q = vec3(p.x * (hw + over), p.y < 1.5 ? wall - over * ridge / hw + .15 : wall + ridge + .15, p.z * (hl + over));
      vFace = vec2(q.z, abs(q.x) * sqrt(1. + pitch * pitch));
      vSpan = hl;
    } else if (part < 2.5) {
      float has = step(3.5, hl) * step(type, 1.5);
      q = vec3(hw * .3 + p.x * .38, wall + p.y * (ridge + .9) * has, hl * .45 + p.z * .38);
      vFace = q.xy; vSpan = 1.;
    } else {
      float has = step(.5, type) * step(type, 1.5) * step(6., hl) * step(3.5, hw);
      float x = mix(.22, .8, p.x);
      float y = p.y < .5 ? ridge * (1. - x) : ridge * mix(.78, .74, p.x);
      if (part > 3.5) { x = mix(.2, .87, p.x); y = ridge * mix(.8, .73, p.x) + .12; }
      float half_ = part > 3.5 ? 1.35 : 1.1;
      q = vec3(kind.z * hw * x, wall + y, kind.w * hl + p.z * half_) * has;
      if (has < .5) q = vec3(0., wall, 0.);
      vFace = vec2(p.z * half_, ridge * .76 - y); vSpan = 1.1;
    }
    vRows = floor(look.w / 8.) * vRow;
    vec3 at = slot.xyz + turned(q * vec3(1., presence(), 1.));
    vWorld = at; vPart = part; vType = type; vSeed = fract(look.w); vLit = sunlit(slot.xyz);
    gl_Position = project(at);
  }`;

const fragment = `
  varying vec3 vWorld; varying vec2 vFace; varying float vPart, vType, vSeed, vLit, vSpan, vRows; varying vec3 vFoot; varying vec4 vDoor; varying float vRow;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float band(float x, float half_, float w){ return 1. - smoothstep(half_ - w, half_ + w, abs(x)); }
  void main(){
    vec3 n = normalize(cross(dFdx(vRel), dFdy(vRel)));
    vec4 g = texture2D(grain, vFace / 7. + vSeed);
    float hut = step(.5, vType) * step(vType, 1.5), timber = step(3.5, vType), block = step(1.5, vType) * step(vType, 2.5);
    // Pixel size in metres, taken before the pattern repeats.
    vec2 px = fwidth(vFace);
    bool roof = abs(vPart - 1.) < .5 || vPart > 3.5;
    vec3 base, glow = vec3(0.);
    if (roof) {
      vec3 sheet = vSeed < .3 ? vec3(.17, .06, .04) : vSeed < .6 ? vec3(.10, .085, .075) : vSeed < .8 ? vec3(.07, .075, .08) : vec3(.05, .085, .06);
      base = mix(sheet, vSeed < .5 ? vec3(.045, .075, .055) : vec3(.12, .05, .035), hut);
      base = mix(base, vec3(.16, .14, .12), timber * .8);
      base = mix(base, vec3(.22), block);
      base *= (.7 + .6 * g.b) * (1. - .3 * band(fract(vFace.y / .45) - .5, .08, px.y / .45) * (1. - block));
      float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y);
      base = mix(base, vec3(.55, .59, .66), snow * smoothstep(.15, .4, n.y + (g.r - .5) * .2));
    } else if (abs(vPart - 2.) < .5) {
      base = vec3(.2, .15, .13) * (.6 + g.a * .7);
    } else {
      vec3 plaster = vSeed < .4 ? vec3(.62, .58, .5) : vSeed < .7 ? vec3(.55, .47, .33) : vec3(.5, .5, .48);
      vec3 planks = mix(vec3(.17, .095, .05), vec3(.27, .17, .09), fract(vSeed * 7.)) * (.6 + .7 * g.r) * (1. - .45 * band(fract(vFace.y / .24) - .5, .07, px.y / .24));
      float wooden = max(max(hut, timber), step(.8, vSeed) * (1. - block));
      base = mix(plaster * (.8 + .3 * g.r), planks, wooden);
      // Windows in rows counted down from the eaves; granite below the last row.
      float below = vFace.y, count = floor((vSpan * 2. - .8) / 2.3 + .004), rows = vRow, high = min(1., rows / 2.6);
      vec2 cell = vec2(vFace.x / 2.3 + mod(count, 2.) * .5, below / rows), id = floor(cell);
      vec2 w = (fract(cell) - .5) * vec2(2.3, rows);
      float inside = step(1., count) * step(abs(id.x + .5 - mod(count, 2.) * .5) , count * .5) * step(0., below) * step(below, vRows);
      inside *= vPart > 2.5 ? 1. : 1. - timber * step(vSpan, 3.01);
      // No window reaches into the hillside.
      float middle = (id.x + .5 - mod(count, 2.) * .5) * 2.3 / vSpan * .5 + .5, sill = vFoot.z - (id.y + .5) * rows - .78 * high;
      if (vPart < .5) inside *= step(mix(vFoot.x, vFoot.y, middle) + abs(vFoot.y - vFoot.x) / vSpan * .35 + .3, sill);
      // None where the door is.
      float tall = min(2.1, vDoor.y - .2);
      if (vDoor.w > .5 && abs((id.x + .5 - mod(count, 2.) * .5) * 2.3 - vDoor.x) < vDoor.z + .8 && vDoor.y - (id.y + .5) * rows - .78 * high < tall + .2) inside = 0.;
      float stone = (vPart < .5 ? 1. : 0.) * smoothstep(-.1, .1, below - vRows);
      base = mix(base, vec3(.25, .24, .225) * (.45 + .9 * texture2D(grain, vFace / 13.).a), stone);
      float frame = band(w.x, .62, px.x) * band(w.y, .78 * high, px.y) * inside * (1. - stone), glass = band(w.x, .48, px.x) * band(w.y, .64 * high, px.y) * inside * (1. - stone);
      glass *= 1. - .8 * band(w.x, .04, px.x);
      base = mix(base, vec3(.62, .6, .55), frame);
      float on = step(hut > .5 ? .25 : .6, hash(id + floor(vSeed * 991.)));
      base = mix(base, mix(vec3(.03, .04, .05), skyColor * .35, .5), glass);
      glow = vec3(1.5, .78, .28) * glass * on * smoothstep(.35, .9, night);
      if (vDoor.w > .5) {
        // Boards in a frame; a lit pane in the doors of huts and stations.
        vec2 q = vec2(vFace.x - vDoor.x, vDoor.y - vFace.y); float wide = vDoor.z;
        float border = band(q.x, wide + .13, px.x) * step(0., q.y) * (1. - smoothstep(tall + .13 - px.y, tall + .13 + px.y, q.y)), leaf = band(q.x, wide, px.x) * step(0., q.y) * (1. - smoothstep(tall - px.y, tall + px.y, q.y));
        vec3 wood = mix(vec3(.16, .085, .04), vSeed < .33 ? vec3(.045, .085, .06) : vSeed < .66 ? vec3(.2, .11, .05) : vec3(.09, .06, .045), .75) * (.65 + .6 * g.r) * (1. - .5 * band(fract(q.x / .14) - .5, .06, px.x / .14));
        wood *= 1. - .6 * band(q.x, .012, px.x) * step(.7, wide);
        float pane = band(abs(q.x) - (wide > .7 ? wide * .5 : 0.), min(wide * .55, .26), px.x) * band(q.y - tall * .68, .3, px.y) * max(hut, block), knob = 1. - smoothstep(.02, .035 + px.x, length(vec2(abs(q.x) - (wide > .7 ? .1 : wide - .1), q.y - 1.)));
        base = mix(base, vec3(.5, .47, .42) * (.8 + .3 * g.r), border);
        base = mix(base, mix(wood, vec3(.05, .06, .07), pane) + knob * .35, leaf);
        glow = mix(glow, vec3(1.3, .7, .28) * pane * smoothstep(.35, .9, night), border);
      }
    }
    float lit = max(dot(n, sunDir), 0.) * vLit * uncovered(vRel);
    vec3 color = base * (sunColor * lit + ambient() * (.5 + .4 * n.y)) + glow;
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

export async function createBuildings(scene, terrain, uniforms, road, base = 'data/') {
  const a = new Int32Array(await bytes(base + 'buildings.gz')), count = a.length / 7;
  const col = (c, k) => a[c * count + k], lists = new Map(), size = terrain.size;
  for (let k = 0; k < count; k++) {
    const key = `${Math.floor(col(0, k) / 10 / size)}_${Math.floor(col(1, k) / 10 / size)}`;
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key).push(k);
  }
  // The same houses by squares of 40 m, each in every square it reaches with a gap of up to 14 m.
  const CELL = 40, cells = new Map(), cell = (i, j) => i * 4096 + j;
  for (let k = 0; k < count; k++) {
    const x = col(0, k) / 10, n = col(1, k) / 10, r = Math.hypot(col(2, k), col(3, k)) / 20 + 20;
    for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((n - r) / CELL); j <= (n + r) / CELL; j++) {
      const list = cells.get(cell(i, j));
      if (list) list.push(k); else cells.set(cell(i, j), [k]);
    }
  }
  const shared = {...uniforms, reach: {value: 1}}, doors = new Map();
  // How house k stands on its ground.
  function plan(k) {
    const x = col(0, k) / 10, n = col(1, k) / 10, w = col(2, k) / 10, l = col(3, k) / 10, turn = col(4, k) / 1000, h = col(5, k) / 10, c = Math.cos(turn), s = Math.sin(turn);
    const at = (u, v) => terrain.height(x + u * w / 2 * c - v * l / 2 * s, n + u * w / 2 * s + v * l / 2 * c);
    const corners = [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)], [p, q, r, t] = corners, low = Math.min(...corners);
    // Ground bulging between the corners counts for all of them.
    const bulge = Math.max(0, at(0, -1) - (p + q) / 2, at(0, 1) - (r + t) / 2, at(-1, 0) - (p + r) / 2, at(1, 0) - (q + t) / 2);
    // The eaves stay above the uphill side; only very wide plans on steep slopes are cut into the hill.
    const high = Math.min(low + 9, Math.max(...corners) + bulge);
    // Above the villages houses are timber.
    const type = col(6, k) === 0 && low > 1000 ? 4 : col(6, k), floors = Math.max(1, Math.round(h / 2.7));
    return {k, x, n, w, l, turn, c, s, corners, bulge, low, high, base: low - .5, eaves: high + h, type, seed: (k * .618034) % 1 * .998, floors, storey: h / floors};
  }
  // Metres of the house (across, along) to the map, and the columns of windows of a wall `span` long.
  const spread = (p, u, v) => [p.x + u * p.c - v * p.s, p.n + u * p.s + v * p.c];
  const columns = span => { const count = Math.floor((span - .8) / 2.3 + .004); return Array.from({length: Math.max(0, count)}, (_, i) => (i + .5 - count / 2) * 2.3); };
  // Its walls: the way out and the length; f runs along them as it does in the shader.
  const WALLS = [[1, 0], [-1, 0], [0, -1], [0, 1]], onWall = (p, [a, b], f, out) => spread(p, a * (p.w / 2 + out) + (b ? f : 0), b * (p.l / 2 + out) - (a ? f : 0));
  // Doors known from descriptions: a place in the house, the way they face; they are at its western end.
  const KNOWN = [[16852, 22318, Math.PI]];
  // The door is where the road is near, the ground level and nothing stands in front; null for sheds.
  function doorOf(k) {
    if (doors.has(k)) return doors.get(k);
    const p = plan(k);
    let best = null;
    const own = KNOWN.find(([x, n]) => (within(x, n, 0) || within(x, n, 14))?.k === k);
    if (Math.min(p.w, p.l) >= 2.8) WALLS.forEach((wall, side) => {
      const [a, b] = wall, span = a ? p.l : p.w, yaw = Math.atan2(a * p.c - b * p.s, a * p.s + b * p.c);
      if (own && Math.cos(yaw - own[2]) < .7) return;
      for (const f of columns(span).filter(f => (own || Math.abs(f) < 3.6) && Math.abs(f) < span / 2 - .8).concat(own ? [] : 0)) {
        const [x, n] = onWall(p, wall, f, .25), [far, away] = onWall(p, wall, f, 1.7), y = terrain.height(x, n), other = within(far, away, .1);
        const cost = Math.min(road(far, away), 40) + 8 * Math.abs(terrain.height(far, away) - y) + 4 * (p.high - y) + (other && other.k !== k ? 200 : 0) + (p.type === 3 ? a ? 300 : 0 : b ? 4 : 0) + Math.abs(f) * .8 + (own ? (x - p.x) * 100 : 0);
        if (!best || cost < best.cost) { const [x0, n0] = onWall(p, wall, f, 0); best = {k, side, f, x: x0, n: n0, y: y + .04, yaw, half: p.type === 1 || p.type === 2 || p.type === 3 && p.w > 6 ? .8 : .5, cost}; }
      }
    });
    if (terrain.fine(Math.floor(p.x / size), Math.floor(p.n / size))) doors.set(k, best);
    return best;
  }
  const layer = createPatches(scene, terrain, {size, margin: 20,
    levels: [{geometry: house(), from: 0, to: 9000, material: material(shared, {range: [0, 0, 6000, 9000], soft: 300,
      vertex, fragment, side: T.DoubleSide})}],
    fill(i, j) {
      const list = lists.get(`${i}_${j}`) || [], [slot, look, more, door] = [0, 0, 0, 0].map(() => new Float32Array(list.length * 4));
      list.forEach((k, m) => {
        const {x, n, w, l, turn, corners, bulge, base, eaves, type, seed, floors, storey} = plan(k), d = doorOf(k);
        slot.set([x, base, -n, eaves - base], m * 4);
        more.set(corners.map(q => q + bulge - base), m * 4);
        look.set([turn, w, l, 8 * floors + type + seed], m * 4);
        door.set(d ? [d.side, d.f, eaves - d.y, d.half + Math.round(storey * 100)] : [-1, 0, 0, Math.round(storey * 100)], m * 4);
      });
      return {slot, look, more, door, count: list.length};
    }});
  function within(x, n, gap) {
    for (const k of cells.get(cell(Math.floor(x / CELL), Math.floor(n / CELL))) || []) {
      const dx = x - col(0, k) / 10, dn = n - col(1, k) / 10, w = col(2, k) / 20 + gap, l = col(3, k) / 20 + gap;
      if (Math.abs(dx) > w + l || Math.abs(dn) > w + l) continue;
      const c = Math.cos(col(4, k) / 1000), s = Math.sin(col(4, k) / 1000), u = dx * c + dn * s, v = dn * c - dx * s;
      if (Math.abs(u) < w && Math.abs(v) < l) return {k, u, v, w, l, c, s};
    }
    return null;
  }
  return {
    update(points, eye, reach, budget) {
      shared.reach.value = Math.max(.6, reach);
      return layer(points, eye, Math.max(.6, reach), performance.now() + budget);
    },
    // Move a point standing inside a house out through the nearest wall.
    push(p, gap) {
      const hit = within(p.x, p.n, gap);
      if (hit) {
        let {u, v, w, l, c, s, k} = hit;
        if (w - Math.abs(u) < l - Math.abs(v)) u = Math.sign(u || 1) * w; else v = Math.sign(v || 1) * l;
        p.x = col(0, k) / 10 + u * c - v * s;
        p.n = col(1, k) / 10 + u * s + v * c;
      }
      return p;
    },
    // Top of the roof at (x, n) above sea level, 0 where there is no house.
    roof(x, n, gap = 0) {
      const hit = within(x, n, gap);
      if (!hit) return 0;
      const p = plan(hit.k), half = p.w / 2, pitch = p.type === 1 ? 1.05 : p.type === 2 ? .04 : p.type === 3 ? p.w < 5.5 ? 2.6 : 1.3 : p.type === 4 ? .75 : .85;
      return p.eaves + Math.min(half * pitch, 14) * Math.max(0, 1 - Math.abs(hit.u) / half) + .15;
    },
    at(x, n, gap) { const hit = within(x, n, gap); return hit ? {k: hit.k} : null; },
    // The nearest door within reach of (x, n), seen from outside.
    door(x, n, reach) {
      let best = null;
      const seen = new Set();
      for (const [a, b] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) seen.add(`${Math.floor((x + a) / size)}_${Math.floor((n + b) / size)}`);
      for (const key of seen) for (const k of lists.get(key) || []) {
        if (Math.abs(col(0, k) / 10 - x) > 60 || Math.abs(col(1, k) / 10 - n) > 60) continue;
        const d = doorOf(k), away = d ? Math.hypot(d.x - x, d.n - n) : Infinity;
        if (away < reach && (!best || away < best.d)) best = {...d, d: away};
      }
      return best;
    },
    // All that the room behind the door needs to know: the plan, the door and the windows [x, n, height of the middle, way out].
    room(k) {
      const p = plan(k), door = doorOf(k), windows = [], high = Math.min(1, p.storey / 2.6);
      if (door) WALLS.forEach((wall, side) => {
        const span = wall[0] ? p.l : p.w;
        if (p.type === 4 && span < 6.02) return;
        for (const f of columns(span)) for (let row = 0; row < p.floors; row++) {
          const y = p.eaves - (row + .5) * p.storey, [x, n] = onWall(p, wall, f, 0), [u, v] = onWall(p, wall, f, .3);
          if (y - .78 * high < terrain.height(u, v) + .02 || side === door.side && Math.abs(f - door.f) < door.half + .8 && y - .78 * high - door.y < 2.3) continue;
          windows.push([x, n, y, Math.atan2(wall[0] * p.c - wall[1] * p.s, wall[0] * p.s + wall[1] * p.c)]);
        }
      });
      return {...p, door, windows, pane: .64 * high, wooden: p.type === 1 || p.type === 4 || p.type !== 2 && p.seed >= .8};
    },
    // Is there a house around this point?
    inside(x, y, n, gap) {
      const hit = within(x, n, gap);
      return Boolean(hit) && y < terrain.height(x, n) + col(5, hit.k) / 10 + Math.min(14, col(2, hit.k) / 20) + 2;
    }
  };
}
