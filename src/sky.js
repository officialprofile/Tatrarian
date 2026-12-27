// Sky dome, sun, stars and the light colours shared with the terrain.
import * as T from 'three';
import {sunDirection, skyTurn} from './geo.js';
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

export function createSky(scene) {
  const uniforms = {
    sunDir: {value: new T.Vector3(0, 1, 0)}, sunColor: {value: new T.Color()},
    skyColor: {value: new T.Color()}, fogColor: {value: new T.Color()},
    zenith: {value: new T.Color()}, night: {value: 0}, stars: {value: 0}, time: {value: 0},
    snowLine: {value: 9000}, autumn: {value: 0}, dry: {value: 0}, fresh: {value: 0}, leaves: {value: 1}, trailsOn: {value: 1}, trailsNear: {value: 0},
    clouds: {value: .2}, density: {value: .000045}, seaTop: {value: 0}, flash: {value: 0},
    turn: {value: new T.Matrix3()}, milky: {value: null}, dot_: {value: 1}
  };
  const dome = new T.Mesh(new T.SphereGeometry(60000, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms,
    vertexShader: `uniform vec4 inLake; varying vec3 vDir; void main(){ vDir = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      if (inLake.x > 0.) gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `
      uniform vec3 sunDir, sunColor, skyColor, fogColor, zenith; uniform float night, flash;
      uniform sampler2D grain, milky; varying vec3 vDir;
      ${VEILS} ${CEILING} ${SUNK}
      void main(){
        vec3 d = normalize(vDir);
        if (inLake.x > 0.) {
          gl_FragColor = vec4(blend(veil(d, 200., max(inLake.x - cameraPosition.y, 0.))), 1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 col = mix(fogColor, zenith, pow(max(d.y, 0.), .55));
        float s = max(dot(d, sunDir), 0.);
        // The disc of the sun or the moon and the glow around it.
        vec3 disc = mix(sunColor * 9., vec3(.75, .78, .72) * (1. - .35 * noise(d.xy * 260.)), night);
        col += (sunColor * (pow(s, 700.) * .55 + pow(s, 12.) * .12) + disc * smoothstep(.99990, .99995, s)) * step(0., sunDir.y + .02);
        if (stars > 0.) {
          // The picture holds the square root of the light. The eye sees hardly any colour in it.
          vec3 q = d * turn, m = texture2D(milky, vec2(.5 - atan(q.y, q.x) / 6.28318531, asin(clamp(q.z, -1., 1.)) / 3.14159265 + .5)).rgb; m *= m;
          col += stars * clear(d) * .55 * mix(vec3(dot(m, vec3(.3, .55, .15))) * vec3(.93, 1., 1.1), m, .35);
        }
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
      vertexShader: `${VEILS} uniform vec3 sunDir; uniform vec4 inLake; uniform float dot_; attribute vec2 kind; varying vec4 vLight;
        void main(){
          vec3 d = turn * position; gl_Position = projectionMatrix * viewMatrix * vec4(d * 59000. + cameraPosition, 1.);
          // Colour from B-V through the temperature of the star; the brightness stands for its magnitude as the eye takes it.
          float t = 4600. * (1. / (.92 * kind.x + 1.7) + 1. / (.92 * kind.x + .62)), air = thick(max(d.y, 0.));
          vec3 colour = t < 6600. ? vec3(1., .39 * log(t / 100.) - .632, max(.543 * log(max(t / 100. - 10., 1.)) - 1.196, 0.)) : vec3(1.293 * pow(t / 100. - 60., -.133), 1.13 * pow(t / 100. - 60., -.0755), 1.);
          float light = pow(10., -.2 * (kind.y - 6.5)) * sqrt(clear(d)) * (1. + .05 * min(air, 6.) * sin(time * (9. + 7. * fract(kind.y * 97.)) + kind.y * 900.));
          float seen = stars * (1. - min(cloudy(d) * 1.4, 1.)) * (1. - murk(d)) * step(dot(d, sunDir), .99988) * (seaTop > 0. ? smoothstep(seaTop - LAYER, seaTop, cameraPosition.y) : 1.);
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
    uniforms.sunDir.value.set(e, up, -north).normalize();
    // Civil twilight ends 6 degrees below the horizon (up = -.105); stars come out after it.
    const day = smoothstep(up, -.2, .08), low = 1 - smoothstep(up, .02, .42);
    uniforms.sunColor.value.copy(mix(0xfff3dc, 0xff8a3c, low)).multiplyScalar(2.3 * smoothstep(up, -.03, .12) * (1 - dim));
    if (up < -.1) {
      // A full moon takes over from the sun.
      uniforms.sunDir.value.set(-.45, .62, .64).normalize();
      uniforms.sunColor.value.setRGB(.08, .108, .162).multiplyScalar(smoothstep(-up, .1, .24) * (1 - dim * .9));
    }
    const grey = new T.Color(0x9aa6b2).multiplyScalar(.03 + .8 * day);
    uniforms.skyColor.value.copy(mix(0x141c30, 0x8fb6e0, day)).multiplyScalar(.75 + .15 * day).lerp(grey, dim * .45).multiplyScalar(1 + .3 * under);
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
