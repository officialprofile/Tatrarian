// Lightning over the ridges in a storm: a forked bolt, the flash, and thunder when the sound has got here.
import * as T from 'three';

const {random, sin, cos, PI, max, min, hypot} = Math, rnd = (a, b) => a + (b - a) * random();
const WAIT = [18, 45], FIRST = [4, 9], AWAY = [1300, 5200], LONG = .55;       // seconds, seconds, metres, seconds
// Return strokes through the same channel: when, how bright.
const STROKES = [[0, 1], [.09, .55], [.21, .8], [.33, .3]];

const vertexShader = `attribute vec3 next; attribute vec2 edge; uniform vec3 shift; uniform vec2 screen; varying float vAcross, vStrong, vCloud;
  void main(){
    vec4 a = projectionMatrix * vec4(mat3(viewMatrix) * (shift + position), 1.), b = projectionMatrix * vec4(mat3(viewMatrix) * (shift + next), 1.);
    vec2 d = normalize((b.xy / max(b.w, .1) - a.xy / max(a.w, .1)) * screen + 1e-5) * (edge.x > 1.5 || edge.x < -1.5 ? -1. : 1.);
    vAcross = sign(edge.x); vStrong = edge.y;
    vCloud = 1. - smoothstep(850., 1650., position.y);                    // its upper end is lost in the clouds
    a.xy += vec2(-d.y, d.x) * vAcross * (1.5 + 5.5 * edge.y) / screen * a.w * 2.;
    gl_Position = a;
  }`;
const fragmentShader = `uniform float glow; varying float vAcross, vStrong, vCloud;
  void main(){ float r = abs(vAcross), core = smoothstep(.34, .1, r); gl_FragColor = vec4(mix(vec3(.5, .56, 1.), vec3(1.), core), glow * (core + .35 * pow(1. - r, 2.)) * (.35 + .65 * vStrong) * vCloud); }`;

// A crooked line from a to b, halved again and again, with side branches that fade out.
function crooked(a, b, strong, out, depth = 0) {
  let line = [a, b];
  for (let spread = a.distanceTo(b) * .11; line.length < (depth ? 18 : 65); spread *= .54) {
    line = line.flatMap((p, i) => i ? [line[i - 1].clone().lerp(p, rnd(.4, .6)).add(new T.Vector3(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).multiplyScalar(spread)), p] : [p]);
  }
  out.push([line, strong]);
  if (depth < 2) for (let i = 4; i < line.length - 6; i += 1 + (random() * (depth ? 9 : 12) | 0)) {
    if (random() < .45) continue;
    const down = line[line.length - 1].clone().sub(line[i]), far = down.length() * rnd(.16, .42), side = rnd(0, 2 * PI);
    crooked(line[i], line[i].clone().addScaledVector(down.normalize(), far).add(new T.Vector3(sin(side), 0, cos(side)).multiplyScalar(far * rnd(.35, .9))), strong * rnd(.25, .5), out, depth + 1);
  }
  return out;
}

export function createLightning(scene, terrain, flash, thunder) {
  const shift = {value: new T.Vector3()}, glow = {value: 0}, screen = {value: new T.Vector2(1, 1)}, foot = new T.Vector3();
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({uniforms: {shift, glow, screen}, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide}));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 4;
  scene.add(mesh);
  let wait = rnd(...FIRST), age = 9, power = 0;

  function strike(eye, yaw) {
    // Mostly in front of you; it takes the highest ground around.
    const turn = yaw + rnd(-1, 1) * (random() < .7 ? .75 : PI), far = rnd(...AWAY), x0 = eye.x + sin(turn) * far, n0 = -eye.z + cos(turn) * far;
    let top = -1;
    for (let i = 0; i < 40; i++) {
      const x = max(60, min(terrain.width - 60, x0 + rnd(-500, 500))), n = max(60, min(terrain.depth - 60, n0 + rnd(-500, 500))), h = terrain.height(x, n);
      if (h > top) { top = h; foot.set(x, h, -n); }
    }
    const cloud = new T.Vector3(rnd(-450, 450), rnd(1700, 2100), rnd(-450, 450)), p = [], q = [], edge = [];
    for (const [line, strong] of crooked(cloud, new T.Vector3(), 1, [])) for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], k = strong * (strong < 1 ? 1 - i / line.length : 1);
      for (const [from, to, side] of [[a, b, -1], [a, b, 1], [b, a, 2], [a, b, -1], [b, a, 2], [b, a, -2]]) { p.push(from.x, from.y, from.z); q.push(to.x, to.y, to.z); edge.push(side, k); }
    }
    mesh.geometry.dispose();
    mesh.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)).setAttribute('next', new T.Float32BufferAttribute(q, 3)).setAttribute('edge', new T.Float32BufferAttribute(edge, 2));
    const away = hypot(foot.x - eye.x, foot.z - eye.z);
    power = min(1, 2400 / away);
    age = 0;
    thunder(away);
  }

  // storm: 0-1; hidden: nothing of it can be seen from here.
  return function update(dt, storm, eye, yaw, size, hidden) {
    if (storm < .6) wait = max(wait, rnd(...FIRST));
    else if ((wait -= dt) < 0) { wait = rnd(...WAIT); strike(eye, yaw); }
    age += dt;
    let light = 0;
    for (const [at, strong] of STROKES) if (age >= at) light = max(light, strong * Math.exp(-(age - at) * 17));
    if (age > LONG + .3) light = 0;
    mesh.visible = light > .01 && !hidden;
    glow.value = min(1, light * 1.6);
    flash.value = hidden ? 0 : light * (.3 + .7 * power);
    shift.value.copy(foot).sub(eye);
    screen.value.copy(size);
  };
}
