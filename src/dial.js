// A 24-hour ring: drag the sun (or the moon) around it to set the time of day.
// height(hour): sine of the sun's height above the horizon; the ring shows when it is day.
export function createDial(root, hour, onChange, height) {
  const C = 60, R = 46, NS = 'http://www.w3.org/2000/svg';
  const node = (tag, attributes, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
    parent.append(e);
    return e;
  };
  // Noon at the top, midnight at the bottom.
  const at = (h, r = R) => {
    const a = (h - 12) / 24 * Math.PI * 2;
    return [C + Math.sin(a) * r, C - Math.cos(a) * r];
  };
  const svg = node('svg', {viewBox: '0 0 120 120', role: 'slider', tabindex: 0, 'aria-label': 'Pora dnia',
    'aria-valuemin': 0, 'aria-valuemax': 24}, root);
  const colours = [[-.2, '#0b1230'], [-.1, '#1c2756'], [-.03, '#7a4a68'], [.06, '#d9774a'], [.16, '#f2c46b'], [.4, '#8cc3ee'], [1, '#6fb1ea']];
  const ring = Array.from({length: 96}, (_, i) => {
    const [x1, y1] = at(i / 4), [x2, y2] = at(i / 4 + .28);
    return node('path', {d: `M${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}`, 'stroke-width': 13, fill: 'none'}, svg);
  });
  const paint = () => { ring.forEach((p, i) => p.setAttribute('stroke', colours.find(([top]) => height(i / 4 + .125) <= top)[1])); set(hour, false); };
  for (const h of [0, 6, 12, 18]) {
    const [x, y] = at(h, 31);
    node('text', {x, y: y + 3, 'text-anchor': 'middle'}, svg).textContent = h;
  }
  const knob = node('g', {}, svg);
  node('circle', {r: 10, fill: '#fff'}, knob);
  const symbol = node('text', {y: 5, 'text-anchor': 'middle', class: 'symbol'}, knob);
  const label = node('text', {x: C, y: C + 5, 'text-anchor': 'middle', class: 'time'}, svg);

  function set(h, notify = true) {
    hour = (h + 24) % 24;
    const [x, y] = at(hour), day = height(hour) > -.015;
    knob.setAttribute('transform', `translate(${x} ${y})`);
    symbol.textContent = day ? '☀' : '☾';
    symbol.style.fill = day ? '#d97b00' : '#2a3560';
    const minutes = Math.floor(hour * 60 + .001);
    label.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    svg.setAttribute('aria-valuenow', hour);
    svg.setAttribute('aria-valuetext', label.textContent);
    if (notify) onChange(hour);
  }
  const follow = e => {
    const box = svg.getBoundingClientRect();
    const a = Math.atan2(e.clientX - box.left - box.width / 2, box.top + box.height / 2 - e.clientY);
    set(Math.round((a / (Math.PI * 2) * 24 + 12) * 4) / 4);
  };
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); follow(e); });
  svg.addEventListener('pointermove', e => { if (svg.hasPointerCapture(e.pointerId)) follow(e); });
  svg.addEventListener('keydown', e => {
    const step = {ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25}[e.code];
    if (step) { e.preventDefault(); e.stopPropagation(); set(hour + step); }
  });
  paint();
  return {get hour() { return hour; }, set, paint};
}
