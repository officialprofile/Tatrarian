// Every sound is synthesised here: wind, forest, water, birds, animals, steps.

export function createSound() {
  let ctx, out, echoBus, noise, layers, timer = 0, on = false;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function start() {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.connect(ctx.destination);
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
      stream: layer('bandpass', 1100, .6), fall: layer('lowpass', 1800, .4), rain: layer('highpass', 1400, .4), fire: layer('lowpass', 420, .5), lap: layer('bandpass', 420, .5)};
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

  const voices = {
    chaffinch(pan) {
      for (let i = 0; i < 9; i++) tone({at: i * .09, f: 5200 - i * 260, to: 3600 - i * 150, dur: .07, gain: .05, pan});
      tone({at: .83, f: 2600, to: 4800, dur: .18, gain: .06, pan});
    },
    tit(pan) { for (let i = 0; i < 4; i++) { tone({at: i * .42, f: 6100, dur: .12, gain: .035, pan}); tone({at: i * .42 + .15, f: 4700, dur: .16, gain: .035, pan}); } },
    cuckoo(pan) { for (let i = 0; i < 3; i++) { tone({at: i * 1.1, f: 690, to: 670, dur: .24, gain: .07, pan}); tone({at: i * 1.1 + .34, f: 545, to: 530, dur: .34, gain: .07, pan}); } },
    woodpecker(pan) { for (let i = 0; i < 16; i++) click({at: i * .047, f: 900, q: 5, dur: .035, gain: .5 * (1 - i / 22), pan}); },
    accentor(pan) { for (let i = 0; i < 14; i++) tone({at: i * .11, f: rnd(2600, 5600), to: rnd(2600, 5600), dur: rnd(.05, .11), gain: .035, pan}); },
    pipit(pan) { for (let i = 0; i < 12; i++) tone({at: i * (.2 - i * .009), f: 4300, to: 3300, dur: .08, gain: .04, pan}); },
    raven(pan) { for (let i = 0; i < 3; i++) tone({at: i * .48, f: 520, to: 390, dur: .26, gain: .09, type: 'sawtooth', vibrato: 80, rate: 68, filter: 1500, pan}); },
    eagle(pan) { for (let i = 0; i < 3; i++) tone({at: i * .7, f: 3100, to: 2100, dur: .45, gain: .045, type: 'triangle', vibrato: 60, rate: 22, pan}); },
    falcon(pan) { for (let i = 0; i < 8; i++) tone({at: i * .17, f: 2700, to: 2250, dur: .12, gain: .05, type: 'sawtooth', filter: 4200, vibrato: 90, rate: 45, pan}); },
    owl(pan) { tone({f: 420, to: 390, dur: .7, gain: .1, pan}); tone({at: 1.6, f: 430, to: 380, dur: 1.3, gain: .1, vibrato: 18, rate: 9, pan}); },
    marmot(pan) { for (let i = 0; i < 5; i++) tone({at: i * .36, f: 2500, to: 2900, dur: .16, gain: .13, type: 'triangle', pan}); },
    chamois(pan) { for (let i = 0; i < 2; i++) click({at: i * .5, f: 1700, q: 1.2, dur: .22, gain: .45, pan}); },
    deer(pan) { tone({f: 130, to: 230, dur: .7, gain: .16, type: 'sawtooth', vibrato: 9, rate: 34, filter: 800, pan}); tone({at: .7, f: 230, to: 95, dur: 1.3, gain: .15, type: 'sawtooth', vibrato: 12, rate: 27, filter: 700, pan}); },
    bear(pan) { for (let i = 0; i < 2; i++) tone({at: i * 1.1, f: 95, to: 62, dur: .9, gain: .22, type: 'sawtooth', vibrato: 22, rate: 47, filter: 420, pan}); },
    fox(pan) { for (let i = 0; i < 3; i++) tone({at: i * .55, f: 900, to: 620, dur: .18, gain: .08, type: 'sawtooth', filter: 2200, vibrato: 90, rate: 60, pan}); },
    lynx(pan) { for (let i = 0; i < 2; i++) tone({at: i * 1.3, f: 330, to: 560, dur: .8, gain: .07, type: 'sawtooth', vibrato: 26, rate: 31, filter: 1300, pan}); },
    nutcracker(pan) { for (let i = 0; i < 4; i++) tone({at: i * .3, f: 1250, to: 1050, dur: .2, gain: .05, type: 'sawtooth', vibrato: 210, rate: 74, filter: 3200, pan}); },
    wallcreeper(pan) { [2900, 3400, 3900, 5200].forEach((f, i) => tone({at: i * .22, f, to: f * 1.12, dur: .2 + i * .06, gain: .03, pan})); },
    rockfall(pan) { let at = 0; for (let i = 0; i < 14; i++) { at += rnd(.04, .22); click({at, f: rnd(350, 1900), q: 2, dur: rnd(.05, .16), gain: .5 * Math.random() * (1 - i / 16), pan}); } }
  };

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
    async toggle() {
      if (!ctx) start();
      on = !on;
      await ctx.resume();
      level(out.gain, on ? 1 : 0, .15);
      return on;
    },
    // Some first keys do not count for the browser: try again until it plays. Returns whether it does.
    wake() {
      if (on && ctx.state !== 'running') ctx.resume();
      return ctx.state === 'running';
    },
    // env: {height, above, forest, stream, fall, fire, swim, sun, winter, wind, rain, thunder}
    update(dt, env) {
      if (!on) return;
      const high = Math.max(0, Math.min(1, (env.height - 1200) / 1100)), t = ctx.currentTime;
      const open = env.forest ? .35 : 1, up = Math.min(1, env.above / 300);
      const gust = .6 + .25 * Math.sin(t * .37) + .15 * Math.sin(t * 1.13 + 1);
      level(layers.wind.gain, Math.min(1.4, (.1 + .5 * high + .35 * up) * open * gust * env.wind));
      level(layers.rain.gain, env.rain * (env.winter ? 0 : .22));
      level(layers.wind.filter.frequency, 250 + 500 * high + 350 * gust, 1);
      level(layers.whistle.gain, Math.max(0, high - .45 + (env.wind - 1) * .2) * gust * gust * .7 * (env.forest ? 0 : 1), 1);
      level(layers.whistle.filter.frequency, 700 + 500 * Math.sin(t * .23) ** 2, 1.5);
      level(layers.leaves.gain, env.forest ? .05 * gust * (1 - up) : 0);
      level(layers.stream.gain, .5 * Math.max(0, 1 - env.stream / 160) ** 2 * (env.winter ? .3 : 1));
      level(layers.fall.gain, .9 * Math.max(0, 1 - env.fall / 350) ** 2);
      level(layers.lap.gain, env.swim ? .1 + .05 * Math.sin(t * 1.7) + .04 * Math.sin(t * 2.9 + 1) : 0, .4);
      // The fire hums and its wood cracks.
      level(layers.fire.gain, env.fire * (.24 + .06 * Math.sin(t * 5.3) * Math.sin(t * 2.1)), .2);
      if (env.fire > .02 && Math.random() < dt * 9) for (let i = 0, k = Math.random() < .25 ? 5 : 1; i < k; i++) click({at: i * rnd(.01, .05), f: rnd(1300, 5200), q: 1.6, dur: rnd(.008, .03), gain: env.fire * rnd(.15, .9), pan: rnd(-.25, .25), dry: true});
      level(echoBus.gain, env.forest ? .05 : .15 + .55 * high, 1);
      if ((timer -= dt) < 0) {
        timer = rnd(4, 11);
        // Birds keep quiet in bad weather.
        if (env.above < 250 && !env.rain && env.wind < 2.5) {
          const list = choose(env);
          voices[list[Math.floor(Math.random() * list.length)]](rnd(-.8, .8));
        }
      }
    },
    thunder(distance) {
      if (!on) return;
      const delay = distance / 343;
      for (let i = 0; i < 9; i++) {
        click({at: delay + i * rnd(.09, .3), f: rnd(60, 240), q: .6, dur: rnd(.7, 1.8), gain: 1.1 * (1 - i / 11), pan: rnd(-.6, .6)});
      }
    },
    step(...a) { if (on) step(...a); },
    splash(...a) { if (on) splash(...a); },
    stroke(...a) { if (on) stroke(...a); },
    rumble(...a) { if (on) rumble(...a); },
    // A stone hitting rock.
    knock(loud, delay, pan) { if (on) { click({at: delay, f: rnd(180, 420), q: 1.4, dur: rnd(.08, .2), gain: 1.6 * loud, pan}); click({at: delay + .01, f: rnd(700, 1900), q: 2, dur: rnd(.04, .1), gain: .8 * loud, pan}); } },
    voice(name, pan = 0) { if (on && voices[name]) voices[name](pan); }
  };
}
