// Cross-check: re-read some videos with a second model and compare the location with the first model.
// Usage: GEMINI_MODEL=<model> node tools/video-batch/cross.mjs id1 id2 ...   (cached per model like run.mjs)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {analyze,MODEL} from './analyze.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),dir=path.join(HERE,'.cache/analysis',MODEL);fs.mkdirSync(dir,{recursive:true});
const base=path.join(HERE,'.cache/analysis/gemini-3.5-flash-lite');
for(const id of process.argv.slice(2)){
 const f=path.join(dir,id+'.json');let r;
 try{r=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{...(await analyze(id)),model:MODEL};fs.writeFileSync(f,JSON.stringify(r,null,1))}
 catch(e){console.log(id,'FAILED',e.message.split('\n')[0]);if(e.daily)break;continue}
 const b=JSON.parse(fs.readFileSync(path.join(base,id+'.json'),'utf8')).result,a=r.result;
 console.log(`${id}\n  lite : ${b.items.join('/')} | ${b.area} | ${b.location_desc}\n  ${MODEL.replace('gemini-','')}: ${a.items.join('/')} | ${a.area} | ${a.location_desc}`);
}
