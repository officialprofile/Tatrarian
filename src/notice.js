// The name of the place one has just come to, shown at the top for a moment.
import {lineDistance} from './geo.js';

// How near one has to be, in metres; lakes are taken from their shores, valleys from their lines, gullies from close by.
const NEAR = {peak: 80, saddle: 70, ridge: 60, cliff: 60, waterfall: 60, spring: 40, hut: 80, clearing: 250, village: 700, landmark: 60, lake: 60}, VALLEY = 350, GULLY = 60, SHORE = 25;
// Seconds between two names on foot and in the air, and away from a place before its name comes back.
const GAP = 8, FLYING = 16, AGAIN = 240;
// From the air only the big things count.
const HIGH = 60, big = p => ['peak', 'lake', 'hut', 'village'].includes(p.k) || /^(Hala|Polana) /.test(p.n), wide = v => /dolin/i.test(v.n);

// Only names worth telling: those with an article, all huts and villages, and the clearings called so.
const known = p => NEAR[p.k] && (p.d || p.k === 'hut' || p.k === 'village' || /^(Hala|Polana) /.test(p.n));

export function whereabouts({places, valleys, lake}) {
  const told = places.filter(known), waters = new Map(), seen = [told, told.filter(big)], lines = [valleys, valleys.filter(wide)];
  for (const p of told) if (p.k === 'lake' && lake(p.x, p.y)) waters.set(lake(p.x, p.y), p.n);
  const reach = p => p.k === 'village' && !p.d ? 250 : NEAR[p.k];
  // above: metres over the ground; from high up everything counts as near sooner.
  return (x, n, above = 0) => {
    const air = above > HIGH ? 1 : 0, far = Math.min(3, 1 + above / 250);
    for (const [a, b] of [[0, 0], [SHORE, 0], [-SHORE, 0], [0, SHORE], [0, -SHORE]]) { const name = waters.get(lake(x + a, n + b)); if (name) return name; }
    let name = null, best = 1;
    for (const p of seen[air]) { const d = Math.hypot(p.x - x, p.y - n) / (reach(p) * far); if (d < best) { best = d; name = p.n; } }
    if (name) return name;
    for (const v of lines[air]) { const d = lineDistance(x, n, v.p) / (wide(v) ? VALLEY : GULLY); if (d < best) { best = d; name = v.n; } }
    return name;
  };
}

// Returns what to call a few times per second; time in seconds.
export function createNotice(where, show) {
  const last = new Map();
  let here = null, since = 0, free = 0, from = [0, 0];
  return (time, x, n, above) => {
    // After a journey the name comes at once, even if it was seen a moment ago.
    if (Math.hypot(x - from[0], n - from[1]) > 300) { last.clear(); free = 0; }
    from = [x, n];
    const name = where(x, n, above);
    if (name !== here) { here = name; since = time; }
    if (!name) return;
    if (time - (last.get(name) ?? -Infinity) < AGAIN) return void last.set(name, time);
    if (time - since < 1 || time < free) return;
    last.set(name, time);
    free = time + (above > HIGH ? FLYING : GAP);
    show(name);
  };
}
