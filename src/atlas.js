// The atlas of plants and animals: pages of photographs, and the card of one species.
import {belt} from './geo.js';
import {CLIPS} from './sound.js';

const INITIALS = 'SLMKMCLSWPLG';
// The belts of vegetation as in belt() in geo.js: from what height, and their colours.
const LOW = 700, HIGH = 2660, BELTS = [[LOW, '#5f7f45'], [1250, '#3d6650'], [1550, '#7d9a4a'], [1800, '#b3b56c'], [2300, '#9aa3ab']];
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

export const during = ([from, to], month) => from <= to ? month >= from && month <= to : month >= from || month <= to;
// Whether species s, called kind in src/, can be met at height h in this month; lake: the lake one is in, as in lakes.json.
export function here(kind, s, h, month, lake) {
  if (s.group === 'water') return Boolean(lake) && (lake.fish === {brown: 'b', brook: 's'}[kind] || Boolean(lake.plants?.some(p => p[0] === kind)));
  const {'sen zimowy': sleep, ...rest} = s.year;
  return h >= s.height[0] - 30 && h <= s.height[1] + 30 && !(sleep && during(sleep, month)) && (s.group !== 'plant' || Object.values(rest).some(m => during(m, month)));
}

// How high it lives: its belts of a mountain in full colour, the others pale.
function mountain([low, high]) {
  const y = h => +(78 - (h - LOW) / (HIGH - LOW) * 70).toFixed(1), bottom = low <= 900 ? 84 : y(low), top = y(high), size = 15;
  const layers = BELTS.map(([from, colour], i) => { const up = y(BELTS[i + 1]?.[0] ?? HIGH + 100); return `<rect y="${up}" width="204" height="${(i ? y(from) : 84) - up}" fill="${colour}"/>`; }).join('');
  // The two heights must not cover each other.
  const upper = Math.min(top - 3, y(low) - size), mark = (h, line, text) => `<path d="M0 ${line}h204"/><text y="${text}">${h} m</text>`;
  return `<svg class="mountain" viewBox="0 0 204 84" role="img" aria-label="${low}–${high} m n.p.m.">
    <clipPath id="ridge"><path d="M0 84V52l14-6 12 4 18-20 10 5 16-18 8 4L96 4l12 12 9-4 15 16 10-3 14 15 12-2 16 14 20 6v26z"/></clipPath><clipPath id="home"><path d="M0 ${top}h204V${bottom}H0z"/></clipPath>
    <g clip-path="url(#ridge)"><g opacity=".38">${layers}</g><g clip-path="url(#home)">${layers}</g></g>${mark(high, top, Math.max(9, upper))}${mark(low, y(low), y(low) - 3)}</svg>`;
}

// What happens in which months.
function calendar(year, month) {
  const box = el('div', 'year');
  for (const [name, span] of Object.entries(year)) box.append(el('span', '', name), ...[...INITIALS].map((_, i) => el('i', during(span, i + 1) ? 'on' : '')));
  box.append(el('span'), ...[...INITIALS].map((letter, i) => el('b', i + 1 === month ? 'now' : '', letter)));
  return box;
}

// data: atlas.json; ui: createPlaces(); now: () => {height, month, lake}; hear: a voice; show: takes the hiker to a species, or null if it is not in the landscape; picked: after a choice in the atlas.
export function createAtlas({groups, species}, box, {ui, now, hear, show, picked}) {
  const [kinds, grid] = box.children;
  let chosen = 'here';

  function card(kind, extra) {
    const s = species[kind], more = el('div'), tags = el('div', 'tags'), picture = el('div'), actions = el('div', 'actions'), visit = show(kind);
    tags.append(...s.tags.map(t => el('span', '', t)));
    picture.innerHTML = mountain(s.height);
    const belts = [...new Set(BELTS.map(([from], i) => [from, BELTS[i + 1]?.[0] ?? HIGH]).filter(([from, to]) => from < s.height[1] && to > s.height[0]).map(([from]) => belt(from)))];
    if (visit) { const b = el('button', '', 'Pokaż'); b.onclick = () => { b.blur(); picked(); visit(); }; actions.append(b); }
    if (CLIPS[kind]) { const b = el('button', 'voice', 'Głos'); b.onclick = () => { b.blur(); hear(kind); }; actions.append(b); }
    actions.append(ui.link('', 'Wikipedia →', `https://pl.wikipedia.org/wiki/${encodeURIComponent(s.latin)}`));
    more.append(tags, actions, picture, el('p', 'where', belts.join(', ') + (s.seen ? ` · ${s.seen} obserwacji` : '')));
    if (Object.keys(s.year).length) more.append(calendar(s.year, now().month));
    if (extra) more.append(extra);
    ui.card(s.n, [['kind', `${s.latin} · ${s.family}`], ['desc', s.d]], more, ui.photograph(s.photo, s.latin));
  }

  function fill() {
    const {height, month, lake} = now(), list = Object.entries(species).filter(([kind, s]) => chosen === 'here' ? here(kind, s, height, month, lake) : s.group === chosen);
    [...kinds.children].forEach(b => b.setAttribute('aria-checked', String(b.value === chosen)));
    grid.replaceChildren(...list.map(([kind, s]) => {
      const b = el('button'), img = el('img');
      img.loading = 'lazy';
      img.alt = '';
      img.src = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(s.photo[0])}?width=250`;
      b.append(img, el('span', '', s.n));
      b.onclick = () => { b.blur(); card(kind); if (innerWidth <= 1220) picked(); };
      return b;
    }));
    grid.scrollTop = 0;
  }
  for (const [id, text] of [['here', 'Tu i teraz'], ...Object.entries(groups)]) {
    const b = el('button', '', text);
    b.value = id;
    b.setAttribute('role', 'radio');
    b.onclick = () => { b.blur(); chosen = id; fill(); };
    kinds.append(b);
  }
  return {card, fill, name: kind => species[kind].n};
}
