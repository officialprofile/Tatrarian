// Man-made things built of boxes and beams: pylons, cabins, bridges, towers, crosses.
import * as T from 'three';
import {LIGHT, AIR} from './shading.js';

// shift: the origin of the object relative to the camera (32-bit floats are too coarse 30 km from the grid origin).
export const PLACE = `
  uniform vec3 shift; varying vec3 vRel, vWorld;
  vec4 place(vec3 p){ vRel = shift + p; vWorld = vRel + cameraPosition; return projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.); }`;

const vertexShader = `${LIGHT} ${PLACE}
  attribute vec4 tint; varying vec4 vTint; varying vec3 vNormal; varying float vLit;
  #ifdef MOVING
    attribute vec3 spot, ahead; uniform float pixel, least;
  #endif
  #ifdef OLD
    attribute vec3 own; varying vec3 vOwn;
  #endif
  void main(){
    vec3 p = position, n = normal;
    #ifdef MOVING
      vec3 f = normalize(ahead), r = normalize(vec3(f.z, 0., -f.x)); mat3 m = mat3(r, cross(f, r), f);
      // Far away a little larger than life, or it would be lost.
      p = spot + m * p * clamp(length(shift + spot) * pixel * least, 1., 3.); n = m * n;
    #endif
    #ifdef OLD
      vOwn = own;
    #endif
    vTint = tint; vNormal = n;
    gl_Position = place(p);
    vLit = sunlit(vWorld);
  }`;
// tint: colour and how much it is glass.
const fragmentShader = `${LIGHT} ${AIR} varying vec3 vRel, vWorld, vNormal; varying vec4 vTint; varying float vLit;
  #ifdef OLD
    varying vec3 vOwn;
  #endif
  void main(){
    vec3 n = normalize(vNormal), view = normalize(-vRel), base = vTint.rgb;
    #ifdef OLD
      // Wood that lay in a lake for decades: worn fibres (own.z runs along them), algae in patches, silt on what is level.
      vec2 q = vec2(vOwn.x + vOwn.y * .8, vOwn.y * .6 - vOwn.x * .3);
      vec4 fibre = texture2D(grain, vec2(q.x * 1.9, vOwn.z * .11)), fleck = texture2D(grain, vec2(q.y * 2.6, vOwn.z * .55) + .37), patch_ = texture2D(grain, vec2(q.x * .33, vOwn.z * .21) + .11);
      base *= .5 + .62 * fibre.a + .4 * fleck.b;
      base *= 1. - .5 * smoothstep(.02, .004, abs(fibre.r - .5)) * smoothstep(.4, .6, fleck.r);
      base = mix(base, vec3(.105, .125, .04) * (.5 + fleck.a), .75 * smoothstep(.5, .68, patch_.r + (fleck.g - .5) * .3));
      base = mix(base, vec3(.2, .165, .11) * (.6 + .7 * fleck.b), smoothstep(.55, .95, n.y) * smoothstep(.35, .6, patch_.b + (fibre.g - .5) * .4) * .8);
    #endif
    // Snow lies on what is level.
    float snow = smoothstep(snowLine - 30., snowLine + 30., vWorld.y) * smoothstep(.6, .85, n.y) * .85 * (1. - step(.5, vTint.a)) * step(inLake.x, 0.);
    vec3 color = mix(base, vec3(.6, .64, .7), snow) * (sunColor * max(dot(n, sunDir), 0.) * vLit * uncovered(vRel) + ambient() * (.6 + .4 * n.y));
    color += vTint.a * (fogColor * .25 * pow(1. - max(dot(n, view), 0.), 2.) + sunColor * vLit * pow(max(dot(reflect(-view, n), sunDir), 0.), 60.) * .6 + vec3(.9, .5, .2) * smoothstep(.5, .95, night));
    gl_FragColor = vec4(air(color, vWorld), 1.);
    #include <colorspace_fragment>
  }`;

// moving: uniforms {pixel, least} for cars; least is the size in pixels of a metre of the car.
export const solidMaterial = (uniforms, shift, moving) => new T.ShaderMaterial({vertexShader: (moving ? '#define MOVING\n' : '') + vertexShader, fragmentShader, uniforms: {...uniforms, shift, ...moving}});

export class Solid {
  position = []; normal = []; tint = [];
  quad(a, b, c, d, tint, glass = 0) {
    const u = b.map((v, i) => v - a[i]), v = d.map((w, i) => w - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c, a, c, d]) { this.position.push(...p); this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.tint.push(...tint, glass); }
  }
  // A beam from a to b, `wide` across and `tall` upwards.
  beam(a, b, wide, tall, tint, glass) {
    const f = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const r = new T.Vector3(f.z, 0, -f.x);
    if (r.lengthSq() < 1e-6) r.set(1, 0, 0); else r.normalize();
    const u = new T.Vector3().crossVectors(f, r).multiplyScalar(tall / 2);
    r.multiplyScalar(wide / 2);
    const at = (p, s, t) => [p[0] + r.x * s + u.x * t, p[1] + r.y * s + u.y * t, p[2] + r.z * s + u.z * t];
    const A = [at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1)], B = [at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)];
    this.quad(A[1], A[0], A[3], A[2], tint, glass);
    this.quad(B[0], B[1], B[2], B[3], tint, glass);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], tint, glass); }
  }
  get empty() { return !this.position.length; }
  done() {
    const g = new T.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['tint', 4]]) g.setAttribute(name, new T.Float32BufferAttribute(this[name], n));
    g.computeBoundingSphere();
    return g;
  }
}
