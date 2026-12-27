// The panels are nearly clear, so their letters follow the picture behind them: light on a dark wood, dark on a meadow or the sky.
const EVERY = .5, DARK = .36, BRIGHT = .43, ROWS = [.2, .5, .8];      // seconds; brightness 0-1; where across the height of a panel

export function createInk(renderer, panels) {
  const gl = renderer.getContext(), canvas = renderer.domElement, buffer = gl.createBuffer(), seen = new Map();
  let since = 0, asked = null;

  // The pixels are fetched without waiting for the graphics card: asked for now, read a few frames later.
  function ask() {
    const scale = canvas.width / innerWidth, list = [];
    let size = 0;
    for (const p of panels) {
      const r = p.getBoundingClientRect(), x = Math.max(0, Math.round(r.left * scale)), w = Math.min(canvas.width, Math.round(r.right * scale)) - x;
      if (w < 1 || !r.height) { seen.delete(p); continue; }
      list.push({p, x, w, at: size, rows: ROWS.map(k => Math.max(0, Math.min(canvas.height - 1, Math.round(canvas.height - (r.top + r.height * k) * scale))))});
      size += w * 4 * ROWS.length;
    }
    if (!size) return;
    renderer.setRenderTarget(null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
    for (const {x, w, at, rows} of list) rows.forEach((y, i) => gl.readPixels(x, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, at + i * w * 4));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    asked = {list, size, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)};
    gl.flush();
  }
  function answer() {
    const {list, size, sync} = asked, state = gl.clientWaitSync(sync, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(sync);
    asked = null;
    if (state === gl.WAIT_FAILED) return;
    const pixels = new Uint8Array(size);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    for (const {p, w, at} of list) {
      let sum = 0;
      const n = w * ROWS.length;
      for (let i = at; i < at + n * 4; i += 4) sum += pixels[i] * .3 + pixels[i + 1] * .59 + pixels[i + 2] * .11;
      const bright = sum / n / 255, was = p.classList.contains('night'), dark = bright < (was ? BRIGHT : DARK), last = seen.get(p);
      // A change has to last for two looks, unless the panel has just been opened.
      if (dark !== was && (last === undefined || last !== was)) p.classList.toggle('night', dark);
      seen.set(p, dark);
    }
  }
  // Right after the picture has been drawn.
  return function update(dt) {
    since += dt;
    if (asked) answer();
    else if (since > EVERY || panels.some(p => !p.hidden && !seen.has(p)) && since > .1) { since = 0; ask(); }
  };
}
