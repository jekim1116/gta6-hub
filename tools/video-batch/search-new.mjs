// Incremental search: find guide Shorts published since each query was last searched, for local download and
// Claude analysis (see the details in ~/Movies/gta6-guides). Search only: no Gemini, no downloads, no site data.
//
// Usage: node tools/video-batch/search-new.mjs [--since=2026-12-03] [--dry]
//   Each query keeps its own watermark in .cache/search-state.json; a query searched for the first time starts
//   at --since. --dry prints the plan (queries, windows, quota) without calling YouTube.
// Backfill: node tools/video-batch/search-new.mjs --from=2026-11-19 --to=2026-12-03 [--order=viewCount] [--pages=1]
//   searches a fixed window, most viewed first, and leaves the watermarks alone.
// Output: .cache/new/<today>[-backfill].json, candidates not yet downloaded or analysed, most viewed first.
// Quota: search.list costs 100 units per call (default 10,000 a day), videos.list 1 unit.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';
import {itemMatches} from './match.mjs';

const HERE=path.dirname(fileURLToPath(import.meta.url)),CACHE=path.join(HERE,'.cache'),STATE=path.join(CACHE,'search-state.json');
const arg=(k,d)=>{const a=process.argv.find(x=>x.startsWith(`--${k}=`));return a?a.split('=')[1]:d};
const DRY=process.argv.includes('--dry'),SINCE=arg('since','2026-12-03')+'T00:00:00Z';
const FROM=arg('from'),TO=arg('to'),BACKFILL=!!FROM,ORDER=arg('order',BACKFILL?'viewCount':'date'),MAX_PAGES=+arg('pages',BACKFILL?1:2);
const NOW=new Date().toISOString().replace(/\.\d+Z$/,'Z'),TODAY=NOW.slice(0,10);
const readJ=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const writeJ=(f,o)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f+'.tmp',JSON.stringify(o,null,1)+'\n');fs.renameSync(f+'.tmp',f)};
const norm=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

// Broad category queries: with a short window, newest-first, these catch most new uploads of a category.
const BROAD={
 vehicles:['GTA 6 rare car location','GTA 6 secret car location','GTA 6 vehicle location'],
 weapons:['GTA 6 weapon location','GTA 6 hidden gun location','GTA 6 legendary weapon'],
 watches:['GTA 6 luxury watch location','GTA 6 watch location'],
 eastereggs:['GTA 6 easter egg','GTA 6 secret location','GTA 6 hidden loot'],
};
const queries=[
 ...Object.entries(BROAD).flatMap(([category,qs])=>qs.map(q=>({q,category}))),
 ...readJ(path.join(HERE,'topics.json')).topics.map(t=>({q:t.query,category:t.category,topic:t.name,tokens:t.tokens,generic:t.generic})),
];

const state=fs.existsSync(STATE)?readJ(STATE):{};
const plan=queries.map(x=>({...x,after:BACKFILL?FROM+'T00:00:00Z':state[x.q]||SINCE,before:TO?TO+'T00:00:00Z':undefined}));
console.log(`${plan.length} queries, up to ${plan.length*MAX_PAGES*100} search units (usually ~${plan.length*100}); windows from ${[...new Set(plan.map(p=>p.after.slice(0,10)))].join(', ')}`);
if(DRY)process.exit(0);

const {yt}=await import('./lib.mjs');
// Already handled: downloaded (yt-dlp archive), analysed by Claude, or in a review queue.
const known=new Set();
const arch=path.join(os.homedir(),'Movies/gta6-guides/.archive.txt');
if(fs.existsSync(arch))for(const l of fs.readFileSync(arch,'utf8').split('\n')){const id=l.split(' ')[1];if(id)known.add(id)}
for(const f of fs.readdirSync(path.join(CACHE,'analysis/claude')))known.add(f.replace(/\.json$/,''));
for(const q of ['review-queue.json','review-queue-claude.json']){const f=path.join(HERE,q);if(fs.existsSync(f))for(const x of readJ(f).items||[])known.add(x.id)}

const dur=s=>{const m=/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s||'');return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0};
const isGta6=t=>/\bgta ?(6|vi)\b|\bgta6\b|\bgtavi\b|grand theft auto (6|vi)\b/.test(norm(t));
const found=new Map(),log=[];
let units=0;
for(const p of plan){
 try{
  const ids=[];let page;
  for(let i=0;i<MAX_PAGES;i++){
   const s=await yt('search',{part:'snippet',q:p.q,type:'video',videoDuration:'short',order:ORDER,maxResults:50,publishedAfter:p.after,publishedBefore:p.before,relevanceLanguage:'en',safeSearch:'moderate',pageToken:page});units+=100;
   ids.push(...(s.items||[]).map(i=>i.id?.videoId).filter(Boolean));page=s.nextPageToken;if(!page)break}
  const fresh=[...new Set(ids)].filter(id=>!known.has(id)&&!found.has(id));
  let kept=0;
  for(let i=0;i<fresh.length;i+=50){
   const d=await yt('videos',{part:'snippet,contentDetails,status,statistics',id:fresh.slice(i,i+50).join(',')});units+=1;
   for(const v of d.items||[]){
    const row={id:v.id,title:v.snippet.title,channel:v.snippet.channelTitle,published:v.snippet.publishedAt,duration_s:dur(v.contentDetails.duration),views:+v.statistics?.viewCount||0,category:p.category,topic:p.topic||null,query:p.q};
    const why=!v.status.embeddable?'not embeddable':v.status.privacyStatus!=='public'?'not public':v.status.madeForKids?'made for kids':row.duration_s>180?'longer than 3 min':
     !isGta6(row.title+' '+(v.snippet.description||'').slice(0,300))?'not GTA 6':p.tokens&&!itemMatches(row.title,p.tokens,p.generic)?'title does not name the topic':'';
    if(!why){found.set(v.id,row);kept++}}
  }
  if(!BACKFILL)state[p.q]=NOW;log.push({q:p.q,after:p.after,results:ids.length,fresh:fresh.length,kept});
  console.log(`${p.q} (since ${p.after.slice(0,10)}): ${ids.length} results, ${fresh.length} unseen, ${kept} kept`);
 }catch(e){console.log(`${p.q} FAILED: ${e.message}`);log.push({q:p.q,error:e.message});if(/quota/i.test(e.message))break}
}
if(!BACKFILL)writeJ(STATE,state);   // only queries that succeeded moved their watermark
const items=[...found.values()].sort((a,b)=>b.views-a.views);
const OUT=TODAY+(BACKFILL?'-backfill':'')+'.json';
writeJ(path.join(CACHE,'new',OUT),{searched_at:NOW,window:BACKFILL?[FROM,TO]:null,order:ORDER,units,log,items});
const by=items.reduce((m,x)=>(m[x.category]=(m[x.category]||0)+1,m),{});
console.log(`~${units} units. ${items.length} new candidates: ${JSON.stringify(by)} -> .cache/new/${OUT}`);
