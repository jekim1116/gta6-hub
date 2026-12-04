// Read where a video's in-game pause map points, in our map units, without capturing frames.
// Gemini watches only the seconds around the map scene and returns box_2d boxes (its trained detection format,
// normalised 0-1000) for the destination marker and every place-name label it can read, plus the frame size.
// Labels whose names match poster labels are anchors; a similarity fit (north-up, one scale for both axes, in
// frame pixels) maps the marker to map x/y. No image is stored; results are cached in .cache/locate/.
// This is an AI estimate for the reviewer (ADR-003): the review tool shows it, a person confirms or moves it.
//
//   node tools/video-batch/locate.mjs id1 id2 ...   locate these videos, print a line each
//   node tools/video-batch/locate.mjs --all         locate every queued video with a map scene, write item.located
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {gemini} from './lib.mjs';import {words,near1} from './gazetteer.mjs';

const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..');
export const LOCATE_MODEL=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
const RES='MEDIA_RESOLUTION_HIGH';
const OUT=path.join(HERE,'.cache/locate',`${LOCATE_MODEL}-${RES.toLowerCase()}-box`);
const QUEUE=process.env.LEONIDA_QUEUE||path.join(HERE,'review-queue.json');
// Anchors: poster labels, minus counties and the state name. Those are spread over huge areas and the game also
// prints the current county as a HUD caption, which Gemini reads as a map label.
// Wide names (water, island, district, city, and VICE CITY lettered as a county: kind column of labels.json) cover an area, and the poster and the in-game
// map letter them at different spots inside it (Catalan Bay 26 units apart). The video shows the in-game label, so for
// these the anchor is where the in-game map prints it (learned from videos, as for names the poster lacks) when known,
// else the poster spot (src 'game' / 'poster': both are poster names, so both count as poster anchors in grade); either way a wide anchor weighs WIDE_W in the fit against 1 for a point-like name.
export const WIDE_KINDS=new Set(['water','island','area','city','county']),WIDE_W=0.5;
const POSTER=JSON.parse(fs.readFileSync(path.join(ROOT,'units/map-data/data/labels.json'),'utf8')).map(r=>({name:r[0],x:r[1],y:r[2],src:'poster',wide:WIDE_KINDS.has(r[5])}))
 .filter(l=>!/COUNTY$/.test(l.name)&&l.name!=='LEONIDA');
// In-game map labels that are not on the poster (Draper Bay, Casanova Island...), positioned from frames that were
// already located well and confirmed by 2+ videos. Rebuilt by `--all` from the cache; never published (ADR-003).
const LEARNED_FILE=process.env.LEONIDA_MAP_LABELS||path.join(HERE,'map-labels.json');
let LEARNED=fs.existsSync(LEARNED_FILE)?JSON.parse(fs.readFileSync(LEARNED_FILE,'utf8')).labels.map(l=>({...l,src:'learned'})):[];
const X_RANGE=[177,625],Y_RANGE=[177,802];

const B={type:'ARRAY',items:{type:'INTEGER'},description:'box_2d [ymin, xmin, ymax, xmax] normalised 0-1000'};
const SCHEMA={type:'OBJECT',properties:{
 map_visible:{type:'BOOLEAN'},t:{type:'NUMBER',description:'second of the frame used'},
 frame_w:{type:'INTEGER'},frame_h:{type:'INTEGER'},
 marker:{...B,description:'box_2d of the destination marker / waypoint / highlighted blip the video points at'},
 marker_kind:{type:'STRING'},
 labels:{type:'ARRAY',items:{type:'OBJECT',properties:{text:{type:'STRING'},box_2d:B},required:['text','box_2d']},
  description:'every place-name label printed on the map in that frame'}},
 required:['map_visible','t','frame_w','frame_h','marker','marker_kind','labels']};
const PROMPT=`This clip comes from a GTA VI guide video and shows the in-game pause map. Pick the single frame where the destination marker (waypoint, pin, or highlighted blip the video is about) is clearest. Detect the marker and every place-name label printed on the map in that frame. Give each as box_2d [ymin, xmin, ymax, xmax] normalised to 0-1000 of the full video frame, and report frame_w and frame_h, the pixel size of the video frame. Only report text you can actually read.`;

const ctr=b=>[(b[0]+b[2])/2,(b[1]+b[3])/2];   // [y, x]
const same=(a,b)=>{const p=words(a),q=words(b);return p.length===q.length&&p.every((x,i)=>near1(x,q[i]))};
const isCounty=t=>/county$/i.test(t.trim())||/^leonida$/i.test(t.trim());
// Not place labels: menu/HUD words, and open-water names spread over hundreds of units.
const NOT_A_PLACE=/^(map|legend|waypoint|destination|recenter|3d view|add marker)$|\b(ocean|gulf of|sea)\b/i;
// Local OCR (claude-vision-ocr) returns every piece of text on screen, not only map labels: menu tabs, button prompts,
// the clock, captions, channel watermarks. Those sit at the same screen spot whatever the map shows, so learning them
// as places pins every fit to one point. A map label is 1-4 words of letters only, without HUD words.
const HUD=/\b(jason|lucia|brief|progress|legend|recenter|view|marker|destination|exit|waypoint|zoom|map)\b/i;
const placeLike=t=>{const s=t.trim();return /^[A-Za-z][A-Za-z' &.-]*[A-Za-z]$/.test(s)&&!/[.,]\s|[.,]$/.test(s)&&s.replace(/[^A-Za-z]/g,'').length>=3&&s.split(/\s+/).length<=4&&!HUD.test(s)};
const posterOf=t=>POSTER.find(l=>same(l.name,t));
const matchLabel=(t,learned)=>{const p=posterOf(t);if(p&&!p.wide)return p;
 const g=(p||placeLike(t))?learned.find(l=>same(l.name,p?p.name:t)):null;
 return g?{...g,name:p?p.name:g.name,wide:!!p,src:p?'game':g.src}:p||null};

// x = s*(px-mu)+mx, y = s*(py-mv)+my
// Weighted least squares: each anchor counts p.w (default 1; wide names WIDE_W). rms stays unweighted, in map units.
function fit(pairs){const n=pairs.length,w=p=>p.w??1,W=pairs.reduce((t,p)=>t+w(p),0),m=k=>pairs.reduce((t,p)=>t+w(p)*p[k],0)/W,mu=m('u'),mv=m('v'),mx=m('x'),my=m('y');
 if(pairs.reduce((t,p)=>t+(p.u-mu)**2+(p.v-mv)**2,0)<400)return null;
 const den=pairs.reduce((t,p)=>t+w(p)*((p.u-mu)**2+(p.v-mv)**2),0);
 const s=pairs.reduce((t,p)=>t+w(p)*((p.u-mu)*(p.x-mx)+(p.v-mv)*(p.y-my)),0)/den;if(!(s>0))return null;
 const f=(u,v)=>[s*(u-mu)+mx,s*(v-mv)+my],res=pairs.map(p=>{const q=f(p.u,p.v);return Math.hypot(q[0]-p.x,q[1]-p.y)});
 return {s,f,res,rms:Math.sqrt(res.reduce((t,r)=>t+r*r,0)/n)}}

// Gemini sometimes boxes a label in the wrong place, so one bad anchor must not drag the fit. Try every pair of
// anchors as a model, keep the one most other anchors agree with (within TOL map units), refit on those.
const TOL=6;
function robust(anchors){let best=null;
 for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++){const F=fit([anchors[i],anchors[j]]);if(!F)continue;
  const inl=anchors.filter(p=>{const q=F.f(p.u,p.v);return Math.hypot(q[0]-p.x,q[1]-p.y)<=TOL});
  if(inl.length>=2&&(!best||inl.length>best.length||(inl.length===best.length&&(fit(inl)?.rms??1e9)<(fit(best)?.rms??1e9))))best=inl}
 const F=best&&fit(best);return F?{F,inliers:best}:null}

// good: 3+ anchors agree, at least one from the poster or terrain, marker inside their spread. fair: 2+ agree, marker not far outside. poor: otherwise.
// reach = marker distance from the anchors' centre / their spread: > 1.5 means the point is extrapolated outside them.
// impossible (set by a reviewer/agent as result.unlocatable): the video has no usable in-game map at all.
function grade(n,F,reach,poster){if(n>=3&&F.rms<=4&&poster&&reach<=1.5)return 'good';if(n>=2&&F.rms<=6&&reach<=2.5)return 'fair';return 'poor'}

// Pure: turn a cached Gemini answer into a located record (and the fitted transform, for learning labels).
// truth: the reviewer-approved map point of the marker, if any. It joins the fit as an exact anchor.
// without: a name left out of the anchors (to learn where the in-game map prints it without using its poster spot).
function solveFull(r,learned=LEARNED,truth=null,without=null){
 const a=r.result,W=(a.frame_w||1000)/1000,H=(a.frame_h||1000)/1000;
 const anchors=[];for(const l of a.labels||[]){if(isCounty(l.text))continue;const m=matchLabel(l.text,learned);if(!m||m.name===without||anchors.some(x=>x.name===m.name))continue;const [v,u]=ctr(l.box_2d);anchors.push({name:m.name,src:m.src,u:u*W,v:v*H,x:m.x,y:m.y,w:m.wide?WIDE_W:1,wide:!!m.wide})}
 // terrain control points: a screen point (0-1000 [y,x] of the frame) matched by eye to a map point of our poster map
 // (coast corner, bridge end, junction). They come from the poster geometry, so they count like poster labels.
 for(const c of a.ctrl||[]){if(!Array.isArray(c.screen)||!Array.isArray(c.map))continue;anchors.push({name:'⌖'+(c.name||'terrain'),src:'terrain',u:c.screen[1]*W,v:c.screen[0]*H,x:c.map[0],y:c.map[1]})}
 if(truth&&a.marker){const [v,u]=ctr(a.marker);anchors.push({name:'(검토한 위치)',src:'reviewed',u:u*W,v:v*H,x:truth[0],y:truth[1]})}
 const R=a.map_visible&&anchors.length>=2?robust(anchors):null,F=R?.F;
 let point=null,reach=Infinity;
 if(F){const [mv,mu]=ctr(a.marker);point=F.f(mu*W,mv*H).map(v=>+v.toFixed(1));
  // how far the marker lies from the anchors, relative to their spread (extrapolation is less reliable)
  const cx=R.inliers.reduce((t,p)=>t+p.x,0)/R.inliers.length,cy=R.inliers.reduce((t,p)=>t+p.y,0)/R.inliers.length;
  const spread=Math.max(...R.inliers.map(p=>Math.hypot(p.x-cx,p.y-cy)));reach=Math.hypot(point[0]-cx,point[1]-cy)/Math.max(spread,1)}
 const inside=!!point&&point[0]>=X_RANGE[0]&&point[0]<=X_RANGE[1]&&point[1]>=Y_RANGE[0]&&point[1]<=Y_RANGE[1];
 const quality=F&&inside?grade(R.inliers.length,F,reach,R.inliers.some(p=>p.src==='poster'||p.src==='game'||p.src==='terrain')):'poor';
 const rec={point:inside?point:null,quality,rms:F?+F.rms.toFixed(1):null,reach:isFinite(reach)?+reach.toFixed(2):null,
  anchors:anchors.map(x=>({name:x.name,src:x.src,...(x.wide?{wide:true}:{}),used:!!R?.inliers.includes(x)})),
  labels:(a.labels||[]).map(l=>l.text),marker_kind:a.marker_kind||'',frame:[a.frame_w||null,a.frame_h||null],
  clip_s:r.clip,model:r.model||LOCATE_MODEL,located_at:r.located_at||null};
 if(a.unlocatable){rec.quality='impossible';rec.point=null;rec.reason=String(a.unlocatable).slice(0,200);return {rec,F:null,W,H}}
 return {rec,F,W,H}}
export const solve=(r,learned,truth)=>solveFull(r,learned,truth).rec;

// Learn labels the poster lacks, and the in-game spot of wide poster names: project every such label of each good/fair frame, and of each frame whose
// marker a reviewer placed (that point joins the fit), onto the map; keep names seen in 2+ videos whose projections
// agree within AGREE units, at their mean. More approvals -> more frames with a known point -> more labels.
const AGREE=8,SCREEN_FIXED=15;
// A label cut off by the frame edge ("BAY" of WATSON BAY, "CORS" of CORSAIR KEY, "CTOWN" of CROSSTOWN) is not a
// place of its own, and its box centre is not the label's centre: never learn a piece of a poster name.
const letters=t=>t.toUpperCase().replace(/[^A-Z]/g,'');
const isFragment=t=>{const T=letters(t);return POSTER.some(p=>{const P=letters(p.name);return P!==T&&P.includes(T)})};
export function learnLabels(cached,learned){
 const seen=[];
 for(const {id,r,truth} of cached){const {rec,F,W,H}=solveFull(r,learned,truth);const usesTruth=rec.anchors.some(x=>x.src==='reviewed'&&x.used);
  if(!F||(rec.quality==='poor'&&!usesTruth))continue;
  for(const l of r.result.labels||[]){if(isCounty(l.text)||NOT_A_PLACE.test(l.text.trim()))continue;
   const p=posterOf(l.text);let G=F;
   if(p){if(!p.wide)continue;// a wide poster name: fit the frame without it, so its poster spot cannot pull its own estimate
    const S=solveFull(r,learned,truth,p.name);if(!S.F||(S.rec.quality==='poor'&&!S.rec.anchors.some(x=>x.src==='reviewed'&&x.used)))continue;G=S.F}
   else if(!placeLike(l.text)||isFragment(l.text))continue;
   const [v,u]=ctr(l.box_2d),[x,y]=G.f(u*W,v*H);seen.push({name:p?p.name:l.text.trim().toUpperCase(),id,x,y,su:u,sv:v,reviewed:usesTruth})}}
 const groups=[];for(const s of seen){const g=groups.find(g=>same(g.name,s.name));if(g)g.items.push(s);else groups.push({name:s.name,items:[s]})}
 const out=[];
 for(const g of groups){let best=[];for(const c of g.items){const near=g.items.filter(o=>Math.hypot(o.x-c.x,o.y-c.y)<=AGREE);
   const ids=new Set(near.map(o=>o.id));if(ids.size>best.length)best=[...ids].map(id=>near.find(o=>o.id===id))}
  if(best.length<2)continue;
  // same screen spot in every video (within SCREEN_FIXED of 1000) = an overlay (watermark, caption), not a map label
  const su=best.map(o=>o.su),sv=best.map(o=>o.sv);if(Math.max(...su)-Math.min(...su)<SCREEN_FIXED&&Math.max(...sv)-Math.min(...sv)<SCREEN_FIXED)continue;
  const mx=best.reduce((t,o)=>t+o.x,0)/best.length,my=best.reduce((t,o)=>t+o.y,0)/best.length;
  out.push({name:g.name,x:+mx.toFixed(1),y:+my.toFixed(1),n:best.length,spread:+Math.max(...best.map(o=>Math.hypot(o.x-mx,o.y-my))).toFixed(1),refs:best.map(o=>o.id),reviewed:best.filter(o=>o.reviewed).length})}
 return out.sort((a,b)=>a.name.localeCompare(b.name))}

// Ask Gemini (or read the cache) for one queue item. Returns null when the video has no map scene.
export async function locate(item,{offline=false}={}){
 const s=item.analysis?.map_scene_s;if(s==null)return null;
 fs.mkdirSync(OUT,{recursive:true});const f=path.join(OUT,item.id+'.json');let r;
 if(fs.existsSync(f))r=JSON.parse(fs.readFileSync(f,'utf8'));
 else if(offline)return null;
 else{const start=Math.max(0,s-3),end=Math.min(item.duration_s,s+4);
  const j=await gemini(LOCATE_MODEL,{contents:[{parts:[{fileData:{fileUri:`https://www.youtube.com/watch?v=${item.id}`},videoMetadata:{startOffset:start+'s',endOffset:end+'s',fps:4}},{text:PROMPT}]}],
   generationConfig:{responseMimeType:'application/json',responseSchema:SCHEMA,temperature:0,mediaResolution:RES}});
  r={clip:[start,end],model:LOCATE_MODEL,located_at:new Date().toISOString().slice(0,10),
   result:JSON.parse(j.candidates[0].content.parts.map(p=>p.text||'').join('')),usage:j.usageMetadata};
  fs.writeFileSync(f,JSON.stringify(r,null,1))}
 return solve(r)}

// ---------- CLI ----------
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const args=process.argv.slice(2),all=args.includes('--all'),conc=+(args.find(a=>a.startsWith('--conc='))||'--conc=3').slice(7),offline=args.includes('--offline');   // --offline: cache only, no API
 const queue=JSON.parse(fs.readFileSync(QUEUE,'utf8'));
 const todo=all?queue.items.filter(x=>x.analysis?.map_scene_s!=null):args.filter(a=>!a.startsWith('--')).map(id=>queue.items.find(x=>x.id===id)).filter(Boolean);
 let i=0,stop=false;const out=new Map();
 await Promise.all(Array.from({length:conc},async()=>{while(!stop&&i<todo.length){const x=todo[i++];
  try{const L=await locate(x,{offline});if(!L)continue;out.set(x.id,L);if(!offline)console.log(x.id.padEnd(12),x.topic.padEnd(24),L.quality.padEnd(5),'rms',String(L.rms).padEnd(5),'pt',L.point?.join(',')||'-',L.anchors.map(a=>(a.used?'':'x')+a.name).join('|'),'reach',L.reach)}
  catch(e){if(e.daily)stop=true;console.log(x.id,'FAILED',String(e.message).split('\n')[0])}}}));
 if(all){// re-read the queue so review decisions made meanwhile are kept; touch only item.located
  // bootstrap: learn non-poster labels from good frames, re-solve everything from the cache, until stable
  const truthOf=x=>x.review?.status==='approved'&&Array.isArray(x.review.point)?x.review.point:null;
  const cached=todo.map(x=>({id:x.id,truth:truthOf(x),f:path.join(OUT,x.id+'.json')})).filter(c=>fs.existsSync(c.f)).map(c=>({...c,r:JSON.parse(fs.readFileSync(c.f,'utf8'))}));
  let learned=[];for(let round=1;round<=5;round++){const next=learnLabels(cached,learned);const key=l=>l.map(x=>x.name+x.x+x.y).join();
   const stable=key(next)===key(learned);learned=next;if(!offline)console.log(`round ${round}: ${learned.length} learned labels`);if(stable)break}
  LEARNED=learned.map(l=>({...l,src:'learned'}));
  fs.writeFileSync(LEARNED_FILE,JSON.stringify({version:1,updated:new Date().toISOString().slice(0,10),
   note:'In-game map labels missing from the poster, positioned by locate.mjs from 2+ videos (well located by AI, or placed by a reviewer). AI-derived: anchors for estimates and hints in the review tool, not site data.',labels:learned},null,1)+'\n');
  for(const c of cached)out.set(c.id,solve(c.r,LEARNED));   // the estimate itself never uses the reviewer's point
  const q=JSON.parse(fs.readFileSync(QUEUE,'utf8'));for(const x of q.items)if(out.has(x.id))x.located=out.get(x.id);
  fs.writeFileSync(QUEUE+'.tmp',JSON.stringify(q,null,1)+'\n');fs.renameSync(QUEUE+'.tmp',QUEUE);
  const c=k=>[...out.values()].filter(L=>L.quality===k).length;
  console.log(`${path.basename(QUEUE)}: ${learned.length} learned labels, located ${out.size}/${todo.length} (good ${c('good')}, fair ${c('fair')}, poor ${c('poor')})`)}
}
