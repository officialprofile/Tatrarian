// Shaded relief of the whole area. The small map grows when clicked; on the large one a click takes you there.
// The wheel magnifies both.
export function createMinimap(box, canvas, terrain, trails, controls) {
  const {w, h, height, cover} = terrain.overview, step = terrain.meta.cell * terrain.meta.coarse;
  const relief = document.createElement('canvas');
  relief.width = w;
  relief.height = h;
  const g = relief.getContext('2d'), image = g.createImageData(w, h);
  const tint = [null, [70, 110, 70], [110, 140, 80], [170, 180, 120], [170, 165, 155], [155, 150, 145], [190, 160, 140], [60, 130, 190]];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i, z = height[k];
      const dx = height[j * w + Math.min(w - 1, i + 1)] - height[j * w + Math.max(0, i - 1)];
      const dy = height[Math.min(h - 1, j + 1) * w + i] - height[Math.max(0, j - 1) * w + i];
      const light = Math.max(.35, Math.min(1.35, .9 + (dx - dy) / (step * 2.2)));
      const c = tint[cover[k] & 7] || (z > 2000 ? tint[5] : z > 1500 ? tint[3] : [150, 170, 110]);
      image.data.set([c[0] * light, c[1] * light, c[2] * light, 255], ((h - 1 - j) * w + i) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  // Trails as curves, so that they stay sharp when the map is magnified.
  const curves = new Map();
  for (const t of trails) {
    const colour = {red: '#c62f27', blue: '#2560c0', green: '#17803c', yellow: '#d8a900', black: '#222'}[t.c] || '#7a5030';
    if (!curves.has(colour)) curves.set(colour, new Path2D());
    for (const s of t.s) s.forEach(([x, n], i) => curves.get(colour)[i ? 'lineTo' : 'moveTo'](x / step, h - n / step));
  }
  canvas.width = 1376;
  canvas.height = Math.round(canvas.width * h / w);
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, MAX = 16, {body} = controls.state;
  // The visible part: magnification and middle (in pixels of the relief).
  let zoom = 1, cx = w / 2, cy = h / 2, coloured = true, drag = null;
  const large = () => box.classList.contains('big'), hold = (v, size) => Math.max(size / zoom / 2, Math.min(size - size / zoom / 2, v));
  const label = () => canvas.setAttribute('aria-label', large() ? 'Mapa. Kliknij miejsce, aby się tam przenieść.' : 'Powiększ mapę');
  const resize = big => { if (big === large()) return; box.classList.toggle('big', big); label(); follow(); draw(); };
  const follow = () => { cx = body.x / step; cy = h + body.z / step; };
  // Where the pointer is, 0-1 across and down the map, and the place on the relief under it.
  const pointer = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const under = ([u, v]) => [cx + (u - .5) * w / zoom, cy + (v - .5) * h / zoom];
  label();
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const at = pointer(e), [x, y] = under(at);
    zoom = Math.max(1, Math.min(MAX, zoom * Math.exp(-e.deltaY * .002)));
    // The place under the pointer stays there.
    cx = x - (at[0] - .5) * w / zoom;
    cy = y - (at[1] - .5) * h / zoom;
    draw();
  }, {passive: false});
  canvas.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY, far: 0}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const k = w / zoom / canvas.clientWidth, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    Object.assign(drag, {x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy)});
    if (large() && drag.far > 5) { cx -= dx * k; cy -= dy * k; draw(); }
  });
  canvas.addEventListener('click', e => {
    if (drag?.far > 5) return;
    if (!large()) return resize(true);
    const [x, y] = under(pointer(e));
    controls.goTo(x * step, (h - y) * step, 350, 900);
  });
  canvas.addEventListener('keydown', e => { if (e.code === 'Enter') resize(!large()); });
  function draw() {
    // The small map keeps you in the middle.
    if (!large()) follow();
    cx = hold(cx, w);
    cy = hold(cy, h);
    const k = W / w * zoom, x0 = cx - w / zoom / 2, y0 = cy - h / zoom / 2;
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    c.drawImage(relief, 0, 0);
    c.lineWidth = W / canvas.clientWidth * Math.min(1.8, .35 + .18 * zoom) / k;
    c.lineJoin = 'round';
    for (const [colour, path] of curves) { c.strokeStyle = coloured ? colour : '#5d4c3b'; c.stroke(path); }
    const s = W / canvas.clientWidth * (large() ? 7.5 : 4.6);
    c.setTransform(1, 0, 0, 1, (body.x / step - x0) * k, (h + body.z / step - y0) * k);
    c.rotate(controls.state.yaw);
    c.beginPath();
    c.moveTo(0, -s);
    c.lineTo(s * .65, s * .7);
    c.lineTo(-s * .65, s * .7);
    c.closePath();
    c.fillStyle = '#ff3b30';
    c.strokeStyle = '#fff';
    c.lineWidth = s / 5;
    c.fill();
    c.stroke();
  }
  return {draw, resize, toggle: () => resize(!large()), paint(on) { coloured = on; draw(); }};
}
