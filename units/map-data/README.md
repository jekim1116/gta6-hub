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
   ../.venv/bin/python poster_vectorize.py   # 2단계: land/surface/roads/rails.json 생성
   ../.venv/bin/python labels_source.py      # 지명 74개 → labels.json (눈으로 읽은 목록)
   python3 validate.py                       # 검사
   ```
   `build/classes_preview.png`로 분류 결과를 눈으로 확인할 수 있다.
   출력은 좌표 소수 4자리이고, 레이어·종류별로 8도 격자 칸마다 Multi* 도형 하나로 묶는다. 파일 크기와 첫 로딩 시간을 줄이기 위해서다.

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

- 지명 글자 밑에 깔린 도로는 양 끝이 서로 마주 보는 경우에만 이어 붙인다. 나머지는 끊겨 보일 수 있다.
- 도로 등급(고속도로·간선·일반)은 선 굵기와 색으로 추정했다. 포스터 범례와 다를 수 있다.
- 포스터에 없는 정보(고도, 건물 하나하나, 도로 이름)는 없다.

## 권리

포스터는 Rockstar Games가 공개한 자료이며 별도 라이선스가 없다. 비상업 팬 사이트로만 쓴다 (ADR-005 경로 A). 원본 이미지는 저장소에 넣지 않는다.

옛 상위 데이터(Open GTA 6 Map)는 2026-12-03에 저장소에서 완전히 지웠다. 지도 파일은 포스터 한 장과 `pipeline/`만으로 다시 만들 수 있고, 옛 데이터가 없는 상태에서 다시 만든 결과가 바이트 단위로 같았다.
