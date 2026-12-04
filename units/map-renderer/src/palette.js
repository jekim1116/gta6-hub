// Base-map colour palettes (original styling).
// casing*: outline drawn under each road. In dark mode it equals land, so roads keep the original "cut-out" look.
// light: Naver Map "일반지도". land, water, park, road, casing and main-road colours were measured from the user's
// screenshot (aidlc-docs/reference/naver-map-detail.png, 2026-12-03); highway and sand were matched by eye earlier:
// near-white neutral land, sky-blue water, pale green parks, light grey buildings with a darker edge,
// white local roads with faint grey casing, pale-yellow arterials (국도 style) and peach-orange highways.
// Surface tones (2026-12-04, matched by eye to the poster's own distinctions, keeping the Naver tone): the poster
// tints the sea by depth (ocean = open sea, shallow = the lighter shelf, shore = the palest band along the coast,
// lakes and rivers; shallow and shore are drawn under the land) and paints four greens (park = its mid blue-green,
// forest darker, wetland paler, grass the bright saturated green of golf courses and orchards). Buildings get a cool
// blue-grey as on the poster, so city blocks read apart from the plain urban grey.
// The coast stroke is off in the light theme (Naver has none). waterLabel: names of seas, bays, lakes and rivers, in
// blue italics as on Naver and on the poster.
export const palette={
 dark:{ocean:'#102a36',land:'#263b3c',coast:'#557466',park:'#304943',forest:'#28403a',wetland:'#38524b',grass:'#3b5944',urban:'#304344',building:'#3f4d55',buildingLine:'#4a5862',sand:'#4e5547',paved:'#424f4a',shallow:'#17343d',shore:'#1d3e49',road:'#5f7470',main:'#9daba0',highway:'#bbbd9c',rail:'#697b70',railCasing:'#263b3c',casing:'#263b3c',mainCasing:'#263b3c',highwayCasing:'#263b3c',minorOpacity:.48,coastOpacity:.48,label:'#d5e3d19c',waterLabel:'#86b5c9b3'},
 light:{ocean:'#9ec5ea',land:'#f7f7f7',coast:'#9cc6ea',park:'#cfe3b5',forest:'#b4d297',wetland:'#e1ecd0',grass:'#c7ea9c',urban:'#ededed',building:'#dde3eb',buildingLine:'#c5cdd8',sand:'#f1e7c9',paved:'#e4e4e4',shallow:'#b3d4f1',shore:'#c9e3f7',road:'#ffffff',main:'#fbf0bc',highway:'#f7c58b',rail:'#ffffff',railCasing:'#9c9c9c',casing:'#c3c3c3',mainCasing:'#e9d79b',highwayCasing:'#e2a563',minorOpacity:1,coastOpacity:0,label:'#666666',waterLabel:'#4f86b8'}};
