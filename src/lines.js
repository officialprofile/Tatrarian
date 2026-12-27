// Trails, streams and roads are painted into textures per terrain chunk, so they
// follow the ground exactly.
import * as T from 'three';

const PAINT = {red: '#e0342b', blue: '#2766d8', green: '#1f9a48', yellow: '#f2c417', black: '#1c1c1c'};

// Painted trail signs (white, colour, white) on stones beside the near trails.
// street(x, n): metres to the nearest street, where there are none.
export function createMarkers(scene, terrain, trails, street) {
  const GAP = 22, points = [];
  for (const t of trails) {
    for (const s of t.s) {
      let run = 0;
      for (let i = 1; i < s.length; i++) {
        const [ax, an] = s[i - 1], [bx, bn] = s[i], length = Math.hypot(bx - ax, bn - an);
        for (; run < length; run += GAP) {
          const k = run / length, turn = Math.atan2(bx - ax, bn - an);
          const x = ax + (bx - ax) * k + Math.cos(turn) * 2.2, n = an + (bn - an) * k - Math.sin(turn) * 2.2;
          if (street(x, n) > .4) points.push({x, n, turn, c: PAINT[t.c] || '#8a5a2b'});
        }
        run -= length;
      }
    }
  }
  const make = (geometry, colour) => {
    const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial({color: colour}), 900);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const stone = make(new T.BoxGeometry(.28, .4, .2).translate(0, .2, 0), 0xf1efe8);
  const stripe = make(new T.BoxGeometry(.3, .11, .22).translate(0, .24, 0), 0xffffff);
  const dummy = new T.Object3D(), colour = new T.Color(), last = {x: 1e9, n: 1e9, grown: -1};

  return function update(camera, visible) {
    stone.visible = stripe.visible = visible;
    const x = camera.position.x, n = -camera.position.z;
    // Again when finer ground has arrived: they stand on it.
    if (!visible || Math.hypot(x - last.x, n - last.n) < 40 && terrain.grown === last.grown) return;
    Object.assign(last, {x, n, grown: terrain.grown});
    let count = 0;
    for (const p of points) {
      if (count === 900 || Math.abs(p.x - x) > 450 || Math.abs(p.n - n) > 450) continue;
      dummy.position.set(p.x, terrain.height(p.x, p.n) - .05, -p.n);
      dummy.rotation.y = -p.turn;
      dummy.updateMatrix();
      stone.setMatrixAt(count, dummy.matrix);
      stripe.setMatrixAt(count, dummy.matrix);
      stripe.setColorAt(count++, colour.set(p.c));
    }
    for (const mesh of [stone, stripe]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

// Streams and roads share one texture: blue is water, red asphalt, green paving, red with green gravel, all three a railway.
const GROUND = {gravel: '#ff0', rail: '#fff', paved: '#0f0', asphalt: '#f00'};
// How far from a trail its texture still knows the distance: [metres per pixel, metres].
const REACH = [[1.5, 14], [3, 20], [6, 36], [Infinity, 80]];

// Colour of the nearest trail and how close it is: 255 on it, 0 at `reach` metres. segments: {p: points, rgb}; the first row is the southern one.
export function trace(segments, x0, n0, width, depth, pixels, reach) {
  const size = width / pixels, rows = Math.round(depth / size), out = new Uint8Array(pixels * rows * 4), best = new Float32Array(pixels * rows).fill(reach);
  for (const {p, rgb} of segments) for (let k = 1; k < p.length; k++) {
    const [ax, an] = p[k - 1], dx = p[k][0] - ax, dn = p[k][1] - an, l = dx * dx + dn * dn || 1;
    const from = (a, b, o) => Math.max(0, Math.floor((Math.min(a, b) - reach - o) / size)), to = (a, b, o, end) => Math.min(end, Math.ceil((Math.max(a, b) + reach - o) / size));
    const i1 = to(ax, ax + dx, x0, pixels), j1 = to(an, an + dn, n0, rows);
    for (let j = from(an, an + dn, n0); j < j1; j++) for (let i = from(ax, ax + dx, x0); i < i1; i++) {
      const x = x0 + (i + .5) * size - ax, n = n0 + (j + .5) * size - an, t = Math.max(0, Math.min(1, (x * dx + n * dn) / l)), d = Math.hypot(x - dx * t, n - dn * t), m = j * pixels + i;
      if (d >= best[m] + .01 || d >= reach) continue;
      best[m] = d;
      out.set(rgb, m * 4);
      out[m * 4 + 3] = 255 * (1 - d / reach);
    }
  }
  return {data: out, rows};
}

// roads: {lines: {kind: [{p, w}]}, areas: {kind: [points]}}
export function createLinePainter(trailList, streams, roads) {
  const bounds = points => points.reduce((b, [x, n]) =>
    [Math.min(b[0], x), Math.min(b[1], n), Math.max(b[2], x), Math.max(b[3], n)], [1e9, 1e9, -1e9, -1e9]);
  const trailSegs = trailList.flatMap(t => { const hex = parseInt((PAINT[t.c] || '#8a5a2b').slice(1), 16), rgb = [hex >> 16, hex >> 8 & 255, hex & 255]; return t.s.map(p => ({p, rgb, b: bounds(p)})); });
  const none = new T.DataTexture(new Uint8Array(4), 1, 1);
  none.needsUpdate = true;
  const waySegs = [...streams.map(s => ({p: s.p, w: (s.w[0] + s.w[1]) / 2 + 1, c: '#00f', b: bounds(s.p)})),
    ...Object.entries(GROUND).flatMap(([kind, c]) => [...(roads.areas[kind] || []).map(p => ({p, c, fill: true, b: bounds(p)})), ...roads.lines[kind].map(r => ({p: r.p, w: r.w[0], c, b: bounds(r.p)}))])];

  const touching = (list, x0, n0, width, depth, rim) => list.filter(s => s.b[0] < x0 + width + rim && s.b[2] > x0 - rim && s.b[1] < n0 + depth + rim && s.b[3] > n0 - rim);
  return {
    ways(x0, n0, width, depth, pixels) {
      const canvas = document.createElement('canvas'), scale = pixels / width, rows = Math.round(depth * scale);
      canvas.width = pixels;
      canvas.height = rows;
      const g = canvas.getContext('2d', {alpha: false});
      g.fillRect(0, 0, pixels, rows);
      g.lineJoin = g.lineCap = 'round';
      for (const s of touching(waySegs, x0, n0, width, depth, 20)) {
        g.strokeStyle = s.c;
        if (s.w) g.lineWidth = Math.max(.8, s.w * scale);
        g.beginPath();
        s.p.forEach(([x, n], i) => g[i ? 'lineTo' : 'moveTo']((x - x0) * scale, rows - (n - n0) * scale));
        if (s.fill) { g.fillStyle = s.c; g.fill(); } else g.stroke();
      }
      const texture = new T.CanvasTexture(canvas);
      texture.anisotropy = 4;
      return texture;
    },
    // [texture, its reach]; how wide the line is drawn is decided in the shader, so it does not jump where a coarser texture begins.
    trails(x0, n0, width, depth, pixels) {
      const reach = REACH.find(([size]) => width / pixels < size)[1], list = touching(trailSegs, x0, n0, width, depth, reach);
      if (!list.length) return [none, reach];
      const {data, rows} = trace(list, x0, n0, width, depth, pixels, reach), texture = new T.DataTexture(data, pixels, rows);
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = true;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.magFilter = T.LinearFilter;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      return [texture, reach];
    }
  };
}
