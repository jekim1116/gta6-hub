"""Local review tool for AI-analysed videos: place each video on the poster map, then approve or reject it.

  python3 tools/video-review/server.py            # http://127.0.0.1:8095
  LEONIDA_DATA=/tmp/copy LEONIDA_QUEUE=/tmp/q.json LEONIDA_GAZETTEER=/tmp/g.json python3 tools/video-review/server.py 8096
                                                  # work on copies (tests)

Reads  tools/video-batch/review-queue.json (made by tools/video-batch/run.mjs)
       tools/video-batch/gazetteer.json    (place names; seeded from the poster labels)
       <data>/land.json, roads.json, surface.json, rails.json, labels.json, locations.json, videos.json
       tools/video-batch/map-labels.json  (in-game labels learned by locate.mjs; re-learned after approve/reset)
Writes only when the reviewer clicks a button:
       approve -> appends a place to <data>/locations.json (or reuses one), adds the video to <data>/videos.json,
                  marks the queue item approved, saves the names the reviewer confirmed into gazetteer.json
       reject  -> marks the queue item rejected (the site never sees it)
       reset   -> back to "new"; removes the video from videos.json and the place it created, if nothing else uses it
Every write is atomic (temp file + rename) and done under one lock. Binds to 127.0.0.1 only. Stdlib only.
"""
import datetime, http.server, json, os, pathlib, re, shutil, subprocess, sys, threading, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1].parent
HERE = pathlib.Path(__file__).resolve().parent
BATCH = ROOT / 'tools' / 'video-batch'
DATA = pathlib.Path(os.environ.get('LEONIDA_DATA') or ROOT / 'units' / 'map-data' / 'data')
QUEUE = pathlib.Path(os.environ.get('LEONIDA_QUEUE') or BATCH / 'review-queue.json')
GAZ = pathlib.Path(os.environ.get('LEONIDA_GAZETTEER') or BATCH / 'gazetteer.json')
MAP_LABELS = pathlib.Path(os.environ.get('LEONIDA_MAP_LABELS') or BATCH / 'map-labels.json')   # AI-learned in-game labels
DATA_FILES = {'land.json', 'roads.json', 'surface.json', 'rails.json', 'labels.json', 'locations.json', 'videos.json'}
STATIC = {'/': HERE / 'index.html', '/review.js': HERE / 'review.js', '/review.css': HERE / 'review.css',
          '/gazetteer.mjs': BATCH / 'gazetteer.mjs', '/schema.mjs': HERE / 'schema.mjs',
          '/catalog.js': ROOT / 'units' / 'place-explorer' / 'src' / 'catalog.js'}   # the site's kinds (read only)
VENDOR = ROOT / 'third_party' / 'maplibre'
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
         '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json'}
ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
PLACE_ID = re.compile(r'^[a-z0-9][a-z0-9-]{1,80}$')
# Same limits as units/map-data/pipeline/validate.py
X_RANGE, Y_RANGE = (177, 625), (177, 802)
GROUPS = {'vehicles', 'weapons', 'secrets', 'activities', 'collectibles', 'places'}
LOCK = threading.Lock()
today = lambda: datetime.date.today().isoformat()


def read(p, default):
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default


def write(p, obj):
    tmp = p.with_suffix(p.suffix + '.tmp')
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    os.replace(tmp, p)


def videos_doc():
    d = read(DATA / 'videos.json', [])
    if isinstance(d, list):                     # bare list -> the documented wrapper (validate_videos.py)
        d = {'version': 1, 'updated': today(), 'videos': d}
    return d


class Bad(Exception):
    pass


def check_place(p, places):
    """Minimal checks; the site's own validator stays the authority."""
    if not isinstance(p, dict): raise Bad('place must be an object')
    if not PLACE_ID.match(str(p.get('id', ''))): raise Bad('place id must be lowercase letters, digits and dashes')
    if any(r.get('id') == p['id'] for r in places): raise Bad(f'place id {p["id"]} already exists')
    if not str(p.get('name', '')).strip(): raise Bad('place needs a name')
    for k, lo, hi in (('x', *X_RANGE), ('y', *Y_RANGE)):
        if not isinstance(p.get(k), (int, float)) or not (lo <= p[k] <= hi): raise Bad(f'{k} must be inside the map ({lo}..{hi})')
    if p.get('group') not in GROUPS: raise Bad('bad group')
    if not str(p.get('kind', '')).strip(): raise Bad('place needs a kind')


REASON = {'ai': 'AI가 영상 속 지도를 읽은 위치를 검토자가 영상과 대조해 확인함',
          'reviewer': '검토자가 영상을 보고 지도에 직접 표시함'}


def video_record(item, place_id, note, located_by='reviewer'):
    a = item['analysis']
    scene = a.get('map_scene_s')
    return {
        'id': item['id'], 'title': item['title'], 'channel': item['channel'], 'published': item.get('published', ''),
        'duration_s': item['duration_s'], 'format': item.get('format', 'short'), 'start_s': 0,
        'category': item['category'], 'item_name': (a.get('items') or [''])[0], 'place_ids': [place_id],
        'link_method': 'manual', 'status': 'approved', 'fetched_at': item['fetched_at'],
        'analysis': {'item': ', '.join(a.get('items') or []), 'location_desc': a.get('location_desc', ''),
                     'location_ko': a.get('location_ko', ''), 'area': a.get('area', ''), 'landmarks': a.get('landmarks') or [],
                     'map_scene_s': scene if isinstance(scene, int) and 0 <= scene < item['duration_s'] else None,
                     'confidence': a.get('confidence', 0), 'how_to_get_ko': a.get('how_to_get_ko', ''),
                     'match_reason': note or REASON[located_by], 'model': a.get('model', ''),
                     'analyzed_at': a.get('analyzed_at', item['fetched_at'])}}


def approve(body):
    vid = body.get('video_id')
    located_by = body.get('located_by', 'reviewer')
    if located_by not in REASON: raise Bad('located_by must be ai or reviewer')
    queue = read(QUEUE, {'items': []})
    item = next((x for x in queue['items'] if x['id'] == vid), None)
    if not item: raise Bad('unknown video')
    if item['review']['status'] == 'approved': raise Bad('already approved; reset it first')
    places = read(DATA / 'locations.json', [])
    created = None
    if body.get('new_place'):
        p = body['new_place']
        check_place(p, places)
        p = {**p, 'created_by_video': vid, 'created_at': today()}
        places.append(p)
        created = p['id']
        place_id = p['id']
    else:
        place_id = body.get('place_id')
        if not any(r.get('id') == place_id for r in places): raise Bad('choose an existing place or make a new one')
    vdoc = videos_doc()
    vdoc['videos'] = [v for v in vdoc['videos'] if v.get('id') != vid] + [video_record(item, place_id, body.get('note'), located_by)]
    vdoc['updated'] = today()
    if created: write(DATA / 'locations.json', places)
    write(DATA / 'videos.json', vdoc)
    item['review'] = {'status': 'approved', 'place_id': place_id, 'created_place': created, 'point': body.get('point'), 'located_by': located_by,
                      'reviewed_at': today(), 'note': body.get('note', '')}
    queue['updated'] = today()
    write(QUEUE, queue)
    if isinstance(body.get('gazetteer'), list):
        write(GAZ, {'version': 1, 'updated': today(), 'entries': body['gazetteer']})
    return {'ok': True, 'place_id': place_id, 'created_place': created}


def reject(body):
    queue = read(QUEUE, {'items': []})
    item = next((x for x in queue['items'] if x['id'] == body.get('video_id')), None)
    if not item: raise Bad('unknown video')
    if item['review']['status'] == 'approved': raise Bad('approved videos must be reset first')
    item['review'] = {'status': 'rejected', 'reason': str(body.get('reason', ''))[:200], 'reviewed_at': today()}
    write(QUEUE, queue)
    return {'ok': True}


def reset(body):
    vid = body.get('video_id')
    queue = read(QUEUE, {'items': []})
    item = next((x for x in queue['items'] if x['id'] == vid), None)
    if not item: raise Bad('unknown video')
    removed_place = None
    if item['review']['status'] == 'approved':
        vdoc = videos_doc()
        vdoc['videos'] = [v for v in vdoc['videos'] if v.get('id') != vid]
        vdoc['updated'] = today()
        write(DATA / 'videos.json', vdoc)
        cp = item['review'].get('created_place')
        if cp and not any(cp in (v.get('place_ids') or []) for v in vdoc['videos']):
            places = read(DATA / 'locations.json', [])
            keep = [r for r in places if not (r.get('id') == cp and r.get('created_by_video') == vid)]
            if len(keep) != len(places):
                write(DATA / 'locations.json', keep)
                removed_place = cp
    item['review'] = {'status': 'new'}
    write(QUEUE, queue)
    return {'ok': True, 'removed_place': removed_place}


def save_gazetteer(body):
    if not isinstance(body.get('entries'), list): raise Bad('entries must be a list')
    write(GAZ, {'version': 1, 'updated': today(), 'entries': body['entries']})
    return {'ok': True}


def relearn():
    """After a decision, re-learn in-game map labels from the cache (no API calls): approved points are known
    marker positions, so each approval can place more labels. Failure only costs the hint, never the decision."""
    node = shutil.which('node')
    if not node: return
    env = {**os.environ, 'LEONIDA_QUEUE': str(QUEUE), 'LEONIDA_MAP_LABELS': str(MAP_LABELS)}
    try:
        subprocess.run([node, str(BATCH / 'locate.mjs'), '--all', '--offline'], env=env, cwd=ROOT, timeout=60,
                       capture_output=True, check=False)
    except (OSError, subprocess.SubprocessError) as e:
        print('relearn failed:', e, file=sys.stderr)


def after(fn):
    def run(body):
        out = fn(body)
        relearn()
        return out
    return run


POST = {'/api/approve': after(approve), '/api/reject': reject, '/api/reset': after(reset), '/api/gazetteer': save_gazetteer}


class H(http.server.BaseHTTPRequestHandler):
    def send(self, code, body, ctype='application/json; charset=utf-8'):
        b = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def file(self, p):
        if not p or not p.is_file(): return self.send(404, {'error': 'not found'})
        self.send(200, p.read_bytes(), TYPES.get(p.suffix, 'application/octet-stream'))

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path in STATIC: return self.file(STATIC[path])
        if path == '/api/queue': return self.send(200, read(QUEUE, {'version': 1, 'items': []}))
        if path == '/api/gazetteer': return self.send(200, read(GAZ, {'version': 1, 'entries': []}))
        if path == '/api/map-labels': return self.send(200, read(MAP_LABELS, {'version': 1, 'labels': []}))
        if path == '/api/status':
            return self.send(200, {'data_dir': str(DATA), 'files': sorted(f.name for f in DATA.glob('*.json')) if DATA.is_dir() else []})
        if path.startswith('/data/') and path[6:] in DATA_FILES: return self.file(DATA / path[6:])
        if path.startswith('/vendor/'):
            p = (VENDOR / path[8:]).resolve()
            return self.file(p if VENDOR.resolve() in p.parents else None)
        self.send(404, {'error': 'not found'})

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if path not in POST: return self.send(404, {'error': 'not found'})
        if self.headers.get('Origin') not in (None, f'http://127.0.0.1:{PORT}', f'http://localhost:{PORT}'):
            return self.send(403, {'error': 'cross-origin request refused'})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
            with LOCK: self.send(200, POST[path](body))
        except Bad as e: self.send(400, {'error': str(e)})
        except (ValueError, KeyError) as e: self.send(400, {'error': f'bad request: {e}'})

    def log_message(self, fmt, *args):
        if 'POST' in (args[0] if args else ''): sys.stderr.write('%s\n' % (fmt % args))


PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8095
if __name__ == '__main__':
    print(f'video review: http://127.0.0.1:{PORT}  (data: {DATA})')
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
