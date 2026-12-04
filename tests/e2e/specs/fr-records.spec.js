const fs=require('fs');
const {expect,test,rows,pickUnique,openViaSearch,ready,count,DEFAULT_COUNT}=require('./helpers');

const ls=(page,k)=>page.evaluate(k=>JSON.parse(localStorage.getItem('leonida.'+k)),k);
const readDownload=async d=>JSON.parse(fs.readFileSync(await d.path(),'utf8'));
async function importFile(page,obj){
  await page.locator('#aboutBtn').click();
  await page.locator('#importFile').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from(typeof obj==='string'?obj:JSON.stringify(obj))});
}

test.describe('FR-06 저장·발견 체크·메모',()=>{
  test('새로고침 후에도 유지된다',async({page})=>{
    await ready(page);
    const r=pickUnique(2);
    await openViaSearch(page,r);
    await page.locator('[data-action=save]').click();
    await page.locator('[data-action=found]').click();
    await page.locator('#placeNote').fill('입구는 뒤쪽');
    await expect(page.locator('#savedCount')).toHaveText('1');
    await ready(page,'/?pin='+encodeURIComponent(r.id));
    await expect(page.locator('[data-action=save]')).toContainText('저장됨');
    await expect(page.locator('[data-action=found]')).toContainText('발견 완료');
    await expect(page.locator('#placeNote')).toHaveValue('입구는 뒤쪽');
    await expect(page.locator('#savedCount')).toHaveText('1');
  });
  test('"내 기록"은 저장한 장소·진행률·내보내기를 한 창에 모은다',async({page})=>{
    await ready(page);
    const r=pickUnique(5);
    await openViaSearch(page,r);
    await page.locator('[data-action=save]').click();
    await page.locator('[data-action=close]').click();
    await page.locator('#recordsBtn').click();
    const m=page.locator('#modal');
    await expect(m.locator('h2')).toHaveText('내 기록');
    await expect(m.locator('[data-records-tab=saved]')).toHaveAttribute('aria-selected','true');
    await expect(m.locator('.records-list .result-row')).toHaveCount(1);
    await expect(m.locator('.records-list .result-name')).toHaveText(r.name);
    await expect(m.locator('#exportBtn')).toBeVisible();
    await m.locator('[data-records-tab=progress]').click();
    await expect(m.locator('.progress-total')).toBeVisible();
    await expect(m.locator('#exportBtn')).toBeVisible();
    await m.locator('[data-records-tab=saved]').click();
    await m.locator('.records-list .result-row').click();                   // 저장한 장소를 누르면 창이 닫히고 상세가 열린다
    await expect(m).not.toBeVisible();
    await expect(page.locator('#detail h2')).toHaveText(r.name);
  });
});

test.describe('FR-07 기록 내보내기/가져오기',()=>{
  test('내보낸 기록을 가져오면 기존 기록에 합쳐진다',async({page})=>{
    await ready(page);
    const a=pickUnique(3),b=pickUnique(4);
    await openViaSearch(page,a);
    await page.locator('[data-action=save]').click();
    await page.locator('#aboutBtn').click();
    const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#exportBtn').click()]);
    const exported=await readDownload(dl);
    expect(exported.version).toBe(1);
    expect(exported.saved).toContain(a.id);
    await page.keyboard.press('Escape');
    // b가 들어 있는 파일을 가져오면 a는 남고 b가 추가된다. 알 수 없는 ID는 무시된다.
    await importFile(page,{version:1,saved:[b.id,'no-such-id'],found:[],notes:{}});
    await expect(page.locator('#toast')).toContainText('합쳤어요');
    await expect.poll(()=>ls(page,'saved')).toEqual(expect.arrayContaining([a.id,b.id]));
    expect((await ls(page,'saved')).length).toBe(2);
  });
  test('형식이 틀린 파일은 반영하지 않는다',async({page})=>{
    await ready(page);
    await importFile(page,{version:2,saved:[],found:[]});
    await expect(page.locator('#toast')).toContainText('올바른 레오니다 기록 파일');
    await expect(page.locator('#savedCount')).toHaveText('0');
    await page.keyboard.press('Escape');
    await importFile(page,'not json');
    await expect(page.locator('#toast')).toContainText('올바른 레오니다 기록 파일');
    expect(await ls(page,'saved')).toBeNull();
  });
});

test.describe('FR-08 제보 초안',()=>{
  test('브라우저에만 저장되고 JSON으로 내보낼 수 있다',async({page})=>{
    await ready(page);
    await page.locator('#reportBtn').click();
    await page.locator('#reportForm [name=name]').fill('새 장소');
    await page.locator('#reportForm [name=description]').fill('뒷골목 끝에 있음');
    await page.locator('#reportForm button[type=submit]').click();
    await expect(page.locator('#toast')).toContainText('제보 초안');
    const reports=await ls(page,'reports');
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({name:'새 장소',status:'local_draft'});
    await page.locator('#reportBtn').click();
    const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#exportReports').click()]);
    expect((await readDownload(dl)).reports).toHaveLength(1);
  });
});

test.describe('NFR-01 개인정보',()=>{
  test('기록·제보를 다루는 동안 서버로 쓰기 요청이 나가지 않는다',async({page})=>{
    const writes=[];
    page.on('request',q=>{if(q.method()!=='GET')writes.push(q.method()+' '+q.url())});
    await ready(page);
    const r=pickUnique(5);
    await openViaSearch(page,r);
    await page.locator('[data-action=save]').click();
    await page.locator('#placeNote').fill('메모');
    await page.locator('[data-action=report]').click();
    await page.locator('#reportForm [name=description]').fill('내용');
    await page.locator('#reportForm button[type=submit]').click();
    await expect(page.locator('#toast')).toContainText('제보 초안');
    expect(writes).toEqual([]);
  });
});

test.describe('NFR-02 입력 안전',()=>{
  const payload='</textarea><img src=x onerror="window.__xss=1">';
  test('메모와 가져온 메모의 HTML이 실행되지 않는다',async({page})=>{
    await ready(page);
    const r=pickUnique(6);
    await openViaSearch(page,r);
    await page.locator('#placeNote').fill(payload);
    await importFile(page,{version:1,saved:[],found:[],notes:{[pickUnique(7).id]:payload}});
    await expect(page.locator('#toast')).toContainText('합쳤어요');
    await page.keyboard.press('Escape');
    await ready(page,'/?pin='+encodeURIComponent(pickUnique(7).id));
    await expect(page.locator('#placeNote')).toHaveValue(payload);
    await ready(page,'/?pin='+encodeURIComponent(r.id));
    await expect(page.locator('#placeNote')).toHaveValue(payload);
    await page.waitForTimeout(500);
    expect(await page.evaluate(()=>window.__xss)).toBeUndefined();
    await expect(page.locator('#detail img')).toHaveCount(0);
  });
});
