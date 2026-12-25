// The rooms behind the doors of houses: a living room, the dining room of a mountain hut, a lobby, a church,
// a shepherd's hut, a ticket office in front of a cave. The walls and windows are those of the house; houses that
// have a layout of their own are in interiors.js, in the others the furniture is made up.
import * as T from 'three';
import {LIGHT, AIR} from './shading.js';
import {PLACE} from './solid.js';
import {INSIDE} from './caves.js';
import {flames} from './camp.js';
import {random} from './patches.js';
import {layoutOf} from './interiors.js';
import {Joiner, geometry, PLAIN, BOARDS, PLASTER, FLAGS, CLOTH, GLOW, LOGS, METAL, TILES, MAP, PICTURE, STRAW, RUG, PINE, OAK, DARK, WHITE, IRON, STEEL, CLAY, LINEN, RED, GREEN, BRASS, STONE} from './joiner.js';

const {sin, cos, PI, min, max, hypot, abs, floor, sqrt} = Math, {clamp, smoothstep} = T.MathUtils;
const WALL = .3, PANES = 16, BULBS = 8;

// spot, turned: place and normal in the room: to the right of the door, up, away from the door. All light is worked out there.
const vertex = `${LIGHT} ${PLACE}
  attribute vec4 tint; attribute vec3 spot; attribute vec2 grid; varying vec4 vTint; varying vec3 vSpot, vNormal; varying vec2 vGrid;
  void main(){ vTint = tint; vSpot = spot; vNormal = normal; vGrid = grid; gl_Position = place(position); }`;
const fragment = `${LIGHT} ${AIR} varying vec3 vRel, vWorld, vSpot, vNormal; varying vec4 vTint; varying vec2 vGrid;
  // room: left wall, right wall, height, depth; panes: middle of a window and its wall (0 door wall, 1 back, 2 left, 3 right).
  uniform vec4 room, panes[${PANES}], bulbs[${BULBS}], hearth, paneIn[${PANES}], bulbIn[${BULBS}], hearthIn; uniform vec3 sunIn, body; uniform vec2 pane; uniform float sunny, spill;
  // How much of a light that burns in the space z (a0, a1, b0, b1) gets here: walls keep the rest.
  float share(vec4 z){ vec2 d = min(vSpot.xz - z.xz, z.yw - vSpot.xz); return mix(.06, 1., smoothstep(-.12, .0, min(d.x, d.y))); }
  float band(float x, float half_, float w){ return 1. - smoothstep(half_ - w, half_ + w, abs(x)); }
  void main(){
    vec3 p = vSpot, n = normalize(vNormal), base = vTint.rgb; vec2 q = vGrid, px = fwidth(q) + 1e-5; float kind = floor(vTint.w + .5), shiny = 0.;
    vec4 g = texture2D(grain, q / 3.1), fine = texture2D(grain, q / .83);
    if (kind == 1.) {                                             // boards along x
      float row = floor(q.y / .17), tone = fract(sin(row * 91.7) * 437.5); vec4 vein = texture2D(grain, vec2(q.x / 5.3 + tone, q.y / .42));
      base *= (.72 + .36 * tone) * (.72 + .5 * vein.r) * (1. - .55 * band(fract(q.y / .17) - .5 + .5 * sign(.5 - fract(q.y / .17)), .03, px.y / .17)); shiny = .25;
    } else if (kind == 2.) base *= .86 + .2 * g.r + .06 * fine.b;
    else if (kind == 3.) {
      vec2 c = abs(fract(q / .6) - .5); float id = fract(sin(dot(floor(q / .6), vec2(12.98, 78.2))) * 4375.5);
      base *= (.8 + .3 * id) * (.8 + .35 * g.a) * (1. - .5 * smoothstep(.485 - px.x, .495, max(c.x, c.y))); shiny = .4;
    } else if (kind == 4.) base *= .7 + .35 * fine.b + .2 * g.r;
    else if (kind == 6.) {                                        // logs on top of each other, moss in between
      float h = fract(q.y / .26) * 2. - 1., id = floor(q.y / .26); vec4 vein = texture2D(grain, vec2(q.x / 4.1 + id * .37, q.y / .5));
      base *= (.75 + .3 * fract(sin(id * 57.3) * 91.7)) * (.65 + .6 * vein.r) * sqrt(max(1. - h * h * .92, .02)); base = mix(base, vec3(.16, .13, .06), smoothstep(.86, .95, abs(h)) * .8);
      n = normalize(n + vec3(0., h * .75, 0.));
    } else if (kind == 7.) shiny = 1.;
    else if (kind == 8.) { vec2 c = abs(fract(q / .2) - .5); base *= (.85 + .25 * g.r) * (1. - .55 * smoothstep(.45, .485, max(c.x, c.y))); base *= 1. + .25 * band(length(fract(q / .2) - .5) - .25, .03, .03); shiny = .8; }
    else if (kind == 9.) {                                        // a map: woods, meadows, rock, contour lines, trails
      vec4 m = texture2D(grain, q / 2.7 + .21); float h = m.r; base = mix(vec3(.24, .36, .16), vec3(.5, .52, .3), smoothstep(.35, .5, h)); base = mix(base, vec3(.55, .52, .47), smoothstep(.52, .66, h));
      base *= 1. - .3 * step(.82, fract(h * 26.)); base = mix(base, vec3(.12, .25, .5), step(.965, texture2D(grain, q / 1.9 + .6).g) * step(h, .5)); base = mix(base, vec3(.6, .05, .04), step(.972, texture2D(grain, q / 2.3).g));
    } else if (kind == 10.) {                                     // a mountain in a frame
      vec2 u = q * 2.; float ridge = .28 + .5 * (1. - abs(texture2D(grain, vec2(u.x * .13 + vTint.r * 7., .3)).r * 2. - 1.)) - .25 * abs(u.x - .4), far = .55 + .3 * texture2D(grain, vec2(u.x * .3 + vTint.r * 3., .7)).r;
      base = mix(vec3(.42, .53, .62), vec3(.7, .66, .56), u.y); base = u.y < far * .8 ? vec3(.24, .3, .36) : base; base = u.y < ridge ? mix(vec3(.12, .13, .15), vec3(.62, .64, .68), step(.55, texture2D(grain, u * .6).g) * smoothstep(.2, .6, u.y)) : base; base = u.y < .22 + .05 * sin(u.x * 9.) ? vec3(.07, .13, .06) : base;
    } else if (kind == 11.) base *= .45 + 1.1 * texture2D(grain, vec2(q.x / .9, q.y / .09)).b;
    else if (kind == 12.) {
      float w = abs(fract(q.y / .5) - .5), s = step(.32, w), z = abs(fract(q.x / .22 + .5 * step(.5, fract(q.y / .5))) - .5);
      base = mix(base, vec3(.5, .42, .28), s * .8); base = mix(base, vec3(.05, .07, .13), step(w, .1 + z * .25) * (1. - s) * .85); base *= .75 + .4 * fine.b;
    } else if (kind == 13.) {                                     // herringbone boarding in upright fields
      float w = .55, field = floor(q.x / w), up = mod(field, 2.) < 1. ? 1. : -1., s = q.y + up * (q.x - field * w), row = floor(s / .115), tone = fract(sin(row * 57.7 + field * 13.1) * 437.5); vec4 vein = texture2D(grain, vec2((q.x - up * q.y) / 4.1 + tone, s / .5));
      base *= (.7 + .4 * tone) * (.7 + .5 * vein.r) * (1. - .6 * smoothstep(.42 - px.y / .115, .5, abs(fract(s / .115) - .5))) * (1. - .5 * smoothstep(.485 - px.x / w, .5, abs(q.x / w - field - .5))); shiny = .3;
    } else if (kind == 14.) base = mix(base, vec3(.5, .34, .17), step(.5, fract(floor(q.x / .16) * .5 + floor(q.y / .16) * .5))) * (.75 + .4 * g.r);
    else if (kind == 15.) {                                       // rough stones of all sizes, mortar in between
      vec2 u = q / .42, c = floor(u), at; float d0 = 9., d1 = 9., id = 0.;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = c + vec2(x, y), h = fract(sin(vec2(dot(o, vec2(127.1, 311.7)), dot(o, vec2(269.5, 183.3)))) * 4375.5); float d = length(o + .15 + .7 * h - u); if (d < d0) { d1 = d0; d0 = d; id = h.x; at = o + .15 + .7 * h - u; } else d1 = min(d1, d); }
      float gap = smoothstep(.03, .13, d1 - d0); base *= mix(.42, (.72 + .55 * id) * (.65 + .6 * g.a) * (1.1 - .3 * d0), gap); n = normalize(n + (abs(n.y) > .5 ? vec3(at.x, 0., at.y) : abs(n.x) > .5 ? vec3(0., at.y, at.x) : vec3(at, 0.)) * -.35);
    } else base *= .9 + .2 * g.r;
    if (kind == 5.) { gl_FragColor = vec4(blend(base), 1.); }
    else if (kind == 16.) {                                       // stained glass
      vec2 u = q / .13 + .35 * sin(q.yx * 21.), c = abs(fract(u) - .5); float id = fract(sin(dot(floor(u), vec2(12.98, 78.2))) * 4375.5), figure = band(length((q - .5 * vec2(.6, 1.3)) * vec2(1.7, .8)), .3, .03);
      vec3 pane_ = mix(mix(vec3(.08, .16, .5), vec3(.1, .35, .16), step(.5, id)), mix(base, vec3(.75, .5, .1), step(.6, id)), figure);
      gl_FragColor = vec4(blend(pane_ * (skyColor * 1.5 + sunColor * .3 + .02) * smoothstep(.5, .46, max(c.x, c.y))), 1.);
    }
    else {
      vec3 light = vec3(0.), glint = vec3(0.), view = normalize(-vRel); float day = 0., sun = 0.;
      for (int i = 0; i < ${PANES}; i++) {
        vec4 w = panes[i]; if (w.w < -.5) break;
        vec3 N = w.w < .5 ? vec3(0., 0., 1.) : w.w < 1.5 ? vec3(0., 0., -1.) : w.w < 2.5 ? vec3(1., 0., 0.) : vec3(-1., 0., 0.), v = w.xyz - p; float l2 = dot(v, v), l = sqrt(l2);
        float mine = share(paneIn[i]);
        day += mine * (max(dot(n, v) / l, 0.) * .9 + .1) * max(-dot(N, v) / l, 0.) / (l2 + 1.2);
        // The patch of sun behind the glass, with the shadow of its bars.
        float to = dot(sunIn, N), t = dot(v, N) / to;
        if (to < -.02 && t > 0.) { vec3 at = sunIn * t - v; float side = abs(N.z) > .5 ? at.x : at.z, soft = .008 + t * .004; sun += step(.5, mine) * band(side, pane.x, soft) * band(at.y, pane.y, soft) * (1. - .9 * band(side, .03, soft)) * (1. - .9 * band(at.y - pane.y * .3, .02, soft)); }
      }
      vec3 dayColor = mix(skyColor, dot(skyColor, vec3(.33)) * vec3(1.1, 1., .84), .8);
      float corner = min(min(p.x - room.x, room.y - p.x), p.z), edge = min(corner, room.w - p.z), low = min(p.y, room.z - p.y);
      float open = mix(.55, 1., smoothstep(0., .7, edge)) * mix(.6, 1., smoothstep(0., .6, low));
      if (abs(n.y) > .5) open = mix(.55, 1., smoothstep(0., .7, edge));
      light += (dayColor * .8 + sunColor * .06) * day * 4.2 + (dayColor * .5 + sunColor * .07 * sunny) * spill * open * (.75 + .25 * n.y);
      light += sunColor * min(sun, 1.) * sunny * max(dot(n, sunIn), 0.) * .8;
      for (int i = 0; i < ${BULBS}; i++) {
        if (bulbs[i].w <= 0.) continue;
        vec3 v = bulbs[i].xyz - p; float l = length(v), mine = share(bulbIn[i]);
        light += mine * vec3(1., .69, .38) * bulbs[i].w * (max(dot(n, v) / l, 0.) * .8 + .2 * open) / (.7 + l * l * .5);
        glint += mine * vec3(1., .75, .45) * bulbs[i].w * pow(max(dot(n, normalize(v / l + view)), 0.), 60.) / (1. + l * l * .3);
      }
      if (hearth.w > 0.) { vec3 v = hearth.xyz - p; float l = length(v); light += share(hearthIn) * vec3(1., .42, .13) * hearth.w * (max(dot(n, v) / l, 0.) * .75 + .25 * open) / (.4 + l * l * .5); }
      light += lamps() + vec3(.004, .0042, .005);
      vec3 foot = vRel - (body - cameraPosition); light *= 1. - .5 * exp(-dot(foot.xz, foot.xz) * 7.) * exp(-abs(foot.y) * 5.) * step(.5, n.y);
      vec3 color = base * light + glint * shiny * .35;
      gl_FragColor = vec4(blend(color), 1.);
    }
    #include <colorspace_fragment>
  }`;
// Soft shadows under the furniture.
const shadeFragment = `varying vec4 vTint; varying vec2 vGrid; void main(){ vec2 d = smoothstep(vec2(0.), vTint.xy, .5 * vTint.zw - abs(vGrid)); gl_FragColor = vec4(0., 0., 0., .5 * d.x * d.y); }`;

export function createRooms(scene, terrain, uniforms, buildings, places) {
  const own = {room: {value: new T.Vector4()}, panes: {value: Array.from({length: PANES}, () => new T.Vector4())}, bulbs: {value: Array.from({length: BULBS}, () => new T.Vector4())}, hearth: {value: new T.Vector4()},
    paneIn: {value: Array.from({length: PANES}, () => new T.Vector4())}, bulbIn: {value: Array.from({length: BULBS}, () => new T.Vector4())}, hearthIn: {value: new T.Vector4()},
    sunIn: {value: new T.Vector3()}, pane: {value: new T.Vector2(.48, .64)}, sunny: {value: 0}, spill: {value: 0}, shift: {value: new T.Vector3()}}, heat = {value: 0}, fireAt = {value: new T.Vector3()};
  const material = new T.ShaderMaterial({vertexShader: vertex, fragmentShader: fragment, uniforms: {...uniforms, ...own}, side: T.DoubleSide});
  const shadows = new T.ShaderMaterial({vertexShader: vertex, fragmentShader: shadeFragment, uniforms: {...uniforms, ...own}, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
  const steps = [];           // where the floor is higher: [from this depth, height]
  let now = null, clock = 0;

  // mouth: of the cave whose entrance is in this house.
  function open(house, mouth) {
    close();
    const p = buildings.room(house.k), {door, type} = p, ox = sin(door.yaw), on = cos(door.yaw), tx = -on, tn = ox;
    const across = (x, n) => (x - door.x) * tx + (n - door.n) * tn, deep = (x, n) => -(x - door.x) * ox - (n - door.n) * on - WALL;
    const gable = door.side > 1, long = gable ? p.w : p.l, depth = (gable ? p.l : p.w) - 2 * WALL, middle = across(p.x, p.n);
    const LIMIT = {0: [6.6, 5.6], 1: [13, 9], 2: [11, 8], 3: [22, 34], 4: [7.5, 6]}[type], whole = [middle - long / 2 + WALL, middle + long / 2 - WALL];
    // The layout of this very house, if it is known.
    const lay = mouth ? null : layoutOf(nameOf(p), p, {left: whole[0], right: whole[1], deep: depth, high: p.eaves - door.y - .12});
    const floorY = door.y + .02 + (lay?.up || 0);
    let [A0, A1, B] = lay ? lay.room : [...whole, min(depth, mouth ? 6 : LIMIT[1])];
    const wide = min(A1 - A0, mouth ? 7 : LIMIT[0]);
    // The door stays about two fifths from one end.
    if (!lay && A1 - A0 > wide + .8) { const from = clamp(-wide * (p.seed < .5 ? .4 : .6), A0, A1 - wide); if (from > A0 + .9) A0 = from; if (A0 + wide < A1 - .9) A1 = A0 + wide; }
    const eaves = p.eaves - floorY, roomy = eaves - .1;
    let H = lay ? lay.room[3] : min(roomy, {0: 2.5, 1: 2.8, 2: 3, 3: 9, 4: 2.45}[type]);
    const [halfWide, halfHigh] = lay?.pane || [.47, p.pane], cutHalf = halfWide + .03;
    // The windows of the house that open into this room, and which wall each is in.
    const holes = (lay?.glass || []).map(([k, along, y]) => ({k, along, y}));
    if (!lay?.glass) for (const [x, n, y, yaw] of p.windows) {
      const a = across(x, n), b = deep(x, n), k = cos(yaw - door.yaw) > .7 ? 0 : cos(yaw - door.yaw) < -.7 ? 1 : a < 0 ? 2 : 3, along = k < 2 ? a : b, h = y - floorY;
      if (k === 1 && B < depth - .1 || k === 2 && A0 > whole[0] + .1 || k === 3 && A1 < whole[1] - .1) continue;
      const [from, to] = k < 2 ? [A0, A1] : [0, B];
      if (along - .5 < from + .12 || along + .5 > to - .12 || h - p.pane < .2 || h - p.pane > (type === 3 && !lay ? 9 : 1.7) || h + p.pane > roomy - (lay?.up || 0) - .02) continue;
      if (lay?.splits?.some(q => (q.axis === 'a') === k < 2 && abs(q.at - along) < .75)) continue;
      H = max(H, min(roomy, h + p.pane + .12));
      holes.push({k, along, y: h});
    }
    // A storey that starts at another height than the windows outside gets its own.
    if (lay && !holes.length) for (const [k, from, to] of [[0, A0, A1], [2, 0, B], [3, 0, B]]) for (let u = from + 1.3; u < to - .9; u += 2.3) if (k || abs(u) > 1.6) if (!lay.splits?.some(q => (q.axis === 'a') === k < 2 && abs(q.at - u) < .75)) holes.push({k, along: u, y: 1.5});
    H = max(H, 2.15);
    const at = q => [q[0] * tx - (q[2] + WALL) * ox, q[1], -(q[0] * tn - (q[2] + WALL) * on)], j = new Joiner(at), r = q => random(house.k * 7 + q, q * 31 + 5), boxes = [];
    const lamps = [], mid = (A0 + A1) / 2, seen = holes.filter(h => h.y + halfHigh < H + (lay?.tall || 0)).slice(0, PANES);
    let fire = null, back = null;

    // ---- shell ----
    const timber = p.wooden || type === 1, skin = type === 4 ? [[.3, .19, .1], LOGS] : timber ? [[.36, .22, .11], type === 1 && r(1) < .6 ? BOARDS : LOGS] : type === 2 ? [[.6, .58, .52], PLASTER] : type === 3 ? [[.68, .66, .6], PLASTER] : [[[.64, .6, .5], [.5, .55, .5], [.62, .5, .38], [.55, .55, .58]][floor(r(2) * 4)], PLASTER];
    const wall = (k, u, y, out = 0) => k === 0 ? [u, y, -out] : k === 1 ? [u, y, B + out] : k === 2 ? [A0 - out, y, u] : [A1 + out, y, u];
    const ground = type === 4 ? [[.17, .12, .075], PLASTER] : type === 2 || type === 3 || mouth ? [type === 2 ? [.42, .4, .37] : STONE, FLAGS] : [r(3) < .5 ? PINE : [.3, .18, .09], BOARDS];
    // The spaces of the house: [a0, a1, b0, b1] each, with walls, floor and ceiling of its own.
    const above = timber ? [[.36, .23, .12], BOARDS] : [[.68, .66, .62], PLASTER], cells = (lay?.cells || [{box: [A0, A1, 0, B]}]).map(c => ({skin, ground, above, high: H, ...c}));
    const cellAt = (a, b) => cells.find(({box: [a0, a1, b0, b1]}) => a > a0 - .01 && a < a1 + .01 && b > b0 - .01 && b < b1 + .01);
    // Openings in walls, for what stands or hangs beside them; pieces of walls inside the house, for the camera.
    const openings = [], screens = [];
    for (const {box: [a0, a1, b0, b1], high, vault, ...c} of cells) {
      const m = (a0 + a1) / 2;
      j.face([[a0, 0, b0], [a1, 0, b0], [a1, 0, b1], [a0, 0, b1]], [m, -1, (b0 + b1) / 2], ...c.ground, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
      if (vault) for (const e of [a0, a1]) { const l = hypot(m - e, vault); j.face([[e, high, b0], [m, high + vault, b0], [m, high + vault, b1], [e, high, b1]], [e, high + vault + 2, (b0 + b1) / 2], ...c.above, [[b0, 0], [b0, l], [b1, l], [b1, 0]]); }
      else j.face([[a0, high, b0], [a1, high, b0], [a1, high, b1], [a0, high, b1]], [m, high + 1, (b0 + b1) / 2], ...c.above, [[b0, a0], [b0, a1], [b1, a1], [b1, a0]]);
      if (vault) for (const [b, out] of [[b0, -1], [b1, 1]]) j.face([[a0, high, b], [a1, high, b], [m, high + vault, b], [m, high + vault, b]], [m, high, b + out], ...c.skin, [[a0, high], [a1, high], [m, high + vault], [m, high + vault]]);
    }
    const passage = (k, u, half, tall) => ({k, u0: u - half, u1: u + half, y0: 0, y1: tall});
    const cuts = seen.map(h => ({k: h.k, u0: h.along - cutHalf, u1: h.along + cutHalf, y0: h.y - halfHigh, y1: h.y + halfHigh, glass: true}));
    const doorHigh = min(2.1, H - .05);
    cuts.push(passage(0, 0, door.half, doorHigh));
    if (mouth) {
      // The way on into the cave: in the wall that is closest to its mouth, if there is room.
      const ma = across(mouth.x, mouth.n), mb = deep(mouth.x, mouth.n), way = [[1, B - mb], [2, ma - A0], [3, A1 - ma]].sort((q, w) => q[1] - w[1])[0][0], u = way === 1 ? clamp(ma, A0 + 1, A1 - 1) : clamp(mb, 1.6, B - .9);
      back = {k: way, u, half: .7};
      for (let i = cuts.length - 1; i >= 0; i--) if (cuts[i].k === way && cuts[i].u1 > u - .9 && cuts[i].u0 < u + .9) cuts.splice(i, 1);
      cuts.push(passage(way, u, .7, 2.1));
    }
    for (let k = 0; k < 4; k++) {
      const [from, to] = k < 2 ? [A0, A1] : [0, B], mine = cuts.filter(c => c.k === k), lines = [...new Set([from, to, ...mine.flatMap(c => [c.u0, c.u1]), ...cells.flatMap(({box}) => k < 2 ? box.slice(0, 2) : box.slice(2))])].sort((q, w) => q - w), behind = wall(k, k < 2 ? mid : B / 2, H / 2, 1);
      const plate = (u0, u1, y0, y1) => { const [a, , b] = wall(k, (u0 + u1) / 2, 0, -.05), c = cellAt(a, b); if (c && u1 - u0 > .001 && y1 - y0 > .001) j.face([wall(k, u0, y0), wall(k, u1, y0), wall(k, u1, y1), wall(k, u0, y1)], behind, ...c.skin, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]); };
      for (let i = 1; i < lines.length; i++) {
        const u = (lines[i] + lines[i - 1]) / 2, gaps = mine.filter(c => u > c.u0 && u < c.u1).sort((q, w) => q.y0 - w.y0);
        let y = 0;
        for (const c of gaps) { plate(lines[i - 1], lines[i], y, c.y0); y = c.y1; }
        const [ca, , cb] = wall(k, u, 0, -.05);
        plate(lines[i - 1], lines[i], y, cellAt(ca, cb)?.high || H);
      }
      for (const c of mine) {
        const out = c.glass ? WALL * .75 : WALL, m = wall(k, (c.u0 + c.u1) / 2, (c.y0 + c.y1) / 2, out / 2), side = (u0, y0, u1, y1) => { const q = [wall(k, u0, y0), wall(k, u1, y1), wall(k, u1, y1, out), wall(k, u0, y0, out)], away = q[0].map((v, i) => v * 2 - m[i]); j.face(q, away, ...(c.glass ? [WHITE, PLAIN] : [timber ? OAK : WHITE, PLAIN])); };
        side(c.u0, c.y0, c.u0, c.y1); side(c.u1, c.y0, c.u1, c.y1); side(c.u0, c.y1, c.u1, c.y1); side(c.u0, c.y0, c.u1, c.y0);
        const trim = lay?.trim || (type === 2 ? STEEL : timber ? OAK : WHITE), lath = (u0, y0, u1, y1, w, o = .02) => j.rod(wall(k, u0, y0, o), wall(k, u1, y1, o), w, trim, PLAIN, .045);
        for (const [q, w] of [[c.u0 - .04, c.u0 - .04], [c.u1 + .04, c.u1 + .04]]) lath(q, c.y0, w, c.y1 + .08, .08, -.012);
        lath(c.u0 - .08, c.y1 + .04, c.u1 + .08, c.y1 + .04, .08, -.012);
        if (c.glass) {
          const mu = (c.u0 + c.u1) / 2, bar = .21;
          for (const q of [c.u0 + .03, mu, c.u1 - .03]) lath(q, c.y0, q, c.y1, .055, bar);
          for (const q of [c.y0 + .03, c.y0 + (c.y1 - c.y0) * .65, c.y1 - .03, ...lay?.bars ? [c.y0 + (c.y1 - c.y0) * .33] : []]) lath(c.u0, q, c.u1, q, .045, bar);
          j.rod(wall(k, c.u0 - .1, c.y0 - .015, -.05), wall(k, c.u1 + .1, c.y0 - .015, -.05), .22, trim, PLAIN, .03);
          // Curtains, and a pot on every other sill.
          const drape = lay ? lay.curtains : type < 2 && (type ? RED : LINEN);
          if (drape) for (const e of [-1, 1]) for (let q = 0; q < 4; q++) { const u = mu + e * (cutHalf + .05 - q * .055), tone = (q % 2 ? .82 : 1); j.face([wall(k, u, c.y0 - .1, -.035 - .02 * (q % 2)), wall(k, u - e * .06, c.y0 - .1, -.055 + .02 * (q % 2)), wall(k, u - e * .06, c.y1 + .06, -.055 + .02 * (q % 2)), wall(k, u, c.y1 + .06, -.035 - .02 * (q % 2))], behind, drape.map(v => v * tone), CLOTH); }
          if (drape && r(floor(u_(c) * 9)) < .55) { const [a, , b] = wall(k, mu - .2, 0, .06); pot(a, c.y0, b, .07); }
        }
      }
    }
    function u_(c) { return abs(c.u0) + c.k * 3; }
    // The door, standing shut; one walks through it.
    const leaf = (k, half, colour) => { const o = WALL * .8, u = k === 0 ? 0 : back.u, tall = k === 0 ? doorHigh : 2.1; j.face([wall(k, u - half, 0, o), wall(k, u + half, 0, o), wall(k, u + half, tall, o), wall(k, u - half, tall, o)], wall(k, u, 1, 2), colour, BOARDS, [[0, -half], [0, half], [tall, half], [tall, -half]]); for (const y of [.35, tall - .35]) j.rod(wall(k, u - half + .05, y, o - .02), wall(k, u + half - .05, y, o - .02), .035, colour.map(v => v * .8), BOARDS, .12); const [a, y, b] = wall(k, u + half - .12, 1, o - .06); j.box(a - .03, a + .03, y - .015, y + .015, b - .03, b + .03, BRASS, METAL); };
    leaf(0, door.half, timber ? DARK : OAK);
    if (back) { const [a, , b] = wall(back.k, back.u, 1, WALL * .9); j.face([wall(back.k, back.u - .7, 0, .28), wall(back.k, back.u + .7, 0, .28), wall(back.k, back.u + .7, 2.1, .28), wall(back.k, back.u - .7, 2.1, .28)], [a, 1, b].map((v, i) => i === 1 ? v : v * 3 - 2 * (i ? B / 2 : mid)), [.004, .004, .005], GLOW); }
    for (const c of cuts) openings.push({axis: c.k < 2 ? 'b' : 'a', at: [0, B, A0, A1][c.k], ...c});
    // The walls between the spaces. gaps: where they open, [middle, half width, from this height, to that]; glass where there is a window.
    for (const {axis, at: where, from, to, gaps = []} of lay?.splits || []) {
      const spot = (u, y, out = 0) => axis === 'a' ? [where + out, y, u] : [u, y, where + out], lines = [from, to, ...gaps.flatMap(([u, half]) => [u - half, u + half])].sort((q, w) => q - w);
      for (let i = 1; i < lines.length; i++) {
        const u0 = lines[i - 1], u1 = lines[i], u = (u0 + u1) / 2, gap = gaps.find(([m, half]) => abs(m - u) < half), [y0, y1] = gap ? [gap[2] || 0, gap[3] || 2.05] : [0, 0];
        if (u1 - u0 < .001) continue;
        const top = max(...[-1, 1].map(e => { const [a, , b] = spot(u, 0, e * .3); return cellAt(a, b)?.high || 0; })), piece = (low, high) => {
          if (high - low < .001) return;
          for (const e of [-1, 1]) { const [a, , b] = spot(u, 0, e * .3), c = cellAt(a, b); if (c) j.face([spot(u0, low, e * .07), spot(u1, low, e * .07), spot(u1, high, e * .07), spot(u0, high, e * .07)], spot(u, low), ...c.skin, [[u0, low], [u1, low], [u1, high], [u0, high]]); }
          const [p0, , q0] = spot(u0, 0, -.07), [p1, , q1] = spot(u1, 0, .07);
          screens.push([p0, p1, q0, q1, low, high]);
          if (low < .5) boxes.push([p0, p1, q0, q1, 3]);
        };
        piece(0, y0); piece(gap ? y1 : 0, top);
        if (!gap) continue;
        openings.push({axis, at: where, u0, u1, y0, y1});
        const trim = lay.trim || OAK, lath = (q, y, w, v, wide, thick = .2) => j.rod(spot(q, y), spot(w, v), axis === 'a' ? thick : q === w ? thick : wide, trim, BOARDS, axis === 'a' ? wide : q === w ? wide : wide);
        for (const q of [u0, u1]) j.box(...(axis === 'a' ? [where - .1, where + .1, y0, y1 + .05, q - .045, q + .045] : [q - .045, q + .045, y0, y1 + .05, where - .1, where + .1]), trim, BOARDS);
        j.box(...(axis === 'a' ? [where - .1, where + .1, y1, y1 + .09, u0 - .045, u1 + .045] : [u0 - .045, u1 + .045, y1, y1 + .09, where - .1, where + .1]), trim, BOARDS);
        if (y0) { j.box(...(axis === 'a' ? [where - .14, where + .14, y0 - .04, y0, u0 - .08, u1 + .08] : [u0 - .08, u1 + .08, y0 - .04, y0, where - .14, where + .14]), trim, BOARDS); if (gap[4]) for (const q of [1 / 3, 2 / 3]) { lath(u0 + (u1 - u0) * q, y0, u0 + (u1 - u0) * q, y1, .035, .035); lath(u0, y0 + (y1 - y0) * q, u1, y0 + (y1 - y0) * q, .035, .035); } }
      }
    }
    // Beams under the ceiling.
    if (!lay) if (type < 2 || type === 4) for (let b = .9, step = type === 1 ? 1.5 : 1.15; b < B - .3; b += step) j.box(A0, A1, H - .16, H, b - .08, b + .08, DARK, BOARDS);
    if (!lay && type < 2) j.box(mid - .13, mid + .13, H - .3, H - .14, 0, B, DARK, BOARDS);
    // Skirting.
    // Wall k of space c: where it is, from where to where, and its openings.
    const side = (c, k) => { const [a0, a1, b0, b1] = c.box, axis = k < 2 ? 'b' : 'a', at = [b0, b1, a0, a1][k], ends = k < 2 ? [a0, a1, A0, A1] : [b0, b1, 0, B], lo = ends[0] + (abs(ends[0] - ends[2]) < .01 ? 0 : .08), hi = ends[1] - (abs(ends[1] - ends[3]) < .01 ? 0 : .08), inward = [1, -1, 1, -1][k], thick = openings.some(o => o.axis === axis && abs(o.at - at) < .01) || lay?.splits?.some(q => q.axis === axis && abs(q.at - at) < .01 && q.from < hi && q.to > lo) ? (abs(at - [0, B, A0, A1][k]) < .01 ? 0 : .07) : 0; return {axis, at: at + inward * thick, inward, lo, hi, open: openings.filter(o => o.axis === axis && abs(o.at - at) < .01 && o.u1 > lo && o.u0 < hi)}; };
    const beside = (w, u, y, out) => w.axis === 'b' ? [u, y, w.at + w.inward * out] : [w.at + w.inward * out, y, u];
    if (type < 3) for (const c of cells) for (let k = 0; k < 4; k++) {
      const w = side(c, k), edge = [c.box[2], c.box[3], c.box[0], c.box[1]][k];
      if (abs(edge - [0, B, A0, A1][k]) > .01 && !lay.splits?.some(q => q.axis === w.axis && abs(q.at - edge) < .01 && q.from < w.hi && q.to > w.lo)) continue;
      const holes = w.open.filter(o => o.y0 < .1).sort((q, v) => q.u0 - v.u0);
      let from = w.lo;
      for (const {u0, u1} of [...holes, {u0: w.hi, u1: w.hi}]) { if (u0 - from > .1) j.rod(beside(w, from, .05, .012), beside(w, u0, .05, .012), .025, lay?.trim || DARK, PLAIN, .1); from = u1; }
    }

    // ---- furniture ----
    // A place for something a0-a1, b0-b1: free, inside, and out of the way of the doors.
    const lane = [[-door.half - .15, door.half + .15, 0, 1.5]];
    if (back) { const [a, , b] = wall(back.k, back.u, 0); lane.push([a - 1, a + 1, b - 1.1, b + 1.1]); }
    for (const {axis, at, u0, u1, y0} of openings) if (y0 < .1 && lay && at) { const l = u1 - u0 > 1.9 ? .45 : .8; lane.push(axis === 'a' ? [at - l, at + l, u0, u1] : [u0, u1, at - l, at + l]); }
    const put = (a0, a1, b0, b1, build, {high = 1, solid = true, soft = .25, margin = .02} = {}) => {
      if (a0 < A0 - .001 || a1 > A1 + .001 || b0 < -.001 || b1 > B + .001) return false;
      for (const [c0, c1, d0, d1, tall] of [...lane, ...boxes]) { const m = tall === 3 ? -.01 : margin; if (a0 < c1 + m && a1 > c0 - m && b0 < d1 + m && b1 > d0 - m) return false; }
      j.turned((a0 + a1) / 2, (b0 + b1) / 2, 0, build);
      if (solid) boxes.push([a0, a1, b0, b1, high]);
      if (soft) j.shadow(a0, a1, b0, b1, soft);
      return true;
    };
    // Against wall k of a space: w along it, d deep, tries the middle first; build looks away from the wall (+b of its own frame).
    const along = (k, w, d, build, {high = 1, clear = 0, step = .4, from = .5, cell = cells[0]} = {}) => {
      const {axis, at, inward, lo, hi, open} = side(cell, k), n = max(0, hi - lo - w);
      for (let i = 0; i <= n / step + 1; i++) {
        const o = clamp(n * from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step, 0, n), u = lo + o, [q0, q1] = inward > 0 ? [at, at + d] : [at - d, at];
        if (clear && open.some(h => h.u1 + .05 > u && h.u0 - .05 < u + w && h.y0 < clear)) continue;
        const [a0, a1, b0, b1] = axis === 'b' ? [u, u + w, q0, q1] : [q0, q1, u, u + w];
        if (put(a0, a1, b0, b1, () => j.turned(0, 0, [0, PI, -PI / 2, PI / 2][k] * -1, build), {high})) return [(a0 + a1) / 2, (b0 + b1) / 2];
      }
      return false;
    };
    const mug = (a, y, b, c = CLAY) => j.lathe(a, y, b, [[0, .004], [.035, .004], [.038, .09], [.032, .09], [.03, .02]], c, PLAIN, 9), plate = (a, y, b, c = WHITE) => j.lathe(a, y, b, [[0, .006], [.07, .006], [.12, .022], [.115, .026], [.07, .012], [0, .012]], c, PLAIN, 14);
    const bottle = (a, y, b, c = GREEN) => j.lathe(a, y, b, [[0, 0], [.036, 0], [.036, .17], [.013, .22], [.013, .28], [0, .28]], c, METAL, 9), candle = (a, y, b) => { j.lathe(a, y, b, [[.05, 0], [.05, .012], [.014, .02], [.014, .15], [0, .15]], LINEN, PLAIN, 8); j.lathe(a, y + .15, b, [[.004, 0], [.011, .02], [0, .055]], [2.6, 1.5, .5], GLOW, 6); };
    function pot(a, y, b, r0) { j.lathe(a, y, b, [[0, 0], [r0 * .7, 0], [r0, r0 * 1.5], [r0 * .85, r0 * 1.5], [0, r0 * 1.3]], CLAY, PLAIN, 10); for (let i = 0; i < 16; i++) { const t = i * 2.4, l = r0 * (1.3 + (i % 5) * .3), q = [a + cos(t) * r0 * .2, y + r0 * 1.3, b + sin(t) * r0 * .2], w = [a + cos(t) * l * .8, y + r0 * 1.4 + l * (1.1 + .3 * sin(i)), b + sin(t) * l * .8]; j.rod(q, w, r0 * .3, i % 6 ? [.07, .16, .05] : [.5, .08, .1], PLAIN, .006); } }
    const table = (w, d, c = PINE, h = .76) => { j.box(-w / 2, w / 2, h - .045, h, -d / 2, d / 2, c, BOARDS); j.box(-w / 2 + .1, w / 2 - .1, h - .13, h - .045, -d / 2 + .08, d / 2 - .08, c.map(v => v * .8), BOARDS); for (const x of [-1, 1]) for (const z of [-1, 1]) j.rod([x * (w / 2 - .06), 0, z * (d / 2 - .05)], [x * (w / 2 - .13), h - .05, z * (d / 2 - .11)], .07, c.map(v => v * .85), BOARDS); };
    const bench = (w, c = PINE) => { j.box(-w / 2, w / 2, .41, .45, -.15, .15, c, BOARDS); for (const x of [-1, 1]) j.box(x * (w / 2 - .18) - .02, x * (w / 2 - .18) + .02, 0, .41, -.13, .13, c.map(v => v * .85), BOARDS); };
    // A highland chair: four slanted legs and a carved back with a heart (left out) in it.
    const chair = (c = PINE) => { j.box(-.2, .2, .42, .455, -.19, .19, c, BOARDS); for (const x of [-1, 1]) for (const z of [-1, 1]) j.rod([x * .2, 0, z * .19], [x * .13, .43, z * .12], .036, c, PLAIN); j.rod([0, .45, .17], [0, .92, .25], .3, c, BOARDS, .028); };
    const lamp = (a, y, b, colour = [.5, .42, .3], cord = true) => { if (cord) j.rod([a, y + .15, b], [a, H, b], .012, IRON); j.lathe(a, y, b, [[.17, 0], [.13, .1], [.03, .16]], colour, PLAIN, 14); j.lathe(a, y - .005, b, [[0, 0], [.05, .01], [.05, .05], [0, .09]], GLOW_ON, GLOW, 8); lamps.push([a, y - .06, b]); };
    const shelf = (w, y, d = .24, c = OAK) => { j.box(-w / 2, w / 2, y - .025, y, -d / 2, d / 2, c, BOARDS); };
    const frame = (w, h, y, kind, tone, border = OAK) => { j.box(-w / 2 - .04, w / 2 + .04, y - h / 2 - .04, y + h / 2 + .04, -.02, .0, border, BOARDS); j.face([[-w / 2, y - h / 2, .012], [w / 2, y - h / 2, .012], [w / 2, y + h / 2, .012], [-w / 2, y + h / 2, .012]], [0, y, -1], [tone, .4, .4], kind, kind === PICTURE ? [[0, 0], [w / h * .5, 0], [w / h * .5, .5], [0, .5]] : [[0, 0], [w, 0], [w, h], [0, h]]); };
    // Something flat on wall k, where no window or tall thing is.
    const hang = (k, w, from, build, cell = cells[0], exact = false) => {
      const {axis, at, inward, lo, hi, open} = side(cell, k);
      if (hi - lo < w + .2) return false;
      for (let i = 0; i < (exact ? 1 : 24); i++) {
        const u = lo + w / 2 + .1 + ((from + i * .618) % 1) * (hi - lo - w - .2), [a, b] = axis === 'b' ? [u, at + inward * .03] : [at + inward * .03, u];
        if (!exact && (open.some(c => c.u0 - .12 < u + w / 2 && c.u1 + .12 > u - w / 2) || hung.some(h => h[0] === axis && abs(h[3] - at) < .01 && abs(h[1] - u) < (h[2] + w) / 2 + .1) || boxes.some(q => q[4] > 1.2 && q[4] < 3 && a > q[0] - w / 2 && a < q[1] + w / 2 && b > q[2] - w / 2 && b < q[3] + w / 2))) continue;
        hung.push([axis, u, w, at]);
        j.turned(a, b, -[0, PI, -PI / 2, PI / 2][k], build);
        return true;
      }
      return false;
    };
    const hung = [], hooks = (coats = 3) => { j.box(-.55, .55, 1.62, 1.74, -.02, .02, OAK, BOARDS); for (let i = 0; i < 5; i++) { const x = -.44 + i * .22; j.rod([x, 1.68, .02], [x, 1.7, .1], .02, IRON, METAL); if (i < coats) { const c = [[.35, .06, .04], [.05, .13, .24], [.12, .16, .07], [.42, .26, .05]][floor(r(40 + i) * 4)]; for (const [w0, y0, w1, y1, z] of [[.1, 1.66, .17, 1.5, .1], [.17, 1.5, .19, .95, .13]]) j.face([[x - w1, y1, z], [x + w1, y1, z], [x + w0, y0, z - .02], [x - w0, y0, z - .02]], [x, y1, -1], c, CLOTH); for (const e of [-1, 1]) j.face([[x + e * .19, .95, .13], [x + e * .17, 1.5, .1], [x + e * .1, 1.5, .02], [x + e * .14, .95, .02]], [x, 1.2, .05], c.map(v => v * .7), CLOTH); } } };
    const stove = (w, d, h, c) => { j.box(-w / 2 - .04, w / 2 + .04, 0, .14, -d / 2, d / 2 + .04, STONE, PLAIN); j.box(-w / 2, w / 2, .14, h, -d / 2, d / 2, c, TILES); j.box(-w / 2 - .05, w / 2 + .05, h, h + .09, -d / 2, d / 2 + .05, c.map(v => v * .8), PLAIN); j.box(-.17, .17, .38, .68, d / 2, d / 2 + .02, IRON, METAL); j.box(-.11, .11, .44, .5, d / 2 + .015, d / 2 + .024, [1.9, .55, .1], GLOW); const [a, , b] = j.at(0, 0, d / 2 + .25); fire = {at: [a, .5, b], power: .35, flame: false}; };
    const pack = c => { j.lathe(0, 0, 0, [[0, 0], [.17, .02], [.2, .2], [.18, .5], [.1, .62], [0, .63]], c, CLOTH, 10); j.box(-.11, .11, .1, .34, .16, .25, c.map(v => v * .7), CLOTH); };
    const board = (w, h, y) => { j.box(-w / 2 - .04, w / 2 + .04, y - h / 2 - .04, y + h / 2 + .04, -.02, .0, PINE, BOARDS); j.box(-w / 2, w / 2, y - h / 2, y + h / 2, 0, .012, [.03, .04, .035], PLAIN); for (let q = 0; q < h / .11 - 1; q++) { const l = (.35 + .5 * r(60 + q)) * w * .6, Y = y + h / 2 - .1 - q * .11; j.box(-w / 2 + .08, -w / 2 + .08 + l, Y - .012, Y + .012, .012, .015, [.5, .5, .47], PLAIN); j.box(w / 2 - .2, w / 2 - .08, Y - .012, Y + .012, .012, .015, [.55, .5, .3], PLAIN); } };
    const GLOW_ON = [1.7, 1.2, .6], rug = (a, b, w, l, c) => { j.face([[a - w / 2, .012, b - l / 2], [a + w / 2, .012, b - l / 2], [a + w / 2, .012, b + l / 2], [a - w / 2, .012, b + l / 2]], [a, -1, b], c, RUG, w > l ? [[0, 0], [w, 0], [w, l], [0, l]] : [[0, 0], [0, w], [l, w], [l, 0]]); };

    if (lay) lay.furnish({j, r, A0, A1, B, H, mid, door, cells, boxes, steps, lamps, seen, put, along, hang, hooks, mug, plate, bottle, candle, pot, table, bench, chair, lamp, shelf, frame, stove, pack, board, rug, burn: f => { fire = f; }});
    else if (mouth) {
      along(2, 2.2, .75, () => { j.box(-1.1, 1.1, 0, 1, -.37, .37, OAK, BOARDS); j.box(-1.16, 1.16, 1, 1.05, -.42, .42, PINE, BOARDS); for (let q = 0; q < 7; q++) j.box(-.9 + q * .14, -.8 + q * .14, 1.05, 1.17, .1, .13, [.2 + .4 * r(q), .3 + .2 * r(q + 9), .35], PLAIN); j.box(.5, .85, 1.05, 1.3, -.15, .1, IRON, METAL); }, {high: 1});
      along(3, 1.7, .32, () => { for (const y of [.9, 1.35, 1.8]) { shelf(1.7, y, .3); for (let q = 0; q < 5; q++) j.lathe(-.68 + q * .34, y, 0, [[.13, 0], [.125, .07], [.08, .13], [0, .15]], [[.55, .3, .03], RED, [.5, .5, .48]][(q + floor(y * 3)) % 3], METAL, 12); } for (const x of [-.84, .84]) j.box(x - .02, x + .02, 0, 1.9, -.15, .15, OAK, BOARDS); }, {high: 1.9});
      along(0, 1.6, .4, () => bench(1.6), {high: .45});
      hang(1, 1.7, .3, () => frame(1.6, 1.05, 1.6, MAP, .3)); hang(3, 1, .7, () => board(.9, .7, 1.65)); hang(2, .7, .1, () => frame(.6, .45, 1.6, PICTURE, .3));
      lamp(mid, H - .55, B * .5);
    } else if (type === 0) {
      const big = B > 4 && A1 - A0 > 4.4, tiles = [[.12, .24, .15], [.5, .44, .3], [.17, .27, .36], [.3, .12, .07]][floor(r(5) * 4)];
      const corner = r(6) < .5 ? [A0 + .02, A0 + .97] : [A1 - .97, A1 - .02];
      put(corner[0], corner[1], B - .85, B - .02, () => j.turned(0, 0, PI, () => stove(.9, .8, min(1.9, H - .3), tiles)), {high: 2});
      const ta = corner[0] < mid ? A1 - 1.35 : A0 + 1.35, tb = max(2.4, B - 1.5);
      rug(clamp(mid, A0 + 1.1, A1 - 1.1), min(B - 1.1, 2.6), 1.9, 1.3, RED);
      if (put(ta - .72, ta + .72, tb - .42, tb + .42, () => { table(1.4, .8); j.box(-.45, .45, .762, .768, -.41, .41, LINEN, CLOTH); plate(-.35, .768, .1); plate(.35, .768, -.12); mug(-.12, .768, -.18, [.1, .16, .3]); mug(.18, .768, .2); j.lathe(0, .768, 0, [[0, 0], [.1, .01], [.15, .08], [.14, .08], [.09, .02]], [.35, .16, .06], PLAIN, 14); for (let q = 0; q < 5; q++) j.lathe(.06 * cos(q * 1.3), .79 + (q > 3 ? .05 : 0), .06 * sin(q * 1.3), [[0, 0], [.035, .015], [.04, .04], [.02, .07], [0, .07]], q % 2 ? [.45, .06, .03] : [.4, .36, .06], PLAIN, 8); }, {high: .8})) lamp(ta, H - .75, tb, tiles.map(v => v * 1.3));
      for (const [a, b, t] of [[ta - .4, tb + .72, 0], [ta + .4, tb + .72, 0], [ta - .4, tb - .72, PI], [ta + .4, tb - .72, PI]]) put(a - .22, a + .22, b - .22, b + .22, () => j.turned(0, 0, t + (r(floor(a * 5)) - .5) * .4, () => chair()), {high: .5, margin: -.1});
      along(corner[0] < mid ? 2 : 3, 1.3, .46, () => { j.box(-.65, .65, 0, .92, -.23, .23, OAK, BOARDS); j.box(-.69, .69, .92, .96, -.23, .26, PINE, BOARDS); for (const x of [-.32, .32]) { j.box(x - .28, x + .28, .12, .84, .23, .245, [.26, .15, .075], BOARDS); j.box(x - .03, x + .03, .5, .53, .245, .27, BRASS, METAL); } for (const x of [-.63, .63]) j.box(x - .02, x + .02, .96, 1.95, -.23, .02, OAK, BOARDS); j.box(-.65, .65, .96, 1.95, -.23, -.21, DARK, BOARDS); j.box(-.69, .69, 1.95, 2.02, -.23, .05, PINE, BOARDS); for (const y of [1.3, 1.62]) { shelf(1.24, y, .24); } for (let q = 0; q < 5; q++) { const x = -.48 + q * .24; j.turned(x, -.17, 0, () => j.lathe(0, 0, 0, [], WHITE)); j.face([[x - .1, 1.32, -.12], [x + .1, 1.32, -.12], [x + .1, 1.52, -.18], [x - .1, 1.52, -.18]], [x, 1.4, -1], q % 2 ? WHITE : [.25, .35, .5], TILES, [[.0, 0], [.2, 0], [.2, .2], [0, .2]]); mug(x, 1.62, -.08, q % 2 ? CLAY : WHITE); } bottle(-.4, .96, 0); bottle(-.28, .96, .04, [.3, .16, .05]); candle(.35, .96, .05); }, {high: 2.02, clear: 2});
      if (big) along(corner[0] < mid ? 3 : 2, 2, .95, () => { j.box(-1, 1, .18, .34, -.47, .47, OAK, BOARDS); j.box(-1, -.94, 0, 1, -.47, .47, OAK, BOARDS); j.box(.94, 1, 0, .7, -.47, .47, OAK, BOARDS); j.box(-.93, .93, .34, .5, -.45, .45, LINEN, CLOTH); j.box(-.45, .94, .5, .58, -.46, .47, RED, RUG); j.box(-.9, -.5, .5, .64, -.33, .33, WHITE, CLOTH); }, {high: .6, from: 0});
      hang(0, 1.2, .8, () => hooks(3));
      hang(1, .9, .4, () => frame(.8, .55, 1.6, PICTURE, r(11))); hang(2, .6, .3, () => frame(.42, .55, 1.65, PICTURE, r(12))); hang(3, .6, .6, () => { j.box(-.13, .13, 1.5, 1.9, -.02, .06, DARK, BOARDS); j.lathe(0, 0, 0, [], WHITE); j.face([[-.1, 1.68, .064], [.1, 1.68, .064], [.1, 1.86, .064], [-.1, 1.86, .064]], [0, 1.7, -1], WHITE, PLAIN); j.rod([0, 1.77, .068], [.05, 1.8, .068], .008, IRON); j.rod([0, 1.77, .068], [-.01, 1.85, .068], .006, IRON); j.rod([0, 1.5, .03], [.03, 1.3, .03], .006, BRASS); });
      if (!lamps.length) lamp(mid, H - .45, B / 2);
    } else if (type === 1) {
      const w = min(4.2, (A1 - A0) * .6), place = B - 2.05;
      put(clamp(mid - w / 2, A0, A1 - w), clamp(mid - w / 2, A0, A1 - w) + w, max(1.7, place), max(1.7, place) + .7, () => {
        j.box(-w / 2, w / 2, 0, 1.04, -.3, .3, PINE, BOARDS); j.box(-w / 2 - .06, w / 2 + .06, 1.04, 1.1, -.37, .37, OAK, BOARDS);
        // Cake under glass, mugs, a kettle, a till.
        j.lathe(-w / 2 + .5, 1.1, 0, [[0, 0], [.17, 0], [.17, .02], [.02, .03], [.02, .1], [.2, .11], [.2, .13]], WHITE, PLAIN, 16); j.lathe(-w / 2 + .5, 1.23, 0, [[.16, 0], [.16, .07], [0, .075]], [.42, .24, .08], CLOTH, 16);
        for (let q = 0; q < 6; q++) mug(-w / 2 + .95 + (q % 3) * .11, 1.1, -.08 + floor(q / 3) * .12, q % 2 ? [.12, .2, .32] : WHITE);
        j.lathe(w / 2 - 1, 1.1, .05, [[0, 0], [.13, 0], [.15, .1], [.1, .2], [.03, .22], [0, .25]], STEEL, METAL, 14); j.box(w / 2 - .5, w / 2 - .15, 1.1, 1.32, -.15, .15, IRON, METAL);
      }, {high: 1.1});
      const sw = min(w, 3.4);
      along(1, sw, .32, () => { for (const y of [.9, 1.3, 1.7, 2.05]) if (y < H - .3) { shelf(sw, y, .3); for (let q = 0; q < sw / .16 - 1; q++) { const x = -sw / 2 + .14 + q * .16, v = r(80 + q + floor(y * 10)); if (v < .35) mug(x, y, 0, v < .15 ? CLAY : WHITE); else if (v < .6) bottle(x, y, 0, v < .45 ? GREEN : [.3, .15, .04]); else if (v < .72) plate(x, y, 0); } } for (const x of [-sw / 2, sw / 2]) j.box(x - .025, x + .025, 0, min(2.2, H - .2), -.15, .15, OAK, BOARDS); }, {high: 2.1, clear: 2});
      along(r(7) < .5 ? 2 : 3, 1, .85, () => stove(.95, .8, min(1.7, H - .4), [.13, .22, .14]), {high: 2, from: .95, clear: 1.8});
      for (let b = 2.1; b < B - 2.6; b += 2.05) for (let a = A0 + 1.15; a < A1 - .9; a += 2.35) put(a - .85, a + .85, b - .78, b + .78, () => {
        const v = floor(a * 13 + b * 7);
        table(1.7, .72, [.4, .26, .13]); for (const e of [-1, 1]) j.turned(0, e * .6, 0, () => bench(1.6, [.38, .24, .12]));
        mug(-.4 + r(v) * .3, .76, -.15, r(v + 1) < .5 ? WHITE : [.12, .2, .32]); if (r(v + 2) < .6) plate(.35, .76, .12); if (r(v + 3) < .5) mug(.5, .76, -.16, CLAY); if (r(v + 4) < .5) candle(.02, .76, .05);
        if (r(v + 5) < .4) j.turned(-.15, .1, r(v) * 2, () => { j.box(-.21, .21, .762, .766, -.15, .15, [.3, .4, .3], MAP); });
      }, {high: .8, margin: .25});
      for (let a = A0 + 2.4; a < A1 - 1.4; a += 3.6) lamp(a, H - .7, min(B * .42, 3.4), [.1, .16, .11]);
      hang(0, 1.2, .85, () => hooks(5)); hang(0, 1.2, .1, () => hooks(4)); hang(2, 1.7, .35, () => frame(1.6, 1.1, 1.6, MAP, .3)); hang(3, 1.2, .5, () => board(1.1, .85, 1.65)); hang(3, .8, .2, () => frame(.7, .5, 1.65, PICTURE, r(12))); hang(2, .8, .8, () => frame(.7, .5, 1.65, PICTURE, r(13)));
      hang(1, 1.7, .9, () => { for (const e of [-1, 1]) { j.rod([e * .75, 1.35, .02], [-e * .75, 2.05, .02 + .015 * e], .07, e < 0 ? [.4, .22, .08] : [.36, .2, .08], BOARDS, .014); } j.rod([0, 1.45, .06], [0, 2.1, .06], .025, OAK, BOARDS); j.rod([-.13, 2.1, .06], [.1, 2.12, .06], .035, STEEL, METAL, .02); });
      for (const [k, c] of [[0, RED], [1, [.05, .14, .26]], [2, [.4, .25, .04]]]) along(0, .45, .42, () => pack(c), {high: .6, from: .2 + k * .3, step: .5});
    } else if (type === 2) {
      along(1, min(3.2, (A1 - A0) * .5), .8, () => { const w = min(3.2, (A1 - A0) * .5); j.box(-w / 2, w / 2, 0, 1.05, -.3, .3, [.34, .24, .15], BOARDS); j.box(-w / 2 - .05, w / 2 + .05, 1.05, 1.1, -.35, .4, [.09, .09, .095], METAL); j.box(-.6, -.25, 1.1, 1.36, -.05, -.02, IRON, METAL); pot(w / 2 - .3, 1.1, 0, .1); }, {high: 1.1, from: .3});
      along(1, 1.5, .12, () => { j.box(-.75, .75, 0, 2.25, -.05, .02, STEEL.map(v => v * .7), METAL); for (const e of [-1, 1]) j.box(e * .33 - .32, e * .33 + .32, .02, 2.1, .02, .04, STEEL, METAL); j.box(.85, .93, 1, 1.25, -.02, .02, STEEL, METAL); }, {high: 2.2, from: .95});
      for (const k of [2, 3]) along(k, 2, .85, () => { const c = k === 2 ? [.14, .19, .23] : [.3, .13, .07]; j.box(-1, 1, .1, .42, -.42, .42, c, CLOTH); j.box(-1, 1, .42, .86, -.42, -.2, c, CLOTH); for (const e of [-1, 1]) j.box(e * .92 - .08, e * .92 + .08, .1, .6, -.42, .42, c, CLOTH); for (const e of [-.42, .42]) j.box(e - .4, e + .4, .42, .52, -.2, .4, c.map(v => v * 1.2), CLOTH); }, {high: .8});
      put(mid - .55, mid + .55, B * .5 - .35, B * .5 + .35, () => { j.box(-.55, .55, .4, .44, -.35, .35, [.3, .19, .1], BOARDS); for (const x of [-.45, .45]) j.box(x - .02, x + .02, 0, .4, -.25, .25, IRON, METAL); j.turned(.1, 0, .3, () => j.box(-.15, .15, .44, .455, -.1, .1, [.4, .45, .3], MAP)); }, {high: .45});
      rug(mid, B * .5, 2.6, 1.8, [.2, .22, .24]);
      for (const k of [0, 2, 3]) along(k, .6, .6, () => pot(0, 0, 0, .24), {high: 1.2, from: .02});
      hang(2, 1.5, .3, () => frame(1.4, .8, 1.65, PICTURE, r(12))); hang(3, 1.5, .5, () => frame(1.4, .9, 1.65, MAP, .3)); hang(0, .9, .8, () => frame(.8, .55, 1.65, PICTURE, r(13)));
      for (let a = A0 + 1.6; a < A1 - 1; a += 3) j.lathe(a, H - .1, B * .45, [[.22, .1], [.22, .02], [0, 0]], GLOW_ON, GLOW, 16), lamps.push([a, H - .3, B * .45]);
    } else if (type === 3) {
      const aisle = clamp(mid, A0 + 1.2, A1 - 1.2), altar = B - min(2.6, B * .3), tall = min(H - .4, 4.2);
      if (A1 - A0 > 3) {
        j.box(A0, A1, 0, .16, altar - .2, B, STONE, FLAGS); steps.push([altar - .2, .16]);
        rug(aisle, altar / 2 + .6, .9, altar - 1.6, RED);
        for (let b = 2.1; b < altar - 1.2; b += .95) for (const e of [-1, 1]) { const from = e < 0 ? A0 + .15 : aisle + .55, to = e < 0 ? aisle - .55 : A1 - .15; if (to - from > .7) put(from, to, b, b + .5, () => { const w = to - from; j.box(-w / 2, w / 2, .42, .46, -.05, .25, OAK, BOARDS); j.box(-w / 2, w / 2, .46, .92, .25, .29, OAK, BOARDS); j.box(-w / 2, w / 2, .86, .89, .27, .42, OAK, BOARDS); for (const x of [-w / 2, w / 2]) j.box(x - .03, x + .03, 0, .95, -.1, .3, DARK, BOARDS); }, {high: .9, margin: -.01}); }
      }
      put(aisle - .8, aisle + .8, B - 1.15, B - .35, () => { j.box(-.8, .8, .16, 1.05, -.38, .38, [.55, .5, .4], PLAIN); j.box(-.86, .86, 1.05, 1.1, -.43, .43, WHITE, CLOTH); for (const e of [-1, 1]) { j.lathe(e * .6, 1.1, 0, [[.05, 0], [.05, .015], [.012, .03], [.012, .2], [.02, .21], [.018, .4], [0, .4]], BRASS, METAL, 10); j.lathe(e * .6, 1.5, 0, [[.004, 0], [.011, .02], [0, .055]], [2.6, 1.5, .5], GLOW, 6); } pot(0, 1.1, .1, .09); }, {high: 1.1});
      j.turned(aisle, B, PI, () => { j.box(-.75, .75, 1.3, tall, 0, .05, [.24, .13, .06], BOARDS); for (const e of [-1, 1]) j.lathe(e * .85, .16, .1, [[.1, 0], [.07, .08], [.07, tall - .35], [.1, tall - .25]], BRASS, METAL, 12); j.box(-1, 1, tall - .06, tall + .1, 0, .22, BRASS, METAL); const y = (1.3 + tall) / 2; j.box(-.045, .045, y - .55, y + .6, .06, .1, DARK, BOARDS); j.box(-.33, .33, y + .2, y + .29, .06, .1, DARK, BOARDS); });
      for (const k of [2, 3]) for (const q of [.2, .45, .7]) hang(k, .5, q, () => frame(.36, .46, 1.75, PICTURE, r(floor(q * 50) + k)));
      for (let b = 2.5; b < B - 1 && lamps.length < BULBS; b += 4.5) { j.rod([aisle, H, b], [aisle, H - 1.2, b], .02, IRON); j.lathe(aisle, H - 1.35, b, [[.35, .06], [.37, .1], [.35, .12]], BRASS, METAL, 18); for (let q = 0; q < 8; q++) j.lathe(aisle + .36 * cos(q * PI / 4), H - 1.24, b + .36 * sin(q * PI / 4), [[.012, 0], [.012, .06], [0, .1]], GLOW_ON, GLOW, 6); lamps.push([aisle, H - 1.2, b]); }
    } else {
      // A shepherd's hut: the fire is never let out, cheese dries in its smoke.
      const small = A1 - A0 < 4 || B < 4, fa = small ? (A0 + 1.1 < -.9 ? A0 + 1 : A1 - 1) : clamp(mid, A0 + 1.4, A1 - 1.4), fb = small ? B - .95 : B * .52;
      if (put(fa - .55, fa + .55, fb - .55, fb + .55, () => {
        for (let q = 0; q < 11; q++) { const t = q / 11 * PI * 2; j.turned(cos(t) * .46, sin(t) * .46, t * 1.7, () => j.lathe(0, -.01, 0, [[.09, 0], [.115 + .02 * sin(q * 5), .06], [.08, .13], [0, .15]], STONE.map(v => v * (.6 + .4 * r(q + 20))), PLASTER, 7)); }
        for (let q = 0; q < 5; q++) { const t = q * 1.26; j.rod([cos(t) * .33, .05, sin(t) * .33], [-cos(t) * .04, .26, -sin(t) * .04], .075, DARK, BOARDS); }
        // The cauldron hangs from the beam on a chain.
        j.rod([0, .98, 0], [0, H - .1, 0], .016, IRON, METAL); j.lathe(0, .62, 0, [[0, 0], [.14, .02], [.22, .14], [.21, .32], [.225, .34], [.2, .33], [.2, .29], [0, .28]], [.16, .08, .035], METAL, 16); j.rod([-.21, .95, 0], [0, 1.12, 0], .014, IRON, METAL); j.rod([.21, .95, 0], [0, 1.12, 0], .014, IRON, METAL);
      }, {high: .6, soft: 0})) fire = {at: [fa, .42, fb], power: 1.5, flame: true};
      for (const k of [fa < mid ? 3 : 2, 1]) if (along(k, 1.95, .85, () => { j.box(-.97, .97, .3, .36, -.42, .42, PINE, BOARDS); for (const x of [-.9, .9]) j.box(x - .04, x + .04, 0, .3, -.4, .4, DARK, BOARDS); j.box(-.95, .95, .36, .5, -.4, .4, [.42, .32, .12], STRAW); j.box(-.6, .75, .5, .56, -.38, .41, [.55, .5, .42], CLOTH); }, {high: .6})) break;
      for (const k of [1, 2, 3]) if (along(k, 1.5, .34, () => { for (const y of [1, 1.4, 1.8]) if (y < H - .25) { shelf(1.5, y, .32, PINE); for (let q = 0; q < 8; q++) { const x = -.62 + q * .177; j.turned(x, .02, PI / 2, () => j.lathe(0, y, 0, y > 1.5 ? [[0, 0], [.075, 0], [.08, .07], [.07, .09], [0, .1]] : [[0, 0], [.02, .005], [.05, .06], [.055, .1], [.05, .14], [.02, .195], [0, .2]], q % 3 ? [.5, .3, .08] : [.58, .42, .17], PLAIN, 10)); } } for (const x of [-.75, .75]) j.box(x - .025, x + .025, 0, min(1.95, H - .15), -.16, .16, DARK, BOARDS); }, {high: 1.9, clear: 1.9})) break;
      for (const q of [.1, .9]) along(q < .5 ? 1 : 2, .45, .45, () => { j.lathe(0, 0, 0, [[0, .03], [.15, .03], [.19, .34], [.17, .34], [.14, .06]], PINE, BOARDS, 14); for (const y of [.08, .27]) j.lathe(0, y, 0, [[.165 + y * .1, 0], [.168 + y * .1, .035]], DARK, PLAIN, 14); }, {high: .4, from: q});
      for (const [a, b, t] of [[fa - 1.05, fb, PI / 2], [fa + 1.05, fb, PI / 2], [fa, fb - 1.05, 0]]) put(a - (t ? .17 : .55), a + (t ? .17 : .55), b - (t ? .55 : .17), b + (t ? .55 : .17), () => j.turned(0, 0, t, () => bench(1.05, [.33, .21, .11])), {high: .45});
      along(0, .8, .7, () => { for (let q = 0; q < 26; q++) { const t = q * 2.4, l = .32 * sqrt(r(q + 70)); j.rod([cos(t) * l - .2, .05 + .4 * (1 - l * 2.6) * r(q + 90), sin(t) * l], [cos(t) * l + .22, .08 + .4 * (1 - l * 2.6) * r(q + 90), sin(t) * l + .1], .16, [.4, .34, .12], STRAW, .06); } }, {high: .3, from: .95});
      hang(0, 1.2, .1, () => hooks(2)); hang(2, .3, .6, () => { j.rod([0, 1, .05], [0, 1.95, .05], .025, PINE, BOARDS); j.rod([-.09, 1.95, .05], [.09, 1.93, .05], .03, BRASS, METAL, .02); });
      if (!fire || B > 5) lamp(A1 > 1.7 ? 1.1 : max(-1.1, A0 + .6), H - .42, 1.2, [.1, .1, .1]);
    }

    // ---- what the shader needs ----
    own.room.value.set(A0, A1, H, B);
    own.pane.value.set(halfWide, halfHigh);
    // Those that lost their place to a door leave no gap in the list. Each light stays in its own space.
    const lit = seen.filter(h => cuts.some(c => c.glass && c.k === h.k && c.u0 === h.along - cutHalf)), space = (a, b) => cellAt(a, b) || cells[0], reach = c => new T.Vector4(...(c.reach || c.box)), bright = new Set();
    own.panes.value.forEach((v, i) => { const h = lit[i]; if (!h) return v.set(0, 0, 0, -1); const [a, , b] = wall(h.k, h.along, 0, -.05), c = space(a, b); bright.add(c); v.set(...wall(h.k, h.along, h.y, WALL * .7), h.k); own.paneIn.value[i].copy(reach(c)); });
    lamps.length = min(lamps.length, BULBS);
    const always = lamps.map(l => !bright.has(space(l[0], l[2])) && ![...bright].some(c => c.reach));
    own.bulbs.value.forEach((v, i) => { const l = lamps[i]; if (!l) return v.set(0, 0, 0, 0); v.set(...l, 0); own.bulbIn.value[i].copy(reach(space(l[0], l[2]))); });
    if (fire) own.hearthIn.value.copy(reach(space(fire.at[0], fire.at[2])));
    const meshes = [new T.Mesh(geometry(j), material), new T.Mesh(geometry(j.shade), shadows)];
    if (fire?.flame) { fireAt.value.set(0, 0, 0); meshes.push(flames(uniforms, fireAt, heat)); }
    meshes.forEach((m, i) => { m.frustumCulled = m.matrixAutoUpdate = false; m.layers.set(INSIDE); m.renderOrder = i; scene.add(m); });

    const anchor = new T.Vector3(door.x, floorY, -door.n), toRoom = (x, n) => [across(x, n), deep(x, n)], toMap = (a, b) => [door.x + a * tx - (b + WALL) * ox, door.n + a * tn - (b + WALL) * on];
    now = {
      gate: back && toMap(...wall(back.k, back.u, 0, .3).filter((_, i) => i !== 1)),
      house, plan: p, cells, door, anchor, meshes, fire, lamps, always, ox, on, tx, tn, seen: own.panes.value.filter(v => v.w >= 0).length, volume: (A1 - A0) * B,
      at: q => { const [x, y, z] = at(q); return new T.Vector3(anchor.x + x, anchor.y + y, anchor.z + z); },
      inner: v => [across(v.x, -v.z), v.y - floorY, deep(v.x, -v.z)],
      enter(behind) {
        if (behind && back) { const [a, , b] = wall(back.k, back.u, 0, -1.1), [x, n] = toMap(a, b), [u, , v] = wall(back.k, back.u, 0, 0), [x1, n1] = toMap(u, v); return [x, floorY, n, Math.atan2(x - x1, n - n1)]; }
        const [x, n] = toMap(0, 1); return [x, floorY, n, Math.atan2(-ox, -on)];
      },
      floor: (x, n) => { const [, b] = toRoom(x, n); return floorY + (steps.find(([from]) => b > from)?.[1] || 0); },
      roof: (x, n) => { const [a, b] = toRoom(x, n); return floorY + (cellAt(a, b)?.high || H); },
      push(q, gap) {
        let [a, b] = toRoom(q.x, q.n);
        const inDoor = abs(a) < door.half && b < gap + .02, gate = back && wall(back.k, back.u, 0), inBack = back && (back.k === 1 ? abs(a - back.u) < .6 && b > B - gap - .02 : abs(b - back.u) < .6 && (back.k === 2 ? a < A0 + gap + .02 : a > A1 - gap - .02));
        for (const [a0, a1, b0, b1, high] of boxes) {
          if (high < .3 || a < a0 - gap || a > a1 + gap || b < b0 - gap || b > b1 + gap) continue;
          const ways = [[a - a0 + gap, 0], [a1 + gap - a, 1], [b - b0 + gap, 2], [b1 + gap - b, 3]].sort((q, w) => q[0] - w[0])[0];
          if (ways[1] === 0) a = a0 - gap; else if (ways[1] === 1) a = a1 + gap; else if (ways[1] === 2) b = b0 - gap; else b = b1 + gap;
        }
        if (inDoor) { a = clamp(a, -door.half + gap * .6, door.half - gap * .6); b = max(b, -.6); }
        else if (!(inBack && gate)) { a = clamp(a, A0 + gap, A1 - gap); b = clamp(b, gap, B - gap); }
        [q.x, q.n] = toMap(a, b);
        return q;
      },
      // The camera stays between the walls.
      free(from, dx, dy, dz, far) {
        const [a, y, b] = now.inner(from), da = dx * tx - dz * tn, db = -(dx * ox - dz * on);
        for (const [q, d, lo, hi] of [[a, da, A0, A1], [b, db, 0, B], [y, dy, 0, H]]) if (abs(d) > 1e-5) far = min(far, max(0, (d > 0 ? hi - .16 - q : lo + .16 - q) / d));
        for (const [a0, a1, b0, b1, y0, y1] of screens) {
          let from_ = 0, to = far;
          for (const [q, d, lo, hi] of [[a, da, a0, a1], [y, dy, y0, y1], [b, db, b0, b1]]) {
            if (abs(d) < 1e-6) { if (q < lo - .1 || q > hi + .1) to = -1; continue; }
            const t0 = (lo - .1 - q) / d, t1 = (hi + .1 - q) / d;
            from_ = max(from_, min(t0, t1)); to = min(to, max(t0, t1));
          }
          if (to > from_) far = from_;
        }
        return far;
      },
      light(w) { w.set(...now.shine, 1); },
      through(x, n) { const [a, b] = toRoom(x, n); if (b < -.08 && abs(a) < door.half + .1) return 'door'; if (back && (back.k === 1 ? b > B + .08 : back.k === 2 ? a < A0 - .08 : a > A1 + .08)) return 'back'; return null; },
      shine: [0, 0, 0]
    };
    return now;
  }
  // What the map calls the house: some have a layout of their own.
  function nameOf(p) {
    const near = places.filter(q => ['hut', 'museum', 'landmark'].includes(q.k) && hypot(q.x - p.x, q.y - p.n) < 40).sort((q, w) => hypot(q.x - p.x, q.y - p.n) - hypot(w.x - p.x, w.y - p.n));
    return near.find(q => (buildings.at(q.x, q.y, 0) || buildings.at(q.x, q.y, 14))?.k === p.k) || null;
  }
  function close() {
    if (!now) return;
    for (const m of now.meshes) { scene.remove(m); m.geometry.dispose(); }
    now = null;
    steps.length = 0;
  }

  return {
    open, close,
    // Outside in front of the door.
    step({k}) { const {door} = buildings.room(k); return [door.x + sin(door.yaw) * 2.2, door.n + cos(door.yaw) * 2.2, door.yaw]; },
    shell({k}) { const p = buildings.room(k); return new T.Vector4(p.x, 0, -p.n, .6); },
    get fire() { return now?.fire ? now.fire.flame ? 1 : .35 : 0; },
    // eye: the camera; body: where the hiker is.
    update(dt, eye, body) {
      if (!now) return;
      clock += dt;
      const {anchor, ox, on, tx, tn, fire, lamps, always, seen, volume} = now, {sunDir: {value: sun}, skyColor: {value: sky}, sunColor: {value: rays}} = uniforms, half = own.pane.value;
      own.shift.value.copy(anchor).sub(eye);
      own.sunIn.value.set(sun.x * tx - sun.z * tn, sun.y, -(sun.x * ox - sun.z * on));
      own.sunny.value = terrain.light(anchor.x, -anchor.z, anchor.y + 3) * smoothstep(sun.y, 0, .06);
      own.spill.value = min(1.1, seen * half.x * half.y * 4 / volume * 11 + .1);
      const [r, g, b] = [sky.r, sky.g, sky.b].map((v, i) => (v * .5 + [rays.r, rays.g, rays.b][i] * .07 * own.sunny.value) * own.spill.value), dim = 1 - smoothstep(r + g + b, .05, .34), on_ = lamps.length ? dim : 0;
      own.bulbs.value.forEach((v, i) => { if (i < lamps.length) v.w += (max(on_, always[i] ? .8 : .4) * (lamps.length > 2 ? 1.5 : 2) - v.w) * min(1, dt * 3 + (v.w ? 0 : 1)); });
      const flick = .84 + .09 * sin(clock * 11) + .06 * sin(clock * 17.3 + 1) + .05 * sin(clock * 29.7);
      heat.value = .78;
      if (fire) { own.hearth.value.set(...fire.at, fire.power * flick); if (fire.flame) fireAt.value.copy(now.at([fire.at[0], .07, fire.at[2]])); } else own.hearth.value.set(0, 0, 0, 0);
      // The light the hiker stands in.
      const p = now.inner(body), sum = [r * 1.5 + .004, g * 1.5 + .004, b * 1.5 + .005], add = (l, c, w) => { const d = hypot(l[0] - p[0], l[1] - p[1] - 1, l[2] - p[2]); for (let i = 0; i < 3; i++) sum[i] += c[i] * w / (.8 + d * d * .5); };
      for (const v of own.bulbs.value) if (v.w > 0) add([v.x, v.y, v.z], [1, .75, .5], v.w * .9);
      for (const v of own.panes.value) if (v.w >= 0) add([v.x, v.y, v.z], [sky.r, sky.g, sky.b], .55);
      if (fire) add(fire.at, [1, .42, .13], own.hearth.value.w * .5);
      now.shine = sum;
    }
  };
}
