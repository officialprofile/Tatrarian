// Hands the patches that are missing to the worker that plants, whatever their kind: the most needed first.
const AHEAD = 40;      // patches the worker has in hand, so that it does not wait for a slow frame

export function createNursery(terrain, roads) {
  const worker = new Worker(new URL('./grower.js', import.meta.url), {type: 'module'}), layers = [], orders = new Map(), done = [];
  let next = 0;
  const {meta, overview, lakes} = terrain;
  worker.postMessage({task: 'begin', meta, overview, lakes, ...roads});
  terrain.arrived = (i, j, tile) => worker.postMessage({task: 'tile', i, j, tile});
  terrain.sharpen = (i, j, url, relief) => worker.postMessage({task: url ? 'sharpen' : 'blunt', i, j, url, relief});
  worker.onerror = e => console.error('grower:', e.message);
  worker.onmessage = ({data}) => { if (!data.id) return terrain.sharpened(data); done.push(data); order(); };

  function order() {
    while (orders.size - done.length < AHEAD) {
      let best = null, from;
      for (const l of layers) { const p = l.first(); if (p && !(best?.rank <= p.rank)) { best = p; from = l; } }
      if (!best) return;
      orders.set(++next, {layer: from, patch: from.take()});
      worker.postMessage({task: 'patch', id: next, name: from.name, i: best.i, j: best.j, snow: from.snow()});
    }
  }

  return {
    join: layer => { layers.push(layer); },
    // Every frame: first show what has grown, then, when the layers have said what they miss, order more.
    tend(until) {
      while (done.length && performance.now() < until) {
        const {id, filled} = done.shift(), {layer, patch} = orders.get(id);
        orders.delete(id);
        layer.place(patch, filled);
      }
    },
    order
  };
}
