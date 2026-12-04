// YouTube videos linked to places (data/videos.json): thumbnail tiles and one click-to-load player "stage".
// Rules: aidlc-docs/construction/place-explorer/youtube-embed.md (YouTube API Services Required Minimum Functionality).
// - No iframe exists until the user picks a tile; only thumbnails (i.ytimg.com, >=120x70) load before that.
// - The official player (youtube-nocookie.com/embed) is used as is; nothing is drawn on top of it. Its frame is >=200x200.
// - One player at a time: starting another, closing the stage or closing its panel removes the previous iframe.
// - Only status approved/auto is shown, never pending. Ids are checked before any URL is built; text goes through esc().
import {esc} from '../../shared/src/dom.js';
import {groups} from './catalog.js';
import {t,isKo} from './i18n.js';
const ID=/^[A-Za-z0-9_-]{11}$/;
export const validId=id=>typeof id==='string'&&ID.test(id);
const SHOWN=new Set(['approved','auto']),CATS=new Set(groups.map(g=>g.id));
export const METHOD_BADGE={auto:'video.auto',ai:'video.ai'};
export const TERMS_URL='https://www.youtube.com/t/terms',PRIVACY_URL='https://policies.google.com/privacy';
const str=v=>typeof v==='string'?v.trim():'';
const int=v=>Number.isInteger(v)&&v>=0?v:0;
// Optional AI analysis of the video (filled by the batch job). Unknown or malformed fields become ''/null.
function analysisOf(a){if(!a||typeof a!=='object')return null;const c=typeof a.confidence==='number'&&a.confidence>=0&&a.confidence<=1?a.confidence:null;const x={item:str(a.item),locationDesc:str(a.location_desc),locationKo:str(a.location_ko),area:str(a.area),landmarks:Array.isArray(a.landmarks)?a.landmarks.map(str).filter(Boolean):[],howTo:str(a.how_to_get_ko),confidence:c,mapScene:Number.isInteger(a.map_scene_s)&&a.map_scene_s>=0?a.map_scene_s:null,matchReason:str(a.match_reason),model:str(a.model),analyzedAt:str(a.analyzed_at)};return x}
// Optional per-video details (tools/video-batch/details-schema.md): summary, items, facts, steps, tips, timeline.
const FACT_KEYS=new Set(['sell_price','register_fee','buy_price','reward','access','security','tracker','spawn_time','requirement','mission','contact','weapon_type','ammo','count','other']);
const strs=v=>Array.isArray(v)?v.map(str).filter(Boolean):[];
function detailsOf(d,dur){if(!d||typeof d!=='object')return null;const x={summaryKo:str(d.summary_ko),summaryEn:str(d.summary_en),
 items:(Array.isArray(d.items)?d.items:[]).map(i=>({name:str(i?.name),typeKo:str(i?.type_ko),typeEn:str(i?.type_en)})).filter(i=>i.name),
 facts:(Array.isArray(d.facts)?d.facts:[]).filter(f=>f&&FACT_KEYS.has(f.key)&&str(f.value)).map(f=>({key:f.key,value:str(f.value),valueKo:str(f.value_ko),labelKo:str(f.label_ko),labelEn:str(f.label_en),uncertain:f.uncertain===true})).filter(f=>f.key!=='other'||f.labelKo||f.labelEn),
 stepsKo:strs(d.steps_ko),stepsEn:strs(d.steps_en),tipsKo:strs(d.tips_ko),tipsEn:strs(d.tips_en),
 timeline:(Array.isArray(d.timeline)?d.timeline:[]).filter(m=>Number.isInteger(m?.t)&&m.t>=0&&(!dur||m.t<dur)).map(m=>({t:m.t,ko:str(m.ko)||str(m.en),en:str(m.en)||str(m.ko)})).filter(m=>m.ko).sort((a,b)=>a.t-b.t)};
 return x.summaryKo||x.summaryEn?x:null}
// Returns the displayable videos; a missing or broken file gives [].
export async function loadVideos(){try{const r=await fetch('data/videos.json');if(!r.ok)return [];const d=await r.json();return (Array.isArray(d?.videos)?d.videos:[]).filter(v=>v&&validId(v.id)&&SHOWN.has(v.status)).map(v=>({id:v.id,title:str(v.title),channel:str(v.channel),format:v.format==='short'?'short':'video',start:int(v.start_s),category:CATS.has(v.category)?v.category:'',placeIds:Array.isArray(v.place_ids)?v.place_ids.filter(p=>typeof p==='string'):[],method:str(v.link_method),published:/^\d{4}-\d{2}-\d{2}$/.test(v.published)?v.published:'',duration:int(v.duration_s),itemName:str(v.item_name),analysis:analysisOf(v.analysis),details:detailsOf(v.details,int(v.duration_s))}))}catch{return []}}
export const videosFor=(list,placeId)=>list.filter(v=>v.placeIds.includes(placeId));
export const thumbUrl=id=>`https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const watchUrl=v=>v.format==='short'?`https://www.youtube.com/shorts/${v.id}`:`https://www.youtube.com/watch?v=${v.id}${v.start?`&t=${v.start}s`:''}`;
export const embedUrl=(v,start=v.start)=>`https://www.youtube-nocookie.com/embed/${v.id}?start=${int(start)}&autoplay=1&playsinline=1&rel=0`;
export const reviewed=v=>v.method!=='ai'&&v.method!=='auto';
export const noticeHTML=()=>`<p class="video-notice">${t('video.notice')} <a href="${TERMS_URL}" target="_blank" rel="noopener noreferrer">${t('video.terms')}</a> · <a href="${PRIVACY_URL}" target="_blank" rel="noopener noreferrer">${t('video.privacy')}</a></p>`;
// Grid/row tile. placeHTML (already escaped) is the linked place line; selected marks the playing one.
export function tileHTML(v,{placeHTML='',selected=false}={}){const title=v.title||t('video.untitled');return `<button class="video-tile" data-video-select="${esc(v.id)}" data-format="${v.format}" aria-pressed="${selected}" title="${esc(title)}"><span class="video-thumb"><img src="${thumbUrl(v.id)}" alt="" width="480" height="360" loading="lazy" referrerpolicy="no-referrer"><span class="video-play" aria-hidden="true"></span>${reviewed(v)?'':`<span class="video-ai">${t('video.aiTag')}</span>`}</span><span class="video-tile-title">${esc(title)}</span>${placeHTML?`<span class="video-tile-place">${placeHTML}</span>`:''}</button>`}
export const CONF=c=>c==null?'':t(c>=.75?'video.high':c>=.5?'video.mid':'video.low');
export function analysisHTML(a){if(!a)return '';const where=isKo()?a.locationKo||a.locationDesc:a.locationDesc||a.locationKo,rows=[where&&[t('video.where'),where],a.item&&[t('video.item'),a.item],a.howTo&&[t('video.howTo'),a.howTo],a.confidence!=null&&[t('video.confidence'),CONF(a.confidence)],a.matchReason&&[t('video.reason'),a.matchReason]].filter(Boolean);if(!rows.length)return '';return `<dl class="video-analysis"><div class="video-analysis-head">${t('video.aiTag')}${a.analyzedAt?` <span>${esc(a.analyzedAt)}</span>`:''}</div>${rows.map(([k,x])=>`<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>`}
// The player stage. placeId: button "지도에서 보기" (omitted inside the place's own detail). brief: leave out the AI
// analysis (the place detail already shows the video's facts and steps).
export function stageHTML(v,{placeHTML='',placeId='',brief=false}={}){const b=METHOD_BADGE[v.method],scene=v.analysis?.mapScene;return `<div class="video-stage" data-stage="${esc(v.id)}"><div class="video-frame" data-format="${v.format}"></div><div class="video-stage-info"><div class="video-stage-head"><strong class="video-title">${esc(v.title||t('video.untitled'))}</strong><button class="icon-button video-stage-close" data-video-close aria-label="${t('video.close')}" title="${t('video.close')}">×</button></div><div class="video-meta">${v.channel?`<span class="video-channel">${esc(v.channel)}</span>`:''}${b?`<span class="video-badge">${t(b)}</span>`:''}</div>${placeHTML?`<div class="video-place">${placeHTML}</div>`:''}${brief?'':analysisHTML(v.analysis)}<div class="video-links">${placeId?`<button class="video-action primary" data-video-place="${esc(placeId)}">${t('video.onMap')}</button>`:''}${scene!=null?`<button class="video-action" data-video-scene="${scene}">${t('video.scene')}</button>`:''}<button class="video-action" data-video-open="${esc(v.id)}">${t('video.details')}</button><a class="video-action" href="${esc(watchUrl(v))}" target="_blank" rel="noopener noreferrer">${t('video.youtube')}</a></div>${noticeHTML()}</div></div>`}
// Puts the stage for v into host and starts the player (the user's click is the consent to load YouTube).
export function startStage(host,v,opts){stopVideos();host.innerHTML=stageHTML(v,opts);host.hidden=false;setPlayer(host,v,v.start);host.querySelector('.video-frame iframe')?.focus()}
// (Re)loads the iframe of the stage in host at a start time, e.g. the map scene.
export function setPlayer(host,v,start){const frame=host.querySelector('.video-frame');if(!frame||!validId(v.id))return;const f=document.createElement('iframe');f.className='yt-player';f.src=embedUrl(v,start);f.title=v.title||t('video.player');f.allow='autoplay; encrypted-media; picture-in-picture; web-share';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';frame.replaceChildren(f)}
// Removes every player stage (optionally only inside root) and clears the selected tile.
export function stopVideos(root=document){for(const s of root.querySelectorAll('.video-stage')){const host=s.parentElement;s.remove();if(host?.classList.contains('video-stage-host'))host.hidden=true}for(const t of root.querySelectorAll('.video-tile[aria-pressed=true]'))t.setAttribute('aria-pressed','false')}
