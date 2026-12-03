// Builds the synthetic test places (locations.json) and verification records (verified.json) the E2E tests run on.
// The site's own data/locations.json starts empty and is filled by hand, so tests never depend on it.
// Names are made up; positions sit on the poster map (map units). Run: node tests/e2e/fixtures/build.mjs
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const {koName} = await import(path.join(here, '../../../units/place-explorer/src/korean.js'));

// [area, x, y]: around the places named on the poster.
const AREAS = [['Vice City', 478, 505], ['Port Gellhorn', 306, 395], ['Capri', 298, 507], ['Hamlet', 430, 611], ['Ambrosia', 427, 395]];
const GREEK = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet', 'Kilo', 'Lima', 'Mike',
  'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'Xray', 'Yankee', 'Zulu'];
const BRANDS = ['Pegassi', 'Grotti', 'Bravado', 'Declasse', 'Karin', 'Albany', 'Benefactor', 'Vapid', 'Dinka', 'Ocelot'];
const MODELS = ['Infernus', 'Turismo', 'Banshee', 'Vamos', 'Futo', 'Emperor', 'Dubsta', 'Dominator', 'Jester', 'Jugular',
  'Cheetah', 'Comet', 'Sultan', 'Gauntlet', 'Hellion', 'Growler'];
// group, kind, type, count, name stem (unique per kind)
const PLAN = [
  ['weapons', 'weapon', 'Weapon pickup', 25, 'Armory'], ['weapons', 'knife', 'Melee weapon', 8, 'Blade'],
  ['secrets', 'event', 'Random event', 40, 'Encounter'], ['secrets', 'meteorite', 'Meteorite', 12, 'Skyfall'],
  ['secrets', 'treasure', 'Treasure', 8, 'Bounty'], ['secrets', 'streetart', 'Street art', 6, 'Mural'],
  ['activities', 'race', 'Race', 10, 'Sprint'], ['activities', 'fishing', 'Fishing spot', 5, 'Angler'],
  ['collectibles', 'card', 'Collectible card', 12, 'Trading'], ['collectibles', 'package', 'Hidden package', 10, 'Parcel'],
  ['collectibles', 'safe', 'Safe', 5, 'Vault'], ['collectibles', 'playlist', 'Playlist', 2, 'Mixtape'],
  ['places', 'building', 'Building', 8, 'Tower'], ['places', 'shop', 'Shop', 6, 'Store'], ['places', 'bank', 'Bank', 3, 'Branch'],
];
const rows = [];
let n = 0;
// Every fourth place has no area (shown as 레오니다).
function place(group, kind, type, name) {
  const i = n++, [area, ax, ay] = AREAS[i % AREAS.length], hasArea = i % 4 !== 3;
  const x = +(ax + ((i * 37) % 23) - 11 + (i % 7) * .13).toFixed(2), y = +(ay + ((i * 53) % 19) - 9 + (i % 5) * .11).toFixed(2);
  const r = {id: `${kind}-${String(rows.filter(r => r.kind === kind).length + 1).padStart(3, '0')}`, name, kind, type, group, x, y,
    area: hasArea ? area : '',
    source_urls: [], description: null};
  rows.push(r);
  return r;
}
let k = 0;
for (let b = 0; b < BRANDS.length && k < 60; b++)
  for (let m = b % 3; m < MODELS.length && k < 60; m += 3, k++) place('vehicles', 'vehicle', 'Vehicle spawn', `${BRANDS[b]} ${MODELS[m]}`);
for (const [group, kind, type, count, stem] of PLAN)
  for (let i = 0; i < count; i++) place(group, kind, type, i < 26 ? `${stem} ${GREEK[i]}` : `${stem}s ${GREEK[i - 26]}`);
// A few places carry a hand-written description (shown in the detail panel).
for (const id of ['weapon-001', 'event-001', 'building-001']) rows.find(r => r.id === id).description = '정문 옆 계단으로 올라가면 바로 보여요.';

// Checks the tests rely on.
const hay = rows.map(r => [r.name, r.type, r.area].join(' ').toLowerCase());
const unique = r => hay.filter(h => h.includes(r.name.toLowerCase())).length === 1;
const bad = rows.filter(r => !unique(r));
if (bad.length) throw Error('names not unique: ' + bad.map(r => r.name).join(', '));
if (!rows.filter(r => r.group === 'vehicles').slice(0, 20).some(r => koName(r))) throw Error('no vehicle with a Korean reading');
if (new Set(rows.map(r => r.id)).size !== rows.length) throw Error('duplicate ids');

const verified = {version: 1, pilot: 'vehicles', updated: '2026-12-03', records: {
  'vehicle-002': {status: 'sourced', location_match: 'landmark', location_basis_ko: '출처의 지도 장면과 같은 주차장이에요.',
    how_to_get_ko: '주차장 북쪽 끝에 세워져 있어요.', conditions_ko: '낮에만 나타나요.', notes_ko: '',
    sources: [{url: 'https://example.com/guide/vehicle-2', title: '테스트 공략', publisher: '예시 출판사', type: 'article', accessed: '2026-12-02', supports: ['how_to_get_ko']},
      {url: 'https://example.com/guide/vehicle-2b', title: '두 번째 공략', publisher: '예시', type: 'wiki', accessed: '2026-12-02', supports: ['conditions_ko']}],
    checked_at: '2026-12-02', human_reviewed: false},
  'vehicle-003': {status: 'conflicting', location_match: 'area', location_basis_ko: '', how_to_get_ko: '', conditions_ko: '',
    notes_ko: '한 출처는 밤, 다른 출처는 낮에 나온다고 해요.',
    sources: [{url: 'https://example.com/a', title: 'A', publisher: 'A', type: 'article', accessed: '2026-12-02', supports: ['notes_ko']},
      {url: 'https://example.com/b', title: 'B', publisher: 'B', type: 'video', accessed: '2026-12-02', supports: ['notes_ko'], timestamp: '1:02'}],
    checked_at: '2026-12-02', human_reviewed: false},
  'vehicle-004': {status: 'unconfirmed', location_match: 'unknown', location_basis_ko: '', how_to_get_ko: '', conditions_ko: '', notes_ko: '',
    sources: [], checked_at: '2026-12-02', human_reviewed: false},
}};
fs.writeFileSync(path.join(here, 'locations.json'), JSON.stringify(rows, null, 1));
fs.writeFileSync(path.join(here, 'verified.json'), JSON.stringify(verified, null, 1));
const by = g => rows.filter(r => r.group === g).length;
console.log(`${rows.length} places (default groups ${by('vehicles') + by('weapons') + by('secrets')}), 3 verified records`);
