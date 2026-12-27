// Trees of the Tatras: what the forest is made of. from, to: metres above sea level where the tree grows. What they are like is in the atlas.
// most: metres it reaches here; wide: radius of the crown / height; shape: how it is built (SHAPES in flora.js), without one it is a cone;
// leaf, gold, bark: colours in summer, in October and of the trunk (linear); keeps: green all winter; fruit: [colour, share of the leaves, months], blossom the same.
export const TREES = {
  spruce: {from: 0, to: 1650},
  larch: {from: 900, to: 1700},
  fir: {from: 0, to: 1250},
  pine: {from: 1450, to: 1900},
  limba: {from: 1300, to: 1750, most: 17, wide: .2, shape: 'limba', leaf: [.034, .063, .033], bark: [.1, .08, .064], keeps: true},
  beech: {from: 0, to: 1250, most: 34, wide: .21, shape: 'leafy', leaf: [.04, .092, .02], gold: [.2, .095, .03], bark: [.15, .145, .13]},
  sycamore: {from: 0, to: 1450, most: 30, wide: .23, shape: 'leafy', leaf: [.045, .1, .026], gold: [.31, .21, .035], bark: [.13, .115, .095]},
  rowan: {from: 0, to: 1700, most: 12, wide: .21, shape: 'leafy', leaf: [.05, .1, .032], gold: [.26, .095, .03], bark: [.12, .11, .095],
    fruit: [[.5, .05, .012], .07, [8, 9, 10]], blossom: [[.62, .62, .5], .1, [5, 6]]},
  birch: {from: 0, to: 1550, most: 20, wide: .16, shape: 'leafy', leaf: [.075, .13, .033], gold: [.28, .2, .035], bark: [.52, .5, .46]},
  alder: {from: 0, to: 1200, most: 18, wide: .18, shape: 'leafy', leaf: [.04, .08, .03], gold: [.075, .085, .03], bark: [.13, .125, .11]}
};
export const CONES = ['spruce', 'larch', 'fir'], CROWNS = Object.keys(TREES).filter(k => TREES[k].shape);
// The trees that grow at height h, without the one named.
export const neighbours = (h, but) => Object.keys(TREES).filter(k => k !== but && h >= TREES[k].from && h <= TREES[k].to);

const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
// Beech and fir grow north of the main ridge and around the Belianske Tatras; botanists have hardly seen them south of it.
const north = (x, n) => Math.max(ramp(n, 16500, 18500), ramp(x, 35000, 38000) * ramp(n, 3000, 6000));
// Which tree of the wood it is. x, n: where; h: metres above sea level; size: its height; slope: rise over run; stream: metres to running water;
// leaves: shares of broad-leaved trees and of larches (see pipeline/leaves.py); lucky(k): 0-2, how thick the kth species is around here; a, b: chance.
export function which({x, n, h, size, slope, stream, leaves: [broad, larch], lucky}, a, b) {
  const N = north(x, n);
  if (a < broad) {
    const share = {
      beech: 6 * N * ramp(h, 1320, 1220) * (.12 + .88 * ramp(slope, .06, .2)),
      sycamore: (.5 + N) * ramp(h, 1450, 1280),
      rowan: .5 + 2 * ramp(h, 1050, 1350),
      birch: (1.1 - .7 * N) * ramp(h, 1600, 1350) + 1.2 * ramp(slope, .2, .08) * ramp(h, 1150, 1000),
      alder: ramp(h, 1220, 1050) * (stream < 16 ? 8 : 1.5 * ramp(slope, .14, .05))
    };
    const names = Object.keys(share).filter(k => size <= TREES[k].most), parts = names.map((k, i) => share[k] * (.25 + lucky(i)));
    let t = b * parts.reduce((p, q) => p + q, 0);
    return names[parts.findIndex(p => (t -= p) < 0)] || 'sycamore';
  }
  if (a < broad + larch + .02 * (1 - N) && h < 1800) return 'larch';
  // Limba from Krivan to the east, in the last belt of trees.
  if (size <= TREES.limba.most && b < .28 * ramp(x, 15000, 21000) * ramp(h, 1330, 1540) * lucky(5)) return 'limba';
  return b < .11 * N * ramp(h, 1330, 1150) * lucky(6) ? 'fir' : 'spruce';
}
