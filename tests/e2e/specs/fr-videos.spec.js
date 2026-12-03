// YouTube 영상 연결: 썸네일 격자, 위쪽 플레이어 자리(click-to-load 공식 임베드), AI 분석 요약, 지도 연동, 상세 영상 줄.
// videos.json은 page.route로 가짜 데이터를 넣고, YouTube·Google 쪽 요청은 모두 막는다(테스트가 외부로 나가지 않게).
const {expect,test,rows,ready,DEFAULT_COUNT}=require('./helpers');
const veh=rows.find(r=>r.group==='vehicles');
const veh2=rows.find(r=>r.group==='vehicles'&&r.id!==veh.id);
const wpn=rows.find(r=>r.group==='weapons');
const sec=rows.find(r=>r.group==='secrets');
const XSS='<script>window.__xss=1</script><img src=x onerror="window.__xss=2">무기 영상';
const ID=i=>String.fromCharCode(65+i).repeat(11);                               // AAAAAAAAAAA, BBBBBBBBBBB, ...
const v=(id,o)=>({id,title:'',channel:'테스트 채널',published:'2026-11-25',duration_s:60,format:'video',start_s:0,category:'vehicles',place_ids:[],item_name:'',link_method:'manual',status:'approved',fetched_at:'2026-12-01',...o});
const ANALYSIS={item:'P-996 Lazer',location_desc:'North runway of the air station',location_ko:'공군기지 북쪽 활주로',area:'',landmarks:['Mile Zero Air Station'],map_scene_s:12,how_to_get_ko:'정문을 지나 격납고 옆 전투기에 탄다',confidence:.82,match_reason:'same base and jet',model:'gemini-test',analyzed_at:'2026-12-03'};
const VIDEOS={version:1,updated:'2026-12-03',videos:[
  v(ID(0),{title:'Lazer 전투기 얻기',format:'short',start_s:5,category:'vehicles',place_ids:[veh.id,veh2.id],link_method:'ai',analysis:ANALYSIS}),
  v(ID(1),{title:XSS,category:'weapons',place_ids:[wpn.id],link_method:'auto',status:'auto',analysis:{...ANALYSIS,location_ko:'',map_scene_s:null,how_to_get_ko:'',confidence:.3}}),
  v(ID(2),{title:'PENDING 영상',category:'secrets',status:'pending',place_ids:[sec.id]}),
  v(ID(3),{title:'숨겨진 발견 영상',category:'secrets',place_ids:[sec.id]}),
  v(ID(4),{title:'장소 없는 영상',category:'secrets'}),                       // 지도와 연결되지 않은 영상은 어디에도 안 보인다
  v('bad id!',{title:'잘못된 ID',place_ids:[veh.id]}),
  ...[5,6,7,8,9,10].map(i=>v(ID(i),{title:`차량 영상 ${i}`,format:i%2?'short':'video',place_ids:[veh2.id]})),
]};
const SHOWN=9;                                                                  // 0,1,3 + 5..10
const external=/youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com|google\.com/;
async function setup(page,data=VIDEOS){
  const yt=[];
  await page.route(u=>external.test(u.hostname),route=>{yt.push(route.request().url());return route.abort()});
  if(data)await page.route('**/data/videos.json',route=>route.fulfill({json:data}));
  return yt;
}
const openPanel=async page=>{await page.locator('#videosBtn').click();await expect(page.locator('#videoPanel')).toBeVisible()};
const tile=(page,i,root='#videoPanel')=>page.locator(`${root} [data-video-select="${ID(i)}"]`);
const embed=(i,start)=>`https://www.youtube-nocookie.com/embed/${ID(i)}?start=${start}&autoplay=1&playsinline=1&rel=0`;

test.describe('영상 패널: 썸네일 격자',()=>{
  test.use({viewport:{width:1440,height:900}});
  test('2열 격자에 6개 이상이 스크롤 없이 보이고, 썸네일은 120×70 이상이며 재생 전에는 iframe이 없다',async({page})=>{
    const yt=await setup(page);
    await ready(page);
    await openPanel(page);
    const tiles=page.locator('#videoPanel .video-tile');
    await expect(tiles).toHaveCount(SHOWN);                                     // pending, 장소 없음, 잘못된 ID는 숨김
    await expect(page.locator(`[data-video-select="${ID(2)}"],[data-video-select="${ID(4)}"]`)).toHaveCount(0);
    const boxes=await tiles.evaluateAll(ts=>ts.map(t=>{const r=t.getBoundingClientRect(),th=t.querySelector('.video-thumb').getBoundingClientRect();return{x:Math.round(r.left),top:r.top,bottom:r.bottom,tw:th.width,thh:th.height}}));
    expect(new Set(boxes.map(b=>b.x)).size).toBe(2);                            // 2열
    const list=await page.locator('#videoList').boundingBox();
    expect(boxes.filter(b=>b.top>=list.y-1&&b.bottom<=list.y+list.height+1).length).toBeGreaterThanOrEqual(6);
    for(const b of boxes){expect(b.tw).toBeGreaterThanOrEqual(120);expect(b.thh).toBeGreaterThanOrEqual(70)}
    await expect(tile(page,0).locator('img')).toHaveAttribute('src',`https://i.ytimg.com/vi/${ID(0)}/hqdefault.jpg`);
    await expect(tile(page,0).locator('.video-tile-place')).toContainText(veh.name);
    await expect(tile(page,0).locator('.video-ai')).toHaveText('AI 분석 · 검토 전');
    await expect(tile(page,3).locator('.video-ai')).toHaveCount(0);           // 사람이 연결한 영상은 배지 없음
    await expect(page.locator('iframe')).toHaveCount(0);
    expect(yt.filter(u=>!/ytimg\.com/.test(u))).toEqual([]);                    // 미리보기 이미지 말고는 요청 없음
  });
  test('카드를 누르면 위쪽에 플레이어가 열리고, 분석 요약·지도 장면 재생·하나만 재생이 동작한다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await tile(page,0).click();
    const stage=page.locator('#videoStage');
    const frame=stage.locator('iframe');
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute('src',embed(0,5));
    await expect(frame).toHaveAttribute('allowfullscreen','');
    await expect(frame).toHaveAttribute('allow',/autoplay/);
    await expect(frame).toHaveAttribute('referrerpolicy','strict-origin-when-cross-origin');
    await expect(tile(page,0)).toHaveAttribute('aria-pressed','true');
    // 플레이어 자리는 격자 위에 있다
    const sb=await stage.boundingBox(),gb=await page.locator('#videoList').boundingBox();
    expect(sb.y+sb.height).toBeLessThanOrEqual(gb.y+1);
    const fb=await frame.boundingBox();
    expect(fb.width).toBeGreaterThanOrEqual(200);expect(fb.height).toBeGreaterThanOrEqual(200);
    expect(fb.height).toBeGreaterThan(fb.width);                               // Shorts는 세로(9:16)
    expect(fb.width).toBeLessThanOrEqual(300);
    expect(await page.evaluate(()=>{const f=document.querySelector('iframe'),r=f.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===f})).toBe(true);
    // 분석 요약
    await expect(stage.locator('.video-analysis')).toContainText('AI가 본 위치');
    await expect(stage.locator('.video-analysis')).toContainText('공군기지 북쪽 활주로');
    await expect(stage.locator('.video-analysis')).toContainText('P-996 Lazer');
    await expect(stage.locator('.video-analysis')).toContainText('정문을 지나 격납고 옆 전투기에 탄다');
    await expect(stage.locator('.video-analysis')).toContainText('높음');
    await expect(stage.locator('.video-badge')).toHaveText('AI 추정 · 검토 전');
    await expect(stage.locator('.video-place')).toContainText(veh.name);
    await expect(stage.locator('.video-place')).toContainText('외 1곳');
    await expect(stage.getByRole('link',{name:'YouTube에서 보기'})).toHaveAttribute('href',`https://www.youtube.com/shorts/${ID(0)}`);
    await expect(stage.locator('.video-notice').getByRole('link',{name:'YouTube 서비스 약관'})).toHaveAttribute('href','https://www.youtube.com/t/terms');
    await expect(stage.locator('.video-notice').getByRole('link',{name:'Google 개인정보처리방침'})).toHaveAttribute('href','https://policies.google.com/privacy');
    // 선택한 영상의 장소들이 지도에서 강조된다(선택 링)
    await expect(page.locator('#map')).toHaveAttribute('data-selection',`${veh.id} ${veh2.id}`);
    // 지도 장면부터 재생
    await stage.getByRole('button',{name:'지도 장면부터 재생'}).click();
    await expect(stage.locator('iframe')).toHaveAttribute('src',embed(0,12));
    await expect(page.locator('iframe')).toHaveCount(1);
    // 다른 카드를 누르면 플레이어는 하나만 남는다. 장면 정보가 없으면 버튼도 없다
    await tile(page,1).click();
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(page.locator('iframe')).toHaveAttribute('src',embed(1,0));
    await expect(tile(page,0)).toHaveAttribute('aria-pressed','false');
    await expect(stage.getByRole('button',{name:'지도 장면부터 재생'})).toHaveCount(0);
    await expect(stage.locator('.video-analysis')).toContainText('North runway of the air station'); // 한국어 설명이 없으면 영문
    await expect(stage.locator('.video-analysis')).toContainText('낮음');
    const d=await page.locator('iframe').boundingBox();
    expect(d.width).toBeGreaterThan(d.height);                                 // 일반 영상은 가로(16:9)
    // × 로 닫으면 플레이어와 강조가 사라진다
    await stage.locator('[data-video-close]').click();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(stage).toBeHidden();
    await expect(page.locator('#map')).toHaveAttribute('data-selection','');
  });
  test('"지도에서 보기"는 패널을 닫고 장소 상세를 열며, 상세의 영상 줄에서 같은 영상이 이어진다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await tile(page,0).click();
    await page.locator('#videoStage').getByRole('button',{name:'지도에서 보기'}).click();
    await expect(page.locator('#videoPanel')).toBeHidden();
    await expect(page.locator('#detail h2')).toHaveText(veh.name);
    await expect(page.locator('#map')).toHaveAttribute('data-selection',veh.id);
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(page.locator('#detail .detail-videos iframe')).toHaveAttribute('src',embed(0,5));
    await expect(tile(page,0,'#detail')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#detail .detail-videos [data-video-place]')).toHaveCount(0); // 이미 그 장소라 버튼 없음
    // 목록 행에 영상 수 표시
    await page.locator('#search').fill(veh.name);
    await expect(page.locator(`.results-list [data-place="${veh.id}"] .result-video`)).toHaveText('영상 1');
  });
  test('제목은 글자로만 보이고 스크립트가 실행되지 않는다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await expect(tile(page,1).locator('.video-tile-title')).toHaveText(XSS);
    await tile(page,1).click();
    await expect(page.locator('#videoStage .video-title')).toHaveText(XSS);
    await expect(page.locator('#videoStage iframe')).toHaveAttribute('title',XSS);
    await expect(page.locator('#videoPanel script')).toHaveCount(0);
    expect(await page.evaluate(()=>window.__xss)).toBeUndefined();
  });
  test('분류 탭으로 거른다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await expect(page.locator('[data-video-tab=all]')).toHaveAttribute('aria-selected','true');
    await page.locator('[data-video-tab=weapons]').click();
    await expect(page.locator('#videoPanel .video-tile')).toHaveCount(1);
    await expect(tile(page,1)).toBeVisible();
    await page.locator('[data-video-tab=secrets]').click();
    await expect(page.locator('#videoPanel .video-tile')).toHaveCount(1);     // pending·장소 없음은 탭에서도 안 보인다
    await page.locator('[data-video-tab=vehicles]').click();
    await expect(page.locator('#videoPanel .video-tile')).toHaveCount(7);
  });
  test('상세의 영상 줄에서 바로 재생하고, 저장을 눌러도 재생이 이어지며, 닫으면 멈춘다',async({page})=>{
    await setup(page);
    await ready(page,'/?pin='+encodeURIComponent(wpn.id));
    const sec=page.locator('#detail .detail-videos');
    await expect(sec).toContainText('영상 1개');
    await expect(sec.locator('.video-row .video-tile')).toHaveCount(1);
    await expect(page.locator('iframe')).toHaveCount(0);
    await tile(page,1,'#detail').click();
    await expect(sec.locator('iframe')).toHaveAttribute('src',embed(1,0));
    await expect(sec.locator('.video-notice')).toBeVisible();
    await page.locator('#detail [data-action=save]').click();
    await expect(page.locator('#detail [data-action=save]')).toContainText('저장됨');
    await expect(page.locator('#detail iframe')).toHaveCount(1);
    await page.locator('#detail [data-action=close]').click();
    await expect(page.locator('iframe')).toHaveCount(0);
  });
  test('빈 목록이면 안내 문구를 보여주고 상세에는 영상 섹션이 없다',async({page})=>{
    await setup(page,{version:1,updated:'2026-12-03',videos:[]});
    await ready(page,'/?pin='+encodeURIComponent(veh.id));
    await expect(page.locator('#detail .detail-videos')).toHaveCount(0);
    await openPanel(page);
    await expect(page.locator('#videoList')).toContainText('아직 연결된 영상이 없어요');
    await expect(page.locator('#videoList .video-tile')).toHaveCount(0);
  });
  test('소개 창에 영상과 개인정보 안내가 있다',async({page})=>{
    await setup(page);
    await ready(page);
    await page.locator('#aboutBtn').click();
    const m=page.locator('#modalContent');
    await expect(m).toContainText('영상과 개인정보');
    await expect(m).toContainText('재생 버튼을 누를 때만');
    await expect(m.getByRole('link',{name:'Google 개인정보처리방침'})).toHaveAttribute('href','https://policies.google.com/privacy');
  });
});

test.describe('영상 패널 모바일',()=>{
  test.use({viewport:{width:390,height:844}});
  test('하단 메뉴에서 열고, 2열 격자·200px 이상 플레이어·지도에서 보기가 동작한다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    const xs=await page.locator('#videoPanel .video-tile').evaluateAll(ts=>ts.map(t=>Math.round(t.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(2);
    await tile(page,3).click();
    const box=await page.locator('#videoStage iframe').boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(200);expect(box.height).toBeGreaterThanOrEqual(200);
    await page.locator('#videoStage').getByRole('button',{name:'지도에서 보기'}).click();
    await expect(page.locator('#videoPanel')).toBeHidden();
    await expect(page.locator('#detail h2')).toHaveText(sec.name);
    await expect(page.locator('#detail .detail-videos iframe')).toHaveCount(1);
  });
});
