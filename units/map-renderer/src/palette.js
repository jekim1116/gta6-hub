// Base-map colour palettes (original styling).
// casing*: outline drawn under each road. In dark mode it equals land, so roads keep the original "cut-out" look.
// light: Naver Map "일반지도". land, water, park, road, casing and main-road colours were measured from the user's
// screenshot (aidlc-docs/reference/naver-map-detail.png, 2026-12-03); highway and sand were matched by eye earlier:
// near-white neutral land, sky-blue water, pale green parks, light grey buildings with a darker edge,
// white local roads with faint grey casing, pale-yellow arterials (국도 style) and peach-orange highways.
// The poster map has no shallow-sea layer; 'shallow' stays in the palette for the style's layer list only.
// The coast stroke is off in the light theme (Naver has none). waterLabel: names of seas, bays, lakes and rivers, in
// blue italics as on Naver and on the poster.
export const palette={
 dark:{ocean:'#102a36',land:'#263b3c',coast:'#557466',park:'#304943',urban:'#304344',building:'#3e4c47',buildingLine:'#3e4c47',sand:'#4e5547',paved:'#424f4a',shallow:'#17343d',road:'#5f7470',main:'#9daba0',highway:'#bbbd9c',rail:'#697b70',railCasing:'#263b3c',casing:'#263b3c',mainCasing:'#263b3c',highwayCasing:'#263b3c',minorOpacity:.48,coastOpacity:.48,label:'#d5e3d19c',waterLabel:'#86b5c9b3'},
 light:{ocean:'#add0ef',land:'#f7f7f7',coast:'#9cc6ea',park:'#dcebc8',urban:'#f3f3f3',building:'#e9e9e9',buildingLine:'#d6d6d6',sand:'#f3ecd6',paved:'#ececec',shallow:'#add0ef',road:'#ffffff',main:'#fbf0bc',highway:'#f7c58b',rail:'#ffffff',railCasing:'#9c9c9c',casing:'#c3c3c3',mainCasing:'#e9d79b',highwayCasing:'#e2a563',minorOpacity:1,coastOpacity:0,label:'#666666',waterLabel:'#4f86b8'}};
