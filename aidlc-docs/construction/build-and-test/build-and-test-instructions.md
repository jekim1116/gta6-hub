# 빌드와 테스트

## 빌드 (필수)
```bash
python3 tools/build.py          # units/ → dist/ 조립 (표준 라이브러리만 사용)
```
`dist/`는 생성물이다. 수정은 `units/`에서 하고 다시 빌드한다.

## 실행
```bash
python3 tools/build.py && python3 -m http.server 8080 --directory dist
```
http://localhost:8080 . 파일로 직접 열면 모듈·데이터 요청이 막힌다. 종료는 `Ctrl+C`.

## 검증
```bash
python3 units/map-data/pipeline/validate.py
```
장소 형식(id 중복, 분류, 좌표 범위), 지명, 지도 파일, 유닛 소스 파일 존재를 확인한다. 영상·검증 기록은 `validate_videos.py`, `validate_verified.py`로 검사한다.

JS 문법 검사: `node --check`는 ES module을 CommonJS로 읽는다. 파일을 `.mjs`로 복사해 검사한다. Node 14에서는 `canvas-map.js`의 `??=`를 지원하지 않아 실패한다(Node 15 이상 필요, 코드 결함 아님).

브라우저 스모크 테스트(헤드리스 Chrome, macOS):
```bash
python3 -m http.server 8080 --directory dist &
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --virtual-time-budget=8000 --dump-dom http://localhost:8080/ | grep -o 'id="resultCount">[^<]*'
```
기대값: 기본 필터(차량·무기·숨겨진 발견)에 해당하는 장소 수. 장소가 비어 있으면 `0개`. `id="loading"`에 `hidden`이 있어야 한다.

## E2E 테스트 (Playwright)
위치: `tests/e2e/`. 앱 자체는 npm이 필요 없고, 이 폴더만 테스트용 npm 프로젝트다.
```bash
source ~/.nvm/nvm.sh && nvm use 20     # Playwright는 Node 18+ 필요 (기본 Node 14로는 불가)
cd tests/e2e && npm install            # 처음 한 번
npx playwright test                    # dist 빌드 → 정적 서버(8093) → 테스트
```
설치된 Google Chrome을 사용한다(브라우저 별도 다운로드 없음).

테스트는 사이트의 `locations.json`·`verified.json` 대신 가상 장소 214개(`tests/e2e/fixtures/`)를 쓴다. 가상 데이터를 바꾸려면 `node tests/e2e/fixtures/build.mjs`를 고쳐 다시 실행한다.

| 파일 | 대상 요구사항 |
|---|---|
| `fr-map-and-explore.spec.js` | FR-01~05 |
| `fr-no-webgl.spec.js` | FR-01 (WebGL 없이) |
| `fr-records.spec.js` | FR-06~08, NFR-01, NFR-02 |
| `fr-sources-and-trust.spec.js` | FR-09, NFR-03, NFR-04, NFR-05 |

결과(2026-12-03): 52건 통과.

## 검증하지 않는 것
- WebGL 경로의 지도 조작(드래그·핀 묶음 클릭). 테스트는 지도 위 제스처가 아니라 버튼과 UI로 확인한다. 실제 WebGL 렌더러는 사용자의 브라우저에서 확인해야 한다.
- 디자인·조작감, 실기기 성능, 게임 내 정확도, 권리 상태.

## 지도 재생성 (보통 불필요)
포스터에서 지도 파일을 다시 만든다. 순서는 `units/map-data/README.md`에 있다(포스터 원본과 파이썬 가상환경 필요).
