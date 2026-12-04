"""Compare the generated map with the poster, tile by tile, and write an HTML report.

Tiles are the poster's own 600 px grid cells (the grid lines printed on the map). For each tile the report shows
the poster crop, the same area drawn from data/*.json in the site's light palette, and the poster with our lines
laid over it. Numbers per tile:

  road recall     centre-line pixels of the poster's roads (skeleton; not under a name or shield) within TOL px of
                  one of our road lines
  road precision  pixels of our road lines that lie within TOL px of a poster road pixel
  route recall/precision  the same for the poster's white numbered routes vs our 'highway' lines
  water IoU       poster water vs our land polygons

Writes build/compare/report.html and the tile images next to it. Reads build/classes.npy (from poster_classify.py)
and data/*.json (from poster_vectorize.py).
Usage: python compare_tiles.py [--tile 3,7 ...] [--notes notes.html] [--report-only]
  --tile        col,row of the poster grid; default all tiles with land
  --notes       an HTML fragment shown at the top of the report
  --report-only rebuild report.html from stats.json without recomputing
  COMPARE_DATA=dir   read the GeoJSON from another folder (a before/after: run it into COMPARE_OUT=build/compare_before,
                     and the main report then shows those numbers as 'before')
"""
import json, math, re, sys, html, pathlib
import numpy as np, cv2
from scipy import ndimage
from poster_common import *
from skimage.morphology import skeletonize
from poster_vectorize import shield_mask, strips

import os
OUT = pathlib.Path(os.environ.get('COMPARE_OUT', BUILD / 'compare'))   # COMPARE_DATA: read another data folder (for a before/after)
DATA_DIR = pathlib.Path(os.environ.get('COMPARE_DATA', DATA))
TILE = 600
TOL = 5
# First grid line is at GRID_X[0] = 787: cells start one step earlier.
TX0, TY0 = GRID_X[0] - TILE, GRID_Y[0] - TILE
COLS = math.ceil((FRAME[2] - TX0) / TILE)
ROWS = math.ceil((FRAME[3] - TY0) / TILE)

# Site light palette, read from map-renderer/src/palette.js so the report and the site never drift, as BGR for OpenCV.
def bgr(h):
    h = h.lstrip('#')
    return (int(h[4:6], 16), int(h[2:4], 16), int(h[0:2], 16))

_PAL_SRC = (ROOT.parent / 'map-renderer' / 'src' / 'palette.js').read_text()
_PAL_SRC = _PAL_SRC[_PAL_SRC.index('light:{'):]
PAL = {k: bgr(v) for k, v in re.findall(r"(\w+):'(#[0-9a-fA-F]{6})'", _PAL_SRC[:_PAL_SRC.index('}')])}
# Drawn under the land, in this order, then over it.
UNDER_LAND = ('shallow', 'shore')
OVER_LAND = ('park', 'forest', 'wetland', 'grass', 'sand', 'urban', 'paved', 'building')
# Line widths at poster scale (px): casing, fill.
WIDTH = {'street': (4, 2), 'main': (5, 3), 'highway': (5, 3)}   # about the site at zoom 5.3 (1 poster px = 1.3 site px)
OVER = {'highway': (0, 200, 0), 'main': (0, 140, 255), 'street': (255, 200, 0), 'rail': (255, 0, 200)}


def ll_to_px(lng, lat):
    u = (lng + 180) / 360 * 1024
    v = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 1024
    return (u - OFFSET) * SCALE, (v - OFFSET) * SCALE


def load_geojson(name):
    p = DATA_DIR / name
    return json.loads(p.read_text())['features'] if p.exists() else []


def iter_lines(features):
    for f in features:
        g, kind = f['geometry'], f['properties'].get('kind', '')
        parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        for part in parts:
            yield kind, np.array([ll_to_px(*p) for p in part])


def iter_polys(features):
    for f in features:
        g, layer = f['geometry'], f['properties'].get('layer', '')
        parts = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for rings in parts:
            yield layer, [np.array([ll_to_px(*p) for p in r]) for r in rings]


def to_tile(pts, x0, y0):
    return np.round((pts - (x0, y0)) * 1).astype(np.int32).reshape(-1, 1, 2)


def in_tile(pts, x0, y0, pad=40):
    return (pts[:, 0] > x0 - pad).any() and (pts[:, 0] < x0 + TILE + pad).any() and \
           (pts[:, 1] > y0 - pad).any() and (pts[:, 1] < y0 + TILE + pad).any()


class Data:
    def __init__(self):
        self.land = list(iter_polys(load_geojson('land.json')))
        self.surface = list(iter_polys(load_geojson('surface.json')))
        self.roads = list(iter_lines(load_geojson('roads.json'))) + list(iter_lines(load_geojson('streets.json')))
        self.rails = [(kind or 'rail', p) for kind, p in iter_lines(load_geojson('rails.json'))]
        p = DATA_DIR / 'labels.json'
        self.labels = [(r[0], (r[1] - OFFSET) * SCALE, (r[2] - OFFSET) * SCALE) for r in json.loads(p.read_text())] if p.exists() else []
        self.bbox = {}

    def fill_polys(self, img, polys, x0, y0, colour, line=None):
        for _, rings in polys:
            if not in_tile(rings[0], x0, y0, pad=TILE):
                continue
            pts = [to_tile(r, x0, y0) for r in rings]
            cv2.fillPoly(img, pts, colour)
            if line:
                cv2.polylines(img, pts, True, line, 1)

    def land_mask(self, x0, y0):
        m = np.zeros((TILE, TILE), np.uint8)
        self.fill_polys(m, self.land, x0, y0, 255)
        return m > 0

    def render(self, x0, y0):
        img = np.full((TILE, TILE, 3), PAL['ocean'], np.uint8)
        for layer in UNDER_LAND:
            self.fill_polys(img, [p for p in self.surface if p[0] == layer], x0, y0, PAL[layer])
        self.fill_polys(img, self.land, x0, y0, PAL['land'])
        for layer in OVER_LAND:
            polys = [p for p in self.surface if p[0] == layer]
            self.fill_polys(img, polys, x0, y0, PAL[layer], PAL['buildingLine'] if layer == 'building' else None)
        for kind in ('street', 'main', 'highway'):
            cas, fill = WIDTH[kind]
            segs = [to_tile(p, x0, y0) for k, p in self.roads if k == kind and in_tile(p, x0, y0)]
            cv2.polylines(img, segs, False, PAL[{'street': 'casing', 'main': 'mainCasing', 'highway': 'highwayCasing'}[kind]], cas, cv2.LINE_AA)
            cv2.polylines(img, segs, False, PAL[{'street': 'road', 'main': 'main', 'highway': 'highway'}[kind]], fill, cv2.LINE_AA)
        segs = [to_tile(p, x0, y0) for _, p in self.rails if in_tile(p, x0, y0)]
        cv2.polylines(img, segs, False, PAL['railCasing'], 5, cv2.LINE_AA)
        cv2.polylines(img, segs, False, PAL['rail'], 3, cv2.LINE_AA)
        for name, lx, ly in self.labels:
            if x0 - 100 < lx < x0 + TILE + 100 and y0 < ly < y0 + TILE:
                cv2.putText(img, name, (int(lx - x0 - 4 * len(name)), int(ly - y0)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (90, 90, 90), 1, cv2.LINE_AA)
        return img

    def line_masks(self, x0, y0):
        """1 px raster of our road lines: all roads, and the highway class alone."""
        allm, hwy = np.zeros((TILE, TILE), np.uint8), np.zeros((TILE, TILE), np.uint8)
        for kind, p in self.roads:
            if not in_tile(p, x0, y0):
                continue
            seg = to_tile(p, x0, y0)
            cv2.polylines(allm, [seg], False, 255, 1)
            if kind == 'highway':
                cv2.polylines(hwy, [seg], False, 255, 1)
        return allm > 0, hwy > 0

    def overlay(self, poster, x0, y0, missed=None, false=None):
        img = poster.copy()
        if missed is not None:
            m = cv2.dilate(missed.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
            img[m] = (0, 0, 255)
        for kind, p in self.rails:
            if in_tile(p, x0, y0):
                cv2.polylines(img, [to_tile(p, x0, y0)], False, OVER['rail'], 2, cv2.LINE_AA)
        for kind in ('street', 'main', 'highway'):
            for k, p in self.roads:
                if k == kind and in_tile(p, x0, y0):
                    cv2.polylines(img, [to_tile(p, x0, y0)], False, OVER[kind], 2, cv2.LINE_AA)
        for _, rings in self.land:
            if in_tile(rings[0], x0, y0, pad=TILE):
                cv2.polylines(img, [to_tile(r, x0, y0) for r in rings], True, (255, 0, 0), 2, cv2.LINE_AA)
        return img


def frac(a, b):
    return float(a.sum()) / max(int(b.sum()), 1), int(b.sum())


def stats(cls, labels, white, land_ours, lines, hwy):
    # Poster road pixels, minus wide light blobs (runways, aprons, plazas: drawn as 'paved' ground, not lines).
    # Same rule as the vectorizer: grey blobs 19 px across, white ones 33 px across (wide white carriageways are roads).
    ell = lambda k: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    wide = cv2.morphologyEx(((cls == ROAD) & ~white).astype(np.uint8), cv2.MORPH_OPEN, ell(19)).astype(bool) | \
        cv2.morphologyEx((cls == ROAD).astype(np.uint8), cv2.MORPH_OPEN, ell(33)).astype(bool)
    wide = cv2.dilate(wide.astype(np.uint8), ell(5)).astype(bool)
    road = (cls == ROAD) & ~labels & ~wide
    road &= ~strips(road, white, labels)   # runways drawn as ground, as the vectorizer does
    # A route's reference line is the centre of its carriageway (its lanes fused across their 2-3 px dividers),
    # one line per carriageway, as the vectorizer draws it.
    route = cv2.morphologyEx((white & road).astype(np.uint8), cv2.MORPH_CLOSE, ell(7)).astype(bool) & ~labels
    road |= route
    # Centre lines of the poster's roads. Specks (light roofs, car parks) are not roads: a component whose
    # centre line is under 40 px long does not count.
    skel = skeletonize(road)
    n, lab = cv2.connectedComponents(road.astype(np.uint8), connectivity=8)
    long = np.bincount(lab[skel], minlength=n) >= 40
    long[0] = False
    skel &= long[lab]
    near_ours = ndimage.binary_dilation(lines, iterations=TOL)
    near_hwy = ndimage.binary_dilation(hwy, iterations=TOL)
    near_road = ndimage.binary_dilation(road, iterations=TOL)
    rskel = skel & ndimage.binary_dilation(route, iterations=2)
    near_route = ndimage.binary_dilation(route, iterations=TOL)
    water = cls == WATER
    wo = ~land_ours
    # Precision is judged away from names and shields: a line joined across a name has no poster pixels to match.
    open_ = ~ndimage.binary_dilation(labels, iterations=6)
    r = {'water_mismatch': float((water != wo).mean())}
    r['missed'] = skel & ~near_ours
    r['false'] = lines & ~near_road & open_
    r['road_recall'], r['road_px'] = frac(skel & near_ours, skel)
    r['road_precision'], r['line_px'] = frac(lines & near_road & open_, lines & open_)
    r['route_recall'], r['route_px'] = frac(rskel & near_hwy, rskel)
    r['route_precision'], r['hwy_px'] = frac(hwy & near_route & open_, hwy & open_)
    r['land_frac'] = float((~water).mean())
    return r


def notes(r):
    n = []
    if r['road_px'] > 400 and r['road_recall'] < 0.85:
        n.append(f'포스터 도로의 {100 - r["road_recall"] * 100:.0f}%가 지도에 없음')
    if r['line_px'] > 500 and r['road_precision'] < 0.85:
        n.append(f'우리 도로선의 {100 - r["road_precision"] * 100:.0f}%가 포스터 도로 위에 있지 않음')
    if r['route_px'] > 200 and r['route_recall'] < 0.85:
        n.append(f'번호 도로(흰색)의 {100 - r["route_recall"] * 100:.0f}%가 highway로 안 그려짐')
    if r['hwy_px'] > 300 and r['route_precision'] < 0.85:
        n.append(f'highway 선의 {100 - r["route_precision"] * 100:.0f}%가 흰 도로 위에 있지 않음')
    if r['water_mismatch'] > 0.01:
        n.append(f'물/땅이 다른 픽셀 {r["water_mismatch"] * 100:.1f}%')
    return n


def main():
    if '--report-only' in sys.argv:   # rebuild report.html from stats.json (e.g. with new --notes), no recomputation
        write_report(json.loads((OUT / 'stats.json').read_text()))
        return
    want = None
    if '--tile' in sys.argv:
        want = {tuple(map(int, a.split(','))) for a in sys.argv[sys.argv.index('--tile') + 1:] if ',' in a}
    OUT.mkdir(parents=True, exist_ok=True)
    cache = BUILD / 'poster_srgb.npy'
    if cache.exists():
        poster = np.load(cache)
    else:
        poster = load_poster()
        np.save(cache, poster)
    cls = np.load(BUILD / 'classes.npy')
    labels = np.load(BUILD / 'labels_mask.npy') | shield_mask(cls.shape)
    data = Data()
    fx0, fy0, fx1, fy1 = FRAME
    rows = []
    for row in range(ROWS):
        for col in range(COLS):
            if want and (col, row) not in want:
                continue
            x0, y0 = TX0 + col * TILE, TY0 + row * TILE
            # tile in frame coordinates, clipped to the frame
            cx0, cy0 = max(x0, fx0) - fx0, max(y0, fy0) - fy0
            cx1, cy1 = min(x0 + TILE, fx1) - fx0, min(y0 + TILE, fy1) - fy0
            if cx1 - cx0 < 100 or cy1 - cy0 < 100:
                continue
            c = cls[cy0:cy1, cx0:cx1]
            if (c != WATER).mean() < 0.01:
                continue
            # pad everything to a full TILE square, so renders line up
            def pad(a, fill=0):
                out = np.full((TILE, TILE) + a.shape[2:], fill, a.dtype)
                out[cy0 - (y0 - fy0):cy1 - (y0 - fy0), cx0 - (x0 - fx0):cx1 - (x0 - fx0)] = a
                return out
            c = pad(c, WATER)
            lab = pad(labels[cy0:cy1, cx0:cx1], True)
            crop = np.full((TILE, TILE, 3), 255, np.uint8)
            py0, px0 = max(y0, 0), max(x0, 0)
            sub = poster[py0:y0 + TILE, px0:x0 + TILE]
            crop[py0 - y0:py0 - y0 + sub.shape[0], px0 - x0:px0 - x0 + sub.shape[1]] = sub
            white = cv2.dilate(crop.min(2), np.ones((3, 3), np.uint8)) >= 236
            land_ours = data.land_mask(x0, y0)
            lines, hwy = data.line_masks(x0, y0)
            r = stats(c, lab, white, land_ours, lines, hwy)
            r.update(col=col, row=row, x0=x0, y0=y0)
            r['notes'] = notes(r)
            name = f't{col}_{row}'
            crop_bgr = cv2.cvtColor(crop, cv2.COLOR_RGB2BGR)
            cv2.imwrite(str(OUT / f'{name}_poster.jpg'), crop_bgr, [cv2.IMWRITE_JPEG_QUALITY, 82])
            cv2.imwrite(str(OUT / f'{name}_map.png'), data.render(x0, y0))
            cv2.imwrite(str(OUT / f'{name}_over.jpg'), data.overlay(crop_bgr, x0, y0, r.pop('missed'), r.pop('false')), [cv2.IMWRITE_JPEG_QUALITY, 85])
            rows.append(r)
            print(f'{name}: roads {r["road_recall"]:.2f}/{r["road_precision"]:.2f} routes {r["route_recall"]:.2f}/{r["route_precision"]:.2f} water {r["water_mismatch"]:.3f} {"; ".join(r["notes"])}')
    (OUT / 'stats.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    write_report(rows)


def pct(v):
    return f'{v * 100:.0f}%'


def write_report(rows):
    before = {}
    bp = pathlib.Path(os.environ.get('COMPARE_BEFORE', BUILD / 'compare_before' / 'stats.json'))
    if bp.exists() and bp.resolve() != (OUT / 'stats.json').resolve():
        before = {(r['col'], r['row']): r for r in json.loads(bp.read_text())}
    notes_html = ''
    if '--notes' in sys.argv:
        notes_html = pathlib.Path(sys.argv[sys.argv.index('--notes') + 1]).read_text()
    def score(r):
        return min(r['road_recall'], r['road_precision'], r['route_recall'] if r['route_px'] > 200 else 1, r['route_precision'] if r['hwy_px'] > 300 else 1)
    rows = sorted(rows, key=score)
    tot_road = sum(r['road_px'] for r in rows)
    tot_line = sum(r['line_px'] for r in rows)
    tot_route = sum(r['route_px'] for r in rows)
    tot_hwy = sum(r['hwy_px'] for r in rows)
    all_rr = sum(r['road_recall'] * r['road_px'] for r in rows) / max(tot_road, 1)
    all_rp = sum(r['road_precision'] * r['line_px'] for r in rows) / max(tot_line, 1)
    all_hr = sum(r['route_recall'] * r['route_px'] for r in rows) / max(tot_route, 1)
    all_hp = sum(r['route_precision'] * r['hwy_px'] for r in rows) / max(tot_hwy, 1)
    def totals(rs):
        tr, tl, tq, th = (sum(r[k] for r in rs) for k in ('road_px', 'line_px', 'route_px', 'hwy_px'))
        return (sum(r['road_recall'] * r['road_px'] for r in rs) / max(tr, 1), sum(r['road_precision'] * r['line_px'] for r in rs) / max(tl, 1),
                sum(r['route_recall'] * r['route_px'] for r in rs) / max(tq, 1), sum(r['route_precision'] * r['hwy_px'] for r in rs) / max(th, 1))
    bt = totals(list(before.values())) if before else None
    def delta(r, k, px):
        b = before.get((r['col'], r['row']))
        if not b or r[px] < (200 if 'route' in k else 400) and b[px] < 400:
            return ''
        d = (r[k] - b[k]) * 100
        return f'<small class="{"up" if d > 0.5 else "down" if d < -0.5 else ""}">{pct(b[k])} → </small>'
    cards = []
    for r in rows:
        name = f't{r["col"]}_{r["row"]}'
        cls = 'bad' if score(r) < 0.8 else 'ok' if score(r) < 0.92 else 'good'
        cards.append(f'''
<section class="tile {cls}" id="{name}">
 <h2>타일 {r['col']},{r['row']} <small>포스터 px x {r['x0']}–{r['x0'] + TILE}, y {r['y0']}–{r['y0'] + TILE}</small></h2>
 <div class="stats">
  <span>도로 재현 {delta(r, 'road_recall', 'road_px')}<b>{pct(r['road_recall'])}</b></span><span>도로 정밀 {delta(r, 'road_precision', 'line_px')}<b>{pct(r['road_precision'])}</b></span>
  <span>번호도로 재현 {delta(r, 'route_recall', 'route_px')}<b>{pct(r['route_recall']) if r['route_px'] > 200 else '–'}</b></span><span>번호도로 정밀 {delta(r, 'route_precision', 'hwy_px')}<b>{pct(r['route_precision']) if r['hwy_px'] > 300 else '–'}</b></span>
  <span>물/땅 불일치 <b>{r['water_mismatch'] * 100:.1f}%</b></span>
 </div>
 {('<ul class="notes">' + ''.join(f'<li>{html.escape(n)}</li>' for n in r['notes']) + '</ul>') if r['notes'] else ''}
 <div class="imgs">
  <figure><img loading="lazy" src="{name}_poster.jpg"><figcaption>포스터</figcaption></figure>
  <figure><img loading="lazy" src="{name}_map.png"><figcaption>우리 지도 (라이트 팔레트)</figcaption></figure>
  <figure><img loading="lazy" src="{name}_over.jpg"><figcaption>겹침: 우리 선 <i class="h">highway</i> <i class="m">main</i> <i class="s">street</i> <i class="r">rail</i> <i class="c">해안선</i> · <i class="x">빨간 면 = 지도에 없는 포스터 도로</i></figcaption></figure>
 </div>
</section>''')
    page = f'''<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>포스터 vs 지도 타일 비교</title>
<style>
body{{font:14px/1.5 -apple-system,'Apple SD Gothic Neo',sans-serif;margin:0;padding:16px 24px;background:#fafafa;color:#222}}
h1{{font-size:20px}} h2{{font-size:16px;margin:0 0 4px}} h2 small{{color:#777;font-weight:normal;margin-left:8px}}
.summary{{display:flex;gap:24px;flex-wrap:wrap;margin:8px 0 16px}} .summary div{{background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px 14px}}
.summary b{{font-size:20px;display:block}}
.tile{{background:#fff;border:1px solid #ddd;border-left:6px solid #4caf50;border-radius:8px;padding:12px 16px;margin:0 0 14px}}
.tile.ok{{border-left-color:#ffb300}} .tile.bad{{border-left-color:#e53935}}
.stats span{{margin-right:16px;color:#555}} .stats b{{color:#111}}
.notes{{margin:4px 0;padding-left:18px;color:#b71c1c}} .stats small{{color:#999}} .stats small.up{{color:#2e7d32}} .stats small.down{{color:#c62828}}
.intro{{background:#fff;border:1px solid #ddd;border-radius:8px;padding:12px 18px;margin:0 0 14px;max-width:1100px}} .intro h2{{margin:10px 0 4px}} .intro table{{border-collapse:collapse;margin:6px 0}} .intro td,.intro th{{border:1px solid #ddd;padding:3px 10px;text-align:left}}
.imgs{{display:flex;gap:10px;margin-top:8px}} figure{{margin:0;flex:1;min-width:0}} figure img{{width:100%;height:auto;display:block;border:1px solid #ccc}}
figcaption{{font-size:12px;color:#666;margin-top:2px}} figcaption i{{font-style:normal;padding:0 4px;border-radius:3px;color:#fff;margin-left:4px}}
.h{{background:#0c0}} .m{{background:#ff8c00}} .s{{background:#00c8ff}} .r{{background:#c800ff}} .c{{background:#00f}} .x{{background:#c00}}
nav a{{display:inline-block;margin:2px;padding:1px 6px;border-radius:4px;background:#eee;color:#333;text-decoration:none;font-size:12px}}
nav a.bad{{background:#ffcdd2}} nav a.ok{{background:#ffecb3}}
</style></head><body>
<h1>포스터 vs 생성 지도 — 600px 격자 타일 비교 ({len(rows)}개 타일, 허용 오차 {TOL}px)</h1>
<p>재현(recall): 포스터의 도로 픽셀 중 우리 선에서 {TOL}px 안에 있는 비율. 정밀(precision): 우리 선 픽셀 중 포스터 도로에서 {TOL}px 안에 있는 비율.
번호 도로는 포스터의 순백색 노선(주간·US·주·카운티)과 우리 highway 선을 비교한다. 회색 숫자 "a% →"는 이번 작업 전(배포본)의 값. 나쁜 타일부터 정렬.</p>
{notes_html}
<div class="summary">
 <div>도로 재현<b>{(pct(bt[0]) + ' → ') if bt else ''}{pct(all_rr)}</b></div><div>도로 정밀<b>{(pct(bt[1]) + ' → ') if bt else ''}{pct(all_rp)}</b></div>
 <div>번호도로 재현<b>{(pct(bt[2]) + ' → ') if bt else ''}{pct(all_hr)}</b></div><div>번호도로 정밀<b>{(pct(bt[3]) + ' → ') if bt else ''}{pct(all_hp)}</b></div>
 <div>타일<b>{sum(score(r) < 0.8 for r in rows)} 나쁨 · {sum(0.8 <= score(r) < 0.92 for r in rows)} 보통 · {sum(score(r) >= 0.92 for r in rows)} 좋음</b></div>
</div>
<nav>{''.join(f'<a class="{"bad" if score(r) < 0.8 else "ok" if score(r) < 0.92 else ""}" href="#t{r["col"]}_{r["row"]}">{r["col"]},{r["row"]}</a>' for r in sorted(rows, key=lambda r: (r['row'], r['col'])))}</nav>
{''.join(cards)}
</body></html>'''
    (OUT / 'report.html').write_text(page)
    print(f'report: {OUT / "report.html"}  roads {pct(all_rr)}/{pct(all_rp)}  routes {pct(all_hr)}/{pct(all_hp)}')


if __name__ == '__main__':
    main()
