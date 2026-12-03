# 작업 유닛 (Units of Work)

유닛은 독립적으로 이해·수정·테스트할 수 있는 코드 묶음이다. 소스는 `units/<unit>/`, 설계·진행 문서는 `construction/<unit>/`에 있다.

## 현재 유닛 (구현됨)

| 유닛 | 책임 | 소스 | 의존 |
|---|---|---|---|
| **map-data** | 포스터 → 지도 변환, 장소 데이터 보관·검사 (ADR-009) | `units/map-data/{pipeline,data}` | 없음(Rockstar 포스터 원본만) |
| **map-renderer** | 좌표 변환, 배경 지도 스타일·테마, WebGL 불가 시 Canvas 렌더러 | `units/map-renderer/src` | map-data(런타임에 JSON 읽기) |
| **place-explorer** | 화면(HTML/CSS), 검색·필터·목록·상세·모달, 앱 조립 | `units/place-explorer/` | map-renderer, personal-records, shared |
| **personal-records** | 저장·발견·메모·제보 초안의 브라우저 저장 | `units/personal-records/src` | 없음 |
| **shared** | `$`, `esc`, `download` 같은 DOM 유틸 | `units/shared/src` | 없음 |

외부 라이브러리: `third_party/maplibre/` (MapLibre GL JS 5.13.0, BSD-3).

## 의존 방향

```
place-explorer ──> map-renderer ──(런타임 fetch)──> map-data/data
      │
      ├──> personal-records
      └──> shared
```
하위 유닛은 `place-explorer`를 import하지 않는다. 순환 의존을 만들지 않는다.

## 계획 유닛 (미구현, 폴더 미생성)

| 유닛 | 목적 | 시작 조건 |
|---|---|---|
| data-verification | 증거·획득 조건·확인일을 레코드에 붙이는 검증 파이프라인과 스키마 | 파일럿 범위 결정(실행 계획 2단계) |
| community-reports | 제보 수집 API, 운영자 검토, 버전 이력 | ADR-005 완료, ADR-007 결정 |
| accounts-sync | 로그인, 개인 기록 동기화 | community-reports 이후 필요 시 |
| ai-guide | 자연어 검색, AI 공략, 스크린샷 분석 | 검증 데이터 충분히 축적 |

## 현재 분리의 한계
`place-explorer/src/app.js`는 상태(`rows`, `saved`, `selected`, `map` 등)와 렌더링·이벤트가 한 파일에 남아 있다. 제보 모달, 상세 패널, 필터는 이 상태를 직접 참조해서 상태 컨테이너 없이는 더 쪼갤 수 없다. 첫 Construction 작업으로 상태 컨테이너를 도입하고 `detail`, `filters`, `report`, `records-transfer` 모듈로 나눈다.
