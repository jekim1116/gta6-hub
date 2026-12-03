# LEONIDA — GTA6 한국어 탐험 지도

Rockstar 공식 인쇄용 지도 포스터에서 직접 만든 지도 위에 네이버 지도 풍 UI를 올린 정적 웹 앱. 팬 사이트로 공개한다(ADR-005). 장소 정보는 빈 상태에서 직접 채운다(ADR-009).

## 실행
개발 중(파일 수정 후 브라우저 새로고침만 하면 반영):
```bash
python3 tools/dev_server.py        # http://localhost:8080, 포트 변경은 뒤에 숫자
```
배포용 결과물 확인:
```bash
python3 tools/build.py && python3 -m http.server 8080 --directory dist
```
npm, API 키, DB가 필요 없다.

## 폴더 구조 (AI-DLC)
```
aidlc-docs/                 문서 (AI-DLC 산출물)
  aidlc-state.md            진행 상태와 다음 행동
  audit.md                  요청·승인 기록(추가만)
  decisions/                ADR 한 건당 파일 하나 (README에 목록)
  inception/                requirements, reverse-engineering, application-design, plans, 리스크
  construction/             유닛별 spec, build-and-test
  operations/               배포
  archive/                  재편 전 원본 문서
units/                      코드 (유닛별)
  map-data/                 포스터 → 지도 pipeline, data (README 참고)
  map-renderer/src/         좌표·스타일·Canvas 대체 렌더러
  place-explorer/           index.html, style.css, src/app.js, catalog.js
  personal-records/src/     localStorage 저장
  shared/src/               DOM 유틸
third_party/maplibre/       MapLibre GL JS 5.13.0 (라이선스 포함)
tools/build.py              units/ → dist/ 조립
tools/dev_server.py         units/를 바로 서빙(캐시 끔, 개발용)
tests/e2e/                  Playwright E2E (테스트용 npm 프로젝트, Node 20; 가상 장소 fixtures 사용)
dist/                       생성물(수정 금지, git 제외)
practice/                   이 프로젝트와 무관한 학습 자료(손대지 않음)
```

## 먼저 읽을 문서
1. `aidlc-docs/aidlc-state.md` — 지금 어디까지 왔는지
2. `aidlc-docs/inception/plans/execution-plan.md` — 앞으로의 순서
3. `aidlc-docs/decisions/README.md` — 결정 목록
4. `aidlc-docs/inception/application-design/units-of-work.md` — 유닛 구성과 의존

## 언어
한국어가 기본이고, 헤더의 `EN` 버튼이나 `?lang=en` 링크로 영어로 볼 수 있다. 문구는 `units/place-explorer/src/messages.js`에 있다(`aidlc-docs/construction/place-explorer/i18n.md`).

## 장소 채우기
1. `python3 tools/dev_server.py`로 사이트를 연다.
2. 지도에서 장소 자리를 **오른쪽 클릭**하면 좌표 `x, y`가 복사된다.
3. `units/map-data/data/locations.json`에 장소를 추가한다. 형식은 `units/map-data/README.md`에 있다.
4. `python3 units/map-data/pipeline/validate.py`로 검사하고, 브라우저를 새로고침한다.

## 테스트
```bash
cd tests/e2e && npx playwright test   # dist를 빌드해 8093 포트에서 돈다
node fixtures/build.mjs               # 가상 장소 fixture를 다시 만들 때만
```

## 출처와 공개 범위
지도 도형과 지명은 Rockstar Games가 공개한 인쇄용 레오니다 지도 포스터에서 만들었다. 포스터에는 별도 라이선스가 없다. 원본 이미지는 저장소에 넣지 않는다. 비공식 팬 사이트로 공개한다. 권리자가 삭제를 요청하면 즉시 내린다(ADR-005 경로 A).
