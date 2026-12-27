// Pictures of twigs and grass, painted once at the start, and the shader that cuts them out.
// Red: brightness, green: wood, blue: a tone of its own for every needle or leaf, alpha: shape.
import * as T from 'three';

const SIZE = 512, {sin, cos, PI, hypot} = Math;

// draw(g, line, rnd): the root of the plant is at the top middle of the canvas, its tip at the bottom,
// so that v grows from the root to the tip.
function picture(draw, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d', {willReadFrequently: true});
  let s = seed;
  const rnd = (a = 1, b) => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; const r = ((s ^ (s >>> 13)) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
  g.lineCap = 'round';
  const line = (x0, y0, x1, y1, w0, w1, bright, wood = 0, bend = 0) => {
    // A tapered stroke, optionally bent sideways.
    const l = hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, mx = (x0 + x1) / 2 + nx * bend * l, my = (y0 + y1) / 2 + ny * bend * l;
    g.fillStyle = `rgb(${bright * 255 | 0},${wood * 255 | 0},${rnd(256) | 0})`;
    g.beginPath();
    g.moveTo(x0 + nx * w0, y0 + ny * w0);
    g.quadraticCurveTo(mx + nx * (w0 + w1) / 2, my + ny * (w0 + w1) / 2, x1 + nx * w1, y1 + ny * w1);
    g.lineTo(x1 - nx * w1, y1 - ny * w1);
    g.quadraticCurveTo(mx - nx * (w0 + w1) / 2, my - ny * (w0 + w1) / 2, x0 - nx * w0, y0 - ny * w0);
    g.fill();
  };
  draw(g, line, rnd);
  const {data} = g.getImageData(0, 0, SIZE, SIZE), sum = [0, 0, 0];
  let n = 0;
  for (let k = 0; k < data.length; k += 4) if (data[k + 3] > 200) { for (let c = 0; c < 3; c++) sum[c] += data[k + c]; n++; }
  // The empty parts take the mean colour: no dark rims in the distance.
  for (let k = 0; k < data.length; k += 4) if (data[k + 3] < 200) { const a = data[k + 3] / 255; for (let c = 0; c < 3; c++) data[k + c] = data[k + c] * a + sum[c] / n * (1 - a); }
  const t = new T.DataTexture(new Uint8Array(data.buffer), SIZE, SIZE);
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function oval(g, x, y, a, l, wide, bright, second, rnd) {
  g.save();
  g.translate(x + sin(a) * l * .5, y + cos(a) * l * .5);
  g.rotate(-a);
  g.fillStyle = `rgb(${bright * 255 | 0},${second * 255 | 0},${rnd(256) | 0})`;
  g.beginPath();
  g.ellipse(0, 0, l * wide, l * .52, 0, 0, 7);
  g.fill();
  g.restore();
}
function bough(g, line, rnd, leaves) {
  const twigs = [], branch = (x, y, a, l, w, deep) => {
    const ex = x + sin(a) * l, ey = y + cos(a) * l;
    line(x, y, ex, ey, w, w * .45, rnd(.4, .75), 1, rnd(-.06, .06));
    for (let t = .22; t < 1; t += deep ? .13 : .2) {
      const side = rnd() < .5 ? -1 : 1, px = x + sin(a) * l * t, py = y + cos(a) * l * t;
      if (deep) branch(px, py, a + side * rnd(.45, .95), l * rnd(.32, .55) * (1.25 - t * .6), w * .5, deep - 1);
      else twigs.push([px, py, a + side * rnd(.4, 1.1)]);
    }
    twigs.push([ex, ey, a]);
  };
  for (const [a, l] of [[-.75, .55], [.72, .56], [-.32, .74], [.3, .72], [0, .82]]) branch(SIZE / 2, 0, a, SIZE * l, 6, 2);
  for (const [x, y, a] of twigs) {
    if (leaves) for (let k = 0; k < 2; k++) oval(g, x + rnd(-9, 9), y + rnd(-9, 9), a + rnd(-.7, .7), rnd(24, 38), .32, rnd(.4, 1), 0, rnd);
    else line(x, y, x + sin(a) * rnd(12, 30), y + cos(a) * rnd(12, 30), 1.7, .9, rnd(.45, .8), 1);
  }
}

// A twig with needles on both sides; long needles at its tip point forward.
function twig(line, rnd, x, y, angle, length, needle, step, width) {
  const dx = sin(angle), dy = cos(angle);
  line(x, y, x + dx * length, y + dy * length, width, width * .45, .3, 1);
  for (let t = 0; t < length + needle * .3; t += step) {
    for (const side of [-1, 1]) {
      const a = angle + side * rnd(.55, 1.05) * (1 - .55 * t / length), l = needle * rnd(.75, 1.1), q = Math.min(t, length);
      const nx = x + dx * q, ny = y + dy * q;
      line(nx, ny, nx + sin(a) * l, ny + cos(a) * l, 1.5, .8, rnd(.45, 1) * (.75 + .25 * t / length), 0, side * -.06);
    }
  }
}

export const TWIGS = {
  // A flat spray of spruce, seen from above.
  spruce: () => picture((g, line, rnd) => {
    const c = SIZE / 2;
    line(c, 0, c, SIZE * .93, 5, 1.6, .25, 1);
    for (let i = 0; i < 24; i++) {
      const t = i / 24, y = 14 + t * SIZE * .86, l = SIZE * .47 * (1 - t) ** .75 * (.5 + .5 * Math.min(1, t * 6)) * rnd(.8, 1) + 14;
      for (const side of [-1, 1]) {
        const a = side * rnd(.75, 1);
        twig(line, rnd, c, y + rnd(-5, 5), a, l, 15, 3.4, 2);
        for (let k = 1; k < l / 46; k++) twig(line, rnd, c + sin(a) * k * 42, y + cos(a) * k * 42, a - side * .62, l * .34 * (1 - k * 46 / l) + 10, 14, 3.6, 1.4);
      }
    }
    twig(line, rnd, c, SIZE * .74, 0, SIZE * .2, 15, 3, 2);
  }, 11),
  // Dwarf pine: brushes of long needles on upturned shoots.
  pine: () => picture((g, line, rnd) => {
    const c = SIZE / 2;
    const brush = (x, y, a, l) => {
      line(x, y, x + sin(a) * l, y + cos(a) * l, 6, 3.5, .34, 1);
      for (let t = l * .12; t < l; t += 2.1) {
        const spread = (1 - t / l) * .55 + .28;
        for (const side of [-1, 1]) {
          const b = a + side * spread * rnd(.35, 1.35), n = rnd(62, 92) * (.7 + .3 * t / l);
          line(x + sin(a) * t, y + cos(a) * t, x + sin(a) * t + sin(b) * n, y + cos(a) * t + cos(b) * n, 1.9, .9, rnd(.4, 1) * (.7 + .3 * t / l), 0, side * rnd(-.02, .1));
        }
      }
    };
    brush(c, 60, -.62, 215);
    brush(c, 60, .6, 225);
    line(c, 0, c, 130, 8, 6, .3, 1);
    brush(c, 90, rnd(-.06, .06), 325);
  }, 23),
  // Limba: tufts of soft needles close together on upturned shoots.
  limba: () => picture((g, line, rnd) => {
    const c = SIZE / 2;
    const brush = (x, y, a, l) => {
      line(x, y, x + sin(a) * l, y + cos(a) * l, 5, 2.5, .34, 1);
      for (let t = l * .1; t < l; t += 2) {
        const spread = (1 - t / l) * .55 + .35;
        for (const side of [-1, 1]) {
          const b = a + side * spread * rnd(.35, 1.35), n = rnd(36, 58) * (.7 + .3 * t / l);
          line(x + sin(a) * t, y + cos(a) * t, x + sin(a) * t + sin(b) * n, y + cos(a) * t + cos(b) * n, 1.9, .9, rnd(.4, 1) * (.7 + .3 * t / l), 0, side * rnd(-.02, .1));
        }
      }
    };
    line(c, 0, c, SIZE * .6, 8, 4, .3, 1);
    for (const [t, a, l] of [[.02, -1.1, 190], [.03, 1.1, 190], [.12, -.95, 190], [.14, .9, 195], [.3, -.75, 175], [.32, .7, 170], [.5, -.5, 155], [.5, .45, 165], [.55, 0, 200], [.18, -.3, 170], [.2, .3, 170], [.36, 0, 150]]) brush(c, SIZE * t, a + rnd(-.1, .1), l);
  }, 23),
  // A spray of a broad-leaved tree, and the same without its leaves.
  broad: () => picture((g, line, rnd) => bough(g, line, rnd, true), 37),
  bare: () => picture((g, line, rnd) => bough(g, line, rnd, false), 37),
  // Bilberry and other low shrubs: thin stems with small oval leaves.
  leaves: () => picture((g, line, rnd) => {
    const c = SIZE / 2, leaf = (x, y, a, l) => {
      g.save();
      g.translate(x + sin(a) * l * .55, y + cos(a) * l * .55);
      g.rotate(-a);
      g.fillStyle = `rgb(${rnd(.5, 1) * 255 | 0},0,${rnd(256) | 0})`;
      g.beginPath();
      g.ellipse(0, 0, l * .3, l * .52, 0, 0, 7);
      g.fill();
      g.restore();
    };
    const stem = (x, y, a, l, deep) => {
      const ex = x + sin(a) * l, ey = y + cos(a) * l;
      line(x, y, ex, ey, 2.6, 1.4, .35, 1);
      for (let t = .2; t < 1; t += 17 / l) leaf(x + sin(a) * l * t, y + cos(a) * l * t, a + (rnd() < .5 ? -1 : 1) * rnd(.5, 1.2), rnd(25, 37));
      leaf(ex, ey, a, 36);
      if (deep) for (let k = 0; k < 3; k++) { const t = rnd(.3, .9); stem(x + sin(a) * l * t, y + cos(a) * l * t, a + (k % 2 ? 1 : -1) * rnd(.4, .8), l * rnd(.4, .6), deep - 1); }
    };
    for (let i = 0; i < 6; i++) stem(c + (i - 2.5) * 13, 0, (i - 2.5) * .24, SIZE * rnd(.55, .72), 1);
  }, 37),
  // A tussock of grass from the side, with a few ears.
  grass: () => picture((g, line, rnd) => {
    for (let i = 0; i < 95; i++) {
      const x = SIZE * rnd(.2, .8), lean = (x / SIZE - .5) * 1.1 + rnd(-.3, .3), h = SIZE * rnd(.35, .9) * (1 - Math.abs(x / SIZE - .5) * .5);
      line(x, 0, Math.max(6, Math.min(SIZE - 6, x + lean * h * .6)), h, rnd(2.6, 4.2), .8, rnd(.45, 1), 0, lean * -.16);
    }
    for (let i = 0; i < 3; i++) {
      const x = SIZE * rnd(.3, .7), h = SIZE * rnd(.8, .93), e = x + rnd(-40, 40);
      line(x, 0, e, h, 1.6, 1.2, .75, .6);
      for (let k = 0; k < 9; k++) line(e, h - k * 7, e + (k % 2 ? 9 : -9), h - k * 7 + 13, 2.4, 1, rnd(.7, 1), .7);
    }
  }, 53)
};

// Cut the picture out so that it keeps its density in the distance; edges are smoothed by the antialiasing.
export const CUT = `
  uniform sampler2D leafMap; varying vec2 vUv;
  vec4 cut(){
    vec4 c = texture2D(leafMap, vUv); vec2 s = vUv * ${SIZE}.;
    float far = max(0., .5 * log2(max(dot(dFdx(s), dFdx(s)), dot(dFdy(s), dFdy(s)))));
    c.a *= 1. + far * .17;
    c.a = clamp((c.a - .45) / max(fwidth(c.a), .001) + .5, 0., 1.);
    if (c.a < .05) discard;
    return c;
  }`;

// ---- shapes: cards that carry the pictures ----
class Cards {
  position = []; normal = []; uv = []; leaf = [];
  // A corner: place, light normal, picture coordinates, 1 = foliage, 0 = plain.
  corner(p, n, uv, leaf = 1) { this.position.push(...p); this.normal.push(...n); this.uv.push(...uv); this.leaf.push(leaf); }
  quad(a, b, c, d, n, uv, leaf) { for (const k of [0, 1, 2, 2, 1, 3]) this.corner([a, b, c, d][k], n[k], uv[k], leaf); }
  tri(a, b, c, na, nb, nc, leaf) { this.corner(a, na, [0, 0], leaf); this.corner(b, nb, [0, 0], leaf); this.corner(c, nc, [0, 0], leaf); }
  done() {
    const g = new T.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['leaf', 1]]) g.setAttribute(name, new T.Float32BufferAttribute(this[name], n));
    return g;
  }
}
const at = (a, r, y) => [sin(a) * r, y, cos(a) * r];

// Spruce of height 1: whorls of drooping branches folded like a roof, around a dark core.
export function spruce(tiers, per, parts, rnd) {
  const c = new Cards(), sides = 6;
  for (let i = 0; i < sides; i++) {
    const a = i / sides * PI * 2, b = (i + 1) / sides * PI * 2, na = [sin(a), 0, cos(a)], nb = [sin(b), 0, cos(b)];
    c.tri(at(a, .014, 0), at(b, .014, 0), [0, .9, 0], na, nb, na, 0);
    c.tri(at(a, .045, .16), at(b, .045, .16), [0, .86, 0], na, nb, [0, 1, 0], .5);
  }
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, n = Math.max(3, Math.round(per * (1 - k * .45))), base = .07 + .87 * k ** .92;
    for (let i = 0; i < n; i++) {
      const a = (i + t * .618 + rnd(i + 7, t) * .35) / n * PI * 2, r = (.18 * (1 - k) ** .85 + .012) * (.74 + .4 * rnd(i, t + 3)) * (t ? 1 : .85), w = r * (parts > 1 ? .56 : .74) + .008;
      // Lower branches hang, the top ones reach up.
      const y = base + .035 * rnd(t, i), drop = r * (.85 - 2.1 * k), fold = w * (.95 - .75 * k), side = [cos(a), 0, -sin(a)];
      const spine = s => at(a, r * s, y + r * .16 * sin(s * PI) - drop * s * s), rim = (s, e) => { const p = spine(s); return [p[0] + side[0] * w * e, p[1] - fold * (.45 + .55 * s), p[2] + side[2] * w * e]; };
      const up = e => { const m = [sin(a) * .62 + side[0] * e * .5, .55, cos(a) * .62 + side[2] * e * .5], l = hypot(...m); return m.map(v => v / l); };
      for (let s = 0; s < parts; s++) {
        const s0 = s / parts, s1 = (s + 1) / parts;
        for (const e of [-1, 1]) c.quad(spine(s0), rim(s0, e), spine(s1), rim(s1, e), [up(0), up(e), up(0), up(e)], [[.5, s0], [.5 + e * .5, s0], [.5, s1], [.5 + e * .5, s1]]);
      }
    }
  }
  return c.done();
}

// The crown of a limba or a broad-leaved tree: cards on an egg of radius 1, from its base (y = 0) to its top (y = 1).
// position: middle of a card in the crown, corner: from there to its corner, in sizes of a card. Trunk and boughs come first:
// their position is (direction, share of the height), corner.x: how far they reach into the crown.
export function crown(count, boughs, rnd) {
  const c = new Cards(), corner = [], put = (p, o, n, uv, leaf) => { c.corner(p, n, uv, leaf); corner.push(...o); }, sides = 6;
  // Trunk: position (x, z of the rim), y share of the way to the top; leaf 0.
  for (let r = 0; r < 3; r++) for (let i = 0; i < sides; i++) {
    const q = (u, v) => { const a = u / sides * PI * 2; return [[sin(a), [0, .08, .45, .9][v], cos(a)], [[1.5, 1, .7, .16][v], 0, 0], [sin(a), 0, cos(a)]]; }, k = [q(i, r), q(i + 1, r), q(i, r + 1), q(i + 1, r + 1)];
    for (const m of [0, 1, 2, 2, 1, 3]) put(k[m][0], k[m][1], k[m][2], [0, 0], 0);
  }
  // Boughs: thin triangles from the trunk into the crown; leaf .5.
  for (let i = 0; i < boughs; i++) {
    const a = i * 2.39996, y = .05 + .6 * i / boughs, end = [sin(a) * .72, y + .24, cos(a) * .72], s = [cos(a), 0, -sin(a)], n = [sin(a), .4, cos(a)];
    for (const [p, w] of [[[0, y - .1, 0], 1], [[0, y - .1, 0], -1], [end, 0]]) put(p, [s[0] * w, 0, s[2] * w], n, [0, 0], .5);
  }
  for (let i = 0; i < count; i++) {
    // Evenly over the egg, a few of them inside.
    const h = 1 - 1.86 * (i + .5) / count, a = i * 2.39996 + rnd(i, 1) * .7, deep = i % 5 ? .84 + .16 * rnd(i, 4) : .5, r = Math.sqrt(Math.max(0, 1 - h * h)) * deep;
    const middle = [sin(a) * r, .5 + .5 * h * deep, cos(a) * r], out = [sin(a) * Math.max(.25, r), h * .75 + .28, cos(a) * Math.max(.25, r)], m = hypot(...out), d = out.map(v => v / m), roll = rnd(i, 3) * PI;
    const u = Math.abs(d[1]) > .95 ? [1, 0, 0] : [d[2] / hypot(d[0], d[2]), 0, -d[0] / hypot(d[0], d[2])], w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const s = u.map((v, k) => v * cos(roll) + w[k] * sin(roll)), size = .8 + .4 * rnd(i, 2);
    const p = (e, t) => s.map((v, k) => (v * e * .5 + d[k] * (t - .55)) * size), n = e => { const v = [d[0] + s[0] * e * .35, d[1] + .25, d[2] + s[2] * e * .35], q = hypot(...v); return v.map(x => x / q); };
    const q = [[-1, 0], [1, 0], [-1, 1], [1, 1]];
    for (const k of [0, 1, 2, 2, 1, 3]) put(middle, p(...q[k]), n(q[k][0]), [(q[k][0] + 1) / 2, q[k][1]], 1);
  }
  const g = c.done();
  g.setAttribute('corner', new T.Float32BufferAttribute(corner, 3));
  return g;
}

// A low bush of radius and height about 1: twigs standing out of a dark dome.
export function shrub(count, size, core, rnd, flat = .95) {
  const c = new Cards(), rows = 3, around = 8;
  for (let j = 0; core && j < rows; j++) {
    for (let i = 0; i < around; i++) {
      const p = (u, v) => { const a = u / around * PI * 2, e = v / rows * PI / 2; return at(a, core * cos(e) * (.9 + .2 * rnd(u % around, v)), flat * core * sin(e) * (.85 + .25 * rnd(v, u % around))); };
      const q = [p(i, j), p(i + 1, j), p(i, j + 1), p(i + 1, j + 1)], n = q.map(v => { const l = hypot(...v) || 1; return v.map(x => x / l); });
      c.quad(...q, n, [[0, 0], [0, 0], [0, 0], [0, 0]], .5);
    }
  }
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rnd(i, 1) * .5, h = ((i + .5) / count) ** .8, r = Math.sqrt(1 - h * h * .92) * .82, root = at(a, r * .82, h * flat * .62);
    // Shoots at the rim lean out, those on top stand up.
    const out = .25 + .75 * r, l = size * (.8 + .4 * rnd(i, 2)), dir = [sin(a) * out, .75 + .35 * h, cos(a) * out], m = hypot(...dir), roll = rnd(i, 3) * PI;
    const d = dir.map(v => v / m), s0 = [cos(a), 0, -sin(a)], s1 = [d[1] * s0[2] - d[2] * s0[1], d[2] * s0[0] - d[0] * s0[2], d[0] * s0[1] - d[1] * s0[0]];
    const s = s0.map((v, k) => (v * cos(roll) + s1[k] * sin(roll)) * l * .5), p = (e, t) => root.map((v, k) => v + s[k] * e + d[k] * l * t);
    const n = t => { const v = [sin(a) * r * .8, .55 + .3 * t, cos(a) * r * .8], q = hypot(...v); return v.map(x => x / q); };
    c.quad(p(-1, 0), p(1, 0), p(-1, 1), p(1, 1), [n(0), n(0), n(1), n(1)], [[0, 0], [1, 0], [0, 1], [1, 1]]);
  }
  return c.done();
}

// Crossed cards standing on the ground.
export function tussock(cards, width) {
  const c = new Cards(), up = [0, 1, 0];
  for (let i = 0; i < cards; i++) {
    const a = i / cards * PI + .3, x = sin(a) * width / 2, z = cos(a) * width / 2, ox = cos(a) * .12 * (i - 1), oz = -sin(a) * .12 * (i - 1);
    c.quad([ox - x, 0, oz - z], [ox + x, 0, oz + z], [ox - x, 1, oz - z], [ox + x, 1, oz + z], [up, up, up, up], [[0, 0], [1, 0], [0, 1], [1, 1]]);
  }
  return c.done();
}
