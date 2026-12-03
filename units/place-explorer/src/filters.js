// Sub-kind filter (backlog 1-3). kindSel: Map group -> Set of chosen kinds. No entry (or an empty set) means
// every kind of that group, which is the default. Choosing a kind while a group shows "전체" narrows it to that kind;
// further kinds are added; removing the last one returns the group to "전체".
import {groups} from './catalog.js';
import {kindLabel,groupLabel} from './place-text.js';
import {t} from './i18n.js';
import {esc} from '../../shared/src/dom.js';
// group -> [[kind,count],...] sorted by count, largest first.
export function kindIndex(rows){const by={};for(const r of rows){const g=by[r.group]??={};g[r.kind]=(g[r.kind]||0)+1}return Object.fromEntries(Object.entries(by).map(([g,o])=>[g,Object.entries(o).sort((a,b)=>b[1]-a[1])]))}
export const kindAllowed=(kindSel,r)=>{const s=kindSel.get(r.group);return !s||!s.size||s.has(r.kind)};
export function toggleKind(kindSel,group,kind){const s=kindSel.get(group);if(!s||!s.size){kindSel.set(group,new Set([kind]));return}s.has(kind)?s.delete(kind):s.add(kind);if(!s.size)kindSel.delete(group)}
// Chips for every enabled group that has more than one kind.
export function kindPanelHTML(index,enabled,kindSel){return groups.filter(g=>enabled.has(g.id)&&(index[g.id]||[]).length>1).map(g=>{const s=kindSel.get(g.id),all=!s||!s.size;return `<div class="kind-group" data-kind-group="${g.id}" style="--cat:${g.color}"><div class="kind-group-name">${esc(groupLabel(g))}</div><div class="kind-chips"><button class="kind-chip" data-kind-all="${g.id}" aria-pressed="${all}">${t('kinds.all')}</button>${index[g.id].map(([k,n])=>`<button class="kind-chip" data-kind="${esc(k)}" data-kind-of="${g.id}" aria-pressed="${!all&&s.has(k)}">${esc(kindLabel(k))}<span>${n.toLocaleString()}</span></button>`).join('')}</div></div>`}).join('')}
export function kindSummary(enabled,kindSel){let n=0;for(const [g,s] of kindSel)if(enabled.has(g))n+=s.size;return n?t('kinds.selected',{n}):t('kinds.all')}
