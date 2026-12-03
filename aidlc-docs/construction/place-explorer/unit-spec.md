# 유닛: place-explorer

- 책임: 화면 구조·스타일, 검색·필터·목록·상세·모달, 앱 조립과 부팅.
- 소스: `units/place-explorer/`
  - `index.html`, `style.css`, `icon.svg` (dist 루트로 복사됨. HTML의 경로는 dist 기준)
  - `src/app.js` 상태와 화면 로직 전체
  - `src/catalog.js` 분류·종류·아이콘 데이터
- 의존: map-renderer, personal-records, shared
- 변경 위치 가이드:
  | 작업 | 위치 |
  |---|---|
  | 패널·필터·상세 디자인 | `style.css`, `index.html` |
  | 분류·기본 필터 | `catalog.js`의 `groups`, `app.js`의 `enabled` |
  | 검색·필터 규칙 | `app.js`의 `matches()`, `update()` |
  | 상세 패널·출처 표시 | `app.js`의 `renderDetail()` |
  | 배경 지도 색상 | map-renderer 유닛 |
- 알려진 문제: `app.js`가 상태와 UI를 한 파일에 보유(units-of-work.md 참조).
- 다음 작업: 디자인 검토 결과 반영(실행 계획 1-a), 상태 컨테이너 도입 뒤 `detail`, `filters`, `report` 분리.
