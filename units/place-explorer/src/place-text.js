// The one place where a place's display text, search text and area are derived.
// Search: korean.js searchText() (English + Korean readings + 초성), built once per record by indexSearch().
// Area: the place's own `area` (hand-entered; empty = shown as 레오니다).
import {groups,kinds} from './catalog.js';
import {koArea,koType,koName,searchText,queryTokens} from './korean.js';
import {esc} from '../../shared/src/dom.js';
export {koName};
export const groupOf=r=>groups.find(g=>g.id===r.group)||groups[5];
export const kindLabel=k=>kinds[k]||k;
// Kinds whose Korean label is too broad to describe a place (e.g. 'other' = 기타 장소); their koType reads better.
const BROAD=new Set(['other','shop','transport','civic','leisure','building','fence']);
// Short type text for list rows.
export const typeLabel=r=>BROAD.has(r.kind)&&koType(r)||kindLabel(r.kind);
// Type text for the detail panel: list label, plus the Korean type when it adds something.
export function typeDetail(r){const a=typeLabel(r),t=koType(r);return t&&t!==a?`${a} · ${t}`:a||r.type||groupOf(r).ko}
// Area used for region filtering and progress. Empty string = unknown.
export const areaOf=r=>r.area||'';
// Plain text (no tag), e.g. '바이스 시티 Vice City'.
export function areaLabel(r){const a=areaOf(r);if(!a)return '레오니다';const k=koArea(a);return k?`${k} ${a}`:a}
// HTML for list rows: Korean name only (English in the tooltip). Detail: Korean · English.
export function areaRowHTML(r){const a=areaOf(r);if(!a)return '레오니다';const k=koArea(a);return `<span title="${esc(a)}">${esc(k||a)}</span>`}
export function areaDetailHTML(r){const a=areaOf(r);if(!a)return '레오니다';const k=koArea(a);return `${k?esc(k)+' · ':''}${esc(a)}`}
export const inRegion=(r,region)=>!region||areaOf(r).toLowerCase().includes(region.toLowerCase());
const hay=new WeakMap();
export function haystack(r){let s=hay.get(r);if(s===undefined){s=searchText(r);hay.set(r,s)}return s}
// Builds every record's search text once (about 0.1 s per 5,000 records) so typing stays fast.
export function indexSearch(rows){for(const r of rows)haystack(r)}
let lastQuery=null,lastTokens=[];
// query: the search box value; every token must be a substring of the record's search text.
export function matchesQuery(r,query){if(!query)return true;if(query!==lastQuery){lastQuery=query;lastTokens=queryTokens(query)}const s=haystack(r);return lastTokens.every(t=>s.includes(t))}
