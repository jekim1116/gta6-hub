# YouTube 영상 연결 (공식 임베드 플레이어)

- 코드: `units/place-explorer/src/youtube.js` (데이터 읽기, 썸네일 카드, 플레이어 자리, AI 분석 요약), `app.js` (영상 패널 격자, 상세 영상 줄, 지도 강조)
- 데이터: `units/map-data/data/videos.json` (지금은 빈 목록), 검사 `units/map-data/pipeline/validate_videos.py`
- 테스트: `tests/e2e/specs/fr-videos.spec.js`
- 근거: 사용자 결정(2026-12-03) "YouTube Shorts는 공식 임베드 플레이어로 연결한다", "영상은 지도와 연결될 때만 의미가 있다", "썸네일은 유지한다(재생 전에 불러와도 된다), 영상 목록은 촘촘하게"
- 상태: 화면과 검사 완료. 영상 데이터는 아직 없다. 실제 영상을 추측해 넣지 않는다(ADR-003)

## 데이터 형식
```json
{"version": 1, "updated": "YYYY-MM-DD",
 "videos": [{
  "id": "11자 YouTube 영상 ID",
  "title": "", "channel": "", "published": "YYYY-MM-DD 또는 ''",
  "duration_s": 0, "format": "short | video", "start_s": 0,
  "category": "vehicles | weapons | secrets | activities | collectibles | places",
  "place_ids": ["locations.json id"], "item_name": "",
  "link_method": "manual | auto | ai", "status": "approved | auto | pending",
  "fetched_at": "YYYY-MM-DD",
  "analysis": {"item": "", "location_desc": "", "location_ko": "", "area": "", "landmarks": [],
               "map_scene_s": 0, "how_to_get_ko": "", "confidence": 0.0,
               "match_reason": "", "model": "", "analyzed_at": "YYYY-MM-DD"}}]}
```
`analysis`는 선택이다(일괄 작업의 AI 분석 결과). 화면은 모르는 값·형식이 틀린 값을 빈 값으로 보고 건너뛴다.
| 필드 | 뜻 |
|---|---|
| `id` | `^[A-Za-z0-9_-]{11}$`. 화면은 URL을 만들기 전에 이 형식을 다시 검사한다 |
| `format` | `short`는 세로 9:16, `video`는 가로 16:9로 보여 준다 |
| `start_s` | 재생 시작 초. 해당 장면부터 시작한다 |
| `place_ids` | 영상이 다루는 장소. **비어 있으면 어디에도 보이지 않는다** |
| `link_method` | `manual` 사람이 연결, `auto` 규칙으로 자동 연결, `ai` AI가 추정 |
| `status` | `approved`·`auto`만 보인다. `pending`은 절대 보이지 않는다 |
| `fetched_at` | YouTube API로 제목·채널 등을 가져온 날. 30일 안에 다시 가져오거나 지워야 한다 |
| `analysis.location_ko` / `location_desc` | "AI가 본 위치". 한국어가 없으면 영문 설명 |
| `analysis.item`, `how_to_get_ko`, `match_reason` | "AI가 본 항목", "얻는 방법(AI 요약)", "연결 이유" |
| `analysis.confidence` | 0~1. 0.75 이상 높음, 0.5 이상 중간, 그 아래 낮음 |
| `analysis.map_scene_s` | 영상 안에서 지도(위치)가 보이는 초. 있으면 "지도 장면부터 재생" 버튼 |

검사: `python3 units/map-data/pipeline/validate_videos.py [파일]`
- 실패: ID 형식·중복, 열거값, 없는 장소 ID, 날짜 형식, `updated` 이후 날짜, 정수가 아닌 시간, 모르는 필드
- 경고(실패 아님): `fetched_at`이 30일보다 오래됨, `approved`·`auto`인데 `place_ids`가 비어 있음

## 화면 규칙
1. **누르기 전에는 플레이어를 불러오지 않는다.** 처음에는 `https://i.ytimg.com/vi/<id>/hqdefault.jpg` 미리보기(최소 120×70, Shorts는 가운데 세로 화면 부분만 잘라 보임)와 재생 표시만 보인다. 카드를 누르면 위쪽 플레이어 자리에 `<iframe src="https://www.youtube-nocookie.com/embed/<id>?start=<s>&autoplay=1&playsinline=1&rel=0">`로 바꾼다. iframe에는 `title`, `allow="autoplay; encrypted-media; picture-in-picture; web-share"`, `allowfullscreen`, `referrerpolicy="strict-origin-when-cross-origin"`이 붙는다.
2. **플레이어는 한 번에 하나다.** 다른 영상을 누르거나 ×(영상 닫기)·패널·상세를 닫으면 앞의 iframe을 지운다. 상세에서 저장·발견을 눌러 다시 그려도 재생 중인 영상은 유지한다.
3. **플레이어 위에 아무것도 올리지 않는다.** 배지·버튼·안내는 모두 플레이어 아래에 둔다. 영상 패널의 머리글은 목록 밖에 있어 스크롤해도 플레이어를 덮지 않는다.
4. **크기**: 플레이어 영역은 최소 200×200px이다. Shorts는 9:16에 너비 최대 300px, 일반 영상은 16:9이며 좁은 화면에서도 높이 200px 아래로 줄지 않는다.
5. 플레이어 아래: 제목, 채널, 연결 방식 배지(`auto` "자동 연결 · 검토 전", `ai` "AI 추정 · 검토 전"), 연결된 장소(영상 패널에서만, 한국어 지역 + 영문 이름, 여럿이면 "외 N곳"), AI 분석 요약("AI 분석 · 검토 전"), 버튼 "지도에서 보기"(패널에서만) · "지도 장면부터 재생"(`map_scene_s`가 있을 때, `start=map_scene_s`로 다시 불러옴) · "YouTube에서 보기" 링크(`/shorts/<id>` 또는 `/watch?v=<id>`).
6. 플레이어 옆 안내: "재생하면 YouTube(Google)가 제공하는 플레이어가 열려요." + YouTube 서비스 약관(https://www.youtube.com/t/terms) · Google 개인정보처리방침(https://policies.google.com/privacy) 링크.
7. 소개 창의 "영상과 개인정보": YouTube API 서비스의 임베드 플레이어를 쓴다는 것, 누를 때만 불러온다는 것, 재생 뒤 YouTube가 쿠키를 저장할 수 있다는 것, 같은 두 링크.
8. 모든 텍스트는 `esc()`를 거친다. 링크는 `target="_blank" rel="noopener noreferrer"`.

## 보이는 곳
- **장소 상세**: 그 장소가 `place_ids`에 들어 있는 영상이 있으면 "영상 N개" 섹션. 썸네일이 가로 한 줄로 놓이고, 누르면 섹션 위쪽에서 바로 재생한다.
- **검색 결과 줄**: 연결된 영상이 있으면 "영상 N" 표시.
- **영상 패널**: 왼쪽 메뉴(모바일은 하단 메뉴)의 "영상". 탭 전체·차량·무기·숨겨진 발견(다른 분류는 영상이 있을 때만 탭이 생김). 2열 썸네일 격자(1440×900에서 6개 이상 보임). 카드: 썸네일, 제목(2줄), 연결 장소(1줄), `auto`·`ai`면 "AI 분석 · 검토 전" 배지. 카드를 누르면 격자 위 고정된 플레이어 자리에서 재생하고, 선택한 카드는 초록 테두리, 연결 장소들은 지도 선택 링으로 강조한다(데스크톱은 그 장소들이 보이게 이동).
- **지도에서 보기**: 패널을 닫고 첫 번째 연결 장소의 상세를 연 뒤, 상세의 영상 줄에서 같은 영상을 이어서 재생한다(`start_s`부터 다시 시작).
- 썸네일 모양: 2열에서 9:16 카드는 6개가 들어가지 않아, 데스크톱은 정사각형, 모바일은 4:3 칸에 가운데를 잘라 보인다(플레이어는 Shorts 9:16, 일반 16:9 그대로).
- 영상이 없으면 "아직 연결된 영상이 없어요" + "검토를 마친 공략 영상부터 차례로 연결할 예정이에요."

## 준수 점검표
| 항목 (YouTube API Services 약관·개발자 정책, Required Minimum Functionality) | 구현 |
|---|---|
| 공식 임베드 플레이어 사용, 플레이어 기능을 바꾸거나 가리지 않음 | `youtube-nocookie.com/embed` iframe을 그대로 둔다. 위에 겹치는 요소 없음(테스트: 플레이어 가운데 요소가 iframe 자신) |
| 플레이어 최소 크기 200×200px | CSS `min-width/min-height: 200px`(테스트: 데스크톱·모바일 크기 확인) |
| 사용자가 누르기 전 자동 재생 없음 | 누르기 전에는 iframe이 없다. `autoplay=1`은 사용자가 누른 뒤에만 붙는다 |
| 한 번에 플레이어 하나 | 새로 재생하면 앞의 iframe을 지운다(테스트) |
| YouTube 서비스 약관·Google 개인정보처리방침 고지 | 플레이어 옆 안내와 소개 창 |
| API로 가져온 데이터 30일 안에 갱신 또는 삭제 | `fetched_at`과 `validate_videos.py` 경고. 갱신 일괄 작업이 다시 가져오거나 지운다 |
| 영상·미리보기 이미지를 내려받거나 다시 호스팅하지 않음 | 미리보기는 `i.ytimg.com`에서 바로 불러오고 저장하지 않는다. 영상 파일은 다루지 않는다 |
| YouTube 상표·브랜드를 자기 것처럼 쓰지 않음 | "YouTube에서 보기" 텍스트 링크만 쓴다 |
| 사용자 데이터 | 재생 전에는 YouTube 쪽에 쿠키가 생길 요청이 없다. 미리보기 이미지는 `referrerpolicy="no-referrer"`로 불러온다 |

## 일괄 작업(아직 없음)이 채워야 할 것
1. YouTube Data API로 후보를 찾고 `id`, `title`, `channel`, `published`, `duration_s`, `format`(60초 이하 세로는 `short`), `fetched_at`을 채운다.
2. `place_ids`와 `start_s`는 사람이 연결하거나(`manual`), 규칙(`auto`)이나 AI(`ai`)로 연결한다. `auto`·`ai`는 화면에 "검토 전" 배지가 붙는다. 확신이 없으면 `pending`으로 둔다.
3. 30일마다 `fetched_at`이 오래된 항목을 API로 다시 가져와 갱신하고, 삭제·비공개된 영상은 지운다.
4. 저장 전 `validate_videos.py`가 PASS인지 확인하고, 경고(오래된 데이터, 장소 없음)를 처리한다.
5. 광고·제휴 영상과 다른 사람 영상을 다시 올린 영상은 넣지 않는다(ADR-005).

## 열린 질문
- (결정됨 2026-12-03) 미리보기 이미지(`i.ytimg.com`)는 카드가 보일 때 불러온다(`loading=lazy`). 재생 전 이미지 요청은 허용.
