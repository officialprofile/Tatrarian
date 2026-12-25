// Boards, stones and turned wood: the geometry that the rooms and their furniture are made of.
import * as T from 'three';

const {sin, cos, PI, max, hypot, abs} = Math;
// What a surface is made of, for the shader.
export const PLAIN = 0, BOARDS = 1, PLASTER = 2, FLAGS = 3, CLOTH = 4, GLOW = 5, LOGS = 6, METAL = 7, TILES = 8, MAP = 9, PICTURE = 10, STRAW = 11, RUG = 12, HERRING = 13, CHECK = 14, ROUGH = 15, STAINED = 16;
export const PINE = [.42, .27, .13], OAK = [.2, .11, .055], DARK = [.095, .055, .032], WHITE = [.66, .63, .57], IRON = [.055, .056, .06], STEEL = [.3, .31, .32], CLAY = [.32, .14, .07], LINEN = [.6, .56, .48], RED = [.36, .045, .035], GREEN = [.06, .13, .08], BRASS = [.42, .28, .09], STONE = [.24, .23, .215];

// Builds in the metres of the room; `turned` moves and turns what is built inside it.
export class Joiner {
  position = []; normal = []; spot = []; tint = []; grid = []; shade = {position: [], spot: [], tint: [], grid: [], normal: []}; frame = [0, 0, 0, 1, 0];
  constructor(map) { this.map = map; }
  at(a, y, b) { const [da, dy, db, c, s] = this.frame; return [da + a * c + b * s, dy + y, db + b * c - a * s]; }
  turned(a, b, turn, build, y = 0) { const was = this.frame, [A, Y, B] = this.at(a, y, b); this.frame = [A, Y, B, was[3] * cos(turn) - was[4] * sin(turn), was[4] * cos(turn) + was[3] * sin(turn)]; build(); this.frame = was; }
  point(to, p, n, uv, tint) { to.position.push(...this.map(p)); to.spot.push(...p); to.normal.push(...n); to.tint.push(...tint); to.grid.push(...uv); }
  // Four corners in order; `out` is a point behind the face.
  face(points, out, colour, kind = PLAIN, uv) {
    const P = points.map(p => this.at(...p)), o = this.at(...out), u = P[1].map((v, i) => v - P[0][i]), v = P[3].map((w, i) => w - P[0][i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n) || 1;
    n = n.map(q => q / l);
    if ((P[0][0] - o[0]) * n[0] + (P[0][1] - o[1]) * n[1] + (P[0][2] - o[2]) * n[2] < 0) n = n.map(q => -q);
    // The grain runs along the longer edge.
    const lu = hypot(...u), lv = hypot(...v), U = uv || (lu >= lv ? [[0, 0], [lu, 0], [lu, lv], [0, lv]] : [[0, 0], [0, lu], [lv, lu], [lv, 0]]), o1 = uv ? 0 : (P[0][0] * 7.3 + P[0][2] * 3.1) % 5;
    for (const k of [0, 1, 2, 0, 2, 3]) this.point(this, P[k], n, [U[k][0] + o1, U[k][1] + o1 * .17], [...colour, kind]);
  }
  box(a0, a1, y0, y1, b0, b1, colour, kind) {
    const m = [(a0 + a1) / 2, (y0 + y1) / 2, (b0 + b1) / 2], f = (...p) => this.face(p, m, colour, kind);
    f([a0, y0, b0], [a1, y0, b0], [a1, y1, b0], [a0, y1, b0]); f([a0, y0, b1], [a1, y0, b1], [a1, y1, b1], [a0, y1, b1]);
    f([a0, y0, b0], [a0, y0, b1], [a0, y1, b1], [a0, y1, b0]); f([a1, y0, b0], [a1, y0, b1], [a1, y1, b1], [a1, y1, b0]);
    f([a0, y1, b0], [a1, y1, b0], [a1, y1, b1], [a0, y1, b1]); if (y0 > .02) f([a0, y0, b0], [a1, y0, b0], [a1, y0, b1], [a0, y0, b1]);
  }
  // A lath from p to q.
  rod(p, q, wide, colour, kind, tall = wide) {
    const f = new T.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), r = new T.Vector3(f.z, 0, -f.x);
    if (r.lengthSq() < 1e-6) r.set(1, 0, 0); else r.normalize();
    const u = new T.Vector3().crossVectors(f, r).multiplyScalar(tall / 2), m = p.map((v, i) => (v + q[i]) / 2); r.multiplyScalar(wide / 2);
    const c = (o, s, t) => [o[0] + r.x * s + u.x * t, o[1] + r.y * s + u.y * t, o[2] + r.z * s + u.z * t], R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [s, t] = R[i], [v, w] = R[(i + 1) % 4]; this.face([c(p, s, t), c(q, s, t), c(q, v, w), c(p, v, w)], m, colour, kind); }
    for (const e of [p, q]) this.face(R.map(([s, t]) => c(e, s, t)), m, colour, kind);
  }
  // A body turned on a lathe: rings of [radius, height], outside upwards and then, if it is hollow, inside downwards.
  lathe(a, y, b, rings, colour, kind = PLAIN, sides = 12) {
    const at = (r, h, k) => [a + r * cos(k / sides * PI * 2), y + h, b + r * sin(k / sides * PI * 2)];
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      const [r0, h0] = rings[i - 1], [r1, h1] = rings[i], round = max(r0, r1) * PI * 2, l = hypot(r1 - r0, h1 - h0) || 1, rm = (r0 + r1) / 2 - (h1 - h0) / l * .05, t = (k + .5) / sides * PI * 2;
      this.face([at(r0, h0, k), at(r0, h0, k + 1), at(r1, h1, k + 1), at(r1, h1, k)], [a + rm * cos(t), y + (h0 + h1) / 2 + (r1 - r0) / l * .05, b + rm * sin(t)], colour, kind, [[k / sides * round, h0], [(k + 1) / sides * round, h0], [(k + 1) / sides * round, h1 + abs(r1 - r0)], [k / sides * round, h1 + abs(r1 - r0)]]);
    }
  }
  // A shadow on the floor, fading over `soft` metres.
  shadow(a0, a1, b0, b1, soft = .25) {
    a0 -= soft * .5; a1 += soft * .5; b0 -= soft * .5; b1 += soft * .5;
    const w = a1 - a0, l = b1 - b0, P = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
    for (const k of [0, 1, 2, 0, 2, 3]) this.point(this.shade, this.at(P[k][0], .006, P[k][1]), [0, 1, 0], [P[k][0] - (a0 + a1) / 2, P[k][1] - (b0 + b1) / 2], [soft, soft, w, l]);
  }
}
export const geometry = o => { const g = new T.BufferGeometry(); for (const [name, n] of [['position', 3], ['normal', 3], ['spot', 3], ['tint', 4], ['grid', 2]]) g.setAttribute(name, new T.Float32BufferAttribute(o[name], n)); return g; };

