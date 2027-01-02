// Wind, rain, splashes and stones are synthesised here; the animals, the steps and the stream are recordings.

// Clips in public/voices, <kind>1.mp3 and so on (cut by pipeline/voices.py): [how many, loudness].
export const CLIPS = {dunnock: [2, .16], ouzel: [2, .2], pipit: [2, .13], redstart: [1, .13], wren: [2, .16], tit: [2, .13], crested: [1, .2], goldcrest: [2, .09], robin: [2, .15], thrush: [2, .2],
  chaffinch: [2, .16], cuckoo: [2, .3], woodpecker: [1, .22], nutcracker: [2, .16], raven: [2, .3], owl: [2, .3], tengmalm: [1, .25], pygmy: [1, .2], marmot: [2, .2], chamois: [2, .15], deer: [3, .5],
  bear: [4, .3], fox: [4, .22], lynx: [3, .25], eagle: [2, .15], falcon: [2, .15]};
// Steps in public/voices, step_<ground>.mp3: eight in each, one every SLOT seconds; how loud they are.
export const STEPS = {grass: .19, forest: .09, gravel: .1, scree: .125, rock: .12, snow: .125, ice: .1, wade: .13, floor: .35};
const SLOT = .6;
const CRISP = {snow: 2.2, ice: 2.5};      // the crunch lies in the high tones, more of them are let through
const LOOP = 40;      // seconds of stream.mp3, which runs over by a tenth of a second at both ends
const SONG = 26;      // the same of the bush-crickets

// Who is heard without being seen: [months, ground in metres, in the forest (1), in the open (0) or both (2), sun (sine of its height), how often, how far away].
// The animals that are silent in the Tatras nearly all year (bear, lynx, fox, eagle, falcon) are missing here on purpose.
const NEAR = [30, 130], FAR = [120, 350];
const HEARD = {
  chaffinch: [[4, 7], [0, 1550], 1, [0, 1], 3, NEAR], tit: [[2, 10], [0, 1600], 1, [0, 1], 2, NEAR], goldcrest: [[3, 10], [0, 1550], 1, [0, 1], 2, NEAR], crested: [[1, 12], [800, 1600], 1, [.05, 1], 1, NEAR],
  robin: [[3, 10], [0, 1550], 1, [-.12, .3], 4, NEAR], thrush: [[3, 7], [0, 1500], 1, [-.12, .3], 4, NEAR], wren: [[3, 8], [0, 1700], 1, [0, 1], 2, NEAR], woodpecker: [[2, 5], [0, 1500], 1, [.05, 1], 1, FAR],
  cuckoo: [[5, 6], [0, 1300], 2, [-.05, 1], 1, FAR], nutcracker: [[7, 11], [900, 1800], 2, [.05, 1], 1, NEAR],
  dunnock: [[4, 7], [1300, 1900], 0, [-.05, 1], 3, NEAR], ouzel: [[4, 7], [1250, 1900], 2, [-.12, .5], 2, NEAR], redstart: [[4, 9], [1300, 2300], 0, [-.12, .6], 1, NEAR], pipit: [[4, 8], [1650, 2400], 0, [0, 1], 3, NEAR],
  marmot: [[5, 9], [1600, 2300], 0, [.1, 1], 1, FAR], raven: [[1, 12], [0, 2700], 2, [.02, 1], 1, FAR],
  owl: [[9, 4], [0, 1200], 1, [-1, -.1], 2, FAR], tengmalm: [[2, 5], [900, 1550], 1, [-1, -.1], 2, FAR], pygmy: [[9, 4], [800, 1550], 1, [-.25, .02], 1, NEAR],
  deer: [[9, 10], [0, 1550], 2, [-1, .15], 4, [300, 800]]
};
export const heard = ({month, height, forest, sun}) => Object.entries(HEARD).filter(([, [[from, to], [low, high], cover, [dark, light]]]) =>
  (from <= to ? month >= from && month <= to : month >= from || month <= to) && height >= low && height <= high && (cover === 2 || cover === Number(forest)) && sun >= dark && sun <= light);

const clamp = v => Math.max(0, Math.min(1, v)), fade = (v, from, to) => clamp((to - v) / (to - from));      // 1 up to `from`, 0 at `to`
// On warm evenings and at night the meadows are full of bush-crickets: a steady choir of Tettigonia cantans, and higher up
// too the single chirps of Pholidoptera. How loud each kind is, 0-1; months and heights after the records of GBIF in the Tatras.
export function crickets({month, height, forest, sun, rain, wind, above}) {
  const calm = fade(sun, -.1, .15) * fade(rain, 0, .3) * fade(wind, 1.3, 1.8) * fade(above, 20, 120) * (forest ? .4 : 1);
  return {cantans: calm * ({7: .6, 8: 1, 9: .5}[month] || 0) * fade(height, 1100, 1350), pholidoptera: calm * ({7: .5, 8: 1, 9: 1, 10: .5}[month] || 0) * fade(height, 1250, 1550)};
}
// Where they sit: [left or right, loudness], and how loud they are together.
const CHOIR = {cantans: [.021, [[-.6, 1], [.7, .6]]], pholidoptera: [.045, [[.45, 1], [-.75, .4]]]};

export function createSound() {
  let ctx, out, muffle, echoBus, animals, noise, layers, timer = 25, on = false;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function start() {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0;
    // Water lets only the low tones through.
    muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 20000;
    out.connect(muffle).connect(ctx.destination);
    // Forest and rocky cirques answer back: a soft tail, and a few blurred returns from the walls.
    echoBus = ctx.createGain();
    echoBus.gain.value = 0;
    const room = ctx.createConvolver(), {sampleRate: rate} = ctx, tail = ctx.createBuffer(2, rate * 3, rate);
    for (const side of [0, 1]) {
      const data = tail.getChannelData(side), walls = Array.from({length: 5}, () => [rnd(.25, 1.6), rnd(.03, .08)]);
      for (let i = 0, soft = 0; i < data.length; i++) {
        const t = i / rate;
        soft += (Math.random() * 2 - 1 - soft) * (.12 + .5 * Math.exp(-t * 2.5));      // the high tones die first
        data[i] = soft * Math.min(1, t / .02) * (Math.exp(-t * 4) + walls.reduce((sum, [at, wide]) => sum + .5 * Math.exp(-at * 1.6 - ((t - at) / wide) ** 2), 0));
      }
    }
    room.buffer = tail;
    echoBus.connect(room).connect(out);
    animals = ctx.createGain();
    animals.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + (Math.random() * 2 - 1) * .08) * .985;
      data[i] = brown + (Math.random() * 2 - 1) * .12;
    }
    const layer = (type, frequency, q, file) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out);
      if (file) load(file).then(water => { src.buffer = water; src.loopStart = .1; src.loopEnd = .1 + LOOP; src.start(0, rnd(0, LOOP)); levels.set(gain.gain, {value: 0, from: 0, at: 0, time: 1}); }, () => {});
      else { src.buffer = noise; src.start(0, rnd(0, 3)); }
      return {filter, gain: gain.gain};
    };
    layers = {wind: layer('lowpass', 450, .7), whistle: layer('bandpass', 900, 14), leaves: layer('highpass', 3200, .5),
      stream: layer('highpass', 90, .5, 'stream'), valley: layer('lowpass', 520, .4, 'stream'), fall: layer('lowpass', 900, .4), rain: layer('bandpass', 2200, .4), fire: layer('lowpass', 420, .5), lap: layer('bandpass', 420, .5)};
    for (const ground in STEPS) load(`step_${ground}`).then(eight => { paces[ground] = eight; }, () => {});
  }

  // Firefox does not follow the level of a sound that is not playing yet and would begin it at full loudness,
  // so every change starts from a value worked out here.
  const levels = new Map();
  function level(param, value, time = .6) {
    const now = ctx.currentTime, last = levels.get(param), from = last ? last.value + (last.from - last.value) * Math.exp((last.at - now) / last.time) : param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
    param.setTargetAtTime(value, now, time);
    levels.set(param, {value, from, at: now, time});
  }

  // The same song from several places at once, each at a moment of its own. Loaded on the first warm night.
  const choirs = {};
  function choir(kind) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(animals);
    load(kind).then(song => {
      for (const [pan, loud] of CHOIR[kind][1]) {
        const src = ctx.createBufferSource(), amp = ctx.createGain(), side = ctx.createStereoPanner();
        Object.assign(src, {buffer: song, loop: true, loopStart: .1, loopEnd: .1 + SONG});
        src.playbackRate.value = rnd(.97, 1.03);
        amp.gain.value = loud;
        side.pan.value = pan;
        src.connect(amp).connect(side).connect(gain);
        src.start(0, rnd(.1, SONG));
      }
      levels.set(gain.gain, {value: 0, from: 0, at: 0, time: 1});
    }, () => {});
    return gain.gain;
  }

  // One gliding tone: the building block of every voice.
  function tone({at = 0, f, to = f, dur, gain = .1, type = 'sine', pan = 0, vibrato = 0, rate = 30, filter, echo = 1}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), amp = ctx.createGain(), side = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (vibrato) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = rate;
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur);
    }
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + Math.min(.03, dur / 3));
    amp.gain.setTargetAtTime(0, t + dur * .7, dur * .1);
    let node = osc;
    if (filter) {
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = filter;
      node = osc.connect(f2);
    }
    side.pan.value = pan;
    node.connect(amp).connect(side).connect(out);
    if (echo) side.connect(echoBus);
    osc.start(t);
    osc.stop(t + dur + .1);
  }

  function click({at = 0, f = 2000, q = 3, dur = .04, gain = .2, pan = 0, dry}) {
    const t = ctx.currentTime + at, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    const amp = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = f;
    filter.Q.value = q;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(.001, t + dur);
    side.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(filter).connect(amp).connect(side).connect(out);
    if (!dry) side.connect(echoBus);
    src.start(t, rnd(0, 3), dur + .05);
  }

  const paces = {};
  let pace = 0;
  const loaded = {}, load = file => loaded[file] ??= fetch(`voices/${file}.mp3`).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data));
  // A recording; far: metres to the animal. With the distance its voice grows quiet and dull, and more of it comes back from the slopes.
  async function voice(kind, pan = 0, far = 10) {
    if (!CLIPS[kind]) return 0;
    const [count, gain] = CLIPS[kind], file = kind + (1 + Math.floor(Math.random() * count));
    let buffer;
    try { buffer = await load(file); } catch { delete loaded[file]; return 0; }
    const src = ctx.createBufferSource(), air = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner(), back = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rnd(.985, 1.015);
    air.type = 'lowpass';
    air.frequency.value = 14000 / (1 + far / 110);
    amp.gain.value = gain * rnd(.7, 1.1) / (1 + far / 12);
    side.pan.value = pan;
    back.gain.value = .5 + far / 60;
    src.connect(air).connect(amp).connect(side).connect(animals);
    side.connect(back).connect(echoBus);
    src.start();
    return buffer.duration;
  }

  // One step: any of the eight recorded on this ground but the last one, never twice at the same pitch and loudness.
  function step(ground, weight, pan) {
    if (!paces[ground]) return;
    const src = ctx.createBufferSource(), soft = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner(), back = ctx.createGain();
    pace = (pace + 1 + Math.floor(rnd(0, 7))) % 8;
    src.buffer = paces[ground];
    src.playbackRate.value = rnd(.93, 1.05);
    // A light step is duller as well as quieter.
    soft.type = 'lowpass';
    soft.frequency.value = (1400 + 3000 * weight) * (CRISP[ground] || 1);
    amp.gain.value = STEPS[ground] * weight * rnd(.7, 1);
    side.pan.value = pan;
    back.gain.value = .3;
    src.connect(soft).connect(amp).connect(side).connect(out);
    side.connect(back).connect(echoBus);
    src.start(0, pace * SLOT + .03, SLOT - .04);
  }
  // A rush of water: noise that swells and dies away while its colour moves from f[0] through f[1] to f[2].
  function rush({at = 0, type = 'bandpass', f, q = .5, rise, dur, gain, pan = 0}) {
    const t = ctx.currentTime + at, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = noise;
    src.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f[0], t);
    filter.frequency.exponentialRampToValueAtTime(f[1], t + rise);
    filter.frequency.exponentialRampToValueAtTime(f[2], t + dur);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + rise);
    amp.gain.setTargetAtTime(0, t + rise, (dur - rise) / 4);
    side.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(filter).connect(amp).connect(side).connect(out);
    src.start(t, rnd(0, 3));
    src.stop(t + dur + .1);
  }
  // Drops falling back, fewer and fewer.
  function drops(count, from, to, gain, pan) {
    for (let i = 0; i < count; i++) {
      const k = Math.random() ** 1.7;
      click({at: from + (to - from) * k, f: rnd(700, 3400), q: rnd(1, 3), dur: rnd(.015, .06), gain: gain * rnd(.25, 1) * (1 - .6 * k), pan: pan + rnd(-.35, .35), dry: true});
    }
  }
  function splash(force, pan = 0) {
    rush({type: 'lowpass', f: [900, 1500, 260], rise: .025, dur: .5 + .6 * force, gain: .4 + .8 * force, pan});
    rush({at: .02, f: [1500, 3200, 1300], rise: .05, dur: .4 + .7 * force, gain: .25 + .6 * force, pan});
    drops(8 + force * 26, .1, .6 + force * .9, .12 + .2 * force, pan);
  }
  // Swimming: the arms part the water quietly, the legs push it away harder.
  function stroke(force, kick, pan = 0) {
    const loud = (.6 + .4 * force) * rnd(.8, 1.15), tone_ = rnd(.88, 1.14), f = (...a) => a.map(v => v * tone_);
    if (kick) {
      rush({type: 'lowpass', f: f(260, 720, 200), rise: .13, dur: 1.15, gain: .5 * loud, pan});
      rush({at: .04, f: f(800, 1700, 700), rise: .16, dur: .95, gain: .3 * loud, pan});
      drops(7, .25, 1.1, .07 * loud, pan);
    } else {
      rush({type: 'lowpass', f: f(220, 520, 190), rise: .24, dur: 1, gain: .34 * loud, pan: pan - .15});
      rush({at: .06, f: f(900, 1500, 800), rise: .26, dur: .85, gain: .15 * loud, pan: pan + .15});
      drops(5, .35, 1, .05 * loud, pan);
    }
  }

  // An avalanche: a deep roar that swells and dies away.
  function rumble(seconds, loud, delay, pan) {
    for (const [type, f, to, gain] of [['lowpass', 70, 190, 2.6], ['bandpass', 420, 900, .35]]) {
      const t = ctx.currentTime + delay, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner();
      src.buffer = noise;
      src.loop = true;
      filter.type = type;
      filter.frequency.setValueAtTime(f, t);
      filter.frequency.linearRampToValueAtTime(to, t + seconds * .5);
      filter.frequency.linearRampToValueAtTime(f, t + seconds);
      amp.gain.setValueAtTime(.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain * loud, t + seconds * .45);
      amp.gain.exponentialRampToValueAtTime(.0001, t + seconds);
      side.pan.value = pan;
      src.connect(filter).connect(amp).connect(side).connect(out);
      side.connect(echoBus);
      src.start(t, rnd(0, 3));
      src.stop(t + seconds + .1);
    }
  }

  // Seconds of silence between two voices: long and uneven, shortest at dawn and dusk in spring.
  function pause({sun, month, height}) {
    const spring = month > 3 && month < 8, mean = (sun < -.12 ? 220 : spring && sun < .25 ? 50 : spring ? 85 : month > 10 || month < 3 ? 190 : 130) * (height > 1750 ? 1.5 : 1);
    return 18 + Math.min(4, -Math.log(1 - Math.random())) * mean;
  }

  return {
    get on() { return on; },
    // How loud, from 0 to 1.
    async set(volume) {
      const first = !ctx;
      if (first) start();
      on = volume > 0;
      // The very first sound rises slowly out of the silence.
      level(out.gain, volume * volume * 1.6, first ? 1.5 : .1);
      await ctx.resume();
    },
    // Some first keys do not count for the browser: try again until it plays. Returns whether it does.
    wake() {
      if (on && ctx.state !== 'running') ctx.resume();
      return ctx.state === 'running';
    },
    // Air leaves the diver's mouth.
    bubbles() { if (on) for (let i = 0; i < 9; i++) { const f = rnd(190, 420); tone({at: i * .075 + rnd(0, .05), f, to: f * rnd(1.5, 2.3), dur: rnd(.05, .11), gain: rnd(.05, .13), pan: rnd(-.2, .2), echo: 0}); } },
    // env: {height, ridge (0 in a hollow, 1 on a crest), above, speed, forest, stream, fall, fire, swim, under, sun, winter, silent (no animals), wind, rain}
    // Nothing plays without a reason: in a sheltered place on a fine day it is quiet between the birds.
    update(dt, env) {
      if (!on) return;
      // Walls keep the weather out: in a cave there are only drops and their echo.
      const cave = env.inside === 'cave', out = cave ? .04 : env.inside ? .3 : 1;
      if (env.inside) env = {...env, wind: Math.min(env.wind, 1.25) , speed: 0, above: 0, forest: true, fall: cave ? 9999 : env.fall * 2, stream: cave ? 9999 : env.stream * 2, rain: env.rain * out};
      level(muffle.frequency, env.under ? 480 : env.inside === 'house' ? 900 : 20000, .08);
      const t = ctx.currentTime + 24, high = clamp((env.height - 1300) / 900), storm = clamp(env.wind - 1.25);
      // Gusts come and go; only in bad weather there are no lulls between them. The first seconds are a lull.
      const gust = clamp(.25 + .5 * Math.sin(t * .23) + .35 * Math.sin(t * .61 + 1) + .15 * Math.sin(t * 1.7 + 2) + (env.wind - 1) * .7);
      const blow = (high * (.2 + .8 * env.ridge) * clamp(env.wind - .3) * .32 + storm * .36) * (env.forest ? .4 : 1) * gust, flight = env.above > 3 ? clamp((env.speed - 14) / 60) * .045 : 0;
      level(layers.wind.gain, blow + flight, flight ? 2.5 : .9);
      level(layers.wind.filter.frequency, 190 + 170 * high + 240 * gust, 1);
      level(layers.whistle.gain, clamp(high * env.ridge - .5) * clamp(env.wind - .9) * gust * gust * .3 * (env.forest ? 0 : 1), 1);
      level(layers.whistle.filter.frequency, 600 + 350 * Math.sin(t * .23) ** 2, 1.5);
      level(layers.leaves.gain, env.forest && env.above < 40 ? .012 * gust * clamp(env.wind - .8) : 0, 1);
      level(layers.rain.gain, env.winter || env.above > 200 ? 0 : env.rain * .1);
      // Running water is heard close by, a waterfall from further away.
      const near = (d, reach) => clamp(1 - Math.hypot(d, env.above) / reach) ** 2;
      level(layers.stream.gain, near(env.stream, 45) * (env.winter ? .03 : .13) * (.85 + .15 * Math.sin(t * 2.3) * Math.sin(t * .9)));
      // Far below in the valley water is heard from everywhere, faintly.
      level(layers.valley.gain, (cave ? 0 : clamp(1 - Math.hypot(env.stream, env.above) / 1500)) * (env.winter ? .3 : 1) * .02 * (.8 + .2 * Math.sin(t * .31)), 1.5);
      level(layers.fall.gain, near(env.fall, 260) * (env.winter ? .06 : .3));
      level(layers.lap.gain, env.swim && !env.under ? .06 + .03 * Math.sin(t * 1.7) + .02 * Math.sin(t * 2.9 + 1) : 0, .4);
      // The fire hums and its wood cracks.
      level(layers.fire.gain, env.fire * (.14 + .04 * Math.sin(t * 5.3) * Math.sin(t * 2.1)), .2);
      if (env.fire > .02 && Math.random() < dt * 6) for (let i = 0, k = Math.random() < .25 ? 5 : 1; i < k; i++) click({at: i * rnd(.01, .05), f: rnd(1300, 5200), q: 1.6, dur: rnd(.008, .03), gain: env.fire * rnd(.15, .8), pan: rnd(-.25, .25), dry: true});
      level(echoBus.gain, cave ? .9 : env.forest ? .25 : .2 + .5 * high, 1);
      level(animals.gain, cave || env.under ? 0 : env.inside ? .3 : 1);
      const singing = env.silent ? {} : crickets(env);
      for (const kind in CHOIR) if (singing[kind] || choirs[kind]) level(choirs[kind] ??= choir(kind), (singing[kind] || 0) * CHOIR[kind][0] * (.8 + .2 * Math.sin(t * .17)), 2.5);
      if (cave && Math.random() < dt * .55) { const f = rnd(700, 1900), loud = rnd(.015, .07); for (let i = 0, k = Math.random() < .3 ? 2 : 1; i < k; i++) tone({at: i * rnd(.12, .3), f, to: f * rnd(1.25, 1.7), dur: rnd(.03, .07), gain: loud / (1 + i), pan: rnd(-.8, .8), echo: 1}); }
      if ((timer -= dt) < 0) {
        timer = pause(env);
        // They keep quiet in bad weather.
        if (!env.silent && env.above < 80 && !env.under && !env.inside && !env.rain && env.wind < 1.8) {
          const list = heard(env);
          let r = Math.random() * list.reduce((sum, [, rule]) => sum + rule[4], 0);
          const chosen = list.find(([, rule]) => (r -= rule[4]) <= 0);
          if (chosen) voice(chosen[0], rnd(-.8, .8), rnd(...chosen[1][5])).then(long => { timer += long; });
        }
      }
    },
    thunder(distance) {
      if (!on) return;
      const delay = distance / 343, near = Math.max(0, 1 - distance / 5500), long = 2.5 + distance / 900, count = 14;
      // From close by a crack comes first; from afar only the low rolling is left.
      if (near > .55) for (let i = 0; i < 4; i++) click({at: delay + i * rnd(.03, .09), f: rnd(500, 1500), q: .5, dur: rnd(.12, .35), gain: 1.3 * near, pan: rnd(-.3, .3)});
      for (let i = 0; i < count; i++) {
        const t = i / count;
        click({at: delay + t * long + rnd(0, .3), f: rnd(45, 110 + 150 * near), q: .6, dur: rnd(.9, 2.2), gain: (.45 + .8 * near) * (1 - t * .8) * rnd(.6, 1.2), pan: rnd(-.6, .6)});
      }
    },
    step(...a) { if (on) step(...a); },
    splash(...a) { if (on) splash(...a); },
    stroke(...a) { if (on) stroke(...a); },
    rumble(...a) { if (on) rumble(...a); },
    // A stone hitting rock.
    knock(loud, delay, pan) { if (on) { click({at: delay, f: rnd(180, 420), q: 1.4, dur: rnd(.08, .2), gain: 1.6 * loud, pan}); click({at: delay + .01, f: rnd(700, 1900), q: 2, dur: rnd(.04, .1), gain: .8 * loud, pan}); } },
    voice(...a) { if (on) voice(...a); }
  };
}
