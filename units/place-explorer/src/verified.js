// Verification records (backlog 1-5 pilot) from data/verified.json, keyed by location id. Schema:
// aidlc-docs/construction/data-verification/schema.md. Optional: a missing or broken file changes nothing,
// and places without a record render exactly as before (ADR-003). All text goes through esc().
import {esc} from '../../shared/src/dom.js';
const STATUS={sourced:{label:'출처 확인 · 사람 검토 전',cls:'badge-sourced',row:'출처 확인'},conflicting:{label:'출처 엇갈림',cls:'badge-conflict',row:'출처 엇갈림'}};
const str=v=>typeof v==='string'?v.trim():'';
export async function loadVerified(){try{const r=await fetch('data/verified.json');if(!r.ok)return new Map();const d=await r.json();const recs=d&&typeof d.records==='object'&&d.records||{};return new Map(Object.entries(recs).filter(([,v])=>v&&typeof v==='object'))}catch{return new Map()}}
const safeUrl=u=>{try{const x=new URL(str(u));return /^https?:$/.test(x.protocol)?x.href:''}catch{return ''}};
// Detail badge; null = no badge.
export function verifiedBadge(v){const s=v&&STATUS[v.status];return s?`<span class="badge ${s.cls}">${s.label}</span>`:null}
// Small marker for list rows.
export function verifiedRowTag(v){const s=v&&STATUS[v.status];return s?`<span class="result-verified ${s.cls}">${s.row}</span>`:''}
// Replaces the "등장·획득 조건: 추가 확인 필요" row when the record has a method or conditions.
export const hasHowTo=v=>!!(v&&(str(v.how_to_get_ko)||str(v.conditions_ko)));
export function verifiedHTML(v){if(!v)return '';const sec=(t,x)=>str(x)?`<h3>${t}</h3><p>${esc(str(x))}</p>`:'';
 const sources=(Array.isArray(v.sources)?v.sources:[]).filter(s=>s&&typeof s==='object').map(s=>{const u=safeUrl(s.url),title=esc(str(s.title)||str(s.url)),pub=esc(str(s.publisher));const meta=[str(s.accessed)&&`접속 ${esc(str(s.accessed))}`,str(s.timestamp)&&`영상 ${esc(str(s.timestamp))}`].filter(Boolean).join(' · ');return `<li>${pub?`<span class="source-pub">${pub}</span>`:''}${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${title}</a>`:`<span>${title}</span>`}${meta?`<span class="source-meta">${meta}</span>`:''}</li>`});
 const body=sec('얻는 방법',v.how_to_get_ko)+sec('조건',v.conditions_ko)+sec('참고',v.notes_ko)+sec('위치 대조',v.location_basis_ko);
 if(!body&&!sources.length)return '';
 return `<section class="verified" data-status="${esc(str(v.status))}">${body}${sources.length?`<h3>출처 ${sources.length}개</h3><ol class="verified-sources">${sources.join('')}</ol>`:''}<p class="verified-meta">${str(v.checked_at)?`확인일 ${esc(str(v.checked_at))} · `:''}${v.human_reviewed===true?'사람이 검토했어요.':'공개 공략 출처를 AI가 읽고 요약했어요. 사람이 게임에서 확인하기 전이에요.'}</p></section>`}
