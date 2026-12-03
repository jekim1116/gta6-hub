const {expect,test,ready,count,DEFAULT_COUNT}=require('./helpers');
test.use({launchOptions:{args:['--disable-webgl','--disable-3d-apis','--disable-gpu']}});
test('FR-01 WebGL 없이 대체 렌더러로 지도와 목록이 동작한다',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await ready(page);
  await expect(page.locator('#map canvas').first()).toBeVisible();
  await expect(page.locator('#map .maplibregl-canvas')).toHaveCount(0);
  expect(await count(page)).toBe(DEFAULT_COUNT);
  await page.locator('#zoomIn').click();
  expect(errors).toEqual([]);
});
test('1-3·1-6 대체 렌더러에서도 세부 종류 필터와 확대 단계별 라벨이 동작한다',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/data/labels.json',route=>route.fulfill({json:[['MAINCITY',503.9,489.7,true],['FARZOOM',305.8,379.8,false,4],['OLDFORMAT',421.4,610.6,false]]}));
  await ready(page);
  await page.locator('[data-kind=meteorite]').click();
  await expect.poll(()=>count(page)).toBeLessThan(DEFAULT_COUNT);
  await page.locator('[data-category=places]').click();
  for(let i=0;i<6;i++)await page.locator('#zoomIn').click();               // 랜드마크 이름이 나오는 확대 단계까지
  await expect.poll(async()=>Number(((await page.locator('#viewLabel').innerText()).match(/Z([\d.]+)/)||[])[1])).toBeGreaterThanOrEqual(6.5);
  await page.locator('#resetFilters').click();
  await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
  expect(errors).toEqual([]);
});
