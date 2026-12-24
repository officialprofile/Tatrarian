// Shaded relief of the whole area. The small map grows when clicked; on the large one a click takes you there.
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
  g.lineWidth = 1.5;
  for (const t of trails) {
    g.strokeStyle = {red: '#c62f27', blue: '#2560c0', green: '#17803c', yellow: '#d8a900', black: '#222'}[t.c] || '#7a5030';
    for (const s of t.s) {
      g.beginPath();
      s.forEach(([x, n], i) => g[i ? 'lineTo' : 'moveTo'](x / step, h - n / step));
      g.stroke();
    }
  }
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const label = () => canvas.setAttribute('aria-label', box.classList.contains('big') ? 'Mapa. Kliknij miejsce, aby się tam przenieść.' : 'Powiększ mapę');
  const resize = big => { box.classList.toggle('big', big); label(); };
  label();
  canvas.addEventListener('click', e => {
    if (!box.classList.contains('big')) return resize(true);
    const r = canvas.getBoundingClientRect(), edge = canvas.clientLeft;
    controls.goTo((e.clientX - r.left - edge) / (r.width - 2 * edge) * terrain.width,
      (1 - (e.clientY - r.top - edge) / (r.height - 2 * edge)) * terrain.depth, 350, 900);
  });
  canvas.addEventListener('keydown', e => { if (e.code === 'Enter') resize(!box.classList.contains('big')); });
  function draw() {
    c.drawImage(relief, 0, 0);
    c.save();
    c.translate(controls.state.body.x / step, h + controls.state.body.z / step);
    c.rotate(controls.state.yaw);
    const s = w / (box.classList.contains('big') ? 90 : 50);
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
    c.restore();
  }
  return {draw, resize, toggle: () => resize(!box.classList.contains('big'))};
}
