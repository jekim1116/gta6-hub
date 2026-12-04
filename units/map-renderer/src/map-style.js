import {palette} from './palette.js';
// MapLibre style for the base map, and live theme switching (also used by the Canvas fallback).
const KINDS=['highway','main','street','minor'];
// Kinds: data/roads.json holds highway and main, data/streets.json holds street (poster pipeline). 'minor' is kept
// for older data.
// Road width in px per zoom stop: [zoom, highway, main, street, minor]. Roads widen quickly when zooming in,
// as on mainstream web maps. CASING is the total outline (both sides) added under each road.
// The poster pipeline draws every lane of a highway as its own line (as printed), so a highway lane is only a little
// wider than a street: at a zoom where the lanes draw apart they must read as lanes, not as one orange band.
export const ROAD_WIDTH=[[1,.8,.5,.3,.3],[3,1.6,1.2,.7,.7],[4,2.4,2,1.6,1.6],[5,3.8,3.4,3,3],[6,5.5,5,4.5,4.5],[7,8.5,7.8,7,7],[8,12.5,11,10,10],[10,19,17,15,15]];
export const CASING=[[1,.4],[4,1],[5,1.6],[7,2],[10,3]];
// Small roads fade in as you zoom, so the overview shows only the main network: [zoom, street, minor].
export const MINOR_FADE=[[2.2,0,0],[3,1,1]];
const lerp=(stops,z,col)=>{if(z<=stops[0][0])return stops[0][col];for(let i=1;i<stops.length;i++){const[a,b]=[stops[i-1],stops[i]];if(z<=b[0])return a[col]+(b[col]-a[col])*(z-a[0])/(b[0]-a[0])}return stops.at(-1)[col]};
// Plain-number versions for the Canvas renderer.
export const roadWidthAt=(kind,z)=>lerp(ROAD_WIDTH,z,1+Math.max(0,KINDS.indexOf(kind)));
export const casingWidthAt=(kind,z)=>roadWidthAt(kind,z)+lerp(CASING,z,1);
export const roadFadeAt=(kind,z)=>kind==='street'?lerp(MINOR_FADE,z,1):kind==='highway'||kind==='main'?1:lerp(MINOR_FADE,z,2);
const byKind=(hw,main,street,minor)=>['match',['get','kind'],'highway',hw,'main',main,'street',street,minor];
// Surface layers drawn under the land (water tones) and over it, in draw order. The Canvas fallback uses the same lists.
export const UNDER_LAND=['shallow','shore'];
export const OVER_LAND=['park','forest','wetland','grass','urban','sand','paved','building'];
const surfaceColor=p=>['match',['get','layer'],...[...UNDER_LAND,...OVER_LAND].flatMap(l=>[l,p[l]]),p.land];
const surfaceOrder=['match',['get','layer'],...OVER_LAND.flatMap((l,i)=>[l,i]),0];
const isUnder=['match',['get','layer'],UNDER_LAND,true,false];
const roadColor=p=>byKind(p.highway,p.main,p.road,p.road);
const casingColor=p=>byKind(p.highwayCasing,p.mainCasing,p.casing,p.casing);
const roadOpacity=p=>['interpolate',['linear'],['zoom'],...MINOR_FADE.flatMap(([z,s,m])=>[z,byKind(1,1,s*p.minorOpacity,m*p.minorOpacity)])];
const roadWidth=['interpolate',['exponential',1.3],['zoom'],...ROAD_WIDTH.flatMap(([z,...w])=>[z,byKind(...w)])];
const casingWidth=['interpolate',['exponential',1.3],['zoom'],...ROAD_WIDTH.flatMap(([z,...w])=>{const c=lerp(CASING,z,1);return[z,byKind(...w.map(v=>v+c))]})];
const sortKey=byKind(4,3,2,1);
// tools/build.py stamps a hash of the map files on <html data-map-v>; the URLs carry it, so they can be cached for a
// long time and a rebuilt map still shows at once (a new hash is a new URL). Unbuilt pages keep the placeholder: no version.
const mapV=()=>{const v=globalThis.document?.documentElement.dataset.mapV;return v&&!v.startsWith('%')?`?v=${v}`:''};
export const dataUrl=f=>new URL(`data/${f}.json${mapV()}`,location.href).href;
// The style's GeoJSON sources. With deferStreets the streets source starts empty: streets are transparent on the first
// screen (below MINOR_FADE's first zoom), and leaving them out makes the map's first load about a third less work.
// The caller then fills it with map.getSource('streets').setData(dataUrl('streets')).
export function mapStyle(light,{deferStreets=false}={}){const p=palette[light?'light':'dark'];const src=f=>({type:'geojson',data:dataUrl(f)});return{version:8,sources:{land:src('land'),surface:src('surface'),roads:src('roads'),streets:deferStreets?{type:'geojson',data:{type:'FeatureCollection',features:[]}}:src('streets'),rails:src('rails')},layers:[
 {id:'ocean',type:'background',paint:{'background-color':p.ocean}},
 // Water tones (shallow shelf, then the pale shore band, lakes and rivers) run under the land, so they are drawn below it.
 {id:'shallow',type:'fill',source:'surface',filter:['==',['get','layer'],'shallow'],paint:{'fill-color':p.shallow}},
 {id:'shore',type:'fill',source:'surface',filter:['==',['get','layer'],'shore'],paint:{'fill-color':p.shore}},
 {id:'land',type:'fill',source:'land',paint:{'fill-color':p.land}},
 {id:'coast',type:'line',source:'land',paint:{'line-color':p.coast,'line-opacity':p.coastOpacity,'line-width':['interpolate',['linear'],['zoom'],1,.3,8,1]}},
 // Green tones (forest, wetland, grass) lie on top of park, so the sort key keeps OVER_LAND's order.
 {id:'surface',type:'fill',source:'surface',filter:['!',isUnder],layout:{'fill-sort-key':surfaceOrder},paint:{'fill-color':surfaceColor(p),'fill-opacity':light?1:.9}},
 {id:'buildings-outline',type:'line',source:'surface',minzoom:4.5,filter:['==',['get','layer'],'building'],paint:{'line-color':p.buildingLine,'line-width':['interpolate',['linear'],['zoom'],4.5,.4,8,1]}},
 {id:'rails-casing',type:'line',source:'rails',paint:{'line-color':p.railCasing,'line-width':['interpolate',['linear'],['zoom'],2,1.2,8,3.2]}},
 {id:'rails',type:'line',source:'rails',paint:{'line-color':p.rail,'line-width':['interpolate',['linear'],['zoom'],2,.6,8,1.6],'line-dasharray':[3,3],'line-opacity':light?1:.6}},
 // Streets are fully transparent below MINOR_FADE's first zoom, so their layers start there. Draw order is the same
 // as one casing layer + one road layer.
 {id:'streets-casing',type:'line',source:'streets',minzoom:MINOR_FADE[0][0],layout:{'line-cap':'round','line-join':'round','line-sort-key':sortKey},paint:{'line-color':casingColor(p),'line-opacity':roadOpacity(p),'line-width':casingWidth}},
 {id:'roads-casing',type:'line',source:'roads',layout:{'line-cap':'round','line-join':'round','line-sort-key':sortKey},paint:{'line-color':casingColor(p),'line-opacity':roadOpacity(p),'line-width':casingWidth}},
 {id:'streets',type:'line',source:'streets',minzoom:MINOR_FADE[0][0],layout:{'line-cap':'round','line-join':'round','line-sort-key':sortKey},paint:{'line-color':roadColor(p),'line-opacity':roadOpacity(p),'line-width':roadWidth}},
 {id:'roads',type:'line',source:'roads',layout:{'line-cap':'round','line-join':'round','line-sort-key':sortKey},paint:{'line-color':roadColor(p),'line-opacity':roadOpacity(p),'line-width':roadWidth}}]}}
export function applyTheme(map,light){const p=palette[light?'light':'dark'];map.setPaintProperty('ocean','background-color',p.ocean);map.setPaintProperty('shallow','fill-color',p.shallow);map.setPaintProperty('shore','fill-color',p.shore);map.setPaintProperty('land','fill-color',p.land);map.setPaintProperty('coast','line-color',p.coast);map.setPaintProperty('coast','line-opacity',p.coastOpacity);map.setPaintProperty('surface','fill-color',surfaceColor(p));map.setPaintProperty('surface','fill-opacity',light?1:.9);map.setPaintProperty('buildings-outline','line-color',p.buildingLine);for(const id of ['roads-casing','streets-casing'])map.setPaintProperty(id,'line-color',casingColor(p)),map.setPaintProperty(id,'line-opacity',roadOpacity(p));for(const id of ['roads','streets'])map.setPaintProperty(id,'line-color',roadColor(p)),map.setPaintProperty(id,'line-opacity',roadOpacity(p));map.setPaintProperty('rails','line-color',p.rail);map.setPaintProperty('rails','line-opacity',light?1:.6);map.setPaintProperty('rails-casing','line-color',p.railCasing);map.setPaintProperty('clusters','circle-color',light?'#ffffff':'#c5e7a2')}
