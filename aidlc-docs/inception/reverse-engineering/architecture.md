# 현재 아키텍처 (역공학 결과)

## 런타임
- 정적 파일만 사용한다. 서버 로직, DB, 인증 없음.
- `dist/index.html`이 `vendor/maplibre-gl.js`를 일반 스크립트로, `units/place-explorer/src/app.js`를 ES module로 로드한다.
- `app.js` 부팅: `data/locations.json` fetch → 필터/목록 렌더 → MapLibre 초기화. `maplibregl`이 없거나 `new maplibregl.Map`이 실패하면 `CanvasMap`으로 대체한다.
- 지도 도형은 `data/{land,surface,roads,rails}.json`, 지역명은 `data/labels.json`에서 읽는다.
- 개인 기록은 localStorage 키 `leonida.saved|found|notes|reports`.

## 모듈 구성
| 파일 | 내용 |
|---|---|
| `place-explorer/src/app.js` | 상태, 필터·검색, 목록, 상세, 모달(소개·제보), 가져오기/내보내기, 이벤트 연결, 부팅 |
| `place-explorer/src/catalog.js` | 분류(groups), 종류 한글명(kinds), 아이콘 SVG 경로 |
| `map-renderer/src/map-style.js` | `mapStyle(light)`, `applyTheme(map, light)` |
| `map-renderer/src/palette.js` | 밝은/어두운 색상표 |
| `map-renderer/src/coords.js` | `toLL`, `toXY` (가상 Web Mercator) |
| `map-renderer/src/canvas-map.js` | MapLibre 호환 인터페이스를 흉내 내는 Canvas 렌더러 |
| `personal-records/src/storage.js` | `readStorage`, `persist` |
| `shared/src/dom.js` | `$`, `$$`, `esc`, `download` |

## 좌표
- 원천: 1024 단위 지도, x 동쪽·y 남쪽.
- 앱: 원천 x/y와 가상 Web Mercator lng/lat을 함께 저장한다. 실제 지구 위경도나 GPS가 아니며 게임 내 미터 거리가 아니다.
- `canvas-map.js`는 같은 변환식을 자체 복사본(`worldToLL`, `llToWorld`)으로 갖고 있다. `coords.js`와 통합하면 중복이 줄어든다(미착수).

## 데이터 레코드 (`locations.json`)
필수 `id, name, group, kind, x, y`. 선택 `type, area, region, description, source_urls`. `ll`은 사이트가 x/y로 계산한다. 형식과 검사는 `units/map-data/README.md`, `pipeline/validate.py`.
2026-12-03부터 0건에서 직접 채운다(ADR-009). 그 전에는 Open GTA 6 Map 데이터 5,838건을 썼다.

## 알려진 구조 문제
1. `app.js` 단일 파일에 상태와 UI가 결합됨(units-of-work.md 참조).
2. 두 렌더러가 스타일 표현식을 따로 해석한다. 색상 변경 시 둘 다 확인해야 한다.
3. `prepare_data.py`는 원천 Git 커밋을 강제 검증하지 않는다.
4. 글꼴은 Google Fonts를 요청한다(오프라인 완전 동작 미검증).
5. 테스트는 `validate.py`(데이터·파일 존재)뿐이며 UI 자동 테스트가 없다.
