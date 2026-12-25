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
const GROUND = {gravel: '#ff0', rail: '#fff', paved: '#0f0', asphalt: '#f00'}, TRAILS = 1024;

// roads: {lines: {kind: [{p, w}]}, areas: {kind: [points]}}
export function createLinePainter(trails, streams, roads) {
  const bounds = points => points.reduce((b, [x, n]) =>
    [Math.min(b[0], x), Math.min(b[1], n), Math.max(b[2], x), Math.max(b[3], n)], [1e9, 1e9, -1e9, -1e9]);
  const trailSegs = trails.flatMap(t => t.s.map(p => ({p, c: PAINT[t.c] || '#8a5a2b', b: bounds(p)})));
  const waySegs = [...streams.map(s => ({p: s.p, w: (s.w[0] + s.w[1]) / 2 + 1, c: '#00f', b: bounds(s.p)})),
    ...Object.entries(GROUND).flatMap(([kind, c]) => [...(roads.areas[kind] || []).map(p => ({p, c, fill: true, b: bounds(p)})), ...roads.lines[kind].map(r => ({p: r.p, w: r.w[0], c, b: bounds(r.p)}))])];

  return (x0, n0, width, depth, pixels) => {
    const touching = list => list.filter(s => s.b[0] < x0 + width + 20 && s.b[2] > x0 - 20
      && s.b[1] < n0 + depth + 20 && s.b[3] > n0 - 20);
    const draw = (list, pixels, strokes, colorSpace = T.NoColorSpace) => {
      const canvas = document.createElement('canvas'), scale = pixels / width, rows = Math.round(depth * scale), solid = colorSpace === T.NoColorSpace;
      canvas.width = pixels;
      canvas.height = rows;
      const g = canvas.getContext('2d', {alpha: !solid});
      if (solid) g.fillRect(0, 0, pixels, rows);
      g.lineJoin = g.lineCap = 'round';
      for (const [width, colour] of strokes) {
        g.lineWidth = width;
        for (const s of list) {
          g.strokeStyle = colour || s.c;
          if (s.w) g.lineWidth = Math.max(.8, s.w * scale);
          g.beginPath();
          s.p.forEach(([x, n], i) => g[i ? 'lineTo' : 'moveTo']((x - x0) * scale, rows - (n - n0) * scale));
          if (s.fill) { g.fillStyle = s.c; g.fill(); } else g.stroke();
        }
      }
      const texture = new T.CanvasTexture(canvas);
      texture.colorSpace = colorSpace;
      texture.anisotropy = 4;
      return texture;
    };
    const small = Math.min(pixels, width > 1e4 ? pixels : TRAILS), near = Math.max(1.6, 3 * small / width);
    return {
      trails: draw(touching(trailSegs), small, [[near * 1.4, '#f4f1e8'], [near, null]], T.SRGBColorSpace),
      ways: draw(touching(waySegs), pixels, [[1, null]])
    };
  };
}
