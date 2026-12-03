// Backlog 1-1 한국어 이름·검색, 1-2 지역 표시, 1-5 검증 기록(차량 파일럿) 표시.
const fs=require('fs'),path=require('path');
const {expect,test,rows,ready,count,openViaSearch,pickUnique,DEFAULT_GROUPS,DEFAULT_COUNT}=require('./helpers');
const verified=require('./helpers').verifiedFixture.records;
const ko=()=>import(path.join(__dirname,'../../../units/place-explorer/src/korean.js'));
const pin=r=>'/?pin='+encodeURIComponent(r.id);

test.describe('1-1 한국어 검색과 이름',()=>{
  test('띄어쓰기 없는 한국어와 초성으로 찾는다',async({page})=>{
    await ready(page);
    for(const q of ['바이스시티','바이스 시티','ㅂㅇㅅ','ㅂㅇㅅㅅㅌ']){
      await page.locator('#search').fill('');
      await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
      await page.locator('#search').fill(q);                                  // 검색은 입력 후 잠깐 기다렸다 적용된다
      await expect.poll(()=>count(page),{message:q}).toBeLessThan(DEFAULT_COUNT);
      expect(await count(page)).toBeGreaterThan(0);
    }
    await page.locator('#search').fill('운석');
    await expect.poll(()=>count(page)).toBe(rows.filter(r=>r.kind==='meteorite').length);
    await page.locator('#search').fill('바이스시티 zzzqqq');
    await expect.poll(()=>count(page)).toBe(0);
  });
  test('한국어 읽기는 영문 이름 옆에 따로 보이고, 영문 이름은 그대로다',async({page})=>{
    const {koName}=await ko();
    let r=null;for(let i=0;i<20&&!r;i++){const c=pickUnique(i);if(c&&koName(c))r=c}
    expect(r).toBeTruthy();
    await ready(page);
    await page.locator('#search').fill(r.name);
    await expect(page.locator('.results-list .result-name')).toHaveText([r.name]);
    await expect(page.locator('.results-list .result-ko')).toHaveText([koName(r)]);
    await page.locator('.results-list .result-row').first().click();
    await expect(page.locator('#detail h2')).toHaveText(r.name);
    await expect(page.locator('#detail .detail-ko')).toHaveText(koName(r));
    // 한국어 읽기로도 찾을 수 있다
    await page.locator('#search').fill(koName(r));
    await expect.poll(()=>count(page)).toBeGreaterThan(0);
  });
});

test.describe('1-2 지역',()=>{
  test('지역은 한국어 · 영어로 보이고, 지역이 없으면 레오니다로 보인다',async({page})=>{
    const {koArea}=await ko();
    const r=rows.find(r=>DEFAULT_GROUPS.includes(r.group)&&r.area&&koArea(r.area));
    await ready(page,pin(r));
    const d=page.locator('#detail');
    await expect(d.locator('h2')).toHaveText(r.name);
    await expect(d.locator('.detail-area')).toHaveText(`${koArea(r.area)} · ${r.area}`);
    const none=rows.find(r=>!r.area);
    await ready(page,pin(none));
    await expect(page.locator('#detail .detail-area')).toHaveText('레오니다');
  });
  test('지역 이름(영어·한국어)을 함께 써서 검색할 수 있다',async({page})=>{
    const {koArea}=await ko();
    const hay=rows.map(r=>[r.name,r.type,r.area].join(' ').toLowerCase());
    const uniq=r=>/^[\w' .-]{6,}$/.test(r.name)&&hay.filter(h=>h.includes(r.name.toLowerCase())).length===1;
    const r=rows.find(r=>DEFAULT_GROUPS.includes(r.group)&&r.area&&uniq(r)&&!r.name.toLowerCase().includes(r.area.toLowerCase()));
    const other=rows.find(x=>x.area&&x.area!==r.area);
    await ready(page);
    for(const q of [`${r.name} ${r.area}`,`${r.name} ${koArea(r.area).replace(/ /g,'')}`]){
      await page.locator('#search').fill(q);
      await expect.poll(()=>count(page),{message:q}).toBe(1);
    }
    await page.locator('#search').fill(`${r.name} ${other.area}`);
    await expect.poll(()=>count(page)).toBe(0);
  });
  test('지역 선택은 그 지역 장소만 남긴다',async({page})=>{
    await ready(page);
    await page.locator('#region').selectOption('Capri');
    await expect.poll(()=>count(page)).toBe(rows.filter(r=>DEFAULT_GROUPS.includes(r.group)&&r.area==='Capri').length);
    expect(await count(page)).toBeGreaterThan(0);
  });
});

test.describe('1-5 검증 기록 표시',()=>{
  const entry=s=>Object.entries(verified).find(([,v])=>v.status===s);
  test('출처가 있는 차량은 얻는 방법과 출처 링크를 보여준다',async({page})=>{
    const [id,v]=entry('sourced');
    await ready(page,pin({id}));
    const d=page.locator('#detail');
    await expect(d.locator('.badge')).toHaveText('출처 확인 · 사람 검토 전');
    await expect(d).not.toContainText('추가 확인 필요');
    await expect(d.locator('.verified')).toContainText(v.how_to_get_ko);
    if(v.conditions_ko)await expect(d.locator('.verified')).toContainText(v.conditions_ko);
    const a=d.locator('.verified-sources a').first();
    await expect(a).toHaveAttribute('href',new URL(v.sources[0].url).href);
    await expect(a).toHaveAttribute('target','_blank');
    await expect(a).toHaveAttribute('rel','noopener noreferrer');
    await expect(d.locator('.verified-sources li')).toHaveCount(v.sources.length);
    await expect(d.locator('.verified-meta')).toContainText(v.checked_at);
    // 목록에도 조용한 표시가 붙는다
    await page.locator('#search').fill(rows.find(r=>r.id===id).name);
    await expect(page.locator(`.results-list [data-place="${id}"] .result-verified`)).toHaveText('출처 확인');
  });
  test('출처가 엇갈리는 차량은 엇갈림 표시와 차이를 보여준다',async({page})=>{
    const [id,v]=entry('conflicting');
    await ready(page,pin({id}));
    await expect(page.locator('#detail .badge')).toHaveText('출처 엇갈림');
    await expect(page.locator('#detail .verified')).toContainText(v.notes_ko);
  });
  test('확인 안 된 기록은 배지 없이 보여준다',async({page})=>{
    const [id]=entry('unconfirmed');
    await ready(page,pin({id}));
    await expect(page.locator('#detail h2')).toBeVisible();
    await expect(page.locator('#detail .badge')).toHaveCount(0);
    await expect(page.locator('#detail')).not.toContainText('추가 확인 필요');
  });
  test('검증 파일이 없어도 그대로 동작한다',async({page})=>{
    const [id]=entry('sourced');
    await page.route('**/data/verified.json',route=>route.fulfill({status:404,body:''}));
    await ready(page,pin({id}));
    await expect(page.locator('#detail h2')).toBeVisible();
    await expect(page.locator('#detail .badge')).toHaveCount(0);
    await expect(page.locator('#detail .verified')).toHaveCount(0);
  });
});
