// Puts not-yet-reviewed AI results on the site for a look, before anyone has reviewed them (ADR-003: they stay labelled).
//   node tools/video-batch/export-unreviewed.mjs [queue.json] [--quality good,fair] [--skip id,id] [--clear]
// For every queue item still "new" whose map reading is in --quality (default good,fair) and that the analysis says is GTA 6:
//   - a place in locations.json at the AI point, marked ai_unreviewed: true (the site shows "AI 추정 · 검토 전" on it).
//     Videos of the same item within 6 map units share one place. No AI text is stored on the place.
//   - the video in videos.json with status "auto" and link_method "ai" (the site tags it "AI 분석 · 검토 전").
// Re-running first removes everything this script added before (places with ai_unreviewed, videos with status auto + ai),
// so approved records (status approved, made by the review tool) are never touched. --clear only removes.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {detailsFor} from './details.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.LEONIDA_DATA || path.join(HERE, '../../units/map-data/data');
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const queuePath = args.find(a => a.endsWith('.json')) || path.join(HERE, 'review-queue-claude.json');
const QUALITY = new Set((opt('--quality') || 'good,fair').split(','));
const SKIP = new Set((opt('--skip') || '').split(',').filter(Boolean));
const CLEAR = args.includes('--clear');
const KIND = {vehicles: 'vehicle', weapons: 'weapon', secrets: 'treasure', activities: 'race', collectibles: 'package', places: 'other'};
const QKO = {good: '좋음', fair: '보통'};
const today = new Date().toISOString().slice(0, 10);

const read = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const write = (p, o) => { const t = p + '.tmp'; fs.writeFileSync(t, JSON.stringify(o, null, 1) + '\n'); fs.renameSync(t, p); };
const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'place';
const toLL = ([x, y]) => [x * 360 / 1024 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 1024))) * 180 / Math.PI].map(v => +v.toFixed(6));
const inMap = ([x, y]) => x >= 177 && x <= 625 && y >= 177 && y <= 802;

const places = read(path.join(DATA, 'locations.json'), []).filter(p => !p.ai_unreviewed);
const vraw = read(path.join(DATA, 'videos.json'), []);
const vdoc = Array.isArray(vraw) ? {version: 1, updated: today, videos: vraw} : vraw;
vdoc.videos = vdoc.videos.filter(v => !(v.status === 'auto' && v.link_method === 'ai'));
const added = {places: [], videos: [], skipped: []};

if (!CLEAR) {
  const queue = read(queuePath, {items: []});
  const taken = new Set([...places.map(p => p.id)]);
  const have = new Set(vdoc.videos.map(v => v.id));
  for (const item of queue.items) {
    const a = item.analysis || {}, loc = item.located;
    if (item.review?.status !== 'new' || have.has(item.id)) continue;
    if (!loc || !QUALITY.has(loc.quality) || !Array.isArray(loc.point) || !inMap(loc.point)) continue;
    if (a.is_gta6 === false || SKIP.has(item.id)) { added.skipped.push(item.id); continue; }
    const name = (a.items || [])[0] || item.topic || item.title;
    const [x, y] = loc.point.map(v => +v.toFixed(2));
    let place = added.places.find(p => slug(p.name) === slug(name) && Math.hypot(p.x - x, p.y - y) <= 6);
    if (place) place.source_urls.push(`https://www.youtube.com/watch?v=${item.id}`);
    else {
      let id = `ai-${slug(name)}`, k = 2;
      while (taken.has(id)) id = `ai-${slug(name)}-${k++}`;
      taken.add(id);
      place = {id, name, group: item.category, kind: KIND[item.category] || 'other', x, y, ll: toLL([x, y]),
        source_urls: [`https://www.youtube.com/watch?v=${item.id}`], description: null,
        ai_unreviewed: true, created_by_video: item.id, created_at: today};
      added.places.push(place);
    }
    const scene = a.map_scene_s;
    added.videos.push({
      id: item.id, title: item.title, channel: item.channel, published: item.published || '',
      duration_s: item.duration_s, format: item.format || 'short', start_s: 0, category: item.category,
      item_name: name, place_ids: [place.id], link_method: 'ai', status: 'auto', fetched_at: item.fetched_at,
      analysis: {item: (a.items || []).join(', '), location_desc: a.location_desc || '', location_ko: a.location_ko || '',
        area: a.area || '', landmarks: a.landmarks || [],
        map_scene_s: Number.isInteger(scene) && scene >= 0 && scene < item.duration_s ? scene : null,
        confidence: typeof a.confidence === 'number' ? a.confidence : 0, how_to_get_ko: a.how_to_get_ko || '',
        match_reason: `AI가 영상 속 지도를 읽은 위치 (위치 정확도 ${QKO[loc.quality]}) · 사람 검토 전`,
        model: a.model || '', analyzed_at: a.analyzed_at || item.fetched_at},
      ...(d => d ? {details: d} : {})(detailsFor(item.id, item.duration_s))});
  }
}

vdoc.videos.push(...added.videos);
vdoc.updated = today;
write(path.join(DATA, 'locations.json'), [...places, ...added.places]);
// Place names the poster lacks, learned from in-game maps (map-labels-claude.json): only those seen in 3+ videos at
// the same spot go on the site map, in their own file (never mixed into labels.json, which locate.mjs trusts as the
// poster) and drawn as AI guesses. Same shape as labels.json rows: [NAME, x, y, main, minzoom].
const MIN_VIDEOS = 3, LEARNED_MINZOOM = 3;
const OCR_FIX = s => s.replace(/\bISIAND\b/g, 'ISLAND');
// A name the poster already prints is drawn from labels.json; a learned copy would only duplicate it.
const posterNames = new Set(read(path.join(DATA, 'labels.json'), []).map(r => String(r[0]).replace(/[^A-Z]/gi, '').toUpperCase()));
const learned = CLEAR ? [] : (read(process.env.LEONIDA_MAP_LABELS || path.join(HERE, 'map-labels-claude.json'), {}).labels || [])
  .filter(l => l.n >= MIN_VIDEOS && Number.isFinite(l.x) && Number.isFinite(l.y))
  .map(l => [OCR_FIX(l.name.toUpperCase()), l.x, l.y, false, LEARNED_MINZOOM])
  .filter(r => !posterNames.has(r[0].replace(/[^A-Z]/g, '')));
write(path.join(DATA, 'labels-learned.json'), learned);
console.log(`learned map labels on the site: ${learned.length} (seen in ${MIN_VIDEOS}+ videos)`);
write(path.join(DATA, 'videos.json'), vdoc);
console.log(CLEAR ? 'cleared AI-unreviewed places and videos'
  : `added ${added.videos.length} videos on ${added.places.length} places (quality ${[...QUALITY]}); skipped ${added.skipped.join(', ') || 'none'}`);
