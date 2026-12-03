// Place-name gazetteer for placing videos on the poster map. Pure functions: used by tools/video-review in the
// browser and by Node scripts. Coordinates are map x/y units (the same frame as locations.json).
//
// gazetteer.json: {version:1, updated, entries:[{id, name, aliases[], kind, points:[[x,y],...], status, source}]}
//   kind: county | district | landmark | street
//   status: approved (used for suggestions) | candidate (shown, not used) | rejected
//   source: {type:'poster', note} = read off the official poster (labels.json)
//           {type:'review', refs:[videoId...]} = named in a video that a person placed and approved
// No entry gets a position from AI alone: positions come from the poster or from a person's click (ADR-003).

export const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const ABBR={st:'street',dr:'drive',ave:'avenue',blvd:'boulevard',rd:'road',hwy:'highway',ln:'lane',pkwy:'parkway',cswy:'causeway',mt:'mount',ft:'fort'};
export const words=s=>norm(s).split(' ').filter(Boolean).map(w=>ABBR[w]||w);
const GENERIC=new Set(('the of and in at on near by north south east west northeast northwest southeast southwest central upper lower '+
 'old new little big great end tip side street road avenue boulevard drive lane way parkway highway causeway '+
 'parking lot garage building house home store shop club bar hotel motel apartment apartments mansion villa estate estates driveway '+
 'county city island islands key keys beach bay point park area district downtown docks dock marina airfield airstrip station '+
 'police fire hospital gas airport school church yard lake river swamp vehicle car location leonida gta').split(' '));
const specific=w=>w.length>=4&&!GENERIC.has(w)&&!/^\d+$/.test(w);
const STREET=/\b(street|road|avenue|boulevard|drive|lane|way|parkway|highway|causeway|court|place|terrace|trail)$/;

// Edit distance <= 1 for words of 5+ letters ("Tequasta" ~ "Tequesta"); shorter words must match exactly.
export function near1(a,b){if(a===b)return true;if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return d+(a.length-i)+(b.length-j)<=1}

export const guessKind=name=>STREET.test(words(name).join(' '))?'street':'landmark';
const slug=s=>words(s).join('-')||'place';

// Phrases a video gives for its location: area, landmarks, and their parts ("Hathaway Apartments in Ocean Beach").
export function phrases(a){const out=new Set();
 for(const s of [a?.area,...(a?.landmarks||[])]){if(!s)continue;
  for(const part of String(s).split(/,|;|\(|\)|\bin\b|\bnear\b|\bon\b|\bat\b|\bof\b|\bacross from\b/i)){const t=part.replace(/\s+/g,' ').trim();
   if(t&&words(t).some(specific))out.add(t)}}
 return [...out]}

// Does `phrase` name this entry? All words of the shorter side must appear in order in the longer side.
function nameMatch(phrase,name){const p=words(phrase),n=words(name);if(!p.length||!n.length)return false;
 const [s,l]=p.length<=n.length?[p,n]:[n,p];if(!s.some(specific))return false;
 for(let i=0;i+s.length<=l.length;i++)if(s.every((w,k)=>near1(l[i+k],w)))return true;return false}

const usable=e=>e.status==='approved';
// Suggestions for one analysed video, most specific first: [{entry, phrase, point:[x,y], kind}].
export function suggest(analysis,entries){
 const out=[];const seen=new Set();
 for(const ph of phrases(analysis))for(const e of entries.filter(usable)){
  if(seen.has(e.id))continue;
  if([e.name,...(e.aliases||[])].some(n=>nameMatch(ph,n))){seen.add(e.id);
   const pts=e.points,c=[pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];
   out.push({entry:e,phrase:ph,point:c,kind:e.kind})}}
 const rank={landmark:0,street:1,district:2,county:3};
 return out.sort((a,b)=>rank[a.kind]-rank[b.kind])}

// Names from this video that the gazetteer does not know yet (offered for registration on approval).
// Each comes with a kind guess: the video's area field is a district, street-like names are streets.
export function unknownNames(analysis,entries){
 const known=entries.filter(e=>e.status!=='rejected'),area=norm(analysis?.area);
 return phrases(analysis).filter(ph=>!known.some(e=>[e.name,...(e.aliases||[])].some(n=>nameMatch(ph,n))))
  .map(name=>({name,kind:norm(name)===area?'district':guessKind(name)}))}

// Record that a person placed a video at point p and confirmed these names there. Returns the new entries list.
// names: [{name, kind}] (or plain strings, kind guessed).
export function learn(entries,names,p,videoId,today){
 const list=entries.map(e=>({...e,points:[...e.points],source:{...e.source,refs:[...(e.source.refs||[])]}}));
 for(const n of names){const name=typeof n==='string'?n:n.name,kind=typeof n==='string'?guessKind(n):n.kind;
  let e=list.find(x=>x.status!=='rejected'&&[x.name,...(x.aliases||[])].some(n=>nameMatch(name,n)));
  if(e&&e.source.type==='poster')continue;                      // poster names keep their poster position
  if(!e){let id=slug(name),k=2;while(list.some(x=>x.id===id))id=`${slug(name)}-${k++}`;
   e={id,name,aliases:[],kind,points:[],status:'approved',source:{type:'review',refs:[]},added_at:today};list.push(e)}
  if(!e.points.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<5))e.points.push([+p[0].toFixed(2),+p[1].toFixed(2)]);
  if(!e.source.refs.includes(videoId))e.source.refs.push(videoId);
 }
 return list}

// Seed entries from the poster labels. Accepts [[name,x,y,...]] rows or {name,x,y} objects.
export function fromLabels(labels){
 const rows=Array.isArray(labels)?labels:labels?.labels||[];
 return rows.map(r=>Array.isArray(r)?{name:r[0],x:r[1],y:r[2]}:r).filter(r=>r&&r.name&&Number.isFinite(r.x)&&Number.isFinite(r.y))
  .map(r=>({id:'poster-'+slug(r.name),name:r.name.replace(/\s+/g,' ').trim(),aliases:[],kind:r.kind||(/\bcounty$/i.test(r.name.trim())?'county':'district'),points:[[r.x,r.y]],status:'approved',source:{type:'poster',note:'official poster label'}}))}
