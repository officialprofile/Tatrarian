// Sky dome, sun, moon, stars and the light colours shared with the terrain.
import * as T from 'three';
import {sunDirection, moonDirection, skyTurn} from './geo.js';
import {MONTHS} from './season.js';
import {CEILING, LAYER, SUNK} from './shading.js';

// What stands between the eye and the sky in direction d: clouds, thick weather, and the air itself, which near the horizon
// lets through little of a star.
const VEILS = `
  uniform mat3 turn; uniform float stars, time, clouds, density, seaTop;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    float a = hash(vec3(i,0)), b = hash(vec3(i+vec2(1,0),0)), c = hash(vec3(i+vec2(0,1),0)), d = hash(vec3(i+1.,0));
    return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
  float cloudy(vec3 d){
    vec2 p = d.xz / (d.y + .12) * 1.6 + time * .004;
    float cloud = noise(p) * .55 + noise(p * 2.7) * .3 + noise(p * 6.3) * .15, edge = mix(.82, .18, clouds);
    return smoothstep(edge - .2, edge + .08, cloud) * smoothstep(.0, .2, d.y) * (.75 + .2 * clouds); }
  float murk(vec3 d){ return clamp(density * 700. - .05, 0., 1.) * (1. - smoothstep(.0, .9, d.y) * .6); }
  float thick(float up){ return 1. / (up + .025 * exp(-11. * up)); }          // of the air, 1 straight above
  float clear(vec3 d){ return d.y < 0. ? 0. : pow(10., -.08 * (thick(d.y) - 1.)); }`;

// The moon: lit from where the sun is, with its seas in their places (x to the right, y to the north, radius; the disc is 1).
const MOON = `
  const vec3 SEAS[10] = vec3[10](vec3(-.26, .52, .33), vec3(.28, .46, .2), vec3(.47, .14, .24), vec3(.82, .29, .1), vec3(.72, -.12, .17),
    vec3(.54, -.27, .1), vec3(-.7, .28, .27), vec3(-.62, -.02, .27), vec3(-.26, -.34, .21), vec3(-.58, -.4, .13));
  vec4 moon(vec3 d){                                                          // light, and how much of the sky it covers
    if (dot(d, moonDir) < .9999) return vec4(0.);
    vec3 right = normalize(cross(moonDir, turn[2])), north = cross(right, moonDir);
    vec2 p = vec2(dot(d, right), dot(d, north)) / .01; float r = dot(p, p);
    if (r > 1.) return vec4(0.);
    float land = 1.; vec2 shore = p + .16 * (vec2(noise(p * 6. + 20.), noise(p * 6. + 50.)) - .5);
    for (int i = 0; i < 10; i++) land *= 1. - .85 * smoothstep(1.35, .45, distance(shore, SEAS[i].xy) / SEAS[i].z);
    float lit = smoothstep(0., .22, dot(right * p.x + north * p.y - moonDir * sqrt(1. - r), sunward)), edge = smoothstep(1., .82, r);
    // Low above the horizon the air turns it yellow and then red.
    return vec4(vec3(.8, .79, .74) * (.6 + .4 * land) * lit * edge * exp(-vec3(.03, .065, .15) * (thick(max(d.y, 0.)) - 1.)) * mix(.3, 1., night), edge); }`;

export function createSky(scene) {
  const uniforms = {
    sunDir: {value: new T.Vector3(0, 1, 0)}, sunColor: {value: new T.Color()},
    skyColor: {value: new T.Color()}, fogColor: {value: new T.Color()},
    zenith: {value: new T.Color()}, night: {value: 0}, stars: {value: 0}, time: {value: 0},
    snowLine: {value: 9000}, autumn: {value: 0}, dry: {value: 0}, fresh: {value: 0}, leaves: {value: 1}, trailsOn: {value: 1}, trailsNear: {value: 0},
    clouds: {value: .2}, density: {value: .000045}, seaTop: {value: 0}, flash: {value: 0},
    turn: {value: new T.Matrix3()}, milky: {value: null}, dot_: {value: 1},
    sunward: {value: new T.Vector3(0, 1, 0)}, moonDir: {value: new T.Vector3(0, -1, 0)}, moonlit: {value: 0}
  };
  const dome = new T.Mesh(new T.SphereGeometry(60000, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms,
    vertexShader: `uniform vec4 inLake; varying vec3 vDir; void main(){ vDir = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      if (inLake.x > 0.) gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `
      uniform vec3 sunDir, sunColor, skyColor, fogColor, zenith, sunward, moonDir; uniform float night, flash, moonlit;
      uniform sampler2D grain, milky; varying vec3 vDir;
      ${VEILS} ${MOON} ${CEILING} ${SUNK}
      void main(){
        vec3 d = normalize(vDir);
        if (inLake.x > 0.) {
          gl_FragColor = vec4(blend(veil(d, 200., max(inLake.x - cameraPosition.y, 0.))), 1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 col = mix(fogColor, zenith, pow(max(d.y, 0.), .55));
        float s = max(dot(d, sunDir), 0.);
        // The glow around the sun or the moon, and their discs.
        col += sunColor * (pow(s, 700.) * .55 + pow(s, 12.) * .12) * step(0., sunDir.y + .02);
        col += sunColor * 9. * smoothstep(.99990, .99995, dot(d, sunward)) * step(0., sunward.y + .02);
        vec4 disc = moon(d);
        if (stars > 0.) {
          // The picture holds the square root of the light. The eye sees no colour in it, and little at all by moonlight.
          vec3 q = d * turn, m = texture2D(milky, vec2(.5 - atan(q.y, q.x) / 6.28318531, asin(clamp(q.z, -1., 1.)) / 3.14159265 + .5)).rgb; m *= m;
          col += stars * clear(d) * .1 * (1. - .7 * moonlit) * (1. - disc.a) * dot(m, vec3(.3, .55, .15)) * vec3(.93, 1., 1.1);
        }
        col += disc.rgb;
        col = mix(col, fogColor * .7 + sunColor * .3 * (1. - clouds), cloudy(d));
        // Thick weather hides the sky near the horizon and then above.
        col = mix(col, fogColor, murk(d));
        if (seaTop > 0.) col = mix(ceiling(d), col, smoothstep(seaTop - ${LAYER}., seaTop, cameraPosition.y));
        col += flash * vec3(.55, .6, .8);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled = false;
  scene.add(dome);

  // Stars from pipeline/stars.py, asked for on the first night.
  let heaven = null;
  async function light() {
    heaven = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms,
      vertexShader: `${VEILS} uniform vec3 moonDir; uniform vec4 inLake; uniform float dot_; attribute vec2 kind; varying vec4 vLight;
        void main(){
          vec3 d = turn * position; gl_Position = projectionMatrix * viewMatrix * vec4(d * 59000. + cameraPosition, 1.);
          // Colour from B-V through the temperature of the star; the brightness stands for its magnitude as the eye takes it.
          float t = 4600. * (1. / (.92 * kind.x + 1.7) + 1. / (.92 * kind.x + .62)), air = thick(max(d.y, 0.));
          vec3 colour = t < 6600. ? vec3(1., .39 * log(t / 100.) - .632, max(.543 * log(max(t / 100. - 10., 1.)) - 1.196, 0.)) : vec3(1.293 * pow(t / 100. - 60., -.133), 1.13 * pow(t / 100. - 60., -.0755), 1.);
          float light = pow(10., -.2 * (kind.y - 6.5)) * sqrt(clear(d)) * (1. + .05 * min(air, 6.) * sin(time * (9. + 7. * fract(kind.y * 97.)) + kind.y * 900.));
          float seen = stars * (1. - min(cloudy(d) * 1.4, 1.)) * (1. - murk(d)) * step(dot(d, moonDir), .99995) * (seaTop > 0. ? smoothstep(seaTop - LAYER, seaTop, cameraPosition.y) : 1.);
          vLight = vec4(mix(vec3(1.), colour, .75), min(.24 + .13 * light, 1.) * seen);
          gl_PointSize = (2.3 + .34 * light) * dot_;
          if (inLake.x > 0. || vLight.a < .01) gl_Position = vec4(2., 2., 2., 1.);
        }`.replace('LAYER', `${LAYER}.`),
      fragmentShader: `varying vec4 vLight; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(vLight.rgb * vLight.a * exp(-r * 3.2) * 1.1, 1.); }`}));
    heaven.frustumCulled = false;
    heaven.renderOrder = -1;
    heaven.onBeforeRender = renderer => { uniforms.dot_.value = renderer.getPixelRatio(); };
    new T.TextureLoader().load('data/milkyway.webp', t => { t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = T.LinearFilter; uniforms.milky.value = t; });
    const a = new Uint16Array(await (await fetch('data/stars.bin')).arrayBuffer()), count = a.length / 3, place = new Float32Array(count * 3), kind = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const ra = a[i * 3] / 65536 * 2 * Math.PI, dec = (a[i * 3 + 1] / 65535 - .5) * Math.PI, k = a[i * 3 + 2];
      place.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3);
      kind.set([(k >> 8) / 255 * 2.6 - .5, (k & 255) / 255 * 8 - 1.5], i * 2);
    }
    heaven.geometry.setAttribute('position', new T.BufferAttribute(place, 3));
    heaven.geometry.setAttribute('kind', new T.BufferAttribute(kind, 2));
    scene.add(heaven);
  }

  const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), T.MathUtils.clamp(t, 0, 1)), {lerp, smoothstep} = T.MathUtils;
  // under: 0 above the sea of clouds, 1 below its grey ceiling.
  function set(hour, month, weather, under = 0) {
    const [e, up, north] = sunDirection(hour, month), dim = lerp(weather.dim, .93, under);
    const [me, mup, mnorth] = moonDirection(hour, month), high = smoothstep(mup, -.02, .25);
    uniforms.sunward.value.set(e, up, -north).normalize();
    uniforms.moonDir.value.set(me, mup, -mnorth).normalize();
    uniforms.sunDir.value.copy(uniforms.sunward.value);
    // Civil twilight ends 6 degrees below the horizon (up = -.105); stars come out after it.
    const day = smoothstep(up, -.2, .08), low = 1 - smoothstep(up, .02, .42);
    uniforms.sunColor.value.copy(mix(0xfff3dc, 0xff8a3c, low)).multiplyScalar(2.3 * smoothstep(up, -.03, .12) * (1 - dim));
    if (up < -.03) {
      // The sun gives no more light: the moon takes over, if it is up.
      uniforms.sunDir.value.copy(uniforms.moonDir.value);
      uniforms.sunColor.value.setRGB(.08, .108, .162).multiplyScalar(smoothstep(-up, .05, .24) * high * (1 - dim * .9));
    }
    uniforms.moonlit.value = high;
    const grey = new T.Color(0x9aa6b2).multiplyScalar(.03 + .8 * day);
    uniforms.skyColor.value.copy(mix(0x141c30, 0x8fb6e0, day)).multiplyScalar(.75 + .15 * day).lerp(grey, dim * .45).multiplyScalar(1 + .3 * under);
    // Without the moon the eye gets used to the light of the stars.
    uniforms.skyColor.value.multiplyScalar(1 + 1.7 * (1 - day) * (1 - high));
    uniforms.fogColor.value.copy(mix(0x080d18, mix(0xaecbea, 0xe8a574, low * .8), day)).lerp(grey, dim).multiplyScalar(1 - .22 * under);
    uniforms.zenith.value.copy(mix(0x02040c, 0x2a66b8, day)).lerp(grey, dim);
    uniforms.night.value = 1 - day;
    uniforms.stars.value = smoothstep(-up, .11, .24);
    uniforms.turn.value.set(...skyTurn(hour, month));
    if (uniforms.stars.value && !heaven) light();
    if (heaven) heaven.visible = uniforms.stars.value > 0;
    uniforms.clouds.value = lerp(weather.clouds, 1, under);
    uniforms.density.value = .000045 * lerp(weather.haze, 5, under);
    uniforms.seaTop.value = weather.sea > 620 ? weather.sea : 0;
    const season = MONTHS[month - 1];
    uniforms.snowLine.value = Math.min(season.snow, weather.snowLine);
    uniforms.autumn.value = season.gold;
    uniforms.dry.value = season.dry;
    uniforms.fresh.value = season.fresh;
    uniforms.leaves.value = season.leaves;
    return {day, up};
  }
  return {uniforms, set};
}
