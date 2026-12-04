"""Check units/map-data/data/videos.json (YouTube videos linked to places). Stdlib only.

Schema and display rules: aidlc-docs/construction/place-explorer/youtube-embed.md
- version 1, ISO `updated`, `videos` is a list (may be empty)
- id matches ^[A-Za-z0-9_-]{11}$ and is unique
- enums: format short|video, category = one of the 6 groups, link_method manual|auto|ai, status approved|auto|pending
- place_ids is a list of existing locations.json ids; text fields are strings; duration_s/start_s are ints >= 0
- published/fetched_at are ISO dates not after `updated` (published may be '')
- optional `analysis` (AI reading of the video, shown as "AI 분석 · 검토 전"): object with string fields
  item, location_desc, location_ko, area, how_to_get_ko, match_reason, model, list `landmarks`,
  int-or-null `map_scene_s` (inside the video), number `confidence` in 0..1, ISO `analyzed_at`
- optional `details` (video page, tools/video-batch/details-schema.md): summary_ko/summary_en strings (one non-empty),
  items [{name,type_ko,type_en}], facts [{key in FACT_KEYS, value, value_ko?, label_ko/label_en for key other, uncertain?}],
  steps_ko/steps_en and tips_ko/tips_en string lists of equal length, timeline [{t int inside the video, ko, en}] ascending
- WARN (does not fail) when an approved/auto video has no place_ids (never shown: videos must be tied to the map)
- WARN (does not fail) when fetched_at is older than 30 days: YouTube API data must be refreshed or deleted
  within 30 days (YouTube API Services Developer Policies).
Usage: python3 validate_videos.py [path/to/videos.json]
"""
import json, pathlib, re, sys, datetime

DATA = pathlib.Path(__file__).resolve().parents[1] / 'data'
ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
FORMATS = {'short', 'video'}
CATEGORIES = {'vehicles', 'weapons', 'secrets', 'activities', 'collectibles', 'places'}
METHODS = {'manual', 'auto', 'ai'}
STATUSES = {'approved', 'auto', 'pending'}
TEXT = ('title', 'channel', 'item_name')
FIELDS = set(TEXT) | {'id', 'published', 'duration_s', 'format', 'start_s', 'category', 'place_ids',
                      'link_method', 'status', 'fetched_at'}
OPTIONAL = {'analysis', 'details'}
A_TEXT = ('item', 'location_desc', 'location_ko', 'area', 'how_to_get_ko', 'match_reason', 'model')
A_FIELDS = set(A_TEXT) | {'landmarks', 'map_scene_s', 'confidence', 'analyzed_at'}
MAX_AGE = 30
FACT_KEYS = {'sell_price', 'register_fee', 'buy_price', 'reward', 'access', 'security', 'tracker', 'spawn_time',
             'requirement', 'mission', 'contact', 'weapon_type', 'ammo', 'count', 'other'}
D_FIELDS = {'summary_ko', 'summary_en', 'items', 'facts', 'steps_ko', 'steps_en', 'tips_ko', 'tips_en', 'timeline'}


def check_details(d, v, e):
    if not isinstance(d, dict): e('details must be an object'); return
    extra = set(d) - D_FIELDS
    if extra: e(f'details: unknown fields {sorted(extra)}')
    missing = D_FIELDS - set(d)
    if missing: e(f'details: missing fields {sorted(missing)}')
    s = lambda x: isinstance(x, str)
    if not (s(d.get('summary_ko')) and s(d.get('summary_en')) and (d['summary_ko'] or d['summary_en'])): e('details: summary_ko/summary_en must be strings, one non-empty')
    items = d.get('items')
    if not (isinstance(items, list) and all(isinstance(i, dict) and set(i) == {'name', 'type_ko', 'type_en'} and all(map(s, i.values())) and i['name'] for i in items)):
        e('details.items must be [{name, type_ko, type_en}] with a name')
    facts = d.get('facts')
    if not isinstance(facts, list): e('details.facts must be a list'); facts = []
    for f in facts:
        if not (isinstance(f, dict) and f.get('key') in FACT_KEYS and s(f.get('value')) and f['value']): e(f'details.facts: bad fact {f!r}'); continue
        extra = set(f) - {'key', 'value', 'value_ko', 'label_ko', 'label_en', 'uncertain'}
        if extra: e(f'details.facts: unknown fields {sorted(extra)}')
        if f['key'] == 'other' and not (s(f.get('label_ko')) and s(f.get('label_en')) and f['label_ko'] and f['label_en']): e('details.facts: key other needs label_ko and label_en')
        if 'uncertain' in f and f['uncertain'] is not True: e('details.facts: uncertain must be true when present')
    for k in ('steps', 'tips'):
        ko, en = d.get(f'{k}_ko'), d.get(f'{k}_en')
        if not (isinstance(ko, list) and isinstance(en, list) and all(map(s, ko + en))): e(f'details.{k}_ko/{k}_en must be string lists')
        elif len(ko) != len(en): e(f'details.{k}_ko and {k}_en differ in length')
    tl = d.get('timeline')
    if not isinstance(tl, list): e('details.timeline must be a list'); tl = []
    last = -1
    for m in tl:
        t = m.get('t') if isinstance(m, dict) else None
        if not (isinstance(t, int) and not isinstance(t, bool) and t >= 0 and set(m) == {'t', 'ko', 'en'} and s(m['ko']) and s(m['en'])): e(f'details.timeline: bad moment {m!r}'); continue
        if isinstance(v.get('duration_s'), int) and v['duration_s'] > 0 and t >= v['duration_s']: e(f'details.timeline: {t}s is after the end of the video')
        if t < last: e('details.timeline must be ascending')
        last = t


def check_analysis(a, v, e):
    if not isinstance(a, dict): e('analysis must be an object'); return
    extra = set(a) - A_FIELDS
    if extra: e(f'analysis: unknown fields {sorted(extra)}')
    missing = A_FIELDS - set(a)
    if missing: e(f'analysis: missing fields {sorted(missing)}')
    for k in A_TEXT:
        if k in a and not isinstance(a[k], str): e(f'analysis.{k} must be a string')
    lm = a.get('landmarks')
    if not (isinstance(lm, list) and all(isinstance(x, str) for x in lm)): e('analysis.landmarks must be a list of strings')
    s = a.get('map_scene_s')
    if s is not None:
        if not (isinstance(s, int) and not isinstance(s, bool) and s >= 0): e('analysis.map_scene_s must be an int >= 0 or null')
        elif isinstance(v.get('duration_s'), int) and v['duration_s'] > 0 and s >= v['duration_s']: e('analysis.map_scene_s is after the end of the video')
    c = a.get('confidence')
    if not (isinstance(c, (int, float)) and not isinstance(c, bool) and 0 <= c <= 1): e('analysis.confidence must be a number in 0..1')
    if not iso(a.get('analyzed_at')): e('analysis.analyzed_at must be ISO date')


def iso(s):
    try:
        return datetime.date.fromisoformat(s) if isinstance(s, str) and len(s) == 10 else None
    except ValueError:
        return None


def check(doc, ids, today):
    errs, warns = [], []
    if doc.get('version') != 1: errs.append('version must be 1')
    updated = iso(doc.get('updated'))
    if not updated: errs.append('updated must be ISO date')
    vids = doc.get('videos')
    if not isinstance(vids, list): errs.append('videos must be a list'); vids = []
    seen = set()
    for i, v in enumerate(vids):
        tag = f'videos[{i}]'
        e = lambda m: errs.append(f'{tag}: {m}')
        if not isinstance(v, dict): e('not an object'); continue
        vid = v.get('id')
        if not isinstance(vid, str) or not ID.match(vid): e(f'bad id {vid!r}')
        else:
            tag = f'{vid}'
            if vid in seen: e('duplicate id')
            seen.add(vid)
        extra = set(v) - FIELDS - OPTIONAL
        if extra: e(f'unknown fields {sorted(extra)}')
        missing = FIELDS - set(v)
        if missing: e(f'missing fields {sorted(missing)}')
        for k in TEXT:
            if k in v and not isinstance(v[k], str): e(f'{k} must be a string')
        for k in ('duration_s', 'start_s'):
            if not (isinstance(v.get(k), int) and not isinstance(v.get(k), bool) and v[k] >= 0): e(f'{k} must be an int >= 0')
        if isinstance(v.get('duration_s'), int) and isinstance(v.get('start_s'), int) and v['duration_s'] > 0 and v['start_s'] >= v['duration_s']:
            e('start_s must be before the end of the video')
        if v.get('format') not in FORMATS: e(f'bad format {v.get("format")!r}')
        if v.get('category') not in CATEGORIES: e(f'bad category {v.get("category")!r}')
        if v.get('link_method') not in METHODS: e(f'bad link_method {v.get("link_method")!r}')
        if v.get('status') not in STATUSES: e(f'bad status {v.get("status")!r}')
        if 'analysis' in v: check_analysis(v['analysis'], v, e)
        if 'details' in v: check_details(v['details'], v, e)
        pids = v.get('place_ids')
        if not isinstance(pids, list): e('place_ids must be a list')
        else:
            for p in pids:
                if p not in ids: e(f'place id {p!r} not in locations.json')
            if not pids and v.get('status') in ('approved', 'auto'):
                warns.append(f'{tag}: no place_ids; the site never shows videos that are not tied to a place')
        pub = v.get('published')
        if pub not in ('', None) and not iso(pub): e('published must be ISO date or ""')
        f = iso(v.get('fetched_at'))
        if not f: e('fetched_at must be ISO date')
        else:
            if updated and f > updated: e('fetched_at after updated')
            age = (today - f).days
            if age > MAX_AGE: warns.append(f'{tag}: fetched_at {f} is {age} days old (> {MAX_AGE}); refresh or delete this record')
    return errs, warns, vids


def main():
    path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DATA / 'videos.json'
    doc = json.loads(path.read_text(encoding='utf-8'))
    ids = {r['id'] for r in json.loads((DATA / 'locations.json').read_text(encoding='utf-8'))}
    errs, warns, vids = check(doc, ids, datetime.date.today())
    for w in warns: print('WARN', w)
    if errs:
        print('FAIL'); [print(' -', m) for m in errs]; sys.exit(1)
    c = {s: sum(isinstance(v, dict) and v.get('status') == s for v in vids) for s in sorted(STATUSES)}
    print(f'PASS: {len(vids)} videos ({", ".join(f"{k} {n}" for k, n in c.items())}); ids, enums, place ids, dates OK'
          + (f'; {len(warns)} warning(s)' if warns else ''))


if __name__ == '__main__':
    main()
