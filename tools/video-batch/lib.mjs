// Shared helpers for the video batch. Keys are read from ~/.config/leonida/keys.env (outside the repo)
// and sent only in request headers, never in URLs or logs.
import fs from 'node:fs';import https from 'node:https';import os from 'node:os';import path from 'node:path';
export function loadKeys(){const f=path.join(os.homedir(),'.config/leonida/keys.env');const out={};
 for(const line of fs.readFileSync(f,'utf8').split('\n')){const m=line.match(/^\s*([A-Z_]+)\s*=\s*["']?([^"'\s]+)["']?\s*$/);if(m)out[m[1]]=m[2]}
 if(!out.YOUTUBE_API_KEY||!out.GEMINI_API_KEY)throw Error('keys.env must define YOUTUBE_API_KEY and GEMINI_API_KEY');return out}
const KEYS=loadKeys();
const redact=s=>String(s).split(KEYS.YOUTUBE_API_KEY).join('***').split(KEYS.GEMINI_API_KEY).join('***');
export async function yt(endpoint,params){const u=new URL('https://www.googleapis.com/youtube/v3/'+endpoint);for(const[k,v]of Object.entries(params))if(v!==undefined)u.searchParams.set(k,v);
 const r=await fetch(u,{headers:{'X-Goog-Api-Key':KEYS.YOUTUBE_API_KEY}});const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(`YouTube ${endpoint} ${r.status}: ${redact(j.error?.message||'')}`);return j}
// Video analysis can take more than 5 minutes before the first byte, longer than fetch's built-in header
// timeout, so this uses node:https with a 15-minute limit. Network errors, 429 and 5xx are retried with backoff.
function post(url,headers,body,timeoutMs=15*60e3){return new Promise((res,rej)=>{
 const r=https.request(url,{method:'POST',headers:{...headers,'content-length':Buffer.byteLength(body)}},resp=>{let d='';resp.setEncoding('utf8');resp.on('data',c=>d+=c);resp.on('end',()=>res({status:resp.statusCode,text:d}))});
 r.setTimeout(timeoutMs,()=>r.destroy(Error('timeout after '+timeoutMs/1000+'s')));r.on('error',rej);r.end(body)})}
export async function gemini(model,body,{retries=4}={}){for(let i=0;;i++){
 let status=0,j={},err='';
 try{const r=await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{'x-goog-api-key':KEYS.GEMINI_API_KEY,'content-type':'application/json'},JSON.stringify(body));
  status=r.status;try{j=JSON.parse(r.text)}catch{}if(status===200)return j;err=j.error?.message||''}
 catch(e){err=e.message}
 const daily=status===429&&/per day/i.test(err);   // daily quota: retrying only burns more requests
 if(!daily&&(status===0||status===429||status>=500)&&i<retries){const wait=Math.min(90,15*2**i);console.warn(`  gemini ${status||'network'} (${redact(err).slice(0,80)}), retry in ${wait}s`);await new Promise(s=>setTimeout(s,wait*1000));continue}
 throw Object.assign(Error(`Gemini ${status||'network'}: ${redact(err)}`),{daily})}}
export async function geminiModels(){const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':KEYS.GEMINI_API_KEY}});const j=await r.json();if(!r.ok)throw Error('Gemini models '+r.status+': '+redact(j.error?.message||''));return j.models||[]}
