# map-data

지도 도형은 Rockstar 공식 인쇄용 포스터 한 장에서 만든다. 장소(`locations.json`)는 비어 있는 상태에서 직접 채운다 (ADR-009).

```
source/     포스터 원본 (git 제외, 직접 내려받음)
build/      중간 결과 래스터 (git 제외)
pipeline/   변환·검사 스크립트
data/       사이트가 읽는 파일 (tools/build.py가 dist/data로 복사)
```

## 지도 다시 만들기

1. 포스터를 받는다: https://www.rockstargames.com/VI/media/artwork-wallpapers 의 "Leonida Map Poster (Printable)".
   `source/Leonida_Map_Poster_Printable.jpg`로 저장한다 (5775×7900 px, CMYK).
2. 파이썬 환경 (한 번만):
   ```bash
   cd units/map-data
   python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
   ```
3. 실행 (`pipeline/` 안에서):
   ```bash
   ../.venv/bin/python poster_classify.py    # 1단계: 픽셀 분류, 글자·격자·범례 제거 (약 45초)
   ../.venv/bin/python labels_source.py      # 2단계: 지명 152개 → labels.json, 도로 번호 방패 25개 → shields.json
   ../.venv/bin/python poster_vectorize.py   # 3단계: land/surface/roads/streets/rails.json 생성 (방패 위치를 읽는다)
   python3 validate.py                       # 검사
   ../.venv/bin/python compare_tiles.py      # (선택) 포스터와 타일별 비교 → build/compare/report.html
   ```
   `build/classes_preview.png`로 분류 결과를 눈으로 확인할 수 있다.
   `surface.json`의 `layer`: 육지 위에 `park`(녹지 전체)와 그 색조 `forest`(짙음)·`wetland`(옅음)·`grass`(밝은 잔디), `urban`,
   `sand`, `paved`, `building`; 육지 아래에 물 색조 `shallow`(대륙붕)·`shore`(연안 띠·호수·강). 포스터가 물은 깊이로 세 단계,
   녹지는 네 색조로 칠하기 때문이다(기준값은 `aidlc-docs/reference/map-style-reference.md`).
   출력은 좌표 소수 4자리이고, 레이어·종류별로 8도 격자 칸마다 Multi* 도형 하나로 묶는다. 파일 크기와 첫 로딩 시간을 줄이기 위해서다.
   지명과 방패는 인쇄 해상도 포스터를 1000 px 조각으로 잘라 100 px 좌표 격자를 겹쳐 놓고 눈으로 읽었다. 포스터에 인쇄된
   이름은 모두 들어 있다. `labels.json` 행은 `[이름, x, y, main, minzoom, kind]`이고, kind는 포스터의 글자 모양을 따른다:
   county(큰 흰 대문자), city(흰 소문자 섞임), area(크림색 대문자: 동네·지역·공원), island, water(바다·만·호수·강, 기울임꼴),
   poi(작은 보라색 시설 이름). `shields.json` 행은 `[종류, 번호, x, y]`이고 종류는 interstate, us, state, county, toll이다.
   도로는 포스터가 그린 선을 따라간다. 포스터는 번호 도로(주간·연방·주·카운티·유료)만 흰색으로 그리는데, 분리대가
   있는 두 차로에서 도심에서는 여섯 차로까지, 차로가 붙은 곳은 폭 25 px의 띠로도 그린다. 번호 도로는 차도(carriageway)
   단위로 추적한다: 흰(min RGB 218 이상) 픽셀을 2~3 px 분리대 너머로 이어 붙여(닫힘 3 px) 띠 하나를 만들고 그 중심선을
   뽑는다. 중앙분리대가 7 px 이상이면 두 띠, 붙으면 하나다. (차로 하나하나를 따로 추적하면 차로가 합쳐지고 갈라질 때마다
   짧은 가닥으로 끊기고, 차로 가장자리의 요철이 그대로 선에 남았다.) 띠 위의 선은 highway, 굵은(6.5 px 이상) 회색 도로가
   150 px 넘게 이어지면 main, 나머지 회색 선은 street다. 녹지 위의 가는 회색 길은 바탕보다 붉은 채널이 밝은 선으로
   잡고(분류 단계), 점선처럼 끊긴 회색 조각은 6 px까지 이어 붙인다. 폭 8 px 이상의 짧은 흰 막대는 활주로라 면(paved)으로
   그리고, 회색 19 px·흰색 33 px 이상의 덩어리(주차장·에이프런·광장)도 면이다. 다리·둑길은 도로 밑 바탕으로 땅·물을
   정하므로 물 위에 도로로 남는다. 띠 윤곽의 요철이 만드는 짧은 가지(띠 폭의 1.5배 미만)는 버리되 지명·방패 12 px 안에서 끝나는 토막은 남기고(지명이 자른 도로의 이음 출발점), 중심선은 경로마다
   가우시안(σ = 3 px 또는 띠 폭의 1/3)으로 평활화한다. 지명 글상자 안이라도 글자 밖을 지나는 도로는 남긴다(분류 단계).
   끊긴 도로는 같은 등급의 끝끼리 양 끝 방향을 살린 곡선으로 잇는다: 지명·방패 밑은 번호 도로 420 px, 골목길 200 px까지
   (같은 지명·방패에 닿은 두 끝은 60°까지 꺾여도 잇고, 다른 곳은 서로 마주 봐야 한다), 그 밖의 짧은 끊김은 30 px까지.
   도로는 두 파일로 나뉜다. `roads.json`에는 고속도로와 큰길(highway, main)이, `streets.json`에는 골목길(street)이 들어간다.
   골목길은 첫 화면(확대 2.2 미만)에서 보이지 않으므로, 사이트는 로딩 화면이 닫힌 뒤에 `streets.json`을 불러온다.
   `compare_tiles.py`는 포스터의 600 px 격자 칸마다 포스터·생성 지도·겹침 그림과 도로 재현율/정밀도를 만들어
   `build/compare/report.html`에 모은다. 고친 뒤 어디가 나빠졌는지 보는 용도다(`--help` 대신 파일 머리말 참고).

## 좌표

- 지도 단위 = 포스터 픽셀 / 12 + 160. 1024 단위 정사각형 위의 값이다.
- 지도 안쪽 범위는 x 177..625, y 177..802다.
- 사이트에서 지도를 **오른쪽 클릭**하면 그 자리의 `x, y`가 클립보드에 복사된다.
- 렌더러는 이 값을 가상 Web Mercator 경위도로 바꾼다 (`map-renderer/src/coords.js`).

## 장소 기록 형식 (`data/locations.json`)

목록 하나에 장소 객체를 넣는다. 빈 목록도 된다.

```json
[
  {"id": "vamos-little-cuba", "name": "Vamos", "group": "vehicles", "kind": "vehicle",
   "x": 452.3, "y": 512.8, "area": "Vice City", "type": "Muscle car",
   "description": "주차장 북쪽 끝에 있어요.", "source_urls": ["https://example.com/guide"]}
]
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `id` | 예 | 영문 소문자·숫자·하이픈. 다른 장소와 겹치면 안 된다. `?pin=ID` 링크에 쓰인다 |
| `name` | 예 | 이름 (검색 대상) |
| `group` | 예 | `vehicles` `weapons` `secrets` `activities` `collectibles` `places` |
| `kind` | 예 | 세부 종류. `place-explorer/src/catalog.js`에 있으면 한국어 이름과 필터가 붙는다 |
| `x`, `y` | 예 | 지도 단위. 오른쪽 클릭으로 복사한 값 |
| `area`, `type`, `region` | 아니오 | 지역, 종류 설명 (검색 대상) |
| `description` | 아니오 | 있으면 상세 창에 보인다 |
| `source_urls` | 아니오 | 근거 링크 (http/https) |

다른 필드는 사이트가 무시한다. 고친 뒤에는 `python3 pipeline/validate.py`를 돌린다.

## 알려진 한계

- 지명·방패 밑에 깔린 도로는 양 끝이 같은 지명에 닿거나 서로 마주 보는 경우에만 이어 붙인다. 나머지는 끊겨 보일 수 있다.
- 도로 등급은 색(흰색 = 번호 도로)과 굵기로 정했다. 번호 없는 흰 진입로·램프도 highway가 된다.
- 큰 지명 밑에서 도로가 꺾이는 곳은 양 끝 방향으로 만든 곡선으로 잇는다. 실제 모양과 다를 수 있다.
- 지명 글자가 완전히 덮은 작은 섬·건물은 복원하지 못한다(주변에서 가장 흔한 바탕으로 채운다).
- 포스터에 없는 정보(고도, 건물 하나하나, 도로 이름)는 없다.

## 권리

포스터는 Rockstar Games가 공개한 자료이며 별도 라이선스가 없다. 비상업 팬 사이트로만 쓴다 (ADR-005 경로 A). 원본 이미지는 저장소에 넣지 않는다.

옛 상위 데이터(Open GTA 6 Map)는 2026-12-03에 저장소에서 완전히 지웠다. 지도 파일은 포스터 한 장과 `pipeline/`만으로 다시 만들 수 있고, 옛 데이터가 없는 상태에서 다시 만든 결과가 바이트 단위로 같았다.
