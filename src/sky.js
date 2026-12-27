// Sky dome, sun and the light colours shared with the terrain.
import * as T from 'three';
import {sunDirection} from './geo.js';
import {MONTHS} from './season.js';
import {CEILING, LAYER, SUNK} from './shading.js';

export function createSky(scene) {
  const uniforms = {
    sunDir: {value: new T.Vector3(0, 1, 0)}, sunColor: {value: new T.Color()},
    skyColor: {value: new T.Color()}, fogColor: {value: new T.Color()},
    zenith: {value: new T.Color()}, night: {value: 0}, stars: {value: 0}, time: {value: 0},
    snowLine: {value: 9000}, autumn: {value: 0}, dry: {value: 0}, fresh: {value: 0}, leaves: {value: 1}, trailsOn: {value: 1}, trailsNear: {value: 0},
    clouds: {value: .2}, density: {value: .000045}, seaTop: {value: 0}, flash: {value: 0}
  };
  const dome = new T.Mesh(new T.SphereGeometry(60000, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms,
    vertexShader: `uniform vec4 inLake; varying vec3 vDir; void main(){ vDir = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      if (inLake.x > 0.) gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `
      uniform vec3 sunDir, sunColor, skyColor, fogColor, zenith; uniform float night, stars, time, clouds, flash, density, seaTop;
      uniform sampler2D grain; varying vec3 vDir;
      ${CEILING} ${SUNK}
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        float a = hash(vec3(i,0)), b = hash(vec3(i+vec2(1,0),0)), c = hash(vec3(i+vec2(0,1),0)), d = hash(vec3(i+1.,0));
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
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
        vec2 p = d.xz / (d.y + .12) * 1.6 + time * .004;
        float cloud = noise(p) * .55 + noise(p * 2.7) * .3 + noise(p * 6.3) * .15;
        float edge = mix(.82, .18, clouds);
        col = mix(col, fogColor * .7 + sunColor * .3 * (1. - clouds), smoothstep(edge - .2, edge + .08, cloud) * smoothstep(.0, .2, d.y) * (.75 + .2 * clouds));
        // Thick weather hides the sky near the horizon and then above.
        col = mix(col, fogColor, clamp(density * 700. - .05, 0., 1.) * (1. - smoothstep(.0, .9, d.y) * .6));
        if (seaTop > 0.) col = mix(ceiling(d), col, smoothstep(seaTop - ${LAYER}., seaTop, cameraPosition.y));
        col += flash * vec3(.55, .6, .8);
        col += stars * (1. - clouds) * step(.9985, hash(floor(d * 320.))) * step(0., d.y) * .8;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled = false;
  scene.add(dome);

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
