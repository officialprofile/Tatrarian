// A worker that plants: it knows the same ground as the app and fills patches while the picture keeps moving.
import {createGround} from './ground.js';
import {createGrowth} from './growth.js';
import {distances} from './paths.js';
import {sorted} from './lattice.js';
import {FLOWERS} from './flowers.js';
import {bytes, sharpen} from './detail.js';

let land, growth, grid;
const snowLine = {value: 0};

const TASKS = {
  begin({meta, overview, lakes, loose, street, stream}) {
    const near = distances(loose), streets = distances(street);
    grid = meta;
    land = createGround(meta, overview, lakes);
    growth = createGrowth(land, {trail: (x, n) => Math.min(near(x, n), streets(x, n)), street: streets, stream: distances(stream)}, snowLine, FLOWERS);
  },
  tile: ({i, j, tile}) => land.add(i, j, tile),
  async sharpen({i, j, url, relief}) {
    let out = {};
    try {
      out = sharpen({height: land.tiles[j * grid.nx + i].height, relief}, await bytes(url), grid.chunk, grid.cell);
      land.sharpen(i, j, out.fine);
    } catch (error) { console.error(error); }
    postMessage({i, j, ...out}, out.relief ? [out.relief.buffer] : []);
  },
  blunt: ({i, j}) => land.sharpen(i, j, null),
  patch({id, name, i, j, snow}) {
    snowLine.value = snow;
    const filled = sorted(growth.patches[name].fill(i, j));
    postMessage({id, filled}, [filled.slot.buffer, filled.look.buffer]);
  }
};
onmessage = ({data}) => TASKS[data.task](data);
