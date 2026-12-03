// Links one analysed video to the best map pin of its vehicle model.
// Place names that Gemini read from the video (district, streets, businesses) are looked up in our own place
// names ("gazetteer"); a pin is supported when such a place lies near it. A coarse area alone (e.g. "Vice City")
// is never enough to auto-link, and single generic words (east, county, island ...) are ignored.
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const SINGULAR=w=>w.length>4?w.replace(/ies$/,'y').replace(/s$/,''):w;
const GENERIC=new Set(('the of and in at on near by north south east west northeast northwest southeast southwest central upper lower '+
 'old new little big great end tip side street st road rd avenue ave boulevard blvd drive dr lane ln way pkwy parkway hwy highway '+
 'parking lot garage building house home store shop club bar hotel motel apartment apartments mansion villa estate driveway '+
 'county city island islands key keys beach bay point park area district downtown docks dock marina airfield airstrip station '+
 'causeway estates police fire hospital gas airport school church yard lake river swamp '+
 'vehicle car location leonida gta').split(' '));
const ABBR={st:'street',dr:'drive',ave:'avenue',blvd:'boulevard',rd:'road',hwy:'highway',ln:'lane',pkwy:'parkway',cswy:'causeway',mt:'mount'};
const words=s=>norm(s).split(' ').filter(Boolean).map(w=>ABBR[w]||w);
const specific=w=>w.length>=4&&!GENERIC.has(w)&&!/^\d+$/.test(w);

// Edit distance <= 1 for long tokens, so "Zorusso" ~ "Zorrusso", "Karim" ~ "Karin" (short tokens must be exact).
function near1(a,b){if(a===b)return true;if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return d+(a.length-i)+(b.length-j)<=1}
// Class names without a brand ("Fighter Jets") also match on their last word ("jet").
export const itemMatches=(text,toks,generic=false)=>{const w=words(text).map(SINGULAR),has=k=>w.some(x=>near1(x,k));return toks.every(has)||(generic&&has(toks.at(-1)))};

export function makeMatcher(locs,{near=25,far=60}={}){
 const AREAS=[...new Set(locs.map(r=>r.area||r.area_est).filter(Boolean))].map(norm);
 const places=locs.filter(r=>r.group!=='vehicles').map(r=>({r,w:words(r.name)}));
 const cache=new Map();
 // Places whose name contains the phrase as consecutive words. Phrases must carry a specific word.
 // Region-level names (our 11 areas, counties) appear in many collectible names ("Hoop 60 - Vice-Dale County"), so they are not places.
 const coarse=ph=>{const n=norm(ph);return AREAS.includes(n)||/\bcounty$/.test(n)||/^(vice dale|leonida|leonida keys|the keys)$/.test(n)};
 function lookup(phrase){const p=words(phrase).filter(w=>w!=='the');if(!p.some(specific)||coarse(phrase))return [];const key=p.join(' ');
  if(!cache.has(key))cache.set(key,places.filter(({w})=>{for(let i=0;i+p.length<=w.length;i++)if(p.every((x,k)=>near1(w[i+k],x)))return true;return false}).map(x=>x.r));
  return cache.get(key)}
 // Candidate phrases: area, landmarks, and their sub-phrases split on commas/"in"/"near" (e.g. "Hathaway Apartments in Ocean Beach").
 function phrases(a){const out=new Set();for(const s of [a.area,...(a.landmarks||[])]){if(!s)continue;
  for(const part of String(s).split(/,|;|\(|\)|\bin\b|\bnear\b|\bon\b|\bat\b|\bof\b/i)){const t=part.trim();if(!t||coarse(t))continue;out.add(t);
   const w=words(t);if(w.length>2)for(let i=0;i+2<=w.length;i++)out.add(w.slice(i,i+2).join(' '));
   // "Vespucci Island" -> "vespucci": our names may use another generic word (Vespucci Mansion)
   let k=w.length;while(k>1&&GENERIC.has(w[k-1]))k--;const head=w.slice(0,k);if(k<w.length&&head.some(x=>specific(x)&&x.length>=5))out.add(head.join(' '))}}
  return [...out].filter(x=>!coarse(x))}
 function score(pin,a){const why=[];let s=0;const pa=pin.area||pin.area_est;const text=norm([a.area,a.location_desc,...(a.landmarks||[])].join(' '));
  const hits=new Map(),against=[];
  for(const ph of phrases(a)){const found=lookup(ph);if(!found.length)continue;
   const d=Math.min(...found.map(r=>Math.hypot(r.x-pin.x,r.y-pin.y)));const best=found.reduce((m,r)=>Math.hypot(r.x-pin.x,r.y-pin.y)<Math.hypot(m.x-pin.x,m.y-pin.y)?r:m);
   // A name shared by 3+ places is a neighbourhood (Belville, Ocean Beach): the pin must lie inside its extent
   // (80th-percentile radius around the centroid). Names spread over the whole map are chains or common words
   // (Pay 'n' Spray, Lombank) and are ignored. A name with 1-2 places is a landmark: the pin must be within `near`.
   let hit;if(found.length>=3){const cx=found.reduce((a,r)=>a+r.x,0)/found.length,cy=found.reduce((a,r)=>a+r.y,0)/found.length;
    const ds=found.map(r=>Math.hypot(r.x-cx,r.y-cy)).sort((x,y)=>x-y),ext=ds[Math.floor(ds.length*.8)];if(ext>40)continue;
    hit=ext<10?d<=near:Math.hypot(pin.x-cx,pin.y-cy)<=ext}          // several entries at one building = a landmark
   else hit=d<=near;
   if(hit)hits.set(norm(ph),{d,text:`${ph}(${best.name} 근처)`});else if(d>far)against.push(ph)}
  // drop phrases contained in a longer matched phrase, so one place is not counted twice
  const keys=[...hits.keys()].filter(k=>![...hits.keys()].some(o=>o!==k&&o.includes(k)));
  if(keys.length){s+=3*keys.length+keys.filter(k=>hits.get(k).d<=10).length;why.push('근처 지명 일치: '+keys.map(k=>hits.get(k).text).join(', '))}
  if(against.length&&!keys.length){s-=2;why.push('영상 지명이 이 핀에서 멂: '+against.slice(0,3).join(', '))}
  let areaHit=false;
  if(pa&&text.includes(norm(pa))){areaHit=true;s+=1;why.push(`지역 일치(${pa}${pin.area?'':' 추정'})`)}
  else{const other=AREAS.find(x=>x!==norm(pa)&&text.includes(x));if(other&&pin.area){s-=2;why.push(`영상 지역(${other})이 핀 지역(${pa})과 다름`)}}
  return {score:s,specific:keys.length,areaHit,against:against.length>0&&!keys.length,why}}
 return {score,lookup,phrases};
}

// Decision: auto needs the right vehicle name and either a specific place match near the pin, or (area level)
// the video's area equals the pin's area, no place name in the video points elsewhere, and no other pin of
// this model is in that area.
export function decide(m,t,v,a,byId){
 const itemHit=(a.items||[]).some(i=>itemMatches(i,t.toks,t.generic)),titleHit=itemMatches(v.title,t.toks,t.generic);
 const pins=(t.pins||[]).map(id=>({id,...m.score(byId.get(id),a)})).sort((x,y)=>y.score-x.score||y.specific-x.specific);
 const best=pins[0],second=pins[1];
 const reasons=[itemHit?'영상 속 차량 이름 일치':titleHit?'제목의 차량 이름 일치(영상 분석은 다른 이름)':'차량 이름 불일치',...(best?.why||[])];
 // Two pins of the same model a few units apart are the same spot (e.g. two Itali RSX pins in one garage).
 const sameSpot=(p,q)=>{const a=byId.get(p.id),b=byId.get(q.id);return Math.hypot(a.x-b.x,a.y-b.y)<=15};
 const clear=best&&best.specific>0&&best.score>=3&&(!second||best.score>second.score||sameSpot(best,second));
 const areaOnly=!clear&&best&&best.areaHit&&!best.against&&pins.filter(p=>p.areaHit).length===1;
 if(areaOnly)reasons.push('지역 수준 연결(이 지역의 유일한 핀)');
 const auto=a.is_gta6&&itemHit&&(clear||areaOnly)&&a.confidence>=0.6;
 return {place_ids:best&&(best.score>=3||areaOnly)?[best.id]:[],status:auto?'auto':'pending',match_reason:reasons.join('; '),pins,itemHit};
}
