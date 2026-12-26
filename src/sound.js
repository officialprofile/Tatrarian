// Wind, forest, water, steps and a few voices are synthesised here; most animals are recordings.

// Clips in public/voices, <kind>1.mp3 and so on (cut by pipeline/voices.py): [how many, loudness].
export const CLIPS = {bear: [4, 1], deer: [2, .9], fox: [4, .6], lynx: [3, .7], marmot: [3, .7], chamois: [2, .6], raven: [2, .55], eagle: [2, .4], falcon: [2, .4], nutcracker: [3, .4],
  owl: [2, .6], cuckoo: [2, .5], chaffinch: [3, .4], tit: [2, .3], woodpecker: [1, .7], pipit: [2, .3]};

export function createSound() {
  let ctx, out, muffle, echoBus, noise, layers, timer = 0, on = false;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = v => Math.max(0, Math.min(1, v));

  function start() {
    ctx = new AudioContext();
    out = ctx.createGain();
    // Water lets only the low tones through.
    muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 20000;
    out.connect(muffle).connect(ctx.destination);
    // Rocky cirques answer back.
    echoBus = ctx.createGain();
    echoBus.gain.value = 0;
    const delay = ctx.createDelay(2), feedback = ctx.createGain(), dull = ctx.createBiquadFilter();
    delay.delayTime.value = .43;
    feedback.gain.value = .35;
    dull.type = 'lowpass';
    dull.frequency.value = 2500;
    echoBus.connect(delay);
    delay.connect(dull);
    dull.connect(out);
    dull.connect(feedback);
    feedback.connect(delay);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      brown = (brown + (Math.random() * 2 - 1) * .08) * .985;
      data[i] = brown + (Math.random() * 2 - 1) * .12;
    }
    const layer = (type, frequency, q) => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(out);
      src.start(0, Math.random() * 3);
      return {filter, gain: gain.gain};
    };
    layers = {wind: layer('lowpass', 450, .7), whistle: layer('bandpass', 900, 14), leaves: layer('highpass', 3200, .5),
      stream: layer('bandpass', 620, .7), fall: layer('lowpass', 900, .4), rain: layer('bandpass', 2200, .4), fire: layer('lowpass', 420, .5), lap: layer('bandpass', 420, .5)};
  }

  const level = (param, value, time = .6) => param.setTargetAtTime(value, ctx.currentTime, time);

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

  // A recording; far: metres to the animal, whose voice grows quiet and dull on the way.
  const loaded = {};
  async function play(kind, pan, far) {
    const [count, gain] = CLIPS[kind], file = `voices/${kind}${1 + Math.floor(Math.random() * count)}.mp3`;
    loaded[file] ??= fetch(file).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data));
    let buffer;
    try { buffer = await loaded[file]; } catch { delete loaded[file]; return; }
    const src = ctx.createBufferSource(), air = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = buffer;
    src.playbackRate.value = rnd(.95, 1.05);
    air.type = 'lowpass';
    air.frequency.value = 16000 / (1 + far / 60);
    amp.gain.value = gain * rnd(.8, 1.1) / (1 + far / 40);
    side.pan.value = pan;
    src.connect(air).connect(amp).connect(side).connect(out);
    side.connect(echoBus);
    src.start();
  }

  const voices = {
    accentor(pan) { for (let i = 0; i < 14; i++) tone({at: i * .11, f: rnd(2600, 5600), to: rnd(2600, 5600), dur: rnd(.05, .11), gain: .035, pan}); },
    wallcreeper(pan) { [2900, 3400, 3900, 5200].forEach((f, i) => tone({at: i * .22, f, to: f * 1.12, dur: .2 + i * .06, gain: .03, pan})); },
    rockfall(pan) { let at = 0; for (let i = 0; i < 14; i++) { at += rnd(.04, .22); click({at, f: rnd(350, 1900), q: 2, dur: rnd(.05, .16), gain: .5 * Math.random() * (1 - i / 16), pan}); } }
  };

  const voice = (name, pan = 0, far = 10) => CLIPS[name] ? play(name, pan, far) : voices[name](pan);

  // One step: heel and toe, different on every ground.
  //          [centre of the noise in Hz, sharpness, length, loudness, crumbs]
  const STEP = {grass: [900, .5, .1, .32, 0], forest: [520, .6, .12, .34, 1], gravel: [2300, .7, .09, .4, 4], scree: [1500, 1.3, .09, .5, 5], rock: [1150, 1.6, .05, .42, 1],
    snow: [1900, .5, .17, .42, 3], ice: [2900, 3, .05, .3, 0], wade: [700, .7, .24, .6, 2], floor: [240, 2.2, .09, .6, 0]};
  function step(ground, weight, pan) {
    const [f, q, dur, gain, crumbs] = STEP[ground], loud = gain * weight * rnd(.8, 1.15), pitch = rnd(.88, 1.14);
    click({f: 110 * pitch, q: .8, dur: .07, gain: loud * .9, pan, dry: true});
    click({f: f * pitch, q, dur, gain: loud, pan, dry: true});
    click({at: .055 / weight, f: f * pitch * 1.18, q, dur: dur * .8, gain: loud * .6, pan, dry: true});
    for (let i = 0; i < crumbs; i++) click({at: rnd(.01, .13), f: f * rnd(1, 2.2), q: 5, dur: .02, gain: loud * rnd(.2, .55), pan: pan + rnd(-.1, .1), dry: true});
    if (ground === 'wade') tone({at: .05, f: rnd(320, 460), to: rnd(700, 950), dur: .06, gain: .03 * weight, pan, echo: 0});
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

  function choose(env) {
    const night = env.sun < -.02, winter = env.winter, h = env.height;
    if (night) return env.forest ? ['owl'] : ['rockfall'];
    if (env.forest) return winter ? ['tit', 'raven', 'woodpecker'] : ['chaffinch', 'tit', 'chaffinch', 'cuckoo', 'woodpecker'];
    if (h > 1800) return winter ? ['raven', 'rockfall'] : ['accentor', 'pipit', 'raven', 'rockfall', 'eagle', 'marmot', 'accentor'];
    return winter ? ['raven', 'tit'] : ['pipit', 'tit', 'raven', 'chaffinch'];
  }

  return {
    get on() { return on; },
    // How loud, from 0 to 1.
    async set(volume) {
      if (!ctx) start();
      on = volume > 0;
      level(out.gain, volume * volume * 1.6, .1);
      await ctx.resume();
    },
    // Some first keys do not count for the browser: try again until it plays. Returns whether it does.
    wake() {
      if (on && ctx.state !== 'running') ctx.resume();
      return ctx.state === 'running';
    },
    // Air leaves the diver's mouth.
    bubbles() { if (on) for (let i = 0; i < 9; i++) { const f = rnd(190, 420); tone({at: i * .075 + rnd(0, .05), f, to: f * rnd(1.5, 2.3), dur: rnd(.05, .11), gain: rnd(.05, .13), pan: rnd(-.2, .2), echo: 0}); } },
    // env: {height, ridge (0 in a hollow, 1 on a crest), above, speed, forest, stream, fall, fire, swim, under, sun, winter, wind, rain}
    // Nothing plays without a reason: in a sheltered place on a fine day it is quiet between the birds.
    update(dt, env) {
      if (!on) return;
      // Walls keep the weather out: in a cave there are only drops and their echo.
      const cave = env.inside === 'cave', out = cave ? .04 : env.inside ? .3 : 1;
      if (env.inside) env = {...env, wind: Math.min(env.wind, 1.25) , speed: 0, above: 0, forest: true, fall: cave ? 9999 : env.fall * 2, stream: cave ? 9999 : env.stream * 2, rain: env.rain * out};
      level(muffle.frequency, env.under ? 480 : env.inside === 'house' ? 900 : 20000, .08);
      const t = ctx.currentTime, high = clamp((env.height - 1300) / 900), storm = clamp(env.wind - 1.25);
      // Gusts come and go; only in bad weather there are no lulls between them.
      const gust = clamp(.25 + .5 * Math.sin(t * .23) + .35 * Math.sin(t * .61 + 1) + .15 * Math.sin(t * 1.7 + 2) + (env.wind - 1) * .7);
      const blow = (high * (.2 + .8 * env.ridge) * clamp(env.wind - .3) * .32 + storm * .36) * (env.forest ? .4 : 1) * gust, flight = env.above > 3 ? clamp((env.speed - 14) / 60) * .2 : 0;
      level(layers.wind.gain, blow + flight, .9);
      level(layers.wind.filter.frequency, 190 + 170 * high + 240 * gust + 300 * flight, 1);
      level(layers.whistle.gain, clamp(high * env.ridge - .5) * clamp(env.wind - .9) * gust * gust * .3 * (env.forest ? 0 : 1), 1);
      level(layers.whistle.filter.frequency, 600 + 350 * Math.sin(t * .23) ** 2, 1.5);
      level(layers.leaves.gain, env.forest && env.above < 40 ? .012 * gust * clamp(env.wind - .8) : 0, 1);
      level(layers.rain.gain, env.winter || env.above > 200 ? 0 : env.rain * .1);
      // Running water is heard close by, a waterfall from further away.
      const near = (d, reach) => clamp(1 - Math.hypot(d, env.above) / reach) ** 2;
      level(layers.stream.gain, near(env.stream, 45) * (env.winter ? .03 : .13) * (.85 + .15 * Math.sin(t * 2.3) * Math.sin(t * .9)));
      level(layers.fall.gain, near(env.fall, 260) * (env.winter ? .06 : .3));
      level(layers.lap.gain, env.swim && !env.under ? .06 + .03 * Math.sin(t * 1.7) + .02 * Math.sin(t * 2.9 + 1) : 0, .4);
      // The fire hums and its wood cracks.
      level(layers.fire.gain, env.fire * (.14 + .04 * Math.sin(t * 5.3) * Math.sin(t * 2.1)), .2);
      if (env.fire > .02 && Math.random() < dt * 6) for (let i = 0, k = Math.random() < .25 ? 5 : 1; i < k; i++) click({at: i * rnd(.01, .05), f: rnd(1300, 5200), q: 1.6, dur: rnd(.008, .03), gain: env.fire * rnd(.15, .8), pan: rnd(-.25, .25), dry: true});
      level(echoBus.gain, cave ? .9 : env.forest ? .05 : .15 + .55 * high, 1);
      if (cave && Math.random() < dt * .55) { const f = rnd(700, 1900), loud = rnd(.015, .07); for (let i = 0, k = Math.random() < .3 ? 2 : 1; i < k; i++) tone({at: i * rnd(.12, .3), f, to: f * rnd(1.25, 1.7), dur: rnd(.03, .07), gain: loud / (1 + i), pan: rnd(-.8, .8), echo: 1}); }
      if ((timer -= dt) < 0) {
        // Birds sing most at dawn and dusk, little in winter, and keep quiet in bad weather.
        const dusk = Math.abs(env.sun) < .25 && !env.winter;
        timer = env.sun < -.02 && !dusk ? rnd(35, 90) : env.winter ? rnd(25, 70) : dusk ? rnd(5, 15) : rnd(11, 32);
        if (env.above < 80 && !env.under && !env.inside && !env.rain && env.wind < 1.8) {
          const list = choose(env);
          voice(list[Math.floor(Math.random() * list.length)], rnd(-.8, .8), rnd(10, 90));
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
