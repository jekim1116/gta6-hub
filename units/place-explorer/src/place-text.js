// The one place where a place's display text, search text and area are derived.
// Search: korean.js searchText() (English + Korean readings + 초성), built once per record by indexSearch().
// Area: the place's own `area` (hand-entered; empty = shown as 레오니다 / Leonida).
// Language: Korean adds Korean readings (kind, type, area, name); English shows the English data and labels.
import {groups,kinds,kindsEn} from './catalog.js';
import {t,isKo} from './i18n.js';
import {koArea,koType,koName,searchText,queryTokens} from './korean.js';
import {esc} from '../../shared/src/dom.js';
export {koName};
export const groupOf=r=>groups.find(g=>g.id===r.group)||groups[5];
export const groupLabel=g=>isKo()?g.ko:g.name;
export const kindLabel=k=>(isKo()?kinds[k]:kindsEn[k])||k;
// Korean reading of a place name, only in Korean.
export const nameKo=r=>isKo()?koName(r):'';
// Kinds whose Korean label is too broad to describe a place (e.g. 'other' = 기타 장소); their koType reads better.
const BROAD=new Set(['other','shop','transport','civic','leisure','building','fence']);
// Short type text for list rows.
export const typeLabel=r=>BROAD.has(r.kind)&&(isKo()?koType(r):r.type)||kindLabel(r.kind);
// Type text for the detail panel: list label, plus the Korean type when it adds something.
export function typeDetail(r){const a=typeLabel(r),x=isKo()?koType(r):r.type;return x&&x!==a?`${a} · ${x}`:a||r.type||groupLabel(groupOf(r))}
// Area used for region filtering and progress. Empty string = unknown.
export const areaOf=r=>r.area||'';
// Plain text (no tag), e.g. '바이스 시티 Vice City'.
export function areaLabel(r){const a=areaOf(r);if(!a)return t('region.none');const k=isKo()&&koArea(a);return k?`${k} ${a}`:a}
// HTML for list rows: Korean name only (English in the tooltip). Detail: Korean · English.
export function areaRowHTML(r){const a=areaOf(r);if(!a)return t('region.none');const k=isKo()&&koArea(a);return `<span title="${esc(a)}">${esc(k||a)}</span>`}
export function areaDetailHTML(r){const a=areaOf(r);if(!a)return t('region.none');const k=isKo()&&koArea(a);return `${k?esc(k)+' · ':''}${esc(a)}`}
export const inRegion=(r,region)=>!region||areaOf(r).toLowerCase().includes(region.toLowerCase());
const hay=new WeakMap();
export function haystack(r){let s=hay.get(r);if(s===undefined){s=searchText(r);hay.set(r,s)}return s}
// Builds every record's search text once (about 0.1 s per 5,000 records) so typing stays fast.
export function indexSearch(rows){for(const r of rows)haystack(r)}
let lastQuery=null,lastTokens=[];
// query: the search box value; every token must be a substring of the record's search text.
export function matchesQuery(r,query){if(!query)return true;if(query!==lastQuery){lastQuery=query;lastTokens=queryTokens(query)}const s=haystack(r);return lastTokens.every(t=>s.includes(t))}
