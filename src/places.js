// Names: labels in the view, search, and "what is this place?".
import * as T from 'three';
import {KINDS, belt, hitTerrain, lineDistance} from './geo.js';

// Groups of names in the menu, and how many labels fit on the screen.
export const GROUPS = {peak: ['Szczyty', ['peak']], saddle: ['Przełęcze', ['saddle']], ridge: ['Granie i ściany', ['ridge', 'cliff']], lake: ['Stawy', ['lake']],
  water: ['Wodospady i źródła', ['waterfall', 'spring']], valley: ['Doliny', ['valley']], clearing: ['Polany i miejsca', ['clearing']], cave: ['Jaskinie', ['cave']],
  hut: ['Schroniska', ['hut']], village: ['Miejscowości', ['village']], sight: ['Widoki i muzea', ['viewpoint', 'museum']]};
export const AMOUNT = {few: ['mało', 10, 58], some: ['średnio', 28, 30], many: ['dużo', 80, 21]};

// [label priority, how far the label stays visible]
const RANK = {peak: [5, 14000], lake: [5, 9000], hut: [6, 9000], saddle: [3, 3500], waterfall: [4, 3000],
  valley: [4, 9000], village: [3, 9000], cave: [1.5, 1200], spring: [1, 600], cliff: [1.5, 1500],
  ridge: [2, 3500], viewpoint: [1, 1200], museum: [1, 1500], clearing: [2, 2000]};
const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');
const metres = d => d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`;
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

export function createPlaces({places, valleys, trails, terrain, camera, controls, dom}) {
  // Important summits come first: named in Wikipedia and high.
  for (const p of places) {
    p.r = (RANK[p.k]?.[0] || 1) + (p.d ? 2 : 0) + (p.k === 'peak' ? Math.max(0, p.e - 1800) / 400 : 0);
  }
  const height = terrain.height, top = terrain.top, pool = [], v = new T.Vector3();
  let visible = [], panels = [], selected = null, shown = new Set(), amount = AMOUNT.some;

  function seen(p) {
    const from = camera.position, y = top(p.x, p.y) + 15, d = Math.hypot(p.x - from.x, p.y + from.z);
    for (let t = 4 / d; t < .97; t += Math.min(Math.max(.015, 40 / d), Math.max(t * .5, 4 / d))) {
      if (height(from.x + (p.x - from.x) * t, -from.z + (p.y + from.z) * t) > from.y + (y - from.y) * t + Math.min(8, d * t * .1)) return false;
    }
    return true;
  }

  // A few times per second: choose which names to show.
  function refresh() {
    const x = camera.position.x, n = -camera.position.z;
    visible = places.map(p => [p, Math.hypot(p.x - x, p.y - n)])
      .filter(([p, d]) => shown.has(p.k) && d < (RANK[p.k]?.[1] || 1000) * (p.d ? 1.4 : 1) * (amount === AMOUNT.many ? 1.6 : 1))
      .map(([p, d]) => [p, p.r / (600 + d)])
      .sort((a, b) => b[1] - a[1]).slice(0, amount[1] * 3 + 10)
      .map(a => a[0]).filter(p => p === selected || seen(p));
    if (selected && !visible.includes(selected)) visible.unshift(selected);
    panels = dom.panels.map(p => p.getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom]);
  }

  function place() {
    const taken = [];
    let used = 0;
    const w = innerWidth, h = innerHeight, kept = [controls.outline(), ...panels].filter(Boolean);
    for (const p of visible) {
      if (used >= amount[1]) break;
      v.set(p.x, top(p.x, p.y) + 12, -p.y).project(camera);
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
        node.onclick = () => show(node.place);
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
    const lake = first('lake');
    if (terrain.cover(x, n) === 7 && lake && lake[1] < 700) return {title: lake[0].n, place: lake[0], valley};
    const close = near.find(([p, d]) => d < (p.k === 'peak' || p.k === 'hut' ? 180 : 120));
    if (close) return {title: close[0].n, place: close[0], valley};
    if (valley) return {title: valley, valley};
    return {title: near[0] ? `okolice: ${near[0][0].n}` : 'bez nazwy', valley};
  }

  function card(title, lines, extra) {
    dom.card.replaceChildren();
    const close = el('button', 'close', '×');
    close.setAttribute('aria-label', 'Zamknij');
    close.onclick = () => { dom.card.hidden = true; selected = null; };
    dom.card.append(close, el('h2', '', title));
    for (const [cls, text] of lines) if (text) dom.card.append(el('p', cls, text));
    if (extra) dom.card.append(extra);
    dom.card.hidden = false;
  }

  function show(p, at) {
    selected = p || null;
    const x = at ? at.x : p.x, n = at ? at.n : p.y;
    const found = p ? {title: p.n, place: p, valley: around(x, n).valley} : identify(x, n);
    const item = found.place, {first} = around(x, n), h = Math.round(item ? item.e : height(x, n));
    const list = el('ul');
    for (const kind of ['peak', 'lake', 'hut', 'saddle', 'waterfall', 'clearing']) {
      const hit = first(kind);
      if (!hit || hit[0] === item || hit[1] > 4000) continue;
      const row = el('li'), button = el('button', '', hit[0].n);
      button.onclick = () => { show(hit[0]); controls.goTo(hit[0].x, hit[0].y); };
      row.append(el('span', '', KINDS[kind]), button, el('span', '', metres(hit[1])));
      list.append(row);
    }
    const trail = trails.filter(t => t.s.some(s => lineDistance(x, n, s) < 60));
    let link = null;
    if (item?.wiki) {
      link = el('a', 'wiki', 'Wikipedia →');
      link.href = `https://pl.wikipedia.org/wiki/${encodeURIComponent(item.wiki)}`;
      link.target = '_blank';
      link.rel = 'noreferrer';
    }
    const extra = document.createDocumentFragment();
    if (link) extra.append(link);
    extra.append(list);
    card(found.title, [
      ['kind', [item && KINDS[item.k], `${h} m n.p.m.`, belt(h)].filter(Boolean).join(' · ')],
      ['sk', item?.sk && `po słowacku: ${item.sk}`],
      ['where', found.valley && found.valley !== found.title && found.valley],
      ['desc', item?.d],
      ['trail', trail.length && `szlak: ${[...new Set(trail.map(t => t.n || t.c))].slice(0, 3).join(' · ')}`]
    ], extra);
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
    if (q.length < 2) return;
    index.filter(i => i.key.includes(q))
      .sort((a, b) => fold(b.p.n).startsWith(q) - fold(a.p.n).startsWith(q) || b.p.r - a.p.r)
      .slice(0, 8).forEach(({p}) => {
        const b = el('button');
        b.append(el('b', '', p.n), el('small', '', `${KINDS[p.k]} · ${p.e} m`));
        b.onclick = () => {
          dom.results.replaceChildren();
          dom.search.value = '';
          dom.search.blur();
          controls.goTo(p.x, p.y);
          show(p);
        };
        dom.results.append(b);
      });
  });
  dom.search.addEventListener('keydown', e => {
    if (e.key === 'Enter') dom.results.firstChild?.click();
  });

  return {
    refresh, place, hit, pick, show, identify, around, card,
    // groups: which kinds of names to show; size: a key of AMOUNT.
    choose(groups, size) { shown = new Set(groups.flatMap(g => GROUPS[g][1])); amount = AMOUNT[size]; refresh(); }
  };
}
