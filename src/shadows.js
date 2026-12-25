// Shadows of the hiker and the animals. The sun looks at them and a picture keeps how far it sees; whatever
// lies behind them (ground, stones, grass, bridges) is in their shadow, however steep it is. See uncovered() in shading.js.
import * as T from 'three';

// Layers of what casts a shadow: you have a picture of your own, a finer one.
export const YOU = 1, OTHERS = 2;
const MARGIN = 1.7, FAR = 150;

const lens = {middle: {value: new T.Vector3()}, right: {value: new T.Vector3()}, over: {value: new T.Vector3()}, away: {value: new T.Vector3()}, reach: {value: new T.Vector3()}};
export const caster = new T.ShaderMaterial({uniforms: lens, side: T.DoubleSide, colorWrite: false,
  vertexShader: `
  #include <common>
  #include <skinning_pars_vertex>
  uniform vec3 middle, right, over, away, reach;
  void main(){
    vec3 transformed = position;
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(position, 1.)).xyz;
    #endif
    #include <skinbase_vertex>
    #include <skinning_vertex>
    vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz - middle;
    gl_Position = vec4(dot(p, right) / reach.x, dot(p, over) / reach.x, dot(p, away) / reach.y, 1.);
  }`,
  fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }'});

const picture = (renderer, size) => {
  const depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType);
  depthTexture.compareFunction = T.LessEqualCompare;
  depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter;
  const target = new T.WebGLRenderTarget(size, size, {format: T.RedFormat, depthTexture});
  renderer.initRenderTarget(target);
  return target;
};

export function createShadows(renderer, uniforms) {
  const {castYou, castOthers, youFrom, othersFrom, casting} = uniforms, watcher = new T.Camera(), v = new T.Vector3();
  const {middle, right, over, away, reach} = lens, M = new T.Matrix4();
  // Both exist from the start: nothing at all is drawn by a shader that lacks one of its pictures.
  const you = picture(renderer, 1024), all = picture(renderer, 2048);
  castYou.value = you.depthTexture;
  castOthers.value = all.depthTexture;

  // Draws the casters among `roots`; from: camera-relative place -> place in the picture and depth, all 0-1.
  function draw(roots, layer, target, from, wide, deep, camera) {
    reach.value.set(wide, deep, 0);
    watcher.layers.set(layer);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.autoClear = false;
    for (const root of roots) renderer.render(root, watcher);
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    const row = (axis, r) => [axis.x / r / 2, axis.y / r / 2, axis.z / r / 2, v.copy(camera.position).sub(middle.value).dot(axis) / r / 2 + .5];
    from.value.copy(M.set(...row(right.value, wide), ...row(over.value, wide), ...row(away.value, deep), 0, 0, 0, 1));
  }

  // body: {root, middle} of yours, or null; others: roots of the animals.
  return function update(camera, body, others) {
    const sun = uniforms.sunDir.value;
    casting.value.set(0, 0, 0, 0);
    if (sun.y < .02) return;
    away.value.copy(sun).negate();
    right.value.set(sun.z, 0, -sun.x).normalize();
    over.value.crossVectors(right.value, away.value);
    if (body) {
      middle.value.copy(body.middle);
      draw([body.root], YOU, you, youFrom, MARGIN, MARGIN * 1.5, camera);
      casting.value.set(1, MARGIN, 0, 0);
    }
    // As many of the nearest as fit into a picture that still shows their legs.
    const near = others.filter(o => o.visible).map(o => [o.position, o.position.distanceTo(camera.position), o]).filter(([, d]) => d < FAR).sort((a, b) => a[1] - b[1]);
    if (!near.length) return;
    const lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x);
    for (const [p] of near) {
      const q = [right, over, away].map(a => v.copy(p).sub(near[0][0]).dot(a.value)), a = q.map((x, i) => Math.min(x, lo[i])), b = q.map((x, i) => Math.max(x, hi[i]));
      if (Math.max(b[0] - a[0], b[1] - a[1]) > 110) break;
      a.forEach((x, i) => { lo[i] = x; hi[i] = b[i]; });
    }
    const c = lo.map((x, i) => (x + hi[i]) / 2), wide = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2 + MARGIN;
    // Room behind them for long shadows in the evening.
    const deep = (hi[2] - lo[2]) / 2 + 25;
    middle.value.copy(near[0][0]).addScaledVector(right.value, c[0]).addScaledVector(over.value, c[1]).addScaledVector(away.value, c[2] + 22);
    draw(near.map(([, , o]) => o), OTHERS, all, othersFrom, wide, deep, camera);
    casting.value.z = 1;
    casting.value.w = wide;
  };
}
