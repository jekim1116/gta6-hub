// Place-name labels for MapLibre and the Canvas fallback (backlog 1-6, display part).
// Districts come from data/labels.json rows [NAME,x,y,isMain,minzoom?]. A label shows only at zoom >= minzoom (default 0);
// when two overlap on screen the more important one stays: main first, then lower minzoom, then file order.
// Landmarks are 'places' locations of LANDMARK_KINDS, shown from LANDMARK_MINZOOM, colliding with each other and with pins.
// There is no glyph server (offline, no map fonts), so MapLibre cannot draw text-field symbols. District names therefore
// stay DOM markers (few, styled by CSS), and landmark names are text drawn into images for a symbol layer, which gives
// MapLibre's own collision handling. Text follows the Naver reference: grey #666 with a white halo.
import {toLL} from './coords.js';
export const LANDMARK_KINDS={leisure:1,civic:2,building:3,bridge:4};// value = placement priority, lower is placed first
export const LANDMARK_MINZOOM=6.5;
const TEXT={l:{fill:'#666666',halo:'#ffffff'},d:{fill:'#c9d6cacc',halo:'#102a36'}};
// ai: a name learned from in-game maps in guide videos (data/labels-learned.json), not on the poster: drawn apart as a guess.
// kind (6th column, optional): county city area island water poi, as the poster letters them. Water names are drawn in
// italics and single sites (poi) smaller, so the map reads in the same hierarchy as the poster.
export const LABEL_KINDS=['county','city','area','island','water','poi'];
export const parseLabels=(raw,{ai=false}={})=>(Array.isArray(raw)?raw:[]).filter(a=>Array.isArray(a)&&typeof a[0]==='string'&&Number.isFinite(a[1])&&Number.isFinite(a[2])).map(([name,x,y,main,minzoom,kind],i)=>({name,x,y,main:!!main,minzoom:Number(minzoom)||0,kind:LABEL_KINDS.includes(kind)?kind:'',i,ai}));
export const landmarksFrom=rows=>rows.filter(r=>r.group==='places'&&LANDMARK_KINDS[r.kind]&&r.name).map(r=>({name:r.name,x:r.x,y:r.y,rank:LANDMARK_KINDS[r.kind]}));
const byPriority=(a,b)=>(b.main-a.main)||(a.minzoom-b.minzoom)||(a.i-b.i);
export function installLabels(map,{districts,landmarks,light,aiTitle='',shields=[]}){
 districts=districts.map((l,i)=>({...l,i,aiTitle}));// one order over poster + learned names: poster rows come first and win overlaps
 if(map.isCanvasFallback){for(const l of districts)map.addLabel(l.name,l.x,l.y,l.main,l.minzoom,0,l.kind);for(const l of landmarks)map.addLabel(l.name,l.x,l.y,false,LANDMARK_MINZOOM,l.rank);for(const r of shields)map.addShield(shieldCanvas(r.type,r.num),r.x,r.y,SHIELD_MINZOOM);return}
 domDistricts(map,districts);landmarkLayer(map,landmarks,light);shieldLayer(map,shields)}
function domDistricts(map,list){
 const items=list.map(l=>{const el=document.createElement('div');el.className='district-label'+(l.main?' main':'')+(l.ai?' ai':'')+(l.kind?' k-'+l.kind:'');el.textContent=l.name;if(l.ai&&l.aiTitle)el.title=l.aiTitle;el.dataset.minzoom=l.minzoom;const ll=toLL(l.x,l.y);new maplibregl.Marker({element:el}).setLngLat(ll).addTo(map);return{...l,ll,el,w:0,h:0}}).sort(byPriority);
 let frame=0;const place=()=>{frame=0;const z=map.getZoom(),boxes=[];for(const it of items){let show=z>=it.minzoom;if(show){if(!it.w){it.w=it.el.offsetWidth;it.h=it.el.offsetHeight}const p=map.project(it.ll),b=[p.x-it.w/2-4,p.y-it.h/2-2,p.x+it.w/2+4,p.y+it.h/2+2];show=!boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);if(show)boxes.push(b)}it.el.classList.toggle('label-off',!show)}};
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(place)};map.on('zoom',schedule);place();document.fonts?.ready.then(()=>{for(const it of items)it.w=0;schedule()})}
const imageExpr=light=>['concat',light?'lm-l-':'lm-d-',['to-string',['get','i']]];
function textImage(text,{fill,halo}){const s=2,font=`500 ${12*s}px "Noto Sans KR","DM Sans",sans-serif`,c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});c.font=font;const w=Math.ceil(c.measureText(text).width)+8*s,h=18*s;c.canvas.width=w;c.canvas.height=h;c.font=font;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=3*s;c.strokeStyle=halo;c.strokeText(text,w/2,h/2);c.fillStyle=fill;c.fillText(text,w/2,h/2);return c.getImageData(0,0,w,h)}
function landmarkLayer(map,list,light){
 map.on('styleimagemissing',e=>{const m=/^lm-([ld])-(\d+)$/.exec(e.id);if(!m||map.hasImage(e.id)||!list[+m[2]])return;map.addImage(e.id,textImage(list[+m[2]].name,TEXT[m[1]]),{pixelRatio:2})});
 map.addSource('landmarks',{type:'geojson',data:{type:'FeatureCollection',features:list.map((l,i)=>({type:'Feature',properties:{i,rank:l.rank},geometry:{type:'Point',coordinates:toLL(l.x,l.y)}}))}});
 // Below the pin layers: pins are placed first, so a landmark name never hides a pin.
 map.addLayer({id:'landmark-labels',type:'symbol',source:'landmarks',minzoom:LANDMARK_MINZOOM,layout:{'icon-image':imageExpr(light),'symbol-sort-key':['get','rank'],'icon-anchor':'center','icon-offset':[0,0],'icon-padding':2}},map.getLayer('clusters')?'clusters':undefined)}
export function setLabelTheme(map,light){if(map&&!map.isCanvasFallback&&map.getLayer?.('landmark-labels'))map.setLayoutProperty('landmark-labels','icon-image',imageExpr(light))}
// When landmark pins can be on the map (the 'places' group is shown), names move below the point so the pin keeps its spot.
export function setLandmarkPins(map,on){if(!map)return;if(map.isCanvasFallback){map.setLandmarkOffset(on?24:0);return}if(!map.getLayer?.('landmark-labels')||map.landmarkPins===on)return;map.landmarkPins=on;map.setLayoutProperty('landmark-labels','icon-anchor',on?'top':'center');map.setLayoutProperty('landmark-labels','icon-offset',on?[0,24]:[0,0])}

// Route shields (data/shields.json rows [type, number, x, y]) in the poster's legend shapes: interstate (blue with a red
// band), U.S. route (white shield), state route (white square), county route (blue pentagon, yellow rim), toll (state
// square under a yellow TOLL band). Drawn as images, so MapLibre places them with its own collision handling.
export const SHIELD_MINZOOM=3;
export const SHIELD_TYPES=['interstate','us','state','county','toll'];
export const parseShields=raw=>(Array.isArray(raw)?raw:[]).filter(a=>Array.isArray(a)&&SHIELD_TYPES.includes(a[0])&&typeof a[1]==='string'&&Number.isFinite(a[2])&&Number.isFinite(a[3])).map(([type,num,x,y])=>({type,num,x,y}));
export function shieldCanvas(type,num,s=2){
 const h=22*s,w=Math.max(22,10+7*num.length)*s,c=document.createElement('canvas');c.width=w+2*s;c.height=h+2*s;const g=c.getContext('2d');g.translate(s,s);g.lineJoin='round';
 const path=()=>{g.beginPath();if(type==='us'){g.moveTo(0,2*s);g.quadraticCurveTo(w/4,5*s,w/2,0);g.quadraticCurveTo(3*w/4,5*s,w,2*s);g.lineTo(w,h*.55);g.quadraticCurveTo(w,h*.85,w/2,h);g.quadraticCurveTo(0,h*.85,0,h*.55);g.closePath()}
  else if(type==='interstate'){g.moveTo(0,0);g.quadraticCurveTo(w/2,4*s,w,0);g.lineTo(w,h*.55);g.quadraticCurveTo(w,h*.85,w/2,h);g.quadraticCurveTo(0,h*.85,0,h*.55);g.closePath()}
  else if(type==='county'){g.moveTo(w/2,0);g.lineTo(w,h*.3);g.lineTo(w*.85,h);g.lineTo(w*.15,h);g.lineTo(0,h*.3);g.closePath()}
  else g.rect(0,0,w,h)};
 const fill={interstate:'#3d5fae',us:'#ffffff',state:'#ffffff',county:'#21508f',toll:'#ffffff'}[type],ink={interstate:'#ffffff',us:'#1a1a1a',state:'#1a1a1a',county:'#f2b31b',toll:'#1a1a1a'}[type];
 path();g.fillStyle=fill;g.fill();
 if(type==='interstate'){g.save();g.clip();g.fillStyle='#d9435a';g.fillRect(0,0,w,h*.27);g.restore()}
 if(type==='toll'){g.fillStyle='#f6c12b';g.fillRect(0,0,w,h*.3)}
 path();g.lineWidth=1.4*s;g.strokeStyle=type==='county'?'#f2b31b':type==='interstate'?'#ffffff':'#1a1a1a';g.stroke();
 g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.font=`700 ${(num.length>2?10:12)*s}px "DM Sans","Noto Sans KR",sans-serif`;
 const ty=type==='interstate'||type==='toll'?h*.64:type==='county'?h*.58:h*.52;g.fillText(num,w/2,ty);return c}
function shieldLayer(map,list){
 if(!list.length)return;
 map.on('styleimagemissing',e=>{const m=/^shield-(\d+)$/.exec(e.id);if(!m||map.hasImage(e.id)||!list[+m[1]])return;const r=list[+m[1]],c=shieldCanvas(r.type,r.num);map.addImage(e.id,c.getContext('2d').getImageData(0,0,c.width,c.height),{pixelRatio:2})});
 map.addSource('shields',{type:'geojson',data:{type:'FeatureCollection',features:list.map((r,i)=>({type:'Feature',properties:{i},geometry:{type:'Point',coordinates:toLL(r.x,r.y)}}))}});
 map.addLayer({id:'route-shields',type:'symbol',source:'shields',minzoom:SHIELD_MINZOOM,layout:{'icon-image':['concat','shield-',['to-string',['get','i']]],'icon-padding':4}},map.getLayer('landmark-labels')?'landmark-labels':map.getLayer('clusters')?'clusters':undefined)}
