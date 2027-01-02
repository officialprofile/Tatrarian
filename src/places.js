// Names: labels in the view, search, and "what is this place?".
import * as T from 'three';
import {KINDS, belt, hitTerrain, lineDistance} from './geo.js';

// Groups of names in the menu, and how many labels fit on the screen.
export const GROUPS = {peak: ['Szczyty', ['peak']], saddle: ['Przełęcze', ['saddle']], ridge: ['Granie i ściany', ['ridge', 'cliff']], lake: ['Stawy', ['lake']],
  water: ['Wodospady i źródła', ['waterfall', 'spring']], valley: ['Doliny', ['valley']], clearing: ['Polany i miejsca', ['clearing']], cave: ['Jaskinie', ['cave']],
  hut: ['Schroniska', ['hut']], village: ['Miejscowości', ['village']], lift: ['Kolejki', ['lift']], sight: ['Widoki i zabytki', ['viewpoint', 'museum', 'landmark']]};
export const AMOUNT = {few: ['mało', 10, 58], some: ['średnio', 28, 30], many: ['dużo', 80, 21]};

// [label priority, how far the label stays visible]
const RANK = {peak: [5, 14000], lake: [5, 9000], hut: [6, 9000], saddle: [3, 3500], waterfall: [4, 3000],
  valley: [4, 9000], village: [3, 9000], cave: [1.5, 1200], spring: [1, 600], cliff: [1.5, 1500],
  ridge: [2, 3500], viewpoint: [1, 1200], museum: [1, 1500], clearing: [2, 2000], lift: [2, 3500], landmark: [2, 2500]};
// How close one is taken, by the size of the place: metres above it and away from it for those who fly.
const CLOSE = {ridge: [60, 190], valley: [90, 260], village: [90, 260], peak: [32, 105], saddle: [32, 105], cliff: [45, 150], clearing: [35, 110], lake: [32, 80], lift: [28, 90]};
// And for the hiker the distances to choose from: a house is seen from farther away.
const FEET = {cave: [5, 7, 10], peak: [2, 5, 9, 15], saddle: [2, 5, 9, 15], hut: [20, 27, 36], museum: [20, 27, 36], landmark: [14, 20, 30], waterfall: [14, 20, 30]};
// What a name is worth on the screen. A great summit weighs ten times as much as a crag (w, see pipeline/weight.py),
// so it is named from ten times as far; next to the crag the crag wins. How far a kind can be named at all grows with the weight too.
export const worth = (p, d) => p.w / (300 + d);
export const within = (p, d) => d < (/żleb/i.test(p.n) ? 2500 : RANK[p.k]?.[1] || 1000) * Math.max(1, p.w / 5);
const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

export function createPlaces({places, valleys, trails, marks, terrain, buildings, camera, controls, gallery, dom, enter, fog}) {
  // Important summits come first: named in Wikipedia and high.
  for (const p of places) {
    p.r = (RANK[p.k]?.[0] || 1) + (p.d ? 2 : 0) + (p.k === 'peak' ? Math.max(0, p.e - 1800) / 400 : 0);
  }
  // A name hangs over the cross or the tower that stands there, not in front of it.
  for (const {p: at} of marks) {
    if (at) for (const p of places) if (Math.hypot(p.x - at[0] / 10, p.y - at[1] / 10) < 25) p.up = Math.max(p.up || 0, at[3] / 10);
  }
  const height = terrain.height, top = terrain.top, pool = [], v = new T.Vector3();
  let visible = [], panels = [], selected = null, shown = new Set(), amount = AMOUNT.some;

  function seen(p) {
    const from = camera.position, y = top(p.x, p.y) + 4 + (p.up || 0), d = Math.hypot(p.x - from.x, p.y + from.z);
    // The higher the line of sight runs above the ground, the longer the step may be.
    for (let s = 2, gap; s < d - 6; s += Math.max(3, s * .004, gap * .3)) {
      const t = s / d, x = from.x + (p.x - from.x) * t, n = -from.z + (p.y + from.z) * t, h = from.y + (y - from.y) * t;
      gap = h - height(x, n);
      if (gap < -.3 - Math.min(2.5, s * .001) || s < 90 && d - s > 25 && buildings.inside(x, h, n, 0)) return false;
    }
    return true;
  }

  const ahead = p => v.set(p.x, p.e, -p.y).project(camera).z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;

  // A few times per second: choose which names to show.
  function refresh() {
    const x = camera.position.x, n = -camera.position.z;
    if (!shown.size) return void (visible = []);
    // Only what lies ahead and is not lost in the fog takes a place in the queue.
    visible = places.map(p => [p, Math.hypot(p.x - x, p.y - n)])
      .filter(([p, d]) => shown.has(p.k) && within(p, d / (amount === AMOUNT.many ? 1.6 : 1)) && d * fog() * Math.exp((900 - p.e) / 2600) < 2.5 && ahead(p))
      .sort((a, b) => worth(...b) - worth(...a)).slice(0, amount[1] * 3 + 10)
      .map(a => a[0]).filter(seen);
    if (selected && !visible.includes(selected) && seen(selected)) visible.unshift(selected);
    panels = dom.panels.map(p => p.getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom]);
  }

  function place() {
    const taken = [];
    let used = 0;
    const w = innerWidth, h = innerHeight, kept = [controls.outline(), ...panels].filter(Boolean);
    for (const p of visible) {
      if (used >= amount[1] || controls.state.under || controls.state.inside) break;
      v.set(p.x, top(p.x, p.y) + 12 + (p.up || 0), -p.y).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || (1 - v.y) * h / 2 < 100) continue;
      const sx = (v.x + 1) * w / 2, sy = (1 - v.y) * h / 2, half = 14 + p.n.length * 3.6;
      // Names cover neither the animal or the hiker nor the panels.
      if (kept.some(([l, t, r, b]) => sx + half > l && sx - half < r && sy > t && sy - 38 < b)) continue;
      if (taken.some(([a, b, c]) => Math.abs(a - sx) < c + half && Math.abs(b - sy) < amount[2])) continue;
      taken.push([sx, sy, half]);
      let node = pool[used];
      if (!node) {
        node = pool[used] = el('button', 'label');
        node.append(el('b'), el('small'));
        // Names open with two clicks as everything in the landscape does; with the keyboard at once.
        node.onclick = e => {
          if (!e.detail || node.asked === node.place && e.timeStamp - node.at < 450) show(node.place);
          Object.assign(node, {asked: node.place, at: e.timeStamp});
        };
        dom.labels.append(node);
      }
      used++;
      if (node.place !== p) {
        node.place = p;
        node.dataset.kind = p.k;
        node.children[0].textContent = p.n;
        node.children[1].textContent = `${p.e} m`;
      }
      node.style.transform = `translate(-50%,-100%) translate(${sx}px,${sy}px)`;
      node.hidden = false;
    }
    for (let i = used; i < pool.length; i++) pool[i].hidden = true;
  }

  function around(x, n) {
    const near = places.map(p => [p, Math.hypot(p.x - x, p.y - n)]).sort((a, b) => a[1] - b[1]);
    const first = kind => near.find(([p]) => p.k === kind);
    let valley = null, best = 900;
    for (const item of valleys) {
      const d = lineDistance(x, n, item.p);
      if (d < best) { best = d; valley = item.n; }
    }
    return {near, first, valley};
  }

  // The name for an arbitrary point of the map.
  function identify(x, n) {
    const {near, first, valley} = around(x, n);
    // The lake one is in; the middle of a small one next to it may be closer.
    const water = terrain.cover(x, n) === 7, here = water && terrain.lake(x, n), lake = here && near.find(([p, d]) => d < 900 && p.k === 'lake' && terrain.lake(p.x, p.y) === here) || first('lake');
    if (water && lake && lake[1] < 700) return {title: lake[0].n, place: lake[0], valley};
    const close = near.find(([p, d]) => d < (p.k === 'peak' || p.k === 'hut' ? 180 : 120));
    if (close) return {title: close[0].n, place: close[0], valley};
    if (valley) return {title: valley, valley};
    return {title: near[0] ? `okolice: ${near[0][0].n}` : 'bez nazwy', valley};
  }

  const link = (cls, text, href) => Object.assign(el('a', cls, text), {href, target: '_blank', rel: 'noreferrer'});
  // A photograph from Wikimedia Commons with its author and licence.
  function photograph([file, w, h, author, licence], article) {
    const name = encodeURIComponent(file), figure = el('figure'), open = el('button', 'enlarge'), img = el('img');
    open.setAttribute('aria-label', 'Powiększ zdjęcie');
    open.onclick = () => gallery.open([file, w, h, author, licence], article);
    open.append(img);
    img.alt = '';
    img.style.aspectRatio = Math.max(.9, Math.min(2.2, w / h));
    img.onerror = () => figure.remove();
    img.src = `https://commons.wikimedia.org/wiki/Special:FilePath/${name}?width=500`;
    figure.append(open, link('', ['fot.', author, '·', licence].filter(Boolean).join(' '), `https://commons.wikimedia.org/wiki/File:${name}`));
    return figure;
  }

  // The card shares its panel with the search field; extra: what goes below the text, photo: what goes above it.
  function card(title, lines, extra, photo) {
    dom.results.replaceChildren();
    dom.card.replaceChildren();
    const close = el('button', 'close');
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    close.setAttribute('aria-label', 'Zamknij');
    close.onclick = hide;
    if (photo) dom.card.append(photo);
    dom.card.append(close, el('h2', '', title));
    for (const [cls, text] of lines) if (text) dom.card.append(el('p', cls, text));
    if (extra) dom.card.append(extra);
    dom.card.hidden = false;
    dom.card.scrollTop = 0;
  }
  function hide() { dom.card.hidden = true; selected = null; }

  function show(p, at) {
    selected = p || null;
    const x = at ? at.x : p.x, n = at ? at.n : p.y;
    const found = p ? {title: p.n, place: p, valley: around(x, n).valley} : identify(x, n);
    const item = found.place, h = Math.round(item ? item.e : height(x, n)), deep = item?.k === 'lake' && terrain.lake(item.x, item.y)?.deep;
    const trail = trails.filter(t => t.s.some(s => lineDistance(x, n, s) < 60));
    const extra = el('div', 'actions'), go = el('button', '', 'Przenieś'), way = item && enter(item);
    go.onclick = () => { const door = way?.door; go.blur(); controls.goTo(door?.x ?? item?.x ?? x, door?.n ?? item?.y ?? n, ...CLOSE[item?.k] || [18, 55], undefined, FEET[item?.k] || [8, 13, 20, 32], door && door.yaw + Math.PI); };
    extra.append(go);
    if (way) { const b = el('button', '', 'Wejdź'); b.onclick = () => { hide(); way(); }; extra.append(b); }
    if (item?.wiki) extra.append(link('', 'Wikipedia →', `https://pl.wikipedia.org/wiki/${encodeURIComponent(item.wiki)}`));
    card(found.title, [
      ['kind', [item && KINDS[item.k], `${h} m n.p.m.`, deep ? `głębokość ${String(deep).replace('.', ',')} m` : belt(h)].filter(Boolean).join(' · ')],
      ['sk', item?.sk && `po słowacku: ${item.sk}`],
      ['where', found.valley && found.valley !== found.title && found.valley],
      ['where', item?.k === 'cave' && !way && 'nieudostępniona turystom'],
      ['desc', item?.d],
      ['trail', trail.length && `szlak: ${[...new Set(trail.map(t => t.n || t.c))].slice(0, 3).join(' · ')}`]
    ], extra, item?.i && photograph(item.i, item.wiki));
  }

  // The ground under a point of the screen.
  function hit(clientX, clientY) {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(clientX / innerWidth * 2 - 1, 1 - clientY / innerHeight * 2), camera);
    return hitTerrain(top, ray.ray.origin, ray.ray.direction);
  }
  function pick(clientX, clientY) {
    const at = hit(clientX, clientY);
    if (at) show(null, at);
  }

  const index = places.map(p => ({p, key: fold(`${p.n} ${p.sk || ''}`)}));
  dom.search.addEventListener('input', () => {
    const q = fold(dom.search.value.trim());
    dom.results.replaceChildren();
    hide();
    if (q.length < 2) return;
    // Exact names first, then names with a word that begins so, the important ones before the others.
    const rank = ({p, key}) => (fold(p.n) === q ? 100 : 0) + (` ${key}`.includes(` ${q}`) ? 50 : 0) + p.r;
    index.filter(i => i.key.includes(q)).sort((a, b) => rank(b) - rank(a))
      .slice(0, 8).forEach(({p}) => {
        const b = el('button');
        b.append(el('b', '', p.n), el('small', '', `${KINDS[p.k]} · ${p.e} m`));
        b.onclick = () => {
          dom.search.value = '';
          dom.search.blur();
          show(p);
        };
        dom.results.append(b);
      });
  });
  dom.search.addEventListener('keydown', e => {
    if (e.key === 'Enter') dom.results.firstChild?.click();
  });

  return {
    refresh, place, hit, pick, show, identify, around, card, hide, photograph, link,
    // groups: which kinds of names to show; size: a key of AMOUNT.
    choose(groups, size) { shown = new Set(groups.flatMap(g => GROUPS[g][1])); amount = AMOUNT[size]; refresh(); }
  };
}
