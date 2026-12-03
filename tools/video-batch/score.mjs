// Scores a batch run against pilot-labels.json (manual review).
// Usage: node tools/video-batch/score.mjs [model]   (reads .cache/evaluation-<model>.json)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const model=process.argv[2]||'gemini-3.5-flash-lite',only=process.argv[3]||'';
const evals=JSON.parse(fs.readFileSync(path.join(HERE,`.cache/evaluation-${model}.json`),'utf8'));
const labels=JSON.parse(fs.readFileSync(path.join(HERE,'pilot-labels.json'),'utf8')).labels;
const ok=p=>(g=>g===null?[]:Array.isArray(g)?g:[g]);
let n=0,reading={agree:0,other:0,na:0},auto=0,autoRight=0,autoWrong=[],autoUnknown=0,goldPins=0,found=0,missed=[],pendingLinked=0;
for(const e of evals){if(e.error)continue;const L=labels[e.video.id];if(!L||(only&&L.set!==only))continue;n++;reading[L.reading]++;
 const gold=L.pin,pid=e.link.place_ids[0]||null,known=gold!=='?',right=known&&(gold===null?false:ok()(gold).includes(pid));
 if(known&&gold!==null)goldPins++;
 if(e.link.status==='auto'){auto++;if(!known)autoUnknown++;else if(right)autoRight++;else autoWrong.push(`${e.video.id} ${e.model} -> ${pid} (정답 ${JSON.stringify(gold)})`)}
 if(known&&gold!==null){if(e.link.status==='auto'&&right)found++;else missed.push(`${e.video.id} ${e.model} (${e.link.status} ${pid||'-'})`)}
}
const pct=(a,b)=>b?`${Math.round(100*a/b)}%`:'-';
console.log(`model ${model}${only?' ['+only+']':''}: ${n} videos labelled`);
console.log(`reading vs verified.json: agree ${reading.agree}, other spot ${reading.other}, no record ${reading.na}  (agree ${pct(reading.agree,reading.agree+reading.other)} of comparable)`);
console.log(`auto links: ${auto} (right ${autoRight}, wrong ${autoWrong.length}, unknown ${autoUnknown}) precision ${pct(autoRight,autoRight+autoWrong.length)}`);
console.log(`coverage: ${found}/${goldPins} videos with a known correct pin were auto-linked to it (${pct(found,goldPins)})`);
if(autoWrong.length)console.log('wrong:\n  '+autoWrong.join('\n  '));
if(missed.length)console.log('missed:\n  '+missed.join('\n  '));
