"""Check units/map-data/data: hand-filled places, place names and the poster-made map geometry. Stdlib only.

locations.json is a list (empty is fine). Each place:
  required  id      unique, lowercase letters/digits/hyphens (e.g. "vamos-1974-little-cuba")
            name    non-empty text
            group   vehicles | weapons | secrets | activities | collectibles | places
            kind    non-empty text; kinds listed in place-explorer/src/catalog.js get a Korean label
            x, y    map units (right-click the map in the site to copy them); must be inside the map frame
  optional  type, area, region (text), description (text or null), source_urls (list of http(s) URLs),
            ll ([lng, lat]; if given it must match x/y, the site recomputes it anyway),
            any other field (ignored by the site)
Usage: python3 validate.py
"""
import json, math, pathlib, re, sys

R = pathlib.Path(__file__).resolve().parents[3]
U = R / 'units'
D = U / 'map-data' / 'data'
GROUPS = {'vehicles', 'weapons', 'secrets', 'activities', 'collectibles', 'places'}
ID = re.compile(r'^[a-z0-9][a-z0-9-]*$')
URL = re.compile(r'^https?://\S+$')
# Map frame in map units (poster frame px 205..5575 x 205..7700, unit = px / 12 + 160).
X_RANGE, Y_RANGE = (177, 625), (177, 802)
errors, warnings = [], []


def err(msg): errors.append(msg)


def warn(msg): warnings.append(msg)


def to_xy(ll):
    lon, lat = ll
    return (lon + 180) / 360 * 1024, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 1024


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


catalog = (U / 'place-explorer/src/catalog.js').read_text(encoding='utf-8')
known_kinds = set(re.findall(r'(\w+):\'', catalog[catalog.index('export const kinds'):]))

rows = json.loads((D / 'locations.json').read_text(encoding='utf-8'))
if not isinstance(rows, list):
    err('locations.json must be a list')
    rows = []
seen = set()
for i, x in enumerate(rows):
    w = f'place #{i} ({x.get("id") if isinstance(x, dict) else "?"})'
    if not isinstance(x, dict):
        err(f'{w}: not an object'); continue
    pid = x.get('id')
    if not (isinstance(pid, str) and ID.match(pid)): err(f'{w}: id must be lowercase letters, digits and hyphens')
    elif pid in seen: err(f'{w}: duplicate id')
    seen.add(pid)
    if not (isinstance(x.get('name'), str) and x['name'].strip()): err(f'{w}: name is required')
    if x.get('group') not in GROUPS: err(f'{w}: group must be one of {sorted(GROUPS)}')
    k = x.get('kind')
    if not (isinstance(k, str) and k.strip()): err(f'{w}: kind is required')
    elif k not in known_kinds: warn(f'{w}: kind {k!r} has no Korean label in catalog.js (shown as is)')
    if not (num(x.get('x')) and num(x.get('y'))): err(f'{w}: x and y must be numbers'); continue
    if not (X_RANGE[0] <= x['x'] <= X_RANGE[1] and Y_RANGE[0] <= x['y'] <= Y_RANGE[1]):
        err(f'{w}: x/y {x["x"]}, {x["y"]} is outside the map')
    for f in ('type', 'area', 'region'):
        if f in x and not isinstance(x[f], str): err(f'{w}: {f} must be text')
    if 'description' in x and not (x['description'] is None or isinstance(x['description'], str)):
        err(f'{w}: description must be text or null')
    if 'source_urls' in x and not (isinstance(x['source_urls'], list) and all(isinstance(u, str) and URL.match(u) for u in x['source_urls'])):
        err(f'{w}: source_urls must be a list of http(s) URLs')
    if 'll' in x:
        ll = x['ll']
        if not (isinstance(ll, list) and len(ll) == 2 and all(num(v) for v in ll)): err(f'{w}: ll must be [lng, lat]')
        else:
            xx, yy = to_xy(ll)
            if abs(xx - x['x']) > 1e-3 or abs(yy - x['y']) > 1e-3: err(f'{w}: ll does not match x/y')

LABEL_KINDS = {'county', 'city', 'area', 'island', 'water', 'poi'}
SHIELD_TYPES = {'interstate', 'us', 'state', 'county', 'toll'}
lab = json.loads((D / 'labels.json').read_text(encoding='utf-8'))
if len({e[0] for e in lab}) != len(lab): err('labels.json: duplicate names')
for e in lab:
    ok = isinstance(e, list) and len(e) in (4, 5, 6) and isinstance(e[0], str) and e[0] == e[0].upper() \
        and num(e[1]) and num(e[2]) and isinstance(e[3], bool) and (len(e) == 4 or (num(e[4]) and 0 <= e[4] <= 10)) \
        and (len(e) < 6 or e[5] in LABEL_KINDS)
    if not ok or not (0 <= e[1] <= 1024 and 0 <= e[2] <= 1024): err(f'labels.json: bad row {e}')

shields = D / 'shields.json'
if shields.exists():
    sh = json.loads(shields.read_text(encoding='utf-8'))
    for e in sh if isinstance(sh, list) else [None]:
        ok = isinstance(e, list) and len(e) == 4 and e[0] in SHIELD_TYPES and isinstance(e[1], str) and 0 < len(e[1]) <= 4 \
            and num(e[2]) and num(e[3]) and 0 <= e[2] <= 1024 and 0 <= e[3] <= 1024
        if not ok: err(f'shields.json: bad row {e}')

learned = D / 'labels-learned.json'
if learned.exists():
    ll = json.loads(learned.read_text(encoding='utf-8'))
    if not isinstance(ll, list): err('labels-learned.json: not a list')
    for e in ll if isinstance(ll, list) else []:
        ok = isinstance(e, list) and len(e) == 5 and isinstance(e[0], str) and e[0] == e[0].upper() and num(e[1]) and num(e[2]) \
            and e[3] is False and num(e[4]) and 0 <= e[4] <= 10
        if not ok or not (0 <= e[1] <= 1024 and 0 <= e[2] <= 1024): err(f'labels-learned.json: bad row {e}')
        elif any(p[0] == e[0] for p in lab): err(f'labels-learned.json: {e[0]} is already a poster label')

LAYERS = {'surface': ('layer', {'shallow', 'shore', 'park', 'forest', 'wetland', 'grass', 'urban', 'sand', 'paved', 'building'}),
          'roads': ('kind', {'highway', 'main'}), 'streets': ('kind', {'street'}), 'land': None, 'rails': None}
for name, rule in LAYERS.items():
    a = json.loads((D / f'{name}.json').read_text())
    if a.get('type') != 'FeatureCollection' or not a.get('features'): err(f'{name}.json: empty or not a FeatureCollection'); continue
    if rule:
        key, allowed = rule
        bad = {f['properties'].get(key) for f in a['features']} - allowed
        if bad: err(f'{name}.json: unknown {key} {sorted(map(str, bad))}')

for p in ['place-explorer/index.html', 'place-explorer/style.css', 'place-explorer/icon.svg', 'place-explorer/src/app.js',
          'place-explorer/src/catalog.js', 'map-renderer/src/canvas-map.js', 'map-renderer/src/coords.js',
          'map-renderer/src/map-style.js', 'map-renderer/src/palette.js', 'personal-records/src/storage.js', 'shared/src/dom.js']:
    if not (U / p).is_file(): err(f'missing {p}')
for p in ['maplibre-gl.js', 'maplibre-gl.css', 'LICENSE-maplibre.txt']:
    if not (R / 'third_party/maplibre' / p).is_file(): err(f'missing third_party/maplibre/{p}')

for m in warnings: print('WARN', m)
if errors:
    for m in errors: print('FAIL', m)
    sys.exit(1)
print(f'PASS: {len(rows)} places, {len(lab)} labels, map geometry and unit files present')
