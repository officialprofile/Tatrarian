// Shaded relief of the whole area. The small map grows when clicked; on the large one, which carries names, a click takes you there.
// The wheel magnifies both. Under water the map shows the lake alone, with its depths, and in a cave the plan of its passages.
import {bilinear} from './geo.js';

// The parts of the Tatras and the places everybody looks for come first.
const PARTS = [['TATRY ZACHODNIE', 9200, 11300], ['TATRY WYSOKIE', 34200, 15100], ['TATRY BIELSKIE', 38700, 18300]];
const MAIN = ['Zakopane', 'Morskie Oko', 'Wielki Giewont', 'Kasprowy Wierch', 'Rysy', 'Gerlach', 'Łomnica', 'Krywań', 'Dolina Pięciu Stawów Polskich', 'Dolina Gąsienicowa', 'Szczyrbskie Jezioro', 'Świnica', 'Stary Smokowiec', 'Tatrzańska Łomnica', 'Zdziar', 'Wołowiec', 'Baraniec', 'Bystra'];

// hollow(): the cave one is in, or null.
export function createMinimap(box, canvas, terrain, {trails, places, valleys}, controls, hollow) {
  const {w, h, height, cover} = terrain.overview, {cell} = terrain.meta, step = cell * terrain.meta.coarse;
  const relief = document.createElement('canvas');
  relief.width = w;
  relief.height = h;
  const g = relief.getContext('2d'), image = g.createImageData(w, h);
  const tint = [null, [70, 110, 70], [110, 140, 80], [170, 180, 120], [170, 165, 155], [155, 150, 145], [190, 160, 140], [60, 130, 190]];
  const shape = dry => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, z = height[k];
      const dx = height[j * w + Math.min(w - 1, i + 1)] - height[j * w + Math.max(0, i - 1)];
      const dy = height[Math.min(h - 1, j + 1) * w + i] - height[Math.max(0, j - 1) * w + i];
      const light = Math.max(.35, Math.min(1.35, .9 + (dx - dy) / (step * 2.2)));
      const c = dry && (cover[k] & 7) === 7 ? [150, 132, 100] : tint[cover[k] & 7] || (z > 2000 ? tint[5] : z > 1500 ? tint[3] : [150, 170, 110]);
      image.data.set([c[0] * light, c[1] * light, c[2] * light, 255], ((h - 1 - j) * w + i) * 4);
    }
    g.putImageData(image, 0, 0);
  };
  shape(false);
  // Trails as curves, so that they stay sharp when the map is magnified: colours by day and by night.
  const curves = new Map(), DARK = {'#c62f27': '#e8655b', '#2560c0': '#6f9df0', '#17803c': '#4fb673', '#d8a900': '#e6c65a', '#222': '#a9afb8', '#7a5030': '#a08a72'};
  for (const t of trails) {
    const colour = {red: '#c62f27', blue: '#2560c0', green: '#17803c', yellow: '#d8a900', black: '#222'}[t.c] || '#7a5030';
    if (!curves.has(colour)) curves.set(colour, new Path2D());
    for (const s of t.s) s.forEach(([x, n], i) => curves.get(colour)[i ? 'lineTo' : 'moveTo'](x / step, h - n / step));
  }
  // Names in the order in which they get room. from: the magnification at which one may appear.
  const names = PARTS.map(([n, x, y]) => ({n, x, y, part: true, from: 1}));
  for (const n of MAIN) names.push({...places.filter(p => p.n === n).sort((a, b) => b.r - a.r)[0], from: 1});
  for (const {n, p} of valleys) if (!MAIN.includes(n)) {
    let long = 0;
    for (let i = 1; i < p.length; i++) long += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    names.push({n, long, from: Math.max(1, 3050 / long), spots: [.5, .3, .7, .15, .85].map(t => p[Math.floor(p.length * t)])});
  }
  for (const p of places) if (['peak', 'lake', 'hut', 'village', 'clearing', 'saddle'].includes(p.k) && p.r >= 4 && !MAIN.includes(p.n)) names.push({...p, from: Math.max(2, 18 / p.r)});
  names.splice(PARTS.length + MAIN.length, Infinity, ...names.slice(PARTS.length + MAIN.length).sort((a, b) => a.from - b.from || (b.long || 0) - (a.long || 0) || b.r - a.r));
  canvas.width = 1376;
  canvas.height = Math.round(canvas.width * h / w);
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, MAX = 16, {body} = controls.state;
  // The visible part: magnification and middle (in pixels of the relief).
  let zoom = 1, cx = w / 2, cy = h / 2, coloured = true, night = false, drag = null, chart = null;
  const large = () => box.classList.contains('big'), hold = (v, size) => Math.max(size / zoom / 2, Math.min(size - size / zoom / 2, v));
  const label = () => canvas.setAttribute('aria-label', large() ? 'Mapa. Kliknij miejsce, aby się tam przenieść.' : 'Powiększ mapę');
  const resize = big => { if (big === large()) return; box.classList.toggle('big', big); label(); follow(); draw(); };
  const follow = () => { [cx, cy] = chart && zoom < chart.zoom * 1.01 ? chart.middle : [body.x / step, h + body.z / step]; };
  // Where the pointer is, 0-1 across and down the map, and the place on the relief under it.
  const pointer = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const under = ([u, v]) => [cx + (u - .5) * w / zoom, cy + (v - .5) * h / zoom];
  label();
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const at = pointer(e), [x, y] = under(at);
    zoom = Math.max(1, Math.min(chart ? chart.zoom * 4 : MAX, zoom * Math.exp(-e.deltaY * .002)));
    // The place under the pointer stays there.
    cx = x - (at[0] - .5) * w / zoom;
    cy = y - (at[1] - .5) * h / zoom;
    draw();
  }, {passive: false});
  canvas.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY, far: 0}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const k = w / zoom / canvas.clientWidth, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    Object.assign(drag, {x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy)});
    if (large() && drag.far > 5) { cx -= dx * k; cy -= dy * k; draw(); }
  });
  canvas.addEventListener('click', e => {
    if (drag?.far > 5) return;
    if (!large()) return resize(true);
    const [x, y] = under(pointer(e));
    controls.goTo(x * step, (h - y) * step, 350, 900);
    resize(false);
  });
  // The names wait until the map has grown.
  canvas.addEventListener('transitionend', () => draw());
  addEventListener('pointerdown', e => { if (!box.contains(e.target)) resize(false); }, true);
  canvas.addEventListener('keydown', e => { if (e.code === 'Enter') resize(!large()); });
  // The lake l and its banks: ground cell by cell, water in finer steps with a line every few metres of depth.
  function sound(l) {
    const m = 4 + Math.max(l.w, l.h) * .12 | 0, nx = Math.max(l.w + 2 * m, Math.ceil((l.h + 2 * m) * w / h)), ny = Math.ceil(nx * h / w), i0 = Math.round(l.i + l.w / 2 - nx / 2), j0 = Math.round(l.j + l.h / 2 - ny / 2);
    const paint = (width, height, colour) => {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      Object.assign(c, {width, height});
      const image = g.createImageData(width, height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) image.data.set(colour(x, y), (y * width + x) * 4);
      g.putImageData(image, 0, 0);
      return c;
    };
    const land = paint(nx, ny, (x, y) => {
      const e = (i0 + x) * cell, n = (j0 + ny - 1 - y) * cell, z = terrain.height(e, n), light = Math.max(.35, Math.min(1.35, .9 + (terrain.height(e + cell, n) - z - terrain.height(e, n + cell) + z) / (cell * 2.2)));
      const c = tint[terrain.cover(e, n) % 7] || (z > 2000 ? tint[5] : z > 1500 ? tint[3] : [150, 170, 110]);
      return [c[0] * light, c[1] * light, c[2] * light, 255];
    });
    const S = Math.max(4, Math.ceil(600 / nx)), W = l.w + 2, lines = l.deep > 30 ? 10 : l.deep > 8 ? 5 : 2;
    const bed = new Float32Array(W * (l.h + 2)).fill(-.8);
    for (let j = 0; j < l.h; j++) for (let i = 0; i < l.w; i++) bed[(j + 1) * W + i + 1] = l.bed[j * l.w + i] || -.8;
    const deep = (x, y) => bilinear(bed, W, l.h + 2, x / S, l.h + 1 - y / S);
    const lake = paint((W - 1) * S, (l.h + 1) * S, (x, y) => {
      const d = deep(x, y), t = Math.sqrt(Math.max(0, d) / Math.max(l.deep, 6)), line = Math.floor(d / lines) !== Math.floor(Math.min(deep(x + 1, y), deep(x, y + 1)) / lines) ? 36 : 0;
      return d > 0 ? [168 - 140 * t + line, 214 - 136 * t + line, 214 - 84 * t + line, 255] : [0, 0, 0, 0];
    });
    const at = (i, j) => [i * cell / step, h - j * cell / step], k = cell / step;
    return {l, zoom: Math.min(w / nx, h / ny) / k, middle: at(i0 + nx / 2, j0 + ny / 2), layers: [[land, ...at(i0 - .5, j0 + ny - .5), nx * k, ny * k], [lake, ...at(l.i - 1, l.j + l.h), (W - 1) * k, (l.h + 1) * k]]};
  }
  // The passages of a cave from above, the lower the darker, and its pools.
  function survey(cave) {
    const {tubes, pools} = cave.field, X = cave.at.x, N = -cave.at.z, all = tubes.filter(t => t.ends.length > 1), xs = all.flatMap(t => [t.ax, t.ax + t.dx]), ns = all.flatMap(t => [t.an, t.an + t.dn]), ys = all.flatMap(t => [t.ay, t.ay + t.dy]);
    const low = Math.min(...ys), tall = Math.max(6, Math.max(...ys) - low), wide = Math.max(Math.max(...xs) - Math.min(...xs) + 24, (Math.max(...ns) - Math.min(...ns) + 24) * w / h), high = wide * h / w, x0 = (Math.max(...xs) + Math.min(...xs) - wide) / 2, n1 = (Math.max(...ns) + Math.min(...ns) + high) / 2;
    const c = document.createElement('canvas'), g = c.getContext('2d'), k = 1376 / wide;
    Object.assign(c, {width: 1376, height: Math.round(high * k)});
    g.fillStyle = '#3b3733';
    g.fillRect(0, 0, c.width, c.height);
    g.lineCap = 'round';
    for (const [more, colour] of [[1.1, () => '#1d1a18'], [0, t => { const v = 120 + 115 * (t.ay + t.dy / 2 - low) / tall; return `rgb(${v},${v * .95},${v * .86})`; }]]) for (const t of all) {
      g.strokeStyle = colour(t);
      g.lineWidth = Math.max(1.1, t.half * 2 + more) * k;
      g.beginPath();
      g.moveTo((t.ax - x0) * k, (n1 - t.an) * k);
      g.lineTo((t.ax + t.dx - x0) * k, (n1 - t.an - t.dn) * k);
      g.stroke();
    }
    g.fillStyle = '#4f93b8';
    for (const p of pools) { g.beginPath(); g.arc((p.x - x0) * k, (n1 - p.n) * k, p.r * k, 0, 7); g.fill(); }
    const at = [(X + x0) / step, h - (N + n1) / step], size = [wide / step, high / step];
    return {l: cave, cave: true, zoom: w / size[0], middle: [at[0] + size[0] / 2, at[1] + size[1] / 2], layers: [[c, ...at, ...size]]};
  }
  function dip() {
    const cave = hollow(), l = cave || (controls.state.under > 0 ? terrain.lake(body.x, -body.z) || !chart?.cave && chart?.l || null : null);
    if (l === (chart?.l ?? null)) return;
    chart = l && (cave ? survey(l) : sound(l));
    zoom = chart ? chart.zoom : 1;
    follow();
  }
  // Names on the large map, each where no earlier one stands; that of a valley may move along it.
  function write(k, x0, y0) {
    const u = W / canvas.clientWidth, taken = [], font = getComputedStyle(box).fontFamily;
    c.setTransform(1, 0, 0, 1, 0, 0);
    Object.assign(c, {textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', strokeStyle: 'rgba(18,28,22,.6)'});
    for (const p of names) {
      if (p.from > zoom || p.part && zoom > 3) continue;
      const valley = p.spots || p.k === 'valley', dot = !p.part && !valley, size = (p.part ? 15 : 11) * u;
      const seen = (p.spots || [[p.x, p.y]]).map(([x, n]) => [(x / step - x0) * k, (h - n / step - y0) * k]).filter(([x, y]) => x > 0 && y > 0 && x < W && y < H);
      if (!seen.length) continue;
      c.font = `${p.part ? 600 : 500} ${size}px ${font}`;
      c.letterSpacing = p.part ? `${2.5 * u}px` : '0px';
      const half = c.measureText(p.n).width / 2 + 4 * u, middle = ([x, y]) => [Math.max(half, Math.min(W - half, x)), dot ? y - 11 * u : y];
      const spot = seen.find(s => { const [at, top] = middle(s); return top > size && !taken.some(t => Math.abs(t[0] - at) < t[2] + half && Math.abs(t[1] - top) < t[3] + size * .75); });
      if (!spot) continue;
      const [x, y] = spot, [at, top] = middle(spot);
      taken.push([at, top, half, size * .75]);
      c.fillStyle = p.k === 'lake' ? '#c9ebff' : valley ? '#e6f3c8' : '#fff';
      c.lineWidth = 3 * u;
      c.strokeText(p.n, at, top);
      c.fillText(p.n, at, top);
      if (dot) { c.beginPath(); c.arc(x, y, 2.2 * u, 0, 7); c.lineWidth = 1.5 * u; c.stroke(); c.fill(); }
    }
  }
  function draw() {
    dip();
    // The small map keeps you in the middle.
    if (!large()) follow();
    cx = hold(cx, w);
    cy = hold(cy, h);
    const k = W / w * zoom, x0 = cx - w / zoom / 2, y0 = cy - h / zoom / 2;
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    c.drawImage(relief, 0, 0);
    if (chart) for (const layer of chart.layers) c.drawImage(...layer);
    // By night the land lies in moonlight. The plan of a cave is dark as it is.
    if (night && !chart?.cave) Object.assign(c, {globalCompositeOperation: 'multiply', fillStyle: '#4a5b84'}), c.fillRect(0, 0, w, h), c.globalCompositeOperation = 'source-over';
    c.lineWidth = W / canvas.clientWidth * Math.min(1.8, .35 + .18 * zoom) / k;
    c.lineJoin = 'round';
    c.globalAlpha = night ? large() ? .8 : .5 : 1;
    if (!chart?.cave) for (const [colour, path] of curves) { c.strokeStyle = coloured ? night ? DARK[colour] : colour : night ? '#75685c' : '#5d4c3b'; c.stroke(path); }
    c.globalAlpha = 1;
    if (large() && !chart && !canvas.getAnimations().length) write(k, x0, y0);
    const s = W / canvas.clientWidth * (large() ? 7.5 : 4.6);
    c.setTransform(1, 0, 0, 1, (body.x / step - x0) * k, (h + body.z / step - y0) * k);
    c.rotate(controls.state.yaw);
    c.beginPath();
    c.moveTo(0, -s);
    c.lineTo(s * .65, s * .7);
    c.lineTo(-s * .65, s * .7);
    c.closePath();
    c.fillStyle = '#ff3b30';
    c.strokeStyle = '#fff';
    c.lineWidth = s / 5;
    c.fill();
    c.stroke();
  }
  return {draw, resize, toggle: () => resize(!large()), paint(on) { coloured = on; draw(); }, drain(dry) { shape(dry); draw(); }, darken(on) { if (on !== night) { night = on; draw(); } }};
}
