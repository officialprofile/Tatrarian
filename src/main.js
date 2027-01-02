import * as T from 'three';
import '@fontsource-variable/inter';
import './style.css';
import {createTerrain} from './terrain.js';
import {createLinePainter, createMarkers} from './lines.js';
import {createSky} from './sky.js';
import {createFlora} from './flora.js';
import {FLOWERS} from './flowers.js';
import {neighbours, TREES} from './trees.js';
import {createControls, MODES} from './controls.js';
import {createPlaces, GROUPS, AMOUNT} from './places.js';
import {createMinimap} from './minimap.js';
import {createSound} from './sound.js';
import {createNotice, whereabouts} from './notice.js';
import {createSlides} from './slides.js';
import {createSettings} from './settings.js';
import {createWildlife, SPECIES, LOOK} from './wildlife.js';
import {lineDistance, sunDirection} from './geo.js';
import {MONTHS} from './season.js';
import {decode, distanceIndex} from './paths.js';
import {createPace} from './pace.js';
import {createStreams} from './water.js';
import {createPaving} from './paving.js';
import {createBuildings} from './buildings.js';
import {createBridges} from './bridges.js';
import {createLifts} from './lifts.js';
import {createLandmarks} from './landmarks.js';
import {shadingUniforms, LAYER} from './shading.js';
import {createClouds} from './clouds.js';
import {WEATHER, createWeather, createPrecipitation, tatraTime, weatherNow} from './weather.js';
import {createLightning} from './lightning.js';
import {createDial} from './dial.js';
import {createCamp} from './camp.js';
import {createShadows} from './shadows.js';
import {createGallery} from './gallery.js';
import {createCaves} from './caves.js';
import {createRooms} from './rooms.js';
import {createPetting} from './petting.js';
import {createInside} from './inside.js';
import {createLakeLife, sunkIn} from './lakelife.js';
import {createAtlas, during} from './atlas.js';
import {createSeek, distance} from './seek.js';
import {createInk} from './ink.js';

const $ = id => document.getElementById(id);
const json = async name => {
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
};

async function start() {
  const canvas = $('scene');
  const renderer = new T.WebGLRenderer({canvas, antialias: true});
  let ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, 1.2, 90000);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const sky = createSky(scene);
  const hemi = new T.HemisphereLight(0xffffff, 0x4a4a3a, 1), sun = new T.DirectionalLight(0xffffff, 1);
  // Lambert materials divide by pi; the terrain shader does not.
  hemi.intensity = sun.intensity = Math.PI;
  scene.add(hemi, sun);
  scene.fog = new T.FogExp2(0xffffff, .0001);
  const precipitation = createPrecipitation(scene);

  const [places, valleys, trails, streams, roads, lifts, marks, kinds, hollows] = await Promise.all(['places', 'valleys', 'trails', 'streams', 'roads', 'lifts', 'marks', 'atlas', 'caves'].map(json));
  for (const t of trails) t.s = t.s.map(decode);
  for (const w of streams) { w.p = decode(w.p); w.w = w.w.map(v => v / 10); }
  for (const list of Object.values(roads.lines)) list.forEach((r, i) => { list[i] = {p: decode(r.slice(1)), w: [r[0] / 10, r[0] / 10]}; });
  for (const list of Object.values(roads.areas)) list.forEach((a, i) => { list[i] = decode(a); });
  const {gravel, rail, paved, asphalt} = roads.lines, street = distanceIndex([...paved, ...asphalt], 50000);
  // Nothing grows on the matting of ski jumps either: a narrow run-up, a landing slope that widens.
  const jumps = marks.filter(m => m.k === 'jump').flatMap(({l}) => { const [a, b, c] = l.map(q => [q[0] / 10, q[1] / 10]), big = Math.hypot(b[0] - a[0], b[1] - a[1]) > 60 ? 1 : .55, m = [b[0] + (c[0] - b[0]) * .6, b[1] + (c[1] - b[1]) * .6]; return [{p: [a, b], w: [6 * big, 6 * big]}, {p: [b, m], w: [11 * big, 28 * big]}, {p: [m, c], w: [28 * big, 28 * big]}]; });
  const loose = distanceIndex([...trails.flatMap(t => t.s.map(p => ({p, w: [1.4, 1.4]}))), ...gravel, ...rail, ...jumps], 50000), trail = (x, n) => Math.min(loose(x, n), street(x, n));
  const stream = distanceIndex(streams, 50000);
  const uniforms = Object.assign(sky.uniforms, shadingUniforms());
  const pave = createPaving(uniforms, paved, roads.areas.paved, rail);
  const terrain = await createTerrain(scene, uniforms, createLinePainter(trails, streams, roads));
  const flora = createFlora(scene, terrain, uniforms, {trail, street, stream}, {loose: loose.data, street: street.data, stream: stream.data});
  const running = createStreams(scene, terrain, uniforms, streams, flora.solid);
  const buildings = await createBuildings(scene, terrain, uniforms, trail);
  const bridges = createBridges(scene, terrain, uniforms, roads.bridges, stream), ride = createLifts(scene, terrain, uniforms, lifts), landmarks = createLandmarks(scene, terrain, uniforms, buildings, marks), {solid} = flora;
  terrain.deck = bridges.deck;
  // Feet stand on bridges too, unless they are at height y well below.
  flora.solid = (x, n, y = Infinity) => { const deck = bridges.deck(x, n); return deck > y + .9 ? solid(x, n) : Math.max(solid(x, n), deck); };
  const markers = createMarkers(scene, terrain, trails, street);
  const sound = createSound();
  // What is under the feet, for the sound of a step.
  const underfoot = (x, n) => {
    const y = terrain.height(x, n), g = terrain.cover(x, n), frozen = terrain.frozen;
    const deck = terrain.deck(x, n) > y;
    if (!deck && terrain.water(x, n) > y + .04) return frozen ? 'ice' : 'wade';
    if (!deck && stream(x, n) < 0) return frozen ? 'ice' : uniforms.gone.value.y > .6 ? 'gravel' : 'wade';
    if (y > uniforms.snowLine.value) return 'snow';
    if (deck) return street(x, n) < 0 ? 'rock' : 'floor';
    if (flora.solid(x, n) > y + .08) return 'rock';
    if (street(x, n) < 0) return 'rock';
    if (trail(x, n) < .2) return 'gravel';
    return g === 7 ? 'gravel' : g === 4 ? 'scree' : g === 5 ? 'rock' : terrain.canopy(x, n) > 4 ? 'forest' : 'grass';
  };
  const controls = createControls(canvas, camera, scene, terrain, flora, buildings, bridges, uniforms, {
    onStep: (who, weight, x, n, pan) => sound.step(inside.here ? inside.here.kind === 'cave' ? 'rock' : 'floor' : underfoot(x, n), weight, pan),
    onSplash: force => sound.splash(force),
    onStroke: (force, kick) => sound.stroke(force, kick, Math.random() * .3 - .15)
  });
  const camp = createCamp(scene, terrain, flora, buildings, uniforms, controls.bodies.hiker, (x, n) => Math.min(stream(x, n), trail(x, n))), {push} = flora;
  // Crosses and towers, the fire and the tent stand in the way like stones do.
  flora.push = (p, gap, trunks, y) => life.sunken.push(camp.push(landmarks.push(push(p, gap, trunks, y), gap), gap), gap, y);
  const ui = createPlaces({places, valleys, trails, marks, terrain, buildings, camera, controls, gallery: createGallery($('gallery')), enter: p => inside.way(p), fog: () => uniforms.density.value,
    dom: {labels: $('labels'), search: $('search'), results: $('results'), card: $('card'), panels: [...['tools', 'skyPanel', 'months', 'mapBox', 'finder', 'species'].map($), ...$('keys').children]}});
  const caves = createCaves(scene, terrain, uniforms, hollows), rooms = createRooms(scene, terrain, uniforms, buildings, places);
  const inside = createInside({scene, camera, terrain, uniforms, caves, rooms, buildings, controls, camp, curtain: $('curtain')});
  const map = createMinimap($('mapBox'), $('map'), terrain, {trails, places, valleys}, controls, () => inside.here?.kind === 'cave' ? inside.here.cave : null);
  const animals = createWildlife(scene, terrain, flora, buildings, bridges, uniforms, camera, controls.state, {onAppear: (...a) => sound.voice(...a), stream});
  const petting = createPetting(animals, controls.state);
  controls.state.crowd = animals.push;
  const life = createLakeLife(scene, terrain, uniforms, at => controls.bodies.hiker.joints.head.localToWorld(at.set(0, .02, .14)), {onBreath: () => sound.bubbles()});
  const slides = createSlides(scene, terrain, uniforms, camera, controls.state.body, sound);
  const storm = createLightning(scene, terrain, uniforms.flash, away => sound.thunder(away));
  const drifting = createClouds(scene, terrain, uniforms);
  const shadows = createShadows(renderer, uniforms);
  const falls = places.filter(p => p.k === 'waterfall');
  let fade;
  const arrive = createNotice(whereabouts({places, valleys, lake: terrain.lake}), name => {
    $('here').textContent = name;
    $('here').classList.add('on');
    clearTimeout(fade);
    fade = setTimeout(() => $('here').classList.remove('on'), 4000);
  });

  // Start north of Morskie Oko, looking over the lake towards Rysy.
  const you = controls.state;
  you.yaw = you.heading = 2.798;
  you.pitch = -.178;
  you.body.set(27742, 1686, -14164);

  let month = 7, light, under = 0, shadowed = null;
  const weather = createWeather('sun'), cold = () => MONTHS[month - 1].snow < 1500, calm = () => (month > 8 || month < 4) && dial.hour > 4 && dial.hour < 11;
  const relight = () => {
    light = sky.set(dial.hour, month, weather.now, under);
    document.body.classList.toggle('night', light.day < .45);
    map.darken(light.day < .45);
    const u = sky.uniforms, dir = u.sunDir.value;
    sun.position.copy(dir);
    sun.color.copy(u.sunColor.value);
    hemi.color.copy(u.skyColor.value);
    scene.fog.color.copy(u.fogColor.value);
    scene.fog.density = u.density.value * 1.3;
    u.wind.value = weather.now.wind;
    terrain.frozen = u.snowLine.value < 975;
    u.rain.value = terrain.frozen ? 0 : weather.now.rain;
    // The shadows of the mountains follow in steps of half a degree.
    if (!shadowed || shadowed.dot(dir) < .99996) terrain.castShadows(shadowed = dir.clone());
  };
  const dial = createDial($('dial'), 11, relight, hour => sunDirection(hour, month)[1]);
  for (const [id, w] of Object.entries(WEATHER)) {
    const b = document.createElement('button');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${w.icon}"/></svg>`;
    b.title = w.n;
    b.setAttribute('aria-label', w.n);
    b.onclick = () => { weather.set(id); report(); };
    $('weather').append(b);
  }
  // The month decides whether it rains or snows: of the two only one can be chosen.
  const falling = id => id === 'rain' || id === 'snow' ? cold() ? 'snow' : 'rain' : id;
  const report = () => {
    Object.keys(WEATHER).forEach((id, i) => {
      const b = $('weather').children[i];
      b.hidden = falling(id) !== id;
      b.setAttribute('aria-pressed', String(id === weather.name));
    });
    $('flow').setAttribute('aria-pressed', String(weather.playing));
  };
  // One button for everything that changes by itself: the time of day and the weather.
  $('flow').onclick = () => { weather.playing = !weather.playing; report(); };
  report();
  // Chosen with the mouse alone: the keys belong to walking and flying.
  $('months').append(...MONTHS.map(({n}, i) => {
    const b = document.createElement('button');
    b.textContent = n;
    b.tabIndex = -1;
    b.setAttribute('role', 'radio');
    b.onclick = () => { month = i + 1; turn(); open(); };
    return b;
  }));
  const turn = () => {
    const {n} = MONTHS[month - 1];
    $('month').textContent = n;
    $('month').setAttribute('aria-label', `Miesiąc: ${n}`);
    [...$('months').children].forEach((b, i) => b.setAttribute('aria-checked', String(i + 1 === month)));
    if (falling(weather.name) !== weather.name) weather.set(falling(weather.name));
    report();
    relight();
    dial.paint();
    flora.season(month);
    flora.flowers.season(month);
  };
  turn();
  // The season, the hour and the weather that are in the Tatras now; they stay until time is let go.
  $('now').onclick = async () => {
    const b = $('now'), text = b.textContent, now = tatraTime(new Date());
    month = now.month;
    dial.set(now.hour, false);
    turn();
    weather.playing = false;
    b.disabled = true;
    try { weather.set(falling(await weatherNow())); } catch { b.textContent = 'brak połączenia'; setTimeout(() => { b.textContent = text; }, 3000); }
    b.disabled = false;
    report();
  };

  // The plug of all lakes and rivers. The level falls faster and faster: ponds are empty at once, the deepest lakes last.
  let drained = false, ebb = 0;
  $('water').onclick = e => {
    e.currentTarget.blur();
    drained = !drained;
    e.currentTarget.setAttribute('aria-pressed', String(!drained));
    map.drain(drained);
  };
  const drain = dt => {
    if (ebb === Number(drained)) return;
    ebb = T.MathUtils.clamp(ebb + (drained ? dt : -dt) / 9, 0, 1);
    uniforms.gone.value.set(terrain.dry * ebb ** 2.2, T.MathUtils.smoothstep(ebb, 0, .35));
    // Nobody camps under water.
    for (const kind of ['fire', 'tent']) { const p = camp.places[kind]; if (p && terrain.water(p.x, p.n) > terrain.height(p.x, p.n) + .2) camp.places[kind] = null; }
  };

  let lines = true;
  // Sound is on, but browsers let it begin only after the first click or key.
  let begun = false;
  const begin = () => {
    if (!begun) { begun = true; sound.set(Number($('volume').value)); }
    else if (sound.wake()) for (const type of ['pointerup', 'keydown']) removeEventListener(type, begin, true);
  };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, begin, true);
  // A click silences the sound and brings it back as loud as it was.
  let loud = Number($('volume').value);
  const hear = volume => {
    if (volume) loud = volume;
    sound.set(volume);
    $('volume').value = volume;
    $('sound').setAttribute('aria-pressed', String(volume > 0));
  };
  $('sound').onclick = () => hear(Number($('volume').value) ? 0 : loud);
  $('volume').oninput = () => hear(Number($('volume').value));
  $('volume').onpointerup = () => $('volume').blur();              // the keys go back to walking
  // The colours of the trails: hidden, fading from afar, fading only close by, steady, or only around the viewer.
  const FADE = ['fade-far', 'fade-near', 'fade-none', 'fade-here'];
  const colour = (on, fade = uniforms.trailsNear.value) => {
    lines = on;
    uniforms.trailsOn.value = on ? 1 : 0;
    uniforms.trailsNear.value = fade;
    map.paint(on);
    $('trailEye').setAttribute('aria-pressed', String(on));
    FADE.forEach((id, i) => $(id).setAttribute('aria-checked', String(i === fade)));
  };
  $('trailEye').onclick = () => colour(!lines);
  FADE.forEach((id, i) => { $(id).onclick = () => colour(true, i); });

  // Zen: only the view. A way out shows up when the pointer moves.
  let calmDown;
  const zen = on => {
    document.body.classList.toggle('zen', on);
    open();
    map.resize(false);
    if (on) wake(); else document.body.classList.remove('awake');
  };
  const wake = () => {
    if (!document.body.classList.contains('zen')) return;
    document.body.classList.add('awake');
    clearTimeout(calmDown);
    calmDown = setTimeout(() => document.body.classList.remove('awake'), 2200);
  };
  $('zenEnd').onclick = () => zen(false);
  for (const type of ['pointermove', 'pointerdown']) addEventListener(type, wake);

  // A hiker can make camp.
  for (const kind of ['fire', 'tent', 'torch']) $(kind).onclick = e => {
    const there = camp.toggle(kind, controls.state.body, controls.state.heading), b = e.currentTarget;
    b.blur();
    if (there === undefined) b.animate([0, -5, 5, -3, 3, 0].map(x => ({transform: `translateX(${x}px)`})), 350);      // no room here
    else b.setAttribute('aria-pressed', String(there));
  };

  $('roast').onclick = e => { e.currentTarget.blur(); e.currentTarget.setAttribute('aria-pressed', String(camp.roast(controls.state))); };
  $('pet').onclick = e => { e.currentTarget.blur(); e.currentTarget.setAttribute('aria-pressed', String(petting.toggle())); };
  $('enter').onclick = e => { e.currentTarget.blur(); inside.use(); };
  $('dive').onclick = e => { e.currentTarget.blur(); controls.dive(); };
  // Each of these shows only where it can be used.
  const offer = (s, mode) => {
    const free = mode === 'hiker' && !s.travel, camping = free && !s.swimming && !inside.here, x = s.body.x, n = -s.body.z;
    const show = {fire: camping, tent: camping, torch: camping || free && s.diving || !s.travel && inside.here?.kind === 'cave', roast: camping && (camp.roasting || camp.warm(x, n)), dive: s.diving || controls.deep, enter: !s.travel && Boolean(inside.choice), pet: petting.on || Boolean(petting.choice)};
    for (const id in show) $(id).hidden = !show[id];
    $('camp').hidden = !Object.values(show).some(Boolean);
    for (const kind of ['fire', 'tent']) if (!camp.places[kind]) $(kind).setAttribute('aria-pressed', 'false');
    $('roast').setAttribute('aria-pressed', String(camp.roasting));
    $('pet').setAttribute('aria-pressed', String(petting.on));
    if (show.enter) $('enter').lastElementChild.textContent = inside.choice === 'in' ? 'Wejdź' : 'Wyjdź';
    $('dive').setAttribute('aria-pressed', String(s.diving));
    $('dive').lastElementChild.textContent = s.diving ? `Wypłyń · ${Math.max(0, terrain.water(x, n) - s.body.y - .7).toFixed(1).replace('.', ',')} m` : 'Zanurkuj';
  };

  // Menus above the bar: one at a time.
  const menus = {who: 'modes', names: 'nameMenu', trails: 'trailMenu', atlas: 'species', about: 'info', month: 'months'};
  const open = id => {
    if (id) { map.resize(false); $('keys').hidden = true; }
    for (const [button, menu] of Object.entries(menus)) {
      $(menu).hidden = button !== id;
      $(button).setAttribute('aria-expanded', String(button === id));
    }
    if (id === 'atlas') atlas.fill();
  };
  for (const [button, menu] of Object.entries(menus)) $(button).onclick = () => open($(menu).hidden && button);
  $('month').addEventListener('click', () => $('month').blur());
  $('info').querySelector('.close').onclick = () => open();
  canvas.addEventListener('pointerdown', () => open());
  const settings = createSettings(() => localStorage);
  const obey = () => {
    const {hint, slides: falls, animals: many} = settings.now;
    $('hint').setAttribute('aria-checked', String(hint === 1));
    for (const id of ['slides', 'animals']) [...$(id).children].forEach((b, i) => b.setAttribute('aria-checked', String(i === settings.now[id])));
    slides.often(falls);
    animals.many(many);
    life.many(many);
  };
  $('hint').onclick = () => { settings.set('hint', 1 - settings.now.hint); obey(); };
  for (const id of ['slides', 'animals']) [...$(id).children].forEach((b, i) => { b.onclick = () => { settings.set(id, i); obey(); }; });
  obey();
  for (const mode of MODES) $(mode).onclick = () => { controls.become(mode); open(); };

  // Names: what kinds, and how many.
  const chosen = new Set(Object.keys(GROUPS));
  let amount = 'some', named = true;
  const choose = () => {
    ui.choose(named ? [...chosen] : [], amount);
    [...$('groups').children].forEach(b => b.setAttribute('aria-pressed', String(b.value === 'all' ? chosen.size === Object.keys(GROUPS).length : chosen.has(b.value))));
    [...$('amount').children].forEach(b => b.setAttribute('aria-checked', String(b.value === amount)));
    $('eye').setAttribute('aria-pressed', String(named));
  };
  const option = (parent, value, text, handler) => {
    const b = document.createElement('button');
    b.value = value;
    b.textContent = text;
    b.onclick = () => { handler(); named = true; choose(); };
    $(parent).append(b);
    return b;
  };
  for (const [id, [text]] of Object.entries(AMOUNT)) option('amount', id, text, () => { amount = id; }).setAttribute('role', 'radio');
  option('groups', 'all', 'Wszystkie', () => {
    const full = chosen.size === Object.keys(GROUPS).length;
    chosen.clear();
    if (!full) Object.keys(GROUPS).forEach(g => chosen.add(g));
  });
  for (const [id, [text]] of Object.entries(GROUPS)) option('groups', id, text, () => { if (!chosen.delete(id)) chosen.add(id); });
  $('eye').onclick = () => { named = !named; choose(); };
  choose();

  $('mapClose').onclick = () => map.resize(false);
  const hold = $('forward');
  hold.onpointerdown = e => { hold.setPointerCapture(e.pointerId); controls.keys.add('touch-forward'); };
  hold.onpointerup = hold.onpointercancel = () => controls.keys.delete('touch-forward');

  // The atlas can take the hiker to what lives in this landscape: in the right month, to the nearest place, next to a flower, into a lake.
  const {seek, holds} = createSeek({species: kinds.species, terrain, flora, trails, trail, street, stream, buildings, bridges, snowLine: uniforms.snowLine});
  let quest = null, target, patience = 0;
  const wet = kind => kinds.species[kind].group === 'water' || kind === 'newt';
  const appear = kind => {
    const {x, n, yaw} = target, there = animals.spawn(controls.state.yaw, false, kind, yaw === undefined ? null : {x, n});
    if (there && yaw !== undefined) controls.look(LOOK(kind)[1]);
    return there;
  };
  const head = () => { const {group} = kinds.species[quest]; controls.goTo(target.x, target.n, 0, 0, wet(quest) ? 0 : group !== 'plant' && target.yaw === undefined ? undefined : distance(quest, group), undefined, target.yaw); };
  // On the spot: wait for the ground in full detail, and go on once if the species is not there after all or hidden.
  const met = dt => {
    const s = controls.state, {x, n, yaw} = target;
    // Something else was chosen on the way.
    if (s.mode !== 'hiker' || yaw !== undefined && Math.hypot(s.body.x - x, s.body.z + n) > 40) return true;
    if (wet(quest)) return s.swimming && (controls.dive(), true);
    const still = !controls.keys.size;
    if (still && !target.last && yaw !== undefined && !SPECIES[quest]?.soars) {
      if ((patience -= dt) > 0 && !terrain.fine(Math.floor(x / terrain.size), Math.floor(n / terrain.size))) return false;
      const other = !holds(quest, target) && seek(quest, x, n);
      target = {...other || target, last: true};
      if (other) { head(); return false; }
    }
    if (SPECIES[quest]) return appear(quest);
    if (still && kinds.species[quest].group === 'plant') controls.look(26);
    return true;
  };
  const visit = kind => {
    const {go, year} = kinds.species[kind], bloom = FLOWERS[kind]?.months, s = SPECIES[kind];
    return go && (() => {
      if (bloom ? !bloom.includes(month) : s?.months ? !during(s.months, month) : (year['sen zimowy'] || wet(kind) || kind === 'bilberry') && terrain.frozen) { month = bloom ? bloom[1] : s?.months ? s.months[0] + 1 : 7; turn(); }
      quest = kind;
      if (s) animals.expect(kind);
      life.expect(kind);
      controls.become('hiker');
      // Known places are for species that are not found near by in time.
      const {body} = controls.state;
      target = seek(kind, body.x, -body.z) || {x: go[0], n: go[1], yaw: go[2]};
      patience = 4;
      head();
    });
  };
  const atlas = createAtlas(kinds, $('species'), {ui, show: visit, picked: () => open(), hear: kind => sound.voice(kind, 0, 3),
    now: () => ({height: terrain.top(you.body.x, -you.body.z), month, lake: terrain.lake(you.body.x, -you.body.z)})});

  // Under a tree the others that grow at this height.
  const timber = (kind, h) => {
    const box = document.createElement('div'), title = document.createElement('p');
    box.className = 'others';
    title.textContent = 'Rosną tu też:';
    box.append(title, ...neighbours(h, kind).map(k => { const b = document.createElement('button'); b.textContent = atlas.name(k); b.onclick = () => timber(k, h); return b; }));
    atlas.card(kind, box);
  };
  const eyeAt = () => ({x: camera.position.x, n: -camera.position.z});
  canvas.addEventListener('pick', e => {
    const {x, y} = e.detail, ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    if (inside.here?.kind === 'cave') {
      const {cave} = inside.here, part = inside.part;
      return ui.card(part?.[0] || cave.n, [['kind', part && cave.n], ['kind', cave.about], ['desc', part?.[2]], ['desc', cave.d], ['desc', cave.rock.n]]);
    }
    if (inside.shut) {
      const {x, z} = controls.state.body, near = places.filter(p => ['hut', 'museum', 'landmark'].includes(p.k) && Math.hypot(p.x - x, p.y + z) < 45).sort((a, b) => Math.hypot(a.x - x, a.y + z) - Math.hypot(b.x - x, b.y + z))[0];
      return near && ui.show(near);
    }
    const alive = life.pick(ray) || flora.weeds(ray.ray.origin, ray.ray.direction, 25);
    if (alive) return atlas.card(alive);
    const lost = (controls.state.under || drained) && life.sunken.pick(ray);
    if (lost) return ui.card(lost.n, [['kind', lost.kind], ['desc', lost.d]], lost.link && ui.link('', 'Zdjęcia wraku →', lost.link));
    if (controls.state.under) return ui.show(null, {x: controls.state.body.x, n: -controls.state.body.z});
    const a = animals.pick(ray);
    if (!a) {
      // Flowers close by, unless a hill is in between.
      const hit = ui.hit(x, y), f = hit && Math.hypot(hit.x - eyeAt().x, hit.n - eyeAt().n) < 25 && flora.flowers.near(hit.x, hit.n, .45);
      if (f) return atlas.card(f.kind);
      if (hit && Math.hypot(hit.x - eyeAt().x, hit.n - eyeAt().n) < 12 && flora.growth.berry(hit.x, hit.n)) return atlas.card('bilberry');
      const wood = flora.timber(ray.ray.origin, ray.ray.direction, 150);
      return wood ? timber(wood, terrain.height(eyeAt().x, eyeAt().n)) : ui.pick(x, y);
    }
    atlas.card(a.kind);
    sound.voice(a.kind, 0, a.mesh.position.distanceTo(camera.position));
  });
  addEventListener('keydown', e => {
    if (e.target.closest?.('input')) return;
    if (e.code === 'KeyM') map.toggle();
    if (e.code === 'KeyE' && !e.repeat && inside.choice) inside.use();
    if (e.code === 'KeyG' && !e.repeat && (petting.on || petting.choice)) petting.toggle();
    if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey) zen(!document.body.classList.contains('zen'));
    if (e.code === 'Escape') { if (document.body.classList.contains('zen')) return zen(false); ui.hide(); map.resize(false); open(); }
  });

  // Slow machines get fewer pixels first, then shorter distances for plants and stones.
  // Loading and the first moments after a glide say nothing about the machine.
  let reach = 1, missing = 1;
  const pace = createPace([{get: () => ratio, set: v => renderer.setPixelRatio(ratio = v), low: Math.min(1, ratio)}, {get: () => reach, set: v => { terrain.reach = reach = v; }, low: .32}]);
  const keepUp = ms => { if (!document.hidden && ms <= 2500 && !missing && !controls.state.travel && performance.now() >= 12000) pace(ms); };

  const ink = createInk(renderer, ['compass', 'here', 'finder', 'skyPanel', 'tools', 'modes', 'nameMenu', 'trailMenu', 'species', 'info'].map($));
  const size = new T.Vector2();
  let shape, previous, slow = 1, env = {height: 1500, ridge: 0, above: 100, forest: false, stream: 999, fall: 999, lake: false};
  renderer.setAnimationLoop(now => {
    const dt = previous === undefined ? 0 : Math.min(.08, (now - previous) / 1000);
    if (previous !== undefined) keepUp(now - previous);
    previous = now;
    const s = controls.state, points = controls.focus(), eye = camera.position;
    if (weather.playing) dial.set(dial.hour + dt / 60);       // an hour in a minute
    const was = weather.name;
    if (weather.update(dt, cold(), calm())) relight();
    if (weather.name !== was) report();
    drain(dt);
    controls.update(dt);
    camp.update(dt, now / 1000, camera, renderer.getDrawingBufferSize(size), s);
    // Under the sea of clouds the day is grey.
    const sea = weather.now.sea, below = sea > 620 ? 1 - T.MathUtils.smoothstep(eye.y, sea - LAYER - 10, sea - 10) : 0;
    if (Math.abs(below - under) > .01 || below !== under && below % 1 === 0) { under = below; relight(); }
    const mode = s.travel ? s.travel.mode : s.mode;
    if (mode !== shape) {
      shape = mode;
      for (const m of MODES) $(m).setAttribute('aria-pressed', String(m === mode));
      $('who').textContent = $(mode).textContent;
    }
    uniforms.body.value.copy(s.body);
    // Inside a lake: how clear its water is, and what colour.
    if (Boolean(s.under) !== Boolean(uniforms.inLake.value.x)) {
      terrain.sunk = Boolean(s.under);
      camera.far = s.under ? 260 : 90000;
      camera.updateProjectionMatrix();
    }
    if (s.under) {
      const clear = terrain.lake(s.body.x, -s.body.z)?.clear || uniforms.inLake.value.w || 9;
      sunkIn(uniforms, s.under, clear, s.under - eye.y);
    } else uniforms.inLake.value.set(0, 0, 0, 0);
    // More work per frame while the first view or the end of a glide is being filled in.
    const rush = now < 9000 || s.travel ? 3 : 1;
    terrain.update(points, s.body.y, 4 * rush);
    missing = flora.update(points, eye, reach, 3.5 * rush, s.travel ? 0 : s.speed);
    buildings.update(points, eye, reach, 2);
    running(renderer.domElement.height, camera.fov, eye);
    bridges.update(eye);
    pave(eye);
    ride(dt, renderer.domElement.height, camera.fov, eye, cold());
    landmarks.update(renderer.domElement.height, camera.fov, eye);
    markers(camera, lines);
    const x = s.body.x, n = -s.body.z, ground = terrain.top(x, n);
    // The animals stand in the shade of mountains and trees too.
    const shade = terrain.light(x, n, s.body.y) * (s.body.y - ground < 12 && terrain.canopy(x, n) > 5 ? .45 : 1);
    sun.intensity += (Math.PI * shade - sun.intensity) * Math.min(1, dt * 5);
    const above = s.body.y - ground, winter = sky.uniforms.snowLine.value < 1600, flakes = winter || eye.y > sky.uniforms.snowLine.value;      // it snows where snow lies
    sky.uniforms.time.value = now / 1000;
    // Fog and far plane are handled by the shader; lambert objects use lights.
    inside.update(dt, eye);
    if (quest && !s.travel && met(dt)) quest = null;
    animals.update(dt, s.yaw, above, winter || weather.now.thunder > .5, s.mode === 'hiker' && !s.travel && !inside.here, month);
    petting.update(dt);
    life.update(dt, now / 1000, renderer.domElement.height, camera, s.mode === 'hiker' ? s.body : eye, s.diving);
    sound.update(dt, {...env, ...ebb > 0 && {stream: ebb < .3 ? env.stream : 999, fall: ebb < 1 && env.lake ? 60 : ebb < .3 ? env.fall : 999}, fire: Math.max(camp.near(x, n), rooms.fire * .5), swim: s.swimming, under: s.under > 0, inside: inside.shut?.kind, above, speed: s.travel ? 0 : s.speed, sun: light.up, month, winter, silent: !settings.now.animals, wind: weather.now.wind, rain: flakes ? 0 : weather.now.rain});
    if (!s.travel && !inside.shut) slides.update(dt, renderer.domElement.height);
    precipitation(now / 1000, s.under || inside.shut ? {...weather.now, rain: 0, snow: 0} : weather.now, flakes);
    drifting(dt, s.under || inside.shut ? 0 : weather.now.puffs, weather.now.wind, eye);
    storm(dt, weather.now.thunder, eye, s.yaw, size, s.under > 0);
    if ((slow += dt) > .35) {
      slow = 0;
      let stream = 999, fall = 999;
      for (const w of streams) {
        if (Math.abs(w.p[0][0] - x) < 2500 && Math.abs(w.p[0][1] - n) < 2500) stream = Math.min(stream, lineDistance(x, n, w.p));
      }
      for (const f of falls) fall = Math.min(fall, Math.hypot(f.x - x, f.y - n));
      // Is this a crest or a hollow, compared with the ground around?
      let around = 0;
      for (let a = 0; a < 8; a++) around += terrain.height(x + 180 * Math.sin(a * Math.PI / 4), n + 180 * Math.cos(a * Math.PI / 4)) / 8;
      env = {height: ground, ridge: T.MathUtils.smoothstep(ground - around, -25, 45), forest: terrain.canopy(x, n) > 4, stream, fall, lake: [0, 60, 200].some(r => [0, 1.6, 3.1, 4.7].some(a => terrain.level(x + r * Math.sin(a), n + r * Math.cos(a)) > 0))};
      if (!s.travel && !s.under && !inside.here) arrive(now / 1000, x, n, above);
      ui.refresh();
      map.draw();
      offer(s, mode);
    }
    shadows(camera, inside.here ? null : controls.trunk(), inside.shut ? [] : animals.living.map(a => a.mesh));
    inside.draw(renderer);
    ink(dt);
    ui.place();
    $('rose').style.transform = `rotate(${-s.yaw}rad)`;
  });
  $('loading').hidden = true;
  if (settings.now.hint) {
    $('keys').hidden = false;
    setTimeout(() => { $('keys').hidden = true; }, 14000);
  }
  if (import.meta.env.DEV || location.search.includes('debug')) {
    window.tatrarian = {T, lifts, roads, bridges, trail, stream, trails, streams, uniforms, buildings, weather, dial, scene, flora, camera, controls, terrain, animals, ui, places, camp, petting, life, renderer, sound, slides, caves, rooms, inside};
  }
}

start().catch(error => {
  console.error(error);
  $('loading').textContent = 'Nie udało się uruchomić widoku 3D.';
});
