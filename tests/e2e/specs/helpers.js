// Tests run on synthetic places (tests/e2e/fixtures, made by fixtures/build.mjs), not on the site's own
// data/locations.json, which starts empty and is filled by hand. Every page gets the fixture through page.route,
// registered before the test body so a test's own route for the same file still wins.
const fs=require('fs'),path=require('path');
const base=require('@playwright/test');
const {expect}=base;
const FIX=path.join(__dirname,'../fixtures');
const rows=JSON.parse(fs.readFileSync(path.join(FIX,'locations.json'),'utf8'));
const verifiedFixture=JSON.parse(fs.readFileSync(path.join(FIX,'verified.json'),'utf8'));
const test=base.test.extend({page:async({page},use)=>{
  await page.route('**/data/locations.json',route=>route.fulfill({json:rows}));
  await page.route('**/data/verified.json',route=>route.fulfill({json:verifiedFixture}));
  await use(page);
}});
const DEFAULT_GROUPS=['vehicles','weapons','secrets'];
const DEFAULT_COUNT=rows.filter(r=>DEFAULT_GROUPS.includes(r.group)).length;
// Search is a substring match over name/type/area, so "unique" means no other record's text contains this name.
const hay=rows.map(r=>[r.name,r.type,r.area].join(' ').toLowerCase());
const isUnique=r=>{const n=r.name.toLowerCase();let c=0;for(const h of hay){if(h.includes(n)&&++c>1)return false}return true};
const uniqueDefault=rows.filter(r=>DEFAULT_GROUPS.includes(r.group)&&/^[\w' .-]{6,}$/.test(r.name)&&isUnique(r)).slice(0,20);
const pickUnique=(i=0)=>uniqueDefault[i];
const byGroup=g=>rows.find(r=>r.group===g);
// Opens a place through the UI: search by unique name, click the single result.
async function openViaSearch(page,rec){
  await page.locator('#search').fill(rec.name);
  // wait for the debounced search to settle on exactly this record before clicking
  await expect(page.locator('.results-list .result-name')).toHaveText([rec.name]);
  await page.locator('.results-list .result-row').first().click();
  await page.locator('#detail:not([hidden]) h2').waitFor();
}
async function ready(page,url='/'){
  await page.goto(url);
  await page.locator('#loading').waitFor({state:'hidden',timeout:20000});
  await page.locator('#resultCount').filter({hasText:/(개| places)$/}).waitFor({state:'attached'});   // Korean or English count; hidden when a ?video= link opens the video panel in the sidebar's place
}
const count=async page=>Number((await page.locator('#resultCount').innerText()).replace(/[^\d]/g,''));
module.exports={test,expect,rows,verifiedFixture,pickUnique,byGroup,openViaSearch,ready,count,DEFAULT_GROUPS,DEFAULT_COUNT};
