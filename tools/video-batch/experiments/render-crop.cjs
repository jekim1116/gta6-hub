// Experiment 2026-12-03 (not used by the pipeline): see aidlc-docs/construction/video-batch/review-tool.md, terrain matching.
// Render a north-up crop of OUR map (poster geometry + poster labels) centred on map x,y, half-size h units, 1000x1000 px.
// pixel (px,py) -> map (x+(px-500)*h/500, y+(py-500)*h/500)
const {chromium}=require(require('path').resolve(__dirname,'../../../tests/e2e/node_modules/playwright'));
(async()=>{const jobs=JSON.parse(process.argv[2]);const b=await chromium.launch({channel:'chrome'});const p=await b.newPage({viewport:{width:1000,height:1000}});
await p.goto('http://127.0.0.1:8095/');await p.waitForFunction(()=>window.__review?.map?.loaded());
await p.addStyleTag({content:'#queue,#panel,.maplibregl-ctrl{display:none!important} body{display:block!important} #map{position:fixed!important;inset:0;width:1000px!important;height:1000px!important}'});
await p.evaluate(()=>{const m=__review.map;m.resize();for(const l of ['places','sugg','pick','ai'])m.setLayoutProperty(l,'visibility','none')});
for(const [name,x,y,h] of jobs){await p.evaluate(([x,y,h])=>{const m=__review.map,ll=[x*360/1024-180,Math.atan(Math.sinh(Math.PI*(1-2*y/1024)))*180/Math.PI];m.jumpTo({center:ll,zoom:1+Math.log2(500/h)})},[x,y,h]);
 await p.waitForTimeout(1200);await p.screenshot({path:`${process.env.OUT||'.cache/terrain/terrain'}/${name}.png`})}
await b.close()})();
