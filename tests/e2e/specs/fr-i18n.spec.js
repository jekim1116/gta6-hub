// Interface language: Korean by default, English on request (units/place-explorer/src/i18n.js), and the GTA6 mark.
const {test,expect,rows,ready,count,openViaSearch,pickUnique,DEFAULT_COUNT}=require('./helpers');
const HANGUL=/[가-힣]/;

test.describe('다국어',()=>{
  test('기본은 한국어이고, EN 버튼으로 바로 영어가 된다',async({page})=>{
    await ready(page);
    await expect(page.locator('html')).toHaveAttribute('lang','ko');
    await expect(page.locator('#langBtn')).toHaveText('EN');
    await expect(page.locator('#categoryGrid [data-category=vehicles]')).toContainText('차량');
    await page.locator('#langBtn').click();
    await expect(page.locator('html')).toHaveAttribute('lang','en');
    await expect(page.locator('#langBtn')).toHaveText('한');
    await expect(page.locator('#search')).toHaveAttribute('placeholder','Search places, vehicles, weapons');
    await expect(page.locator('#categoryGrid [data-category=vehicles]')).toContainText('Vehicles');
    await expect(page.locator('#resultCount')).toHaveText(`${DEFAULT_COUNT} places`);
    await expect(page.locator('#region option').first()).toHaveText('All of Leonida');
    await expect(page.locator('.results-list .result-ko')).toHaveCount(0);   // Korean readings only in Korean
    expect(await count(page)).toBe(DEFAULT_COUNT);                         // filters and data unchanged
  });
  test('영어 화면의 사이드바·지도 UI에는 한국어가 남지 않는다',async({page})=>{
    await ready(page,'/?lang=en');
    const ui=await page.evaluate(()=>[...document.querySelectorAll('.header,.sidebar,.map-top,.map-actions,.map-bottom,.map-location')].map(e=>e.innerText).join('\n'));
    expect(ui.split('\n').filter(l=>/[가-힣]/.test(l)&&l.trim()!=='한')).toEqual([]);
    const labels=await page.evaluate(()=>[...document.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap(e=>['aria-label','title','placeholder'].map(a=>e.getAttribute(a)||'')).filter(Boolean));
    expect(labels.filter(l=>HANGUL.test(l)&&l!=='한국어로 보기')).toEqual([]);
  });
  test('선택한 언어는 새로고침 뒤에도 유지되고, 다시 한국어로 돌릴 수 있다',async({page})=>{
    await ready(page);
    await page.locator('#langBtn').click();
    await ready(page);
    await expect(page.locator('html')).toHaveAttribute('lang','en');
    await expect(page.locator('#resultsTitle')).toHaveText('Discover on the map');
    await page.locator('#langBtn').click();
    await expect(page.locator('html')).toHaveAttribute('lang','ko');
    await expect(page.locator('#resultsTitle')).toHaveText('지도에서 발견하기');
    await expect(page.locator('#resultCount')).toHaveText(`${DEFAULT_COUNT}개`);
  });
  test('영어 상세: 라벨이 영어이고 한국어 읽기는 없다. 열린 상세도 바로 바뀐다',async({page})=>{
    await ready(page);
    const r=pickUnique(0);
    await openViaSearch(page,r);
    await expect(page.locator('#detail')).toContainText('지도 좌표');
    await page.locator('#langBtn').click();
    const d=page.locator('#detail');
    await expect(d.locator('h2')).toHaveText(r.name);
    await expect(d).toContainText('Map coordinates');
    await expect(d.locator('[data-action=save]')).toHaveText('Save');
    await expect(d.locator('.detail-ko')).toHaveCount(0);
    if(r.area)await expect(d.locator('.detail-area')).toHaveText(r.area);
  });
  test('?lang=en 링크는 저장된 선택 없이도 영어로 열린다',async({page})=>{
    await ready(page,'/?lang=en');
    await expect(page.locator('html')).toHaveAttribute('lang','en');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#modalContent h2')).toHaveText('My records');
    await expect(page.locator('[data-records-tab=progress]')).toHaveText('Progress');
  });
});

test('로딩 화면과 사이트 아이콘은 GTA6를 나타낸다',async({page,request})=>{
  await page.goto('/');
  await expect(page.locator('.loading-mark')).toHaveText('GTA6');
  await expect(page.locator('#loading strong')).toContainText('GTA6');
  await expect(page.locator('.brand-mark')).toHaveText('GTA6');
  const href=await page.locator('link[rel=icon]').getAttribute('href');
  const svg=await (await request.get('/'+href)).text();
  expect(svg).toContain('GTA');
  expect(svg).toContain('>6<');
});
