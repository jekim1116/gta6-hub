// YouTube 영상 연결: 영상 피드(카드 안 click-to-load 공식 임베드), 지도 이동, 영상별 상세 페이지(?video=), 검색,
// 장소 상세(대표 영상 썸네일·게임 속 정보·얻는 방법·다른 영상·같은 항목의 다른 위치).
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
const DETAILS={summary_ko:'공군기지 활주로에서 P-996 Lazer 전투기를 얻는 영상이에요.',summary_en:'Shows how to get the P-996 Lazer jet at the air station.',
  items:[{name:'P-996 Lazer',type_ko:'전투기',type_en:'Fighter jet'}],
  facts:[{key:'sell_price',value:'$12,100'},{key:'register_fee',value:'$29,450'},{key:'security',value:'Alarmed',value_ko:'경보 장치'},{key:'other',label_ko:'탄약',label_en:'Ammo',value:'<b>9mm</b>',uncertain:true}],
  steps_ko:['정문을 지납니다.','격납고 옆 전투기에 탑니다.'],steps_en:['Pass the main gate.','Get in the jet by the hangar.'],
  tips_ko:['없으면 저장 후 다시 불러오세요.'],tips_en:['If missing, save and reload.'],
  timeline:[{t:3,ko:'정문',en:'Main gate'},{t:20,ko:'격납고의 전투기',en:'Jet in the hangar'}]};
const VIDEOS={version:1,updated:'2026-12-03',videos:[
  v(ID(0),{title:'Lazer 전투기 얻기',format:'short',start_s:5,category:'vehicles',place_ids:[veh.id,veh2.id],link_method:'ai',analysis:ANALYSIS,details:DETAILS}),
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
const tile=(page,i,root='#detail')=>page.locator(`${root} [data-video-select="${ID(i)}"]`);
const poster=page=>page.locator('#detail [data-detail-play]');
const card=(page,i)=>page.locator(`#videoList [data-video-card="${ID(i)}"]`);
const embed=(i,start)=>`https://www.youtube-nocookie.com/embed/${ID(i)}?start=${start}&autoplay=1&playsinline=1&rel=0`;

test.describe('영상 패널: 피드',()=>{
  test.use({viewport:{width:1440,height:900}});
  test('데스크톱: 영상 패널은 탐험 사이드바 자리에 열리고, 같은 손잡이와 탭으로 접고 편다',async({page})=>{
    await setup(page);
    await ready(page);
    const mapW=async()=>(await page.locator('#map').boundingBox()).width;
    const w0=await mapW();
    await openPanel(page);
    await expect(page.locator('#sidebar')).toBeHidden();                      // 지도 위에 겹치지 않고 사이드바를 대신한다
    await expect(page.locator('#videoPanelClose')).toBeHidden();
    const p=await page.locator('#videoPanel').boundingBox(),m=await page.locator('#map').boundingBox();
    expect(p.x+p.width).toBeLessThanOrEqual(m.x+1);
    await expect.poll(mapW).toBeLessThan(w0+5);
    await page.locator('#videosBtn').click();                                 // 활성 탭을 다시 누르면 접힌다
    await expect(page.locator('#videoPanel')).toBeHidden();
    await expect.poll(mapW).toBeGreaterThan(w0+300);
    await page.locator('#sidebarToggle').click();                             // 손잡이로 다시 편다
    await expect(page.locator('#videoPanel')).toBeVisible();
    await page.locator('[data-nav=explore]').click();
    await expect(page.locator('#videoPanel')).toBeHidden();
    await expect(page.locator('#sidebar')).toBeVisible();
  });
  test('카드가 한 줄씩 쌓이고 4개 이상 보이며, 항목·지역·가격이 보이고 재생 전에는 iframe이 없다',async({page})=>{
    const yt=await setup(page);
    await ready(page);
    await openPanel(page);
    const cards=page.locator('#videoList .video-card');
    await expect(cards).toHaveCount(SHOWN);                                     // pending, 장소 없음, 잘못된 ID는 숨김
    await expect(page.locator(`[data-video-card="${ID(2)}"],[data-video-card="${ID(4)}"]`)).toHaveCount(0);
    const boxes=await cards.evaluateAll(cs=>cs.map(c=>{const r=c.getBoundingClientRect(),th=c.querySelector('.video-card-thumb').getBoundingClientRect();return{x:Math.round(r.left),top:r.top,bottom:r.bottom,tw:th.width,thh:th.height}}));
    expect(new Set(boxes.map(b=>b.x)).size).toBe(1);                            // 한 열
    const list=await page.locator('#videoList').boundingBox();
    expect(boxes.filter(b=>b.top>=list.y-1&&b.bottom<=list.y+list.height+1).length).toBeGreaterThanOrEqual(4);
    for(const b of boxes){expect(b.tw).toBeGreaterThanOrEqual(120);expect(b.thh).toBeGreaterThanOrEqual(70)}
    await expect(card(page,0).locator('img')).toHaveAttribute('src',`https://i.ytimg.com/vi/${ID(0)}/hqdefault.jpg`);
    await expect(card(page,0).locator('.video-card-item')).toContainText('P-996 Lazer');
    await expect(card(page,0).locator('.video-card-facts')).toContainText('판매가 $12,100');
    await expect(card(page,0).locator('.video-card-facts')).toContainText('등록비 $29,450');
    await expect(card(page,0).locator('.video-dur')).toHaveText('1:00');
    await expect(card(page,0).locator('.video-ai')).toHaveText('AI 분석 · 검토 전');
    await expect(card(page,3).locator('.video-ai')).toHaveCount(0);           // 사람이 연결한 영상은 배지 없음
    await expect(page.locator('iframe')).toHaveCount(0);
    expect(yt.filter(u=>!/ytimg\.com/.test(u))).toEqual([]);                    // 미리보기 이미지 말고는 요청 없음
  });
  test('썸네일을 누르면 상세 페이지가 열리며 그 자리에서 재생하고, 지도 장면 재생·하나만 재생·목록으로 돌아가기가 동작한다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await card(page,0).locator('[data-video-play]').click();
    const pg=page.locator('#videoPage');
    await expect(pg).toBeVisible();
    await expect(page.locator('#videoList')).toBeHidden();
    await expect(pg.locator('.vpage-title')).toHaveText('Lazer 전투기 얻기');
    const frame=pg.locator('iframe');
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute('src',embed(0,5));
    await expect(frame).toHaveAttribute('allowfullscreen','');
    await expect(frame).toHaveAttribute('allow',/autoplay/);
    await expect(frame).toHaveAttribute('referrerpolicy','strict-origin-when-cross-origin');
    const fb=await frame.boundingBox();
    expect(fb.width).toBeGreaterThanOrEqual(200);expect(fb.height).toBeGreaterThanOrEqual(200);
    expect(fb.height).toBeGreaterThan(fb.width);                               // Shorts는 세로(9:16)
    expect(fb.width).toBeLessThanOrEqual(300);
    expect(await page.evaluate(()=>{const f=document.querySelector('iframe'),r=f.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===f})).toBe(true);
    await expect(pg.getByRole('link',{name:'YouTube에서 보기'})).toHaveAttribute('href',`https://www.youtube.com/shorts/${ID(0)}`);
    await expect(pg.locator('.video-notice').getByRole('link',{name:'YouTube 서비스 약관'})).toHaveAttribute('href','https://www.youtube.com/t/terms');
    await expect(pg.locator('.video-notice').getByRole('link',{name:'Google 개인정보처리방침'})).toHaveAttribute('href','https://policies.google.com/privacy');
    await expect(page.locator('#map')).toHaveAttribute('data-selection',`${veh.id} ${veh2.id}`); // 영상의 장소들을 강조
    await pg.getByRole('button',{name:'지도 장면부터 재생'}).click();
    await expect(frame).toHaveAttribute('src',embed(0,12));
    // 목록으로 돌아가면 멈추고, 연 카드가 표시돼 있다
    await pg.locator('[data-video-back]').click();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(card(page,0)).toHaveAttribute('aria-current','true');
    // 다른 영상: 장면 정보가 없으면 버튼도 없고, 일반 영상은 가로
    await card(page,1).locator('[data-video-play]').click();
    await expect(page.locator('iframe')).toHaveCount(1);                       // 플레이어는 하나만
    await expect(pg.locator('iframe')).toHaveAttribute('src',embed(1,0));
    await expect(pg.getByRole('button',{name:'지도 장면부터 재생'})).toHaveCount(0);
    const d=await page.locator('iframe').boundingBox();
    expect(d.width).toBeGreaterThan(d.height);                                 // 일반 영상은 가로(16:9)
    // 제목·글자를 누르면 재생 없이 상세 페이지만 연다
    await pg.locator('[data-video-back]').click();
    await card(page,3).locator('.video-card-main').click();
    await expect(pg.locator('.vpage-title')).toHaveText('숨겨진 발견 영상');
    await expect(page.locator('iframe')).toHaveCount(0);
  });
  test('"지도에서 위치 보기"는 패널을 열어 둔 채 지도에서 장소 상세를 열고, 상세 페이지에서 재생 중인 영상도 이어진다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await card(page,0).getByRole('button',{name:'지도에서 위치 보기'}).click();
    await expect(page.locator('#videoPanel')).toBeVisible();
    await expect(page.locator('#detail h2')).toHaveText(veh.name);
    await expect(page.locator('#map')).toHaveAttribute('data-selection',`${veh.id} ${veh2.id}`);
    await expect(card(page,0)).toHaveAttribute('aria-current','true');
    await expect(page).toHaveURL(new RegExp(`pin=${encodeURIComponent(veh.id)}`));
    await card(page,3).getByRole('button',{name:'지도에서 위치 보기'}).click();
    await expect(page.locator('#detail h2')).toHaveText(sec.name);
    await expect(card(page,3)).toHaveAttribute('aria-current','true');
    await expect(card(page,0)).not.toHaveAttribute('aria-current','true');
    // 상세 페이지에서 재생하다 지도로: 패널과 재생은 그대로
    await card(page,0).locator('[data-video-play]').click();
    await page.locator('#videoPage').getByRole('button',{name:'지도에서 위치 보기'}).click();
    await expect(page.locator('#detail h2')).toHaveText(veh.name);
    await expect(page.locator('#videoPage iframe')).toHaveCount(1);
    // 목록 행에 영상 수 표시(탐험 탭으로 돌아간다)
    await page.locator('[data-nav=explore]').click();
    await expect(page.locator('#videoPanel')).toBeHidden();
    await page.locator('#search').fill(veh.name);
    await expect(page.locator(`.results-list [data-place="${veh.id}"] .result-video`)).toHaveText('영상 1');
  });
  test('상세 정보 페이지: 요약·항목·가격·방법·팁·타임라인, 타임라인으로 이동 재생, 링크로 바로 열기',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await card(page,0).locator('.video-card-main').click();
    const pg=page.locator('#videoPage');
    await expect(pg).toBeVisible();
    await expect(page.locator('#videoList')).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`video=${ID(0)}`));
    await expect(pg.locator('.vpage-title')).toHaveText('Lazer 전투기 얻기');
    await expect(pg.locator('[data-sec=summary]')).toContainText('P-996 Lazer 전투기를 얻는 영상');
    await expect(pg.locator('.vpage-items')).toContainText('P-996 Lazer');
    await expect(pg.locator('.vpage-items')).toContainText('전투기');
    await expect(pg.locator('[data-fact=sell_price]')).toContainText('판매가');
    await expect(pg.locator('[data-fact=sell_price] dd')).toHaveText('$12,100');
    await expect(pg.locator('[data-fact=register_fee] dd')).toHaveText('$29,450');
    await expect(pg.locator('[data-fact=security] dd')).toHaveText('Alarmed (경보 장치)');
    await expect(pg.locator('[data-fact=other] dt')).toHaveText('탄약');
    await expect(pg.locator('[data-fact=other] dd')).toContainText('<b>9mm</b>');   // 글자로만
    await expect(pg.locator('[data-fact=other] .vpage-unsure')).toBeVisible();
    await expect(pg.locator('.vpage-steps li')).toHaveText(['정문을 지납니다.','격납고 옆 전투기에 탑니다.']);
    await expect(pg.locator('.vpage-tips li')).toHaveText(['없으면 저장 후 다시 불러오세요.']);
    await expect(pg.locator('.vpage-ai')).toContainText('AI 분석 · 검토 전');
    await expect(pg.locator('[data-video-map-place]')).toHaveCount(2);
    await expect(page.locator('iframe')).toHaveCount(0);                        // 누르기 전에는 플레이어 없음
    await pg.locator('.vpage-timeline button',{hasText:'격납고의 전투기'}).click();
    await expect(pg.locator('iframe')).toHaveAttribute('src',embed(0,20));
    await pg.locator('.vpage-timeline button',{hasText:'정문'}).click();
    await expect(pg.locator('iframe')).toHaveAttribute('src',embed(0,3));
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(pg.locator('.vpage-related [data-video-open]')).toHaveCount(6);   // 같은 항목(1) + 같은 장소 veh2(5..10), 최대 6개
    // 목록으로 돌아가면 플레이어가 멈추고 주소에서 video가 빠진다
    await pg.locator('[data-video-back]').click();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('#videoList')).toBeVisible();
    await expect(page).not.toHaveURL(/video=/);
    // 주소로 바로 열기, 영어
    await ready(page,`/?video=${ID(0)}&lang=en`);
    await expect(page.locator('#videoPage .vpage-title')).toHaveText('Lazer 전투기 얻기');
    await expect(page.locator('#videoPage [data-sec=summary]')).toContainText('Shows how to get the P-996 Lazer jet');
    await expect(page.locator('#videoPage [data-fact=register_fee] dt')).toHaveText('Registration fee');
    await expect(page.locator('#videoPage .vpage-steps li').first()).toHaveText('Pass the main gate.');
    await expect(page.locator('#map')).toHaveAttribute('data-selection',`${veh.id} ${veh2.id}`);
  });
  test('상세 정보가 없는 영상은 AI 분석 요약으로 채우고, 장소 상세의 영상에서도 상세 페이지를 연다',async({page})=>{
    await setup(page);
    await ready(page,'/?pin='+encodeURIComponent(wpn.id));
    await poster(page).click();
    await page.locator('#detail .video-stage').getByRole('button',{name:'상세 정보'}).click();
    const pg=page.locator('#videoPage');
    await expect(pg).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);                        // 상세 페이지를 열면 앞의 재생은 멈춘다
    await expect(pg.locator('[data-sec=summary]')).toContainText('North runway of the air station');
    await expect(pg.locator('.vpage-items')).toContainText('P-996 Lazer');
    await expect(pg.locator('[data-sec=facts]')).toHaveCount(0);
    await expect(pg.locator('[data-sec=timeline]')).toHaveCount(0);
    await ready(page,'/?video=ZZZZZZZZZZZ');
    await expect(page.locator('#toast')).toContainText('영상을 찾을 수 없어요');
    await expect(page.locator('#videoPanel')).toBeHidden();
  });
  test('검색으로 차종·지역·요약 글자로 거른다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await page.locator('#videoSearch').fill('lazer');
    await expect(page.locator('#videoList .video-card')).toHaveCount(2);       // 0(상세 항목), 1(분석 항목)
    await page.locator('#videoSearch').fill('전투기를 얻는');
    await expect(page.locator('#videoList .video-card')).toHaveCount(1);
    await expect(page.locator('[data-video-tab=all] span')).toHaveText('1');
    await page.locator('#videoSearch').fill('없는영상글자');
    await expect(page.locator('#videoList')).toContainText('검색어에 맞는 영상이 없어요');
    await page.locator('#videoSearch').fill('');
    await expect(page.locator('#videoList .video-card')).toHaveCount(SHOWN);
  });
  test('제목은 글자로만 보이고 스크립트가 실행되지 않는다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await expect(card(page,1).locator('.video-card-title')).toHaveText(XSS);
    await card(page,1).locator('[data-video-play]').click();
    await expect(page.locator('#videoPage iframe')).toHaveAttribute('title',XSS);
    await expect(page.locator('#videoPage .vpage-title')).toHaveText(XSS);
    await expect(page.locator('#videoPanel script')).toHaveCount(0);
    expect(await page.evaluate(()=>window.__xss)).toBeUndefined();
  });
  test('분류 탭으로 거른다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    await expect(page.locator('[data-video-tab=all]')).toHaveAttribute('aria-selected','true');
    await page.locator('[data-video-tab=weapons]').click();
    await expect(page.locator('#videoList .video-card')).toHaveCount(1);
    await expect(card(page,1)).toBeVisible();
    await page.locator('[data-video-tab=secrets]').click();
    await expect(page.locator('#videoList .video-card')).toHaveCount(1);       // pending·장소 없음은 탭에서도 안 보인다
    await page.locator('[data-video-tab=vehicles]').click();
    await expect(page.locator('#videoList .video-card')).toHaveCount(7);
  });
  test('장소 상세: 대표 영상 썸네일이 맨 위에 있고, 누르면 그 자리에서 재생하며, 저장해도 이어지고 닫으면 멈춘다',async({page})=>{
    const yt=await setup(page);
    await ready(page,'/?pin='+encodeURIComponent(wpn.id));
    const d=page.locator('#detail');
    await expect(poster(page).locator('img')).toHaveAttribute('src',`https://i.ytimg.com/vi/${ID(1)}/hqdefault.jpg`);
    await expect(poster(page)).toHaveAttribute('aria-label',/무기 영상/);
    await expect(d.locator('.video-row')).toHaveCount(0);                    // 영상이 하나면 "다른 영상" 줄이 없다
    await expect(d.locator('[data-sec=facts]')).toHaveCount(0);              // 상세(details)가 없는 영상
    await expect(d.locator('[data-sec=steps]')).toContainText('North runway of the air station');  // 대신 AI가 본 위치
    await expect(d.locator('.detail-kicker')).toHaveText('WEAPON');          // '무기 위치'는 WEAPON과 같은 말이라 붙이지 않는다
    await expect(d).not.toContainText('종류');
    await expect(page.locator('iframe')).toHaveCount(0);
    expect(yt.filter(u=>!/ytimg\.com/.test(u))).toEqual([]);
    await poster(page).click();
    const media=d.locator('.detail-media');
    await expect(media.locator('iframe')).toHaveAttribute('src',embed(1,0));
    await expect(poster(page)).toBeHidden();
    await expect(media.locator('.video-notice')).toBeVisible();
    await expect(media.locator('.video-analysis')).toHaveCount(0);           // 상세에 이미 있는 AI 요약은 플레이어 아래에 다시 넣지 않는다
    expect(await page.evaluate(()=>{const f=document.querySelector('#detail iframe'),r=f.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+8)===f})).toBe(true);   // 닫기 버튼이 플레이어를 가리지 않는다
    await d.locator('[data-action=save]').click();
    await expect(d.locator('[data-action=save]')).toContainText('저장됨');
    await expect(d.locator('iframe')).toHaveCount(1);
    await d.locator('[data-video-close]').click();                           // 영상만 닫으면 썸네일이 돌아온다
    await expect(d.locator('iframe')).toHaveCount(0);
    await expect(poster(page)).toBeVisible();
    await poster(page).click();
    await d.locator('[data-action=close]').click();
    await expect(page.locator('iframe')).toHaveCount(0);
  });
  test('장소 상세: 영상의 항목 종류·게임 속 정보·얻는 방법을 보여 주고, 다른 영상·같은 항목의 다른 위치로 이어진다',async({page})=>{
    await setup(page);
    const gold={...veh2,id:veh2.id+'-gold',name:veh2.name+' (gold)',x:veh2.x+5};
    await page.route('**/data/locations.json',route=>route.fulfill({json:[...rows,gold]}));
    await ready(page,'/?pin='+encodeURIComponent(veh2.id));
    const d=page.locator('#detail');
    await expect(d.locator('.detail-kicker')).toHaveText('VEHICLE · 전투기');
    await expect(poster(page)).toHaveAttribute('data-detail-play',ID(0));    // 상세가 있는 영상이 대표
    await expect(poster(page).locator('.video-dur')).toHaveText('1:00');
    await expect(d.locator('[data-fact=sell_price] dd')).toHaveText('$12,100');
    await expect(d.locator('[data-fact=register_fee] dd')).toHaveText('$29,450');
    await expect(d.locator('[data-fact=security] dd')).toHaveText('Alarmed (경보 장치)');
    await expect(d.locator('[data-fact=other] dd')).toContainText('<b>9mm</b>');   // 글자로만
    expect(await d.locator('.vpage-facts > div').evaluateAll(xs=>xs.map(x=>x.dataset.fact))).toEqual(['sell_price','register_fee','security','other']);   // 가격 먼저
    await expect(d.locator('[data-sec=steps] li')).toHaveText(['정문을 지납니다.','격납고 옆 전투기에 탑니다.']);
    // 같은 항목의 다른 위치: 이름 뒤 괄호만 다른 핀
    const same=d.locator('[data-sec=same] [data-place]');
    await expect(same).toHaveCount(1);
    await expect(same).toHaveAttribute('data-place',gold.id);
    // 다른 영상 줄: 누르면 맨 위 플레이어 자리에서 재생, 하나만
    const vids=d.locator('[data-sec=videos]');
    await expect(vids.locator('h3')).toHaveText('다른 영상 6개');
    await tile(page,5).click();
    await expect(d.locator('.detail-media iframe')).toHaveAttribute('src',embed(5,0));
    await expect(tile(page,5)).toHaveAttribute('aria-pressed','true');
    await tile(page,6).click();
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(tile(page,5)).toHaveAttribute('aria-pressed','false');
    // 목록 줄에도 항목 종류
    await page.locator('#search').fill(veh2.name);
    await expect(page.locator(`.results-list [data-place="${veh2.id}"] .result-meta > span:first-child`)).toHaveText('전투기');
    // 같은 항목 칩으로 그 핀을 연다
    await same.click();
    await expect(d.locator('h2')).toHaveText(gold.name);
    await expect(d.locator('.detail-media')).toHaveCount(0);                 // 영상이 없는 핀은 분류 아이콘
    await d.locator(`[data-sec=same] [data-place="${veh2.id}"]`).click();     // 거꾸로도 이어진다
    await expect(d.locator('h2')).toHaveText(veh2.name);
    // 영상 공략 전체 보기 → 영상 상세 페이지
    await page.locator('#detail').getByRole('button',{name:/영상 공략 전체 보기/}).click();
    await expect(page.locator('#videoPage .vpage-title')).toHaveText('Lazer 전투기 얻기');
    // 영어
    await ready(page,'/?pin='+encodeURIComponent(veh2.id)+'&lang=en');
    await expect(d.locator('.detail-kicker')).toHaveText('VEHICLES · Fighter jet');
    await expect(d.locator('[data-fact=register_fee] dt')).toHaveText('Registration fee');
    await expect(d.locator('[data-sec=steps] li').first()).toHaveText('Pass the main gate.');
  });
  test('빈 목록이면 안내 문구를 보여주고 상세에는 영상 섹션이 없다',async({page})=>{
    await setup(page,{version:1,updated:'2026-12-03',videos:[]});
    await ready(page,'/?pin='+encodeURIComponent(veh.id));
    await expect(page.locator('#detail .detail-media')).toHaveCount(0);
    await expect(page.locator('#detail .detail-videos')).toHaveCount(0);
    await expect(page.locator('#detail .detail-hero svg')).toBeVisible();       // 영상이 없으면 분류 아이콘
    await openPanel(page);
    await expect(page.locator('#videoList')).toContainText('아직 연결된 영상이 없어요');
    await expect(page.locator('#videoList .video-card')).toHaveCount(0);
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
  test('하단 메뉴에서 열고, 한 열 피드·썸네일로 상세 페이지 재생·지도에서 위치 보기가 동작한다',async({page})=>{
    await setup(page);
    await ready(page);
    await openPanel(page);
    const xs=await page.locator('#videoList .video-card').evaluateAll(cs=>cs.map(c=>Math.round(c.getBoundingClientRect().left)));
    expect(new Set(xs).size).toBe(1);
    await card(page,3).locator('[data-video-play]').click();
    const box=await page.locator('#videoPage iframe').boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(200);expect(box.height).toBeGreaterThanOrEqual(200);
    await page.locator('#videoPage').getByRole('button',{name:'지도에서 위치 보기'}).click();
    await expect(page.locator('#videoPanel')).toBeHidden();
    await expect(page.locator('#detail h2')).toHaveText(sec.name);
    await expect(page.locator('#detail .detail-media iframe')).toHaveCount(1);   // 재생 중이던 영상이 상세 맨 위에서 이어진다
  });
  test('상세 정보 페이지는 패널 전체에 보이고 포스터를 눌러야 재생한다',async({page})=>{
    await setup(page);
    await ready(page,`/?video=${ID(0)}`);
    const pg=page.locator('#videoPage');
    await expect(pg).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
    await pg.locator('[data-video-poster]').click();
    const box=await pg.locator('iframe').boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(200);expect(box.height).toBeGreaterThanOrEqual(200);
    await expect(pg.locator('iframe')).toHaveAttribute('src',embed(0,5));
  });
});
