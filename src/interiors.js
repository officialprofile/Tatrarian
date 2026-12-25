// The insides of houses that are known from photographs, plans or descriptions, laid out in the footprint the map gives.
// What no source tells (most often the exact size and what stands where on a wall) is made up to fit.
// Lengths in metres: a to the right of the door, y up, b away from the door.
import {PLAIN, BOARDS, PLASTER, FLAGS, CLOTH, GLOW, LOGS, METAL, TILES, MAP, PICTURE, RUG, HERRING, CHECK, ROUGH, STAINED, PINE, OAK, DARK, WHITE, IRON, CLAY, LINEN, RED, GREEN, BRASS} from './joiner.js';

const {sin, cos, PI, min, max, floor, abs, hypot} = Math;
const PALE = [.56, .43, .24], AMBER = [.46, .29, .13], RUST = [.32, .15, .075], LIME = [.68, .66, .62], SOOT = [.085, .06, .042], PLANKS = [.27, .17, .09], GREY = [.36, .345, .32], GRANITE = [.33, .32, .3], GLASSY = [1.7, 1.2, .6];
const clamp = (v, lo, hi) => max(lo, min(hi, v));

// ---- pieces ----
const beams = (q, {box: [a0, a1, b0, b1], high = q.H}, {step = 1.3, tone = DARK, size = .16, main = 0, posts = 0} = {}) => {
  const m = (a0 + a1) / 2, count = max(1, Math.round((b1 - b0) / step));
  for (let i = 0; i < count; i++) { const b = b0 + (i + .5) * (b1 - b0) / count; q.j.box(a0, a1, high - size, high, b - size * .45, b + size * .45, tone, BOARDS); }
  for (let i = 0; i < main; i++) { const a = main === 1 ? m : a0 + (a1 - a0) * (i + 1) / (main + 1); q.j.box(a - .14, a + .14, high - size - .26, high - size + .02, b0, b1, tone, BOARDS); for (let e = 0; e < posts; e++) q.put(a - .13, a + .13, b0 + (b1 - b0) * (e + 1) / (posts + 1) - .13, b0 + (b1 - b0) * (e + 1) / (posts + 1) + .13, () => { q.j.box(-.12, .12, 0, high - size - .2, -.12, .12, tone, BOARDS); for (const x of [-1, 1]) q.j.rod([0, high - size - .95, x * .1], [0, high - size - .25, x * .7], .13, tone, BOARDS); }, {high: 2.5}); }
};
// A lamp of candles or bulbs: a ring, arms, or a wooden polygon, on chains.
const chandelier = (q, a, b, {y = 2.35, r = .42, tone = IRON, n = 6, wood = false, high = q.H} = {}) => {
  q.j.rod([a, y + .5, b], [a, high, b], .02, tone, METAL);
  for (let i = 0; i < n; i++) {
    const t = i / n * PI * 2, u = (i + 1) / n * PI * 2, p = [a + r * cos(t), y, b + r * sin(t)];
    q.j.rod(p, [a + r * cos(u), y, b + r * sin(u)], wood ? .09 : .025, tone, wood ? BOARDS : METAL, wood ? .13 : .05);
    q.j.rod(p, [a, y + .5, b], .012, tone, METAL);
    q.j.lathe(p[0], y + .06, p[2], [[.018, 0], [.018, .09], [0, .1]], LINEN, PLAIN, 6);
    q.j.lathe(p[0], y + .16, p[2], [[.004, 0], [.016, .025], [0, .07]], GLASSY.map(v => v * 1.3), GLOW, 6);
  }
  q.lamps.push([a, y + .1, b]);
};
const laid = (q, w, seed) => {
  const {r} = q, blue = [.12, .2, .32];
  q.mug(-w * .24 + r(seed) * .15, .76, -.15, r(seed + 1) < .5 ? WHITE : blue);
  if (r(seed + 2) < .6) q.plate(w * .2, .76, .12);
  if (r(seed + 3) < .5) q.mug(w * .3, .76, -.16, CLAY);
  if (r(seed + 4) < .4) q.candle(.02, .76, .05);
};
// A table with benches or chairs; turned: it runs away from the door.
const dine = (q, a, b, {w = 1.7, d = .74, tone = PINE, seat = 'bench', seatTone = tone, turned = false, sides = [-1, 1], margin = .12} = {}) => {
  const reach = d / 2 + (seat ? .46 : .02), [x, z] = turned ? [reach, w / 2] : [w / 2, reach], seed = floor(a * 13 + b * 7) + 50;
  return q.put(a - x, a + x, b - z, b + z, () => q.j.turned(0, 0, turned ? PI / 2 : 0, () => {
    q.table(w, d, tone); laid(q, w, seed);
    for (const e of sides) if (seat === 'bench') q.j.turned(0, e * (d / 2 + .24), 0, () => q.bench(w - .1, seatTone)); else if (seat) for (let i = 0, n = max(1, floor(w / .62)); i < n; i++) q.j.turned((i + .5 - n / 2) * w / n, e * (d / 2 + .22), (e > 0 ? 0 : PI) + (q.r(seed + i * 3 + e) - .5) * .3, () => seat === 'hoop' ? hoop(q, seatTone) : q.chair(seatTone));
  }), {high: .8, margin});
};
// A bentwood chair.
const hoop = (q, tone) => { q.j.lathe(0, .43, 0, [[0, 0], [.2, 0], [.21, .02], [.2, .035], [0, .03]], tone, BOARDS, 14); for (const x of [-1, 1]) for (const z of [-1, 1]) q.j.rod([x * .19, 0, z * .19], [x * .13, .44, z * .13], .028, tone); let was = null; for (let i = 0; i <= 8; i++) { const t = i / 8 * PI, p = [.18 * cos(t), .45 + .44 * sin(t) ** .7, .17 + .05 * sin(t)]; if (was) q.j.rod(was, p, .026, tone); was = p; } };
const settle = (q, w, tone, tall = 1.15) => { q.j.box(-w / 2, w / 2, .4, .45, -.2, .24, tone, BOARDS); q.j.box(-w / 2, w / 2, .45, tall, -.24, -.2, tone, BOARDS); q.j.box(-w / 2, w / 2, 0, .4, -.18, -.14, tone.map(v => v * .8), BOARDS); for (const x of [-w / 2, w / 2]) q.j.box(x - .02, x + .02, 0, tall + .04, -.24, .2, tone, BOARDS); };
const counter = (q, w, {d = .7, front = [PINE, BOARDS], top = OAK, tall = 1.05, food = true} = {}) => {
  const {j} = q;
  j.box(-w / 2, w / 2, 0, tall, -d / 2 + .05, d / 2 - .05, ...front); j.box(-w / 2 - .06, w / 2 + .06, tall, tall + .06, -d / 2, d / 2, top, BOARDS);
  if (!food) return;
  j.lathe(-w / 2 + .5, tall + .06, 0, [[0, 0], [.17, 0], [.17, .02], [.02, .03], [.02, .1], [.2, .11], [.2, .13]], WHITE, PLAIN, 16); j.lathe(-w / 2 + .5, tall + .19, 0, [[.16, 0], [.16, .07], [0, .075]], [.42, .24, .08], CLOTH, 16);
  for (let i = 0; i < 6; i++) q.mug(-w / 2 + .95 + i % 3 * .11, tall + .06, -.08 + floor(i / 3) * .12, i % 2 ? [.12, .2, .32] : WHITE);
  j.box(w / 2 - .5, w / 2 - .15, tall + .06, tall + .28, -.15, .15, IRON, METAL);
};
const shelves = (q, w, levels, tall, tone = OAK) => { for (const y of levels) { q.shelf(w, y, .3, tone); for (let i = 0; i < w / .16 - 1; i++) { const x = -w / 2 + .14 + i * .16, v = q.r(80 + i + floor(y * 10)); if (v < .35) q.mug(x, y, 0, v < .15 ? CLAY : WHITE); else if (v < .6) q.bottle(x, y, 0, v < .45 ? GREEN : [.3, .15, .04]); else if (v < .72) q.plate(x, y, 0); } } for (const x of [-w / 2, w / 2]) q.j.box(x - .025, x + .025, 0, tall, -.15, .15, tone, BOARDS); };
// A serving window in a wall: a lit niche with shelves, a sill, a lattice above and a sign.
const hatch = (q, w, tone = OAK, y0 = 1.02, y1 = 2, lattice = true) => {
  const {j} = q;
  j.box(-w / 2, w / 2, y0, y1, -.02, .015, [.2, .15, .09], PLAIN);
  for (const e of [-1, 1]) j.box(e * w / 2 - .05, e * w / 2 + .05, y0 - .05, y1 + .06, -.02, .13, tone, BOARDS);
  j.box(-w / 2 - .05, w / 2 + .05, y1, y1 + .1, -.02, .15, tone, BOARDS); j.box(-w / 2 - .1, w / 2 + .1, y0 - .06, y0, -.02, .34, tone, BOARDS);
  for (let i = 0; i < w / .2 - 1; i++) { const x = -w / 2 + .16 + i * .2; if (q.r(i + 300) < .7) q.j.box(x - .06, x + .06, y0 + .33, y0 + .33 + .1 + .1 * q.r(i + 310), .02, .06, [.2 + .4 * q.r(i), .15 + .3 * q.r(i + 5), .1], PLAIN); if (i % 3 < 2) q.mug(x, y0, .14, i % 2 ? WHITE : CLAY); }
  j.box(-w / 2, w / 2, y0 + .3, y0 + .33, 0, .08, tone, BOARDS);
  if (lattice) for (let x = -w / 2; x < w / 2 - .1; x += .16) for (const e of [-1, 1]) j.rod([e * (x + .02), y1 - .3, .1], [e * (x + .28), y1, .1], .016, tone);
  j.box(-w * .34, w * .34, y1 + .16, y1 + .42, 0, .03, [.12, .07, .04], BOARDS); for (let i = 0; i < 5; i++) j.box(-w * .26 + i * w * .11, -w * .26 + i * w * .11 + w * .07, y1 + .25, y1 + .32, .03, .036, [.55, .5, .36], PLAIN);
};
const fireplace = (q, {w = 1.3, tone = GRANITE, kind = ROUGH, hood = 0, high = q.H} = {}) => {
  const {j} = q, d = .8, m = (y0, y1, x, z0, z1) => j.box(-x, x, y0, y1, z0, z1, tone, kind);
  j.box(-w / 2, w / 2, 0, .3, -d / 2, d / 2 + .25, tone, kind);
  for (const e of [-1, 1]) j.box(e * (w / 2 - .11) - .11, e * (w / 2 - .11) + .11, .3, 1.15, -d / 2, d / 2, tone, kind);
  j.box(-w / 2 + .2, w / 2 - .2, .3, 1.15, -d / 2, -d / 2 + .05, [.03, .026, .024], PLASTER);
  j.box(-w / 2 - .08, w / 2 + .08, 1.15, 1.27, -d / 2, d / 2 + .08, OAK, BOARDS);
  if (hood) for (const [p, o] of [[[[-w / 2, 1.27, d / 2], [w / 2, 1.27, d / 2], [.22, high, -d / 2 + .4], [-.22, high, -d / 2 + .4]], [0, 1.6, -1]], ...[-1, 1].map(e => [[[e * w / 2, 1.27, d / 2], [e * w / 2, 1.27, -d / 2], [e * .22, high, -d / 2], [e * .22, high, -d / 2 + .4]], [0, 1.6, 0]])]) j.face(p, o, tone, kind); else m(1.27, high, w / 2 - .12, -d / 2, d / 2 - .1);
  for (let i = 0; i < 4; i++) j.rod([-.24, .36 + (i > 2 ? .1 : 0), -.1 + i % 3 * .12], [.26, .37 + (i > 2 ? .1 : 0), -.06 + i % 3 * .1], .09, DARK, BOARDS);
  j.box(-.2, .2, .33, .36, -.15, .18, [2.2, .6, .1], GLOW);
  for (let i = 0; i < 7; i++) { const x = -.2 + i * .066, t = .22 + .2 * q.r(i + 330); j.face([[x - .06, .42, .02 + i % 2 * .08], [x + .06, .42, .02 + i % 2 * .08], [x + .01, .42 + t, .05], [x - .01, .42 + t, .05]], [0, .5, -1], [2.6, 1 + .4 * (i % 2), .16], GLOW); }
  const [a, , b] = j.at(0, 0, d / 2 + .25); q.burn({at: [a, .6, b], power: 1, flame: false});
};
const trunk = (q, a, b, high) => q.put(a - .17, a + .17, b - .17, b + .17, () => { q.j.lathe(0, 0, 0, [[.2, 0], [.16, .25], [.145, high * .5], [.15, high]], DARK, PLASTER, 12); for (let i = 0; i < 9; i++) { const t = i * 2.4, y = .5 + i * (high - .8) / 9; q.j.rod([.1 * cos(t), y, .1 * sin(t)], [.27 * cos(t), y + .1, .27 * sin(t)], .045, DARK, BOARDS); } }, {high: 2.5});
const pier = (q, a, b, w, high, tone = GRANITE) => q.put(a - w / 2, a + w / 2, b - w / 2, b + w / 2, () => q.j.box(-w / 2, w / 2, 0, high, -w / 2, w / 2, tone, ROUGH), {high: 2.5});
const bed = (q, w = 1.9, {tone = OAK, cover = RED, headboard = 1.05} = {}) => { const {j} = q; j.box(-w / 2, w / 2, .18, .36, -.45, .45, tone, BOARDS); j.box(-w / 2 - .05, -w / 2, 0, headboard, -.47, .47, tone, BOARDS); j.box(w / 2, w / 2 + .05, 0, headboard * .8, -.47, .47, tone, BOARDS); j.box(-w / 2, w / 2, .36, .52, -.43, .43, LINEN, CLOTH); j.box(-w / 2 + .5, w / 2, .52, .6, -.45, .46, cover, RUG); j.box(-w / 2 + .05, -w / 2 + .45, .52, .67, -.33, .33, WHITE, CLOTH); };
// Bunks: two levels of boards, with a mattress and a blanket for each place.
const bunks = (q, long, places, tone = PINE) => { const {j} = q, d = .97; for (const y of [.35, 1.45]) { j.box(-long / 2, long / 2, y - .1, y, -d, d, tone, BOARDS); for (let i = 0; i < places; i++) { const x = -long / 2 + (i + .5) * long / places, w = long / places * .46, c = [[.14, .2, .3], [.3, .1, .07], [.16, .22, .12]][(i + floor(y)) % 3]; j.box(x - w, x + w, y, y + .1, -d + .05, d - .08, LINEN, CLOTH); j.box(x - w, x + w, y + .1, y + .14, -d + .5, d - .06, c, CLOTH); j.box(x - w * .7, x + w * .7, y + .1, y + .2, -d + .08, -d + .4, WHITE, CLOTH); } } for (const x of [-long / 2, 0, long / 2]) for (const z of [-d, d]) j.box(x - .05, x + .05, 0, 1.75, z - .05, z + .05, tone, BOARDS); for (const x of [-long / 4 - .2, -long / 4 + .2]) j.box(x - .02, x + .02, 0, 1.6, d + .05, d + .1, tone, BOARDS); for (const y of [.4, .75, 1.1]) j.box(-long / 4 - .2, -long / 4 + .2, y, y + .04, d + .05, d + .1, tone, BOARDS); };
const desk = (q, w = 1.4, tone = OAK) => { const {j} = q; j.box(-w / 2, w / 2, .72, .77, -.35, .35, tone, BOARDS); for (const e of [-1, 1]) j.box(e * (w / 2 - .2) - .18, e * (w / 2 - .2) + .18, 0, .72, -.32, .32, tone, BOARDS); j.box(-.2, .1, .77, .775, -.1, .12, WHITE, PLAIN); j.box(.3, .5, .77, .86, -.2, .08, [.3, .08, .05], CLOTH); q.candle(-w / 2 + .2, .77, -.15); };
const piano = q => { const {j} = q, B = [.018, .017, .018]; j.box(-.75, .75, .1, 1.2, -.3, .05, B, METAL); j.box(-.75, .75, .62, .74, .05, .32, B, METAL); j.box(-.68, .68, .74, .755, .1, .3, WHITE, PLAIN); for (let i = 0; i < 26; i++) if (![2, 6].includes(i % 7)) j.box(-.655 + i * .051, -.63 + i * .051, .755, .768, .1, .21, B, PLAIN); for (const e of [-1, 1]) j.box(e * .72 - .03, e * .72 + .03, 0, .74, .1, .32, B, METAL); j.box(-.3, .3, .85, 1.1, .05, .07, WHITE, PLAIN); };
const armchair = (q, tone = OAK, cloth = [.25, .06, .05]) => { const {j} = q; j.box(-.28, .28, .36, .46, -.25, .27, cloth, CLOTH); for (const e of [-1, 1]) { j.rod([e * .3, 0, .3], [e * .3, .66, .28], .05, tone, BOARDS); j.rod([e * .3, 0, -.28], [e * .27, 1.12, -.42], .05, tone, BOARDS); j.rod([e * .3, .66, .32], [e * .29, .62, -.34], .06, tone, BOARDS, .03); } for (let i = 0; i < 4; i++) j.rod([-.27, .55 + i * .16, -.33 - i * .025], [.27, .55 + i * .16, -.33 - i * .025], .03, tone, BOARDS, .08); };
const clock = q => { const {j} = q; j.box(-.24, .24, 0, .5, -.16, .16, DARK, BOARDS); j.box(-.18, .18, .5, 1.5, -.13, .13, DARK, BOARDS); j.box(-.25, .25, 1.5, 2.05, -.17, .17, DARK, BOARDS); j.face([[-.16, 1.6, .172], [.16, 1.6, .172], [.16, 1.94, .172], [-.16, 1.94, .172]], [0, 1.7, -1], WHITE, PLAIN); j.rod([0, 1.77, .176], [.09, 1.83, .176], .012, IRON); j.rod([0, 1.77, .176], [-.02, 1.9, .176], .01, IRON); j.box(-.02, .02, .7, 1.4, .131, .135, BRASS, METAL); };
// The long shelf of a highland room, with pictures of saints painted on glass; below it pegs with jugs and clothes.
const listwa = (q, w) => { const {j} = q; j.box(-w / 2, w / 2, 1.78, 1.82, -.02, .16, OAK, BOARDS); j.box(-w / 2, w / 2, 1.6, 1.78, -.02, .02, OAK, BOARDS); for (let i = 0; i < w / .5 - .5; i++) { const x = -w / 2 + .3 + i * .5; j.turned(x, .05, 0, () => { j.box(-.16, .16, 1.82, 2.2, 0, .03, DARK, BOARDS); j.face([[-.13, 1.85, .032], [.13, 1.85, .032], [.13, 2.17, .032], [-.13, 2.17, .032]], [0, 2, -1], [[.5, .1, .06], [.07, .14, .4], [.08, .28, .14], [.5, .34, .06]][i % 4], TILES, [[0, 0], [.2, 0], [.2, .25], [0, .25]]); }); j.rod([x + .25, 1.68, .02], [x + .25, 1.7, .12], .022, IRON, METAL); if (i % 2) j.lathe(x + .25, 1.42, .12, [[0, 0], [.05, .01], [.075, .1], [.045, .2], [.055, .26]], i % 4 > 1 ? CLAY : [.12, .2, .32], PLAIN, 10); } };
const dresser = q => { const {j} = q; j.box(-.65, .65, 0, .9, -.23, .23, OAK, BOARDS); for (const x of [-.32, .32]) j.box(x - .28, x + .28, .12, .8, .23, .245, [.26, .15, .075], BOARDS); for (const y of [1.25, 1.55, 1.85]) { q.shelf(1.3, y, .2); for (let i = 0; i < 5; i++) j.face([[-.6 + i * .24, y, .02], [-.4 + i * .24, y, .02], [-.4 + i * .24, y + .2, -.05], [-.6 + i * .24, y + .2, -.05]], [0, y, -1], (i + floor(y * 4)) % 2 ? WHITE : [.25, .35, .5], TILES, [[0, 0], [.2, 0], [.2, .2], [0, .2]]); } for (const x of [-.65, .65]) j.box(x - .025, x + .025, .9, 2, -.13, .1, OAK, BOARDS); };
const chest = q => { const {j} = q; j.box(-.6, .6, .06, .55, -.28, .28, [.1, .2, .16], BOARDS); j.box(-.63, .63, .55, .62, -.31, .31, [.08, .15, .12], BOARDS); for (const x of [-.3, .3]) { j.box(x - .2, x + .2, .14, .48, .28, .29, [.5, .4, .2], BOARDS); j.box(x - .06, x + .06, .24, .38, .29, .295, RED, PLAIN); } };
const showcase = (q, seed = 0, w = 1.5) => { const {j} = q; j.box(-w / 2, w / 2, 0, .82, -.3, .3, DARK, BOARDS); j.box(-w / 2, w / 2, .82, .84, -.3, .3, LINEN, CLOTH); for (const x of [-w / 2, w / 2]) for (const z of [-.3, .3]) j.box(x - .012, x + .012, .82, 1.2, z - .012, z + .012, BRASS, METAL); for (const [z0, z1] of [[-.312, -.288], [.288, .312]]) j.box(-w / 2, w / 2, 1.19, 1.21, z0, z1, BRASS, METAL); for (const x of [-w / 2, w / 2]) j.box(x - .012, x + .012, 1.19, 1.21, -.3, .3, BRASS, METAL); for (let i = 0; i < 5; i++) { const x = -w / 2 + .2 + i * (w - .4) / 4, v = q.r(seed * 7 + i); if (v < .3) q.mug(x, .84, 0, CLAY); else if (v < .55) j.lathe(x, .84, 0, [[0, 0], [.09, .02], [.11, .05], [.04, .12], [0, .14]], [.3 + .3 * v, .3, .28], PLASTER, 7); else if (v < .8) j.box(x - .1, x + .1, .84, .87, -.12, .12, [.5 * v, .2, .1], CLOTH); else j.lathe(x, .84, 0, [[0, 0], [.03, 0], [.05, .1], [.02, .2], [.035, .24], [0, .25]], BRASS, METAL, 10); j.box(x - .05, x + .05, .84, .845, .18, .25, WHITE, PLAIN); } };
const pews = (q, aisle, a0, a1, b0, count, {step = .95, tone = OAK, half = .5, rosettes = false, sides = [-1, 1]} = {}) => {
  for (let i = 0; i < count; i++) for (const e of sides) { const [from, to] = e < 0 ? [a0 + .12, aisle - half] : [aisle + half, a1 - .12], w = to - from, b = b0 + i * step; if (w > .6) q.put(from, to, b, b + .5, () => { const {j} = q; j.box(-w / 2, w / 2, .42, .46, -.05, .25, tone, BOARDS); j.box(-w / 2, w / 2, i ? .5 : .05, .94, -.29, -.25, tone, BOARDS); j.box(-w / 2, w / 2, .9, .93, -.27, -.12, tone, BOARDS); for (const x of [-w / 2, w / 2]) j.box(x - .035, x + .035, 0, 1, -.3, .24, tone.map(v => v * .75), BOARDS); if (!i && rosettes) for (let k = 0; k < w / .5 - .5; k++) { const x = -w / 2 + .3 + k * .5; for (let m = 0; m < 6; m++) { const t = m * PI / 3; j.rod([x + .03 * cos(t), .5 + .03 * sin(t), -.3], [x + .13 * cos(t), .5 + .13 * sin(t), -.3], .05, tone.map(v => v * 1.7), PLAIN, .015); } } }, {high: .95, margin: -.01}); }
};
const cross = (q, a, y, b, h, body = false, tone = DARK) => { const {j} = q; j.box(a - .05, a + .05, y, y + h, b - .025, b + .025, tone, BOARDS); j.box(a - h * .28, a + h * .28, y + h * .66, y + h * .66 + .1, b - .025, b + .025, tone, BOARDS); if (body) { const S = [.55, .42, .3]; j.rod([a, y + h * .2, b - .06], [a, y + h * .7, b - .06], .1, S, PLAIN, .07); for (const e of [-1, 1]) j.rod([a, y + h * .66, b - .06], [a + e * h * .24, y + h * .71, b - .05], .045, S); j.lathe(a, y + h * .7, b - .07, [[0, 0], [.055, .04], [.05, .11], [0, .15]], S, PLAIN, 8); } };
const saint = (q, a, y, b, h, robe) => {
  const {j} = q, S = [.5, .35, .24], R = robe.map(v => v * .7);
  j.lathe(a, y, b, [[0, 0], [h * .16, 0], [h * .125, h * .3], [h * .105, h * .55], [h * .125, h * .7], [h * .11, h * .77], [h * .04, h * .82], [0, h * .82]], robe, CLOTH, 12);
  for (const e of [-1, 1]) { j.rod([a + e * h * .12, y + h * .73, b], [a + e * h * .14, y + h * .55, b - h * .07], h * .07, R, CLOTH); j.rod([a + e * h * .14, y + h * .55, b - h * .07], [a + e * h * .02, y + h * .6, b - h * .16], h * .055, R, CLOTH); }
  j.lathe(a, y + h * .81, b, [[0, 0], [h * .035, 0], [h * .055, h * .04], [h * .06, h * .09], [h * .05, h * .14], [h * .025, h * .17], [0, h * .175]], S, PLAIN, 12);
  j.lathe(a, y + h * .815, b + h * .012, [[h * .05, h * .02], [h * .068, h * .07], [h * .062, h * .14], [h * .03, h * .185], [0, h * .19]], R, CLOTH, 12);
};
const icon = (q, w, h, y, ground = [.07, .14, .4], border = BRASS) => { const {j} = q; j.box(-w / 2 - .07, w / 2 + .07, y - h / 2 - .07, y + h / 2 + .07, 0, .06, border, METAL); j.box(-w / 2, w / 2, y - h / 2, y + h / 2, .06, .07, ground, PLAIN); j.lathe(0, y - h * .42, .02, [[0, 0], [w * .34, 0], [w * .3, h * .3], [w * .16, h * .55], [0, h * .6]], [.3, .05, .05], CLOTH, 10); j.lathe(0, y + h * .1, .05, [[0, 0], [w * .13, h * .06], [w * .12, h * .18], [0, h * .25]], [.42, .28, .18], PLAIN, 9); };
const altar = (q, w = 1.7, front = [[.55, .5, .4], PLAIN], cloth = WHITE) => { const {j} = q; j.box(-w / 2, w / 2, 0, .95, -.35, .35, ...front); j.box(-w / 2 - .06, w / 2 + .06, .95, 1, -.4, .4, cloth, CLOTH); for (const e of [-1, 1]) { j.lathe(e * (w / 2 - .2), 1, 0, [[.05, 0], [.05, .015], [.012, .03], [.012, .2], [.02, .21], [.018, .4], [0, .4]], BRASS, METAL, 10); j.lathe(e * (w / 2 - .2), 1.4, 0, [[.004, 0], [.011, .02], [0, .055]], [2.6, 1.5, .5], GLOW, 6); } };
// Stained glass of its own size, lit from behind.
const stained = (q, w, h, y, tone) => { q.j.box(-w / 2 - .07, w / 2 + .07, y - h / 2 - .07, y + h / 2 + .07, -.02, .02, OAK, BOARDS); q.j.face([[-w / 2, y - h / 2, .025], [w / 2, y - h / 2, .025], [w / 2, y + h / 2, .025], [-w / 2, y + h / 2, .025]], [0, y, -1], tone, STAINED, [[0, 0], [.6, 0], [.6, 1.3], [0, 1.3]]); };
const photos = (q, cell, k, n, y = 1.6) => { for (let i = 0; i < n; i++) q.hang(k, .5, (i + .5) / n, () => q.frame(.4, .3, y, PICTURE, i * .13 + .05, DARK), cell); };
// A frame for carrying loads up to the huts, with a pack on it.
const frame = q => { const {j} = q; for (const e of [-1, 1]) j.rod([e * .24, .9, .06], [e * .2, 2.05, .06], .035, OAK, BOARDS); for (const y of [1, 1.4, 1.8]) j.rod([-.23, y, .06], [.23, y, .06], .03, OAK, BOARDS); j.box(-.2, .2, 1, 1.35, .08, .3, [.35, .25, .12], CLOTH); j.box(-.18, .18, 1.36, 1.75, .08, .28, [.14, .18, .2], CLOTH); };
const skis = q => { for (const e of [-1, 1]) q.j.rod([e * .75, 1.35, .02], [-e * .75, 2.05, .02 + .015 * e], .07, e < 0 ? [.4, .22, .08] : [.36, .2, .08], BOARDS, .014); };

// ---- mountain huts ----
// Plenty of tables in one room: rows of them where nothing else stands.
const rows = (q, [a0, a1, b0, b1], options = {}) => { const {w = 1.7, da = w + .65, db = 2.05} = options, na = max(1, floor((a1 - a0 + .5) / da)), nb = max(1, floor((b1 - b0 + .3) / db)); for (let i = 0; i < na; i++) for (let k = 0; k < nb; k++) dine(q, a0 + (i + .5) * (a1 - a0) / na, b0 + (k + .5) * (b1 - b0) / nb, options); };
const box = (a0, a1, b0, b1) => [a0, a1, b0, b1];

const HUTS = {
  // The veranda looks at the lake: one long wall of windows, two rows of tables; behind it the hall with two serving windows.
  'Schronisko PTTK Morskie Oko'(h) {
    const a0 = max(h.left, -7.8), a1 = min(h.right, 7.8), deep = min(h.deep, 14), S = 5.3, H = 3.3, orange = [[.36, .185, .08], HERRING], dark = [[.15, .08, .042], HERRING], stone = [[.25, .22, .19], FLAGS];
    const glass = [[2, S / 2, 1.6], [3, 8.4, 1.6]];
    for (let a = 1.75; a < a1 - .7; a += 1.42) glass.push([0, a, 1.6], [0, -a, 1.6]);
    return {room: [a0, a1, deep, H], pane: [.58, .95], bars: true, glass, trim: [.13, .065, .03],
      cells: [{box: box(a0, a1, 0, S), skin: orange, ground: stone, above: [PLANKS, BOARDS]}, {box: box(a0, a1, S, deep), skin: dark, ground: stone, above: [[.2, .12, .06], BOARDS]}],
      splits: [{axis: 'b', at: S, from: a0, to: a1, gaps: [[0, .8, 0, 2.2], ...[-5.6, -3, 3, 5.6].map(a => [a, .85, .95, 2.2, true])]}],
      furnish(q) {
        const [veranda, hall] = q.cells;
        beams(q, veranda, {step: 1.5, tone: [.03, .02, .015], size: .18}); beams(q, hall, {step: 1.7, tone: [.05, .032, .022], size: .18, main: 2, posts: 2});
        for (const b of [1, 4.2]) for (let a = 1.9; a < a1 - .6; a += 1.75) for (const e of [-1, 1]) dine(q, e * a, b, {w: 1.25, d: .72, tone: PALE, seat: 'chair', seatTone: AMBER, sides: b < 2 ? [1] : [-1, 1], margin: .02});
        for (const a of [-4.4, 0, 4.4]) chandelier(q, a, S / 2, {y: 2.3, n: 6});
        photos(q, veranda, 1, 6, 2.5); photos(q, veranda, 3, 3);
        for (const [u, w] of [[.32, 2], [.68, 2]]) q.along(1, w, .4, () => hatch(q, w, [.09, .05, .03]), {cell: hall, from: u, high: 1.1});
        for (const a of [-2.6, 2.6]) chandelier(q, a, 9.4, {y: 2.3, n: 8, r: .5});
        rows(q, [a0 + .3, a1 - .3, S + 1.2, deep - 2.2], {w: 1.7, tone: AMBER, seat: 'chair', seatTone: PLANKS, db: 2.2});
        q.hang(2, 1.7, .4, () => q.frame(1.6, 1.1, 1.65, MAP, .3), hall); q.hang(1, 1.1, .02, () => q.board(1, .8, 1.75), hall);
      }};
  },
  // Three dormitories and a kitchen for tourists.
  'Stare Schronisko PTTK Morskie Oko'(h) {
    const a0 = max(h.left, -6.8), a1 = min(h.right, 6.8), B = min(h.deep, 7.4), H = min(h.high, 2.6), c = 1.2, m = B * .5, skin = [[.33, .19, .09], BOARDS], ground = [PLANKS, BOARDS];
    return {room: [a0, a1, B, H], cells: [box(-c, c, 0, B), box(a0, -c, 0, B), box(c, a1, 0, m), box(c, a1, m, B)].map(box => ({box, skin, ground})),
      splits: [{axis: 'a', at: -c, from: 0, to: B, gaps: [[2.4, .42]]}, {axis: 'a', at: c, from: 0, to: B, gaps: [[2.4, .42], [m + 1.2, .42]]}, {axis: 'b', at: m, from: c, to: a1}],
      furnish(q) {
        const [hall, left, right, kitchen] = q.cells;
        for (const cell of q.cells) beams(q, cell, {step: 1.25});
        for (const f of [0, 1]) q.along(1 - f, 3.4, 1.95, () => bunks(q, 3.4, 4), {cell: left, from: .1, high: 1.7});
        q.along(3, 3.4, 1.95, () => bunks(q, 3.4, 4), {cell: right, high: 1.7}); q.along(1, 1.8, .35, () => q.bench(1.7), {cell: right, from: .2, high: .45});
        q.along(1, 1, .85, () => q.stove(.95, .8, 1.1, [.3, .3, .29]), {cell: kitchen, from: .1, clear: 1.3}); q.along(3, 1.6, .6, () => counter(q, 1.6, {d: .6, tall: .85, food: false}), {cell: kitchen}); dine(q, (c + a1) / 2, (m + B) / 2, {w: 1.4});
        q.hang(1, 1.2, .5, () => q.hooks(5), hall); q.along(3, 1, .35, () => q.bench(1), {cell: hall, from: 1, high: .45}); q.hang(2, 1, .9, () => q.frame(.9, .65, 1.6, MAP, .3), hall);
        for (const {box: [u0, u1, v0, v1]} of q.cells) q.lamp((u0 + u1) / 2, H - .5, (v0 + v1) / 2);
      }};
  },
  // The dining room as it was photographed before the war: dark panelling with a chequered frieze, a stove and a white fireplace at the end.
  Murowaniec(h) {
    const w = 5.7, a0 = max(h.left, -w), a1 = min(h.right, w), S = 13, B = min(h.deep, 19), H = 3.5, skin = [[.15, .08, .042], HERRING], ground = [[.32, .2, .1], BOARDS], glass = [];
    for (let b = 1.5; b < S - 1.5; b += 1.75) glass.push([2, b, 1.75], [3, b, 1.75]);
    glass.push([2, S + 2, 1.75], [2, S + 4.2, 1.75], [3, S + 3, 1.75], [1, a0 + 2.8, 1.75]);
    return {room: [a0, a1, B, H], pane: [.5, .95], bars: true, glass, trim: [.09, .05, .028],
      cells: [box(a0, a1, 0, S), box(a0, .2, S, B), box(.2, a1, S, B)].map(box => ({box, skin, ground, above: [[.3, .18, .09], BOARDS]})),
      splits: [{axis: 'b', at: S, from: a0, to: a1, gaps: [[a0 + 1.1, .5], [.9, .55]]}, {axis: 'a', at: .2, from: S, to: B}],
      furnish(q) {
        const [hall, small, buffet] = q.cells, {j} = q;
        for (const cell of q.cells) { const [u0, u1, v0, v1] = cell.box; for (const [p, r, o] of [[[u0 + .09, v0], [u0 + .09, v1], [u0 - 1, 0]], [[u1 - .09, v0], [u1 - .09, v1], [u1 + 1, 0]], [[u0, v0 + .09], [u1, v0 + .09], [0, v0 - 1]], [[u0, v1 - .09], [u1, v1 - .09], [0, v1 + 1]]]) { const l = hypot(r[0] - p[0], r[1] - p[1]); j.face([[p[0], H - .32, p[1]], [r[0], H - .32, r[1]], [r[0], H, r[1]], [p[0], H, p[1]]], [o[0] || p[0], H, o[1] || p[1]], [.16, .09, .05], CHECK, [[0, 0], [l, 0], [l, .32], [0, .32]]); } }
        beams(q, hall, {step: 1.6, main: 2, tone: [.07, .04, .025]}); beams(q, small, {step: 1.5}); beams(q, buffet, {step: 1.5});
        // The end wall from the left: door, tiled stove, door with a rising sun, bench, clock, fireplace in the corner.
        q.along(1, .95, .85, () => q.stove(.9, .8, 2, [.1, .16, .12]), {from: .3, high: 2.2}); q.along(1, 1.3, .5, () => settle(q, 1.3, PLANKS), {from: .72, high: .5}); q.along(1, 1.5, 1.1, () => fireplace(q, {w: 1.4, tone: [.64, .62, .57], kind: PLASTER, hood: 1}), {from: 1, high: 2.5});
        q.hang(1, .7, .745, () => { j.box(-.2, .2, 1.65, 2.15, -.02, .1, DARK, BOARDS); j.box(-.15, .15, 1.75, 2.05, .1, .11, WHITE, PLAIN); j.rod([0, 1.9, .115], [.08, 1.95, .115], .012, IRON); j.rod([0, 1.9, .115], [-.01, 2.03, .115], .01, IRON); }, hall, true);
        for (let i = 0; i < 7; i++) { const t = PI * (i + .5) / 7; j.rod([.9 + .1 * cos(t), 2.2, S - .12], [.9 + .75 * cos(t), 2.2 + .75 * sin(t), S - .12], .06, AMBER, BOARDS, .02); }
        for (const a of [a0 + 2, 0, a1 - 2]) for (let b = 2.6; b < S - 3; b += 2.75) dine(q, a, b, {w: 2.3, d: .8, tone: PLANKS, seat: 'hoop', turned: true, margin: .02});
        for (const b of [3, 6.5, 10]) chandelier(q, 0, b, {y: 2.55, n: 6, r: .5, high: H});
        rows(q, [a0 + .3, 0, S + 1, B - .3], {w: 1.5, tone: PLANKS, seat: 'hoop', seatTone: PLANKS}); q.lamp((a0 + .2) / 2, H - 1, (S + B) / 2);
        q.along(1, min(4, a1 - .8), .8, () => counter(q, min(4, a1 - .8), {front: [PLANKS, HERRING]}), {cell: buffet, from: .5, high: 1.1}); q.along(3, 2, .32, () => shelves(q, 2, [.9, 1.3, 1.7], 1.9), {cell: buffet, from: .1, high: 2}); q.hang(2, 1.2, .5, () => q.board(1.1, .9, 1.7), buffet); q.lamp((a1 + .2) / 2, H - 1, (S + B) / 2);
        q.along(0, .5, .45, () => q.pack(RED), {from: .3, high: .6}); q.hang(0, 1.2, .85, () => q.hooks(5));
      }};
  },
  // Pale boards, a main beam on two dark tree trunks, a stone pillar in the corner, an alcove on the right.
  'Schronisko PTTK w Dolinie Pięciu Stawów Polskich'(h) {
    const a0 = max(h.left, -6), S = 4.4, a1 = min(h.right, S + 3.2), B = min(h.deep, 8.8), H = 2.9, skin = [[.58, .43, .2], BOARDS], ground = [[.13, .075, .04], BOARDS];
    return {room: [a0, a1, B, H], trim: [.4, .27, .12], cells: [{box: box(a0, S, 0, B), skin, ground, above: skin, reach: box(a0, a1, 0, B)}, {box: box(S, a1, 1.6, 6.6), skin, ground, above: skin, reach: box(S, a1, 1.6, 6.6)}],
      glass: [[2, 1.6, 1.4], [2, 3.8, 1.4], [2, 6, 1.4], [0, -3.4, 1.4], [0, 2.4, 1.4], [3, 3, 1.4], [3, 5.2, 1.4]], pane: [.5, .62],
      splits: [{axis: 'a', at: S, from: 0, to: B, gaps: [[4.1, 2, 0, 2.35]]}, {axis: 'b', at: 1.6, from: S, to: a1}, {axis: 'b', at: 6.6, from: S, to: a1}],
      furnish(q) {
        const [hall, alcove] = q.cells, {j} = q, m = -1;
        beams(q, hall, {step: 1.45, tone: [.3, .19, .09], size: .2});
        j.box(a0, S, H - .5, H - .22, m + 3.9, m + 4.2, [.3, .19, .09], BOARDS); for (const a of [-2.7, 1.3]) trunk(q, a, m + 4.05, H - .5);
        for (let i = 0; i < 8; i++) { const t = i * PI / 4; j.rod([-.7 + .04 * cos(t), H - .36 + .04 * sin(t), m + 3.88], [-.7 + .12 * cos(t), H - .36 + .12 * sin(t), m + 3.88], .05, [.14, .08, .04], PLAIN, .02); }
        // A cornice with teeth.
        for (const k of [1, 2]) for (let u = (k === 1 ? a0 : 0) + .1; u < (k === 1 ? S : B); u += .2) k === 1 ? j.box(u, u + .1, H - .34, H - .2, B - .05, B, [.4, .27, .12], BOARDS) : j.box(a0, a0 + .05, H - .34, H - .2, u, u + .1, [.4, .27, .12], BOARDS);
        pier(q, S - .45, B - .4, .7, H); q.put(S - 1.75, S - .85, B - .12, B, () => { j.box(-.42, .42, 0, 2, -.04, .06, DARK, BOARDS); j.box(.28, .34, 1, 1.05, -.1, -.04, BRASS, METAL); }, {high: 2});
        q.along(2, B - .9, .5, () => settle(q, B - .9, [.42, .28, .13], 1.3), {high: .5, from: 1}); q.along(1, 4, .5, () => settle(q, 4, [.42, .28, .13], 1.3), {high: .5, from: .12}); q.along(1, 1.9, .4, () => hatch(q, 1.9, [.3, .19, .09], 1.02, 1.95, false), {high: 1.1, from: .78});
        for (const b of [1.6, 3.95, 6.4]) dine(q, a0 + 1.35, b, {w: 1.9, d: .75, tone: [.24, .13, .06], sides: [1], turned: true, margin: -.1});
        for (const [a, b] of [[-1.2, 6.5], [-2.1, 1.9], [2.7, 5.6], [2.7, 2]]) dine(q, a, b, {w: 1.8, d: .78, margin: .04, tone: [.24, .13, .06]});
        for (const [a, b] of [[-3.2, 2.4], [-3.2, 6.3], [1.6, 4.2]]) q.lamp(a, H - .8, b, [.55, .3, .06]);
        dine(q, S + 1.9, 4.1, {w: 1.7, tone: [.24, .13, .06], turned: true, margin: -.1}); q.along(3, 2.6, .35, () => { q.j.box(-1.3, 1.3, .98, 1.03, -.17, .17, [.3, .19, .09], BOARDS); for (const x of [-1.2, 0, 1.2]) q.j.box(x - .03, x + .03, 0, .98, -.1, .1, [.3, .19, .09], BOARDS); }, {cell: alcove, high: 1}); photos(q, alcove, 1, 4); photos(q, alcove, 0, 4); q.lamp((S + a1) / 2, H - .8, 2.6, [.55, .3, .06]);
        q.hang(0, 1.2, .92, () => q.hooks(5), hall);
      }};
  },
  // A small dining room, all in wood; the tiled cooking stove stands in the kitchen.
  'Schronisko PTTK w Dolinie Roztoki'(h) {
    const a0 = max(h.left, -7.6), a1 = min(h.right, 3.4), B = min(h.deep, 6.4), S = a0 + 3.6, H = min(h.high, 2.7), skin = [[.3, .18, .09], LOGS], ground = [[.33, .21, .1], BOARDS];
    return {room: [a0, a1, B, H], curtains: [.5, .08, .06], cells: [{box: box(S, a1, 0, B), skin, ground}, {box: box(a0, S, 0, B), skin, ground}], splits: [{axis: 'a', at: S, from: 0, to: B, gaps: [[1.4, .42], [3.9, 1.1, 1.05, 2.05]]}],
      furnish(q) {
        const [hall, kitchen] = q.cells;
        beams(q, hall, {step: 1.2, main: 1}); beams(q, kitchen, {step: 1.2});
        for (const b of [1.9, 4.4]) for (const a of [S + 1.9, a1 - 1.3]) dine(q, a, b, {w: 1.9, tone: AMBER});
        q.along(1, 2.4, .3, () => settle(q, 2.4, PLANKS), {cell: hall, high: .5});
        q.along(1, 1.2, .85, () => q.stove(1.15, .8, .95, [.6, .58, .5]), {cell: kitchen, clear: 1.2}); q.along(2, 1.8, .6, () => counter(q, 1.8, {d: .6, tall: .85, food: false}), {cell: kitchen, from: .2}); q.along(0, 1.4, .32, () => shelves(q, 1.4, [.9, 1.3, 1.7], 1.9), {cell: kitchen, high: 1.9, clear: 1.9}); q.put(S - .75, S - .1, 2.8, 5, () => q.j.turned(0, 0, PI / 2, () => counter(q, 2.1, {d: .6, tall: .98})), {high: 1});
        for (const a of [S + 1.9, a1 - 1.3]) q.lamp(a, H - .75, B / 2); q.lamp((a0 + S) / 2, H - .6, B / 2);
        q.hang(0, 1.2, .9, () => q.hooks(4), hall); q.hang(1, 1.5, .2, () => q.frame(1.4, .95, 1.65, MAP, .3), hall); photos(q, hall, 3, 3);
      }};
  },
  // A stone floor in front of the reception, which has a shingle roof of its own; the dining hall opens to the left.
  'Schronisko PTTK na Hali Ornak'(h) {
    const a0 = max(h.left, -6), a1 = min(h.right, 5.4), S = -1.2, F = 6, B = min(h.deep, 13.5), H = min(h.high, 3), skin = [[.31, .18, .09], LOGS], beam = [.19, .045, .03];
    return {room: [a0, a1, B, H], curtains: [.55, .24, .05], trim: [.2, .1, .05],
      cells: [{box: box(S, a1, 0, F), skin, ground: [[.33, .31, .28], ROUGH], above: [AMBER, BOARDS]}, {box: box(a0, S, 0, B), skin, ground: [[.46, .43, .37], FLAGS], above: [AMBER, BOARDS]}],
      splits: [{axis: 'a', at: S, from: 0, to: B, gaps: [[1.5, 1.1, 0, 2.25], [4.4, .8, 1, 2, true]]}, {axis: 'b', at: F, from: S, to: a1}],
      furnish(q) {
        const [desk_, hall] = q.cells, {j} = q;
        beams(q, desk_, {step: 1.4, tone: beam}); beams(q, hall, {step: 1.7, tone: beam, size: .2, main: 1}); for (let b = 2.55; b < B - 1; b += 1.7) for (const e of [a0, S]) j.rod([e + (e < -3 ? .02 : -.02), H - .95, b], [e + (e < -3 ? .8 : -.8), H - .2, b], .12, beam, BOARDS);
        q.along(1, 2.6, 1.1, () => { for (let i = 0; i < 5; i++) j.rod([-1.3, .1 + i * .2, .1], [1.3, .1 + i * .2, .1], .2, [.36, .21, .1], BOARDS); j.box(-1.38, 1.38, 1.1, 1.16, -.5, .32, OAK, BOARDS); for (const x of [-1.25, 1.25]) j.box(x - .06, x + .06, 0, 2.25, .02, .16, OAK, BOARDS); for (let i = 0; i < 5; i++) j.box(-1.5, 1.5, 2.22 + i * .09, 2.25 + i * .09, .5 - i * .16, .72 - i * .16, [.21, .13, .075], BOARDS); j.box(-.6, .6, 1.95, 2.17, .1, .14, AMBER, BOARDS); for (let i = 0; i < 8; i++) j.box(-.46 + i * .12, -.39 + i * .12, 2.01, 2.11, .14, .146, DARK, PLAIN); q.pot(1, 1.16, 0, .07); j.box(-.9, -.6, 1.16, 1.38, -.1, .1, IRON, METAL); }, {cell: desk_, from: .55, high: 1.2});
        q.hang(1, 1, .02, () => q.board(.9, .9, 1.7), desk_); pier(q, S + 1.55, F - .35, .55, H); q.along(3, 1.8, .35, () => q.bench(1.7, PLANKS), {cell: desk_, high: .45}); q.hang(3, 1.2, .3, () => q.frame(1.1, .8, 1.65, MAP, .3), desk_);
        q.along(1, 1.5, 1.1, () => fireplace(q, {w: 1.4}), {cell: hall, from: .06, high: 2.5}); q.along(1, 2.4, .8, () => counter(q, 2.4, {front: [[.36, .21, .1], LOGS]}), {cell: hall, from: 1, high: 1.1});
        for (let b = 4.2; b < B - 2.2; b += 1.95) for (const a of [a0 + 1.15, S - 1.05]) dine(q, a, b, {w: 1.75, d: .75, tone: PALE, seatTone: [.05, .035, .025], margin: 0});
        for (const b of [3.4, 7, 10.6]) { const m = (a0 + S) / 2; j.rod([m - .7, H - .75, b], [m + .7, H - .68, b + .1], .07, DARK, BOARDS); for (const e of [-.5, .5]) { j.rod([m + e, H - .72, b], [m + e, H - .2, b], .012, IRON); j.lathe(m + e, H - 1, b, [[.14, 0], [.09, .2]], [.75, .72, .62], CLOTH, 12); } q.lamps.push([m, H - .95, b]); }
        q.hang(2, 1.9, .35, () => q.frame(1.8, 1.1, 1.75, PICTURE, .4), hall); q.hang(3, 1.2, .95, () => q.hooks(5), hall); q.lamp((S + a1) / 2, H - .7, 3);
      }};
  },
  // The dining room is on the first floor: bright, with a view of the peaks through large windows; the reception is there too.
  'Schronisko PTTK na Polanie Chochołowskiej'(h) {
    const a0 = max(h.left, -10.5), a1 = min(h.right, 10.5), B = min(h.deep, 9), H = 3.6, skin = [[.52, .36, .17], BOARDS], glass = [];
    for (let a = a0 + 1.2; a < a1 - .7; a += 1.62) glass.push([0, a, 1.7]);
    glass.push([3, 2, 1.7], [3, 4, 1.7], [3, 6, 1.7]);
    return {up: 2.9, room: [a0, a1, B, H], pane: [.68, 1.02], bars: true, glass: glass.filter(([k, a]) => k || abs(a) > 1.6), trim: [.33, .2, .09], cells: [{box: box(a0, a1, 0, B), skin, ground: [[.38, .24, .12], BOARDS], above: [[.5, .35, .17], BOARDS]}],
      furnish(q) {
        const {j} = q;
        beams(q, q.cells[0], {step: 1.8, tone: [.33, .2, .09], size: .2});
        for (const b of [4.5]) { j.box(a0, a1, H - .5, H - .2, b - .16, b + .16, [.33, .2, .09], BOARDS); for (const a of [-5.4, 5.4]) q.put(a - .15, a + .15, b - .15, b + .15, () => { j.box(-.14, .14, 0, H - .45, -.14, .14, [.33, .2, .09], BOARDS); for (const y of [.9, 1.3, 1.7]) for (let i = 0; i < 6; i++) { const t = i * PI / 3; j.rod([0, y, -.15], [.09 * cos(t), y + .09 * sin(t), -.15], .035, [.2, .11, .05], PLAIN, .012); } }, {high: 2.5}); }
        // Reception on the left, the way down beside it.
        q.along(2, 3.2, .8, () => counter(q, 3.2, {front: [[.4, .26, .12], HERRING]}), {from: .35, high: 1.1}); q.hang(2, 1.1, .2, () => q.board(1, .9, 1.9)); q.hang(1, 2.4, .1, () => q.frame(2.2, 1.5, 1.85, MAP, .3)); q.hang(1, 1.7, .34, () => skis(q)); q.hang(1, 1.7, .4, () => skis(q));
        for (const b of [2, 4.5, 7]) for (let a = a0 + 3.4; a < a1 - .9; a += 2.45) dine(q, a, b, {w: 1.8, d: .78, tone: PALE, seat: 'chair', seatTone: AMBER, margin: .05});
        // The chandelier with leaves and flowers.
        for (const a of [-7, 0, 7]) chandelier(q, a, 4.5 + (a ? 0 : -1.4), {y: 2.4, n: a ? 6 : 10, r: a ? .45 : .75, tone: a ? IRON : BRASS}); for (let i = 0; i < 20; i++) { const t = i * PI / 10; j.rod([.7 * cos(t), 2.36, 3.1 + .7 * sin(t)], [.95 * cos(t + .15), 2.5 + .12 * (i % 2), 3.1 + .95 * sin(t + .15)], .1, i % 2 ? [.12, .2, .07] : [.5, .1, .08], PLAIN, .015); }
        photos(q, q.cells[0], 1, 5, 1.7); q.hang(3, 1, .05, () => q.frame(.9, .65, 1.8, PICTURE, .6));
      }};
  },
  // Built anew and opened in 2025: wood, stone and soft light. The layout is not published.
  'Schronisko PTTK Hala Kondratowa'(h) {
    const a0 = max(h.left, -7), a1 = min(h.right, 4.1), B = min(h.deep, 5), H = min(h.high, 2.8), wood = [[.5, .36, .18], BOARDS], stone = [GRANITE, ROUGH], S = a0 + 3.2;
    return {room: [a0, a1, B, H], trim: [.36, .24, .11], cells: [{box: box(S, a1, 0, B), skin: wood, ground: [[.42, .29, .15], BOARDS], above: wood}, {box: box(a0, S, 0, B), skin: stone, ground: [[.3, .29, .27], FLAGS], above: wood}], splits: [{axis: 'a', at: S, from: 0, to: B, gaps: [[2.9, 1.3, 0, 2.3]]}],
      furnish(q) {
        const [hall, bar] = q.cells;
        beams(q, hall, {step: 1.3, tone: [.36, .24, .11]});
        q.along(2, 3, .75, () => counter(q, 3, {front: [[.42, .29, .15], BOARDS], top: [.12, .12, .125]}), {cell: bar, high: 1.1}); q.hang(1, 1.1, .5, () => q.board(1, .8, 1.7), bar);
        for (const a of [S + 1.7, a1 - 1.2]) for (const b of [1.4, 3.6]) dine(q, a, b, {w: 1.7, tone: PALE});
        for (const a of [S + 1.7, 0, a1 - 1.2]) q.lamp(a, H - .8, B / 2, [.7, .66, .56]); q.lamp((a0 + S) / 2, H - .7, B / 2, [.7, .66, .56]);
        photos(q, hall, 1, 3); q.hang(0, 1.2, .95, () => q.hooks(4), hall);
      }};
  },
  // The dining room is upstairs: three windows, panelling, one pillar standing free.
  'Schronisko Téryego'(h) {
    const a0 = max(h.left, -6.2), a1 = min(h.right, 6.2), B = min(h.deep, 8.4), H = 2.8, skin = [[.4, .25, .12], BOARDS];
    return {up: 2.7, room: [a0, a1, B, H], glass: [[0, -3.9, 1.5], [0, 2.6, 1.5], [0, 4.6, 1.5], [3, 2.2, 1.5], [3, 4.6, 1.5]], pane: [.55, .7], cells: [{box: box(a0, a1, 0, B), skin, ground: [[.34, .21, .1], BOARDS], above: skin}],
      furnish(q) {
        beams(q, q.cells[0], {step: 1.5}); pier(q, .3, B * .56, .75, H, [.5, .48, .44]);
        q.along(1, 3, .8, () => counter(q, 3, {front: [PLANKS, BOARDS]}), {from: .85, high: 1.1}); 
        for (const [a, b] of [[-4.4, 1.9], [-4.4, 4.2], [-4.4, 6.5], [-1.9, 4.2], [-1.9, 6.5], [2.9, 1.9], [2.9, 4.2], [5, 1.9], [5, 4.2]]) dine(q, a, b, {w: 1.75, tone: AMBER, margin: -.05});
        for (const [a, b] of [[-3.4, 3], [-3.4, 6], [3.4, 3], [3.4, 6]]) q.lamp(a, H - .8, b);
        q.hang(0, .7, .58, () => q.frame(.5, .68, 2.35, PICTURE, .2, BRASS), q.cells[0], true); q.hang(1, .5, .2, () => frame(q)); photos(q, q.cells[0], 2, 4); q.hang(0, 1.2, .95, () => q.hooks(5));
      }};
  },
  // After the published plan: one room the width of the house, bays of benches under the windows, posts down the middle, the counter at the back.
  'Zamkovského chata'(h) {
    const a0 = max(h.left, -1.6), a1 = min(h.right, 7.9), B = min(h.deep, 7.6), H = 2.7, white = [LIME, PLASTER], bays = 3, from = 1.6, w = (a1 - from) / bays, glass = [];
    for (let i = 0; i < bays; i++) glass.push([0, from + w * (i + .5) - .55, 1.4], [0, from + w * (i + .5) + .55, 1.4]);
    return {room: [a0, a1, B, H], glass, pane: [.48, .6], trim: PLANKS, cells: [{box: box(a0, 1.4, 0, 2), skin: white, ground: [GREY, ROUGH], above: [[.09, .055, .035], BOARDS], reach: box(a0, a1, 0, B)}, {box: box(1.4, a1, 0, B), skin: white, ground: [[.34, .22, .11], BOARDS], above: [[.09, .055, .035], BOARDS], reach: box(a0, a1, 0, B)}, {box: box(a0, 1.4, 2, B), skin: white, ground: [[.34, .22, .11], BOARDS], above: [[.09, .055, .035], BOARDS], reach: box(a0, a1, 0, B)}],
      furnish(q) {
        const {j} = q, all = {box: box(a0, a1, 0, B)};
        beams(q, all, {step: 1.1, tone: [.07, .045, .03]}); j.box(a0, a1, H - .4, H - .15, 3.6, 3.85, [.07, .045, .03], BOARDS);
        for (let i = 0; i < 3; i++) { const a = from + w * (i + .3); q.put(a - .1, a + .1, 3.62, 3.82, () => j.box(-.1, .1, 0, H - .35, -.1, .1, [.1, .06, .04], BOARDS), {high: 2.5}); }
        // U-shaped benches around a table each.
        for (let i = 0; i < bays; i++) { const a = from + w * (i + .5); q.put(a - w / 2 + .06, a + w / 2 - .06, .02, 2.3, () => { const T = [.36, .23, .11], g = w / 2 - .1; j.box(-g, g, .4, .45, -1.12, -.75, T, BOARDS); for (const e of [-1, 1]) { j.box(e * (g - .18) - .18, e * (g - .18) + .18, .4, .45, -.75, 1.05, T, BOARDS); j.box(e * g - .025, e * g + .025, 0, 1.15, -1.12, 1.08, T, BOARDS); } j.box(-g, g, 0, .4, -.8, -.76, T, BOARDS); j.turned(0, .2, PI / 2, () => { q.table(1.5, .8, AMBER); laid(q, 1.5, i * 9 + 50); }); }, {high: .9, margin: -.02}); }
        for (const a of [2.8, 5.6]) dine(q, a, 5, {w: 2.3, d: .8, tone: AMBER});
        q.along(1, 4.2, .75, () => counter(q, 4.2, {front: [PLANKS, BOARDS]}), {cell: q.cells[1], from: .45, high: 1.1}); q.hang(1, 1, .02, () => q.board(.9, .8, 1.7), q.cells[1]);
        q.along(3, .7, .6, () => q.stove(.6, .5, 1, [.12, .12, .125]), {cell: q.cells[1], from: .75, high: 1.1}); q.hang(3, 1.7, .35, () => skis(q), q.cells[1]);
        for (const a of [from + w * .5, from + w * 1.5, from + w * 2.5]) q.lamp(a, H - .9, 1.3, [.03, .03, .032]); q.lamp(4.2, H - .9, 5, [.03, .03, .032]); q.lamp(-.2, H - .8, 4, [.03, .03, .032]);
        q.hang(1, 1.2, .1, () => q.hooks(4), q.cells[2]); q.along(2, 1.6, .35, () => q.bench(1.5, PLANKS), {cell: q.cells[2], high: .45}); photos(q, q.cells[2], 2, 3);
      }};
  },
  // The oldest hut in the High Tatras: a single room in thick stone walls, with the gear of the porters.
  'Rainerova chata'(h) {
    const a0 = max(h.left, -2.4), a1 = min(h.right, a0 + 5), B = min(h.deep, 5.5), H = 2.5;
    return {room: [a0, a1, B, H], glass: [[0, a0 + .9, 1.35], [2, 2.8, 1.35], [3, 2.8, 1.35]].filter(([k]) => k), pane: [.34, .42], cells: [{box: box(a0, a1, 0, B), skin: [GRANITE, ROUGH], ground: [[.3, .19, .1], BOARDS], above: [PLANKS, BOARDS]}],
      furnish(q) {
        beams(q, q.cells[0], {step: 1.1, tone: SOOT});
        q.along(1, 1.9, .7, () => counter(q, 1.9, {front: [PLANKS, BOARDS]}), {from: .95, high: 1.1}); q.along(1, .8, .75, () => q.stove(.7, .65, 1, [.14, .14, .145]), {from: .02, high: 1.1});
        dine(q, a0 + 1.05, 2.9, {w: 1.5, d: .65, tone: PLANKS, turned: true, margin: -.05}); dine(q, a1 - 1.05, 2.6, {w: 1.5, d: .65, tone: PLANKS, turned: true, margin: -.05});
        q.hang(3, .5, .95, () => frame(q)); q.hang(2, .5, .95, () => frame(q)); q.hang(1, 1.7, .45, () => skis(q)); photos(q, q.cells[0], 0, 3); photos(q, q.cells[0], 2, 2, 1.9);
        q.lamp((a0 + a1) / 2, H - .6, 2.6, [.1, .1, .1]);
      }};
  },
  // Small, of stone; one sits at the windows and along the walls, among pictures of porters.
  'Łomnickie Schronisko'(h) {
    const a0 = max(h.left, -5), a1 = min(h.right, 4), B = min(h.deep, 5.6), H = min(h.high, 2.7), skin = [GRANITE, ROUGH];
    return {room: [a0, a1, B, H], cells: [{box: box(a0, a1, 0, B), skin, ground: [PLANKS, BOARDS], above: [PLANKS, BOARDS]}],
      furnish(q) {
        beams(q, q.cells[0], {step: 1.2});
        q.along(1, 2.6, .75, () => counter(q, 2.6, {front: [PLANKS, BOARDS]}), {high: 1.1, from: .7});
        for (const k of [2, 3]) q.along(k, 3.4, .5, () => settle(q, 3.4, PLANKS, 1), {high: .5});
        for (const a of [a0 + 1.15, a1 - 1.15]) for (const b of [1.6, 3.7]) dine(q, a, b, {w: 1.3, d: .65, tone: AMBER, turned: true, sides: [a < 0 ? 1 : -1], margin: -.1});
        q.along(0, 1.6, .35, () => q.bench(1.5, PLANKS), {high: .45, from: .1}); photos(q, q.cells[0], 1, 4); photos(q, q.cells[0], 2, 2, 1.85); photos(q, q.cells[0], 3, 2, 1.85); q.hang(0, .5, .85, () => frame(q)); q.hang(1, .5, .1, () => frame(q));
        for (const a of [a0 + 2, a1 - 2]) q.lamp(a, H - .7, B / 2);
      }};
  },
  // A bright wooden dining room with a fireplace.
  'Schronisko Zbójnickie'(h) {
    const a0 = max(h.left, -6), a1 = min(h.right, 6), B = min(h.deep, 8.6), H = 2.9, skin = [[.5, .34, .16], BOARDS];
    return {room: [a0, a1, B, H], cells: [{box: box(a0, a1, 0, B), skin, ground: [[.38, .24, .12], BOARDS], above: skin}],
      furnish(q) {
        beams(q, q.cells[0], {step: 1.4, tone: PLANKS, main: 1, posts: 1});
        q.along(2, 1.5, 1.1, () => fireplace(q), {high: 2.5, from: .7}); q.along(1, 3.2, .8, () => counter(q, 3.2), {high: 1.1, from: .75}); q.hang(1, 1.1, .1, () => q.board(1, .8, 1.7));
        rows(q, [a0 + 2, a1 - .3, 1.2, B - 1.3], {w: 1.7, tone: AMBER}); photos(q, q.cells[0], 3, 3); q.hang(1, 1.7, .35, () => skis(q)); q.hang(0, 1.2, .9, () => q.hooks(5)); q.hang(1, .5, .28, () => frame(q));
        for (const a of [-3, 0, 3]) q.lamp(a, H - .8, 3.4);
      }};
  },
  // The dining room looks at the lake and the peaks through a row of windows.
  'Schronisko nad Zielonym Stawem'(h) {
    const a0 = max(h.left, -7.4), a1 = min(h.right, 7.4), B = min(h.deep, 8), H = min(h.high, 3), glass = [];
    for (let a = 1.9; a < a1 - .8; a += 1.55) glass.push([0, a, 1.55], [0, -a, 1.55]);
    return {room: [a0, a1, B, H], glass: [...glass, [2, 2.4, 1.55], [3, 2.4, 1.55]], pane: [.66, .85], cells: [{box: box(a0, a1, 0, B), skin: [[.44, .28, .13], BOARDS], ground: [[.36, .22, .11], BOARDS], above: [[.44, .28, .13], BOARDS]}],
      furnish(q) {
        beams(q, q.cells[0], {step: 1.5, tone: PLANKS});
        q.along(1, 3.6, .8, () => counter(q, 3.6), {high: 1.1, from: .5}); q.hang(1, 1.1, .12, () => q.board(1, .8, 1.7)); q.hang(1, 1.6, .9, () => q.frame(1.5, 1, 1.7, MAP, .3));
        rows(q, [a0 + .2, a1 - .2, 1, B - 1.6], {w: 1.8, tone: AMBER, seat: 'chair', db: 2.1}); photos(q, q.cells[0], 2, 2); photos(q, q.cells[0], 3, 2);
        for (const a of [-4.6, 0, 4.6]) q.lamp(a, H - .8, 2.8);
      }};
  },
  // A mountain hotel of 1961: the reception, a restaurant to the right, the Slovak room to the left.
  'Schronisko nad Popradzkim Stawem'(h) {
    const a0 = max(h.left, -10), a1 = min(h.right, 12), B = min(h.deep, 9), S = 3, H = 3, white = [LIME, PLASTER], logs = [[.32, .19, .09], LOGS];
    return {room: [a0, a1, B, H], cells: [{box: box(-S, S, 0, B), skin: white, ground: [GREY, FLAGS]}, {box: box(S, a1, 0, B), skin: white, ground: [[.36, .22, .11], BOARDS]}, {box: box(a0, -S, 0, B), skin: logs, ground: [PLANKS, BOARDS], above: [PLANKS, BOARDS]}], splits: [{axis: 'a', at: -S, from: 0, to: B, gaps: [[3, .7]]}, {axis: 'a', at: S, from: 0, to: B, gaps: [[3, 1.1, 0, 2.2]]}],
      furnish(q) {
        const [lobby, hall, slovak] = q.cells;
        q.along(1, 3.2, .8, () => counter(q, 3.2, {front: [[.34, .24, .15], BOARDS], food: false}), {cell: lobby, high: 1.1}); q.hang(1, 1.6, .5, () => q.frame(1.5, 1, 1.75, MAP, .3), lobby); q.along(0, 1.5, .4, () => q.bench(1.4), {cell: lobby, high: .45, from: 0}); q.hang(3, 1.2, 1, () => q.hooks(5), lobby); q.lamp(0, H - .5, 4);
        rows(q, [S + .3, a1 - .2, .8, B - 1.2], {w: 1.5, d: .85, tone: AMBER, seat: 'chair'}); q.along(1, 3.4, .75, () => counter(q, 3.4), {cell: hall, high: 1.1}); photos(q, hall, 3, 3); for (const a of [S + 2.6, a1 - 2.4]) q.lamp(a, H - .7, 3.6, [.7, .66, .56]);
        beams(q, slovak, {step: 1.3}); rows(q, [a0 + .3, -S - .3, 1, B - 1], {w: 1.9, tone: PLANKS}); q.along(1, 1, .85, () => q.stove(.95, .8, 1.9, [.12, .24, .15]), {cell: slovak, from: 0, high: 2}); q.hang(2, 3, .5, () => listwa(q, 2.8), slovak); q.lamp((a0 - S) / 2, H - .8, 4.4);
      }};
  }
};

// ---- the highland cottage ----
// The passage in the middle, the black room (where one cooked and lived) on the left, the white room (kept for guests) on
// the right. The stove stands beside the door of the room, the long shelf with holy pictures hangs opposite the door, the
// table is in the corner under it at the front wall, the bed in the corner next to the stove.
const BLACK = {skin: [SOOT, LOGS], ground: [[.17, .11, .06], BOARDS], above: [[.06, .042, .03], BOARDS]}, CLEAN = {skin: [[.45, .3, .15], LOGS], ground: [[.4, .28, .15], BOARDS], above: [[.42, .28, .14], BOARDS]};
function room(q, cell, inner, black) {
  // inner: the wall with the door, 2 or 3; the opposite one has the shelf.
  const {j} = q, [a0, a1, b0, b1] = cell.box, gable = inner === 2 ? 3 : 2, towards = gable === 3 ? 1 : -1, far = gable === 3 ? a1 : a0, high = cell.high;
  j.box(a0, a1, high - .3, high - .06, (b0 + b1) / 2 - .13, (b0 + b1) / 2 + .13, black ? [.05, .035, .025] : [.3, .19, .09], BOARDS);   // the main beam
  for (let a = a0 + .5; a < a1; a += 1) j.box(a - .06, a + .06, high - .1, high, b0, b1, black ? [.05, .035, .025] : [.3, .19, .09], BOARDS);
  q.along(inner, 1.3, 1.15, () => q.stove(1.25, 1.1, black ? 1.35 : 1.7, black ? [.3, .27, .23] : [.5, .53, .58]), {cell, from: 1, high: 2, clear: 1.7});
  q.along(1, 2, .97, () => bed(q, 1.85, {cover: black ? [.2, .2, .19] : RED}), {cell, from: gable === 3 ? .55 : .45, high: .6});
  q.hang(gable, min(b1 - b0 - .6, 3.4), .5, () => listwa(q, min(b1 - b0 - .7, 3.3)), cell);
  dine(q, far - towards * 1.15, b0 + 1.1, {w: 1.25, d: .8, tone: OAK, seat: null, margin: -.1});
  q.along(gable, min(2.6, b1 - b0 - 1), .34, () => q.bench(min(2.5, b1 - b0 - 1.1), OAK), {cell, from: 0, high: .45}); q.along(0, 1.7, .34, () => q.bench(1.6, OAK), {cell, from: gable === 3 ? .95 : .05, high: .45});
  q.along(inner, 1.35, .5, () => dresser(q), {cell, from: 0, high: 2, clear: 2}) || q.along(0, 1.35, .5, () => dresser(q), {cell, high: 2, clear: 2});
  q.along(1, 1.25, .62, () => chest(q), {cell, from: gable === 3 ? 1 : 0, high: .6});
  if (black) { q.hang(1, .3, .3, () => { j.rod([0, 1, .05], [0, 1.95, .05], .025, PINE, BOARDS); j.rod([-.09, 1.95, .05], [.09, 1.93, .05], .03, BRASS, METAL, .02); }, cell); q.put((a0 + a1) / 2 - .25, (a0 + a1) / 2 + .25, b1 - 2, b1 - 1.5, () => { j.lathe(0, 0, 0, [[0, .03], [.15, .03], [.19, .34], [.17, .34], [.14, .06]], PINE, BOARDS, 14); }, {high: .4}); }
  else q.rug((a0 + a1) / 2, (b0 + b1) / 2, 1.9, 1.2, RED);
  q.lamp((a0 + a1) / 2, high - .75, (b0 + b1) / 2, [.4, .3, .1]);
}
function passage(q, cell) {
  for (let i = 0; i < 9; i++) q.j.box(cell.box[1] - .85, cell.box[1] - .1, i * .24, i * .24 + .05, cell.box[3] - .35 - i * .22, cell.box[3] - .1 - i * .22, OAK, BOARDS);
  if (cell.box[3] > 3.6) q.boxes.push([cell.box[1] - .85, cell.box[1], cell.box[3] - 1.9, cell.box[3], 1.3]);
  q.along(2, .5, .5, () => { q.j.lathe(0, 0, 0, [[0, .03], [.2, .03], [.24, .5], [.22, .5], [.18, .06]], PINE, BOARDS, 14); }, {cell, from: .95, high: .5}); q.hang(1, 1.2, .1, () => q.hooks(3), cell); q.lamp((cell.box[0] + cell.box[1]) / 2, cell.high - .5, 1.3);
}
function cottage(h, {left = 4.8, right = 4.6, hall = 1.15, deep = 5.4, order = 'middle'} = {}) {
  const H = min(h.high, 2.55), B = min(h.deep, deep);
  if (order === 'west') {
    // The passage at one end, then the large black room, then the small white one.
    const a0 = max(h.left, -hall), s = a0 + hall * 2, t = min(h.right - 3, s + 6), a1 = min(h.right, t + 4.4);
    return {room: [a0, a1, B, H], trim: OAK, cells: [{box: box(a0, s, 0, B), ...BLACK}, {box: box(s, t, 0, B), ...BLACK}, {box: box(t, a1, 0, B), ...CLEAN}], splits: [{axis: 'a', at: s, from: 0, to: B, gaps: [[1.5, .42, 0, 1.85]]}, {axis: 'a', at: t, from: 0, to: B, gaps: [[1.5, .42, 0, 1.85]]}],
      furnish(q) { passage(q, q.cells[0]); room(q, q.cells[1], 2, true); room(q, q.cells[2], 2, false); }};
  }
  const a0 = max(h.left, -hall - left), a1 = min(h.right, hall + right);
  return {room: [a0, a1, B, H], trim: OAK, cells: [{box: box(-hall, hall, 0, B), ...BLACK, skin: [[.2, .13, .075], LOGS]}, {box: box(a0, -hall, 0, B), ...BLACK}, {box: box(hall, a1, 0, B), ...CLEAN}], splits: [-hall, hall].map(at => ({axis: 'a', at, from: 0, to: B, gaps: [[1.5, .42, 0, 1.85]]})),
    furnish(q) { passage(q, q.cells[0]); room(q, q.cells[1], 3, true); room(q, q.cells[2], 2, false); }};
}

// ---- museums ----
function drawing(q, cell) {
  const [a0, a1, b0, b1] = cell.box, m = (a0 + a1) / 2;
  q.along(0, 1.4, .45, () => { q.table(1.3, .42, OAK, .8); q.pot(0, .8, 0, .1); }, {cell, from: .1, high: .8}); q.along(1, 1.8, .5, () => settle(q, 1.8, OAK), {cell, high: .5});
  dine(q, m, (b0 + b1) / 2, {w: 1.2, d: .9, tone: OAK, seat: null}); for (const e of [-1, 1]) q.put(m + e * 1.15 - .35, m + e * 1.15 + .35, (b0 + b1) / 2 - .35, (b0 + b1) / 2 + .35, () => q.j.turned(0, 0, -e * PI / 2, () => armchair(q)), {high: .7, margin: -.1});
  q.lamp(m, cell.high - .9, (b0 + b1) / 2, [.42, .28, .09]);
}
const MUSEUMS = {
  // The passage divides the highland room, to the east, from the west wing with the dining room, drawing room and bedroom.
  'Muzeum Stylu Zakopiańskiego w Willi Koliba'(h) {
    const c = 1.6, a1 = min(h.right, c + 6), l1 = -c - 4, l2 = l1 - 4.4, a0 = max(h.left, l2 - 4), B = min(h.deep, 6), H = min(h.high, 3), logs = {skin: [[.36, .22, .11], LOGS], ground: [[.36, .23, .12], BOARDS], above: [[.38, .24, .12], BOARDS]};
    return {room: [a0, a1, B, H], curtains: LINEN, cells: [{box: box(-c, c, 0, B), ...logs}, {box: box(c, a1, 0, B), ...logs, skin: [[.24, .14, .075], LOGS]}, {box: box(l1, -c, 0, B), ...logs}, {box: box(l2, l1, 0, B), ...logs}, {box: box(a0, l2, 0, B), ...logs}], splits: [c, -c, l1, l2].map(at => ({axis: 'a', at, from: 0, to: B, gaps: [[1.7, .48, 0, 2.05]]})),
      furnish(q) {
        const [hall, izba, dining, salon, bedroom] = q.cells;
        q.along(1, 2, .7, () => counter(q, 2, {food: false}), {cell: hall, high: 1.1}); q.hang(2, .9, .9, () => q.frame(.8, .55, 1.6, PICTURE, .4), hall); q.lamp(0, H - .7, 2.4);
        room(q, izba, 2, false);
        for (const cell of [dining, salon, bedroom]) beams(q, cell, {step: 1.2, tone: OAK, main: 1});
        dine(q, (l1 - c) / 2, 3.4, {w: 1.9, d: .95, tone: OAK, seat: 'chair', seatTone: OAK}); q.along(1, 1.35, .5, () => dresser(q), {cell: dining, high: 2, clear: 2}); q.lamp((l1 - c) / 2, H - .9, 3.4, [.42, .28, .09]);
        drawing(q, salon); q.along(1, .5, .35, () => clock(q), {cell: salon, from: 0, high: 2, clear: 2}); q.along(2, 1.3, .7, () => desk(q, 1.2), {cell: salon, from: 1, high: .8});
        q.along(1, 2, .97, () => bed(q, 1.9, {headboard: 1.3}), {cell: bedroom, from: 0, high: .6}); q.hang(1, 1.8, .05, () => q.j.face([[-.9, 1.2, .02], [.9, 1.2, .02], [.9, 2.2, .02], [-.9, 2.2, .02]], [0, 1.5, -1], RED, RUG, [[0, 0], [1.8, 0], [1.8, 1], [0, 1]]), bedroom); q.along(3, .95, .85, () => q.stove(.9, .8, 2.1, [.14, .075, .045]), {cell: bedroom, from: .75, high: 2.2}); q.along(2, .5, .45, () => { q.j.box(-.22, .22, 0, .65, -.2, .2, OAK, BOARDS); q.candle(0, .65, 0); }, {cell: bedroom, from: .9, high: .7}); q.lamp((a0 + l2) / 2, H - .9, 3, [.42, .28, .09]);
      }};
  },
  // Karol Szymanowski's home: the study with a desk in the middle and the black piano, the room where concerts are given.
  'Muzeum Karola Szymanowskiego w Willi Atma'(h) {
    const a0 = max(h.left, -4.6), a1 = min(h.right, 2.4), s = 2.8, t = 7.2, B = min(h.deep, 13), H = min(h.high, 2.8), look = {skin: [[.38, .23, .115], LOGS], ground: [[.36, .22, .11], BOARDS], above: [[.38, .24, .12], BOARDS]};
    return {room: [a0, a1, B, H], curtains: LINEN, cells: [box(a0, a1, 0, s), box(a0, a1, s, t), box(a0, a1, t, B)].map(box => ({box, ...look})), splits: [s, t].map(at => ({axis: 'b', at, from: a0, to: a1, gaps: [[0, .55, 0, 2.05]]})),
      furnish(q) {
        const [hall, study, music] = q.cells, {j} = q, kilim = (k, cell, from, c) => q.hang(k, 1.5, from, () => j.face([[-.7, .9, .02], [.7, .9, .02], [.7, 2.1, .02], [-.7, 2.1, .02]], [0, 1.5, -1], c, RUG, [[0, 0], [1.4, 0], [1.4, 1.2], [0, 1.2]]), cell);
        q.along(2, 1.6, .7, () => counter(q, 1.6, {food: false}), {cell: hall, high: 1.1}); q.hang(3, 1.2, .5, () => q.hooks(4), hall); photos(q, hall, 1, 3); q.lamp(-1.5, H - .6, 1.4);
        q.put(-2.5, -1, 4.6, 5.4, () => desk(q, 1.4), {high: .8}); q.put(-2, -1.4, 5.5, 6.15, () => j.turned(0, 0, PI, () => armchair(q)), {high: .8, margin: -.05}); q.along(3, 1.6, .7, () => piano(q), {cell: study, from: .8, high: 1.2, clear: 1.2}); kilim(2, study, .5, RED); q.along(1, 1.3, .35, () => { for (const y of [.4, .8, 1.2, 1.6]) { q.shelf(1.3, y, .28); for (let i = 0; i < 16; i++) j.box(-.6 + i * .075, -.54 + i * .075, y, y + .22 + .08 * q.r(i + 400), -.1, .1, [.1 + .35 * q.r(i + 410), .1 + .12 * q.r(i + 420), .07], CLOTH); } for (const x of [-.65, .65]) j.box(x - .02, x + .02, 0, 1.95, -.15, .15, OAK, BOARDS); }, {cell: study, from: 0, high: 2}); q.lamp(-1.7, H - .8, 5, [.42, .28, .09]); q.rug(-1.7, 5.2, 2.6, 1.8, RED);
        beams(q, music, {step: 1.1, tone: OAK}); q.along(1, 1.6, .7, () => piano(q), {cell: music, high: 1.2}); for (let b = t + 1.1; b < B - 1.9; b += .8) for (let a = a0 + .45; a < a1 - .3; a += .55) if (abs(a) > .75) q.put(a - .22, a + .22, b - .22, b + .22, () => j.turned(0, 0, PI, () => q.chair(OAK)), {high: .5, margin: -.02}); kilim(2, music, .4, [.1, .15, .2]); kilim(3, music, .5, RED); q.lamp((a0 + a1) / 2, H - .8, (t + B) / 2, [.42, .28, .09]);
      }};
  },
  // The reception, exhibitions on the left; on the right, behind the door frame of 1905, the black and the white room of a cottage.
  'Gmach Główny Muzeum Tatrzańskiego im. dra Tytusa Chałubińskiego'(h) {
    const c = 3.2, r = min(h.right, c + 9.6), m = (c + r) / 2 + .1, a0 = max(h.left, -c - 8.5), B = min(h.deep, 7), H = min(h.high, 3.4), white = {skin: [LIME, PLASTER], ground: [GREY, FLAGS]};
    return {room: [a0, r, B, H], cells: [{box: box(-c, c, 0, B), ...white}, {box: box(a0, -c, 0, B), skin: [[.3, .33, .32], PLASTER], ground: [[.32, .2, .1], BOARDS]}, {box: box(c, m, 0, B), ...BLACK, high: 2.7}, {box: box(m, r, 0, B), ...CLEAN, high: 2.7}], splits: [{axis: 'a', at: -c, from: 0, to: B, gaps: [[2.5, .8, 0, 2.3]]}, {axis: 'a', at: c, from: 0, to: B, gaps: [[1.6, .5, 0, 2]]}, {axis: 'a', at: m, from: 0, to: B, gaps: [[1.6, .42, 0, 1.9]]}],
      furnish(q) {
        const [hall, left, black, clean] = q.cells, {j} = q;
        q.along(1, 3.2, .8, () => counter(q, 3.2, {front: [[.55, .53, .49], PLAIN], top: [.1, .1, .1], food: false}), {cell: hall, high: 1.1}); q.along(3, 1.8, .4, () => q.bench(1.7, OAK), {cell: hall, high: .45, from: .9}); q.hang(1, 1.6, .5, () => q.frame(1.5, 1, 1.9, MAP, .3), hall); q.lamp(0, H - .5, 3.4, [.7, .7, .68]);
        // Carved posts on both sides of the highland door.
        for (const b of [.95, 2.25]) { j.box(c - .22, c - .07, 0, 2.15, b - .1, b + .1, RUST, BOARDS); for (const y of [.5, 1, 1.5]) for (let i = 0; i < 6; i++) { const t = i * PI / 3; j.rod([c - .23, y, b], [c - .23, y + .07 * sin(t), b + .07 * cos(t)], .03, AMBER, PLAIN, .03); } } j.box(c - .24, c - .07, 2.1, 2.35, .8, 2.4, RUST, BOARDS);
        for (const [a, b, s] of [[a0 + 2, 2, 0], [a0 + 2, 5, 1], [a0 + 5.4, 5, 2], [a0 + 5.4, 2, 3]]) q.put(a - .8, a + .8, b - .35, b + .35, () => showcase(q, s), {high: 1.2}); photos(q, left, 1, 5, 1.65); photos(q, left, 2, 3, 1.65); q.hang(0, 1.6, .5, () => q.frame(1.5, 1, 1.7, PICTURE, .3), left); q.lamp(a0 + 3, H - .6, 3.4, [.7, .7, .68]);
        room(q, black, 2, true); room(q, clean, 2, false);
      }};
  },
  // The passage at the western end, then the large black room, then the small white one.
  'Chałupa Sabały': h => cottage(h, {order: 'west', deep: 5.4}),
  // Two rooms at the front, a black and a white one.
  'Chałupa Gąsieniców Sobczaków': h => cottage(h, {left: 4.6, right: 4.6, deep: 5.2})
};
// A museum that nothing is known about from inside: tickets, cases, pictures.
function museum(h, name) {
  const s = min(h.right, 2.6), a0 = max(h.left, -8), B = min(h.deep, 7.5), H = clamp(h.high, 2.4, 3), look = {ground: [[.34, .21, .11], BOARDS]}, cheese = name.includes('Oscypka');
  if (s - a0 < 4) return null;
  const split = max(a0 + 2, -1.8), one = split < a0 + 2.4;
  return {room: [a0, s, B, H], cells: one ? [{box: box(a0, s, 0, B), ...look}] : [{box: box(split, s, 0, B), ...look}, {box: box(a0, split, 0, B), ...look}], splits: one ? [] : [{axis: 'a', at: split, from: 0, to: B, gaps: [[2.2, .6, 0, 2.05]]}],
    furnish(q) {
      const hall = q.cells[0], show = q.cells.at(-1), [u0, u1] = show.box;
      q.along(1, 2, .75, () => counter(q, 2, {food: cheese}), {cell: hall, high: 1.1}); q.hang(3, 1.2, .3, () => q.hooks(3), hall); q.along(3, 1.2, .4, () => q.bench(1.1), {cell: hall, high: .45, from: .9}); q.lamp((hall.box[0] + hall.box[1]) / 2, H - .6, 2.6);
      if (cheese) q.along(2, 1.5, .34, () => { for (const y of [1, 1.4, 1.8]) { q.shelf(1.5, y, .32, PINE); for (let i = 0; i < 8; i++) q.j.turned(-.62 + i * .177, .02, PI / 2, () => q.j.lathe(0, y, 0, [[0, 0], [.02, .005], [.05, .06], [.055, .1], [.05, .14], [.02, .195], [0, .2]], i % 3 ? [.5, .3, .08] : [.58, .42, .17], PLAIN, 10)); } }, {cell: show, high: 1.9});
      let i = 0; for (let a = u0 + 1.5; a < u1 - .8; a += 2.6) for (let b = 1.6; b < B - .8; b += 2.1) q.put(a - .75, a + .75, b - .33, b + .33, () => showcase(q, i++, 1.4), {high: 1.2}); photos(q, show, 1, 5, 1.6); photos(q, show, 2, 3, 1.6); photos(q, show, 0, 2, 1.6); if (show !== hall) q.lamp((u0 + u1) / 2, H - .6, B / 2);
    }};
}

// ---- churches ----
// The nave, a narrower chancel behind an opening, one step up.
function church(h, {left, right, nave, chancel, narrow, high, arch = 0, vault = 0, skin, ground, above, up = .16, glass, pane, furnish}) {
  const a0 = max(h.left, left), a1 = min(h.right, right), m = (a0 + a1) / 2, B = min(h.deep, nave + chancel), S = B - chancel, H = min(h.high + .6, high), whole = box(a0, a1, 0, B), n = min(narrow / 2, (a1 - a0) / 2 - .3), half = n - .15;
  return {room: [a0, a1, B, H], tall: 0, glass: glass?.({a0, a1, B, S, m}), pane, trim: skin[0].map(v => v * .7), cells: [{box: box(a0, a1, 0, S), skin, ground, above, high: H, vault, reach: whole}, {box: box(m - n, m + n, S, B), skin, ground, above, high: H, vault: vault * n / ((a1 - a0) / 2), reach: whole}],
    splits: [{axis: 'b', at: S, from: a0, to: a1, gaps: [[m, half, 0, arch || H - .35]]}, {axis: 'a', at: m - n, from: S, to: B}, {axis: 'a', at: m + n, from: S, to: B}],
    furnish(q) { q.j.box(m - n, m + n, 0, up, S - .15, B, ground[0], ground[1]); q.steps.push([S - .15, up]); q.lamps.push([m, H - .6, S + .9]); furnish(q, {a0, a1, B, S, m, n, H, up}); }};
}
const CHURCHES = {
  // Witkiewicz's chapel: red-brown logs, five rows of pews on each side, a carved altar like the fronts of two cottages.
  'Kaplica pw. Najświętszego Serca Jezusa w Jaszczurówce': h => church(h, {left: -3.3, right: 3.3, nave: 8.2, chancel: 3.4, narrow: 4.2, high: 4.2, vault: 1.6, skin: [RUST, LOGS], ground: [GREY, BOARDS], above: [[.2, .1, .05], BOARDS],
    glass: ({a0, a1}) => [[2, 3.2, 1.9], [2, 6, 1.9], [3, 3.2, 1.9], [3, 6, 1.9]], pane: [.42, .6],
    furnish(q, {a0, a1, B, S, m, n, H, up}) {
      const {j} = q, carved = [.36, .19, .09];
      for (const b of [1.6, 3.6, 5.6, 7.4]) { j.box(a0, a1, H - .12, H + .1, b - .1, b + .1, DARK, BOARDS); for (const e of [-1, 1]) j.rod([m + e * (a1 - m) * .62, H + .1, b], [m, H + 1.35, b], .1, DARK, BOARDS); }
      pews(q, m, a0, a1, 2.3, 5, {rosettes: true, tone: [.24, .12, .06]}); q.along(0, 1.3, .35, () => q.bench(1.2, OAK), {from: 0, high: .45});
      for (const e of [-1, 1]) {
        const a = m + e * (n - .15); j.box(a - .13, a + .13, 0, H - .35, S - .22, S + .02, carved, BOARDS); for (let y = .5; y < H - .7; y += .32) for (const s of [-1, 1]) j.rod([a, y, S - .235], [a + s * .1, y + .16, S - .235], .05, [.55, .36, .16], PLAIN, .015);
        // Side altars with a figure each.
        const s = m + e * ((a1 - m + n) / 2 + .05); q.put(s - .5, s + .5, S - .75, S - .1, () => { j.box(-.45, .45, 0, .95, -.25, .3, carved, BOARDS); j.box(-.45, .45, .95, 2.1, .22, .3, carved, BOARDS); saint(q, 0, .95, 0, .85, e < 0 ? [.1, .16, .38] : [.35, .25, .14]); for (const s of [-1, 1]) j.rod([s * .55, 2.05, 0], [0, 2.6, 0], .5, [.2, .11, .055], BOARDS, .05); }, {high: 1.2, margin: -.1});
      }
      q.along(1, 2.6, 1.1, () => {
        altar(q, 1.9, [carved, BOARDS]);
        // Two gables under shingles, the tabernacle between them, the Sacred Heart above.
        j.turned(0, -.36, 0, () => { for (const e of [-1, 1]) { j.box(e * .78 - .42, e * .78 + .42, 1, 2.1, -.1, .06, carved, BOARDS); saint(q, e * .78, 1.12, .14, .75, e < 0 ? [.36, .1, .08] : [.12, .22, .14]); for (const s of [-1, 1]) j.rod([e * .78 + s * .56, 2.02, .06], [e * .78, 2.6, .06], .42, [.2, .11, .055], BOARDS, .05); } j.box(-.26, .26, 1, 1.6, -.05, .2, BRASS, METAL); icon(q, .7, .95, 2.35, [.09, .2, .5]); });
      }, {cell: q.cells[1], high: 1.2});
      // The Virgin of Częstochowa with the Polish eagle on the right, of Ostra Brama with the Pogoń on the left.
      q.hang(3, .9, .5, () => stained(q, .75, 1.5, 1.95, [.5, .06, .05]), q.cells[1]); q.hang(2, .9, .5, () => stained(q, .75, 1.5, 1.95, [.12, .22, .55]), q.cells[1]);
      for (const k of [2, 3]) for (const u of [.12, .5, .9]) q.hang(k, .4, u, () => q.frame(.28, .36, 1.7, TILES, .2 + u * .3, DARK), q.cells[0]);
      chandelier(q, m, 5, {y: 2.75, r: .7, n: 8, wood: true, tone: [.26, .13, .065], high: H + 1.4});
    }}),
  // Pale logs under a steep vault, the beam with the Crucified, walls covered with rosaries.
  'Kaplica pw. Matki Boskiej Królowej Tatr': h => church(h, {left: -3.6, right: 4, nave: 9, chancel: 3.8, narrow: 5, high: 3.1, vault: 2.6, arch: 3.1, skin: [[.52, .38, .2], LOGS], ground: [[.42, .29, .15], BOARDS], above: [[.5, .36, .19], BOARDS],
    glass: ({}) => [[2, 3, 1.6], [2, 6.4, 1.6], [3, 3, 1.6], [3, 6.4, 1.6]], pane: [.45, .6],
    furnish(q, {a0, a1, B, S, m, n, H, up}) {
      const {j} = q, brown = [.13, .075, .04];
      j.box(a0, a1, H - .28, H, S - .25, S + .02, [.4, .27, .13], BOARDS); for (let a = a0 + .3; a < a1; a += .35) j.box(a - .05, a + .05, H - .2, H - .08, S - .27, S - .25, brown, BOARDS);
      cross(q, m, H, S - .12, 1.35, true); for (const e of [-1, 1]) saint(q, m + e * .85, H, S - .12, .8, [.06, .05, .05]);
      pews(q, m, m - 2.3, m + 2.3, 1.9, 7, {step: .92, tone: [.38, .25, .12]}); for (const k of [2, 3]) q.along(k, 4.5, .4, () => settle(q, 4.5, [.38, .25, .12], .95), {high: .5});
      q.along(1, 2.2, .7, () => { for (const e of [-1, 1]) j.lathe(e * .75, .2, 0, [[.12, 0], [.08, .1], [.075, 1.8], [.12, 1.9]], brown, BOARDS, 12); j.box(-1, 1, 0, .95, -.3, .3, brown, BOARDS); j.box(-1, 1, 2.1, 2.35, -.25, .2, brown, BOARDS); for (const s of [-1, 1]) j.rod([s * .95, 2.35, 0], [0, 2.95, 0], .3, brown, BOARDS, .08); j.box(-.6, .6, .95, 2.1, -.3, -.22, [.5, .38, .13], METAL); saint(q, 0, 1.25, 0, .62, [.6, .56, .5]); j.lathe(0, 1.88, 0, [[.06, 0], [.08, .06]], BRASS, METAL, 8); }, {cell: q.cells[1], high: 2.4});
      const firs = w => { for (let i = 0; i < 3; i++) { const x = (i - 1) * w * .32; for (const [y, r] of [[.15, .17], [.35, .13], [.55, .09]]) for (const s of [-1, 1]) j.rod([x + s * r, y, .37], [x, y + .25, .37], .08, [.4, .27, .13], BOARDS, .02); } };
      q.put(m - .8, m + .8, S + 1, S + 1.7, () => { j.box(-.75, .75, .16, .95, -.3, .3, PALE, BOARDS); j.box(-.85, .85, .95, 1.02, -.36, .36, WHITE, CLOTH); j.turned(0, .02, PI, () => firs(1.4)); q.candle(-.6, 1.02, 0); q.candle(.6, 1.02, 0); }, {high: 1}); q.put(m - n + .3, m - n + .8, S + .5, S + .95, () => { j.box(-.2, .2, .16, 1.15, -.15, .15, PALE, BOARDS); j.box(-.27, .27, 1.15, 1.2, -.2, .2, OAK, BOARDS); }, {high: 1.2});
      // Votive offerings.
      for (const [cell, k] of [[q.cells[0], 2], [q.cells[0], 3], [q.cells[1], 3]]) for (const u of [.05, .28, .5, .75, .97]) q.hang(k, .75, u, () => { j.box(-.33, .33, 1.35, 1.95, -.02, .03, DARK, BOARDS); j.box(-.29, .29, 1.39, 1.91, .03, .035, [.3, .04, .05], CLOTH); for (let i = 0; i < 14; i++) j.box(-.25 + i % 5 * .11, -.2 + i % 5 * .11, 1.43 + floor(i / 5) * .16, 1.51 + floor(i / 5) * .16, .035, .045, i % 3 ? BRASS : [.5, .5, .5], METAL); }, cell);
      for (let i = 0; i < 26; i++) { const e = i % 2 ? -1 : 1, b = S + .3 + (i >> 1) * .24; if (b < B - .5) j.rod([m + e * (n - .1), 2.5 - .1 * (i % 3), b], [m + e * (n - .1), 1.9 - .1 * (i % 5), b + .05], .014, [[.4, .05, .05], [.5, .45, .36], [.08, .12, .3]][i % 3]); }
      chandelier(q, m, 4, {y: 2.7, r: .5, n: 6, wood: true, tone: [.38, .25, .12], high: H + 2.3});
    }}),
  // The first church of Zakopane: a low ceiling of boards, pale walls, two side altars set at an angle, the icon of Częstochowa.
  'Kościół pw. Matki Bożej Częstochowskiej': h => church(h, {left: -4.6, right: 3.6, nave: 12, chancel: 4.4, narrow: 5.2, high: 3.7, arch: 3.3, skin: [[.5, .4, .25], BOARDS], ground: [[.42, .39, .34], BOARDS], above: [[.47, .37, .22], BOARDS],
    glass: ({a0, a1, B, S}) => [[2, S - 2.6, 1.9], [3, S - 2.6, 1.9], [2, S - 7, 1.9], [3, S - 7, 1.9]], pane: [.45, .8],
    furnish(q, {a0, a1, B, S, m, n, H, up}) {
      const {j} = q, pale = [.58, .53, .43];
      j.box(m - n, m + n, H - .75, H - .5, S - .18, S + .1, [.36, .26, .14], BOARDS); cross(q, m, H - 1.95, S - .22, 1.15, true);
      pews(q, m, a0, a1, 2.6, 7, {tone: [.5, .39, .23], half: .75});
      for (const e of [-1, 1]) q.put(m + e * (n + .45) - .75, m + e * (n + .45) + .75, S - 1.5, S - .2, () => j.turned(0, .1, PI - e * .45, () => { j.box(-.65, .65, 0, .95, -.25, .3, [.035, .03, .03], CLOTH); for (let i = 0; i < 9; i++) j.lathe(-.5 + i * .125, .25 + .3 * (i % 2), .305, [[0, 0], [.04, .02], [0, .05]], [[.5, .06, .08], [.55, .45, .1], [.1, .3, .12]][i % 3], PLAIN, 6); j.box(-.7, .7, .95, 1, -.3, .33, WHITE, CLOTH); for (const s of [-1, 1]) { j.lathe(s * .55, 1, -.1, [[.09, 0], [.06, .08], [.055, 1.25], [.1, 1.35]], pale, PLAIN, 12); saint(q, s * .5, 2.5, -.1, .42, WHITE); } j.box(-.75, .75, 2.33, 2.5, -.25, .08, pale, PLAIN); j.box(-.45, .45, 1.05, 2.3, -.25, -.2, [.12, .17, .3], PLAIN); saint(q, 0, 1.08, -.08, 1.05, e < 0 ? [.5, .4, .14] : [.2, .12, .07]); }), {high: 1.4, margin: -.2});
      q.along(1, 2.6, 1, () => { altar(q, 2.1, [pale, PLAIN]); for (const s of [-1, 1]) j.lathe(s * .85, 1, -.3, [[.1, 0], [.07, .08], [.065, 1.3], [.11, 1.4]], pale, PLAIN, 12); j.box(-1.1, 1.1, 2.4, 2.6, -.45, -.12, pale, PLAIN); for (const s of [-1, 1]) j.rod([s * .9, 2.6, -.3], [0, 3.1, -.3], .3, pale, PLAIN, .06); j.turned(0, -.42, 0, () => icon(q, .7, .95, 1.75, [.38, .27, .07])); }, {cell: q.cells[1], high: 1.2});
      // The pulpit on the left wall.
      q.put(a0 + .05, a0 + 1.05, S - 4.9, S - 3.9, () => { j.lathe(0, 1.2, 0, [[.12, -.5], [.42, 0], [.45, 1], [.4, 1], [.38, .1], [0, .08]], pale, BOARDS, 8); j.box(-.06, .06, 0, .8, -.06, .06, pale, BOARDS); }, {high: 2.2, margin: -.2});
      chandelier(q, m, S - 4, {y: 2.75, r: .55, n: 8, wood: true, tone: [.45, .34, .19]});
      for (const k of [2, 3]) for (const u of [.1, .3, .5]) q.hang(k, .5, u, () => q.frame(.34, .44, 1.75, PICTURE, u, OAK), q.cells[0]);
    }})
};

// The layout for house p that the map calls `place`, in the space h that it offers; null where a made-up room will do.
export function layoutOf(place, p, h) {
  const known = place && (HUTS[place.n] || MUSEUMS[place.n] || CHURCHES[place.n]);
  if (known) return known(h);
  if (place?.k === 'museum') return museum(h, place.n);
  // A log house with its door in the long side is a highland cottage.
  if (p.type === 0 && p.wooden && p.door.side < 2 && h.left < -4 && h.right > 4 && h.deep > 3.8 && h.high > 2.2) return cottage(h, {left: 2.6 + p.seed * 2.2, right: 2.8 + p.seed * 1.6});
  return null;
}
