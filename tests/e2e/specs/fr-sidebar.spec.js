// 검색 패널 접기·펼치기(데스크톱 가장자리 손잡이, 탐험 버튼)와 모바일 닫기 버튼.
const {expect,test,ready,count,DEFAULT_COUNT}=require('./helpers');
const mapWidth=async page=>(await page.locator('#map').boundingBox()).width;

test('데스크톱: 손잡이로 접으면 지도가 넓어지고, 새로고침해도 유지되며, 다시 펼칠 수 있다',async({page})=>{
  await ready(page);
  const toggle=page.locator('#sidebarToggle');
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  await expect(toggle).toHaveAttribute('aria-label','검색 패널 접기');
  const w0=await mapWidth(page);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(toggle).toHaveAttribute('aria-label','검색 패널 펼치기');
  await expect(page.locator('#sidebar')).toBeHidden();
  await expect.poll(()=>mapWidth(page)).toBeGreaterThan(w0+300);
  await expect(page.locator('#map canvas').first()).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('leonida.sidebar'))).toBe('"collapsed"');
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden',timeout:20000});   // 패널이 접혀 있어 결과 개수는 보이지 않는다
  await expect(page.locator('#sidebar')).toBeHidden();
  await expect(page.locator('#sidebarToggle')).toHaveAttribute('aria-expanded','false');
  await page.locator('#sidebarToggle').click();
  await expect(page.locator('#sidebar')).toBeVisible();
  await expect.poll(()=>mapWidth(page)).toBeLessThan(w0+50);
  expect(await count(page)).toBe(DEFAULT_COUNT);
});

test('데스크톱: 활성 탐험 버튼을 누르면 접히고, 다시 누르면 펼쳐진다',async({page})=>{
  await ready(page);
  const explore=page.locator('[data-nav=explore]');
  await explore.click();
  await expect(page.locator('#sidebar')).toBeHidden();
  await explore.click();
  await expect(page.locator('#sidebar')).toBeVisible();
  await explore.click();
  await page.locator('[data-nav=saved]').click();                           // 다른 메뉴는 펼치면서 바뀐다
  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('#resultsTitle')).toHaveText('저장한 장소');
});

test.describe('모바일',()=>{
  test.use({viewport:{width:390,height:844}});
  test('검색 패널 안의 × 버튼으로 닫는다',async({page})=>{
    await ready(page);
    await expect(page.locator('#sidebarToggle')).toBeHidden();
    await page.locator('#mobileFilter').click();
    await expect(page.locator('#sidebar')).toHaveClass(/open/);
    await page.locator('#sidebarClose').click();
    await expect(page.locator('#sidebar')).not.toHaveClass(/open/);
  });
});
