// Birds: a sculpted body and wings made of single, overlapping feathers.
import * as T from 'three';
import {sculpting, finish, embody, bead} from './creature.js';
import {horn} from './quadruped.js';
import {LIGHT, AIR} from './shading.js';
import {caster, OTHERS} from './shadows.js';

const {sin, cos, PI, max, min, abs, hypot} = Math, lerp = T.MathUtils.lerp, smooth = T.MathUtils.smoothstep;

// All sizes in metres; the falcon has long pointed wings, the eagle broad ones with fingers.
export const BIRDS = {
  falcon: {arm: .165, hand: .075, primary: [.12, .135, .15, .17, .19, .212, .235, .252, .262, .245], secondary: .115, width: .034, tail: .165, body: 1, hooked: 1, legs: 1.15,
    back: '#4d5a68', dark: '#22272e', pale: '#f0e6d2', bar: '#7d7264', hood: '#23272e', cere: '#e3b23a', bars: 1},
  eagle: {arm: .42, hand: .17, primary: [.34, .37, .4, .43, .46, .49, .5, .5, .47, .41], secondary: .34, width: .085, tail: .34, body: 2.1, fingers: 1, hooked: 1.15, legs: 1.3, flat: .86, iris: '#a8752a', nape: '#96744a',
    back: '#4a3120', dark: '#24170f', pale: '#5b4029', bar: '#33231a', hood: '#3d281a', cere: '#cf9f30', bars: .35},
  raven: {arm: .23, hand: .1, primary: [.19, .2, .22, .24, .27, .29, .3, .29, .27, .22], secondary: .18, width: .048, tail: .24, body: 1.35, fingers: .6,
    back: '#14151a', dark: '#0b0b0e', pale: '#17181d', bar: '#101014', hood: '#121318', cere: '#15161a', bars: 0, beak: 1.7},
  // Small birds of the forest and of the rocks.
  nutcracker: {arm: .1, hand: .045, primary: [.085, .09, .1, .11, .12, .128, .132, .13, .12, .1], secondary: .085, width: .024, tail: .115, body: .62, fingers: .4,
    back: '#4a3326', dark: '#15110f', pale: '#4a3326', bar: '#2a1e17', hood: '#33231a', cere: '#1a1513', bars: 0, beak: 1.8, spots: '#e8ded0'},
  accentor: {arm: .06, hand: .028, primary: [.05, .055, .06, .066, .072, .076, .078, .076, .07, .06], secondary: .05, width: .015, tail: .068, body: .36,
    back: '#6d6a68', dark: '#3a3029', pale: '#8f7f78', bar: '#8a4a30', hood: '#85868a', cere: '#c9a43c', bars: .3, beak: .8, flanks: '#8a4a30'},
  wallcreeper: {arm: .062, hand: .032, primary: [.055, .062, .07, .076, .08, .083, .084, .08, .07, .056], secondary: .056, width: .019, tail: .05, body: .34,
    back: '#8d9197', dark: '#1d1c20', pale: '#6f737a', bar: '#40434a', hood: '#7c8087', cere: '#1a1a1c', bars: 0, beak: 2.6, cover: '#b01f3a'},
  // mark: patches of the plumage of the body, from the part, the place and the way it faces; wing: 1 a pale bar, 2 pale spots; train: colour of the tail; cock: how far it is lifted, fan: how wide it is spread on the ground.
  dunnock: {...small(.31, .058, .06), back: '#6a4a32', dark: '#33241a', pale: '#74787e', bar: '#4a3524', hood: '#6d727a', cere: '#a8764c', bars: 0, beak: .8, mark: (t, x, y, z) => t === 'back' && sin(x * 420) > .4 && '#33241a'},
  ouzel: {...small(.5, .1, .105), back: '#1d1a18', dark: '#141211', pale: '#231f1c', bar: '#3a3430', hood: '#1b1816', cere: '#c9a23c', bars: .2, beak: 1.05, wing: 1, stripe: '#6d675f', mark: (t, x, y, z, n) => t !== 'head' && t !== 'back' && z > .058 + abs(x) * .5 && z < .098 && y < .012 && n[2] > -.1 && '#ece6da'},
  pipit: {...small(.34, .07, .065), back: '#7a6a56', dark: '#4a3e32', pale: '#e0d2bd', bar: '#a89680', hood: '#7d7468', cere: '#3a2a20', bars: 0, beak: .9, legs: 1.15, mark: (t, x, y, z) => brow(t, x, y, z) ? '#e6dcc8' : t === 'neck' && y < .012 && '#e2c9b0'},
  redstart: {...small(.31, .06, .062), back: '#3c3f45', dark: '#26272b', pale: '#4b4e54', bar: '#33353a', hood: '#24262a', cere: '#1c1c1e', bars: 0, beak: .85, legs: 1.15, wing: 1, stripe: '#c9c7c0', train: '#b4532a', mark: (t, x, y, z) => z < -.1 ? '#b4532a' : t !== 'back' && y < .018 && z > .05 && '#191a1d'},
  wren: {...small(.21, .034, .036), back: '#6f4a2c', dark: '#3f2817', pale: '#a5835d', bar: '#5b3d25', hood: '#6a472b', cere: '#a57a55', bars: .8, beak: 1.05, cock: 1.35, legs: 1.1, mark: (t, x, y, z) => brow(t, x, y, z) ? '#cdb491' : t === 'back' && sin(z * 480) > .5 && '#4c301c'},
  tit: {...small(.24, .046, .045), back: '#66717c', dark: '#3f464e', pale: '#d9c7ac', bar: '#8e8a82', hood: '#101114', cere: '#3c4148', bars: 0, beak: .6, wing: 1, stripe: '#f0eee8', mark: (t, x, y, z) => cap(t, x, y, z, '#101114', '#f3f1ea') || t === 'neck' && y > .02 && abs(x) < .013 && '#f3f1ea'},
  crested: {...small(.25, .046, .048), back: '#7d6750', dark: '#4f4436', pale: '#dccbb0', bar: '#94836c', hood: '#ded8cc', cere: '#3f444a', bars: 0, beak: .6, crest: ['#2a2724', '#d9d3c6'],
    mark: (t, x, y, z) => t === 'neck' ? (y < .012 || z < .115) && '#17171a' : t === 'head' && (y < .004 && z > .15 || abs(y - .012 - (.17 - z) * .3) < .004 && z < .178 && abs(x) > .02 ? '#17171a' : y > .042 && sin(x * 700) * sin(z * 620) > 0 && '#2a2724')},
  goldcrest: {...small(.2, .038, .036), back: '#76803f', dark: '#3c4027', pale: '#c9c3a4', bar: '#8a8660', hood: '#8a8f68', cere: '#6e5a44', bars: 0, beak: .6, wing: 1, stripe: '#ece8d2', mark: (t, x, y) => t === 'head' && y > .038 && (abs(x) < .0085 ? '#f4bf1c' : abs(x) < .016 && '#17170f')},
  robin: {...small(.31, .056, .056), back: '#6c5a40', dark: '#42382a', pale: '#d8cfbf', bar: '#94866e', hood: '#6c5a40', cere: '#7a5a48', bars: 0, beak: .8, legs: 1.25, mark: (t, x, y, z) => (t === 'head' ? z > .168 + abs(x) * .1 || y < .012 && z > .15 : z > .045 && y < .008) && '#d0622a'},
  thrush: {...small(.44, .092, .08), back: '#7a5c3c', dark: '#4a3724', pale: '#efe4cc', bar: '#b09468', hood: '#75593b', cere: '#c0a084', bars: 0, beak: .95, legs: 1.15, mark: (t, x, y, z) => t !== 'back' && y < (t === 'head' ? .006 : .012) && (sin(x * 300 + z * 160) * sin(z * 330 + y * 90) > .45 && t !== 'head' ? '#3a2a1c' : z > .05 && '#ecd4a6')},
  chaffinch: {...small(.31, .068, .066), back: '#7a4c34', dark: '#221f1e', pale: '#c47e66', bar: '#4a3f38', hood: '#5f7f9a', cere: '#8a9099', bars: 0, beak: .95, wing: 1, stripe: '#f2efe8', mark: (t, x, y, z) => t === 'head' && y < .02 && z > .155 ? '#c27458' : z < -.08 && y > 0 && '#7d8a4c'},
  cuckoo: {...small(.6, .16, .175), arm: .085, back: '#6d7580', dark: '#333940', pale: '#ece9e2', bar: '#4a4e54', hood: '#838b95', cere: '#d8ac2c', iris: '#d89a1c', bars: 1.4, beak: 1, mark: (t, x, y, z) => t === 'chest' && z < .055 && sin(z * 560) > .35 ? '#4a4e54' : t !== 'back' && z > .05 && '#8b939d'},
  dipper: {...small(.42, .058, .046), back: '#3a2f28', dark: '#241d18', pale: '#3c2c22', bar: '#2c221c', hood: '#4a3226', cere: '#4a4642', bars: 0, beak: .95, cock: .35, legs: 1.25, mark: (t, x, y, z) => t !== 'back' && y < (t === 'head' ? .006 : .012) && z > .035 && '#f4f1ea'},
  woodpecker: {...small(.45, .095, .085), back: '#16161a', dark: '#101013', pale: '#e6dcc8', bar: '#a89a84', hood: '#f0ebe0', cere: '#5a5d62', bars: .3, beak: 1.6, wing: 2, stripe: '#f2eee4', legs: .8,
    mark: (t, x, y, z, n) => t === 'head' ? (z < .148 && y > .026 ? '#c22a20' : y > .037 || y < .006 && y > -.004 && abs(x) > .01 ? '#141417' : 0) : t === 'neck' ? n[1] > .5 && '#141417' : z < -.06 && t !== 'back' && y < 0 ? '#c4342a' : 0},
  threetoed: {...small(.44, .092, .08), back: '#1b1b1e', dark: '#121214', pale: '#dcd6ca', bar: '#4a4844', hood: '#1a1a1d', cere: '#5a5d62', bars: 1.2, beak: 1.6, wing: 2, stripe: '#d8d4ca', legs: .8,
    mark: (t, x, y, z, n) => t === 'head' ? (y > .04 && z > .152 ? '#dcb02c' : abs(y - .034 + (z - .15) * .2) < .0035 && z < .17 || y < .012 && y > .004 ? '#e6e1d6' : y < -.004 && '#e6e1d6') : t === 'back' && abs(x) < .018 && n[1] > .4 ? (sin(z * 420) > -.2 ? '#e2ddd2' : '#2a292a') : t === 'chest' && abs(x) > .022 && sin(z * 480) > .2 && '#33312f'},
  // Owls: a broad round head with both eyes in front.
  owl: {...small(1.02, .17, .15), arm: .2, hand: .085, owl: 1, back: '#6b4a30', dark: '#3a281a', pale: '#c2a47e', bar: '#5e432c', hood: '#7a583a', disc: '#b39472', rim: '#4a321f', iris: '#0c0806', cere: '#cbb489', bars: .9, legs: .75, wing: 2, stripe: '#dccbb0', mark: (t, x, y, z) => t !== 'head' && sin(x * 190) > .55 && sin(z * 60 + y * 200) > -.7 && '#4a3320'},
  tengmalm: {...small(.68, .1, .1), arm: .115, hand: .05, owl: 1.12, back: '#5e4a38', dark: '#3a2d22', pale: '#dcd2c0', bar: '#8a745c', hood: '#6a5542', disc: '#e6dfd0', rim: '#2a2019', iris: '#e8bf1e', cere: '#d8cfb8', bars: .9, legs: .75, wing: 2, stripe: '#e8e0d0', mark: (t, x, y, z) => t !== 'back' && t !== 'head' && sin(x * 210 + z * 40) * sin(y * 190 + z * 80) > .3 ? '#7d654c' : t === 'head' && y > .045 && sin(x * 480) * sin(z * 420 + y * 300) > .4 && '#e8e0d0'},
  pygmy: {...small(.47, .066, .072), arm: .075, hand: .034, owl: .86, back: '#5d4c3e', dark: '#38302a', pale: '#e4dccc', bar: '#6b5848', hood: '#66564a', disc: '#a5988a', rim: '#75665a', iris: '#ecc92a', cere: '#d8c070', bars: 1, legs: .7, wing: 2, stripe: '#e0d8c8', mark: (t, x, y, z) => t !== 'back' && t !== 'head' && sin(x * 330) > .45 && y < .02 ? '#5e4c3c' : t === 'head' && y > .04 && sin(x * 420) * sin(z * 460) > .35 && '#d8d0c2'},
  // Cocks of the big forest fowl, with the tail up.
  capercaillie: {...small(2.45, .3, .33), arm: .32, hand: .11, width: .085, hooked: .95, legs: 1.05, back: '#33302e', dark: '#17181a', pale: '#1d1f22', bar: '#33353a', hood: '#22252a', cere: '#d9d0b4', bars: .2, wing: 0, cover: '#4a3322', train: '#15161a', cock: 1.5, fan: 1, brow: '#c62a1e', beard: '#15171a',
    mark: (t, x, y, z) => t === 'chest' && z > .045 ? '#17483e' : t === 'neck' && y < .004 && '#1a2a2c'},
  grouse: {...small(1.45, .2, .19), arm: .2, hand: .08, width: .055, legs: 1, back: '#15171f', dark: '#0e0f13', pale: '#14161d', bar: '#1d2029', hood: '#141a2c', cere: '#24262b', bars: 0, beak: .75, wing: 1, stripe: '#f2f0ea', train: '#101116', cock: 1.45, fan: .9, lyre: 1, under: '#f7f5ef', brow: '#d4281e', mark: (t, x, y, z) => (t === 'neck' || t === 'chest' && z > .05) && '#142146'}
};
// Proportions of a perching bird from its size: k of the body, longest feather of the hand, tail.
function small(k, hand, tail) {
  return {arm: hand * .8, hand: hand * .38, primary: [.68, .72, .78, .85, .92, .98, 1, .97, .89, .76].map(v => v * hand), secondary: hand * .66, width: hand * .2, tail, body: k};
}
const brow = (tag, x, y, z) => tag === 'head' && abs(y - .0415 - (.17 - z) * .06) < .0035 && z < .182 && abs(x) > .014;
// The black cap and bib of a tit with white cheeks.
const cap = (tag, x, y, z, black, white) => tag === 'head' ? (y < .03 && y > .004 && abs(x) > .012 && z < .182 ? white : black) : tag === 'neck' && (y > .002 && y < .022 && abs(x) > .02 ? white : (y < .004 || y > .02) && black);

function* bodyShape(b) {
  const k = b.body, bones = [{name: 'body', parent: null, at: [0, 0, 0]}, {name: 'neck', parent: 'body', at: [0, .012 * k, .1 * k]}, {name: 'head', parent: 'neck', at: [0, .022 * k, .15 * k]}];
  const P = (bone, tag, a, c, r, s) => ({bone, tag, a: a.map(v => v * k), b: c?.map(v => v * k), r: r.map(v => v * k), s});
  const parts = [
    P('body', 'back', [0, .004, .06], [0, 0, -.07], [.05, .036], [1, .92, 1]), P('body', 'back', [0, 0, -.06], [0, .002, -.155], [.036, .013], [1.05, .8, 1]),
    P('body', 'chest', [0, -.012, .075], [0, -.012, .01], [.045, .04], [1, 1, 1]),
    ...b.owl ? [P('neck', 'neck', [0, .008, .09], [0, .022, .13], [.05, .05]), P('head', 'head', [0, .03, .15], [0, .029, .163], [.05 * b.owl, .046 * b.owl], [1.1, .98, .92])]
      : [P('neck', 'neck', [0, .006, .095], [0, .018, .145], [.041, .034]), P('head', 'head', [0, .024, .158], [0, .022, b.hooked ? .186 : .178], [.0335, .027], [.92, b.flat || .95, 1])]
  ];
  return {bones, parts, ...yield* sculpting({bones, parts, cell: .0052 * k, blend: .011 * k, paint(p, n, tag) {
    const [x, y, z] = p.map(v => v / k);
    if (b.owl && tag === 'head' && n[2] > .1) {
      // The two halves of the face, with a dark rim and white brows between the eyes.
      const r = hypot((abs(x) - .021 * b.owl) * 1.02, y - .03) / b.owl;
      if (r < .036) return [r > .0305 ? b.rim : abs(x) < .0075 && y > .024 ? '#efe8d8' : sin(r * 1500) > .6 ? '#' + new T.Color(b.disc).multiplyScalar(.72).getHexString() : b.disc, .25];
    }
    const own = b.mark?.(tag, x, y, z, n);
    if (own) return [own, tag === 'head' ? .35 : .6];
    if (b.spots && tag !== 'head' && Math.sin(x * 330 + z * 90) * Math.sin(z * 260 - y * 120) * Math.sin(y * 300 + x * 80) > .25) return [b.spots, .5];
    if (b.flanks && tag === 'chest' && abs(x) > .024) return [b.flanks, .6];
    // Golden feathers over the crown and the nape of an eagle.
    if (b.nape && (tag === 'neck' || tag === 'head')) {
      const t = smooth(n[1] + (.16 - z) * 7 + sin(x * 400 + z * 300) * .15, .1, .8) * smooth(z, .07, .1);
      return ['#' + new T.Color(b.hood).lerp(new T.Color(b.nape), t).getHexString(), .75];
    }
    if (tag === 'head') {
      // Dark hood with a moustache, white cheeks and throat.
      const moustache = z > .166 && z < .181 && y > -.004 && abs(x) > .012, cheek = b.bars === 1 && y < .024 && !moustache && (y < .012 || z < .168);
      return [cheek ? b.pale : b.hood, .35];
    }
    if (tag === 'neck') return [b.bars === 1 && y < .012 ? b.pale : b.hood, .7];
    if (n[1] > .05 && y > -.006) return [b.back, .6];
    // Fine bars across the breast.
    return [b.bars === 1 && z < .075 && sin(z * 620 + abs(x) * 160) > .55 ? b.bar : b.pale, .6];
  }})};
}

// One feather: root at the origin, tip along -z, unit length and width, slightly cupped.
function featherShape() {
  const p = [], uv = [], index = [], rows = 8;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, w = min(1, .45 + t * 3) * Math.sqrt(max(0, 1 - max(0, (t - .72) / .28) ** 2)) * .5;
    for (const [j, x] of [-1, -.12, 1].entries()) {
      p.push(x * w * (x < 0 ? .75 : 1.15), (abs(x) > .5 ? -.02 : .03) * (1 - t * .5) - t * t * .03, -t);
      uv.push(x, t);
      if (i && j) { const q = i * 3 + j; index.push(q - 4, q - 1, q - 3, q - 3, q - 1, q); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const shapes = new Map();
let feather;

export function* shapingBird(kind) {
  if (!shapes.has(kind)) shapes.set(kind, yield* bodyShape(BIRDS[kind]));
  return shapes.get(kind);
}

export function bird(kind, uniforms, {shadow = false} = {}) {
  const b = BIRDS[kind];
  const shape = finish(shapingBird(kind));
  feather ??= featherShape();
  const k = b.body, it = embody(shape, uniforms, {shells: 5, hair: .006 * k, density: 420 / k, shadow}), {joints: J, root} = it;
  const tilt = new T.Group();                                    // everything hangs on one tilting frame
  root.add(tilt);
  tilt.add(J.body);

  if (b.owl) {
    // Eyes that both look ahead, and a small bent beak between them.
    const o = b.owl, at = (y, z) => [0, y * k * o, z * k * o], beak = horn([at(.0, .052), at(-.004, .062), at(-.017, .061)], [.0068 * k * o, .001 * k], b.cere, uniforms);
    J.head.add(beak);
    for (const s of [1, -1]) {
      const eye = bead(uniforms, .0112 * k * o, b.iris), pupil = bead(uniforms, .0072 * k * o, '#050403');
      eye.position.set(s * .021 * k * o, .0085 * k * o, .0475 * k * o);
      pupil.position.set(s * .0218 * k * o, .0085 * k * o, .0535 * k * o);
      J.head.add(eye, pupil);
    }
  } else if (b.hooked) {
    // A deep beak bent down at the tip, with a wax-coloured root; the brow shades the eye.
    const h = b.hooked, at = (y, z) => [0, y * k, z * k], beak = horn([at(-.001, .044), at(.0005, .059), at(-.004, .059 + .012 * h), at(-.017 * h, .059 + .0145 * h)], [.0125 * k * h, .001 * k], '#23242a', uniforms), cere = bead(uniforms, .0125 * k * h, b.cere, [.8, .95, .9]);
    beak.scale.x = .72;
    cere.position.set(0, -.0008 * k, .0535 * k);
    J.head.add(beak, cere);
  } else {
    const long = .034 * k * (b.beak || 1), beak = bead(uniforms, 1, '#1c1d20'), g = beak.geometry = new T.ConeGeometry(.0105 * k, long, 9, 5).translate(0, long / 2, 0).rotateX(PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - max(0, p.getZ(i) / long) ** 2 * .008 * k);      // bent a little
    g.computeVertexNormals();
    beak.position.set(0, -.002 * k, .045 * k);
    J.head.add(beak);
  }
  for (const s of b.owl ? [] : [1, -1]) {
    const x = b.hooked ? .0262 : .0268, eye = bead(uniforms, .0074 * k, b.iris || '#0a0706');
    eye.position.set(s * x * k, .0085 * k, .0275 * k);
    if (b.hooked) {
      const ring = bead(uniforms, .0082 * k, b.iris ? '#1c130c' : b.cere), brow = bead(uniforms, .0115 * k, b.hood, [.55, .42, 1.25]);
      ring.position.set(s * (x - .0014) * k, .0082 * k, .0272 * k);
      brow.position.set(s * (x + .0005) * k, .0155 * k, .0285 * k);
      brow.rotation.set(.22, s * -.25, 0);
      J.head.add(ring, brow);
    }
    if (b.iris) { const pupil = bead(uniforms, .0046 * k, '#040302'); pupil.position.set(s * (x + .0032) * k, .0085 * k, .029 * k); J.head.add(pupil); }
    J.head.add(eye);
  }
  if (b.crest) for (const [at, tip, r, c] of [[-.004, -.046, .0145, 0], [.008, -.03, .0125, 1]]) J.head.add(horn([[0, .022, at + .012], [0, .046, at], [0, .066, at + tip * .55]].map(p => p.map(v => v * k)), [r * k, .001 * k], b.crest[c], uniforms));
  if (b.brow) for (const s of [1, -1]) { const red = bead(uniforms, .0085 * k, b.brow, [.4, .75, 1.35]); red.position.set(s * .025 * k, .0205 * k, .0265 * k); J.head.add(red); }
  if (b.beard) J.head.add(horn([[0, -.012, .034], [0, -.032, .03], [0, -.046, .018]].map(p => p.map(v => v * k)), [.0155 * k, .003 * k], b.beard, uniforms));
  const tall = b.legs || 1, legs = [1, -1].map(s => {
    const leg = new T.Group(), skin = new T.Color(b.cere).multiplyScalar(.62);
    const thigh = bead(uniforms, .017 * k, b.pale, [1, 1.7, 1]), shank = bead(uniforms, .0058 * k, skin, [1, 4.2, 1]);
    thigh.position.y = -.012 * k;
    shank.position.y = -.048 * k;
    leg.add(thigh, shank);
    for (const a of [-.5, 0, .5, PI]) {
      const toe = bead(uniforms, .0045 * k, skin, [1, .8, 4]);
      toe.position.set(sin(a) * .015 * k, -.071 * k, cos(a) * .015 * k);
      toe.rotation.y = a;
      leg.add(toe);
    }
    leg.position.set(s * .021 * k, -.03 * k, -.035 * k);
    leg.scale.setScalar(tall);
    J.body.add(leg);
    return leg;
  });

  // ---- feathers ----
  const items = [], wings = [1, -1].map(s => {
    const shoulder = new T.Object3D(), arm = new T.Object3D(), hand = new T.Object3D();
    shoulder.position.set(s * .03 * k, .024 * k, .062 * k);
    shoulder.add(arm);
    hand.position.set(s * b.arm, 0, 0);
    arm.add(hand);
    J.body.add(shoulder);
    const put = (parent, at, length, width, fan, folded, level, row, i) => {
      const o = new T.Object3D();
      parent.add(o);
      items.push({o, s, at, length, width, fan, folded, level, row, i, hand: folded < 1});
    };
    const n = 11, W = b.width;
    for (let i = 0; i < n; i++) put(arm, [(i + .3) / n * b.arm, 0, -.012 * k], b.secondary * (1 + .12 * (1 - i / n)), W * 1.25, .06 + .16 * i / n, 1.2, 0, 0, i);
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      put(hand, [t * b.hand, 0, -.006 * k * (1 - t)], b.primary[i], W * (b.fingers ? 1.05 - .25 * t : 1.05 - .35 * t), lerp(.2, 1.36, t ** .85), .04 + .03 * t, .0012 * k * (1 - t), 1, i);
    }
    // Three rows of coverts over the quills, and the leading edge.
    for (const [row, from, share, wide] of [[2, -.004, .56, 1.15], [3, .006, .36, 1], [4, .014, .22, .9]]) {
      for (let i = 0; i < 12; i++) put(arm, [(i + .2) / 12 * b.arm, .004 * k * (row - 1), from * k], b.secondary * share, W * wide, .1 + .14 * i / 12, 1.2, .003 * k * (row - 1), row, i);
      for (let i = 0; i < 8; i++) { const t = i / 7; put(hand, [t * b.hand * .95, .0035 * k * (row - 1), (from + .002) * k * (1 - t * .6)], b.primary[i] * share * .72, W * wide * .85, lerp(.22, 1.3, t), .05, .003 * k * (row - 1), row, i); }
    }
    return {s, shoulder, arm, hand};
  });
  const fan = new T.Object3D();
  fan.position.set(0, .003 * k, -.12 * k);
  J.body.add(fan);
  for (let i = 0; i < 12; i++) {
    const o = new T.Object3D(), c = (i - 5.5) / 5.5;
    fan.add(o);
    items.push({o, tail: c, length: b.tail * (b.lyre ? .72 + .5 * abs(c) ** 2 : 1 - .1 * abs(c)), width: b.width * 1.05, row: 5, i, s: 1});
  }
  // White feathers under the tail of a grouse.
  for (let i = 0; b.under && i < 9; i++) {
    const o = new T.Object3D();
    fan.add(o);
    items.push({o, tail: (i - 4) / 4.6, under: true, length: b.tail * .66, width: b.width * 1.2, row: 6, i, s: 1});
  }
  const looks = new Float32Array(items.length * 4), g = feather.clone();
  items.forEach((f, i) => looks.set([f.row, f.i, (i * .618) % 1, f.length], i * 4));
  g.setAttribute('kind', new T.InstancedBufferAttribute(looks, 4));
  const colours = Object.fromEntries(['back', 'dark', 'pale', 'bar', 'cover', 'stripe', 'train', 'under'].map(c => [c, {value: new T.Color(b[c] || b.back)}]));
  const plumage = new T.InstancedMesh(g, new T.ShaderMaterial({side: T.DoubleSide, uniforms: {...uniforms, ...it.own, ...colours, barred: {value: b.bars}, striped: {value: b.wing || 0}, size: {value: k}},
    vertexShader: `attribute vec4 kind; varying vec2 vUv; varying vec3 vN, vWorld; varying vec4 vKind; varying float vHand;
      void main(){ vUv = uv; vKind = kind; vHand = sign(determinant(mat3(instanceMatrix))); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 p = instanceMatrix * vec4(position, 1.); vWorld = (modelMatrix * p).xyz; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: `${LIGHT} ${AIR}
      uniform vec3 back, dark, pale, bar, cover, stripe, train, under; uniform float lit, barred, striped, size; varying vec2 vUv; varying vec3 vN, vWorld; varying vec4 vKind; varying float vHand;
      void main(){
        vec3 view = normalize(cameraPosition - vWorld), n = normalize(vN);
        // Feathers of the right wing are mirrored.
        bool top = gl_FrontFacing != (vHand > 0.);
        n = dot(n, view) < 0. ? -n : n;
        float along = vUv.y * vKind.w / size, quill = 1. - smoothstep(.02, .09, abs(vUv.x + .12));
        float stripes = smoothstep(-.1, .5, sin(along * 420. + abs(vUv.x) * 1.4)), edge = smoothstep(.62, 1., max(abs(vUv.x), vUv.y * .98));
        vec3 upper = mix(vKind.x == 5. ? train : back, dark, vKind.x == 1. ? smoothstep(.1, .8, vUv.y) * .85 : vKind.x == 5. ? stripes * .5 : vKind.x == 0. ? .25 + .3 * vUv.y : 0.);
        if (vKind.x > 1.5 && vKind.x < 4.5) upper = cover;
        // A pale bar across the wing, or pale spots on the quills and a patch at the shoulder.
        if (striped == 1. && (vKind.x == 2. || vKind.x == 3.)) upper = mix(upper, stripe, smoothstep(.72, .8, vUv.y));
        if (striped == 2. && (vKind.x < 1.5 && sin(vUv.y * 26.) > .55 && abs(vUv.x) > .35 || vKind.x == 4.)) upper = stripe;
        upper = mix(upper, dark, .3 * quill);
        upper = mix(upper, back * 1.7, edge * (vKind.x > 1.5 && vKind.x < 4.5 ? .55 : .25));
        vec3 lower = mix(pale * .92, bar, stripes * barred * .62);
        lower = mix(lower, dark, vKind.x == 1. ? smoothstep(.7, 1., vUv.y) * .8 : 0.);
        if (vKind.x == 5. && train != back) lower = train * .9;
        if (vKind.x == 6.) upper = lower = under;
        vec3 base = (top ? upper : lower) * (.85 + .3 * vKind.z);
        base *= 1. - .1 * step(.0, sin(vUv.x * 60. + vUv.y * 90.));
        float direct = dot(n, sunDir), through = max(dot(-n, sunDir), 0.) * .35;
        vec3 color = base * (sunColor * lit * (max(direct, 0.) + through) + ambient() * (.6 + .4 * n.y));
        color += sunColor * lit * pow(max(dot(reflect(-view, n), sunDir), 0.), 18.) * .04;
        gl_FragColor = vec4(air(color, vWorld), 1.);
        #include <colorspace_fragment>
      }`}), items.length);
  plumage.frustumCulled = false;
  root.add(plumage);
  if (shadow) {
    const cast = new T.InstancedMesh(g, caster, items.length);
    cast.frustumCulled = false;
    cast.instanceMatrix = plumage.instanceMatrix;
    cast.layers.set(OTHERS);
    root.add(cast);
  }

  // ---- flight ----
  let phase = Math.random() * 6, beat = 0, fold = 0, perched = 0, clock = Math.random() * 60, spread = 0;
  // Standing: how far the body rises, and the height that brings the toes to the ground.
  // BACK: how far the hand of a closed wing turns to lie along the body.
  const BACK = 1.31, RISE = b.owl ? .95 : .5, stand = .03 * cos(RISE) + .035 * sin(RISE) + .0745 * tall;
  const M = new T.Matrix4(), inverse = new T.Matrix4();
  // cling: holds on to a trunk, 0-1; peck: hammers at it; step: phase of the walk.
  function update(dt, {dive = 0, climb = 0, bank = 0, hover = 0, perch = 0, rate = 1, glide = .35, cling = 0, peck = 0, step = 0}) {
    clock += dt;
    perched += (perch - perched) * min(1, dt * 4);
    const effort = max(hover, climb, sin(clock * .5) > glide ? .75 : .04) * (1 - dive) * (1 - perched);
    beat += (effort - beat) * min(1, dt * 3.5);
    fold += (max(dive * .62, perched) - fold) * min(1, dt * 4.5);
    spread += (max(hover, abs(bank) * .7, .12) - spread) * min(1, dt * 4);
    phase += dt * rate * (9 + 8 * hover + 3 * climb) * (1 - perched);
    // The downstroke is stretched and strong; on the upstroke the wrist folds.
    const up = sin(phase), stroke = (up > 0 ? up : up * .85) * beat, wrist = max(0, cos(phase)) * beat;
    const tuck = 1 - .45 * perched;
    for (const {s, shoulder, arm, hand} of wings) {
      // Folded, the wings lie along the flanks like a roof.
      shoulder.rotation.set(perched * .1, 0, -s * perched * 1.02);
      hand.position.x = s * b.arm * tuck;
      shoulder.position.x = s * (.03 + .012 * perched) * k;
      const lift = .1 + stroke * .72 + sin(clock * 1.7) * .015 - fold * .12;
      arm.rotation.set(-.05 - hover * .3 + cos(phase) * beat * .22, s * (-.2 + wrist * .25 + fold * 1.42), s * lift * (1 - perched), 'YXZ');
      hand.rotation.set(0, s * (.24 + wrist * .55 - fold * 1.42 - spread * .12 + perched * BACK), s * (-.12 - wrist * .35 + stroke * .25 - fold * .05), 'YXZ');
    }
    fan.rotation.set(.04 + hover * .45 - climb * .1 + perched * (.3 + (b.cock || 0) * (1 - cling) - cling * .25), 0, -bank * .35, 'YXZ');
    const bend = min(1, fold);
    for (const f of items) {
      const o = f.o;
      if (f.tail !== undefined) {
        o.position.set(f.tail * .007 * k, .002 * k * (1 - abs(f.tail)) - (f.under ? .012 * k : 0), 0);
        o.rotation.set(f.under ? -.16 : 0, -f.tail * lerp(lerp(.13, .62, spread) * (1 - perched * .5), 1.25, perched * (b.fan || 0)), 0);
      } else {
        o.position.set(f.s * f.at[0] * tuck, f.at[1] + f.level + f.i * .0002 * k, f.at[2]);
        // Feathers slide together as the wing closes; loaded tips bend up.
        o.rotation.set((f.row === 1 ? .1 * stroke : 0) + .05 + (f.row > 1 ? .07 * (f.row - 1) * .35 : 0), -f.s * (lerp(f.fan * (1 - .12 * wrist), f.folded, bend) + (f.hand ? perched * BACK : 0)), f.s * -.08, 'YXZ');
      }
      // The quills of a closed wing slide under the coverts.
      const long = f.length * (f.row === 1 ? 1 - .12 * perched : 1);
      o.scale.set(f.width * f.s, long * .5, long);
    }
    J.neck.rotation.set(perched * -.35 - hover * .2, 0, 0);
    J.head.rotation.set(perched * (RISE + .4) + hover * .45 + (peck ? .35 * max(0, sin(clock * 75)) : 0) + cling * .45, sin(clock * .47) * (perched * .9 + .12) * (sin(clock * .21) > 0 ? 1 : .3), -bank * .5);
    tilt.rotation.set(-hover * .62 - perched * lerp(RISE, 1.38, cling), 0, 0);
    tilt.position.y = -stroke * .02 * k + perched * stand * k;
    for (const [i, leg] of legs.entries()) leg.rotation.set(lerp(1.35 - hover * .7, RISE * (1 - cling), perched) + (step ? sin(step) * (i ? -.45 : .45) : 0), 0, (i ? -1 : 1) * .06);
    root.updateMatrixWorld(true);
    inverse.copy(root.matrixWorld).invert();
    items.forEach((f, i) => plumage.setMatrixAt(i, M.multiplyMatrices(inverse, f.o.matrixWorld)));
    plumage.instanceMatrix.needsUpdate = true;
  }
  return {...it, update, plumage, dispose() { it.dispose(); g.dispose(); plumage.dispose(); plumage.material.dispose(); }};
}
