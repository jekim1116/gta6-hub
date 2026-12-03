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
export const parseLabels=raw=>(Array.isArray(raw)?raw:[]).filter(a=>Array.isArray(a)&&typeof a[0]==='string'&&Number.isFinite(a[1])&&Number.isFinite(a[2])).map(([name,x,y,main,minzoom],i)=>({name,x,y,main:!!main,minzoom:Number(minzoom)||0,i}));
export const landmarksFrom=rows=>rows.filter(r=>r.group==='places'&&LANDMARK_KINDS[r.kind]&&r.name).map(r=>({name:r.name,x:r.x,y:r.y,rank:LANDMARK_KINDS[r.kind]}));
const byPriority=(a,b)=>(b.main-a.main)||(a.minzoom-b.minzoom)||(a.i-b.i);
export function installLabels(map,{districts,landmarks,light}){
 if(map.isCanvasFallback){for(const l of districts)map.addLabel(l.name,l.x,l.y,l.main,l.minzoom);for(const l of landmarks)map.addLabel(l.name,l.x,l.y,false,LANDMARK_MINZOOM,l.rank);return}
 domDistricts(map,districts);landmarkLayer(map,landmarks,light)}
function domDistricts(map,list){
 const items=list.map(l=>{const el=document.createElement('div');el.className='district-label'+(l.main?' main':'');el.textContent=l.name;el.dataset.minzoom=l.minzoom;const ll=toLL(l.x,l.y);new maplibregl.Marker({element:el}).setLngLat(ll).addTo(map);return{...l,ll,el,w:0,h:0}}).sort(byPriority);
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
