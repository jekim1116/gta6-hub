# ADR-008: AI-DLC 폴더 구조와 dist 조립 방식

- 상태: 확정 (2026-12-01 사용자 확인)
- 날짜: 2026-12-01
- 출처: archive/GTA6_goals_and_decisions_2026-12-01.md (신규)

## 배경
단일 폴더에 문서·스크립트·산출물이 섞여 있었고, `dist/`가 소스와 산출물을 겸했다. `app.js` 한 파일에 상태·UI·지도 스타일이 모여 있었다.

## 결정
- 문서는 `aidlc-docs/`(inception / construction / operations / decisions), 코드는 `units/<unit>/`에 둔다.
- 유닛: map-data, map-renderer, place-explorer, personal-records, shared (`inception/application-design/units-of-work.md`).
- 외부 라이브러리는 `third_party/maplibre/`.
- `dist/`는 `python3 tools/build.py`가 만드는 생성물이며 직접 수정하지 않는다. 유닛 `src/`를 `dist/units/<unit>/src/`에 그대로 복사하므로 상대 import 경로가 소스와 배포에서 같다.
- 기존 `MANIFEST.sha256`은 경로가 바뀌어 폐기했다. 필요하면 build 결과로 다시 만든다.

## 결과
- 빌드 단계가 하나 생겼다(표준 라이브러리 Python 복사뿐).
- 이번 분리는 로직 변경 없이 상수·순수 함수·저장 계층만 옮겼다. 상태와 화면 로직은 `place-explorer/src/app.js`에 남아 있다.
