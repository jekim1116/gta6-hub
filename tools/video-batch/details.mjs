// Per-video details (summary, items, prices/facts, steps, tips, timeline) for the site's video page.
// Records: .cache/details/claude/<id>.json, written from each video's own analysis and keyframes (details-schema.md).
//   node tools/video-batch/details.mjs     copies every record into videos.json as `details` (videos without one keep none)
// export-unreviewed.mjs calls detailsFor() so a re-export keeps them.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, '.cache/details/claude');
export const FACT_KEYS = ['sell_price', 'register_fee', 'buy_price', 'reward', 'access', 'security', 'tracker', 'spawn_time',
  'requirement', 'mission', 'contact', 'weapon_type', 'ammo', 'count', 'other'];

const str = v => typeof v === 'string' ? v.trim() : '';
const strs = (v, max) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []).slice(0, max);

// The cleaned record for a video, or null. duration bounds the timeline.
export function detailsFor(id, duration) {
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), 'utf8')); } catch { return null; }
  const out = {summary_ko: str(d.summary_ko), summary_en: str(d.summary_en)};
  if (!out.summary_ko && !out.summary_en) return null;
  out.items = (Array.isArray(d.items) ? d.items : []).map(i => ({name: str(i?.name), type_ko: str(i?.type_ko), type_en: str(i?.type_en)}))
    .filter(i => i.name);
  out.facts = (Array.isArray(d.facts) ? d.facts : []).filter(f => f && FACT_KEYS.includes(f.key) && str(f.value)).map(f => {
    const o = {key: f.key, value: str(f.value)};
    if (str(f.value_ko)) o.value_ko = str(f.value_ko);
    if (f.key === 'other') { o.label_ko = str(f.label_ko); o.label_en = str(f.label_en); }
    if (f.uncertain === true) o.uncertain = true;
    return o;
  }).filter(f => f.key !== 'other' || (f.label_ko && f.label_en));
  // ko/en lists are shown side by side by language; a pair of unequal length is dropped rather than misaligned.
  for (const k of ['steps', 'tips']) {
    const ko = strs(d[`${k}_ko`], 6), en = strs(d[`${k}_en`], 6);
    out[`${k}_ko`] = ko.length === en.length ? ko : [];
    out[`${k}_en`] = ko.length === en.length ? en : [];
  }
  out.timeline = (Array.isArray(d.timeline) ? d.timeline : [])
    .filter(m => Number.isInteger(m?.t) && m.t >= 0 && (!duration || m.t < duration) && (str(m.ko) || str(m.en)))
    .map(m => ({t: m.t, ko: str(m.ko) || str(m.en), en: str(m.en) || str(m.ko)}))
    .sort((a, b) => a.t - b.t).slice(0, 8);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const DATA = process.env.LEONIDA_DATA || path.join(HERE, '../../units/map-data/data');
  const file = path.join(DATA, 'videos.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  let n = 0;
  for (const v of doc.videos) {
    const d = detailsFor(v.id, v.duration_s);
    if (d) { v.details = d; n++; } else delete v.details;
  }
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 1) + '\n');
  fs.renameSync(tmp, file);
  console.log(`details attached to ${n}/${doc.videos.length} videos`);
}
