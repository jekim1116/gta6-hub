// Video panel views: the scrolling feed of video cards and the per-video page (?video=<id>).
// Rules: aidlc-docs/construction/place-explorer/youtube-embed.md. Players follow youtube.js (click-to-load, one at a
// time, nothing drawn over the frame). All data text goes through esc(); details are AI readings of the video and are
// labelled as such (ADR-003: nothing is added that the video does not show).
import {esc} from '../../shared/src/dom.js';
import {t,isKo} from './i18n.js';
import {koArea,koNameInfo,queryTokens} from './korean.js';
import {thumbUrl,watchUrl,reviewed,CONF,METHOD_BADGE,noticeHTML,setPlayer,stopVideos} from './youtube.js';

// Facts shown on feed cards, in this order (at most two).
const CARD_FACTS=['sell_price','register_fee','buy_price','reward','weapon_type','count'];
export const clock=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
const pick=(ko,en)=>isKo()?ko||en:en||ko;
// 'Hamlet, South Vice-Dale County' -> '햄릿, 사우스 바이스데일 카운티' in Korean (unknown parts stay English).
// Korean reading of one area name: the area table, else the name reader when it leaves no English word behind.
const koPart=p=>koArea(p)||(d=>d&&!/[A-Za-z]/.test(d)?d:'')(koNameInfo(p).display)||p;
export const areaName=a=>a?(isKo()?a.split(',').map(p=>koPart(p.trim())).join(', '):a):'';
export const summaryOf=v=>v.details?pick(v.details.summaryKo,v.details.summaryEn):(v.analysis?pick(v.analysis.locationKo,v.analysis.locationDesc):'');
// Item names: the details' items, else the analysis/item_name text.
export const itemsOf=v=>v.details?.items.length?v.details.items:(v.analysis?.item||v.itemName).split(/\s*,\s*/).filter(Boolean).map(name=>({name,typeKo:'',typeEn:''}));
export const factLabel=f=>f.key==='other'?pick(f.labelKo,f.labelEn):t(`fact.${f.key}`);
// Landmark names without the analysis' OCR notes ('Gullet (OCR, uncertain)' -> 'Gullet').
const landmarksOf=a=>(a?.landmarks||[]).map(l=>l.replace(/\s*\([^)]*(?:OCR|uncertain)[^)]*\)/gi,'').trim()).filter(Boolean);
const factValue=f=>isKo()&&f.valueKo&&f.valueKo!==f.value?`${f.value} (${f.valueKo})`:f.value;
// Facts grid and numbered steps, shared by the video page and the place detail.
export const factsHTML=facts=>`<dl class="vpage-facts">${facts.map(f=>`<div data-fact="${f.key}"><dt>${esc(factLabel(f))}</dt><dd>${esc(factValue(f))}${f.uncertain?` <span class="vpage-unsure">${t('vpage.uncertain')}</span>`:''}</dd></div>`).join('')}</dl>`;
export const stepsOf=v=>v?.details?(isKo()?v.details.stepsKo:v.details.stepsEn):[];
export const stepsHTML=steps=>`<ol class="vpage-steps">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`;
// Facts for the place detail: prices first, then what taking it needs; at most n.
const DETAIL_FACTS=['sell_price','register_fee','buy_price','reward','weapon_type','count','ammo','access','security','tracker','contact','mission','requirement','spawn_time','other'];
export const detailFacts=(v,n=6)=>(v?.details?.facts||[]).slice().sort((a,b)=>DETAIL_FACTS.indexOf(a.key)-DETAIL_FACTS.indexOf(b.key)).slice(0,n);
// The video that speaks for a place: one with details first, a person-linked one before an AI one, then confidence.
export function leadOf(vs){let best=null,top=-1;for(const v of vs){const s=(v.details?4:0)+(reviewed(v)?2:0)+(v.analysis?.confidence??0);if(s>top){best=v;top=s}}return best}
// Item type of a place from its video ('스포츠카'): the item whose name matches the place name, else the first one.
export function itemTypeOf(v,name){const items=v?.details?.items||[],n=name.toLowerCase(),i=items.find(i=>{const x=i.name.toLowerCase();return n.startsWith(x)||x.startsWith(n)})||items[0];return i?pick(i.typeKo,i.typeEn):''}
// Where the video says the item is, for videos without steps.
export const whereOf=v=>v?.analysis?pick(v.analysis.locationKo,v.analysis.locationDesc):'';

// Search text of a video for the panel's search box (lower case; English + Korean area + item types + summary).
const hay=new WeakMap();
function haystack(v){let s=hay.get(v);if(s)return s;const d=v.details,a=v.analysis;s=[v.title,v.channel,v.itemName,a?.item,a?.area,...(a?.area||'').split(',').map(p=>koPart(p.trim())),
 ...(d?.items||[]).flatMap(i=>[i.name,i.typeKo,i.typeEn]),d?.summaryKo,d?.summaryEn,...(d?.facts||[]).map(f=>f.value)].filter(Boolean).join(' ').normalize('NFC').toLowerCase();hay.set(v,s);return s}
export function matchesVideo(v,query){const toks=queryTokens(query);if(!toks.length)return true;const s=haystack(v);return toks.every(x=>s.includes(x))}

const aiTag=v=>reviewed(v)?'':`<span class="video-ai">${t('video.aiTag')}</span>`;
const thumbImg=v=>`<img src="${thumbUrl(v.id)}" alt="" width="480" height="360" loading="lazy" referrerpolicy="no-referrer">`;

// Feed card. The thumbnail opens the video page and plays it there; the text opens the page without playing;
// "지도에서 위치 보기" shows the place. group: category label; active: the card last opened or shown on the map.
export function cardHTML(v,{group='',active=false}={}){
 const title=v.title||t('video.untitled'),items=itemsOf(v),it=items[0],area=areaName(v.analysis?.area||''),
  facts=(v.details?.facts||[]).filter(f=>CARD_FACTS.includes(f.key)).sort((a,b)=>CARD_FACTS.indexOf(a.key)-CARD_FACTS.indexOf(b.key)).slice(0,2);
 return `<article class="video-card" data-video-card="${esc(v.id)}" data-format="${v.format}"${active?' aria-current="true"':''}>`+
 `<button class="video-card-thumb" data-video-play="${esc(v.id)}" aria-label="${esc(t('video.playLabel',{t:title}))}">${thumbImg(v)}<span class="video-play" aria-hidden="true"></span>${v.duration?`<span class="video-dur">${clock(v.duration)}</span>`:''}${aiTag(v)}</button>`+
 `<div class="video-card-body"><button class="video-card-main" data-video-open="${esc(v.id)}" title="${esc(t('video.openHint'))}"><span class="video-card-title">${esc(title)}</span>`+
 `${it?`<span class="video-card-item"><b>${esc(it.name)}</b>${items.length>1?`<span class="video-card-more">${esc(t('video.moreItems',{n:items.length-1}))}</span>`:''}${group?` · ${esc(group)}`:''}</span>`:''}`+
 `<span class="video-card-area"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>${esc(area||t('region.none'))}</span></button>`+
 `${facts.length?`<div class="video-card-facts">${facts.map(f=>`<span><em>${esc(factLabel(f))}</em> ${esc(f.value)}</span>`).join('')}</div>`:''}`+
 `<div class="video-card-actions"><button class="video-chip primary" data-video-map="${esc(v.id)}">${t('video.toMap')}</button></div></div></article>`}

// The per-video page. places: linked place records [{id,name}], related: other videos (same item or place),
// group: category label.
export function pageHTML(v,{places=[],related=[],group=''}={}){
 const d=v.details,a=v.analysis,title=v.title||t('video.untitled'),items=itemsOf(v),badge=METHOD_BADGE[v.method],scene=a?.mapScene,
  steps=stepsOf(v),tips=d?(isKo()?d.tipsKo:d.tipsEn):[],where=whereOf(v),
  howTo=!d&&a?.howTo?a.howTo:'',area=a?.area||'',summary=summaryOf(v);
 const sec=(key,body)=>body?`<section class="vpage-sec" data-sec="${key}"><h3>${t(`vpage.${key}`)}</h3>${body}</section>`:'';
 const meta=[v.channel&&`<span class="video-channel">${esc(v.channel)}</span>`,v.published&&`<span>${esc(v.published)}</span>`,v.duration&&`<span>${clock(v.duration)}</span>`,badge&&`<span class="video-badge">${t(badge)}</span>`].filter(Boolean).join('<span class="sep"></span>');
 return `<div class="vpage" data-vpage="${esc(v.id)}">`+
 `<div class="vpage-bar"><button class="vpage-back" data-video-back>‹ ${t('vpage.back')}</button><button class="text-button" data-video-share>${t('vpage.share')}</button></div>`+
 `<div class="vpage-media" data-format="${v.format}"><button class="video-poster" data-video-poster="${esc(v.id)}" data-format="${v.format}" aria-label="${esc(t('video.playLabel',{t:title}))}">${thumbImg(v)}<span class="video-play" aria-hidden="true"></span></button><div class="vpage-stage"></div></div>`+
 `<div class="vpage-kicker">${esc(group)}</div><h2 class="vpage-title">${esc(title)}</h2><div class="vpage-meta">${meta}</div>`+
 `<div class="video-links vpage-actions">${places.length?`<button class="video-action primary" data-video-map="${esc(v.id)}">${t('video.toMap')}</button>`:''}${scene!=null?`<button class="video-action" data-video-seek="${scene}">${t('video.scene')}</button>`:''}<a class="video-action" href="${esc(watchUrl(v))}" target="_blank" rel="noopener noreferrer">${t('video.youtube')}</a></div>`+
 sec('summary',summary&&`<p>${esc(summary)}</p>`)+
 sec('items',items.length&&`<ul class="vpage-items">${items.map(i=>`<li><b>${esc(i.name)}</b>${pick(i.typeKo,i.typeEn)?`<span>${esc(pick(i.typeKo,i.typeEn))}</span>`:''}</li>`).join('')}</ul>`)+
 sec('facts',d?.facts.length&&factsHTML(d.facts))+
 sec('steps',(steps.length&&stepsHTML(steps))||(howTo&&`<p>${esc(howTo)}</p>`))+
 sec('tips',tips.length&&`<ul class="vpage-tips">${tips.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`)+
 sec('where',(where||area||places.length)&&`${area?`<div class="vpage-area"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><b>${esc(areaName(area))}</b>${isKo()&&areaName(area)!==area?` <span>${esc(area)}</span>`:''}</div>`:''}${where&&where!==summary?`<p>${esc(where)}</p>`:''}${(lm=>lm.length?`<div class="vpage-landmarks">${lm.map(l=>`<span>${esc(l)}</span>`).join('')}</div>`:'')(landmarksOf(a))}${places.length?`<div class="vpage-places">${places.map(p=>`<button class="video-chip" data-video-map-place="${esc(p.id)}">${esc(p.name)} ›</button>`).join('')}</div>`:''}`)+
 sec('timeline',d?.timeline.length&&`<ol class="vpage-timeline">${d.timeline.map(m=>`<li><button data-video-seek="${m.t}"><time>${clock(m.t)}</time><span>${esc(pick(m.ko,m.en))}</span></button></li>`).join('')}</ol>`)+
 `<p class="vpage-ai"><b>${t('video.aiTag')}</b> ${t('vpage.aiNote')}${a?.confidence!=null?` · ${t('video.confidence')} ${CONF(a.confidence)}`:''}${a?.analyzedAt?` · ${esc(a.analyzedAt)}`:''}</p>`+
 sec('related',related.length&&`<div class="vpage-related">${related.map(r=>`<button class="vpage-rel" data-video-open="${esc(r.id)}"><span class="vpage-rel-thumb" data-format="${r.format}">${thumbImg(r)}</span><span><b>${esc(r.title||t('video.untitled'))}</b><small>${esc(r.channel)}</small></span></button>`).join('')}</div>`)+
 noticeHTML()+`</div>`}

// Starts (or moves) the page's player at start seconds. The click on the poster / a timeline row is the consent.
export function playInPage(page,v,start=v.start){const slot=page.querySelector('.vpage-stage');let st=slot.querySelector('.video-stage');if(!st){stopVideos();slot.innerHTML=`<div class="video-stage" data-stage="${esc(v.id)}"><div class="video-frame" data-format="${v.format}"></div></div>`;st=slot.querySelector('.video-stage')}setPlayer(st,v,start);st.querySelector('iframe')?.focus()}
