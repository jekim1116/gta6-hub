// Experiment: locate the marker of a video's map scene on our map, without capturing frames.
// Gemini watches only the seconds around the map scene and returns, in normalised frame coordinates (0-1000),
// the destination marker and every place-name label it can read on the in-game map. Labels that match poster
// names (gazetteer) are anchors; a per-axis linear fit (the pause map is north-up) maps frame -> map units.
// No image is stored. Output: .cache/locate/<model>/<id>.json and a summary on stdout.
//
// Usage: GEMINI_MODEL=... node tools/video-batch/locate.mjs id1 id2 ...
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {gemini} from './lib.mjs';import {words,near1} from './gazetteer.mjs';

const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..');
const MODEL=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
const RES=process.env.MEDIA_RES||'',MODE=process.env.LOCATE_MODE||'point';// box: ask for box_2d (Gemini's trained detection format) and use the centre
// e.g. MEDIA_RESOLUTION_HIGH
const OUT=path.join(HERE,'.cache/locate',MODEL+(RES?'-'+RES.toLowerCase():'')+(MODE==='box'?'-box':''));fs.mkdirSync(OUT,{recursive:true});
const queue=new Map(JSON.parse(fs.readFileSync(path.join(HERE,'review-queue.json'),'utf8')).items.map(x=>[x.id,x]));
const labels=JSON.parse(fs.readFileSync(path.join(ROOT,'units/map-data/data/labels.json'),'utf8')).map(r=>({name:r[0],x:r[1],y:r[2]}));

const P={type:'ARRAY',items:{type:'INTEGER'},description:'[y, x] normalised 0-1000 in the video frame'};
const schema={type:'OBJECT',properties:{
 map_visible:{type:'BOOLEAN'},t:{type:'NUMBER',description:'second (from clip start) of the frame used'},
 marker:{...P,description:'[y, x] of the destination marker / waypoint / highlighted spot the video points at'},
 marker_kind:{type:'STRING',description:'what the marker looks like (waypoint pin, blip icon, circle, cursor)'},
 labels:{type:'ARRAY',items:{type:'OBJECT',properties:{text:{type:'STRING'},point:P},required:['text','point']},
  description:'every place-name text printed on the in-game map in that same frame (districts, islands, areas), with the centre of the text'}},
 required:['map_visible','t','marker','marker_kind','labels']};
const PROMPT_POINT=`This clip comes from a GTA VI guide video and shows the in-game pause map. Pick the single frame where the destination marker (waypoint, pin, or highlighted blip the video is about) is clearest. In that frame give the marker position and the position of every place-name label printed on the map (district or area names such as "PORT GELLHORN", "VICE CITY"). Positions are [y, x] normalised to 0-1000 of the full video frame. Only report text you can actually read.`;
const PROMPT_BOX=`This clip comes from a GTA VI guide video and shows the in-game pause map. Pick the single frame where the destination marker (waypoint, pin, or highlighted blip the video is about) is clearest. Detect the marker and every place-name label printed on the map in that frame. Give each as box_2d [ymin, xmin, ymax, xmax] normalised to 0-1000 of the full video frame, and report frame_w and frame_h, the pixel size of the video frame. Only report text you can actually read.`;
const B={type:'ARRAY',items:{type:'INTEGER'},description:'box_2d [ymin, xmin, ymax, xmax] 0-1000'};
const schemaBox={type:'OBJECT',properties:{map_visible:{type:'BOOLEAN'},t:{type:'NUMBER'},frame_w:{type:'INTEGER'},frame_h:{type:'INTEGER'},marker:B,marker_kind:{type:'STRING'},labels:{type:'ARRAY',items:{type:'OBJECT',properties:{text:{type:'STRING'},box_2d:B},required:['text','box_2d']}}},required:['map_visible','t','frame_w','frame_h','marker','marker_kind','labels']};
const PROMPT=MODE==='box'?PROMPT_BOX:PROMPT_POINT,SCHEMA=MODE==='box'?schemaBox:schema;
const ctr=b=>[(b[0]+b[2])/2,(b[1]+b[3])/2];

const match=t=>{const w=words(t);return labels.find(l=>{const n=words(l.name);return n.length===w.length&&n.every((x,i)=>near1(x,w[i]))})};
// Similarity fit (north-up, one scale for both axes) in frame pixels: x = s*(px-mu)+mx, y = s*(py-mv)+my.
// Needs the frame aspect: box mode asks for frame_w/frame_h; without it the frame is taken as square (old point runs).
function fit(pairs){const n=pairs.length,m=k=>pairs.reduce((t,p)=>t+p[k],0)/n,mu=m('u'),mv=m('v'),mx=m('x'),my=m('y');
 const den=pairs.reduce((t,p)=>t+(p.u-mu)**2+(p.v-mv)**2,0);if(den<400)return null;
 const s=pairs.reduce((t,p)=>t+(p.u-mu)*(p.x-mx)+(p.v-mv)*(p.y-my),0)/den;if(s<=0)return null;
 const f=(u,v)=>[s*(u-mu)+mx,s*(v-mv)+my],res=pairs.map(p=>{const q=f(p.u,p.v);return Math.hypot(q[0]-p.x,q[1]-p.y)});
 return {s,f,res,rms:Math.sqrt(res.reduce((t,r)=>t+r*r,0)/n)}}

for(const id of process.argv.slice(2)){
 const item=queue.get(id);if(!item){console.log(id,'not in queue');continue}
 const s=item.analysis.map_scene_s;if(s==null){console.log(id,'no map scene');continue}
 const f=path.join(OUT,id+'.json');let r;
 if(fs.existsSync(f))r=JSON.parse(fs.readFileSync(f,'utf8'));
 else{const start=Math.max(0,s-3),end=Math.min(item.duration_s,s+4);
  const j=await gemini(MODEL,{contents:[{parts:[{fileData:{fileUri:`https://www.youtube.com/watch?v=${id}`},videoMetadata:{startOffset:start+'s',endOffset:end+'s',fps:4}},{text:PROMPT}]}],
   generationConfig:{responseMimeType:'application/json',responseSchema:SCHEMA,temperature:0,...(RES?{mediaResolution:RES}:{})}});
  r={clip:[start,end],result:JSON.parse(j.candidates[0].content.parts.map(p=>p.text||'').join('')),usage:j.usageMetadata};fs.writeFileSync(f,JSON.stringify(r,null,1))}
 const a=r.result,W=(a.frame_w||1000)/1000,H=(a.frame_h||1000)/1000;if(MODE==='box'){a.marker=ctr(a.marker);a.labels=a.labels.map(l=>({text:l.text,point:ctr(l.box_2d)}))}
 const anchors=a.labels.map(l=>({l,m:match(l.text)})).filter(x=>x.m).map(x=>({name:x.m.name,u:x.l.point[1]*W,v:x.l.point[0]*H,x:x.m.x,y:x.m.y}));
 const F=a.map_visible&&anchors.length>=2?fit(anchors):null;
 const at=F?F.f(a.marker[1]*W,a.marker[0]*H):null;
 const out={id,topic:item.topic,area:item.analysis.area,labels:a.labels.map(l=>l.text),anchors:anchors.map(x=>x.name),rms:F?+F.rms.toFixed(1):null,
  frame:[a.frame_w||null,a.frame_h||null],scale:F?+F.s.toFixed(4):null,res:F?F.res.map(r=>+r.toFixed(1)):null,point:at?at.map(v=>+v.toFixed(1)):null,marker_kind:a.marker_kind};
 fs.writeFileSync(path.join(OUT,id+'.located.json'),JSON.stringify(out,null,1));
 console.log(JSON.stringify(out));
}
