"""Step 2: turn build/classes.npy into the GeoJSON the site draws.

  data/land.json     land polygons (holes are lakes and bays)
  data/surface.json  polygons with a 'layer': park (green), sand, urban, building, paved (runways, plazas)
  data/roads.json    road centre lines with a 'kind': highway, main, street
  data/rails.json    railway centre lines

Roads are skeletons of the poster's road pixels. Where a place name covered a road, the two loose ends on
either side of the name are joined when they point at each other.
Usage: python poster_vectorize.py
"""
import json, math
import numpy as np, cv2
from scipy import ndimage
from skimage.morphology import skeletonize
from poster_classify import remove_grid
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


def prune(paths, min_len):
    """Drop short spurs (a path with a loose end, shorter than min_len px) and short isolated bits."""
    cnt = end_counts(paths)
    out = []
    for p in paths:
        free = (cnt[tuple(p[0])] == 1) + (cnt[tuple(p[-1])] == 1)
        L = length(p)
        if (free == 1 and L < min_len) or (free == 2 and L < 2 * min_len):
            continue
        out.append(p)
    return out


def link_gaps(paths, covered, max_gap=320, max_angle=28):
    """Join loose ends that face each other across a place name (covered = label mask)."""
    ends = []
    counts = {}
    for p in paths:
        for e in (tuple(p[0]), tuple(p[-1])):
            counts[e] = counts.get(e, 0) + 1
    for i, p in enumerate(paths):
        for at_start in (True, False):
            e = tuple(p[0] if at_start else p[-1])
            if counts[e] != 1 or length(p) < 6:
                continue
            y, x = int(round(e[0])), int(round(e[1]))
            if not covered[max(0, y - 6):y + 7, max(0, x - 6):x + 7].any():
                continue
            ends.append((np.array(e, float), end_direction(p, at_start), i))
    if not ends:
        return []
    P = np.array([e[0] for e in ends])
    used = set()
    links = []
    cosmax = math.cos(math.radians(max_angle))
    order = sorted(range(len(ends)), key=lambda i: 0)
    for a in order:
        if a in used:
            continue
        pa, da, ia = ends[a]
        v = P - pa
        dist = np.hypot(v[:, 0], v[:, 1])
        best, bd = None, max_gap
        for b in np.nonzero((dist > 2) & (dist < max_gap))[0]:
            if b in used or ends[b][2] == ia:
                continue
            u = v[b] / dist[b]
            if u @ da < cosmax or -(u @ ends[b][1]) < cosmax:
                continue
            # the gap must lie mostly under the name
            t = np.linspace(0, 1, max(4, int(dist[b] / 4)))
            yy = (pa[0] + v[b, 0] * t).astype(int)
            xx = (pa[1] + v[b, 1] * t).astype(int)
            if covered[yy, xx].mean() < 0.6:
                continue
            if dist[b] < bd:
                best, bd = b, dist[b]
        if best is not None:
            used.update((a, best))
            links.append((ia, ends[best][2], np.stack([pa, ends[best][0]])))
    return links


def merge_chains(paths):
    """Join paths end to end wherever exactly two of them meet (pruning leaves such joints behind)."""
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
    return [np.array(p) for p, ok in zip(paths, alive) if ok]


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


# ---------- main ----------

def main():
    DATA.mkdir(exist_ok=True)
    c = np.load(BUILD / 'classes.npy')
    labels = np.load(BUILD / 'labels_mask.npy')
    x0, y0, x1, y1 = FRAME
    img = remove_grid(load_poster())[y0:y1, x0:x1]
    # How white the drawing is at or right next to a pixel: a merged highway's centre line can fall on the grey
    # gap between two white lanes.
    whiteness = cv2.dilate(img.min(2), np.ones((7, 7), np.uint8))

    # Land: everything but water, coast smoothed a little.
    land = cv2.medianBlur((c != WATER).astype(np.uint8) * 255, 5) > 127
    land = clean(land, min_size=60)
    land &= ~clean(~land, min_size=0) | True
    save('land.json', feature_collection([{'type': 'Feature', 'properties': {}, 'geometry': {
        'type': 'Polygon', 'coordinates': p}} for p in polygons(land, eps=1.2, min_area=60, min_hole=80)]))

    # Roads: road pixels minus wide blobs (runways, plazas, car parks), which become 'paved' ground.
    road = (c == ROAD) & land
    wide = cv2.morphologyEx(road.astype(np.uint8), cv2.MORPH_OPEN, disk(9)).astype(bool)
    paved = clean(cv2.dilate(wide.astype(np.uint8), disk(2)).astype(bool) & road, open_=2, min_size=400)
    road_lines = clean(road & ~paved, close=1, min_size=12)
    # The poster draws a highway as two to four white lanes: merge them into one band so it gets one line.
    white = road_lines & (whiteness >= WHITE)
    road_lines |= cv2.morphologyEx(white.astype(np.uint8), cv2.MORPH_CLOSE, disk(5)).astype(bool) & land & ~paved

    # Surfaces. Roads run through every area, so each layer is closed over them before tracing outlines.
    cityish = (c == URBAN) | (c == BUILDING) | (c == ROAD) | (c == RAIL)
    urban = clean(cityish & land, close=6, open_=3, min_size=900) & ~clean(c == GREEN, open_=4)
    green = clean((c == GREEN) & land, close=3, open_=2, min_size=300)
    sand = clean((c == SAND) & land, close=2, open_=1, min_size=120)
    building = clean(c == BUILDING, open_=1, min_size=40)
    feats = []
    for layer, m, eps, area in [('park', green, 1.2, 300), ('urban', urban, 1.5, 900), ('sand', sand, 1.2, 120),
                                ('paved', paved, 1.0, 400), ('building', building, 0.9, 40)]:
        polys = polygons(m, eps=eps, min_area=area, min_hole=area)
        feats += [{'type': 'Feature', 'properties': {'layer': layer}, 'geometry': {'type': 'Polygon',
                   'coordinates': p}} for p in polys]
        print(f'  surface {layer}: {len(polys)}')
    save('surface.json', feature_collection(feats, 'layer'))

    # Road centre lines.
    width = ndimage.distance_transform_edt(road_lines) * 2
    sk = skeletonize(road_lines)
    paths = merge_chains(prune(trace(sk), min_len=12))
    links = link_gaps(paths, labels)
    rows = []
    for p in paths:
        q = np.round(p).astype(int)
        w = float(np.median(width[q[:, 0], q[:, 1]]))
        wh = float(np.median(whiteness[q[:, 0], q[:, 1]]))
        L = length(p)
        rows.append((p, w, wh, L))
    np.save(BUILD / 'road_stats.npy', np.array([(w, wh, L) for _, w, wh, L in rows]))
    feats = []
    for p, w, wh, L in rows:
        kind = road_kind(w, wh)
        feats.append({'type': 'Feature', 'properties': {'kind': kind},
                      'geometry': {'type': 'LineString', 'coordinates': line_ll(p, 0.9)}})
    for ia, ib, seg in links:
        kind = road_kind(*rows[ia][1:3])
        feats.append({'type': 'Feature', 'properties': {'kind': kind},
                      'geometry': {'type': 'LineString', 'coordinates': ring_ll(seg[:, ::-1].tolist())}})
    feats = [f for f in feats if len(f['geometry']['coordinates']) >= 2]
    print(f'  roads: {len(rows)} lines, {len(links)} joined under names')
    save('roads.json', feature_collection(feats, 'kind'))

    # Railways.
    rail = clean(c == RAIL, close=2, min_size=30)
    paths = merge_chains(prune(trace(skeletonize(rail)), min_len=12))
    paths = [p for p in paths if length(p) >= 10]
    links = link_gaps(paths, labels | (c == ROAD))
    feats = [{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString',
              'coordinates': line_ll(p, 1.0)}} for p in paths]
    feats += [{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'LineString',
               'coordinates': ring_ll(seg[:, ::-1].tolist())}} for _, _, seg in links]
    save('rails.json', feature_collection(feats))


# Road kind from the drawn width (px) and how white the line is (min RGB channel): the poster draws
# highways as wide pure-white bands, main roads white, and streets light grey.
HIGHWAY_WIDTH, MAIN_WIDTH, WHITE = 13, 6, 236


def road_kind(width, whiteness):
    if whiteness >= WHITE and width >= HIGHWAY_WIDTH:
        return 'highway'
    if whiteness >= WHITE and width >= MAIN_WIDTH:
        return 'main'
    return 'street'


if __name__ == '__main__':
    main()
