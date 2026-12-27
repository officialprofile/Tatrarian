// Forest, dwarf pine, meadow and stones, placed from the canopy map and the land cover.
import * as T from 'three';
import {createPatches, material, random} from './patches.js';
import {BOULDER, SWARD} from './shading.js';
import {createFlowers, FLOWERS} from './flowers.js';
import {createGrowth} from './growth.js';
import {createNursery} from './nursery.js';
import {MONTHS} from './season.js';
import {CROWNS, TREES} from './trees.js';
import {TWIGS, CUT, crown, spruce, shrub, tussock} from './leaves.js';

// ---- shapes (unit height, root at the origin) ----
function mesh(position, extra = {}) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  for (const [name, [data, n]] of Object.entries(extra)) g.setAttribute(name, new T.Float32BufferAttribute(data, n));
  return g;
}

// Plain cones for the forest far away.
function cones(tiers, sides) {
  const p = [], normal = [], leaf = [];
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, base = .1 + .82 * k, r = .165 * (1 - k * .88) * (t ? 1 : .86), top = Math.min(1, base + .92 / tiers * 1.35);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map(m => (m + t * .63) / sides * Math.PI * 2), na = [Math.sin(a) * .85, .5, Math.cos(a) * .85], nb = [Math.sin(b) * .85, .5, Math.cos(b) * .85];
      p.push(Math.sin(a) * r, base, Math.cos(a) * r, Math.sin(b) * r, base, Math.cos(b) * r, 0, top, 0);
      normal.push(...na, ...nb, (na[0] + nb[0]) / 2, .7, (na[2] + nb[2]) / 2);
      leaf.push(1, 1, 1);
    }
  }
  return mesh(p, {normal: [normal, 3], leaf: [leaf, 1]});
}

// How a crown sits on its trunk. base: where it begins, as a share of the height: x - y * radius / height, at least z, at most w
// (narrow crowns belong to trees in a dense wood, which are bare below). round: a and b in t^a (1 - t)^b, the outline from there up.
const SHAPES = {limba: {base: [.12, .3, .03, .1], round: [.26, .62]}, leafy: {base: [.62, 1.7, .1, .42], round: [.42, .46]}};

// The far trees: an egg or a cone whose outline the shader takes from the species. position: (x, share of the crown, z).
function lathe(rings, sides) {
  const p = [], ring = t => i => { const a = (i + t * 1.7) / sides * Math.PI * 2; return [Math.sin(a), t, Math.cos(a)]; };
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) {
    const [a, b] = [ring(rings[r]), ring(rings[r + 1])], q = [a(i), a(i + 1), b(i), b(i + 1)];
    p.push(...q[0], ...q[1], ...q[2]);
    if (rings[r + 1] < 1) p.push(...q[2], ...q[1], ...q[3]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  return g;
}

// Dwarf pine from afar: a low dome of upturned twigs.
function bush(arms) {
  const p = [], normal = [];
  for (let i = 0; i < arms; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + .5) / arms), h = .95 * Math.sqrt(1 - r * r * .75) * (.8 + .3 * random(i, 5));
    const x = Math.sin(a) * r, z = Math.cos(a) * r, w = 1.15 / Math.sqrt(arms);
    for (let s = 0; s < 3; s++) {
      const b = a + s * 2.094, c = b + 2.094;
      p.push(x + Math.sin(b) * w, h * .35, z + Math.cos(b) * w, x + Math.sin(c) * w, h * .35, z + Math.cos(c) * w, x * 1.12, h, z * 1.12);
      for (const q of [b, c]) normal.push(x * .8 + Math.sin(q) * .5, .6, z * .8 + Math.cos(q) * .5);
      normal.push(x * .6, .9, z * .6);
    }
  }
  return mesh(p, {normal: [normal, 3]});
}

// ---- shading ----
// CARDS: near levels made of pictures of twigs.
const treeVertex = `
  attribute float leaf; uniform float wind;
  varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLeaf, vLit, vKind;
  #ifdef CARDS
    varying vec2 vUv;
  #endif
  void main(){
    float size = slot.w * presence();
    vec3 p = position;
    p.xz *= .82 + .5 * fract(look.w * 13.7) + smoothstep(9., 2., slot.w) * .5;
    p.xz *= WIDTH;
    // Fir keeps its width almost to the blunt top.
    vKind = look.y; if (vKind > 1.5) p.xz *= .95 + 1.1 * position.y * position.y;
    vWorld = slot.xyz + turned(p) * size;
    float sway = position.y * position.y * slot.w * .012 * wind;
    vWorld.xz += sway * vec2(sin(time * 1.4 + slot.x * .07) + .5 * wind, cos(time * 1.1 + slot.z * .06) * .6);
    #ifdef CARDS
      vUv = uv; vWorld.y += leaf * uv.y * .012 * wind * slot.w * .1 * sin(time * 2.6 + position.x * 40. + slot.x);
    #endif
    vNormal = turned(normal); vUp = position.y; vSeed = look.w; vLeaf = leaf; vLit = sunlit(slot.xyz);
    gl_Position = project(vWorld);
  }`;
// Colours shared by near and far trees, so that they do not change as you come closer.
const LEAFY = `
  // kind: as in CONES in trees.js.
  vec3 leafy(float seed, float tone, float kind){
    float larch = step(.5, kind) * step(kind, 1.5), fir = step(1.5, kind), young = fract(seed * 3.1) * (1. - .7 * fir);
    vec3 c = mix(vec3(1.), vec3(.88, .98, 1.08), fir) * mix(vec3(.022, .052, .024), vec3(.05, .092, .03), young) * mix(vec3(1.), vec3(1.25, 1.35, .85), fresh * .5);
    vec3 needles = mix(mix(vec3(.085, .13, .035), vec3(.09, .19, .035), fresh), vec3(.42, .24, .035), autumn);
    return mix(c, mix(needles, vec3(.105, .078, .055), dry), larch) * tone;
  }`;
const treeFragment = `
  ${LEAFY}
  varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLeaf, vLit, vKind;
  void main(){
    open_();
    vec3 n = normalize(vNormal);
    vec4 g = texture2D(grain, vec2(atan(n.x, n.z) * .35 + vSeed, vWorld.y * .16));
    vec4 twigs = texture2D(grain, vec2(atan(n.x, n.z) * 1.9 + vSeed * 3., vWorld.y * .55));
    vec3 bark = vec3(.085, .062, .045) * (.6 + g.r);
    vec3 base = mix(bark, leafy(vSeed, (.55 + .9 * g.b) * (.45 + 1.1 * twigs.r) * (1. - .35 * smoothstep(.6, .9, twigs.g)), vKind), vLeaf);
    float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y) * smoothstep(.2, .75, n.y + (g.r - .5) * .4 + (twigs.r - .5) * .7) * vLeaf;
    base = mix(base, vec3(.55, .59, .66), snow * .85);
    float open = smoothstep(.05, .85, vUp);
    float sun = max(dot(n, sunDir) * .7 + .3, 0.) * vLit * mix(.3, 1.1, open);
    vec3 color = base * (sunColor * sun + ambient() * (.3 + .6 * open) * (.65 + .35 * n.y));
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;
const branchFragment = `
  ${LEAFY} ${CUT}
  varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLeaf, vLit, vKind;
  void main(){
    open_();
    vec3 n = normalize(vNormal), base; float alpha = 1., open = smoothstep(.0, .9, vUp), tip = 0.;
    if (vLeaf > .9) {
      vec4 c = cut();
      alpha = c.a; tip = smoothstep(.1, 1., vUv.y);
      base = mix(leafy(vSeed, (.35 + 1.5 * c.r) * (.8 + .4 * c.b) * mix(.45, 1.35, tip), vKind), vec3(.075, .052, .036), c.g);
      // Snow lies on the upper side of the branches.
      float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y) * smoothstep(.25, .6, n.y + c.r * .35 - .2 * c.b);
      base = mix(base, vec3(.55, .59, .66), snow * .9);
    } else {
      vec4 g = texture2D(grain, vec2(atan(n.x, n.z) * .5 + vSeed, vWorld.y * .5));
      base = vLeaf > .2 ? leafy(vSeed, .1 + .5 * g.b, vKind) : vec3(.085, .062, .045) * (.35 + 1.2 * g.g);
    }
    float sun = max(dot(n, sunDir) * .7 + .3, 0.), through = pow(max(dot(normalize(vRel), sunDir), 0.), 4.) * .5 * tip;
    vec3 color = base * (sunColor * (sun + through) * vLit * mix(.3, 1.1, open) + ambient() * (.3 + .6 * open) * (.7 + .3 * n.y));
    gl_FragColor = vec4(air(color, vWorld), alpha);
    #include <colorspace_fragment>
  }`;

// ---- limba and broad-leaved trees; look: turn, radius of the crown / height, number in CROWNS, seed ----
const CROWN = `
  uniform vec4 form[${CROWNS.length}], berry[${CROWNS.length}]; uniform vec2 round_[${CROWNS.length}]; uniform vec3 leafColour[${CROWNS.length}], barkColour[${CROWNS.length}]; uniform float keeps[${CROWNS.length}], wind;
  varying vec3 vWorld, vNormal, vColour, vBark; varying vec4 vBerry; varying float vUp, vSeed, vLit, vBare;
  float dress(){
    int s = int(look.z + .5);
    vColour = leafColour[s] * (.78 + .44 * fract(look.w * 23.7)); vBark = barkColour[s]; vBerry = berry[s]; vBare = 1. - max(keeps[s], leaves);
    vSeed = look.w; vLit = sunlit(slot.xyz);
    return clamp(form[s].x - form[s].y * look.y, form[s].z, form[s].w);
  }
  void swing(float up){ vWorld.xz += up * up * slot.w * .01 * wind * vec2(sin(time * 1.4 + slot.x * .07) + .5 * wind, cos(time * 1.1 + slot.z * .06) * .6); }`;
const crownVertex = `${CROWN}
  attribute float leaf; attribute vec3 corner; varying float vLeaf; varying vec2 vUv;
  void main(){
    float size = slot.w * presence(), base = dress(), thick = .008 + .035 * look.y; vec3 p = position;
    if (leaf < .25) p = vec3(position.xz * corner.x * thick, position.y * mix(base, 1., .9)).xzy;
    else {
      p = vec3(position.x * look.y, mix(base, 1., position.y), position.z * look.y);
      p += corner * (leaf < .9 ? thick * .45 : clamp(.5 + .62 * look.y * slot.w, .6, 3.4) / slot.w);
    }
    vWorld = slot.xyz + turned(p) * size;
    swing(p.y);
    vUv = uv; if (leaf > .9) vWorld.y += uv.y * .05 * wind * sin(time * 2.6 + position.x * 40. + slot.x);
    vNormal = turned(normal); vUp = leaf < .25 ? p.y * .3 : clamp((p.y - base) / (1. - base), 0., 1.); vLeaf = leaf;
    gl_Position = project(vWorld);
  }`;
const crownFragment = `
  ${CUT}
  varying vec3 vWorld, vNormal, vColour, vBark; varying vec4 vBerry; varying float vUp, vSeed, vLit, vBare, vLeaf;
  void main(){
    open_();
    vec3 n = normalize(vNormal), base; float alpha = 1., open = smoothstep(-.15, .8, vUp), tip = 0.;
    if (vLeaf > .9) {
      vec4 c = cut();
      // Buds open one after another in April, and the leaves fall one after another.
      if (c.g < .5 && c.b < vBare - .02 && vBare < .95) discard;
      alpha = c.a; tip = smoothstep(.1, 1., vUv.y);
      base = mix(vColour * (.35 + 1.25 * c.r) * (.8 + .4 * c.b) * mix(.62, 1.3, tip), vBark * (.5 + .8 * c.r), c.g);
      base = mix(base, vBerry.rgb * (.5 + .5 * c.r), step(1. - vBerry.a, c.b) * step(c.g, .5));
      // Snow lies on the upper side of the branches.
      float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y) * smoothstep(.25, .6, n.y + c.r * .35 - .2 * c.b);
      base = mix(base, vec3(.55, .59, .66), snow * mix(.9, .55, c.g));
    } else base = vBark * (.4 + 1.1 * texture2D(grain, vec2(atan(n.x, n.z) * .5 + vSeed, vWorld.y * .4)).g);
    float sun = max(dot(n, sunDir) * .7 + .3, 0.), through = pow(max(dot(normalize(vRel), sunDir), 0.), 4.) * .5 * tip;
    vec3 color = base * (sunColor * (sun + through) * vLit * mix(.3, 1.1, open) + ambient() * (.34 + .6 * open) * (.7 + .3 * n.y));
    gl_FragColor = vec4(air(color, vWorld), alpha);
    #include <colorspace_fragment>
  }`;
const roundVertex = `${CROWN}
  void main(){
    float size = slot.w * presence(), base = dress(), t = position.y; vec2 k = round_[int(look.z + .5)];
    float peak = k.x / (k.x + k.y), wide = pow(max(t, .0001), k.x) * pow(max(1. - t, .0), k.y) / (pow(peak, k.x) * pow(1. - peak, k.y));
    vec3 p = vec3(position.x * wide * look.y, mix(base, 1., t), position.z * wide * look.y);
    p.xz *= WIDTH * (.9 + .25 * fract(look.w * 57. + position.x * 1.7));
    vWorld = slot.xyz + turned(p) * size;
    swing(p.y);
    vNormal = turned(normalize(vec3(position.x, (t - peak) * 1.7 + .25, position.z))); vUp = t;
    gl_Position = project(vWorld);
  }`;
const roundFragment = `
  varying vec3 vWorld, vNormal, vColour, vBark; varying vec4 vBerry; varying float vUp, vSeed, vLit, vBare;
  void main(){
    open_();
    vec3 n = normalize(vNormal);
    vec2 q = vec2(atan(n.x, n.z) * .9 + vSeed * 3., vWorld.y * .13);
    vec4 g = texture2D(grain, q * .4), twigs = texture2D(grain, q * 1.7);
    // Bare crowns let the light through.
    if (vBare > .5 && twigs.r + (dither() - .5) * .5 > .56) discard;
    vec3 base = mix(mix(vColour, vBerry.rgb, vBerry.a * .8) * (.5 + .7 * g.b) * (.5 + 1. * twigs.r), vBark * .75 * (.6 + .8 * twigs.b), vBare);
    float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y) * smoothstep(.1, .7, n.y + (g.r - .5) * .4 + (twigs.r - .5) * .7);
    base = mix(base, vec3(.55, .59, .66), snow * mix(.85, .4, vBare));
    float open = smoothstep(-.15, .8, vUp);
    float sun = max(dot(n, sunDir) * .7 + .3, 0.) * vLit * mix(.3, 1.1, open);
    vec3 color = base * (sunColor * sun + ambient() * (.34 + .6 * open) * (.7 + .3 * n.y));
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

const bushVertex = `
  uniform float wind; varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLit, vLeaf;
  #ifdef CARDS
    attribute float leaf; varying vec2 vUv;
  #endif
  void main(){
    float size = slot.w * presence();
    vec3 p = turned(position * vec3(1.35, 1., 1.35));
    // Follow the slope.
    p.y -= dot(p.xz, look.yz);
    vWorld = slot.xyz + p * size;
    vWorld.xz += position.y * .02 * wind * vec2(sin(time * 2.1 + slot.x + position.x * 3.), cos(time * 1.7 + slot.z + position.z * 3.));
    vNormal = turned(normal); vUp = position.y; vSeed = look.w; vLit = sunlit(slot.xyz); vLeaf = 1.;
    #ifdef CARDS
      vUv = uv; vLeaf = leaf;
    #endif
    gl_Position = project(vWorld);
  }`;
const bushFragment = `
  #ifdef CARDS
    ${CUT}
  #endif
  varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLit, vLeaf;
  void main(){
    open_();
    vec3 n = normalize(vNormal), base = mix(vec3(.05, .09, .028), vec3(.10, .155, .045), fract(vSeed * 9.1)); float alpha = 1., rough_, open = smoothstep(.1, .85, vUp);
    #ifdef CARDS
      vec4 c = vec4(.25, 0., .5, 1.);
      if (vLeaf > .9) c = cut();
      alpha = c.a; rough_ = c.r;
      base *= vLeaf > .9 ? vec3(.82, .9, 1.) * (.2 + 1.05 * c.r) * (.8 + .4 * c.b) * mix(.4, 1.2, vUv.y) : vec3(.3);
      base = mix(base, vec3(.12, .075, .045), c.g * .9);
    #else
      vec4 g = texture2D(grain, vWorld.xz * .9 + vWorld.y * .7);
      base *= .5 + g.b; rough_ = g.r;
    #endif
    float snow = smoothstep(snowLine - 100., snowLine + 200., vWorld.y) * smoothstep(.3, .7, vUp + (rough_ - .5) * .6);
    base = mix(base, vec3(.55, .59, .66), snow * .9);
    float through = pow(max(dot(normalize(vRel), sunDir), 0.), 4.) * .4 * open;
    vec3 color = base * (sunColor * (max(dot(n, sunDir) * .7 + .3, 0.) + through) * vLit * uncovered(vRel) * (.35 + .75 * open) + ambient() * (.35 + .6 * open));
    gl_FragColor = vec4(air(color, vWorld), alpha);
    #include <colorspace_fragment>
  }`;

const stoneVertex = `
  ${BOULDER}
  varying vec3 vWorld, vNormal; varying float vLit, vEdge, vSize;
  void main(){
    float size = slot.w * presence();
    // Lying on the slope and sunk into it; on walls long ribs that point down the wall.
    float tilt = length(look.yz), wall = smoothstep(.85, 1.3, tilt);
    vec3 up = normalize(vec3(look.y, 1., look.z)), turn = vec3(sin(look.x), 0., cos(look.x)), down = tilt > .01 ? vec3(look.y, -tilt * tilt, look.z) / tilt : turn;
    vec3 side = normalize(cross(up, mix(turn, down, wall))), ahead = cross(side, up);
    float flatten = .55 + .5 * fract(look.w * 5.3), extend = .8 + .6 * fract(look.w * 11.9) + wall * 1.1;
    mat3 m = mat3(side, up, ahead); vec3 n, scale = vec3(1., flatten, extend), p = boulder(normalize(position), fract(look.w * 37.7), n, vEdge);
    vNormal = m * normalize(n / scale);
    vWorld = slot.xyz + m * (p * scale) * size;
    vLit = sunlit(slot.xyz); vSize = size;
    gl_Position = project(vWorld);
  }`;
const stoneFragment = `
  uniform vec3 film; varying vec3 vWorld, vNormal; varying float vLit, vEdge, vSize;
  void main(){
    vec3 n = normalize(vNormal), dx = dFdx(vRel), dy = dFdy(vRel);
    melt();
    vec3 ribs, base = rock(vWorld, n, dx, dy, ribs);
    // Small breaks and pits of its own; worn, lighter edges.
    vec3 w = abs(n); w /= w.x + w.y + w.z;
    vec4 pits = texture2D(grain, vWorld.zy * 1.9) * w.x + texture2D(grain, vWorld.xz * 1.9) * w.y + texture2D(grain, vWorld.xy * 1.9) * w.z;
    vec2 a = texture2D(slopes, vWorld.zy / .74).xy - .5, b = texture2D(slopes, vWorld.xz / .74).xy - .5, c = texture2D(slopes, vWorld.xy / .74).xy - .5;
    n = rough(n, ribs * .75 + vec3(b.x * w.y + c.x * w.z, a.y * w.x + c.y * w.z, a.x * w.x + b.y * w.y) * .9 * exp(-length(vRel) / 40.));
    vec4 speck = texture2D(grain, vWorld.zy * 6.3) * w.x + texture2D(grain, vWorld.xz * 6.3) * w.y + texture2D(grain, vWorld.xy * 6.3) * w.z;
    base *= (.5 + .95 * pits.b) * mix(1., .45 + .7 * speck.b + .4 * speck.a, exp(-length(vRel) / 9.)) * (1. + .35 * smoothstep(.2, .55, vEdge)) * mix(1.12, 1., smoothstep(.3, 3., vSize));
    vec4 g = texture2D(grain, vWorld.xz / 5.);
    if (inLake.x > 0.) {
      float deep = max(inLake.x - vWorld.y, 0.);
      // Algae in the light, a dusting of silt on top; the sun dances on the stones.
      base = mix(base, film * (.5 + .9 * pits.b), .7 * smoothstep(.2, .6, g.r * .6 + pits.r * .5) * exp(-deep * .07) * (.55 + .45 * n.y));
      base = mix(base, vec3(.098, .083, .055) * (.6 + .6 * speck.b), .75 * smoothstep(.55, .95, n.y) * smoothstep(3., 25., deep));
      base *= 1. + 1.5 * exp(-deep * .13) * max(n.y, 0.) * (smoothstep(1.15, 1.7, texture2D(grain, vWorld.xz / 2.7 + time * .021).g + texture2D(grain, vWorld.zx / 2.2 - time * .027).g) + .6 * smoothstep(1.2, 1.75, texture2D(grain, vWorld.xz / 7.3 + time * .013).g + texture2D(grain, vWorld.zx / 6.1 - time * .017).g));
    } else base = mix(base, meadow(vec3(.075, .1, .035), vWorld.y), .65 * smoothstep(.55, .8, g.r + pits.r * .25 - .1) * smoothstep(.55, .9, n.y));          // moss
    float snow = smoothstep(snowLine - 120., snowLine + 160., vWorld.y) * smoothstep(.45, .7, n.y + (g.r - .5) * .4);
    base = mix(base, vec3(.55, .59, .66), snow * step(inLake.x, 0.));
    // Light thrown back by the ground reaches the undersides.
    vec3 color = base * (sunColor * (max(dot(n, sunDir), 0.) + .09 * (1. - n.y)) * vLit * uncovered(vRel) + ambient() * (.62 + .36 * n.y));
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

const grassVertex = `${SWARD}
  uniform float wind; varying vec3 vWorld; varying vec2 vUv; varying float vSeed, vLit; varying vec4 vPatches; varying float vTone;
  void main(){
    float snow = smoothstep(snowLine - 60., snowLine + 100., slot.y), size = slot.w * presence() * (1. - snow);
    vec3 p = turned(position * vec3(1. + .5 * fract(look.w * 17.3), 1., 1. + .5 * fract(look.w * 17.3)));
    p.y -= dot(p.xz, look.yz);
    vWorld = slot.xyz + p * size;
    vWorld.xz += uv.y * uv.y * size * .16 * wind * vec2(sin(time * 2.3 + slot.x * .35) + .4 * wind, cos(time * 1.9 + slot.z * .3));
    vUv = uv; vSeed = look.w; vLit = sunlit(slot.xyz);
    // The colour of the ground it grows on.
    vec2 one = vec2(1., 0.); vec4 wide = loose(grain, slot.xz, one, one.yx, 610., 0.), mid = loose(grain, slot.xz, one, one.yx, 47., .13);
    vTone = .5 + .5 * wide.r + .5 * mid.r; vPatches = sward(slot.xyz, normalize(vec3(look.y, 1., look.z)), one, one.yx, wide, mid);
    gl_Position = project(vWorld);
  }`;
const grassFragment = `
  ${CUT}
  varying vec3 vWorld; varying float vSeed, vLit, vTone; varying vec4 vPatches;
  void main(){
    lens();
    vec4 c = cut();
    vec3 base = meadow(grown(vec3(.098, .152, .046) * vTone, vPatches), vWorld.y);
    // Some blades are always dry.
    base = mix(base, vec3(.2, .17, .09), .6 * step(.9, c.b) + .5 * c.g);
    base *= (.3 + .8 * c.r) * mix(.55, 1.15, vUv.y);
    float through = pow(max(dot(normalize(vRel), sunDir), 0.), 3.) * .5 * vUv.y;
    vec3 color = base * (sunColor * (max(sunDir.y, 0.) * .95 + through) * vLit * uncovered(vRel) + ambient() * .85);
    gl_FragColor = vec4(air(color, vWorld), c.a);
    #include <colorspace_fragment>
  }`;
// A tuft of ribbons that lean out and sway; leaf: along the ribbon 0-1, its own chance.
function weeds(kind, share) {
  const [count, wide, lean, rows] = {crowfoot: [13, .055, .3, 7], pondweed: [9, .05, .22, 7], stonewort: [16, .14, .5, 4], burreed: [11, .011, .1, 9]}[kind];
  const p = [], uv = [], leaf = [], index = [], N = Math.ceil(count * share);
  for (let k = 0; k < N; k++) {
    const a = k * 2.4, tall = .62 + .38 * random(k, 7), out = lean * (.35 + .65 * random(k, 11)), turn = a + 1 + random(k, 13) * 2, w = wide * (share < 1 ? 1.7 : 1);
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, r = .03 + out * t * (1 + .5 * t), first = p.length / 3;
      for (const s of [-1, 1]) {
        p.push(Math.sin(a) * r + Math.cos(turn) * w * s, t * tall, Math.cos(a) * r - Math.sin(turn) * w * s);
        uv.push(s, t);
        leaf.push(t, random(k, 17));
      }
      if (i) index.push(first - 2, first - 1, first, first - 1, first + 1, first);
    }
  }
  const g = mesh(p, {uv: [uv, 2], leaf: [leaf, 2]});
  g.setIndex(index);
  return g;
}
// look.y: depth of the water; what is longer floats on the surface.
const weedVertex = `
  attribute vec2 leaf; varying vec3 vWorld; varying vec2 vUv; varying float vSeed, vLit, vLeaf;
  void main(){
    float size = slot.w * presence(), t = leaf.x, own = look.w * 40. + leaf.y * 6.;
    vec3 p = turned(position) * vec3(size, size, size);
    float bend = t * t * size, slow = time * .55 + slot.x * .4;
    p.xz += bend * (vec2(.10, .07) + .13 * vec2(sin(slow + own * .3 + t * 1.4), cos(slow * .83 + own * .2 + t * 1.1)));
    float over = max(p.y - max(look.y - gone.x, .06 + .05 * leaf.y) + .02, 0.);
    // Without water they lie limp on the bed.
    float limp = step(look.y, gone.x);
    p.y -= over * (1. + .35 * limp); p.xz += over * (1. - .55 * limp) * vec2(cos(own * .15 + slot.x * .02), sin(own * .15 + slot.x * .02));
    vWorld = slot.xyz + p; vUv = uv; vSeed = look.w; vLeaf = leaf.y; vLit = sunlit(slot.xyz);
    gl_Position = project(vWorld);
  }`;
const weedFragment = `
  varying vec3 vWorld; varying vec2 vUv; varying float vSeed, vLit, vLeaf;
  void main(){
    melt();
    float x = abs(vUv.x), y = vUv.y; vec3 base;
    #ifdef CROWFOOT
      // Whorls of leaves as fine as hair.
      float f = fract(y * 11. + vLeaf), hair = abs(fract(vUv.x * 3.5 + (f - .5) * vUv.x * 5.) - .5);
      if (x > .1 && (hair > .16 || x > 1. - abs(f - .45) * 1.5)) discard;
      base = mix(vec3(.075, .125, .035), vec3(.14, .21, .06), y);
    #elif defined(PONDWEED)
      float f = fract(y * 15. - x * .9 + (vUv.x > 0. ? .5 : 0.));
      if (x > .09 && abs(f - .5) > .17 * (1.15 - x)) discard;
      base = mix(vec3(.07, .11, .03), vec3(.13, .2, .05), y);
    #elif defined(STONEWORT)
      float f = fract(y * 7. - x * .55 + vLeaf);
      if (x > .07 && (abs(f - .5) > .1 || x > 1. - .55 * y)) discard;
      base = mix(vec3(.075, .1, .05), vec3(.15, .19, .1), y);
    #else
      base = mix(vec3(.08, .13, .035), vec3(.15, .24, .06), y) * (1. - .25 * smoothstep(.5, 0., x));
    #endif
    base *= .75 + .5 * fract(vSeed * 9.1 + vLeaf * 3.);
    vec3 color = base * (sunColor * (max(sunDir.y, 0.) * .75 + .25) * vLit + ambient());
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;
const berryFragment = `
  ${CUT}
  varying vec3 vWorld, vNormal; varying float vUp, vSeed, vLit, vLeaf;
  void main(){
    lens();
    vec4 c = cut(); vec3 n = normalize(vNormal);
    vec3 green = mix(vec3(.05, .105, .03), vec3(.1, .15, .04), c.b), red = mix(vec3(.26, .03, .015), vec3(.3, .12, .02), c.b);
    vec3 base = mix(mix(green, vec3(.12, .2, .05), fresh * .6), red, smoothstep(0., .8, autumn * (.6 + .8 * fract(vSeed * 7.7))));
    base = mix(base, vec3(.085, .06, .042), max(c.g, dry * .8)) * (.3 + .7 * c.r) * mix(.45, 1.2, vUp);
    base = mix(base, vec3(.55, .59, .66), smoothstep(snowLine - 100., snowLine + 100., vWorld.y));
    vec3 color = base * (sunColor * max(dot(n, sunDir) * .6 + .4, 0.) * vLit * uncovered(vRel) + ambient() * .85);
    gl_FragColor = vec4(air(color, vWorld), c.a);
    #include <colorspace_fragment>
  }`;

// trail(x, n), street(x, n), stream(x, n): metres to the nearest path or road, to the nearest street and to the nearest running water.
// roads: the packed indexes behind these distances, for the worker (data in paths.js).
export function createFlora(scene, terrain, uniforms, {trail, street, stream}, roads) {
  const table = read => ({value: CROWNS.map(k => read(TREES[k], SHAPES[TREES[k].shape]))}), colour = c => new T.Vector3(...c);
  const shared = {...uniforms, reach: {value: 1}, form: table((t, s) => new T.Vector4(...s.base)), round_: table((t, s) => new T.Vector2(...s.round)), leafColour: table(t => colour(t.leaf)),
    barkColour: table(t => colour(t.bark)), keeps: table(t => t.keeps ? 1 : 0), berry: table(() => new T.Vector4())}, {height} = terrain;
  // The same places are known here, where things stand in the way, and to the worker that plants.
  const growth = createGrowth(terrain, {trail, street, stream}, uniforms.snowLine, FLOWERS), {GAP, BOULDER, CRAG, PEBBLE, WEEDS, tree, shrubAt, pebble, boulder, crag, dome, around, weed} = growth;
  const nursery = createNursery(terrain, roads), patches = (name, levels, margin) => createPatches(scene, terrain, {size: growth.patches[name].size, name, nursery, levels, margin});

  // ---- trees ----
  const twigs = Object.fromEntries(Object.entries(TWIGS).map(([name, make]) => [name, {leafMap: {value: make()}}]));
  const CARDS = '#define CARDS\n';
  const treeLevel = (geometry, range, soft, width) => ({geometry, from: range[0], to: range[3],
    material: material(shared, {range, soft, vertex: treeVertex.replace('WIDTH', width), fragment: treeFragment, side: T.DoubleSide})});
  const branches = (geometry, range) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, own: twigs.spruce, cut: true,
    vertex: CARDS + treeVertex.replace('WIDTH', '1.'), fragment: branchFragment, side: T.DoubleSide})});
  // One model of a crown is complete before the other begins to fade: it never becomes a ghost.
  const foliage = {leafMap: {value: twigs.broad.leafMap.value}}, crowns = (geometry, range, own) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, own, cut: true, vertex: crownVertex, fragment: crownFragment, side: T.DoubleSide})});
  const far = (geometry, range, soft, width) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, soft, vertex: roundVertex.replace('WIDTH', width), fragment: roundFragment, side: T.DoubleSide})});
  const layers = [
    ...[['crowns', 'copse', foliage, 110, 44], ['limbas', 'stand', twigs.limba, 120, 52]].flatMap(([close, middle, picture, fine, plain]) => [
      patches(close, [crowns(crown(fine, 9, random), [0, 0, 38, 44], picture)], 34), patches(middle, [crowns(crown(plain, 5, random), [32, 38, 170, 200], picture)], 34)]),
    patches('foliage', [far(lathe([0, .3, .66, .9, 1], 6), [140, 170, 720, 850], 0, '1.')], 34),
    patches('canopies', [far(lathe([0, .45, .86, 1], 5), [600, 720, 1800, 2200], 0, '1.7'), far(lathe([.05, .6, 1], 4), [1800, 2200, 4800, 5600], 150, '1.8')], 34),
    // The richer the tree, the smaller its patches: hardly any are drawn where they do not show.
    patches('trees', [branches(spruce(24, 7, 2, random), [0, 0, 35, 55])], 34),
    patches('grove', [branches(spruce(18, 7, 1, random), [35, 55, 150, 210])], 34),
    patches('forest', [treeLevel(cones(3, 6), [150, 210, 600, 850], 0, '1.05')], 34),
    patches('woods', [
      treeLevel(cones(2, 5), [600, 850, 1800, 2200], 0, '1.85'),
      treeLevel(cones(1, 5), [1800, 2200, 4800, 5600], 150, '1.9')], 34)
  ];

  // ---- dwarf pine ----
  const pineLevel = (geometry, range, soft) => ({geometry, from: range[0], to: range[3],
    material: material(shared, {range, soft, vertex: bushVertex, fragment: bushFragment, side: T.DoubleSide})});
  const brushes = (geometry, range) => ({geometry, from: range[0], to: range[3], material: material(shared, {range, own: twigs.pine, cut: true,
    vertex: CARDS + bushVertex, fragment: CARDS + bushFragment, side: T.DoubleSide})});
  layers.push(
    patches('pines', [
      brushes(shrub(84, .5, .74, random), [0, 0, 26, 40]), brushes(shrub(34, .72, .74, random), [26, 40, 130, 180]), pineLevel(bush(7), [130, 180, 330, 430], 0)]),
    patches('scrub', [
      pineLevel(bush(3), [330, 430, 1700, 2200], 80)]));

  // ---- stones: many small ones close by, crags visible from afar ----
  const ball = detail => mesh(Array.from(new T.IcosahedronGeometry(1, detail).attributes.position.array));
  const stoneLevel = (geometry, range, soft) => ({geometry, from: range[0], to: range[3],
    material: material(shared, {range, soft, vertex: stoneVertex, fragment: stoneFragment})});
  layers.push(
    patches('pebbles', [
      stoneLevel(ball(3), [0, 0, 26, 42], 0), stoneLevel(ball(1), [26, 42, 130, 210], 30)]),
    patches('boulders', [
      stoneLevel(ball(7), [0, 0, 60, 90], 0), stoneLevel(ball(3), [60, 90, 260, 340], 0), stoneLevel(ball(1), [260, 340, 900, 1300], 200)]),
    patches('crags', [
      stoneLevel(ball(9), [0, 0, 100, 140], 0), stoneLevel(ball(3), [100, 140, 700, 900], 0), stoneLevel(ball(1), [700, 900, 3400, 4600], 500)]));

  // ---- plants of the lakes, only where botanists have found them (see PLANTS in pipeline/lakes.py) ----
  for (const kind in WEEDS) {
    layers.push(patches(kind, [[0, 0, 14, 19, 1], [14, 19, 34, 46, .5]].map(([a, b, c, d, share]) => ({geometry: weeds(kind, share), from: a, to: d, material: material(shared, {range: [a, b, c, d], soft: share < 1 ? 8 : 0, side: T.DoubleSide,
      vertex: weedVertex, fragment: `#define ${kind.toUpperCase()}\n${weedFragment}`})})), 3));
  }

  // ---- grass, and bilberry under the trees and on the slopes above them ----
  layers.push(
    ...[['grass', 70, 170, 60], ['turf', 30, 75, 30]].map(([name, near, far, soft]) => patches(name, [{geometry: tussock(3, 1.7), from: 0, to: far,
      material: material(shared, {range: [0, 0, near, far], soft, own: twigs.grass, cut: true, vertex: grassVertex, fragment: grassFragment, side: T.DoubleSide})}], 2)),
    patches('berries', [{geometry: shrub(16, .85, 0, random), from: 0, to: 150,
      material: material(shared, {range: [0, 0, 60, 150], soft: 45, own: twigs.leaves, cut: true, vertex: CARDS + bushVertex, fragment: berryFragment, side: T.DoubleSide})}], 2));

  const flowers = createFlowers(scene, terrain, shared, growth, nursery);
  layers.push(flowers.update);

  return {
    flowers, growth,
    // Leaves, blossom and fruit of a month (1-12).
    season(month) {
      const {fresh, gold, leaves} = MONTHS[month - 1], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
      CROWNS.forEach((k, i) => {
        const t = TREES[k], light = mix(t.leaf, t.leaf.map((v, c) => v * [1.45, 1.5, .85][c]), t.keeps ? fresh * .3 : fresh), extra = [t.fruit, t.blossom].find(e => e?.[2].includes(month));
        shared.leafColour.value[i].set(...(t.keeps ? light : mix(light, t.gold, gold)));
        shared.berry.value[i].set(...extra?.[0] || [0, 0, 0], extra?.[1] || 0);
      });
      foliage.leafMap.value = twigs[leaves ? 'broad' : 'bare'].leafMap.value;
    },
    // reach < 1 shortens every distance on slow machines.
    update(points, eye, reach, budget, speed) {
      shared.reach.value = reach;
      nursery.tend(performance.now() + budget);
      let missing = 0;
      for (const layer of layers) if (layer(points, eye, reach, 0, speed)) missing++;
      nursery.order();
      return missing;
    },
    // Ground or the stone lying on it.
    solid(x, n) {
      let top = height(x, n);
      const higher = o => { top = Math.max(top, dome(o, x, n)); };
      around(pebble, PEBBLE, x, n, higher);
      around(boulder, BOULDER, x, n, higher);
      around(crag, CRAG, x, n, higher);
      return top;
    },
    // The first water plant on the way from the eye in direction d.
    weeds(eye, d, far) {
      for (let s = .3; s < far; s += .12) {
        const x = eye.x + d.x * s, y = eye.y + d.y * s, n = -(eye.z + d.z * s), plants = terrain.lake(x, n)?.plants;
        for (const [kind] of plants || []) {
          let hit = false;
          around((I, J) => weed(kind, I, J), WEEDS[kind][0], x, n, w => { hit ||= y > w.y && y < w.y + w.tall && Math.hypot(x - w.x, n - w.n) < .1 + w.tall * .22; });
          if (hit) return kind;
        }
        if (y < height(x, n)) return null;
      }
      return null;
    },
    // The first tree or shrub on the way from the eye in direction d (scene coordinates): its kind in trees.js.
    timber(eye, d, far) {
      for (let s = 1; s < far; s += .4) {
        const x = eye.x + d.x * s, y = eye.y + d.y * s, n = -(eye.z + d.z * s);
        let kind = null;
        around(tree, GAP, x, n, o => {
          const t = (y - height(o.x, o.n)) / o.size, r = Math.hypot(x - o.x, n - o.n);
          if (t > 0 && t < 1 && r < (o.wide ? t < .15 ? .1 + o.size * .012 : o.wide * o.size : t < .08 ? .3 : .17 * o.size * (1.05 - t))) kind = o.kind;
        });
        const I = Math.floor(x / 2.5), J = Math.floor(n / 2.5);
        for (let j = J - 1; j <= J + 1 && !kind; j++) for (let i = I - 1; i <= I + 1 && !kind; i++) {
          const o = shrubAt(i, j, 2.5);
          if (o && y - o.h < o.wide * .85 && Math.hypot(x - o.x, n - o.n) < o.wide * 1.25) kind = 'pine';
        }
        if (kind || y < height(x, n)) return kind;
      }
      return null;
    },
    // Top of a tree near (x, n), if there is one.
    treetop(x, n) {
      let best = null;
      around(tree, GAP, x, n, o => { if (!best || o.size > best.size) best = o; });
      return best && {x: best.x, n: best.n, y: height(best.x, best.n) - .4 + best.size * .97};
    },
    // The nearest trunk without low branches around (x, n): where, how thick at the height of a man, how tall the tree is.
    trunk(x, n) {
      let best = null;
      around(tree, GAP, x, n, o => { const d = Math.hypot(o.x - x, o.n - n); if (o.wide && o.kind !== 'limba' && o.size > 8 && (!best || d < best.d)) best = {d, x: o.x, n: o.n, size: o.size, r: o.size * (.008 + .035 * o.wide)}; });
      return best;
    },
    // Move a point out of stones that are too high to step on from height y, and out of tree trunks.
    push(p, gap, trunks, y = -Infinity) {
      if (trunks) around(tree, GAP, p.x, p.n, o => {
        const dx = p.x - o.x, dn = p.n - o.n, d = Math.hypot(dx, dn), r = o.size * .013 + gap;
        if (d < r && d > .001) { p.x = o.x + dx / d * r; p.n = o.n + dn / d * r; }
      });
      for (const [find, step] of [[boulder, BOULDER], [crag, CRAG]]) around(find, step, p.x, p.n, o => {
        for (let k = 0; k < 40 && dome(o, p.x, p.n, .25) > y + .5; k++) {
          const dx = p.x - o.x, dn = p.n - o.n, d = Math.hypot(dx, dn) || 1;
          p.x += dx / d * .08 * o.size / 3 + (dx ? 0 : .01);
          p.n += dn / d * .08 * o.size / 3;
        }
      });
      return p;
    }
  };
}
