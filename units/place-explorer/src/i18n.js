// Interface language. Korean is the default; English is opt-in. Choice order: ?lang= in the URL, then the saved
// choice (localStorage 'leonida.lang'), then Korean. index.html sets <html lang> early with the same rule so the
// loading screen shows the right language before any module runs.
// Static markup is labelled with data-i18n="key" (text), data-i18n-html="key" (trusted markup from messages.js)
// and data-i18n-attr="attr:key,attr:key"; applyStatic() fills them. Dynamic text calls t().
import {MESSAGES} from './messages.js';
export const LANGS=['ko','en'];
const KEY='leonida.lang';
function pick(){const q=new URL(location.href).searchParams.get('lang');if(LANGS.includes(q))return q;try{const s=JSON.parse(localStorage.getItem(KEY));if(LANGS.includes(s))return s}catch{}return 'ko'}
export let lang=pick();
export const isKo=()=>lang==='ko';
export function t(key,vars){let s=MESSAGES[lang]?.[key]??MESSAGES.ko[key]??key;if(vars)s=s.replace(/\{(\w+)\}/g,(m,k)=>k in vars?String(vars[k]):m);return s}
// Saves the choice and keeps a ?lang= in the address (if there is one) in step with it.
export function setLang(l){if(!LANGS.includes(l))return;lang=l;try{localStorage.setItem(KEY,JSON.stringify(l))}catch{}const u=new URL(location.href);if(u.searchParams.has('lang')){u.searchParams.set('lang',l);history.replaceState(history.state,'',u)}applyStatic()}
export function applyStatic(root=document){document.documentElement.lang=lang;
 for(const el of root.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
 for(const el of root.querySelectorAll('[data-i18n-html]'))el.innerHTML=t(el.dataset.i18nHtml);
 for(const el of root.querySelectorAll('[data-i18n-attr]'))for(const pair of el.dataset.i18nAttr.split(',')){const [a,k]=pair.split(':');el.setAttribute(a,t(k))}}
