// Trees of the Tatras: what the forest is made of. from, to: metres above sea level where the tree grows. What they are like is in the atlas.
export const TREES = {
  spruce: {from: 0, to: 1650},
  larch: {from: 900, to: 1700},
  pine: {from: 1450, to: 1900},
  limba: {from: 1300, to: 1750},
  fir: {from: 0, to: 1250},
  beech: {from: 0, to: 1250},
  sycamore: {from: 0, to: 1350},
  rowan: {from: 0, to: 1700}
};
// The trees that grow at height h, without the one named.
export const neighbours = (h, but) => Object.keys(TREES).filter(k => k !== but && h >= TREES[k].from && h <= TREES[k].to);
