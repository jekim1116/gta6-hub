// Backlog 1-3 세부 종류 필터, 1-4 수집 진행률, 1-6 지도 라벨(확대 단계별 표시).
const {expect,test,rows,ready,count,openViaSearch,pickUnique,DEFAULT_COUNT}=require('./helpers');
const n=f=>rows.filter(f).length;
const ofKind=k=>rows.filter(r=>r.kind===k);
const fmt=v=>v.toLocaleString('ko-KR');
// Seeds the found set once per test (not on later reloads), the same way the app stores it.
const seedFound=(page,ids)=>page.addInitScript(ids=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem('leonida.found',JSON.stringify(ids));sessionStorage.setItem('seeded','1')}},ids);
const onlyGroup=async(page,g)=>{await page.locator('#toggleAll').click();await expect.poll(()=>count(page)).toBe(0);await page.locator(`[data-category=${g}]`).click()};

test.describe('1-3 세부 종류 필터',()=>{
  test('기본값은 모든 세부 종류이고, 종류가 둘 이상인 켜진 분류만 칩을 보여준다',async({page})=>{
    await ready(page);
    expect(await count(page)).toBe(DEFAULT_COUNT);
    await expect(page.locator('#kindSummary')).toHaveText('전체');
    await expect(page.locator('[data-kind-group]')).toHaveCount(2);          // 무기·숨겨진 발견 (차량은 종류가 하나)
    await expect(page.locator('[data-kind-group=vehicles]')).toHaveCount(0);
    await expect(page.locator('[data-kind-all=secrets]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-kind=meteorite]')).toContainText(String(ofKind('meteorite').length));
    await expect(page.locator('[data-kind-of][aria-pressed=true]')).toHaveCount(0);
    await page.locator('[data-category=collectibles]').click();
    await expect(page.locator('[data-kind-group=collectibles] [data-kind]')).toHaveCount(new Set(rows.filter(r=>r.group==='collectibles').map(r=>r.kind)).size);
  });
  test('종류를 고르면 그 종류만 남고, 더 고르면 더해지고, 전체로 돌아간다',async({page})=>{
    await ready(page);
    await onlyGroup(page,'collectibles');
    await expect.poll(()=>count(page)).toBe(n(r=>r.group==='collectibles'));
    await page.locator('[data-kind=card]').click();
    await expect.poll(()=>count(page)).toBe(ofKind('card').length);
    await expect(page.locator('[data-kind=card]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-kind-all=collectibles]')).toHaveAttribute('aria-pressed','false');
    await expect(page.locator('#kindSummary')).toHaveText('1종 선택');
    for(const m of await page.locator('.results-list .result-meta > span:first-child').allInnerTexts())expect(m).toBe('수집 카드');
    await page.locator('[data-kind=package]').click();
    await expect.poll(()=>count(page)).toBe(ofKind('card').length+ofKind('package').length);
    await page.locator('[data-kind=card]').click();                          // 하나 빼기
    await expect.poll(()=>count(page)).toBe(ofKind('package').length);
    await page.locator('[data-kind=package]').click();                       // 마지막을 빼면 전체로
    await expect.poll(()=>count(page)).toBe(n(r=>r.group==='collectibles'));
    await expect(page.locator('[data-kind-all=collectibles]')).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-kind=safe]').click();
    await page.locator('[data-kind-all=collectibles]').click();
    await expect.poll(()=>count(page)).toBe(n(r=>r.group==='collectibles'));
  });
  test('다른 분류와 검색과 함께 동작하고, 분류를 끄고 켜면 그 분류는 전체로 돌아간다',async({page})=>{
    await ready(page);
    await page.locator('[data-kind=meteorite]').click();
    const expected=n(r=>['vehicles','weapons'].includes(r.group)||r.kind==='meteorite');
    await expect.poll(()=>count(page)).toBe(expected);
    await page.locator('#search').fill('운석');
    await expect.poll(()=>count(page)).toBe(ofKind('meteorite').length);
    await page.locator('#search').fill('');
    await expect.poll(()=>count(page)).toBe(expected);
    await page.locator('[data-category=secrets]').click();
    await page.locator('[data-category=secrets]').click();
    await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
    await expect(page.locator('[data-kind-all=secrets]')).toHaveAttribute('aria-pressed','true');
  });
  test('초기화는 세부 종류 선택도 기본값으로 되돌린다',async({page})=>{
    await ready(page);
    await page.locator('[data-kind=knife]').click();
    await page.locator('[data-kind=treasure]').click();
    await expect.poll(()=>count(page)).toBe(n(r=>r.group==='vehicles')+ofKind('knife').length+ofKind('treasure').length);
    await page.locator('#resetFilters').click();
    await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
    await expect(page.locator('#kindSummary')).toHaveText('전체');
    await expect(page.locator('[data-kind-of][aria-pressed=true]')).toHaveCount(0);
  });
});

// 진행률은 하단 "내 기록" 모달의 탭이다.
const openProgress=async page=>{await page.locator('#recordsBtn').click();await page.locator('[data-records-tab=progress]').click()};
test.describe('1-4 수집 진행률',()=>{
  // cards whose name no other place's search text contains, so a name search finds exactly that card
  const hay=rows.map(r=>[r.name,r.type,r.area].join(' ').toLowerCase());
  const cards=ofKind('card').filter(r=>hay.filter(h=>h.includes(r.name.toLowerCase())).length===1).slice(0,3),pkgs=ofKind('package').slice(0,2),playlists=ofKind('playlist');
  test('분류·세부 종류별 발견 수와 전체 수를 보여준다',async({page})=>{
    await seedFound(page,[...cards,...pkgs,...playlists].map(r=>r.id));
    await ready(page);
    await openProgress(page);
    const m=page.locator('#modal');
    await expect(m.locator('h2')).toHaveText('내 기록');
    await expect(m.locator('[data-records-tab=progress]')).toHaveAttribute('aria-selected','true');
    await expect(m.locator('.progress-total .progress-count')).toHaveText(`${3+2+playlists.length} / ${fmt(rows.length)}`);
    const col=m.locator('[data-progress-group=collectibles]');
    await expect(col.locator('summary .progress-count')).toHaveText(`${3+2+playlists.length} / ${fmt(n(r=>r.group==='collectibles'))}`);
    await col.locator('summary').click();
    await expect(col.locator('[data-progress-kind=card] .progress-count')).toHaveText(`3 / ${fmt(ofKind('card').length)}`);
    await expect(col.locator('[data-progress-kind=card] .progress-bar')).toHaveAttribute('aria-valuenow','3');
    await expect(col.locator('[data-progress-kind=playlist]')).toContainText('모두 발견');
    await expect(col.locator('[data-progress-kind=playlist] [data-remaining]')).toHaveCount(0);
    await expect(m.locator('[data-progress-group=weapons] summary .progress-count')).toHaveText(`0 / ${n(r=>r.group==='weapons')}`);
  });
  test('"남은 장소 보기"는 그 종류에서 아직 발견하지 않은 곳만 보여준다',async({page})=>{
    await seedFound(page,cards.map(r=>r.id));
    await ready(page);
    await openProgress(page);
    await page.locator('[data-progress-group=collectibles] summary').click();
    await page.locator('[data-progress-kind=card] [data-remaining]').click();
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect.poll(()=>count(page)).toBe(ofKind('card').length-3);
    await expect(page.locator('[data-nav=explore]')).toHaveClass(/active/);
    await expect(page.locator('#hideFound')).toBeChecked();
    await expect(page.locator('[data-kind=card]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-category=collectibles]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-category][aria-pressed=true]')).toHaveCount(1);
    await expect(page.locator('#resultsTitle')).toHaveText('아직 발견하지 않은 장소');
    // 발견한 카드는 목록에서 빠져 있고, 숨기기를 끄면 다시 보인다
    await page.locator('#search').fill(cards[0].name);
    await expect.poll(()=>count(page)).toBe(0);
    await page.locator('label.switch-label').click();
    await expect.poll(()=>count(page)).toBeGreaterThan(0);
    // 분류 전체의 남은 장소
    await openProgress(page);
    await page.locator('[data-progress-group=collectibles] .more-button').click();
    await expect.poll(()=>count(page)).toBe(n(r=>r.group==='collectibles')-3);
    await expect(page.locator('[data-kind-all=collectibles]')).toHaveAttribute('aria-pressed','true');
    await page.locator('#resetFilters').click();
    await expect.poll(()=>count(page)).toBe(DEFAULT_COUNT);
  });
  test('발견 체크가 바로 반영되고, 지역을 고르면 그 지역만 센다',async({page})=>{
    await ready(page);
    const r=pickUnique(2);
    await openViaSearch(page,r);
    await page.locator('[data-action=found]').click();
    await openProgress(page);
    const g=page.locator(`[data-progress-group=${r.group}]`);
    await expect(g.locator('summary .progress-count')).toHaveText(`1 / ${fmt(n(x=>x.group===r.group))}`);
    await page.locator('#progressRegion').selectOption('Vice City');
    await expect(page.locator(`[data-progress-group=${r.group}] summary .progress-count`)).toHaveText(new RegExp(` / ${fmt(n(x=>x.group===r.group&&x.area.includes('Vice City')))}$`));
    await expect(page.locator('#progressRegion')).toHaveValue('Vice City');
    await page.locator('[data-progress-group=vehicles] summary').click();
    await page.locator('[data-progress-group=vehicles] .more-button').click();
    await expect.poll(()=>count(page)).toBe(n(x=>x.group==='vehicles'&&x.area.includes('Vice City')&&x.id!==r.id));
    await expect(page.locator('#region')).toHaveValue('Vice City');
  });
});

test.describe('1-6 지도 라벨',()=>{
  test('minzoom보다 확대하면 보이고, 겹치는 라벨은 중요한 것만 남는다',async({page})=>{
    await page.route('**/data/labels.json',route=>route.fulfill({json:[['MAINCITY',503.9,489.7,true],['OVERLAPPED',504.5,489.9,false],['FARZOOM',305.8,379.8,false,4],['OLDFORMAT',421.4,610.6,false]]}));
    await ready(page);
    const label=t=>page.locator('.district-label',{hasText:t});
    await expect(label('MAINCITY')).not.toHaveClass(/label-off/);
    await expect(label('OLDFORMAT')).not.toHaveClass(/label-off/);
    await expect(label('OVERLAPPED')).toHaveClass(/label-off/);
    await expect(label('FARZOOM')).toHaveClass(/label-off/);
    const z=async()=>Number(((await page.locator('#viewLabel').innerText()).match(/Z([\d.]+)/)||[])[1]);
    for(let i=0;i<3;i++){const before=await z()||0;await page.locator('#zoomIn').click();await expect.poll(z).toBeGreaterThan(before)}
    expect(await z()).toBeGreaterThanOrEqual(4);
    await expect(label('FARZOOM')).not.toHaveClass(/label-off/);
  });
});
