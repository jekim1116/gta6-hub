// Everything the review tool assumes about the site's data format lives here, so a format change touches one file.
// Confirmed with the poster rebuild (2026-12-03): units/map-data/pipeline/validate.py, map-renderer/src/coords.js.
// Map x/y is a 1024-unit square; geometry files are its virtual Web Mercator lng/lat
// (lng = x*360/1024 - 180, lat = inverse Mercator of y). Places must lie inside x 177..625, y 177..802.
import {kinds,groups} from '/catalog.js';

export const GEOMETRY_IS_XY=false;          // land/roads/surface/rails coordinates are lng/lat
export const REUSE_RADIUS=6;                // offer existing places within this many map units of the click

export const toLngLat=([x,y])=>[x*360/1024-180,Math.atan(Math.sinh(Math.PI*(1-2*y/1024)))*180/Math.PI];
export const toXY=([lng,lat])=>{const s=Math.sin(lat*Math.PI/180);return[(lng+180)*1024/360,(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*1024]};

export const X_RANGE=[177,625],Y_RANGE=[177,802];
export const inBounds=([x,y])=>x>=X_RANGE[0]&&x<=X_RANGE[1]&&y>=Y_RANGE[0]&&y<=Y_RANGE[1];
export const placeXY=r=>[r.x,r.y];
export const GROUPS=groups.map(g=>[g.id,g.ko]);
// The site's kinds (Korean label from catalog.js); the usual one for each group comes first.
const DEFAULT_KIND={vehicles:'vehicle',weapons:'weapon',secrets:'treasure',activities:'race',collectibles:'package',places:'other'};
export const placeKinds=group=>{const d=DEFAULT_KIND[group];return [[d,kinds[d]],...Object.entries(kinds).filter(([k])=>k!==d)].filter(([k,v])=>k&&v)};

const slug=s=>String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'place';
export function newPlaceId(name,places){const base=slug(name);let id=base,k=2;while(places.some(p=>p.id===id))id=`${base}-${k++}`;return id}

// A place made from a video: position from the reviewer's click, name from the reviewer, the video as its source.
// No AI text is stored as a fact (ADR-003): description stays empty; the video's AI summary stays on the video record.
export function makePlace({id,name,group,kind,xy,video}){
 const [x,y]=xy.map(v=>+v.toFixed(2)),ll=toLngLat([x,y]).map(v=>+v.toFixed(6));
 return {id,name,group,kind,x,y,ll,
  source_urls:[`https://www.youtube.com/watch?v=${video.id}`],description:null};
}
