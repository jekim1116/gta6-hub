# Video details (per-video page)

One file per video: `tools/video-batch/.cache/details/claude/<id>.json`. `node tools/video-batch/details.mjs` copies them into
`units/map-data/data/videos.json` as each video's `details`; `export-unreviewed.mjs` keeps them when it re-exports.

**Only what the video shows or says.** Sources: the video's Claude analysis
(`tools/video-batch/.cache/analysis/claude/<id>.json`: items, location, how_to_get, evidence timeline), the OCR lines in
`~/Movies/gta6-guides/_keyframes/<id>/keyframes.json`, the keyframe images next to it, and the video title. Never add
prices, stats, spawn times, requirements or names from general GTA knowledge or guesses (ADR-003). Unknown → leave it out.
An OCR reading you are unsure of, or a value known only from narration, a caption or the title, gets `"uncertain": true`
(facts; the site shows "확인 필요") or is left out.

```json
{
 "id": "zQuGITZvm5s",
 "summary_ko": "2~3문장. 영상이 무엇을 보여 주는지: 어떤 항목을, 어디서, 어떻게 얻는지.",
 "summary_en": "Same in English.",
 "items": [{"name": "Pfister Growler", "type_ko": "스포츠카", "type_en": "Sports car"}],
 "facts": [
  {"key": "sell_price", "value": "$5,700"},
  {"key": "register_fee", "value": "$29,450"},
  {"key": "access", "value": "Key Cloner"},
  {"key": "security", "value": "Alarmed", "value_ko": "경보 장치"},
  {"key": "tracker", "value": "Standard"},
  {"key": "other", "label_ko": "탄약", "label_en": "Ammo", "value": "5.56mm", "uncertain": true}
 ],
 "steps_ko": ["지도의 VCIA 공항 바로 남쪽으로 갑니다.", "..."],
 "steps_en": ["Go just south of VCIA airport.", "..."],
 "tips_ko": ["차량이 없으면 저장 후 다시 불러오세요."],
 "tips_en": ["If it is not there, save and reload."],
 "timeline": [{"t": 1, "ko": "일시정지 지도에서 위치 표시", "en": "Pause map shows the spot"}]
}
```

| field | rule |
|---|---|
| `summary_ko` / `summary_en` | required, 1–3 sentences, plain. Korean is natural Korean; in-game proper names stay in English (Pfister Growler, Key Cloner, VCIA). |
| `items` | every distinct item the video gets/shows as its subject (vehicle make + model, weapon full in-game name, collectible name). `type_*` short: 스포츠카/SUV/오토바이/보트, 돌격소총/권총/저격소총/근접 무기, 수집품, 이스터에그 … Empty list if none. |
| `facts[].key` | one of `sell_price` 판매가, `register_fee` 등록비, `buy_price` 구매가, `reward` 보상, `access` 접근 방법, `security` 보안, `tracker` 추적기, `spawn_time` 등장 시간, `requirement` 조건, `mission` 관련 의뢰, `contact` 의뢰인, `weapon_type` 무기 종류, `ammo` 탄약, `count` 수량, `other` (then `label_ko` and `label_en` required). Values as shown in game (`$5,700`, `Key Cloner`). `value_ko` optional Korean gloss. Several items in one video: put the item name at the start of `value` (`"Pfister Growler: $5,700"`) or use `other` labels. |
| `steps_*` | ordered how-to steps from the video, 0–6. Same count in ko and en. |
| `tips_*` | extra notes from the video (respawn trick, danger, alternative), 0–4. Same count in ko and en. |
| `timeline` | 0–8 key moments, `t` = integer seconds into the video (from the evidence timestamps / keyframe file names `tNNN.jpg`), ascending, within the video length. |
