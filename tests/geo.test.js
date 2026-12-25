import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {unpackHeight, bilinear, belt, lineDistance, sunDirection, hitTerrain} from '../src/geo.js';
import {decode, distanceIndex, FAR} from '../src/paths.js';
import {WEATHER, createWeather, preset, tatraTime} from '../src/weather.js';
import {MONTHS} from '../src/season.js';
import {FLOWERS} from '../src/flowers.js';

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

test('a ray finds the ground', () => {
  const hit = hitTerrain(() => 100, {x: 0, y: 200, z: 0}, {x: .707, y: -.707, z: 0});
  assert.ok(Math.abs(hit.x - 100) < 1);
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
