// Video batch: for each topic in topics.json, search YouTube Shorts, keep embeddable guide videos, and let Gemini
// read each video (items, place names, map scene). Results go to review-queue.json for a person to place on the
// map with tools/video-review. This script never writes site data (units/map-data/data); only an approval does.
// AI output stays "AI 분석 · 검토 전" (ADR-003).
//
// Usage: node tools/video-batch/run.mjs [--per=3] [--topics=30] [--conc=3] [--dry]
//   --dry: search and filter only, no Gemini calls.
// Cache: tools/video-batch/.cache (search results and analyses). YouTube API data must be refreshed or deleted
// within 30 days, and so must review-queue.json entries (fetched_at).
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {yt} from './lib.mjs';import {itemMatches} from './match.mjs';import {analyze,MODEL} from './analyze.mjs';import {locate} from './locate.mjs';

const HERE=path.dirname(fileURLToPath(import.meta.url)),CACHE=path.join(HERE,'.cache'),QUEUE=path.join(HERE,'review-queue.json');
const arg=(k,d)=>{const a=process.argv.find(x=>x.startsWith(`--${k}=`));return a?a.split('=')[1]:d};
const PER=+arg('per',3),MAX=+arg('topics',30),CONC=+arg('conc',3),DRY=process.argv.includes('--dry');
const TODAY=new Date().toISOString().slice(0,10),SINCE=arg('since','2026-11-19')+'T00:00:00Z';   // game release week
for(const d of ['search','videos','analysis/'+MODEL])fs.mkdirSync(path.join(CACHE,d),{recursive:true});
const readJ=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const writeJ=(f,o)=>{fs.writeFileSync(f+'.tmp',JSON.stringify(o,null,1)+'\n');fs.renameSync(f+'.tmp',f)};
const cached=async(f,fn)=>{if(fs.existsSync(f))return readJ(f);const v=await fn();writeJ(f,v);return v};
const norm=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

const topics=readJ(path.join(HERE,'topics.json')).topics.slice(0,MAX);

// --- search and filter ------------------------------------------------------------------------
const dur=s=>{const m=/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s||'');return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0};
async function findVideos(t){
 const slug=norm(t.name).replace(/ /g,'-');
 const s=await cached(path.join(CACHE,'search',slug+'.json'),()=>yt('search',{part:'snippet',q:t.query,type:'video',videoDuration:'short',maxResults:10,publishedAfter:SINCE,relevanceLanguage:'en',safeSearch:'moderate'}));
 const ids=(s.items||[]).map(i=>i.id?.videoId).filter(Boolean);if(!ids.length)return {found:0,rows:[],kept:[]};
 const d=await cached(path.join(CACHE,'videos',slug+'.json'),()=>yt('videos',{part:'snippet,contentDetails,status',id:ids.join(',')}));
 const rows=(d.items||[]).map(v=>({id:v.id,title:v.snippet.title,channel:v.snippet.channelTitle,published:v.snippet.publishedAt.slice(0,10),duration_s:dur(v.contentDetails.duration),embeddable:v.status.embeddable,privacy:v.status.privacyStatus,kids:v.status.madeForKids}));
 const why=v=>!v.embeddable?'not embeddable':v.privacy!=='public'?'not public':v.kids?'made for kids':v.duration_s>180?'longer than 3 min':!itemMatches(v.title,t.tokens,t.generic)?'title does not name the topic':'';
 rows.forEach(v=>v.rejected=why(v));
 return {found:rows.length,rows,kept:rows.filter(v=>!v.rejected).slice(0,PER)};
}

// --- run --------------------------------------------------------------------------------------
let stop=false;
async function pool(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;out[k]=await fn(items[k],k)}}));return out}
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);

const searchLog=[],jobs=[],seen=new Set();
for(const t of topics){
 try{const r=await findVideos(t);searchLog.push({topic:t.name,found:r.found,rows:r.rows});
  log(`search ${t.name}: ${r.found} found, ${r.kept.length} kept`);for(const v of r.kept)if(!seen.has(v.id)){seen.add(v.id);jobs.push({t,v})}}
 catch(e){log(`search ${t.name} FAILED: ${e.message}`);searchLog.push({topic:t.name,error:e.message})}
}
writeJ(path.join(CACHE,'search-log.json'),searchLog);
log(`${jobs.length} videos to analyse with ${MODEL}${DRY?' (dry run, stopping)':''}`);
if(DRY)process.exit(0);

const done=await pool(jobs,CONC,async({t,v},k)=>{
 if(stop)return null;
 const f=path.join(CACHE,'analysis',MODEL,v.id+'.json');
 try{const r=await cached(f,async()=>({...(await analyze(v.id)),model:MODEL,analyzed_at:TODAY}));
  log(`[${k+1}/${jobs.length}] ${v.id} ${t.name}: ${r.result.items.join('/')||'-'} @ ${r.result.area||'?'}`);return {t,v,r}}
 catch(e){if(e.daily)stop=true;log(`[${k+1}/${jobs.length}] ${v.id} FAILED: ${e.message.split('\n')[0]}`);return null}
});

// --- review queue: new videos are added, existing ones keep their review decision ----------------
const queue=fs.existsSync(QUEUE)?readJ(QUEUE):{version:1,updated:TODAY,items:[]};
const byId=new Map(queue.items.map(x=>[x.id,x]));
let added=0;
for(const x of done.filter(Boolean)){const {t,v,r}=x,a=r.result;
 const scene=Number.isInteger(a.map_scene_s)&&a.map_scene_s>=0&&a.map_scene_s<v.duration_s?a.map_scene_s:null;
 const item={id:v.id,title:v.title,channel:v.channel,published:v.published,duration_s:v.duration_s,format:'short',fetched_at:TODAY,
  category:t.category,topic:t.name,item_match:a.items.some(i=>itemMatches(i,t.tokens,t.generic)),
  analysis:{is_gta6:a.is_gta6,items:a.items,shows_map:a.shows_map,map_scene_s:scene,area:a.area,landmarks:a.landmarks,
   location_desc:a.location_desc,location_ko:a.location_ko,map_position:a.map_position,how_to_get_ko:a.how_to_get_ko,
   evidence:a.evidence,confidence:Math.max(0,Math.min(1,+a.confidence||0)),model:r.model,analyzed_at:r.analyzed_at||TODAY}};
 const old=byId.get(v.id);
 if(old)Object.assign(old,item);else{byId.set(v.id,{...item,review:{status:'new'}});added++}
}
queue.items=[...byId.values()];queue.updated=TODAY;
// Read the map scene of videos not located yet (cached per video; see locate.mjs). Only item.located is written.
const toLocate=queue.items.filter(x=>!x.located&&x.analysis.map_scene_s!=null);
await pool(toLocate,CONC,async x=>{if(stop)return;try{const L=await locate(x);if(L){x.located=L;log(`located ${x.id}: ${L.quality} ${L.point?.join(',')||'-'}`)}}
 catch(e){if(e.daily)stop=true;log(`locate ${x.id} FAILED: ${e.message.split('\n')[0]}`)}});
writeJ(QUEUE,queue);
const c=s=>queue.items.filter(x=>x.review.status===s).length;
log(`review-queue.json: ${queue.items.length} videos (+${added} new; new ${c('new')}, approved ${c('approved')}, rejected ${c('rejected')})`);
