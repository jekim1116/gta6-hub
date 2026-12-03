// Builds the pilot evaluation table from .cache/evaluation.json: what Gemini read from each video, which pin it
// was linked to, and how that compares with the sourced record in verified.json (same model, any spawn).
// Usage: node tools/video-batch/report.mjs > out.md   (also writes .cache/report-rows.json for manual review)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),DATA=path.resolve(HERE,'../../units/map-data/data');
const readJ=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const evals=readJ(path.join(HERE,`.cache/evaluation-${process.env.GEMINI_MODEL||'gemini-3.5-flash-lite'}.json`));
const locs=new Map(readJ(path.join(DATA,'locations.json')).map(r=>[r.id,r]));
const ver=readJ(path.join(DATA,'verified.json')).records;
const STOP=new Set('the and for from with near next into this that there where gta location find car vehicle side street road parking lot'.split(' '));
const words=s=>new Set((s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>=4&&!STOP.has(w)));
const cell=s=>String(s??'').replace(/\|/g,'/').replace(/\n/g,' ');
const rows=[];
for(const e of evals){
 if(e.error){rows.push({model:e.model,id:e.video.id,error:e.error});continue}
 const a=e.analysis.result,L=e.link;
 const pins=L.pins.map(p=>p.id);
 const vrec=pins.map(id=>[id,ver[id]]).filter(([,r])=>r&&r.status!=='unconfirmed');
 const gw=words([a.area,a.location_desc,...a.landmarks].join(' '));
 const overlap=vrec.map(([id,r])=>({id,common:[...words([r.location_basis_ko,r.how_to_get_ko,r.conditions_ko].join(' '))].filter(w=>gw.has(w))})).sort((x,y)=>y.common.length-x.common.length);
 const best=overlap[0];
 rows.push({model:e.model,id:e.video.id,title:e.video.title,dur:e.video.duration_s,
  items:a.items,is_gta6:a.is_gta6,shows_map:a.shows_map,scene:a.map_scene_s,area:a.area,landmarks:a.landmarks,desc:a.location_desc,ko:a.location_ko,
  map_position:a.map_position,how:a.how_to_get_ko,evidence:a.evidence,conf:a.confidence,
  itemHit:L.itemHit,status:L.status,pin:L.place_ids[0]||'',pinArea:L.place_ids[0]?(locs.get(L.place_ids[0]).area||locs.get(L.place_ids[0]).area_est+'(추정)'):'',
  reason:L.match_reason,verPin:best?.id||'',verBasis:best?ver[best.id].location_basis_ko:'',verCommon:best?.common||[],verifiedPinMatches:!!best&&best.id===L.place_ids[0]});
}
fs.writeFileSync(path.join(HERE,'.cache/report-rows.json'),JSON.stringify(rows,null,1));
const ok=rows.filter(r=>!r.error);
const n=f=>ok.filter(f).length,pct=(a,b)=>b?Math.round(100*a/b)+'%':'-';
console.log(`# 영상 분석 파일럿 원자료 (${new Date().toISOString().slice(0,10)})\n`);
console.log(`- 분석 ${ok.length}건, 실패 ${rows.length-ok.length}건`);
console.log(`- GTA6 영상으로 판정: ${n(r=>r.is_gta6)} / 지도 화면 있음: ${n(r=>r.shows_map)} (${pct(n(r=>r.shows_map),ok.length)})`);
console.log(`- 차량 이름 일치: ${n(r=>r.itemHit)} (${pct(n(r=>r.itemHit),ok.length)})`);
console.log(`- 핀 연결: auto ${n(r=>r.status==='auto')}, pending ${n(r=>r.status==='pending')}`);
console.log(`- 검증 기록과 단어가 겹침(2개 이상): ${n(r=>r.verCommon.length>=2)}\n`);
console.log('| 차량 | 영상 | 지도 | Gemini가 읽은 위치 | 신뢰도 | 연결 | 검증 기록 | 겹친 단어 |\n|---|---|---|---|---|---|---|---|');
for(const r of rows){if(r.error){console.log(`| ${cell(r.model)} | ${r.id} | - | 실패: ${cell(r.error)} | | | | |`);continue}
 console.log(`| ${cell(r.model)} | ${r.id} (${r.dur}s) | ${r.shows_map?`있음 ${r.scene??''}s`:'없음'} | ${cell(r.area)}: ${cell(r.desc)} | ${r.conf} | ${r.status} ${r.pin} ${cell(r.pinArea)} | ${cell(r.verPin)} ${cell(r.verBasis).slice(0,90)} | ${cell(r.verCommon.join(', '))} |`)}
