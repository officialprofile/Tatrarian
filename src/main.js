import * as T from 'three';
import '@fontsource-variable/inter';
import './style.css';
import {createTerrain} from './terrain.js';
import {createLinePainter, createMarkers} from './lines.js';
import {createSky} from './sky.js';
import {createFlora} from './flora.js';
import {FLOWERS} from './flowers.js';
import {createControls, MODES} from './controls.js';
import {createPlaces, GROUPS, AMOUNT} from './places.js';
import {createMinimap} from './minimap.js';
import {createSound} from './sound.js';
import {createSlides} from './slides.js';
import {createWildlife, SPECIES} from './wildlife.js';
import {lineDistance, sunDirection} from './geo.js';
import {MONTHS} from './season.js';
import {decode, distanceIndex} from './paths.js';
import {createStreams} from './water.js';
import {createPaving} from './paving.js';
import {createBuildings} from './buildings.js';
import {createBridges} from './bridges.js';
import {createLifts} from './lifts.js';
import {createLandmarks} from './landmarks.js';
import {shadingUniforms, LAYER} from './shading.js';
import {WEATHER, createWeather, createPrecipitation, tatraTime, weatherNow} from './weather.js';
import {createDial} from './dial.js';
import {createCamp} from './camp.js';
import {createShadows} from './shadows.js';
import {createGallery} from './gallery.js';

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

  const [places, valleys, trails, streams, roads, lifts, marks] = await Promise.all(['places', 'valleys', 'trails', 'streams', 'roads', 'lifts', 'marks'].map(json));
  for (const t of trails) t.s = t.s.map(decode);
  for (const w of streams) { w.p = decode(w.p); w.w = w.w.map(v => v / 10); }
  for (const list of Object.values(roads.lines)) list.forEach((r, i) => { list[i] = {p: decode(r.slice(1)), w: [r[0] / 10, r[0] / 10]}; });
  for (const list of Object.values(roads.areas)) list.forEach((a, i) => { list[i] = decode(a); });
  const {gravel, rail, paved, asphalt} = roads.lines, street = distanceIndex([...paved, ...asphalt], 50000);
  const loose = distanceIndex([...trails.flatMap(t => t.s.map(p => ({p, w: [1.4, 1.4]}))), ...gravel, ...rail], 50000), trail = (x, n) => Math.min(loose(x, n), street(x, n));
  const stream = distanceIndex(streams, 50000);
  const uniforms = Object.assign(sky.uniforms, shadingUniforms());
  const pave = createPaving(uniforms, paved, roads.areas.paved, rail);
  const terrain = await createTerrain(scene, uniforms, createLinePainter(trails, streams, roads));
  const flora = createFlora(scene, terrain, uniforms, {trail, street, stream});
  const running = createStreams(scene, terrain, uniforms, streams, flora.solid);
  const buildings = await createBuildings(scene, terrain, uniforms);
  const bridges = createBridges(scene, terrain, uniforms, roads.bridges), ride = createLifts(scene, terrain, uniforms, lifts), landmarks = createLandmarks(scene, terrain, uniforms, buildings, marks), {solid} = flora;
  terrain.deck = bridges.deck;
  // Feet stand on bridges too, unless they are at height y well below.
  flora.solid = (x, n, y = Infinity) => { const deck = bridges.deck(x, n); return deck > y + .9 ? solid(x, n) : Math.max(solid(x, n), deck); };
  const markers = createMarkers(scene, terrain, trails, street);
  const sound = createSound();
  // What is under the feet, for the sound of a step.
  const underfoot = (x, n) => {
    const y = terrain.height(x, n), g = terrain.cover(x, n), frozen = terrain.frozen;
    if (terrain.deck(x, n) > y) return 'rock';
    if (terrain.water(x, n) > y + .04) return frozen ? 'ice' : 'wade';
    if (stream(x, n) < 0 && !frozen) return 'wade';
    if (y > uniforms.snowLine.value) return 'snow';
    if (flora.solid(x, n) > y + .08) return 'rock';
    if (street(x, n) < 0) return 'rock';
    if (trail(x, n) < .2) return 'gravel';
    return g === 4 ? 'scree' : g === 5 ? 'rock' : terrain.canopy(x, n) > 4 ? 'forest' : 'grass';
  };
  const controls = createControls(canvas, camera, scene, terrain, flora, buildings, bridges, uniforms, {
    onStep: (who, weight, x, n, pan) => sound.step(underfoot(x, n), weight, pan),
    onSplash: force => sound.splash(force),
    onStroke: (force, kick) => sound.stroke(force, kick, Math.random() * .3 - .15)
  });
  const camp = createCamp(scene, terrain, flora, buildings, uniforms, controls.bodies.hiker, (x, n) => Math.min(stream(x, n), trail(x, n))), {push} = flora;
  // Crosses and towers, the fire and the tent stand in the way like stones do.
  flora.push = (p, gap, ...more) => camp.push(landmarks.push(push(p, gap, ...more), gap), gap);
  const ui = createPlaces({places, valleys, trails, marks, terrain, camera, controls, gallery: createGallery($('gallery')),
    dom: {labels: $('labels'), search: $('search'), results: $('results'), card: $('card'), panels: ['tools', 'skyPanel', 'mapBox', 'finder'].map($)}});
  const map = createMinimap($('mapBox'), $('map'), terrain, trails, controls);
  const animals = createWildlife(scene, terrain, flora, buildings, uniforms, camera, {onAppear: kind => sound.voice(kind, Math.random() - .5)});
  const slides = createSlides(scene, terrain, uniforms, camera, controls.state.body, sound);
  const shadows = createShadows(renderer, uniforms);
  const falls = places.filter(p => p.k === 'waterfall');

  // Start above Morskie Oko, looking towards Rysy.
  const find = (name, kind) => places.find(p => p.n === name && p.k === kind);
  const lake = find('Morskie Oko', 'lake') || {x: 28000, y: 13000};
  const rysy = find('Rysy', 'peak') || {x: lake.x + 800, y: lake.y - 2500};
  const you = controls.state, yaw = you.yaw = you.heading = Math.atan2(rysy.x - lake.x, rysy.y - lake.y);
  const from = {x: lake.x - Math.sin(yaw) * 1300, n: lake.y - Math.cos(yaw) * 1300};
  you.body.set(from.x, Math.max(terrain.height(from.x, from.n) + 90, terrain.top(lake.x, lake.y) + 420), -from.n);
  you.pitch = -.14;

  let month = 7, light, nextFlash = 5, under = 0, shadowed = null;
  const weather = createWeather('sun'), cold = () => MONTHS[month - 1].snow < 1500, calm = () => (month > 8 || month < 4) && dial.hour > 4 && dial.hour < 11;
  const relight = () => {
    light = sky.set(dial.hour, month, weather.now, under);
    document.body.classList.toggle('night', light.day < .45);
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
    b.textContent = w.icon;
    b.title = w.n;
    b.setAttribute('aria-label', w.n);
    b.onclick = () => { weather.set(id); report(); };
    $('weather').append(b);
  }
  const report = () => {
    Object.keys(WEATHER).forEach((id, i) => $('weather').children[i].setAttribute('aria-pressed', String(id === weather.name)));
    $('flow').setAttribute('aria-pressed', String(weather.playing));
  };
  // One button for everything that changes by itself: the time of day and the weather.
  $('flow').onclick = () => { weather.playing = !weather.playing; report(); };
  report();
  $('month').append(...MONTHS.map((m, i) => new Option(m.n, i + 1, false, i + 1 === month)));
  const turn = () => { relight(); dial.paint(); flora.flowers.season(month); };
  $('month').onchange = e => { month = Number(e.target.value); turn(); };
  turn();
  // The season, the hour and the weather that are in the Tatras now; they stay until time is let go.
  $('now').onclick = async () => {
    const b = $('now'), text = b.textContent, now = tatraTime(new Date());
    month = now.month;
    $('month').value = month;
    dial.set(now.hour, false);
    turn();
    weather.playing = false;
    b.disabled = true;
    try { weather.set(await weatherNow()); } catch { b.textContent = 'brak połączenia'; setTimeout(() => { b.textContent = text; }, 3000); }
    b.disabled = false;
    report();
  };

  const toggle = (id, handler) => {
    $(id).onclick = async () => {
      const value = await handler();
      $(id).setAttribute('aria-pressed', String(value));
    };
  };
  let lines = true;
  // Sound is on, but browsers let it begin only after the first click or key.
  let begun = false;
  const begin = () => {
    if (!begun) { begun = true; sound.toggle(); }
    else if (sound.wake()) for (const type of ['pointerup', 'keydown']) removeEventListener(type, begin, true);
  };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, begin, true);
  toggle('sound', () => sound.toggle());
  // The colours of the trails: hidden, fading away close by, or steady.
  const colour = (on, steady = uniforms.trailsNear.value > 0) => {
    lines = on;
    uniforms.trailsOn.value = on ? 1 : 0;
    uniforms.trailsNear.value = steady ? 1 : 0;
    map.paint(on);
    $('trailEye').setAttribute('aria-pressed', String(on));
    $('fading').setAttribute('aria-checked', String(!steady));
    $('steady').setAttribute('aria-checked', String(steady));
  };
  $('trailEye').onclick = () => colour(!lines);
  $('fading').onclick = () => colour(true, false);
  $('steady').onclick = () => colour(true, true);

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

  $('sit').onclick = () => { $('sit').blur(); controls.sit(); };
  // After sunset a hiker can make camp.
  for (const kind of ['fire', 'tent', 'torch']) $(kind).onclick = e => {
    const there = camp.toggle(kind, controls.state.body, controls.state.heading), b = e.currentTarget;
    b.blur();
    if (there === undefined) b.animate([0, -5, 5, -3, 3, 0].map(x => ({transform: `translateX(${x}px)`})), 350);      // no room here
    else b.setAttribute('aria-pressed', String(there));
  };

  // Menus above the bar: one at a time.
  const menus = {who: 'modes', names: 'nameMenu', trails: 'trailMenu', about: 'info'};
  const open = id => {
    if (id) map.resize(false);
    for (const [button, menu] of Object.entries(menus)) {
      $(menu).hidden = button !== id;
      $(button).setAttribute('aria-expanded', String(button === id));
    }
  };
  for (const [button, menu] of Object.entries(menus)) $(button).onclick = () => open($(menu).hidden && button);
  $('info').querySelector('.close').onclick = () => open();
  canvas.addEventListener('pointerdown', () => open());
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

  const eyeAt = () => ({x: camera.position.x, n: -camera.position.z});
  canvas.addEventListener('pick', e => {
    const {x, y} = e.detail, ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    const a = animals.pick(ray);
    if (!a) {
      // Flowers close by, unless a hill is in between.
      const hit = ui.hit(x, y), f = hit && Math.hypot(hit.x - eyeAt().x, hit.n - eyeAt().n) < 25 && flora.flowers.near(hit.x, hit.n, .45);
      if (!f) return ui.pick(x, y);
      const s = FLOWERS[f.kind];
      return ui.card(s.n, [['kind', s.latin], ['desc', s.d]]);
    }
    const s = SPECIES[a.kind];
    ui.card(s.n, [['kind', s.latin], ['desc', s.d]]);
    sound.voice(a.kind);
  });
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,select')) return;
    if (e.code === 'KeyM') map.toggle();
    if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey) zen(!document.body.classList.contains('zen'));
    if (e.code === 'Escape') { if (document.body.classList.contains('zen')) return zen(false); ui.hide(); map.resize(false); open(); }
  });

  // Slow machines get fewer pixels first, then shorter distances for plants and stones.
  // Loading and the first moments after a glide say nothing about the machine.
  let reach = 1, frames = 0, spent = 0, missing = 1;
  const keepUp = ms => {
    if (document.hidden || ms > 2500 || missing || controls.state.travel || performance.now() < 12000) return;
    spent += ms;
    if (++frames < 90 && spent < 5000) return;
    if (spent / frames > 27) {
      if (ratio > 1) renderer.setPixelRatio(ratio = Math.max(1, ratio * .75));
      else if (reach > .4) terrain.reach = reach *= .75;
    }
    frames = spent = 0;
  };

  const size = new T.Vector2();
  let shape, previous, slow = 1, env = {height: 1500, above: 100, forest: false, stream: 999, fall: 999};
  renderer.setAnimationLoop(now => {
    const dt = previous === undefined ? 0 : Math.min(.08, (now - previous) / 1000);
    if (previous !== undefined) keepUp(now - previous);
    previous = now;
    const s = controls.state, points = controls.focus(), eye = camera.position;
    if (weather.playing) dial.set(dial.hour + dt / 60);       // an hour in a minute
    const was = weather.name;
    if (weather.update(dt, cold(), calm())) relight();
    if (weather.name !== was) report();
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
      $('sit').hidden = mode === 'ghost';
    }
    const seated = String(s.seated || s.perched || Boolean(s.travel?.low));
    if ($('sit').getAttribute('aria-pressed') !== seated) $('sit').setAttribute('aria-pressed', seated);
    uniforms.body.value.copy(s.body);
    // More work per frame while the first view or the end of a glide is being filled in.
    const rush = now < 9000 || s.travel ? 3 : 1;
    terrain.update(points, s.body.y, 4 * rush);
    missing = flora.update(points, eye, reach, 3.5 * rush);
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
    const above = s.body.y - ground, winter = sky.uniforms.snowLine.value < 1600;
    sky.uniforms.time.value = now / 1000;
    // Fog and far plane are handled by the shader; lambert objects use lights.
    animals.update(dt, s.yaw, above, winter || weather.now.thunder > .5, mode === 'ghost');
    sound.update(dt, {...env, fire: camp.near(x, n), swim: s.swimming, above, sun: light.up, winter, wind: weather.now.wind, rain: weather.now.rain});
    if (!s.travel) slides.update(dt, renderer.domElement.height);
    precipitation(now / 1000, weather.now, winter);
    const flash = sky.uniforms.flash;
    flash.value = Math.max(0, flash.value - dt * 5);
    if (weather.now.thunder > .6 && (nextFlash -= dt) < 0) {
      nextFlash = 4 + Math.random() * 12;
      flash.value = 1;
      sound.thunder(300 + Math.random() * 2500);
    }
    if ((slow += dt) > .35) {
      slow = 0;
      let stream = 999, fall = 999;
      for (const w of streams) {
        if (Math.abs(w.p[0][0] - x) < 2500 && Math.abs(w.p[0][1] - n) < 2500) stream = Math.min(stream, lineDistance(x, n, w.p));
      }
      for (const f of falls) fall = Math.min(fall, Math.hypot(f.x - x, f.y - n));
      env = {height: ground, forest: terrain.canopy(x, n) > 4, stream, fall};
      ui.refresh();
      map.draw();
      for (const kind of ['fire', 'tent']) if (!camp.places[kind]) $(kind).setAttribute('aria-pressed', 'false');
      $('camp').hidden = mode !== 'hiker' || Boolean(s.travel) || s.swimming || light.up > .02 && !camp.torch && !camp.places.fire && !camp.places.tent;
    }
    shadows(camera, controls.trunk(), animals.living.map(a => a.mesh));
    renderer.render(scene, camera);
    ui.place();
    $('rose').style.transform = `rotate(${-s.yaw}rad)`;
  });
  $('loading').hidden = true;
  if (import.meta.env.DEV || location.search.includes('debug')) {
    window.tatrarian = {T, lifts, roads, bridges, trail, stream, trails, streams, uniforms, buildings, weather, dial, scene, flora, camera, controls, terrain, animals, ui, places, camp, renderer, sound, slides};
  }
}

start().catch(error => {
  console.error(error);
  $('loading').textContent = 'Nie udało się uruchomić widoku 3D.';
});
