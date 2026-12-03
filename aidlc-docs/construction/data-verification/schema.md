# 유닛: data-verification — 검증 기록 스키마 (파일럿: 차량)

- 책임: 장소(`locations.json`)에 공개 출처로 뒷받침되는 획득 방법·조건·근거 링크·확인일을 덧붙인다. ADR-003의 "AI로 빈칸을 채우지 않는다"를 지키는 방법이다.
- 파일: `units/map-data/data/verified.json` (데이터), `units/map-data/pipeline/validate_verified.py` (검사)
- 원본은 건드리지 않는다. `locations.json`은 그대로 두고 `id`로만 연결한다. 화면은 두 파일을 합쳐 보여 준다.
- 관련: ADR-003, ADR-005(경로 A, 비상업), 기능 목록 1-5

## 파일 구조
```json
{"version": 1, "pilot": "vehicles", "updated": "2026-12-03",
 "records": {
  "<locations.json id>": {
   "status": "sourced | conflicting | unconfirmed",
   "location_match": "landmark | area | mismatch | unknown",
   "location_basis_ko": "핀 위치와 출처 위치를 어떻게 대조했는지",
   "how_to_get_ko": "얻는 방법(출처 내용 요약)",
   "conditions_ko": "선행 미션·시간대·필요 도구·수배 등 조건",
   "notes_ko": "보수, 다른 위치, 출처 간 차이 등",
   "sources": [
    {"url": "https://...", "title": "...", "publisher": "...",
     "type": "official | article | wiki | video | forum",
     "accessed": "YYYY-MM-DD", "timestamp": "mm:ss (영상만, 선택)",
     "supports": "이 출처가 뒷받침하는 주장"}],
   "checked_at": "YYYY-MM-DD",
   "human_reviewed": false}}}
```
- 키는 `locations.json`의 `id`이며 `group: vehicles`, `kind: vehicle` 레코드만 허용한다(파일럿 범위).
- 모르는 텍스트 필드는 `""`로 둔다. 추측으로 채우지 않는다.
- `human_reviewed`: 사람이 게임이나 출처를 직접 확인했으면 `true`. 이번 파일럿은 모두 `false`(AI가 웹 출처를 읽고 작성).

## 상태 규칙
| status | 뜻 | 조건 |
|---|---|---|
| `sourced` | 출처로 뒷받침됨 | 핀 위치가 출처의 지역·랜드마크와 맞고(`location_match`가 `landmark`나 `area`), `how_to_get_ko`가 출처로 뒷받침되며, 출처끼리 같은 사항에서 모순이 없다 |
| `conflicting` | 출처끼리 다름 | 같은 사항(위치 세부, 조건 등)을 출처들이 다르게 말한다. 차이를 `notes_ko`에 적고 출처를 2개 이상 단다 |
| `unconfirmed` | 확인 안 됨 | 출처가 없거나, 이 핀 위치를 뒷받침하는 출처가 없다. `how_to_get_ko`, `conditions_ko`는 비운다. 출처가 다른 곳을 말하면 그 사실만 `notes_ko`에 출처와 함께 적는다 |

- 같은 차종이 여러 곳에 나오는 것은 모순이 아니다. 다른 위치는 `notes_ko`에 "다른 위치"로 적는다(Randy 목록은 같은 차종이면 어디서 훔쳐도 인정된다는 출처가 있다).
- `sourced`는 "출처가 이렇게 말한다"는 뜻이지 게임에서 직접 확인했다는 뜻이 아니다. 출처가 1곳뿐이면 `notes_ko`에 적는다.

## location_match
게임 좌표를 출처에서 얻을 수 없으므로 지역·랜드마크 수준으로만 대조한다.
- `landmark`: 출처가 말한 건물·시설과 같은 이름의 데이터셋 항목이 핀 바로 옆에 있다.
- `area`: 출처가 말한 동네·섬·기지와 핀의 지역이 맞는다. 건물 단위는 확인 못 함.
- `mismatch`: 출처가 다른 지역을 말한다.
- `unknown`: 대조할 출처가 없다.

수집 방법을 밝히지 않은 위치 데이터셋(예: 예전에 쓰던 Open GTA 6 Map)은 `sources`에 넣지 않는다. `validate_verified.py`가 막는다.

## 작성 규칙 (ADR-003)
1. 비어 있지 않은 주장은 모두 `sources`의 `supports`로 뒷받침한다. 출처가 없으면 비우고 `unconfirmed`.
2. 출처 문장을 길게 옮기지 않는다. 한국어로 짧게 요약한다. 게임 지명·차종·미션명은 영어 원문을 유지한다(게임 내 검색용).
3. 이미지·영상은 내려받거나 넣지 않는다. URL만 둔다. YouTube는 `type: video`와 `timestamp`로 쓸 수 있다.
4. 광고·제휴 링크는 넣지 않는다(ADR-005 경로 A).
5. 출처 접속일(`accessed`)과 검토일(`checked_at`)을 남긴다. 게임 패치로 스폰이 바뀔 수 있으므로 오래된 기록은 다시 확인한다.

## 검사
```bash
python3 units/map-data/pipeline/validate_verified.py
```
id 존재·차량 여부, status·location_match 값, 텍스트가 있으면 출처 1개 이상, URL은 http(s), 날짜는 ISO이고 `updated` 이후가 아님, `sourced`·`conflicting`·`unconfirmed`별 조건, 원천 데이터셋을 출처로 쓰지 않음을 확인한다.

## 화면 표시 제안(미구현)
- `sourced`: "출처 있음 · N개 · 확인일" 배지, 획득 방법·조건, 출처 링크 목록
- `conflicting`: "출처 간 차이" 배지와 `notes_ko`
- `unconfirmed` 또는 기록 없음: 지금처럼 "추가 확인 필요"
- `human_reviewed: false`이면 "AI 수집, 사람 검토 전" 문구를 함께 표시

## 파일럿 결과 (2026-12-03)
> 옛 상위 데이터의 장소 ID 기준이다. ADR-009로 장소를 비우면서 이 기록 34건은 `archive/upstream-a1eda8d/data/verified.json`으로 옮겼고, 사이트에서는 쓰지 않는다.

- 게임 상태: GTA VI는 2026-11-19 PS5·Xbox Series X|S로 출시됨(Take-Two 발표 첫날 매출 기사 다수). 출시 후 공략 기사·위키가 많다.
- 대상: 차량 455건 중 34건. Moses 의뢰 7건과 보상 Sultan, Randy 의뢰 9건, Vanessa의 Growler, Starfish·Rialto 섬 슈퍼카, 군 기지·수상기·헬기, '55 Stanier.
- 결과: `sourced` 27, `conflicting` 2, `unconfirmed` 5. 출처 인용 88건(모두 기사형 공략 사이트).
- 발견: Randy의 Tempesta·Paragon, Mamba GT 핀은 출처가 말하는 위치와 다른 지역에 있다. 원천 데이터의 핀 위치 오류이거나 출처가 다루지 않은 다른 스폰일 수 있다. '55 Stanier의 데이터셋 이름 "(Ultimate Edition)"은 출처 설명(예약 특전 Vintage Vice City Pack)과 다르다.
- 한계: 출처 본문은 웹 요약 도구로 읽었고 일부만 원문 문장으로 대조했다. 공략 사이트끼리 서로 베꼈을 수 있어 출처 수가 곧 독립 확인 수는 아니다. Rockstar 공식 자료는 차량 위치를 다루지 않는다.
