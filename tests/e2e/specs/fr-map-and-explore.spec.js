const {expect,test,rows,pickUnique,openViaSearch,ready,count,byGroup,DEFAULT_COUNT}=require('./helpers');

test.describe('FR-01 지도 표시와 조작',()=>{
  test('지도가 뜨고 로딩이 사라지며 오류가 없다',async({page})=>{
    const errors=[],bad=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!/fonts\.(googleapis|gstatic)/.test(m.text()))errors.push(m.text())});
    page.on('response',r=>{if(r.url().startsWith('http://localhost')&&r.status()>=400)bad.push(r.status()+' '+r.url())});
    await ready(page);
    await expect(page.locator('#map canvas').first()).toBeVisible();
    expect(errors).toEqual([]);expect(bad).toEqual([]);
  });
  test('확대·축소·전체 보기가 동작한다',async({page})=>{
    await ready(page);
    const label=()=>page.locator('#viewLabel').innerText();   // moveend 이후에만 "Z.." 형식으로 갱신된다
    const z=async()=>Number(((await label()).match(/Z([\d.]+)/)||[])[1]);
    await page.locator('#zoomIn').click();
    await expect.poll(z).toBeGreaterThan(0);
    const z1=await z();
    await page.locator('#zoomIn').click();
    await expect.poll(z).toBeGreaterThan(z1);
    const z2=await z();
    await page.locator('#zoomOut').click();
    await expect.poll(z).toBeLessThan(z2);
    await page.locator('#zoomIn').click();await page.locator('#zoomIn').click();
    await expect.poll(z).toBeGreaterThan(z2);
    const zMax=await z();
    await page.locator('#fitBtn').click();
    await expect.poll(z,{timeout:5000}).toBeLessThan(zMax);
  });
  test('지도를 오른쪽 클릭하면 그 자리의 좌표(x, y)를 복사한다',async({page,context})=>{
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await ready(page);
    const box=await page.locator('#map').boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'});
    await expect(page.locator('#toast')).toContainText(/좌표 \d+\.\d, \d+\.\d/);
    const [x,y]=(await page.evaluate(()=>navigator.clipboard.readText())).split(', ').map(Number);
    expect(x).toBeGreaterThan(177);expect(x).toBeLessThan(625);   // 지도 틀 안 (validate.py와 같은 범위)
    expect(y).toBeGreaterThan(177);expect(y).toBeLessThan(802);
  });
});

test.describe('FR-02 분류 필터',()=>{
  test('기본값은 차량·무기·숨겨진 발견이고 토글하면 개수가 바뀐다',async({page})=>{
    await ready(page);
    expect(await count(page)).toBe(DEFAULT_COUNT);
    await page.locator('[data-category=places]').click();
    await expect.poll(()=>count(page)).toBeGreaterThan(DEFAULT_COUNT);
    await page.locator('#toggleAll').click();           // 모두 해제
    await expect.poll(()=>count(page)).toBe(0);
    await page.locator('[data-category=vehicles]').click();
    await expect.poll(()=>count(page)).toBe(rows.filter(r=>r.group==='vehicles').length);
  });
  test('초기화하면 기본 3개 분류와 빈 검색으로 돌아간다',async({page})=>{
    await ready(page);
    await page.locator('[data-category=places]').click();
    await page.locator('[data-category=vehicles]').click();
    await page.locator('#search').fill('zzzqqq');
    await expect.poll(()=>count(page)).toBe(0);
    await page.locator('#resetFilters').click();
    await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
    await expect(page.locator('#search')).toHaveValue('');
    for(const g of ['vehicles','weapons','secrets'])await expect(page.locator(`[data-category=${g}]`)).toHaveAttribute('aria-pressed','true');
    for(const g of ['activities','collectibles','places'])await expect(page.locator(`[data-category=${g}]`)).toHaveAttribute('aria-pressed','false');
  });
});

test.describe('FR-03 검색',()=>{
  test('이름으로 찾고, 여러 단어는 모두 일치해야 한다',async({page})=>{
    await ready(page);
    const r=pickUnique();
    await page.locator('#search').fill(r.name);
    await expect.poll(()=>count(page)).toBe(1);
    await expect(page.locator('.results-list .result-name').first()).toHaveText(r.name);
    await page.locator('#search').fill(r.name+' zzzqqq');
    await expect.poll(()=>count(page)).toBe(0);
  });
  test('종류·지역으로도 찾는다',async({page})=>{
    await ready(page);
    const total=await count(page);
    await page.locator('#search').fill('차량 위치');
    await expect.poll(()=>count(page)).toBeLessThan(total);
    expect(await count(page)).toBeGreaterThan(0);
  });
  test('결과가 없으면 안내 문구를 보여준다',async({page})=>{
    await ready(page);
    await page.locator('#search').fill('zzzqqqxxx');
    await expect(page.locator('.results-list .empty')).toContainText('조건에 맞는 장소가 없어요');
  });
});

test.describe('FR-04 장소 상세 / FR-05 장소 링크',()=>{
  test('선택하면 이름·종류·지역·좌표가 보이고 닫을 수 있다',async({page})=>{
    await ready(page);
    const r=pickUnique(1);
    await openViaSearch(page,r);
    const d=page.locator('#detail');
    await expect(d.locator('h2')).toHaveText(r.name);
    await expect(d.locator('.detail-kicker')).toContainText({vehicles:'VEHICLE',weapons:'WEAPON',secrets:'HIDDEN DISCOVERY'}[r.group]);   // 종류는 분류 옆에(차량·무기 위치는 분류와 같은 말이라 생략)
    if(!['vehicle','weapon'].includes(r.kind))await expect(d.locator('.detail-type')).toBeVisible();
    await expect(d).toContainText(r.area||'레오니다');
    await expect(d).toContainText(`${r.x.toFixed(1)} / ${r.y.toFixed(1)}`);
    await d.locator('[data-action=close]').click();
    await expect(d).toBeHidden();
  });
  test('?pin=ID로 접속하면 상세가 열린다',async({page})=>{
    const r=byGroup('places');
    await ready(page,'/?pin='+encodeURIComponent(r.id));
    await expect(page.locator('#detail h2')).toHaveText(r.name);
  });
});

test('첫 화면은 큰 길만 불러오고, 골목길(streets.json)은 로딩 화면이 닫힌 뒤에 불러온다',async({page})=>{
  // MapLibre fetches GeoJSON from its worker, so the requests are timed here, not with the page's resource timing.
  const first={};
  page.on('request',r=>{const m=r.url().match(/\/data\/(\w+)\.json(?:\?|$)/);if(m&&!(m[1] in first))first[m[1]]=Date.now()});
  await page.addInitScript(()=>{new MutationObserver(()=>{const l=document.getElementById('loading');if(l?.hidden&&!window.__hiddenAt)window.__hiddenAt=Date.now()}).observe(document,{subtree:true,attributes:true,attributeFilter:['hidden']})});
  await ready(page);
  await expect.poll(()=>first.streets).toBeTruthy();
  const hiddenAt=await page.evaluate(()=>window.__hiddenAt);
  expect(first.streets).toBeGreaterThanOrEqual(hiddenAt);
  for(const f of ['land','surface','roads','rails'])expect(first[f]).toBeLessThan(hiddenAt);
});

test('지도 도형 주소에는 빌드 때 정한 버전(?v=)이 붙는다: 오래 캐시해도 지도를 다시 만들면 바로 바뀐다',async({page})=>{
  const urls=[];
  page.on('request',r=>{if(/\/data\/(land|surface|roads|streets|rails)\.json/.test(r.url()))urls.push(r.url())});
  await ready(page);
  const v=await page.evaluate(()=>document.documentElement.dataset.mapV);
  expect(v).toMatch(/^[0-9a-f]{10}$/);
  await expect.poll(()=>urls.some(u=>u.includes('/streets.json'))).toBe(true);
  expect(urls.length).toBeGreaterThan(4);
  for(const u of urls)expect(u).toContain(`.json?v=${v}`);
});

test('지도는 회전하지 않으므로 북쪽 정렬 버튼이 없고, Shift+방향키로도 돌아가지 않는다',async({page})=>{
  await ready(page);
  await expect(page.locator('#northBtn')).toHaveCount(0);
  await expect(page.locator('.map-actions button')).toHaveCount(3);
  const before=await page.screenshot({clip:{x:700,y:200,width:400,height:400}});
  await page.locator('#map canvas').first().focus();
  for(let i=0;i<4;i++)await page.keyboard.press('Shift+ArrowRight');
  await page.waitForTimeout(800);
  expect((await page.screenshot({clip:{x:700,y:200,width:400,height:400}})).equals(before)).toBe(true);
});
