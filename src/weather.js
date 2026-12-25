// Weather presets, their slow change from one to the next, and falling rain or snow.
import * as T from 'three';

//        clouds: cover of the sky, haze: fog density factor, dim: how much sun is lost,
//        next: what may follow when the weather is left to itself (cold: snow, in the cold months;
//        calm: the sea of clouds, now and then on a morning of autumn or winter)
export const WEATHER = {
  sun:    {n: 'słońce', icon: '☀', clouds: .2, haze: 1, dim: 0, wind: 1, next: ['cloudy']},
  cloudy: {n: 'chmury', icon: '☁', clouds: .75, haze: 1.6, dim: .55, wind: 1.2, next: ['rain', 'fog', 'sun', 'sun', 'cold']},
  fog:    {n: 'mgła', icon: '≋', clouds: .9, haze: 32, dim: .75, wind: .4, next: ['calm', 'cloudy', 'cloudy', 'sun', 'sun']},
  sea:    {n: 'morze chmur', icon: '⛰', clouds: .05, haze: .7, dim: 0, wind: .5, sea: 1650, next: ['sun', 'fog']},
  rain:   {n: 'deszcz', icon: '☂', clouds: 1, haze: 5, dim: .8, wind: 1.3, rain: 1, next: ['storm', 'cloudy', 'fog']},
  storm:  {n: 'burza', icon: '⚡', clouds: 1, haze: 6, dim: .88, wind: 2, rain: 1.4, thunder: 1, next: ['rain', 'cloudy']},
  snow:   {n: 'śnieg', icon: '❄', clouds: 1, haze: 9, dim: .65, wind: 1.1, snow: 1, snowLine: 800, next: ['cloudy', 'fog']}
};
// Resting values: no snow lying below the summits, the sea of clouds far below the valleys.
const CALM = {clouds: 0, haze: 1, dim: 0, wind: 1, rain: 0, snow: 0, thunder: 0, sea: 600, snowLine: 3000};
const FIELDS = Object.keys(CALM), HOLD = [45, 85], CHANGE = 22, SETTLE = 3;      // the sea of clouds takes longer to gather and to go

// The weather now is a blend on its way from one preset to another.
export function createWeather(first) {
  const now = {...CALM, ...WEATHER[first]};
  let name = first, from = {...now}, t = 1, time = 1, hold = HOLD[1];
  function to(next, seconds) {
    name = next;
    from = {...now};
    t = 0;
    time = seconds;
    hold = seconds + HOLD[0] + Math.random() * (HOLD[1] - HOLD[0]);
  }
  return {
    now, playing: true,
    get name() { return name; },
    set: next => to(next, next === 'sea' ? 15 : 5),
    // Returns true while something is changing. cold: precipitation falls as snow; calm: cold air may fill the valleys.
    update(dt, cold, calm) {
      if (this.playing && (hold -= dt) < 0) {
        const options = WEATHER[name].next.flatMap(k => k === 'cold' ? cold ? ['snow'] : [] : k === 'calm' ? calm ? ['sea'] : [] : cold && k === 'rain' ? ['snow'] : [k]);
        const next = options[Math.floor(Math.random() * options.length)];
        to(next, next === 'sea' || name === 'sea' ? CHANGE * SETTLE : CHANGE);
      }
      if (t >= 1) return false;
      t = Math.min(1, t + dt / time);
      const k = t * t * (3 - 2 * t), goal = {...CALM, ...WEATHER[name]};
      for (const f of FIELDS) now[f] = from[f] + (goal[f] - from[f]) * k;
      // Fog thickens evenly to the eye when its logarithm changes evenly.
      now.haze = Math.exp(Math.log(from.haze) + Math.log(goal.haze / from.haze) * k);
      return true;
    }
  };
}

// The preset for a WMO weather code and the cover of the sky in per cent.
export function preset(code, cover) {
  if (code >= 95) return 'storm';
  if (code >= 85 || code >= 71 && code <= 77) return 'snow';
  if (code >= 51) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return cover > 55 ? 'cloudy' : 'sun';
}
// Month and hour in the Tatras at a moment.
export function tatraTime(date) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Warsaw', month: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'})
    .formatToParts(date).map(p => [p.type, Number(p.value)]));
  return {month: part.month, hour: part.hour + part.minute / 60};
}
// The weather over the middle of the Tatras at this moment.
export async function weatherNow() {
  const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=49.23&longitude=19.98&current=weather_code,cloud_cover', {signal: AbortSignal.timeout(8000)});
  if (!res.ok) throw new Error(`open-meteo: ${res.status}`);
  const {current} = await res.json();
  return preset(current.weather_code, current.cloud_cover);
}

export function createPrecipitation(scene) {
  const count = 9000, box = 90;
  const seed = new Float32Array(count * 2 * 4);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    seed.set([...s, 0], i * 8);
    seed.set([...s, 1], i * 8 + 4);            // second end of the streak
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 6), 3));
  g.setAttribute('seed', new T.BufferAttribute(seed, 4));
  const uniforms = {time: {value: 0}, fall: {value: 30}, drift: {value: 4}, length: {value: .9},
    flake: {value: 0}, opacity: {value: .4}};
  const lines = new T.LineSegments(g, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 seed; uniform float time, fall, drift, length, flake;
      void main(){
        float box = ${box}.;
        vec3 p = seed.xyz * box;
        p.y -= time * fall * (.8 + .4 * seed.x);
        p.x += time * drift + flake * sin(time * 1.3 + seed.z * 40.) * 1.5;
        p = mod(p - cameraPosition, box) - box * .5 + cameraPosition;
        p += seed.w * vec3(-drift / fall, 1., 0.) * mix(length, .09, flake);
        p.x += seed.w * flake * .07;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: 'uniform float opacity; void main(){ gl_FragColor = vec4(.82, .86, .92, opacity); }'
  }));
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);

  return function update(time, weather, winter) {
    const amount = weather.rain + weather.snow;
    lines.visible = amount > .02;
    if (!lines.visible) return;
    const snow = winter || weather.snow > weather.rain;
    uniforms.time.value = time;
    uniforms.flake.value = snow ? 1 : 0;
    uniforms.fall.value = snow ? 3 : 32;
    uniforms.drift.value = weather.wind * (snow ? 1.2 : 3);
    uniforms.opacity.value = snow ? .85 : .35 * Math.min(1, amount);
    g.setDrawRange(0, Math.floor(count * Math.min(1, amount * .7)) * 2);
  };
}
