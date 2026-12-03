// Verification records (backlog 1-5 pilot) from data/verified.json, keyed by location id. Schema:
// aidlc-docs/construction/data-verification/schema.md. Optional: a missing or broken file changes nothing,
// and places without a record render exactly as before (ADR-003). All text goes through esc().
import {esc} from '../../shared/src/dom.js';
import {t} from './i18n.js';
const STATUS={sourced:{label:'verified.sourced',cls:'badge-sourced',row:'verified.sourcedRow'},conflicting:{label:'verified.conflict',cls:'badge-conflict',row:'verified.conflict'}};
const str=v=>typeof v==='string'?v.trim():'';
export async function loadVerified(){try{const r=await fetch('data/verified.json');if(!r.ok)return new Map();const d=await r.json();const recs=d&&typeof d.records==='object'&&d.records||{};return new Map(Object.entries(recs).filter(([,v])=>v&&typeof v==='object'))}catch{return new Map()}}
const safeUrl=u=>{try{const x=new URL(str(u));return /^https?:$/.test(x.protocol)?x.href:''}catch{return ''}};
// Detail badge; null = no badge.
export function verifiedBadge(v){const s=v&&STATUS[v.status];return s?`<span class="badge ${s.cls}">${t(s.label)}</span>`:null}
// Small marker for list rows.
export function verifiedRowTag(v){const s=v&&STATUS[v.status];return s?`<span class="result-verified ${s.cls}">${t(s.row)}</span>`:''}
// Replaces the "등장·획득 조건: 추가 확인 필요" row when the record has a method or conditions.
export const hasHowTo=v=>!!(v&&(str(v.how_to_get_ko)||str(v.conditions_ko)));
export function verifiedHTML(v){if(!v)return '';const sec=(t,x)=>str(x)?`<h3>${t}</h3><p>${esc(str(x))}</p>`:'';
 const sources=(Array.isArray(v.sources)?v.sources:[]).filter(s=>s&&typeof s==='object').map(s=>{const u=safeUrl(s.url),title=esc(str(s.title)||str(s.url)),pub=esc(str(s.publisher));const meta=[str(s.accessed)&&t('verified.accessed',{d:esc(str(s.accessed))}),str(s.timestamp)&&t('verified.at',{t:esc(str(s.timestamp))})].filter(Boolean).join(' · ');return `<li>${pub?`<span class="source-pub">${pub}</span>`:''}${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${title}</a>`:`<span>${title}</span>`}${meta?`<span class="source-meta">${meta}</span>`:''}</li>`});
 const body=sec(t('verified.howTo'),v.how_to_get_ko)+sec(t('verified.conditions'),v.conditions_ko)+sec(t('verified.notes'),v.notes_ko)+sec(t('verified.basis'),v.location_basis_ko);
 if(!body&&!sources.length)return '';
 return `<section class="verified" data-status="${esc(str(v.status))}">${body}${sources.length?`<h3>${t('verified.sources',{n:sources.length})}</h3><ol class="verified-sources">${sources.join('')}</ol>`:''}<p class="verified-meta">${str(v.checked_at)?t('verified.checked',{d:esc(str(v.checked_at))}):''}${t(v.human_reviewed===true?'verified.human':'verified.ai')}</p></section>`}
