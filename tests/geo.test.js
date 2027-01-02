import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {unpackHeight, bilinear, belt, lineDistance, sunDirection, moonDirection, skyTurn, hitTerrain} from '../src/geo.js';
import {decode, distanceIndex, FAR} from '../src/paths.js';
import {WEATHER, createWeather, preset, tatraTime} from '../src/weather.js';
import {MONTHS} from '../src/season.js';
import {FLOWERS} from '../src/flowers.js';
import {TREES, which} from '../src/trees.js';
import {SPECIES} from '../src/wildlife.js';
import {BIRDS, shapingBird} from '../src/bird.js';
import {CRAWLERS, shapingCrawler} from '../src/crawlers.js';
import {here, during} from '../src/atlas.js';
import {trace} from '../src/lines.js';
import {album} from '../src/gallery.js';
import {createBridges} from '../src/bridges.js';
import {createPace} from '../src/pace.js';
import {createGround} from '../src/ground.js';
import {sharpen} from '../src/detail.js';
import {SPEC, shaping} from '../src/quadruped.js';
import {finish} from '../src/creature.js';
import {CLIPS, STEPS, crickets, heard} from '../src/sound.js';
import {createNotice, whereabouts} from '../src/notice.js';
import {within, worth} from '../src/places.js';
import {createSettings} from '../src/settings.js';

test('height unpacking undoes the two-way differences', () => {
  // 2 x 3 grid in decimetres, packed as in pipeline/build.py.
  const grid = [[10000, 10005, 10002], [20000, 19999, 9]], diff = [];
  grid.forEach((row, j) => row.forEach((v, i) => {
    const at = (a, b) => a < 0 || b < 0 ? 0 : grid[a][b];
    const d = v - at(j, i - 1) - at(j - 1, i) + at(j - 1, i - 1);
    diff.push((d << 1 ^ d >> 31) & 65535);
  }));
  const packed = new Uint8Array([...diff.map(z => z & 255), ...diff.map(z => z >> 8)]);
  assert.deepEqual([...unpackHeight(packed.buffer, 3)], grid.flat().map(v => Math.fround(v / 10)));
});

test('bilinear, belts, distance to a trail', () => {
  assert.equal(bilinear(new Float32Array([0, 10, 20, 30]), 2, 2, .5, .5), 15);
  assert.equal(belt(1000), 'regiel dolny');
  assert.equal(belt(2400), 'piętro turniowe');
  assert.equal(lineDistance(5, 3, [[0, 0], [10, 0]]), 3);
});

test('the summer noon sun stands high in the south', () => {
  // Summer time: the sun is highest three quarters of an hour after noon.
  const [east, up, north] = sunDirection(12.77, 7);
  assert.ok(Math.abs(east) < .01 && up > .85 && north < 0);
  assert.ok(sunDirection(7, 7)[0] > 0, 'morning sun in the east');
});

test('the sun sets when it does in Zakopane', () => {
  // Middle of the month, to a quarter of an hour.
  for (const [month, sunrise, sunset] of [[1, 7.5, 16.15], [6, 4.55, 20.8], [10, 7.05, 17.85], [12, 7.5, 15.65]]) {
    for (const h of [sunrise, sunset]) assert.ok(Math.abs(sunDirection(h, month)[1] + .0145) < .035, `month ${month}, ${h}`);
    assert.ok(sunDirection(sunset - .5, month)[1] > 0 && sunDirection(sunset + .5, month)[1] < 0);
  }
});

test('stars stand where they do over the Tatras', () => {
  // Altitude and azimuth from the south, west positive, of a star at right ascension ra (hours) and declination dec (degrees).
  const seen = (hour, month, ra, dec) => {
    const m = skyTurn(hour, month), a = ra * Math.PI / 12, d = dec * Math.PI / 180, v = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
    const [e, up, s] = [0, 3, 6].map(i => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]);
    return [Math.asin(up) * 180 / Math.PI, Math.atan2(-e, s) * 180 / Math.PI];
  };
  for (const [h, m] of [[0, 1], [22, 4], [3, 9]]) { const [up, side] = seen(h, m, 2.53, 89.26); assert.ok(Math.abs(up - 49.2) < .8 && Math.abs(side) > 178, 'Polaris over the north'); }
  // The sun among the stars is the sun of the dome: at the June solstice at 6 h, +23.4.
  const [e, up, north] = sunDirection(15, 6), [alt, side] = seen(15, 6, 5.6, 23.3);
  assert.ok(Math.abs(alt - Math.asin(up) * 180 / Math.PI) < 1.5 && Math.abs(side - Math.atan2(-e, -north) * 180 / Math.PI) < 2.5, `${alt} ${side}`);
  assert.ok(seen(23.5, 7, 18.62, 38.78)[0] > 75, 'Vega high on a July night');
  assert.ok(seen(23, 1, 5.6, -1)[0] > 30 && seen(23, 7, 5.6, -1)[0] < 0, 'Orion belongs to winter');
});

test('the moon rises in the east, wanders and sets in the west', () => {
  for (let month = 1; month <= 12; month++) {
    let top = 0, dark = 0;
    for (let h = 0; h < 24; h += .1) {
      const a = moonDirection(h, month), b = moonDirection((h + .1) % 24, month), step = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
      const night = sunDirection(h, month)[1] < -.2;
      if (a[1] > 0) assert.ok(step > .9 && step < 1.6, `moves evenly, also at midnight: ${month} ${h} ${step}`);
      if (a[1] < 0 && b[1] >= 0) assert.ok(a[0] > .7, 'rises in the east');
      if (a[1] >= 0 && b[1] < 0) assert.ok(a[0] < -.7, 'sets in the west');
      if (night) { top = Math.max(top, a[1]); dark += a[1] < 0 ? .1 : 0; }
    }
    assert.ok(top > .4 && dark > .4, `high enough, and some of the night without it: ${month} ${top} ${dark}`);
  }
});

test('a ray finds the ground', () => {
  const hit = hitTerrain(() => 100, {x: 0, y: 200, z: 0}, {x: .707, y: -.707, z: 0});
  assert.ok(Math.abs(hit.x - 100) < 1);
});

test('the 2.5 m grid of a tile lies on its 5 m triangles, plus what was packed', () => {
  const chunk = 8, cell = 5, side = chunk + 3, w = 2 * chunk + 3, height = new Float32Array(side * side).map((_, k) => 900 + k * 7919 % 13);
  const packed = more => { const z = more.map(v => v << 1 ^ v >> 31); return new Uint8Array([...z.map(v => v & 255), ...z.map(v => v >> 8)]).buffer; };
  const land = () => { const g = createGround({cell, chunk, nx: 1, ny: 1, coarse: 4}, {w: 3, h: 3}, []); g.add(0, 0, {x: 0, n: 0, height, cover: null, rocky: true}); return g; };
  const plain = land(), rough = land(), more = Array.from({length: w * w}, (_, k) => k * 31 % 17 - 8 << 4);
  assert.ok(!rough.fine(0, 0) && rough.detail(0, 0) === 1);
  const relief = new Uint8Array(side * side * 4).fill(90), flat = sharpen({height, relief}, packed(more.map(() => 0)), chunk, cell);
  rough.sharpen(0, 0, sharpen({height, relief}, packed(more), chunk, cell).fine);
  assert.ok(rough.fine(0, 0) && rough.detail(0, 0) === 2);
  for (let r = 0; r < 2 * chunk; r++) for (let c = 0; c < 2 * chunk; c++) {
    const x = c * 2.5, n = r * 2.5, k = (r + 1) * w + c + 1;
    assert.ok(Math.abs(rough.height(x, n) - plain.height(x, n) - more[k] / 20) < 1e-3, `node ${c}, ${r}`);
  }
  // Where nothing was added the smooth relief of the 5 m grid stays as it is.
  assert.ok(flat.relief.length === (2 * side) ** 2 * 4 && flat.relief.every(v => v === 90));
});

// Built data: known places must have the right height. Skipped before the build.
const data = new URL('../public/data/', import.meta.url);
test('heights of known places', {skip: !existsSync(new URL('meta.json', data))}, () => {
  const meta = JSON.parse(readFileSync(new URL('meta.json', data)));
  const places = JSON.parse(readFileSync(new URL('places.json', data)));
  const tiles = new Map(), height = (x, n) => {
    const size = meta.chunk * meta.cell, i = Math.floor(x / size), j = Math.floor(n / size);
    const side = meta.chunk + 3, key = `${i}_${j}`;
    if (!tiles.has(key)) {
      const raw = gunzipSync(readFileSync(new URL(`tiles/${key}.h.gz`, data)));
      tiles.set(key, unpackHeight(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), side));
    }
    return bilinear(tiles.get(key), side, side, (x - i * size) / meta.cell + 1, (n - j * size) / meta.cell + 1);
  };
  const top = (name, expected, tolerance) => {
    // Twin summits share a name: take the main one.
    const p = places.filter(q => q.n === name && q.k === 'peak').sort((a, b) => b.e - a.e)[0];
    assert.ok(p, `${name} missing`);
    let best = 0;
    // A 5 m grid rounds off needle-sharp summits, hence the tolerance.
    for (let dx = -40; dx <= 40; dx += 2) for (let dn = -40; dn <= 40; dn += 2) best = Math.max(best, height(p.x + dx, p.y + dn));
    assert.ok(Math.abs(best - expected) < tolerance, `${name}: ${best.toFixed(1)} m, expected ${expected}`);
  };
  top('Świnica', 2301, 6);
  top('Wielki Giewont', 1894, 6);
  if (meta.slovak) top(places.some(p => p.n === 'Gerlach' && p.k === 'peak') ? 'Gerlach' : 'Gierlach', 2655, 6);
});

test('coded lines and the distance to their edge', () => {
  const p = decode([100, 200, 300, 0, 0, -50]);
  assert.deepEqual(p, [[10, 20], [40, 20], [40, 15]]);
  const gap = distanceIndex([{p, w: [2, 2]}], 1000);
  assert.equal(gap(20, 25), 4);
  assert.equal(gap(20, 20), -1);
  assert.equal(gap(400, 400), FAR);
});

test('the weather drifts without jumps and stands still when paused', () => {
  const w = createWeather('sun');
  let before = {...w.now};
  for (let k = 0; k < 20000; k++) {
    w.update(.1, false);
    for (const f of ['clouds', 'dim', 'rain', 'snow']) assert.ok(Math.abs(w.now[f] - before[f]) < .02, `${f} jumps`);
    before = {...w.now};
  }
  w.playing = false;
  while (w.update(.1, false));
  const {name} = w;
  for (let k = 0; k < 5000; k++) assert.equal(w.update(.1, false), false);
  assert.equal(w.name, name);
});

test('every kind of weather can be reached from the sun', () => {
  const seen = new Set(['sun']);
  for (const k of seen) for (const n of WEATHER[k].next) seen.add({cold: 'snow', calm: 'sea'}[n] || n);
  assert.deepEqual([...seen].sort(), Object.keys(WEATHER).sort());
});

test('the year has snow in winter, colours in autumn and flowers from spring to autumn', () => {
  assert.equal(MONTHS.length, 12);
  const [january, , , april, , , july, , september, october, november] = MONTHS;
  assert.ok(january.snow < april.snow && april.snow < july.snow && november.snow < october.snow);
  assert.ok(july.gold < september.gold && september.gold < october.gold && november.gold < october.gold);
  for (let m = 4; m <= 9; m++) assert.ok(Object.values(FLOWERS).some(f => f.months.includes(m)), `nothing blooms in month ${m}`);
});

const read = name => JSON.parse(readFileSync(new URL(name, data)));
test('the atlas knows every animal, plant and voice of the scene', {skip: !existsSync(new URL('atlas.json', data))}, () => {
  const {groups, species} = JSON.parse(readFileSync(new URL('atlas.json', data)));
  for (const kind of [...Object.keys(FLOWERS), ...Object.keys(TREES), ...Object.keys(CLIPS), ...Object.keys(SPEC).filter(k => k !== 'whiteErmine'), ...Object.keys(SPECIES), 'brown', 'brook', 'newt']) assert.ok(species[kind], `no ${kind}`);
  for (const [kind, s] of Object.entries(species)) {
    assert.ok(s.d.length > 100 && groups[s.group] && s.photo.length === 5 && s.photo[4], kind);
    assert.ok(s.height[0] < s.height[1] && s.height[0] >= 700 && s.height[1] < 2660, `${kind} ${s.height}`);
  }
  // The rush is drawn when it is red, not in bloom.
  for (const [kind, {months}] of Object.entries(FLOWERS)) { const y = species[kind].year, seen = y.czerwienieje || y.kwitnie; assert.ok(months.every(m => during(seen, m)), `${kind} is drawn in ${months}, not in ${seen}`); }
  // Marmots sleep in January, trout live only in some lakes.
  const {marmot, brown} = species;
  assert.ok(here('marmot', marmot, 1800, 7) && !here('marmot', marmot, 1800, 1) && !here('marmot', marmot, 900, 7));
  assert.ok(here('brown', brown, 1395, 7, {fish: 'b'}) && !here('brown', brown, 1395, 7, {fish: 's'}) && !here('brown', brown, 1395, 7));
});

test('a trail on the ground has the same width in every part of the map', () => {
  // From (10, 10) to (90, 50) on a square of 100 m, one pixel per metre.
  const {data, rows} = trace([{p: [[10, 10], [90, 50]], rgb: [200, 30, 20]}], 0, 0, 100, 100, 100, 10), at = (x, n) => [...data.slice((n * 100 + x) * 4, (n * 100 + x) * 4 + 4)];
  assert.equal(rows, 100);
  assert.deepEqual(at(50, 30).slice(0, 3), [200, 30, 20]);
  assert.ok(at(50, 30)[3] > 235);
  // 5 m to the side of the line half is left, 10 m away nothing.
  const [x, n] = [50 - 5 * Math.sin(Math.atan2(40, 80)), 30 + 5 * Math.cos(Math.atan2(40, 80))].map(Math.floor);
  assert.ok(Math.abs(at(x, n)[3] - 127) < 20, String(at(x, n)));
  assert.equal(at(50, 60)[3], 0);
});

test('streams run downhill', {skip: !existsSync(new URL('streams.json', data))}, () => {
  const meta = read('meta.json'), size = meta.chunk * meta.cell, side = meta.chunk + 3, tiles = new Map();
  const height = (x, n) => {
    const i = Math.floor(x / size), j = Math.floor(n / size), key = `${i}_${j}`;
    if (!tiles.has(key)) {
      const raw = gunzipSync(readFileSync(new URL(`tiles/${key}.h.gz`, data)));
      tiles.set(key, unpackHeight(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), side));
    }
    return bilinear(tiles.get(key), side, side, (x - i * size) / meta.cell + 1, (n - j * size) / meta.cell + 1);
  };
  let up = 0, all = 0;
  for (const s of read('streams.json').filter((_, k) => k % 7 === 0)) {
    const p = decode(s.p).filter(([x, n]) => x > 0 && n > 0 && x < meta.nx * size && n < meta.ny * size), y = p.map(q => height(...q));
    for (let i = 1; i < p.length; i++) { all++; if (y[i] > y[i - 1] + .3) up++; }
  }
  assert.ok(all > 5000 && up / all < .02, `${up} of ${all} steps go up`);
});

test('every recorded voice is there and its author is named', () => {
  const at = new URL('../public/voices/', import.meta.url), credits = readFileSync(new URL('autorzy.txt', at), 'utf8');
  for (const [kind, [count]] of Object.entries(CLIPS)) for (let k = 1; k <= count; k++) {
    assert.ok(existsSync(new URL(`${kind}${k}.mp3`, at)), `${kind}${k}`);
    assert.ok(credits.includes(`${kind}${k}.mp3`), `author of ${kind}${k}`);
  }
  for (const file of ['stream', 'cantans', 'pholidoptera', ...Object.keys(STEPS).map(ground => `step_${ground}`)]) assert.ok(existsSync(new URL(`${file}.mp3`, at)) && credits.includes(`${file}.mp3`), file);
});

test('bush-crickets sing on summer nights below the high mountains', () => {
  const at = more => crickets({month: 8, height: 950, forest: false, sun: -.4, rain: 0, wind: 1, above: 0, ...more});
  assert.deepEqual(at({}), {cantans: 1, pholidoptera: 1});
  assert.ok(at({height: 1400}).cantans === 0 && at({height: 1400}).pholidoptera > 0);
  for (const quiet of [{month: 1}, {month: 5}, {sun: .5}, {rain: 1}, {height: 1700}, {above: 300}]) assert.deepEqual(at(quiet), {cantans: 0, pholidoptera: 0}, JSON.stringify(quiet));
});

test('animals are heard where and when they call in the Tatras', () => {
  const who = (month, height, forest, sun) => heard({month, height, forest, sun}).map(([kind]) => kind);
  const all = new Set();
  for (let m = 1; m <= 12; m++) for (const h of [900, 1200, 1500, 1800, 2200, 2500]) for (const wood of [true, false]) for (const sun of [-.5, -.1, .1, .6]) for (const kind of who(m, h, wood, sun)) all.add(kind);
  for (const kind of all) assert.ok(CLIPS[kind], kind);
  for (const kind of ['bear', 'lynx', 'fox', 'eagle', 'falcon']) assert.ok(!all.has(kind), kind);
  assert.ok(who(9, 1000, false, -.2).includes('deer') && !who(6, 1000, false, -.2).includes('deer'));
  assert.ok(who(2, 1000, true, -.5).includes('owl') && !who(6, 1900, false, .5).includes('chaffinch') && !who(12, 1900, false, .2).includes('marmot'));
});

test('the name of a place comes once, after a short stay, and again only after a journey', () => {
  const places = [{n: 'Hala Gąsienicowa', k: 'clearing', x: 0, y: 0, d: 'x'}, {n: 'Jamina', k: 'clearing', x: 2000, y: 0}, {n: 'Staw', k: 'lake', x: 5000, y: 0, d: 'x'}], pond = {};
  const where = whereabouts({places, valleys: [{n: 'Dolina Gąsienicowa', p: [[-900, 300], [900, 300]]}], lake: (x, n) => Math.hypot(x - 5000, n) < 100 ? pond : undefined});
  assert.deepEqual([where(50, 50), where(600, 200), where(2000, 0), where(5110, 0), where(9000, 9000)], ['Hala Gąsienicowa', 'Dolina Gąsienicowa', null, 'Staw', null]);
  const seen = [], notice = createNotice(where, name => seen.push(name));
  let t = 0;
  const stay = (x, seconds) => { for (const end = t + seconds; t < end; t += .35) notice(t, x, 0, 0); };
  stay(0, .9); assert.equal(seen.length, 0);
  stay(0, 400); assert.deepEqual(seen, ['Hala Gąsienicowa']);
  stay(5000, 3); stay(0, 3); assert.deepEqual(seen, ['Hala Gąsienicowa', 'Staw', 'Hala Gąsienicowa']);
});

test('roads and lifts', {skip: !existsSync(new URL('lifts.json', data))}, () => {
  const roads = read('roads.json'), lifts = read('lifts.json');
  for (const kind of ['asphalt', 'paved', 'gravel', 'rail']) assert.ok(roads.lines[kind].length > 100, kind);
  for (const name of ['Kasprowy Wierch - odcinek I', 'Kasprowy Wierch - odcinek II', 'Łomnica']) {
    assert.ok(lifts.some(l => l.k === 'cable_car' && l.n.endsWith(name)), name);
  }
  // The upper station on Kasprowy Wierch.
  const kasprowy = lifts.find(l => l.n.endsWith('odcinek II'));
  assert.ok(Math.abs(Math.max(...kasprowy.s.map(s => s[2])) / 10 - 1965) < 25);
});

test('the weather and the time that are in the Tatras now', () => {
  for (const [code, cover, name] of [[0, 0, 'sun'], [2, 40, 'sun'], [3, 100, 'cloudy'], [45, 100, 'fog'], [61, 100, 'rain'], [81, 80, 'rain'], [75, 100, 'snow'], [86, 90, 'snow'], [95, 100, 'storm']]) {
    assert.equal(preset(code, cover), name, `code ${code}`);
  }
  assert.deepEqual(tatraTime(new Date('2026-07-01T10:30:00Z')), {month: 7, hour: 12.5});
  assert.deepEqual(tatraTime(new Date('2026-12-31T23:15:00Z')), {month: 1, hour: .25});
});

test('landmarks and photographs', {skip: !existsSync(new URL('marks.json', data))}, () => {
  const marks = read('marks.json'), places = read('places.json');
  // The cross on Giewont: 15 m, on the summit.
  const cross = marks.filter(m => m.k === 'iron').sort((a, b) => b.p[2] - a.p[2])[0];
  assert.ok(Math.abs(cross.p[2] / 10 - 1893) < 6 && cross.p[3] === 150);
  for (const kind of ['cross', 'double', 'shrine', 'mast', 'lookout', 'dome', 'jump', 'yard']) assert.ok(marks.some(m => m.k === kind), kind);
  const shown = places.filter(p => p.i);
  assert.ok(shown.length > 1000);
  for (const {n, i: [file, w, h, , licence]} of shown) assert.ok(file && w > 0 && h > 0 && licence, n);
});

test('an album holds the photograph of the card and the free photographs of the article', () => {
  const page = (title, more = {}) => ({title, imageinfo: [{mime: 'image/jpeg', width: 2000, url: 'u', thumburl: 't', descriptionurl: 'd', extmetadata: {LicenseShortName: {value: 'CC BY-SA 4.0'}, Artist: {value: '<a href="x">Jan &amp; Ewa</a>'}}, ...more}]});
  const list = album(['Staw_w_Tatrach.jpg', 1200, 800, 'Anna', 'CC BY 3.0'], [page('Plik:Staw w Tatrach.jpg'), page('Plik:Grań.jpg'), page('Plik:Mapa Tatr.jpg'), page('Plik:Small.jpg', {width: 300}),
    page('Plik:Znak.svg', {mime: 'image/svg+xml'}), page('Plik:Own.jpg', {extmetadata: {LicenseShortName: {value: 'All rights reserved'}}}), {title: 'Plik:Missing.jpg'}]);
  assert.deepEqual(list.map(q => q.text), ['fot. Anna · CC BY 3.0', 'fot. Jan & Ewa · CC BY-SA 4.0']);
});

test('great summits are named from afar, crags from near by', {skip: !existsSync(new URL('places.json', data))}, () => {
  const places = read('places.json'), of = name => places.filter(p => p.n === name && p.k === 'peak').sort((a, b) => b.e - a.e)[0];
  for (const p of places) assert.ok(p.w >= 1, p.n);
  const crag = of('Cubryńska Kazalnica');
  for (const name of ['Rysy', 'Gerlach', 'Wielki Giewont', 'Świnica', 'Krywań', 'Wysoka', 'Łomnica', 'Lodowy Szczyt', 'Kasprowy Wierch']) {
    assert.ok(within(of(name), 25000), name);
    assert.ok(worth(of(name), 3000) > worth(crag, 800), name);
  }
  assert.ok(worth(crag, 50) > worth(of('Rysy'), 5000) && !within(crag, 15000));
});

test('settings last until the next visit and survive a browser that keeps nothing', () => {
  const box = new Map(), storage = () => ({getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v)});
  const first = createSettings(storage);
  assert.deepEqual(first.now, {hint: 1, slides: 1, animals: 1});
  first.set('animals', 2); first.set('hint', 0);
  assert.deepEqual(createSettings(storage).now, {hint: 0, slides: 1, animals: 2});
  box.set('tatrarian', '{"slides": 7, "animals": "many", "hint": 0}');
  assert.deepEqual(createSettings(storage).now, {hint: 0, slides: 1, animals: 1});
  const blocked = createSettings(() => { throw new Error('blocked'); });
  blocked.set('slides', 0);
  assert.equal(blocked.now.slides, 0);
});

test('railings hold you on a bridge, and open where another bridge joins', () => {
  // [kind, width, heights, x, n, steps...] in decimetres: 40 m to the east, 1.4 m wide; a second one crosses it.
  const terrain = {size: 1000, height: () => 0, fine: () => true}, along = [0, 14, 50, 50, 1000, 1000, 400, 0], across = [0, 14, 50, 50, 1200, 800, 0, 400];
  const walk = (bridges, from, step, count = 100) => { let q = from; for (let i = 0; i < count; i++) q = bridges.rail(q, {x: q.x + step[0], n: q.n + step[1]}, .3, 5.1, 1.8); return q; };
  const one = createBridges(null, terrain, {}, [along], () => 99), two = createBridges(null, terrain, {}, [along, across], () => 99);
  assert.ok(Math.abs(one.deck(110, 100) - 5.1) < .01 && one.deck(110, 102) === -Infinity);
  for (const side of [-1, 1]) {
    assert.ok(Math.abs(walk(one, {x: 110, n: 100}, [0, side * .05]).n - 100) < .5, 'from the deck');
    assert.ok(Math.abs(walk(one, {x: 110, n: 100 + side * 4}, [0, -side * .05]).n - 100) > .8, 'from outside');
  }
  assert.ok(walk(one, {x: 98, n: 100}, [.1, 0], 440).x > 141.9, 'in at one end and out at the other');
  assert.ok(walk(two, {x: 101, n: 100}, [.1, 0], 380).x > 138.9, 'past the crossing');
});

test('every animal has a whole skin and ears above its skull', () => {
  for (const kind in SPEC) {
    const {geometry, eye, nose, ears} = finish(shaping(kind)), {position, normal, tint, skinWeight} = geometry.attributes;
    for (const {array} of [position, normal, tint, skinWeight]) assert.ok(array.every(Number.isFinite), kind);
    assert.ok(nose[2] > eye[2] && ears.length === 2 && ears.every(e => e.tip[1] > eye[1]), kind);
  }
});

test('every bird, frog, lizard and snake has a whole skin', () => {
  for (const [kinds, build] of [[BIRDS, shapingBird], [{frog: 1, ...CRAWLERS}, shapingCrawler]]) for (const kind in kinds) {
    const {position, normal, tint, skinWeight} = finish(build(kind)).geometry.attributes;
    assert.ok(position.count > 500 && [position, normal, tint, skinWeight].every(({array}) => array.every(Number.isFinite)), kind);
  }
});

test('trees stand where they grow in the Tatras', () => {
  const wood = (more, count = 4000) => { const seen = {}; for (let i = 0; i < count; i++) { const k = which({x: 20000, n: 21000, h: 1100, size: 14, slope: .3, stream: 200, leaves: [0, 0], lucky: () => 1, ...more}, (i * .618034) % 1, (i * .414214) % 1); seen[k] = (seen[k] || 0) + 1 / count; } return seen; };
  const spruces = wood({}), leafy = wood({leaves: [1, 0]}), south = wood({n: 6000, leaves: [1, 0]}), high = wood({x: 27000, n: 12000, h: 1600, size: 10}), stream = wood({leaves: [1, 0], h: 1000, stream: 5});
  assert.ok(spruces.spruce > .8 && spruces.fir > .02 && !spruces.beech);
  assert.ok(leafy.beech > .4 && !leafy.spruce && !south.beech);
  assert.ok(high.limba > .1 && high.spruce > high.limba && !high.fir);
  assert.ok(stream.alder > .2 && !leafy.alder);
  assert.ok(wood({leaves: [0, 1]}).larch === 1 || wood({leaves: [0, 1]}).larch > .99);
});

test('lakes are as deep as they were measured', {skip: !existsSync(new URL('lakes.json', data))}, () => {
  const lakes = read('lakes.json'), beds = gunzipSync(readFileSync(new URL('lakes.gz', data)));
  let at = 0;
  for (const l of lakes) {
    const size = l.w * l.h * 2, bed = unpackHeight(new Uint8Array(beds.subarray(at, at += size)).buffer, l.w), deepest = bed.reduce((a, b) => Math.max(a, b));
    assert.ok(deepest > 0 && (!l.deep || Math.abs(deepest - l.deep) < .11), `${l.n}: ${deepest} m, not ${l.deep} m`);
  }
  assert.equal(at, beds.length);
  assert.equal(lakes.find(l => l.n === 'Wielki Staw Polski').deep, 79.3);
});

test('every part of a cave can be reached from its door', {skip: !existsSync(new URL('caves.json', data))}, () => {
  for (const c of read('caves.json')) {
    const count = c.nodes.length / 3, seen = new Set([c.doors[0][0]]), queue = [...seen], next = Array.from({length: count}, () => []);
    for (const [a, b, wide, tall] of c.edges) { assert.ok(wide > 0 && tall > 0, c.n); next[a].push(b); next[b].push(a); }
    while (queue.length) for (const k of next[queue.pop()]) if (!seen.has(k)) { seen.add(k); queue.push(k); }
    assert.equal(seen.size, count, c.n);
    assert.ok(c.parts.every(p => p[1] < count), c.n);
  }
});

test('quality drops only where that helps, and comes back', () => {
  // work: milliseconds of a frame for the two knobs; the browser shows a frame every `beat` milliseconds at best.
  const run = (work, beat, frames, state = {ratio: 1.75, reach: 1}) => {
    const pace = createPace([{get: () => state.ratio, set: v => { state.ratio = v; }, low: 1}, {get: () => state.reach, set: v => { state.reach = v; }, low: .32}]);
    let changes = 0, seen = JSON.stringify(state);
    for (let k = 0; k < frames; k++) {
      pace(Math.max(beat, work(state, k)));
      if (JSON.stringify(state) !== seen) { changes++; seen = JSON.stringify(state); }
    }
    return {...state, changes};
  };
  // Held at 30 frames a second with an idle machine: each knob is tried once and put back.
  assert.deepEqual(run(() => 8, 33.3, 20000), {ratio: 1.75, reach: 1, changes: 3});
  // A weak graphics card: fewer pixels are enough.
  const card = run(s => 12 * s.ratio ** 2, 16.7, 2000);
  assert.ok(card.ratio < 1.75 && card.reach === 1);
  // A weak processor: pixels change nothing and stay, distances shrink.
  const processor = run(s => 8 + 30 * s.reach, 16.7, 2000);
  assert.ok(processor.ratio === 1.75 && processor.reach < 1);
  // Another program slowed everything down for a minute.
  assert.deepEqual((({ratio, reach}) => ({ratio, reach}))(run((s, k) => (k < 1500 ? 25 : 4) * s.ratio ** 2, 16.7, 60000)), {ratio: 1.75, reach: 1});
  // At the limit the steps up get rarer and rarer.
  assert.ok(run(s => 10 * s.ratio ** 2, 16.7, 200000).changes < 24);
});
