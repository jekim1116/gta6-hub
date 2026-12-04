"""Write Claude's pause-map reading of one video to .cache/locate/claude-vision-ocr/<id>.json (read by locate.mjs).
The marker box is Claude's (it looked at the still); the labels are the local OCR lines of that still (ocr.json from
keyframes.py), so label positions are never retyped by hand.

  python3 tools/video-batch/record-locate.py <id> <t> --marker ymin,xmin,ymax,xmax --kind waypoint|cursor|blip|pin
  python3 tools/video-batch/record-locate.py <id> --unlocatable "no in-game map; ..."
Boxes are normalised 0-1000 of the full frame. Optional --ctrl '<json list of {name, screen:[y,x], map:[x,y]}>'.
Prints the located point and quality (node locate.mjs solve) so the caller can check it.
"""
import argparse, datetime, json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
KF = os.environ.get('LEONIDA_KF') or os.path.expanduser('~/Movies/gta6-guides/_keyframes')
OUT = os.environ.get('LEONIDA_LOCATE_OUT') or os.path.join(HERE, '.cache/locate/claude-vision-ocr')

p = argparse.ArgumentParser()
p.add_argument('id'); p.add_argument('t', nargs='?', type=int)
p.add_argument('--marker'); p.add_argument('--kind', default='')
p.add_argument('--unlocatable'); p.add_argument('--ctrl')
a = p.parse_args()
today = datetime.date.today().isoformat()
if a.unlocatable:
    rec = {'clip': None, 'model': 'claude-vision-ocr', 'located_at': today,
           'result': {'map_visible': False, 't': None, 'frame_w': None, 'frame_h': None, 'marker': None,
                      'marker_kind': '', 'labels': [], 'unlocatable': a.unlocatable}}
else:
    ocr = json.load(open(os.path.join(KF, a.id, 'ocr.json')))
    lines = ocr['frames'].get(str(a.t))
    if lines is None:
        raise SystemExit(f'no OCR for t={a.t}: run keyframes.py --frame {a.id} {a.t} first')
    marker = [int(v) for v in a.marker.split(',')]
    assert len(marker) == 4 and marker[0] < marker[2] and marker[1] < marker[3], 'marker is ymin,xmin,ymax,xmax'
    res = {'map_visible': True, 't': a.t, 'frame_w': ocr['frame_w'], 'frame_h': ocr['frame_h'], 'marker': marker,
           'marker_kind': a.kind, 'labels': lines}
    if a.ctrl:
        res['ctrl'] = json.loads(a.ctrl)
    rec = {'clip': [a.t, a.t], 'model': 'claude-vision-ocr', 'located_at': today, 'result': res}
os.makedirs(OUT, exist_ok=True)
json.dump(rec, open(os.path.join(OUT, a.id + '.json'), 'w'), indent=1, ensure_ascii=False)
js = ("import fs from 'node:fs';import {solve} from './locate.mjs';"
      f"const r=solve(JSON.parse(fs.readFileSync('{OUT}/{a.id}.json','utf8')));"
      "console.log(JSON.stringify({quality:r.quality,point:r.point,rms:r.rms,reach:r.reach,used:r.anchors.filter(x=>x.used).map(x=>x.name),unused:r.anchors.filter(x=>!x.used).map(x=>x.name)}))")
print(subprocess.run(['node', '--input-type=module', '-e', js], cwd=HERE, capture_output=True, text=True).stdout.strip())
