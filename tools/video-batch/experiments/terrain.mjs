// Experiment 2026-12-03 (not used by the pipeline): see aidlc-docs/construction/video-batch/review-tool.md, terrain matching.
// Experiment: Gemini compares the video's in-game map with a crop of OUR map (our own rendering) and points at the
// same spot on our crop. No frames are captured or stored. Usage: node terrain.mjs '[[id,crop,cx,cy,h],...]'
import fs from 'node:fs';import {gemini} from '../lib.mjs';
const SP=process.env.TERRAIN_DIR||'.cache/terrain';fs.mkdirSync(SP+'/terrain',{recursive:true});
const Q=new Map(JSON.parse(fs.readFileSync(new URL('../review-queue.json',import.meta.url),'utf8')).items.map(x=>[x.id,x]));
const MODEL=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
const B={type:'ARRAY',items:{type:'INTEGER'}};
const schema={type:'OBJECT',properties:{found:{type:'BOOLEAN'},video_marker_desc:{type:'STRING',description:'where the marker is relative to coastlines, roads, parks, water in the video map'},
 match_reasoning:{type:'STRING',description:'which shapes (coastline, bay, island, highway, park) you matched between the two maps'},
 box_2d:{...B,description:'[ymin,xmin,ymax,xmax] 0-1000 of the same spot in the reference image'}},required:['found','video_marker_desc','match_reasoning','box_2d']};
const PROMPT=`The video clip shows the in-game pause map of GTA VI with a destination marker (waypoint) the video is about.
The image is a reference map of the SAME world drawn in a different style: north is up, land is light grey, parks green, water blue, highways orange, and some district names are printed. The in-game map may be zoomed differently.
Match the shapes (coastlines, bays, islands, rivers, highways, parks, airport runways) between the video's map and the reference image, then give box_2d [ymin, xmin, ymax, xmax] (0-1000) of a small box around the point in the reference image where the video's marker is. If the marker area is not inside the reference image, set found=false.`;
const out=[];
for(const [id,crop,cx,cy,h] of JSON.parse(process.argv[2])){const x=Q.get(id),s=x.analysis.map_scene_s;
 const f=`${SP}/terrain/${MODEL}-${id}-${crop}.json`;let r;
 if(fs.existsSync(f))r=JSON.parse(fs.readFileSync(f,'utf8'));
 else{const j=await gemini(MODEL,{contents:[{parts:[{fileData:{fileUri:`https://www.youtube.com/watch?v=${id}`},videoMetadata:{startOffset:Math.max(0,s-3)+'s',endOffset:Math.min(x.duration_s,s+4)+'s'}},
   {inlineData:{mimeType:'image/png',data:fs.readFileSync(`${SP}/terrain/${crop}.png`).toString('base64')}},{text:PROMPT}]}],
   generationConfig:{responseMimeType:'application/json',responseSchema:schema,temperature:0,mediaResolution:'MEDIA_RESOLUTION_HIGH'}});
  r=JSON.parse(j.candidates[0].content.parts.map(p=>p.text||'').join(''));r.usage=j.usageMetadata.promptTokenCount;fs.writeFileSync(f,JSON.stringify(r,null,1))}
 const b=r.box_2d,py=(b[0]+b[2])/2,px=(b[1]+b[3])/2,pt=[cx+(px-500)*h/500,cy+(py-500)*h/500].map(v=>+v.toFixed(1));
 console.log(id,x.topic,crop,r.found,'pt',pt.join(','),'|',r.match_reasoning.slice(0,160))}
