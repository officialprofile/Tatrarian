// Thin things that must not vanish in the distance: ropes and rails, at least about a pixel wide.
import * as T from 'three';
import {LIGHT, AIR} from './shading.js';
import {PLACE} from './solid.js';

const vertexShader = `${LIGHT} ${PLACE}
  attribute vec3 along; attribute float side; uniform float thick, pixel, faint; varying float vAlpha, vLit;
  void main(){
    vec3 rel = shift + position; float d = length(rel), wide = max(thick, d * pixel * 1.15);
    vec3 across = cross(normalize(along), rel / d); float l = length(across);
    vAlpha = clamp(thick / wide, mix(.75, faint, smoothstep(400., 5000., d)), 1.);
    gl_Position = place(position + across / max(l, .05) * side * wide * .5);
    vLit = sunlit(vWorld);
  }`;
const fragmentShader = `${LIGHT} ${AIR} varying vec3 vRel, vWorld; varying float vAlpha, vLit; uniform vec3 tint;
  void main(){
    gl_FragColor = vec4(air(tint * (sunColor * .45 * vLit + ambient()), vWorld), vAlpha);
    #include <colorspace_fragment>
  }`;

export const ropeMaterial = (uniforms, shift, pixel, thick, tint, faint = .3) => new T.ShaderMaterial({vertexShader, fragmentShader, transparent: true, depthWrite: false, side: T.DoubleSide,
  uniforms: {...uniforms, shift, pixel, thick: {value: thick}, faint: {value: faint}, tint: {value: new T.Color(...tint)}}});

// lines: arrays of points [x, y, z].
export function ropeGeometry(lines) {
  const position = [], along = [], side = [], index = [];
  for (const p of lines) p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], k = position.length / 3;
    position.push(...q, ...q);
    for (let s = 0; s < 2; s++) along.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    side.push(-1, 1);
    if (i) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(along, 3));
  g.setAttribute('side', new T.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}
