// Pure functions shared by the app and the tests. Coordinates are metres from
// the grid origin: x east, n north. In the three.js scene z = -n.

// Heights in metres from the packed grid (see pack_height in pipeline/build.py).
export function unpackHeight(buffer, width) {
  const b = new Uint8Array(buffer), size = b.length / 2, out = new Float32Array(size), above = new Int32Array(width);
  for (let k = 0; k < size;) {
    for (let i = 0, run = 0; i < width; i++, k++) {
      const z = b[k] | b[k + size] << 8;
      run += (z >>> 1) ^ -(z & 1);
      above[i] += run;
      out[k] = above[i] / 10;
    }
  }
  return out;
}

export function bilinear(grid, width, height, gx, gy) {
  const x = Math.max(0, Math.min(width - 1.001, gx)), y = Math.max(0, Math.min(height - 1.001, gy));
  const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * width + i;
  return (grid[k] * (1 - a) + grid[k + 1] * a) * (1 - b)
    + (grid[k + width] * (1 - a) + grid[k + width + 1] * a) * b;
}

// Vegetation belts of the Tatras (metres above sea level).
export function belt(e) {
  if (e < 1250) return 'regiel dolny';
  if (e < 1550) return 'regiel górny';
  if (e < 1800) return 'piętro kosodrzewiny';
  if (e < 2300) return 'piętro halne';
  return 'piętro turniowe';
}

export function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function lineDistance(x, n, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    best = Math.min(best, segmentDistance(x, n, ...points[i - 1], ...points[i]));
  }
  return best;
}

// Sun direction as [east, up, north] at 49.2 N, 20 E for the time shown by the clocks there
// in the middle of the month (summer time from April to October).
export function sunDirection(hour, month) {
  const rad = Math.PI / 180, lat = 49.2 * rad, day = month * 30.4 - 15;
  const g = (357.5 + .9856 * day) * rad, long = (280.5 + .9856 * day) * rad + 1.915 * rad * Math.sin(g);
  const dec = Math.asin(Math.sin(23.44 * rad) * Math.sin(long));
  // The sundial is ahead of or behind the clock by up to a quarter of an hour.
  const dial = (9.87 * Math.sin(2 * long) - 7.66 * Math.sin(g)) / 60;
  const h = (hour - (month > 3 && month < 11 ? 1 : 0) + (20 - 15) / 15 + dial - 12) * 15 * rad;
  return [
    -Math.cos(dec) * Math.sin(h),
    Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h),
    Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(h)
  ];
}

// The moon among the stars of the month, [east, up, north]. Three quarters of it are lit, and it goes round with them: from January to June
// it waxes and shines from dusk, later it wanes and rises in the evening or at night. So it climbs at least 25 degrees in every
// month, and every night has a dark part too.
export function moonDirection(hour, month) {
  const rad = Math.PI / 180, day = month * 30.4 - 15, tilt = 23.44 * rad;
  const long = (280.5 + .9856 * day + 1.915 * Math.sin((357.5 + .9856 * day) * rad) + (month < 7 ? 120 : 240)) * rad;
  const star = [Math.cos(long), Math.sin(long) * Math.cos(tilt), Math.sin(long) * Math.sin(tilt)], m = skyTurn(hour, month);
  const [e, up, south] = [0, 3, 6].map(i => m[i] * star[0] + m[i + 1] * star[1] + m[i + 2] * star[2]);
  return [e, up, -south];
}

// How the sky is turned at the same place and time: rows of the matrix from the places of stars (x to right ascension 0,
// y to 6 h, z to the pole) to [east, up, south], the axes of the scene.
export function skyTurn(hour, month) {
  const rad = Math.PI / 180, lat = 49.2 * rad, sun = hour - (month > 3 && month < 11 ? 1 : 0) + (20 - 15) / 15 - 12, day = month * 30.4 - 15 + (sun + 24) % 24 / 24;      // counted from noon: no leap at midnight
  // Local sidereal time: what crosses the meridian in the south now.
  const t = (sun * 15 + 280.5 + .9856 * day) * rad, s = Math.sin(t), c = Math.cos(t), S = Math.sin(lat), C = Math.cos(lat);
  return [-s, c, 0, C * c, C * s, S, S * c, S * s, -C];
}

// First point where a ray meets the ground. height(x, n) gives metres a.s.l.
export function hitTerrain(height, origin, dir, far = 25000) {
  let t = 1, last = 0;
  while (t < far) {
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    if (y < height(x, -z)) {
      for (let i = 0; i < 12; i++) {
        const m = (last + t) / 2;
        if (origin.y + dir.y * m < height(origin.x + dir.x * m, -(origin.z + dir.z * m))) t = m; else last = m;
      }
      return {x: origin.x + dir.x * t, n: -(origin.z + dir.z * t), d: t};
    }
    last = t;
    t += Math.max(2, t * .012);
  }
  return null;
}

export const KINDS = {
  peak: 'szczyt', saddle: 'przełęcz', valley: 'dolina', lake: 'staw', waterfall: 'wodospad',
  hut: 'schronisko', cave: 'jaskinia', spring: 'źródło', cliff: 'ściana', ridge: 'grań',
  village: 'miejscowość', viewpoint: 'punkt widokowy', museum: 'muzeum', clearing: 'polana / miejsce', lift: 'kolej linowa',
  landmark: 'ciekawe miejsce'
};
