"""Step 2: turn build/classes.npy into the GeoJSON the site draws.

  data/land.json     land polygons (holes are lakes and bays)
  data/surface.json  polygons with a 'layer'. Drawn over the land: park (all green ground), then its tones forest
                     (dark), wetland (light) and grass (bright) on top of it, sand, urban, building, paved (runways,
                     plazas). Drawn under the land: shallow (the sea's lighter shelf) and shore (the palest water: the
                     band along every coast, lakes and rivers). The deep sea is the map background.
  data/roads.json    road centre lines with a 'kind': highway, main
  data/streets.json  street centre lines (kind 'street'), loaded by the site after the first screen
  data/rails.json    railway centre lines

Roads are skeletons of the poster's road pixels. Where a place name covered a road, the two loose ends on
either side of the name are joined when they point at each other.
Usage: python poster_vectorize.py
"""
import json, math
import numpy as np, cv2
from scipy import ndimage
from skimage.morphology import skeletonize
from poster_classify import remove_grid, fill_unknown
from poster_common import *

X0, Y0 = FRAME[0], FRAME[1]
K3 = np.ones((3, 3), np.uint8)


def disk(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


# Output size. Coordinates keep 4 decimals (0.0001 deg, about 1/300 of a poster pixel), and features are packed
# into grid cells of CELL degrees per layer/kind as Multi* geometries. Thousands of small features made the files
# 40% bigger and slower to parse; whole-layer features would stop the Canvas renderer from skipping off-screen parts.
DECIMALS, CELL = 4, 8.0


def ring_ll(pts):
    out = []
    for x, y in pts:
        p = [round(v, DECIMALS) for v in px_to_ll(x + X0 + .5, y + Y0 + .5)]
        if not out or out[-1] != p:
            out.append(p)
    return out


# ---------- polygons ----------

def polygons(mask, eps=1.0, min_area=40, min_hole=40):
    """Mask -> list of GeoJSON polygon coordinate arrays (outer ring + holes), simplified by eps px."""
    cs, hier = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is None:
        return []
    hier = hier[0]
    out = []
    for i, h in enumerate(hier):
        if h[3] != -1 or cv2.contourArea(cs[i]) < min_area:
            continue
        rings = [cs[i]]
        j = h[2]
        while j != -1:
            if cv2.contourArea(cs[j]) >= min_hole:
                rings.append(cs[j])
            j = hier[j][0]
        poly = []
        for r in rings:
            a = cv2.approxPolyDP(r, eps, True).reshape(-1, 2)
            if len(a) < 3:
                continue
            ring = ring_ll(a.tolist())
            ring.append(ring[0])
            poly.append(ring)
        if poly and len(poly[0]) >= 4:
            out.append(poly)
    return out


def clean(mask, close=0, open_=0, min_size=0):
    m = mask.astype(np.uint8)
    if close:
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, disk(close))
    if open_:
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, disk(open_))
    if min_size:
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        keep = st[:, cv2.CC_STAT_AREA] >= min_size
        keep[0] = False
        m = keep[lab].astype(np.uint8)
    return m.astype(bool)


# ---------- skeleton graph ----------

OFFS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def trace(sk):
    """Skeleton -> list of paths (float (y, x) arrays). Junction pixel clusters collapse to one point (their
    centre), and every path that meets a junction ends exactly on that point, so the network stays joined."""
    ys, xs = np.nonzero(sk)
    H, W = sk.shape
    ids = np.full(sk.shape, -1, np.int64)
    ids[ys, xs] = np.arange(len(ys))
    nb = np.full((len(ys), 8), -1, np.int64)
    for k, (dy, dx) in enumerate(OFFS):
        yy, xx = ys + dy, xs + dx
        ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
        nb[ok, k] = ids[yy[ok], xx[ok]]
    deg = (nb >= 0).sum(1)
    junc = deg >= 3
    jm = np.zeros(sk.shape, np.uint8)
    jm[ys[junc], xs[junc]] = 1
    nj, jl = cv2.connectedComponents(jm, connectivity=8)
    cl = jl[ys, xs]                                    # cluster id per pixel (0 = not a junction)
    cy = np.bincount(cl, weights=ys, minlength=nj) / np.maximum(np.bincount(cl, minlength=nj), 1)
    cx = np.bincount(cl, weights=xs, minlength=nj) / np.maximum(np.bincount(cl, minlength=nj), 1)
    nbl = [r[r >= 0] for r in nb]
    seen = np.zeros(len(ys), bool)
    seen[junc] = True

    def point(i):
        return (cy[cl[i]], cx[cl[i]]) if junc[i] else (float(ys[i]), float(xs[i]))

    def walk(start, nxt):
        pts = [point(start)]
        prev, cur = start, nxt
        while True:
            if junc[cur]:
                pts.append(point(cur))
                break
            seen[cur] = True
            pts.append(point(cur))
            cand = [q for q in nbl[cur] if q != prev and not (junc[q] and junc[prev] and cl[q] == cl[prev])
                    and (not seen[q] or junc[q])]
            if not cand:
                break
            nxt_j = [q for q in cand if junc[q]]
            prev, cur = cur, (nxt_j[0] if nxt_j else cand[0])
            if cur == start:
                pts.append(point(cur))
                break
        return np.array(pts)

    paths = []
    for s in np.nonzero(junc)[0]:
        for q in nbl[s]:
            if not junc[q] and not seen[q]:
                paths.append(walk(s, q))
    for s in np.nonzero((deg <= 1) & ~seen)[0]:        # free ends not reached from a junction
        seen[s] = True
        if deg[s] == 1 and not seen[nbl[s][0]]:
            paths.append(walk(s, nbl[s][0]))
    for s in np.nonzero(~seen)[0]:                     # loops with no junction
        if not seen[s] and len(nbl[s]):
            seen[s] = True
            paths.append(walk(s, nbl[s][0]))
    return [p for p in paths if len(p) >= 2]


def end_counts(paths):
    cnt = {}
    for p in paths:
        for e in (tuple(p[0]), tuple(p[-1])):
            cnt[e] = cnt.get(e, 0) + 1
    return cnt


def length(p):
    return float(np.hypot(*np.diff(p, axis=0).T).sum())


def end_direction(path, at_start, n=10):
    p = path if at_start else path[::-1]
    a, b = p[0], p[min(n, len(p) - 1)]
    v = (a - b).astype(float)
    d = np.hypot(*v)
    return v / d if d else v


def prune(paths, min_len, min_isolated=None, min_loop=0, width=None, passes=1, keep=None):
    """Drop short spurs (a path with a loose end, shorter than min_len px), short isolated bits (both ends loose,
    shorter than min_isolated, default 2 * min_len) and small closed loops that touch nothing (light roofs and
    ponds traced as rings, shorter than min_loop).

    With width (drawn width per pixel, from the distance transform), a spur also goes when it is shorter than
    1.5x the width of the line it hangs off: the skeleton of a wide band grows a spur towards every bump of the
    band's outline, about half the band's width long. Removing a spur can leave another loose, so passes > 1
    repeats the pass. A spur whose loose end lies in keep (a name or shield, grown) stays whatever its length: it
    is the stub of a road the label cut, and the only end the join across the label can start from."""
    for _ in range(passes):
        cnt = end_counts(paths)
        out = []
        for p in paths:
            free = (cnt[tuple(p[0])] == 1) + (cnt[tuple(p[-1])] == 1)
            L = length(p)
            closed = tuple(p[0]) == tuple(p[-1]) and cnt[tuple(p[0])] == 2
            spur = min_len
            if width is not None and free == 1:
                q = np.round(p).astype(int)
                spur = max(min_len, 1.5 * float(np.median(width[q[:, 0], q[:, 1]])))
            if keep is not None and free == 1:
                e = p[0] if cnt[tuple(p[0])] == 1 else p[-1]
                if keep[int(round(e[0])), int(round(e[1]))]:
                    spur = 0
            if (free == 1 and L < spur) or (free == 2 and L < (min_isolated or 2 * min_len)) or (closed and L < min_loop):
                continue
            out.append(p)
        paths = out
    return paths


def strips(road_lines, white, labels=None, min_width=9.5, min_len=150):
    """White components that are wide along their whole length: runways and airstrips, not roads. A highway's
    lanes merge into a blob only at junctions, so their components stay narrower on average."""
    comp = road_lines & white
    n, lab = cv2.connectedComponents(comp.astype(np.uint8), connectivity=8)
    area = np.bincount(lab.ravel(), minlength=n).astype(float)
    sk = skeletonize(comp)
    slen = np.bincount(lab[sk], minlength=n).astype(float)
    strip = (slen >= min_len) & (area / np.maximum(slen, 1) >= min_width)
    # A short white bar 8 px or wider is an airstrip too (a route's lanes are 4-6 px wide, and a route's white run is
    # long), unless it ends at a place name: then it is a causeway or route cut by the name.
    bar = (slen >= 60) & (slen < 600) & (area / np.maximum(slen, 1) >= 8)
    if labels is not None:
        near_label = cv2.dilate(labels.astype(np.uint8), disk(8)).astype(bool)
        bar &= np.bincount(lab[comp & near_label], minlength=n) == 0
    strip |= bar
    strip[0] = False
    return strip[lab]


def link_gaps(paths, covered, cls=None, max_gap=420, max_angle=30, max_gap_by_cls=None, skip=()):
    """Join loose ends that face each other across a place name or route shield (covered = their mask), or, with
    covered None, across any short gap. Returns the links and the set of (path, at_start) ends they used.

    cls, if given, is a class per path (e.g. white route or grey street): only ends of the same class are joined, so a
    street that stops at a name is never tied to the highway on the far side. Pairs are taken cheapest first over the
    whole map (short, straight gaps before long or bent ones), so two lanes ending side by side pair up straight
    instead of crossing."""
    ends = []
    counts = {}
    for p in paths:
        for e in (tuple(p[0]), tuple(p[-1])):
            counts[e] = counts.get(e, 0) + 1
    # Which name or shield each end stops at (a label's glyphs, grown 12 px, as one component: a band's skeleton
    # ends about half the band's width short of the band, up to 10 px before the letters). Two ends at the same
    # one are joined even where the road bends under it: the bend is the only way across, and the curve below
    # follows both ends' directions. Ends at different labels, or none, must face each other.
    comp = None
    if covered is not None:
        comp = cv2.connectedComponents(cv2.dilate(covered.astype(np.uint8), disk(12)), connectivity=8)[1]
    for i, p in enumerate(paths):
        for at_start in (True, False):
            e = tuple(p[0] if at_start else p[-1])
            if counts[e] != 1 or length(p) < 6:
                continue
            y, x = int(round(e[0])), int(round(e[1]))
            if (i, at_start) in skip:
                continue
            if comp is not None and not comp[y, x]:
                continue
            ends.append((np.array(e, float), end_direction(p, at_start, n=20), i, at_start, comp[y, x] if comp is not None else 0))
    if not ends:
        return [], set()
    P = np.array([e[0] for e in ends])
    cosmax = math.cos(math.radians(max_angle))
    cands = []
    for a, (pa, da, ia, _, la) in enumerate(ends):
        v = P - pa
        dist = np.hypot(v[:, 0], v[:, 1])
        limit = max_gap_by_cls.get(cls[ia], max_gap) if (max_gap_by_cls and cls is not None) else max_gap
        for b in np.nonzero((dist > 2) & (dist < limit))[0]:
            if b <= a or ends[b][2] == ia or (cls is not None and cls[ia] != cls[ends[b][2]]):
                continue
            u = v[b] / dist[b]
            ca, cb = u @ da, -(u @ ends[b][1])
            same_label = la and la == ends[b][4]
            if same_label:
                if ca < COS_BEND or cb < COS_BEND:
                    continue
            elif ca < cosmax or cb < cosmax or (dist[b] > 120 and min(ca, cb) < COS_LONG):
                continue
            # the gap must lie mostly under the name (the curve that would be drawn, where the road bends under it)
            if covered is not None:
                if same_label:
                    q = np.round(hermite(pa, da, ends[b][0], ends[b][1])).astype(int)
                    yy, xx = q[:, 0].clip(0, covered.shape[0] - 1), q[:, 1].clip(0, covered.shape[1] - 1)
                else:
                    t = np.linspace(0, 1, max(4, int(dist[b] / 4)))
                    yy = (pa[0] + v[b, 0] * t).astype(int)
                    xx = (pa[1] + v[b, 1] * t).astype(int)
                if covered[yy, xx].mean() < 0.5:
                    continue
            cands.append((dist[b] * (1 + 4 * (2 - ca - cb)), a, b))
    used = set()
    links = []
    for _, a, b in sorted(cands):
        if a in used or b in used:
            continue
        used.update((a, b))
        links.append((ends[a][2], ends[b][2], hermite(ends[a][0], ends[a][1], ends[b][0], ends[b][1])))
    return links, {(ends[k][2], ends[k][3]) for k in used}


COS_LONG = math.cos(math.radians(20))
COS_BEND = math.cos(math.radians(60))   # ends at the same name or shield: the road may bend under it


def hermite(pa, da, pb, db):
    """A curve from pa to pb that leaves pa along da and arrives at pb against db (the ends' own directions), so
    a road that bends under a name is joined with a bend, not a straight cut across it."""
    d = float(np.hypot(*(pb - pa)))
    n = max(2, int(d / 8))
    t = np.linspace(0, 1, n + 1)[:, None]
    h00, h10, h01, h11 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2
    return h00 * pa + h10 * (da * d) + h01 * pb + h11 * (-db * d)


def merge_chains(paths, cls=None):
    """Join paths end to end wherever exactly two of them meet (pruning leaves such joints behind). With cls (a
    class per path) only paths of the same class join, so a white causeway is not averaged into the grey street it
    runs on to."""
    paths = [list(map(tuple, p)) for p in paths]
    alive = [True] * len(paths)
    at = {}
    for i, p in enumerate(paths):
        for e in (p[0], p[-1]):
            at.setdefault(e, []).append(i)
    changed = True
    while changed:
        changed = False
        for e, ids_ in list(at.items()):
            ids_ = [i for i in ids_ if alive[i]]
            at[e] = ids_
            if len(ids_) != 2 or ids_[0] == ids_[1]:
                continue
            a, b = ids_
            if cls is not None and cls[a] != cls[b]:
                continue
            pa, pb = paths[a], paths[b]
            if pa[-1] != e: pa = pa[::-1]
            if pb[0] != e: pb = pb[::-1]
            if pa[-1] != e or pb[0] != e:
                continue
            paths[a] = pa + pb[1:]
            alive[b] = False
            at[e] = []
            other = paths[a][-1]
            at[other] = [a if i == b else i for i in at.get(other, [])]
            changed = True
    if cls is not None:
        return [np.array(p) for p, ok in zip(paths, alive) if ok], [k for k, ok in zip(cls, alive) if ok]
    return [np.array(p) for p, ok in zip(paths, alive) if ok]


def smooth(p, sigma=3.0):
    """Gaussian smoothing along a path (sigma in px, about a lane's width): a skeleton wobbles 1-2 px from side to
    side of the drawn line, which showed as a wavy road. The end points stay put, so junctions keep meeting."""
    if len(p) < 7:
        return p
    q = ndimage.gaussian_filter1d(p, sigma, axis=0, mode='nearest')
    q[0], q[-1] = p[0], p[-1]
    return q


def line_ll(p, eps):
    a = cv2.approxPolyDP(p[:, ::-1].astype(np.float32).reshape(-1, 1, 2), eps, False).reshape(-1, 2)
    return ring_ll(a.tolist())


def feature_collection(features, key=None):
    """Packs features into one Multi* feature per (key value, grid cell of the first point)."""
    cells = {}
    for f in features:
        g = f['geometry']
        x, y = g['coordinates'][0] if g['type'] == 'LineString' else g['coordinates'][0][0]
        k = (f['properties'].get(key) if key else None, math.floor(x / CELL), math.floor(y / CELL))
        cells.setdefault(k, []).append(g)
    return {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': {key: v} if key else {},
         'geometry': {'type': 'Multi' + gs[0]['type'], 'coordinates': [g['coordinates'] for g in gs]}}
        for (v, _, _), gs in cells.items()]}


def save(name, fc):
    p = DATA / name
    p.write_text(json.dumps(fc, separators=(',', ':')))
    print(f'{name}: {len(fc["features"])} features, {p.stat().st_size / 1e6:.2f} MB')


# ---------- route shields ----------

# Half size in print px of each shield type's drawing (interstate shields carry a word band and are bigger).
# Measured on the poster (blue/red/white body, median over the shields): interstate 115 x 98 with its word band,
# U.S. and state 94 x 95, county 80 x 75, toll 76 x 75. An earlier 140 px wide interstate ellipse blanked the
# lanes 25 px either side of every shield, so the route broke there.
SHIELD_HALF = {'interstate': (60, 62), 'us': (50, 50), 'state': (50, 50), 'toll': (40, 40), 'county': (42, 40)}


def shield_mask(shape):
    m = np.zeros(shape, np.uint8)
    p = DATA / 'shields.json'
    for kind, _, u, v in (json.loads(p.read_text()) if p.exists() else []):
        x, y = (u - OFFSET) * SCALE - X0, (v - OFFSET) * SCALE - Y0
        hx, hy = SHIELD_HALF[kind]
        cv2.ellipse(m, (int(x), int(y)), (hx, hy), 0, 0, 360, 1, -1)
    return m.astype(bool)


def fill_tones(where, known):
    """Splits the pixels of `where` among tone masks. Each pixel keeps the tone it is known to have; a pixel of no
    known tone (under a letter, a road, a sea name) takes the tone most common around it, looking further out
    where a big label leaves nothing known nearby. Returns {tone: mask}."""
    names = list(known)
    votes = np.full(where.shape, -1, np.int8)
    for i, n in enumerate(names):
        votes[known[n]] = i
    todo = where & (votes < 0)
    for k in (31, 101, 301):
        if not todo.any():
            break
        score = np.stack([cv2.blur(known[n].astype(np.float32), (k, k)) for n in names])
        ok = todo & (score.max(0) > 0)
        votes[ok] = score.argmax(0)[ok].astype(np.int8)
        todo &= ~ok
    return {n: where & (votes == i) for i, n in enumerate(names)}


# ---------- main ----------

def main():
    DATA.mkdir(exist_ok=True)
    c = np.load(BUILD / 'classes.npy')
    labels = np.load(BUILD / 'labels_mask.npy')
    labels_raw = labels
    x0, y0, x1, y1 = FRAME
    img = remove_grid(load_poster())[y0:y1, x0:x1]
    under = []     # surface features drawn under the land (water tones)
    # How white the drawing is at a pixel (min RGB channel), tolerating a skeleton 1 px off the lane's centre.
    whiteness = cv2.dilate(img.min(2), K3)

    # Land: everything but water, coast smoothed a little. Roads and rails do not count as ground: a bridge or
    # causeway is drawn as a road over water, not as a strip of land (the ground under each road pixel is the most
    # common class around it).
    ground = fill_unknown(c, (c == ROAD) | (c == RAIL))
    land = cv2.medianBlur((ground != WATER).astype(np.uint8) * 255, 5) > 127
    land = clean(land, min_size=60)
    land &= ~clean(~land, min_size=0) | True
    save('land.json', feature_collection([{'type': 'Feature', 'properties': {}, 'geometry': {
        'type': 'Polygon', 'coordinates': p}} for p in polygons(land, eps=1.2, min_area=60, min_hole=80)]))

    # Water tones. The poster tints its water by depth: the open sea is the darkest (red channel 0), a lighter shelf
    # rings every coast (red 15-75), and the palest tint (red 75+) runs as a band along the shore and fills lakes and
    # rivers. Letters, roads and the sea names on the water do not carry the tint: those pixels take the tone most
    # common around them. The polygons are grown 3 px so they tuck under the land, which is drawn over them (an
    # earlier shallow layer drawn above the land turned the interior sea-blue).
    wr, wg, wb = (img[..., i].astype(np.int16) for i in range(3))
    water_px = (ground == WATER) & (c == WATER) & ~labels_raw & (wg - wr > 55) & (wb >= wg - 8)
    tones = {'shallow': water_px & (wr >= 15) & (wr < 75), 'shore': water_px & (wr >= 75)}
    tones = fill_tones(ground == WATER, {'deep': water_px & (wr < 15), **tones})
    for layer, m in tones.items():
        if layer == 'deep':
            continue
        m = clean(m, close=2, open_=2, min_size=300)
        m = cv2.dilate(m.astype(np.uint8), disk(3)).astype(bool)
        polys = polygons(m, eps=1.2, min_area=300, min_hole=300)
        under += [{'type': 'Feature', 'properties': {'layer': layer}, 'geometry': {'type': 'Polygon',
                   'coordinates': p}} for p in polys]
        print(f'  surface {layer}: {len(polys)}')

    # Route shields are white too, and their outlines would trace as small loop roads. Blank the road pixels under each
    # shield (positions from labels_source.py) and count the shield as covering, so the road is joined across it.
    shields = shield_mask(c.shape)
    labels = labels | shields
    # Roads: road pixels minus wide blobs (runways, plazas, car parks), which become 'paved' ground.
    road = (c == ROAD) & ~shields
    # Grey blobs 19 px across are car parks and aprons. A white blob is a road unless it is 33 px across: the
    # poster's routes are white carriageways up to 25 px wide where their lanes run together (U.S. 35 south of
    # Southside, the interstate through Vice City), and an earlier 25 px rule turned those into plazas, which cut
    # the route wherever its lanes touched.
    white_raw = img.min(2) >= LANE
    wide = cv2.morphologyEx((road & ~white_raw).astype(np.uint8), cv2.MORPH_OPEN, disk(9)).astype(bool) | \
        cv2.morphologyEx(road.astype(np.uint8), cv2.MORPH_OPEN, disk(16)).astype(bool)
    paved = clean(cv2.dilate(wide.astype(np.uint8), disk(2)).astype(bool) & road, open_=2, min_size=400)
    road_lines = clean(road & ~paved, min_size=12)
    # Narrow runways and airstrips: white strips 10-16 px wide, too narrow for the opening above. Judged on the
    # lanes as drawn, before they are fused below (a fused two-lane carriageway is 13 px wide all along).
    strip = strips(road_lines, whiteness >= WHITE, labels)
    paved |= strip
    road_lines &= ~strip
    # The rim of a runway or apron (its anti-aliased edge, 2-3 px outside the opened blob) would trace as a ring
    # around it: drop road pixels within 4 px of paved ground (a road leading in loses only its last 4 px).
    road_lines &= ~cv2.dilate(paved.astype(np.uint8), disk(4)).astype(bool)
    # A numbered route is traced as its carriageways: the white lanes (LANE: a 3 px lane's centre pixel reaches
    # only 218-230 after anti-aliasing, while a grey street tops out near 212) fused across the 2-3 px
    # dividers between them (closing by 3 px), each carriageway one band and one line. Two carriageways with a
    # median 7 px or wider stay two bands; where they run together they are one. Tracing the lanes one by one
    # (the earlier rule) broke every route into short strands wherever lanes merged or split, and a band's
    # centre line is smooth where a lane's edge pixels were not.
    route = road_lines & white_raw
    band = cv2.morphologyEx(route.astype(np.uint8), cv2.MORPH_CLOSE, disk(3)).astype(bool)
    band = clean(band, open_=1, min_size=40)
    # Thin grey roads still come out dashed in places: close gaps up to 6 px between grey pieces, away from
    # the bands (closing a street into a band would hang spurs off the route).
    grey = cv2.morphologyEx((road_lines & ~cv2.dilate(band.astype(np.uint8), disk(2)).astype(bool)).astype(np.uint8),
                            cv2.MORPH_CLOSE, disk(3)).astype(bool)
    road_lines = band | (grey & ~paved & ~band)

    # Surfaces. Roads run through every area, so each layer is closed over them before tracing outlines.
    cityish = (c == URBAN) | (c == BUILDING) | (c == ROAD) | (c == RAIL)
    urban = clean(cityish & land, close=6, open_=3, min_size=900) & ~clean(c == GREEN, open_=4)
    green = clean((c == GREEN) & land, close=3, open_=2, min_size=300)
    sand = clean((c == SAND) & land, close=2, open_=1, min_size=120)
    building = clean(c == BUILDING, open_=1, min_size=40)
    # Green tones, drawn over 'park' (all green ground). The poster paints dense forest and hill woods in a dark
    # green (luminance under 122 on a 0-255 scale), marsh and wet prairie in a pale one (140 and over), and golf
    # courses, orchards and lawns in a bright saturated green (green exceeds blue by 36 or more); the rest is its
    # mid blue-green. Pixels under letters and roads take the tone around them, as for the water.
    r, g, b = (img[..., i].astype(np.int16) for i in range(3))
    lum = (r + 2 * g + b) // 4
    green_px = (c == GREEN) & ~labels_raw & (g - r > 15) & (g > b + 3)
    tones = fill_tones(c == GREEN, {'grass': green_px & (g - b >= 36), 'forest': green_px & (g - b < 36) & (lum < 122),
                                    'wetland': green_px & (g - b < 36) & (lum >= 140),
                                    'wood': green_px & (g - b < 36) & (lum >= 122) & (lum < 140)})
    layers = [('park', green, 1.2, 300)]
    layers += [(layer, clean(tones[layer] & green, close=2, open_=2, min_size=300), 1.2, 300)
               for layer in ('forest', 'wetland', 'grass')]
    layers += [('urban', urban, 1.5, 900), ('sand', sand, 1.2, 120), ('paved', paved, 1.0, 400),
               ('building', building, 0.9, 40)]
    feats = []
    for layer, m, eps, area in layers:
        polys = polygons(m, eps=eps, min_area=area, min_hole=area)
        feats += [{'type': 'Feature', 'properties': {'layer': layer}, 'geometry': {'type': 'Polygon',
                   'coordinates': p}} for p in polys]
        print(f'  surface {layer}: {len(polys)}')
    # Order matters: the site draws the features in file order (under-land tones first, then park, its tones on top).
    save('surface.json', feature_collection(under + feats, 'layer'))

    # Road centre lines.
    width = ndimage.distance_transform_edt(road_lines) * 2
    sk = skeletonize(road_lines)
    at_label = cv2.dilate(labels.astype(np.uint8), disk(12)).astype(bool)
    paths = prune(trace(sk), min_len=16, min_isolated=40, min_loop=90, width=width, passes=2, keep=at_label)
    # A line on a band is a route (its centre line runs over the grey divider between the lanes, so its own
    # pixels are not white); any other line is as white as the pixels under it.
    def whiteness_of(p):
        q = np.round(p).astype(int)
        if band[q[:, 0], q[:, 1]].mean() >= 0.5:
            return 255.0
        return float(np.median(whiteness[q[:, 0], q[:, 1]]))
    paths, _ = merge_chains(paths, cls=[whiteness_of(p) >= WHITE for p in paths])
    # Width and whiteness are read on the raw skeleton, which lies on the drawn line; the smoothed path may sit a
    # pixel or two beside a 4 px lane. A wide band is smoothed harder: its skeleton wobbles with the band's outline.
    rows = []
    for p in paths:
        q = np.round(p).astype(int)
        w = float(np.median(width[q[:, 0], q[:, 1]]))
        wh = whiteness_of(p)
        rows.append((smooth(p, sigma=max(3.0, w / 3)), w, wh, length(p)))
    paths = [p for p, _, _, _ in rows]
    # A numbered route runs on under the biggest county names (420 px); a street that long under a name is more
    # often two different streets, so streets are joined only across smaller names (200 px).
    cls = [wh >= WHITE for _, _, wh, _ in rows]
    links, used = link_gaps(paths, labels, cls=cls, max_gap_by_cls={False: 200})
    # Short breaks anywhere (a lane's dropped edge pixels, a thin street fading into the green): same class, 30 px.
    short, _ = link_gaps(paths, None, cls=cls, max_gap=30, max_angle=35, skip=used)
    links += short
    np.save(BUILD / 'road_stats.npy', np.array([(w, wh, L) for _, w, wh, L in rows]))
    feats = []
    for p, w, wh, L in rows:
        kind = road_kind(w, wh, L)
        feats.append({'type': 'Feature', 'properties': {'kind': kind},
                      'geometry': {'type': 'LineString', 'coordinates': line_ll(p, 1.2)}})
    for ia, ib, seg in links:
        kind = max(road_kind(*rows[ia][1:]), road_kind(*rows[ib][1:]), key=KINDS.index)
        feats.append({'type': 'Feature', 'properties': {'kind': kind},
                      'geometry': {'type': 'LineString', 'coordinates': ring_ll(seg[:, ::-1].tolist())}})
    feats = [f for f in feats if len(f['geometry']['coordinates']) >= 2]
    print(f'  roads: {len(rows)} lines, {len(links) - len(short)} joined under names, {len(short)} short breaks closed')
    # Streets go to their own file: they are invisible on the first screen, so the site loads them after it opens.
    save('roads.json', feature_collection([f for f in feats if f['properties']['kind'] != 'street'], 'kind'))
    save('streets.json', feature_collection([f for f in feats if f['properties']['kind'] == 'street'], 'kind'))

    # Railways.
    rail = clean(c == RAIL, close=2, min_size=30)
    paths = merge_chains(prune(trace(skeletonize(rail)), min_len=12))
    paths = [p for p in paths if length(p) >= 10]
    paths = [smooth(p) for p in paths]
    links, _ = link_gaps(paths, labels | (c == ROAD))
    feats = [{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString',
              'coordinates': line_ll(p, 1.0)}} for p in paths]
    feats += [{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString',
               'coordinates': ring_ll(seg[:, ::-1].tolist())}} for _, _, seg in links]
    save('rails.json', feature_collection(feats))


# Road kind from how white the line is (min RGB channel) and its drawn width (px). The poster draws only its
# numbered routes (interstate, U.S., state, county, toll) in pure white, nearly all as two or more lanes with a divider;
# the next tier is wider light-grey roads, and streets are thin light-grey lines. Colour alone separates the routes:
# an earlier rule that also asked a route to be 13 px wide flipped one highway between classes wherever its lanes
# drew apart.
# A grey road counts as main only over a long run (MAIN_LENGTH px): the width of short pieces between junctions is
# too noisy, and they drew as scattered yellow dashes.
MAIN_WIDTH, MAIN_LENGTH, WHITE, LANE = 6.5, 150, 236, 218
KINDS = ['street', 'main', 'highway']


def road_kind(width, whiteness, length):
    if whiteness >= WHITE:
        return 'highway'
    if width >= MAIN_WIDTH and length >= MAIN_LENGTH:
        return 'main'
    return 'street'


if __name__ == '__main__':
    main()
