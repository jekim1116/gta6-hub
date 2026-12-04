// Video review tool (browser). See server.py for what each button writes.
import {suggest,unknownNames,learn,fromLabels,norm} from '/gazetteer.mjs';
import {GEOMETRY_IS_XY,toLngLat,toXY,makePlace,placeXY,placeKinds,GROUPS,inBounds,newPlaceId,REUSE_RADIUS} from '/schema.mjs';

const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(p,body)=>{const r=await fetch(p,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||r.status);return j};
const getData=f=>fetch('/data/'+f).then(r=>r.ok?r.json():null).catch(()=>null);
let toastT;const toast=(m,err)=>{const t=$('#toast');t.textContent=m;t.className='on'+(err?' err':'');clearTimeout(toastT);toastT=setTimeout(()=>t.className='',2600)};
const STATUS_KO={new:'대기',approved:'승인',rejected:'거절'};

const S={items:[],gaz:[],places:[],filter:'new',qual:'all',q:'',cur:null,pick:null,pickFrom:null,names:[],map:null,learned:[],extra:[]};window.__review=S;   // for tests and the console

// ---------- map ----------
function toFC(geo){if(!geo)return {type:'FeatureCollection',features:[]};if(!GEOMETRY_IS_XY)return geo;
 const conv=c=>typeof c[0]==='number'?toLngLat(c):c.map(conv);
 return {...geo,features:geo.features.map(f=>({...f,geometry:{...f.geometry,coordinates:conv(f.geometry.coordinates)}}))}}
const pointsFC=list=>({type:'FeatureCollection',features:list.map(([xy,props])=>({type:'Feature',properties:props||{},geometry:{type:'Point',coordinates:toLngLat(xy)}}))});

async function initMap(){
 const [land,surface,roads,rails,labels]=await Promise.all(['land.json','surface.json','roads.json','rails.json','labels.json'].map(getData));
 const map=S.map=new maplibregl.Map({container:'map',attributionControl:false,style:{version:8,sources:{
   land:{type:'geojson',data:toFC(land)},surface:{type:'geojson',data:toFC(surface)},roads:{type:'geojson',data:toFC(roads)},rails:{type:'geojson',data:toFC(rails)},
   places:{type:'geojson',data:pointsFC([])},sugg:{type:'geojson',data:pointsFC([])},pick:{type:'geojson',data:pointsFC([])},ai:{type:'geojson',data:pointsFC([])}},
  layers:[{id:'bg',type:'background',paint:{'background-color':'#aacff0'}},
   // Water tones run under the land, as on the site (units/map-renderer/src/map-style.js): bays, lakes and rivers show as water.
   {id:'shallow',type:'fill',source:'surface',filter:['==',['get','layer'],'shallow'],paint:{'fill-color':'#b3d4f1'}},
   {id:'shore',type:'fill',source:'surface',filter:['==',['get','layer'],'shore'],paint:{'fill-color':'#c9e3f7'}},
   {id:'land',type:'fill',source:'land',paint:{'fill-color':'#f5f5f3'}},
   {id:'surface',type:'fill',source:'surface',filter:['!',['in',['get','layer'],['literal',['shallow','shore']]]],paint:{'fill-color':['match',['get','layer'],'park','#cbe5b4','building','#e8e8e7','sand','#f3ead2','#efefed']}},
   {id:'rails',type:'line',source:'rails',paint:{'line-color':'#9c9c9c','line-width':1}},
   {id:'roads',type:'line',source:'roads',paint:{'line-color':['match',['get','kind'],'highway','#f7c58b','main','#fde5a3','#ffffff'],'line-width':['interpolate',['linear'],['zoom'],2,.6,8,4]}},
   {id:'places',type:'circle',source:'places',paint:{'circle-radius':4,'circle-color':'#ffffff','circle-stroke-color':'#666','circle-stroke-width':1.5}},
   {id:'sugg',type:'circle',source:'sugg',paint:{'circle-radius':['match',['get','kind'],'county',40,'district',22,'street',14,10],'circle-color':'#ffb020','circle-opacity':.18,'circle-stroke-color':'#e08a00','circle-stroke-width':1.5}},
   {id:'ai',type:'circle',source:'ai',paint:{'circle-radius':18,'circle-color':'#e0457b','circle-opacity':.08,'circle-stroke-color':'#e0457b','circle-stroke-width':2}},
   {id:'pick',type:'circle',source:'pick',paint:{'circle-radius':7,'circle-color':'#1ec800','circle-stroke-color':'#fff','circle-stroke-width':2.5}}]},
  center:[0,0],zoom:2,maxPitch:0,dragRotate:false});
 map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
 await new Promise(r=>map.on('load',r));
 const bounds=bboxOf(toFC(land));if(bounds)map.fitBounds(bounds,{padding:20,animate:false});
 for(const e of fromLabels(labels||[])){const el=document.createElement('div');el.className='label-marker';el.textContent=e.name;new maplibregl.Marker({element:el}).setLngLat(toLngLat(e.points[0])).addTo(map)}
 map.on('click',e=>{if(!S.cur||S.cur.review.status!=='new')return;S.pick=toXY([e.lngLat.lng,e.lngLat.lat]);S.pickFrom='reviewer';renderPick();renderPanel()});
 map.getCanvas().style.cursor='crosshair';
}
function bboxOf(fc){let b=[Infinity,Infinity,-Infinity,-Infinity];const walk=c=>{if(typeof c[0]==='number'){b=[Math.min(b[0],c[0]),Math.min(b[1],c[1]),Math.max(b[2],c[0]),Math.max(b[3],c[1])]}else c.forEach(walk)};for(const f of fc.features||[])walk(f.geometry.coordinates);return isFinite(b[0])?[[b[0],b[1]],[b[2],b[3]]]:null}
function renderPlaces(){S.map?.getSource('places')?.setData(pointsFC(S.places.map(p=>[placeXY(p),{id:p.id}])))}
function renderPick(){S.map?.getSource('pick')?.setData(pointsFC(S.pick?[[S.pick]]:[]))}
// The AI-read map position (tools/video-batch/locate.mjs), when good enough to start from.
const aiPoint=x=>x?.located&&x.located.point&&x.located.quality!=='poor'?x.located.point:null;
function renderAi(){S.map?.getSource('ai')?.setData(pointsFC(aiPoint(S.cur)?[[aiPoint(S.cur)]]:[]))}
// Names beyond the poster: confirmed by reviewers (gazetteer, source review) and learned by AI from 2+ videos
// (map-labels.json, re-learned by the server after every approve/reset). Different looks so nobody mistakes one for the other.
function renderExtraLabels(){if(!S.map)return;S.extra.forEach(m=>m.remove());S.extra=[];
 const add=(name,xy,cls)=>{const el=document.createElement('div');el.className='label-marker '+cls;el.textContent=name;S.extra.push(new maplibregl.Marker({element:el}).setLngLat(toLngLat(xy)).addTo(S.map))};
 for(const e of S.gaz)if(e.source?.type==='review'&&e.status==='approved'&&e.points?.length){const n=e.points.length;add(e.name,[e.points.reduce((t,p)=>t+p[0],0)/n,e.points.reduce((t,p)=>t+p[1],0)/n],'reviewed')}
 const known=new Set(S.gaz.map(e=>norm(e.name)));
 let n=0;for(const l of S.learned)if(!known.has(norm(l.name))){add(l.name,[l.x,l.y],'learned');n++}
 $('#legend-learned')&&($('#legend-learned').textContent=n?`AI가 읽은 지명 ${n} (검토 전)`:'AI가 읽은 지명 (아직 없음)')}
async function refreshLearned(){try{const [m,q]=await Promise.all([api('/api/map-labels'),api('/api/queue')]);S.learned=m.labels||[];
 const loc=new Map((q.items||[]).map(x=>[x.id,x.located]));for(const x of S.items)if(loc.get(x.id))x.located=loc.get(x.id);
 renderExtraLabels();renderList()}catch{}}
S.refreshLearned=()=>refreshLearned();   // for tests
function renderSugg(list){S.map?.getSource('sugg')?.setData(pointsFC(list.map(s=>[s.point,{kind:s.kind}])))}

// ---------- queue ----------
// Locate quality of a queue item: good | fair | poor, or none when there was no map scene to read.
const qualOf=x=>x.located?.quality||'none';
const byStatus=x=>S.filter==='all'||x.review.status===S.filter;
function visible(){const q=norm(S.q);return S.items.filter(x=>byStatus(x)&&(S.qual==='all'||qualOf(x)===S.qual)&&(!q||norm([x.title,x.topic,x.channel].join(' ')).includes(q)))}
function renderList(){
 const c=s=>S.items.filter(x=>x.review.status===s).length;
 const QL={all:'위치 전체',good:'좋음',fair:'보통',poor:'못 읽음',impossible:'불가능',none:'지도 없음'};
 document.querySelectorAll('[data-qual]').forEach(b=>{const k=b.dataset.qual;b.textContent=`${QL[k]} ${S.items.filter(x=>byStatus(x)&&(k==='all'||qualOf(x)===k)).length}`});
 $('#counts').textContent=`대기 ${c('new')} · 승인 ${c('approved')} · 거절 ${c('rejected')} · 장소 ${S.places.length} · 지명 ${S.gaz.filter(e=>e.status==='approved').length}`;
 $('#list').innerHTML=visible().map(x=>{const a=x.analysis;return `<li data-id="${esc(x.id)}" class="${S.cur?.id===x.id?'on':''}">
  <img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(x.id)}/mqdefault.jpg">
  <div><div class="t">${esc(x.title)}</div><div class="m">${esc(x.topic)} · ${esc(x.channel)}</div>
  <div class="m">${x.item_match?'<span class="tag ok">차종 일치</span>':'<span class="tag warn">차종 다름</span>'}${a.shows_map?'<span class="tag ok">지도 장면</span>':'<span class="tag">지도 없음</span>'}${aiPoint(x)?`<span class="tag ${x.located.quality==='good'?'ok':'warn'}">위치 읽음</span>`:''}${x.review.status!=='new'?`<span class="tag ${x.review.status==='approved'?'ok':'no'}">${STATUS_KO[x.review.status]}</span>`:''}</div></div></li>`}).join('')||'<li class="m" style="display:block">해당하는 영상이 없어요.</li>';
}
function select(id){S.cur=S.items.find(x=>x.id===id)||null;
 const ai=S.cur?.review.status==='new'?aiPoint(S.cur):null;S.pick=S.cur?.review.point||ai||null;S.pickFrom=S.cur?.review.point?null:ai?'ai':null;S.names=S.cur?unknownNames(S.cur.analysis,S.gaz).map(n=>({...n,on:true})):[];
 renderList();renderPick();renderAi();renderPanel();document.querySelector(`#list li[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest'});
 const sg=S.cur?suggest(S.cur.analysis,S.gaz):[];renderSugg(sg);
 const focus=S.pick||sg[0]?.point;if(focus&&S.map)S.map.flyTo({center:toLngLat(focus),zoom:S.pick?5.5:Math.max(S.map.getZoom(),sg[0]?.kind==='district'?4.5:5.5)});
}
function step(d){const v=visible();if(!v.length)return;const i=v.findIndex(x=>x.id===S.cur?.id);select(v[Math.max(0,Math.min(v.length-1,i<0?0:i+d))].id)}

// ---------- panel ----------
const QUALITY_KO={good:'좋음',fair:'보통',poor:'못 읽음',impossible:'불가능'};
function locatedBox(x){const L=x.located;if(!L)return x.analysis.map_scene_s==null?'':'<fieldset><legend>AI가 읽은 위치</legend><div class="note">아직 읽지 않았어요 (locate.mjs).</div></fieldset>';
 const used=L.anchors.filter(a=>a.used).map(a=>a.name),unused=L.anchors.filter(a=>!a.used).map(a=>a.name);
 return `<fieldset class="located"><legend>AI가 읽은 위치 · 검토 전 <span class="tag ${L.quality==='good'?'ok':L.quality==='fair'?'warn':'no'}">${QUALITY_KO[L.quality]}</span></legend>
  ${L.quality==='impossible'?`<div class="note">이 영상의 지도로는 위치를 정할 수 없어요: ${esc(L.reason||'')}. 영상을 보고 직접 찍어 주세요.</div>`:L.point&&L.quality!=='poor'?`<div>x ${L.point[0]}, y ${L.point[1]} <button type="button" data-act="use-ai">이 위치로</button></div>`:`<div class="note">영상 속 지도에서 위치를 계산하지 못했어요. 영상을 보고 직접 찍어 주세요.${L.point?` (참고: x ${L.point[0]}, y ${L.point[1]})`:''}</div>`}
  <div class="note">맞춘 지명: ${esc(used.join(', ')||'없음')}${unused.length?` · 버린 지명: ${esc(unused.join(', '))}`:''}${L.rms!=null?` · 오차 ${L.rms}`:''}</div>
  ${L.clip_s?`<div class="note"><a href="#" data-play="${L.clip_s[0]}" data-end="${L.clip_s[1]}">읽은 장면 ${L.clip_s[0]}~${L.clip_s[1]}초 보기</a></div>`:''}</fieldset>`}
const nearby=()=>S.pick?S.places.map(p=>({p,d:Math.hypot(placeXY(p)[0]-S.pick[0],placeXY(p)[1]-S.pick[1])})).filter(x=>x.d<=REUSE_RADIUS).sort((a,b)=>a.d-b.d):[];
function renderPanel(){
 const x=S.cur,P=$('#panel');if(!x){P.innerHTML='<p class="empty">왼쪽에서 영상을 고르세요.</p>';return}
 const a=x.analysis,sg=suggest(a,S.gaz),near=nearby(),st=x.review.status;
 const rows=[['AI가 본 위치',a.location_ko||a.location_desc],['지역·지명',[a.area,...a.landmarks].filter(Boolean).join(' · ')],['AI가 본 항목',a.items.join(', ')],['얻는 방법',a.how_to_get_ko],['지도 위치',a.map_position],['근거',a.evidence],['신뢰도',a.confidence]].filter(r=>r[1]!==''&&r[1]!=null);
 P.innerHTML=`<div class="player" id="player"><img alt="" src="https://i.ytimg.com/vi/${esc(x.id)}/hqdefault.jpg"><button data-play="0" aria-label="재생">▶</button></div>
  <h2>${esc(x.title)}</h2><div class="sub">${esc(x.channel)} · ${esc(x.published)} · ${x.duration_s}초 · 주제 <b>${esc(x.topic)}</b>
   ${a.map_scene_s!=null?` · <a href="#" data-play="${a.map_scene_s}">지도 장면 ${a.map_scene_s}초부터</a>`:''} · <a href="https://www.youtube.com/watch?v=${esc(x.id)}" target="_blank" rel="noopener">YouTube</a></div>
  ${locatedBox(x)}
  <dl><div class="ai">AI 분석 · 검토 전 (${esc(a.model)})</div>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  ${st!=='new'?`<div class="status ${st}">${STATUS_KO[st]} ${esc(x.review.reviewed_at||'')}${x.review.place_id?` · 장소 <b>${esc(x.review.place_id)}</b>`:''}${x.review.reason?` · ${esc(x.review.reason)}`:''}</div>
   <div class="actions"><button data-act="reset">되돌리기 (대기로)</button></div>`:`
  <fieldset class="sugg"><legend>지명 사전 제안 ${sg.length?'':'(없음)'}</legend>${sg.map((s,i)=>`<button data-sugg="${i}">${esc(s.entry.name)} <span class="tag">${s.kind}</span> ← "${esc(s.phrase)}"</button>`).join('')||'<div class="note">영상의 지명이 사전에 없어요. 영상의 지도 장면을 보고 직접 찍어 주세요.</div>'}</fieldset>
  <fieldset><legend>위치</legend><div class="pick ${S.pick&&inBounds(S.pick)?'':'none'}">${!S.pick?'지도를 클릭해 정확한 위치를 찍어 주세요.':inBounds(S.pick)?`${S.pickFrom==='ai'?'AI가 읽은 위치':'찍은 위치'} x ${S.pick[0].toFixed(1)}, y ${S.pick[1].toFixed(1)}${S.pickFrom==='ai'?' — 영상 속 표시와 같으면 승인, 다르면 지도를 클릭하세요':''}`:'지도 범위 밖이에요. 섬 안쪽을 찍어 주세요.'}</div>
   ${near.length?`<label>근처 기존 장소 <select id="reuse"><option value="">새 장소 만들기</option>${near.map(({p,d})=>`<option value="${esc(p.id)}">${esc(p.name)} (${d.toFixed(1)})</option>`).join('')}</select></label>`:''}
   <div id="newPlace"><label>장소 이름 <input type="text" id="pname" value="${esc(x.topic)}"></label>
   <div class="row"><label>분류 <select id="pgroup">${GROUPS.map(([k,v])=>`<option value="${k}" ${k===x.category?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>종류 <select id="pkind">${placeKinds(x.category).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label></div></div>
  </fieldset>
  <fieldset class="names"><legend>이 위치에 지명 등록 ${S.names.length?'':'(새 지명 없음)'}</legend>${S.names.map((n,i)=>`<label><input type="checkbox" data-name="${i}" ${n.on?'checked':''}><span>${esc(n.name)}</span><select data-kind="${i}">${['district','landmark','street','county'].map(k=>`<option ${k===n.kind?'selected':''}>${k}</option>`).join('')}</select></label>`).join('')}
   <div class="note">동네(district)는 넓은 범위, 랜드마크·거리는 이 점 근처로 쓰입니다. 위치가 영상과 맞을 때만 체크하세요.</div></fieldset>
  <label>메모 <input type="text" id="note" placeholder="선택"></label>
  <div class="actions"><button class="approve" data-act="approve" ${S.pick&&inBounds(S.pick)?'':'disabled'}>승인 <kbd>A</kbd></button><button class="reject" data-act="reject">거절 <kbd>R</kbd></button><button data-act="next">다음 <kbd>J</kbd></button></div>`}`;
}
function play(start,end){const x=S.cur;$('#player').innerHTML=`<iframe allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="${esc(x.title)}" src="https://www.youtube-nocookie.com/embed/${esc(x.id)}?start=${start|0}${end?`&end=${end|0}`:''}&autoplay=1&playsinline=1&rel=0"></iframe>`}

async function approve(){
 const x=S.cur;if(!x||!S.pick||!inBounds(S.pick))return toast('지도 안쪽에 위치를 먼저 찍어 주세요',true);
 const reuse=$('#reuse')?.value||'';
 const names=S.names.filter(n=>n.on);
 const gaz=names.length?learn(S.gaz,names,S.pick,x.id,new Date().toISOString().slice(0,10)):null;
 const body={video_id:x.id,point:S.pick,located_by:S.pickFrom==='ai'?'ai':'reviewer',note:$('#note').value.trim(),gazetteer:gaz||undefined};
 if(reuse)body.place_id=reuse;
 else body.new_place=makePlace({id:newPlaceId($('#pname').value,S.places),name:$('#pname').value.trim(),group:$('#pgroup').value,kind:$('#pkind').value,xy:S.pick,video:x});
 try{const r=await api('/api/approve',body);if(gaz)S.gaz=gaz;if(body.new_place)S.places.push({...body.new_place,created_by_video:x.id});
  x.review={status:'approved',place_id:r.place_id,created_place:r.created_place,point:S.pick,located_by:body.located_by,reviewed_at:new Date().toISOString().slice(0,10)};
  toast(`승인: ${r.place_id}${names.length?` · 지명 ${names.length}개 등록`:''}`);renderPlaces();step(1);renderList();refreshLearned()}
 catch(e){toast('승인 실패: '+e.message,true)}
}
async function reject(){const x=S.cur;if(!x)return;const reason=prompt('거절 이유 (선택)','')??null;if(reason===null)return;
 try{await api('/api/reject',{video_id:x.id,reason});x.review={status:'rejected',reason,reviewed_at:new Date().toISOString().slice(0,10)};toast('거절했어요');step(1);renderList()}catch(e){toast('거절 실패: '+e.message,true)}}
async function reset(){const x=S.cur;if(!x||!confirm('대기 상태로 되돌릴까요? 승인했다면 사이트의 영상 연결과, 이 영상이 만든 장소(다른 영상이 쓰지 않으면)를 지웁니다. 등록한 지명은 남습니다.'))return;
 try{const r=await api('/api/reset',{video_id:x.id});if(r.removed_place)S.places=S.places.filter(p=>p.id!==r.removed_place);x.review={status:'new'};renderPlaces();select(x.id);toast('되돌렸어요');refreshLearned()}catch(e){toast('실패: '+e.message,true)}}

// ---------- events ----------
document.addEventListener('click',e=>{const t=e.target.closest('[data-id],[data-play],[data-act],[data-sugg],[data-filter],[data-qual]');if(!t)return;
 if(t.dataset.id)select(t.dataset.id);
 else if(t.dataset.play!=null){e.preventDefault();play(+t.dataset.play,t.dataset.end?+t.dataset.end:0)}
 else if(t.dataset.filter){S.filter=t.dataset.filter;t.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===t));renderList()}
 else if(t.dataset.qual){S.qual=t.dataset.qual;t.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===t));renderList()}
 else if(t.dataset.sugg!=null){const s=suggest(S.cur.analysis,S.gaz)[+t.dataset.sugg];S.map.flyTo({center:toLngLat(s.point),zoom:s.kind==='district'?5:6.5});toast('제안 위치로 이동했어요. 정확한 지점을 클릭하세요')}
 else if(t.dataset.act==='approve')approve();else if(t.dataset.act==='reject')reject();else if(t.dataset.act==='reset')reset();else if(t.dataset.act==='next')step(1);
 else if(t.dataset.act==='use-ai'&&aiPoint(S.cur)){S.pick=aiPoint(S.cur);S.pickFrom='ai';renderPick();renderPanel();S.map.flyTo({center:toLngLat(S.pick),zoom:5.5})}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.name!=null)S.names[+t.dataset.name].on=t.checked;if(t.dataset.kind!=null)S.names[+t.dataset.kind].kind=t.value;if(t.id==='reuse')$('#newPlace').hidden=!!t.value;if(t.id==='pgroup')$('#pkind').innerHTML=placeKinds(t.value).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')});
$('#q').addEventListener('input',e=>{S.q=e.target.value;renderList()});
document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.metaKey||e.ctrlKey)return;
 const k=e.key.toLowerCase();if(k==='j')step(1);else if(k==='k')step(-1);else if(k==='a'&&S.cur?.review.status==='new')approve();else if(k==='r'&&S.cur?.review.status==='new')reject()});

// ---------- start ----------
(async()=>{
 const [q,g,places,labels,status]=await Promise.all([api('/api/queue'),api('/api/gazetteer'),getData('locations.json'),getData('labels.json'),api('/api/status')]);
 S.items=q.items||[];S.gaz=g.entries||[];S.places=Array.isArray(places)?places:(places?.locations||[]);
 if(!S.gaz.length&&labels){S.gaz=fromLabels(labels);if(S.gaz.length){await api('/api/gazetteer',{entries:S.gaz});toast(`포스터 지명 ${S.gaz.length}개로 지명 사전을 만들었어요`)}}
 if(!status.files.includes('land.json'))toast('지도 파일이 아직 없어요: '+status.data_dir,true);
 renderList();await initMap();renderPlaces();
 $('#map').insertAdjacentHTML('beforeend','<div id="legend"><span class="lg poster">포스터 지명</span><span class="lg reviewed">검토로 확인한 지명</span><span class="lg learned" id="legend-learned">AI가 읽은 지명</span></div>');
 refreshLearned();
})();
