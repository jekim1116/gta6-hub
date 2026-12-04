"""Keyframes for Claude's video analysis: a few stills per downloaded guide video, chosen by scene change, new
on-screen text and pause-map scenes, with local OCR (macOS Vision) of every kept frame.

Run with the yt-dlp venv (it has opencv, pyobjc Vision and imageio-ffmpeg), under nice so the Mac stays usable:
  nice -n 15 ~/.venvs/ytdl/bin/python tools/video-batch/keyframes.py [--ids=id,id] [--force]
  nice -n 15 ~/.venvs/ytdl/bin/python tools/video-batch/keyframes.py --frame <id> <second>   # one extra still + OCR
Videos: ~/Movies/gta6-guides/<category>/<title> [<id>].<ext>
Output: ~/Movies/gta6-guides/_keyframes/<id>/tNNN.jpg, keyframes.json [{t, why}], ocr.json
  ocr.json: {frame_w, frame_h, frames: {"<t>": [{text, box_2d}]}}, box_2d = [ymin, xmin, ymax, xmax] normalised 0-1000.
OCR reads every text on screen (HUD, captions, watermarks), not only map labels: see locate.mjs placeLike.
"""
import glob, json, os, re, subprocess, sys, tempfile

import cv2
import numpy as np

G = os.path.expanduser('~/Movies/gta6-guides')
KF = os.path.join(G, '_keyframes')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAX_KEEP, MAX_MAPS, SCENE_T = 8, 3, 28

import imageio_ffmpeg
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Poster place names (minus counties and the state) mark a pause-map frame.
_norm = lambda s: re.sub(r'[^a-z ]+', ' ', s.lower()).split()
POSTER = [r[0] for r in json.load(open(os.path.join(ROOT, 'units/map-data/data/labels.json')))
          if not r[0].endswith('COUNTY') and r[0] != 'LEONIDA']
POSTER_W = [_norm(n) for n in POSTER]
MAP_HUD = re.compile(r'\b(legend|waypoint|set waypoint|recenter|3d view|add marker)\b', re.I)


def ocr(path, fast=False):
    """macOS Vision text recognition -> [{text, box_2d}] in reading order. fast: for choosing stills only."""
    import Vision, Quartz
    from Foundation import NSURL
    src = Quartz.CGImageSourceCreateWithURL(NSURL.fileURLWithPath_(path), None)
    img = Quartz.CGImageSourceCreateImageAtIndex(src, 0, None)
    req = Vision.VNRecognizeTextRequest.alloc().init()
    req.setRecognitionLevel_(Vision.VNRequestTextRecognitionLevelFast if fast else Vision.VNRequestTextRecognitionLevelAccurate)
    req.setUsesLanguageCorrection_(False)
    h = Vision.VNImageRequestHandler.alloc().initWithCGImage_options_(img, None)
    h.performRequests_error_([req], None)
    out = []
    for o in req.results() or []:
        c = o.topCandidates_(1)
        if not c:
            continue
        b = o.boundingBox()  # normalised, origin bottom-left
        x, y, w, hh = b.origin.x, b.origin.y, b.size.width, b.size.height
        out.append({'text': str(c[0].string()),
                    'box_2d': [round((1 - y - hh) * 1000), round(x * 1000), round((1 - y) * 1000), round((x + w) * 1000)]})
    out.sort(key=lambda r: (r['box_2d'][0] // 20, r['box_2d'][1]))
    return out


def anchors(lines):
    found = []
    for r in lines:
        w = _norm(r['text'])
        for name, pw in zip(POSTER, POSTER_W):
            if pw and len(w) == len(pw) and all(a == b for a, b in zip(w, pw)) and name not in found:
                found.append(name)
    return found


def video_path(vid):
    m = [p for p in glob.glob(os.path.join(G, '*', f'*[[]{vid}[]].*')) if not p.endswith(('.part', '.ytdl'))]
    return m[0] if m else None


def extract(path, tmp, fps=1):
    subprocess.run([FFMPEG, '-v', 'error', '-i', path, '-vf', f'fps={fps}', '-q:v', '3', os.path.join(tmp, 'f%04d.jpg')], check=True)
    return sorted(glob.glob(os.path.join(tmp, 'f*.jpg')))


def run(vid, force=False):
    out = os.path.join(KF, vid)
    if not force and os.path.exists(os.path.join(out, 'keyframes.json')):
        return 'cached'
    path = video_path(vid)
    if not path:
        return 'no video'
    with tempfile.TemporaryDirectory() as tmp:
        frames = extract(path, tmp)
        if not frames:
            return 'no frames'
        cand = []  # (priority, t, why)
        prev_small, last_text = None, set()
        texts = {}
        for t, f in enumerate(frames):
            im = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
            small = cv2.resize(im, (36, 64)).astype(np.int16)
            diff = 255 if prev_small is None else int(np.abs(small - prev_small).mean() * 4)
            prev_small = small
            lines = ocr(f, fast=True)
            texts[t] = lines
            words = set(w for r in lines for w in _norm(r['text']) if len(w) > 2)
            a = anchors(lines)
            if len(a) >= 2 or (MAP_HUD.search(' '.join(r['text'] for r in lines)) and a):
                cand.append((0, t, len(a), f'map: most anchors {a}'))
            if diff >= SCENE_T:
                cand.append((2, t, diff, f'scene change {diff}'))
            new = words - last_text
            if len(new) >= 3 and len(new) >= 0.5 * max(1, len(words)):
                cand.append((1, t, len(new), 'text: ' + ' | '.join(r['text'] for r in lines)[:300]))
                last_text = words
        # best map frame first (most anchors), then up to one more map frame far from it, then text, then scenes
        keep = []
        maps = sorted([c for c in cand if c[0] == 0], key=lambda c: -c[2])
        gap = max(2, len(frames) // 12)  # spread stills over the video
        def ok(t, g):
            return all(abs(t - k[1]) >= g for k in keep)
        for c in maps:  # one map frame per map scene (several spots in one video)
            if len(keep) < MAX_MAPS and ok(c[1], 8):
                keep.append(c)
        for c in [c for c in cand if c[0] == 1] + [c for c in cand if c[0] == 2]:
            if len(keep) >= MAX_KEEP:
                break
            if ok(c[1], gap):
                keep.append(c)
        if not keep:
            keep = [(2, 0, 255, 'scene change 255')]
        keep.sort(key=lambda c: c[1])
        os.makedirs(out, exist_ok=True)
        h0, w0 = cv2.imread(frames[0]).shape[:2]
        for _, t, _, _ in keep:
            os.replace(frames[t], os.path.join(out, f't{t:03d}.jpg'))
        json.dump([{'t': t, 'why': why} for _, t, _, why in keep], open(os.path.join(out, 'keyframes.json'), 'w'), ensure_ascii=False)
        # kept stills are read again at full accuracy: these lines are the map labels record-locate.py uses
        json.dump({'frame_w': w0, 'frame_h': h0, 'frames': {str(t): ocr(os.path.join(out, f't{t:03d}.jpg')) for _, t, _, _ in keep}},
                  open(os.path.join(out, 'ocr.json'), 'w'), ensure_ascii=False)
    return f'{len(keep)} kept ({len(frames)} s)'


def one_frame(vid, t):
    """Extract the still at second t (adds it to ocr.json) and print its OCR lines."""
    out = os.path.join(KF, vid)
    os.makedirs(out, exist_ok=True)
    dst = os.path.join(out, f't{t:03d}.jpg')
    if not os.path.exists(dst):
        subprocess.run([FFMPEG, '-v', 'error', '-ss', str(t), '-i', video_path(vid), '-frames:v', '1', '-q:v', '3', dst], check=True)
    lines = ocr(dst)
    f = os.path.join(out, 'ocr.json')
    d = json.load(open(f)) if os.path.exists(f) else {'frames': {}}
    if 'frame_w' not in d:
        h0, w0 = cv2.imread(dst).shape[:2]
        d.update(frame_w=w0, frame_h=h0)
    d['frames'][str(t)] = lines
    json.dump(d, open(f, 'w'), ensure_ascii=False)
    print(dst)
    print(json.dumps({'anchors': anchors(lines), 'lines': lines}, ensure_ascii=False))


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--frame':
        one_frame(a[1], int(a[2]))
        sys.exit()
    ids = next((x.split('=', 1)[1].split(',') for x in a if x.startswith('--ids=')), None)
    if ids is None:
        sel = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache/new')
        ids = [x['id'] for f in sorted(glob.glob(sel + '/*-selected.json')) for x in json.load(open(f))['items']]
    for i, vid in enumerate(ids, 1):
        try:
            r = run(vid, '--force' in a)
        except Exception as e:
            r = f'FAILED {e}'
        print(f'[{i}/{len(ids)}] {vid}: {r}', flush=True)
