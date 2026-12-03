const {execFileSync}=require('child_process');
const path=require('path');
const fs=require('fs');
const {expect,test,rows,verifiedFixture,ready,pickUnique,openViaSearch,count,DEFAULT_COUNT}=require('./helpers');
// 검증 기록(verified.json)이 있는 차량은 1-5 표시를 따르므로, 여기서는 기록이 없는 장소만 본다.
const verifiedIds=new Set(Object.keys(verifiedFixture.records));

test('FR-09 소개 창에 지도 원본(Rockstar 포스터)과 비공식 고지가 있고, 옛 상위 데이터 언급은 없다',async({page})=>{
  await ready(page);
  await page.locator('#aboutBtn').click();
  const m=page.locator('#modalContent');
  await expect(m).toContainText('Rockstar');
  await expect(m).toContainText('팬 프로젝트');
  await expect(m).not.toContainText('Open GTA 6 Map');
  await expect(m).not.toContainText('a1eda8d');
});

test('지도 원본 출처는 왼쪽 사이드바 맨 아래에 있고, 지도 위에는 출처·비공식 문구가 없다',async({page})=>{
  await ready(page);
  const c=page.locator('#sidebar .sidebar-credit');
  await expect(c).toHaveText('지도 원본: Rockstar Games 레오니다 지도');
  await expect(c.locator('a')).toHaveAttribute('href','https://www.rockstargames.com/VI/media/artwork-wallpapers');
  expect(await page.evaluate(()=>document.querySelector('#sidebar').lastElementChild.className)).toBe('sidebar-credit');
  await expect(page.locator('.map-credit')).toHaveCount(0);
  await expect(page.locator('.map-area')).not.toContainText('Rockstar');
  await expect(page.locator('.map-area')).not.toContainText('비공식');
});

test('NFR-03 기본 배지 없이, 직접 쓴 설명만 보여준다',async({page})=>{
  test.slow();   // 페이지를 7번 새로 연다
  for(const g of ['vehicles','weapons','secrets','activities','collectibles','places']){
    const r=rows.find(x=>x.group===g&&!verifiedIds.has(x.id)&&!x.description);
    await ready(page,'/?pin='+encodeURIComponent(r.id));
    await expect(page.locator('#detail h2')).toHaveText(r.name);
    await expect(page.locator('#detail .badge')).toHaveCount(0);
    await expect(page.locator('#detail')).not.toContainText('추가 확인 필요');
    await expect(page.locator('#detail .verified')).toHaveCount(0);
    await expect(page.locator('#detail .detail-description')).toHaveCount(0);
  }
  const d=rows.find(x=>x.description&&!verifiedIds.has(x.id));
  await ready(page,'/?pin='+encodeURIComponent(d.id));
  await expect(page.locator('#detail')).toContainText(d.description);
  await expect(page.locator('.sidebar-foot')).toContainText('직접 확인해 기록하는 장소 정보');
});

test('NFR-04 데이터 무결성 (validate.py)',()=>{
  const out=execFileSync('python3',[path.join(__dirname,'../../../units/map-data/pipeline/validate.py')],{encoding:'utf8'});
  expect(out).toContain('PASS');
});

test('영상 데이터 검사 (validate_videos.py)',()=>{
  const out=execFileSync('python3',[path.join(__dirname,'../../../units/map-data/pipeline/validate_videos.py')],{encoding:'utf8'});
  expect(out).toContain('PASS');
});

test.describe('NFR-05 모바일 폭',()=>{
  test.use({viewport:{width:390,height:844}});
  test('필터·검색·상세를 사용할 수 있다',async({page})=>{
    await ready(page);
    const sidebar=page.locator('#sidebar');
    await expect(sidebar).not.toHaveClass(/open/);
    await page.locator('#mobileFilter').click();
    await expect(sidebar).toHaveClass(/open/);
    await page.locator('[data-category=places]').click();
    await expect.poll(()=>count(page)).toBeGreaterThan(DEFAULT_COUNT);
    await page.locator('[data-category=places]').click();
    const r=pickUnique(8);
    await openViaSearch(page,r);
    await expect(page.locator('#detail')).toBeVisible();
    await expect(page.locator('#detail h2')).toHaveText(r.name);
  });
});
