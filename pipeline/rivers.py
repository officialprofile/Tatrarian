"""Running water in the beds of its valleys: the map says which stream it is, the terrain where it flows."""
import heapq
import math
import numba as nb
import numpy as np
from scipy import ndimage
from config import CELL, W, H

BESIDE = ((-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1))
ROOM = 24           # cells around a mapped stream in which its valley floor is looked for
SPRING = 120        # cells that must drain through the place where a stream begins (0.3 ha)


@nb.njit(cache=True)
def drainage(height):
    """Cells that drain through each cell (hollows are filled first)."""
    h, w = height.shape
    parent, order = np.full(h * w, -1, np.int32), np.empty(h * w, np.int32)
    seen, count = np.zeros(h * w, np.bool_), 0
    heap = [(np.float32(0), np.int32(0))]
    heap.pop()
    for j in range(h):
        for i in range(w):
            if i in (0, w - 1) or j in (0, h - 1):
                seen[j * w + i] = True
                heapq.heappush(heap, (height[j, i], np.int32(j * w + i)))
    while heap:
        z, k = heapq.heappop(heap)
        order[count] = k
        count += 1
        for di, dj in BESIDE:
            i, j = k % w + di, k // w + dj
            m = j * w + i
            if 0 <= i < w and 0 <= j < h and not seen[m]:
                seen[m] = True
                parent[m] = k
                heapq.heappush(heap, (max(z, height[j, i]), np.int32(m)))
    area = np.ones(h * w, np.float32)
    for k in order[::-1]:
        if parent[k] >= 0:
            area[parent[k]] += area[k]
    return area.reshape(h, w)


@nb.njit(cache=True)
def cheapest(height, cost, start, goal):
    """The way from the start cell to any goal cell: cheap ground, and no climbing."""
    h, w = height.shape
    best, back = np.full(h * w, np.inf, np.float32), np.full(h * w, -1, np.int32)
    best[start] = 0
    heap = [(np.float32(0), np.int32(start))]
    while heap:
        d, k = heapq.heappop(heap)
        if d > best[k]:
            continue
        i, j = k % w, k // w
        if goal[j, i]:
            path = [k]
            while back[path[-1]] >= 0:
                path.append(back[path[-1]])
            return np.array(path[::-1])
        for di, dj in BESIDE:
            a, b = i + di, j + dj
            if 0 <= a < w and 0 <= b < h and cost[b, a] < 1e6:
                step = np.float32(d + math.hypot(di, dj) * cost[b, a] + 1.5 * max(0., height[b, a] - height[j, i]))
                m = b * w + a
                if step < best[m]:
                    best[m] = step
                    back[m] = k
                    heapq.heappush(heap, (step, np.int32(m)))
    return np.array([np.int32(start)])


@nb.njit(cache=True)
def downhill(z, weight):
    """The closest line that never rises (pool adjacent violators)."""
    n, size, value, mass = 0, np.zeros(len(z), np.int64), np.zeros(len(z)), np.zeros(len(z))
    for v, m in zip(z, weight):
        size[n], value[n], mass[n] = 1, v, m
        n += 1
        while n > 1 and value[n - 1] > value[n - 2]:
            total = mass[n - 1] + mass[n - 2]
            value[n - 2] = (value[n - 2] * mass[n - 2] + value[n - 1] * mass[n - 1]) / total
            mass[n - 2] = total
            size[n - 2] += size[n - 1]
            n -= 1
    out, at = np.empty(len(z)), 0
    for k in range(n):
        out[at:at + size[k]] = value[k]
        at += size[k]
    return out


@nb.njit(cache=True)
def nearest(x, y, reach, near, which):
    """For every cell the nearest of the points (in cells): its distance and number."""
    h, w = near.shape
    for k in range(len(x)):
        for j in range(max(0, int(y[k] - reach)), min(h, int(y[k] + reach) + 2)):
            for i in range(max(0, int(x[k] - reach)), min(w, int(x[k] + reach) + 2)):
                d = math.hypot(i - x[k], j - y[k])
                if d < near[j, i]:
                    near[j, i], which[j, i] = d, k


def sample(height, x, y):
    return ndimage.map_coordinates(height, [y, x], order=1, mode='nearest')


def crossings(ways, roads):
    """Where the ways (local metres) meet the roads: {way number: [(metres along the way, road number, sine of the angle)]}."""
    SIDE, cells = 40, {}
    for r, road in enumerate(roads):
        for a, b in zip(road['p'], road['p'][1:]):
            for i in range(int(min(a[0], b[0]) // SIDE), int(max(a[0], b[0]) // SIDE) + 1):
                for j in range(int(min(a[1], b[1]) // SIDE), int(max(a[1], b[1]) // SIDE) + 1):
                    cells.setdefault((i, j), []).append((r, a, b))
    out = {}
    for k, w in enumerate(ways):
        run, found = 0, {}
        for a, b in zip(w, w[1:]):
            ux, uy = b[0] - a[0], b[1] - a[1]
            size = math.hypot(ux, uy)
            for i in range(int(min(a[0], b[0]) // SIDE), int(max(a[0], b[0]) // SIDE) + 1):
                for j in range(int(min(a[1], b[1]) // SIDE), int(max(a[1], b[1]) // SIDE) + 1):
                    for r, c, d in cells.get((i, j), ()):
                        vx, vy = d[0] - c[0], d[1] - c[1]
                        across = ux * vy - uy * vx
                        if not across:
                            continue
                        t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / across
                        u = ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / across
                        if 0 <= t <= 1 and 0 <= u <= 1:
                            found[round(run + t * size, 1), r] = abs(across) / (size * math.hypot(vx, vy))
            run += size
        if found:
            out[k] = [(at, r, sine) for (at, r), sine in sorted(found.items())]
    return out


def smooth(v):
    """Round the corners of the lattice, but keep both ends."""
    out = np.convolve(np.pad(v.astype(float), 2, mode='edge'), np.array([1, 2, 3, 2, 1]) / 9, 'valid')
    out[[0, -1]] = v[[0, -1]]
    return out


def route(ways, open_, length, height, cover, area, gates, built, paved):
    """Move every way (local metres, running down) into the bed of its valley and give it a falling water level.

    Among houses and beside roads the map is trusted more than the terrain, and always where a way meets a road.
    open_: numbers of the ways that are not in a pipe; length: metres of stream above a node;
    area: see drainage(); gates: {way: [(metres along it, metres to keep on both sides, in a pipe?, how far to move it east, north)]};
    built, paved: cells under houses and roads.
    Returns [(way number, x, y, level, standing water, in a pipe)] in cells."""
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    wet = cover & 7 == 7
    tame = (ndimage.distance_transform_edt(~built) < 6) | (ndimage.distance_transform_edt(~paved) < 3)
    # Whose cell it is (way number + 1), and the level of the water there.
    owner, surface = np.zeros((H, W), np.int32), np.full((H, W), np.nan, np.float32)
    through = {}
    for k, w in enumerate(ways):
        for p in w:
            through.setdefault(key(p), []).append(k)
    out = []
    # The big ones first; their tributaries then end in them.
    for k in sorted(open_, key=lambda k: -length.get(key(ways[k][-1]), 0)):
        a = np.array(ways[k]) / CELL
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(a, axis=0).T))])
        s = np.linspace(0, run[-1], max(2, int(run[-1] * 2) + 1))
        x, y = np.interp(s, run, a[:, 0]), np.interp(s, run, a[:, 1])
        there = (x > 1) & (x < W - 2) & (y > 1) & (y < H - 2)
        if there.sum() < 2:
            continue
        # The piece inside the area.
        first, last = np.flatnonzero(there)[[0, -1]]
        whole = last == len(s) - 1
        s, x, y = s[first:last + 1], np.clip(x[first:last + 1], 1, W - 2), np.clip(y[first:last + 1], 1, H - 2)
        # At a road the way is kept, moved to where the road is crossed.
        kept, pipe = np.zeros(len(s), bool), np.zeros(len(s), bool)
        for at, half, closed, east, north in gates.get(k, ()):
            away = abs(s * CELL - at)
            kept |= away < half + 5
            if closed:
                pipe |= away < half
            share = np.clip(1 - (away - half - 5) / 20, 0, 1) / CELL
            x, y = x + share * east, y + share * north
        x, y = np.clip(x, 1, W - 2), np.clip(y, 1, H - 2)
        i0, j0 = max(0, int(x.min()) - ROOM), max(0, int(y.min()) - ROOM)
        at = np.s_[j0:int(y.max()) + ROOM + 2, i0:int(x.max()) + ROOM + 2]
        z, size = height[at], area[at]
        mark = np.ones(z.shape, bool)
        mark[np.round(y - j0).astype(int), np.round(x - i0).astype(int)] = False
        off = ndimage.distance_transform_edt(mark)
        cost = np.where(off < ROOM, .06 + 1 / (1 + size / 120) + .5 * (off / 6) ** 2, 1e9).astype(np.float32)
        others = owner[at]
        cost[others > 0] += .6
        cost[paved[at] & (off > 0)] += 4
        cost[built[at]] += 40
        J, I = np.ogrid[:z.shape[0], :z.shape[1]]

        def snap(px, py):
            d = np.hypot(I - px + i0, J - py + j0)
            score = np.where(d < 5, np.log(size) - (d / 2.5) ** 2 - 20 * built[at], -np.inf)
            return divmod(int(score.argmax()), z.shape[1])
        # Pieces: at the roads (2), among houses (1), in the open (0).
        town = ndimage.binary_closing(np.pad(tame[np.round(y).astype(int), np.round(x).astype(int)], 20, mode='edge'), iterations=12)
        town = ndimage.binary_opening(town, iterations=6)[20:-20]
        sort = np.where(kept, 2, town.astype(int))
        cuts = [0, *(np.flatnonzero(np.diff(sort)) + 1), len(s) - 1]
        cuts = [c for n, c in enumerate(cuts) if not n or c > cuts[n - 1]]
        below = [m + 1 for m in through[key(ways[k][-1])] if m != k]
        px, py, closed = [], [], []
        for c0, c1 in zip(cuts, cuts[1:]):
            line = np.s_[c0:c1 + 1]
            mx, my, final = x[line], y[line], c1 == len(s) - 1
            kind = sort[(c0 + c1) // 2]
            goal = np.zeros(z.shape, bool)
            joins = False
            if final and whole and below:
                goal = np.isin(others, below) & (np.hypot(I - x[-1] + i0, J - y[-1] + j0) < 8)
                joins = goal.any()
            meets = not joins or np.hypot(*(np.argwhere(goal) - [y[-1] - j0, x[-1] - i0]).T).min() < 1.5
            if kind < 2 or not meets:
                free = c0 == 0 and not kind
                sj, si = snap(x[0], y[0]) if free else (int(round(my[0])) - j0, int(round(mx[0])) - i0)
                if not joins:
                    goal[snap(x[-1], y[-1]) if final and not kind else (int(round(my[-1])) - j0, int(round(mx[-1])) - i0)] = True
                path = cheapest(z, cost, sj * z.shape[1] + si, goal)
                nx, ny = path % z.shape[1] + i0, path // z.shape[1] + j0
                if len(path) > 1:
                    gain = sample(height, mx, my).mean() - sample(height, nx, ny).mean()
                    if not kind or not meets or gain > .7:
                        nx, ny = nx.astype(float), ny.astype(float)
                        if not free:
                            nx[0], ny[0] = mx[0], my[0]
                        if not joins and not (final and not kind):
                            nx[-1], ny[-1] = mx[-1], my[-1]
                        mx, my = smooth(smooth(nx)), smooth(smooth(ny))
            new = np.zeros(len(mx), bool)
            if len(mx) == c1 + 1 - c0:
                new = pipe[line].copy()
            skip = 1 if len(px) else 0
            px, py, closed = np.append(px, mx[skip:]), np.append(py, my[skip:]), np.append(closed, new[skip:]).astype(bool)
        px, py = np.clip(smooth(px), 1, W - 2), np.clip(smooth(py), 1, H - 2)
        i, j = np.round(px).astype(int), np.round(py).astype(int)
        # A spring needs some ground above it to gather water from.
        if not length.get(key(ways[k][0])):
            dry = np.cumsum((area[j, i] >= SPRING) | wet[j, i] | tame[j, i]) == 0
            px, py, i, j, closed = (v[~dry] for v in (px, py, i, j, closed))
        if len(px) < 8:
            continue
        # Standing water and the stream it flows into have their levels already.
        z = sample(height, px, py)
        fixed = wet[j, i]
        z[fixed] = height[j, i][fixed]
        if owner[j[-1], i[-1]] and not fixed[-1]:
            z[-1], fixed[-1] = min(z[-1], surface[j[-1], i[-1]]), True
        level = downhill(z, np.where(fixed, 200., np.where(closed, .001, 1.)))
        owner[j, i], surface[j, i] = k + 1, level
        out.append((k, px, py, level, fixed, closed))
    return out


def bottom(level, half):
    """The bed under a stream with this level and half of its width."""
    return level - np.minimum(.25 + .2 * half, .8)


@nb.njit(cache=True)
def corners(x, y):
    """The triangle (see index() in terrain.js) under a point in cells: its corners and how much each of them counts."""
    i, j = int(x), int(y)
    u, v = x - i, y - j
    if (i + j) % 2 == 0:
        return (j, i, 1 - max(u, v)), (j, i + 1, max(0., u - v)), (j + 1, i, max(0., v - u)), (j + 1, i + 1, min(u, v))
    return (j, i, max(0., 1 - u - v)), (j, i + 1, min(u, 1 - v)), (j + 1, i, min(1 - u, v)), (j + 1, i + 1, max(0., u + v - 1))


@nb.njit(cache=True)
def under(x, y, bed, whose, shape):
    """The bed at every cell whose triangles the streams run over: that of the nearest point, of the lower stream where
    two of them meet. A bank left standing there would make the water climb. Infinite elsewhere."""
    lowest, value = np.full(shape, np.inf, np.float32), np.full(shape, np.inf, np.float32)
    near, last = np.full(shape, np.inf, np.float32), np.full(shape, -1, np.int32)
    for k in range(len(x)):
        for j, i, share in corners(x[k], y[k]):
            if share < .02:
                continue
            if last[j, i] != whose[k]:
                lowest[j, i], near[j, i], last[j, i] = min(lowest[j, i], value[j, i]), np.inf, whose[k]
            away = math.hypot(x[k] - i, y[k] - j)
            if away < near[j, i]:
                near[j, i], value[j, i] = away, bed[k]
    return np.minimum(lowest, value)


@nb.njit(cache=True)
def ground_at(height, x, y):
    """Heights of the drawn triangles at points in cells."""
    out = np.zeros(len(x), np.float32)
    for k in range(len(x)):
        for j, i, share in corners(x[k], y[k]):
            out[k] += share * height[j, i]
    return out


@nb.njit(cache=True)
def hidden(ground, bed, whose, road, shore):
    """Points of streams with no water to be seen: a road covers the bed, or a lower stream has cut a hole across it,
    which the water, never climbing, would have to fill."""
    out, level = np.zeros(len(ground), np.bool_), -np.inf
    for k in range(len(ground) - 1, -1, -1):             # up the stream
        if k == len(ground) - 1 or whose[k] != whose[k + 1]:
            level = -np.inf
        covered = road[k] and ground[k] - bed[k] > .6 and not shore[k]
        level = -np.inf if covered else max(level, ground[k])
        out[k] = covered or level - ground[k] > .6 and not shore[k]
    return out


def beds(streams, height, cover, firm):
    """Cut a bed for every stream [(x, y, level, half width)] (cells, metres) and close the gaps in its banks.

    firm: cells that stay as they are. Returns the terrain, and for every stream where it is hidden."""
    fine = [[np.interp(np.linspace(0, len(s[0]) - 1, 3 * len(s[0]) - 2), range(len(s[0])), v) for v in s] for s in streams]
    x, y, level, half = map(np.concatenate, zip(*fine))
    near, which = np.full((H, W), 99, np.float32), np.zeros((H, W), np.int32)
    nearest(x, y, half.max() / CELL + 2, near, which)
    cut = np.maximum(sample(height, x, y) - level, 0)
    level, half, cut = level[which], half[which], cut[which]
    dry, beside = (cover & 7 != 7) & ~firm, near * CELL - half - 3.6        # metres from the edge of the bed
    bed, bank = dry & (beside < 0), dry & (beside >= 0) & (beside < 6)
    height[bed] = bottom(level, half)[bed]
    # Where the bed was cut deep its banks sink with it; ground lower than the water beside it is raised a little.
    sunk = np.maximum(height - cut, np.minimum(height, level + .1 + 1.3 * beside))
    height[bank] = np.maximum(sunk, np.minimum(level + .15, height + 1.5))[bank]
    x, y = np.clip(x, 0, W - 1.01), np.clip(y, 0, H - 1.01)
    lows, sizes = bottom(*map(np.concatenate, list(zip(*fine))[2:])), [len(s[0]) for s in fine]
    whose = np.repeat(np.arange(len(fine)), sizes)
    low = under(x, y, lows, whose, height.shape)
    run = np.isfinite(low) & (cover & 7 != 7) & ~firm
    height[run] = low[run]
    shore = ndimage.binary_dilation(cover & 7 == 7)[np.round(y).astype(int), np.round(x).astype(int)]
    road = ground_at(firm.astype(np.float32), x, y) > .02
    dark = hidden(ground_at(height, x, y), lows, whose, road, shore)
    return height, [part[::3] for part in np.split(dark, np.cumsum(sizes)[:-1])]
