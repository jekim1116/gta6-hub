"""Check units/map-data/data/verified.json (data-verification pilot). Stdlib only.

Rules (ADR-003, aidlc-docs/construction/data-verification/schema.md):
- every key is an existing locations.json id in the vehicles group
- status in sourced|conflicting|unconfirmed; location_match in landmark|area|mismatch|unknown
- any record with non-empty how_to_get_ko/conditions_ko/notes_ko has >=1 source
- every source has an http(s) url, ISO accessed date, known type, non-empty supports
- sourced records need location_match landmark|area and non-empty how_to_get_ko
- conflicting records need notes_ko describing the disagreement and >=2 sources
- dates are ISO YYYY-MM-DD and not after `updated`
"""
import json, pathlib, re, sys, datetime

DATA = pathlib.Path(__file__).resolve().parents[1] / 'data'
STATUSES = {'sourced', 'conflicting', 'unconfirmed'}
MATCHES = {'landmark', 'area', 'mismatch', 'unknown'}
TYPES = {'official', 'article', 'wiki', 'video', 'forum'}
TEXT = ('how_to_get_ko', 'conditions_ko', 'notes_ko', 'location_basis_ko')
ALLOWED = set(TEXT) | {'status', 'location_match', 'sources', 'checked_at', 'human_reviewed'}
SRC_KEYS = {'url', 'title', 'publisher', 'type', 'accessed', 'timestamp', 'supports'}
URL = re.compile(r'^https?://[^\s/]+\.[^\s]+$')
TS = re.compile(r'^(\d+:)?\d{1,2}:\d{2}$')


def iso(s):
    try:
        return datetime.date.fromisoformat(s) if isinstance(s, str) and len(s) == 10 else None
    except ValueError:
        return None


def main():
    errs = []
    v = json.loads((DATA / 'verified.json').read_text(encoding='utf-8'))
    loc = {r['id']: r for r in json.loads((DATA / 'locations.json').read_text(encoding='utf-8'))}
    if v.get('version') != 1: errs.append('version must be 1')
    if v.get('pilot') != 'vehicles': errs.append('pilot must be "vehicles"')
    updated = iso(v.get('updated'))
    if not updated: errs.append('updated must be ISO date')
    recs = v.get('records')
    if not isinstance(recs, dict):   # empty is fine: the map started over without places (2026-12-03)
        errs.append('records must be an object'); recs = {}
    for rid, r in recs.items():
        e = lambda m: errs.append(f'{rid}: {m}')
        x = loc.get(rid)
        if not x: e('id not in locations.json'); continue
        if x['group'] != 'vehicles' or x['kind'] != 'vehicle': e('not a vehicle record')
        extra = set(r) - ALLOWED
        if extra: e(f'unknown fields {sorted(extra)}')
        st = r.get('status')
        if st not in STATUSES: e(f'bad status {st!r}')
        lm = r.get('location_match')
        if lm not in MATCHES: e(f'bad location_match {lm!r}')
        for k in TEXT:
            if k in r and not isinstance(r[k], str): e(f'{k} must be a string')
        d = iso(r.get('checked_at'))
        if not d: e('checked_at must be ISO date')
        elif updated and d > updated: e('checked_at after updated')
        if not isinstance(r.get('human_reviewed', False), bool): e('human_reviewed must be bool')
        srcs = r.get('sources')
        if not isinstance(srcs, list): e('sources must be a list'); srcs = []
        for i, s in enumerate(srcs):
            se = lambda m: e(f'sources[{i}]: {m}')
            if not isinstance(s, dict): se('not an object'); continue
            if set(s) - SRC_KEYS: se(f'unknown fields {sorted(set(s) - SRC_KEYS)}')
            if not URL.match(str(s.get('url', ''))): se('url must be http(s)')
            a = iso(s.get('accessed'))
            if not a: se('accessed must be ISO date')
            elif updated and a > updated: se('accessed after updated')
            if s.get('type') not in TYPES: se(f'bad type {s.get("type")!r}')
            for k in ('title', 'publisher', 'supports'):
                if not str(s.get(k, '')).strip(): se(f'{k} empty')
            if 'timestamp' in s and (s.get('type') != 'video' or not TS.match(str(s['timestamp']))):
                se('timestamp only for videos, format mm:ss')
            if 'github.com/fbritoferreira/gta6' in str(s.get('url', '')):
                se('Open GTA 6 Map dataset is not an independent source')
        claims = [k for k in ('how_to_get_ko', 'conditions_ko', 'notes_ko') if r.get(k, '').strip()]
        if claims and not srcs and not (st == 'unconfirmed' and claims == ['notes_ko']):
            e(f'{claims} non-empty but no sources')
        if (r.get('how_to_get_ko', '').strip() or r.get('conditions_ko', '').strip()) and not srcs:
            e('how_to_get_ko/conditions_ko need >=1 source')
        if st == 'sourced':
            if lm not in ('landmark', 'area'): e('sourced requires location_match landmark|area')
            if not r.get('how_to_get_ko', '').strip(): e('sourced requires how_to_get_ko')
        if st == 'conflicting':
            if not r.get('notes_ko', '').strip(): e('conflicting requires notes_ko')
            if len(srcs) < 2: e('conflicting requires >=2 sources')
        if st == 'unconfirmed' and (r.get('how_to_get_ko', '').strip() or r.get('conditions_ko', '').strip()):
            e('unconfirmed must leave how_to_get_ko/conditions_ko empty')
    if errs:
        print('FAIL'); [print(' -', m) for m in errs]; sys.exit(1)
    c = {s: sum(r['status'] == s for r in recs.values()) for s in sorted(STATUSES)}
    n = sum(len(r['sources']) for r in recs.values())
    print(f'PASS: {len(recs)} vehicle records ({", ".join(f"{k} {v}" for k, v in c.items())}); {n} source citations; ids, statuses, sources, dates OK')


if __name__ == '__main__':
    main()
