# YouTube 영상 연결 (공식 임베드 플레이어)

- 코드: `units/place-explorer/src/youtube.js` (데이터 읽기, 썸네일 카드, 플레이어 자리, AI 분석 요약), `video-page.js` (영상 피드 카드, 영상별 상세 페이지), `app.js` (영상 패널·검색·지도 이동, 상세 영상 줄)
- 데이터: `units/map-data/data/videos.json` (지금은 빈 목록), 검사 `units/map-data/pipeline/validate_videos.py`
- 테스트: `tests/e2e/specs/fr-videos.spec.js`
- 근거: 사용자 결정(2026-12-03) "YouTube Shorts는 공식 임베드 플레이어로 연결한다", "영상은 지도와 연결될 때만 의미가 있다", "썸네일은 유지한다(재생 전에 불러와도 된다), 영상 목록은 촘촘하게"
- 상태: 화면과 검사 완료. AI 분석 영상 179개(`auto`·`ai`)와 영상별 상세(`details`)가 들어 있다. 실제 영상을 추측해 넣지 않는다(ADR-003)
- 사용자 요청(2026-12-04): "영상별 상세 정보(요약, 차종·총기 이름, 판매가·등록비 등)", "영상만 모아 스크롤하며 보고, 누르면 지도 위치로 바로 가는 사이드바"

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
               "match_reason": "", "model": "", "analyzed_at": "YYYY-MM-DD"},
  "details": {"summary_ko": "", "summary_en": "", "items": [{"name": "", "type_ko": "", "type_en": ""}],
              "facts": [{"key": "sell_price", "value": "$5,700"}], "steps_ko": [], "steps_en": [],
              "tips_ko": [], "tips_en": [], "timeline": [{"t": 0, "ko": "", "en": ""}]}}]}
```
`details`도 선택이다(영상별 상세 페이지). 만드는 법과 필드 규칙은 `tools/video-batch/details-schema.md`: 영상이 보여 주거나 말한 것만 쓰고, 내레이션·제목에서만 나온 값이나 흐릿한 글자는 `uncertain`("확인 필요")으로 표시한다. `node tools/video-batch/details.mjs`가 `.cache/details/claude/<id>.json`을 videos.json에 붙이고, `export-unreviewed.mjs`도 다시 내보낼 때 붙인다.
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
- **장소 상세** (사용자 결정 2026-12-04: 핀은 모두 영상에서 만들어졌으니 상세는 그 영상의 요약 카드다): 장소에 연결된 영상 중 **대표 영상**(`details`가 있는 것 → 사람이 연결한 것 → 신뢰도 높은 것, `video-page.js` `leadOf`)이 중심이다.
  - 맨 위: 대표 영상 미리보기(16:9, `hqdefault`의 위아래 검은 띠만 잘림, 재생 시간·"AI 분석 · 검토 전"). 누르면 그 자리에서 재생한다. 재생 중에는 상세 닫기 버튼 아래(52px)부터 플레이어가 놓여 아무것도 플레이어를 가리지 않고, 플레이어 아래에는 AI 분석 요약 없이 제목·배지·버튼·안내만 둔다(`stageHTML` `brief`). 영상만 닫으면 미리보기가 돌아온다.
  - 분류 옆에 항목 종류(대표 영상 `items`에서 장소 이름과 맞는 것, 없으면 첫 항목. 예: "VEHICLE · 스포츠카"). 영상이 없으면 장소 종류를 붙이되 "차량 위치"·"무기 위치"는 분류와 같은 말이라 생략한다. 결과 목록 줄의 종류 칸도 항목 종류를 쓴다.
  - 발견 체크·저장 버튼을 제목 바로 아래에 둔다.
  - 게임 속 정보(가격 먼저: 판매가·등록비·구매가·보상·무기 종류·수량·탄약, 다음 접근·보안·추적기·의뢰인·의뢰·조건·등장 시간, 최대 6칸)와 얻는 방법(번호 목록, `details`가 없으면 AI가 본 위치·`how_to_get_ko`). 영상 상세 페이지와 같은 마크업(`factsHTML`, `stepsHTML`)이다.
  - "영상 공략 전체 보기 ›"로 영상 상세 페이지를 연다. 장소에 "AI 추정 · 검토 전" 배지가 없고 영상이 검토 전이면 그 위에 "영상 화면을 보고 AI가 정리했어요 · 사람 검토 전".
  - 같은 항목의 다른 위치: 같은 분류에서 이름 끝 괄호만 다른 핀(예: `Pfister Growler`와 `Pfister Growler (gold)`). 칩을 누르면 그 핀을 연다.
  - 다른 영상 N개: 대표 영상 말고 나머지가 썸네일 한 줄로 놓이고, 누르면 맨 위 플레이어 자리에서 재생한다(플레이어는 하나).
  - 맨 아래: 나만의 메모, 링크 복사·정보 수정 제보, 지도 좌표·ID·제보 출처, YouTube 안내. 영상이 없는 장소는 맨 위에 분류 아이콘을 둔다.
- **검색 결과 줄**: 연결된 영상이 있으면 "영상 N" 표시.
- **영상 패널(피드)**: 왼쪽 메뉴(모바일은 하단 메뉴)의 "영상". 위에서부터 검색칸("차종, 무기, 지역으로 영상 찾기": 제목·항목 이름·종류·지역(영문·한국어)·요약·정보 값에서 찾는다), 탭 전체·차량·무기·숨겨진 발견(다른 분류는 영상이 있을 때만, 숫자는 검색 결과 기준), 한 열 카드 목록(1440×900에서 4개 이상). 카드: 왼쪽 정사각형 썸네일(재생 시간, `auto`·`ai`면 "AI 분석 · 검토 전"), 오른쪽 제목(2줄)·첫 항목 이름·분류·지역(한국어 읽기, 모르면 영문)·가격 칩 최대 2개(판매가·등록비·구매가·보상·무기 종류·수량 순), 버튼 "지도에서 위치 보기".
  - 썸네일을 누르면 **영상 상세 페이지를 열고 그 자리에서 바로 재생**한다(사용자 결정 2026-12-04: 카드 아래 작은 플레이어는 의미가 없다). 카드의 제목·글자를 누르면 재생 없이 상세 페이지를 연다. 열 때 연결 장소들을 지도 선택 링으로 강조하고, 데스크톱은 그 장소가 보이게 지도를 옮긴다. 목록으로 돌아오면 연 카드가 초록 바탕으로 표시된다.
  - 카드나 상세 페이지의 "지도에서 위치 보기"를 누르면 **데스크톱은 패널을 열어 둔 채** 첫 장소의 상세를 열고(주소에 `pin`), 패널·상세에 가리지 않게 지도를 옮긴다. 그 카드는 초록 바탕으로 표시되고, 상세 페이지에서 재생 중이던 영상은 계속 재생된다. **모바일은** 패널을 닫고 장소 상세를 열며, 재생 중이던 영상은 상세 맨 위 플레이어 자리에서 이어진다.
- **영상 상세 페이지**: 카드(썸네일은 바로 재생), 장소 상세에서 재생한 영상의 "상세 정보", 또는 주소 `?video=<id>`. 패널 안에서 목록 위에 열린다(목록 스크롤은 그대로, "‹ 영상 목록"으로 돌아가면 재생을 멈추고 주소에서 `video`를 지운다). 순서: 미리보기(누르면 그 자리에서 재생), 분류·제목·채널·게시일·길이·배지, 버튼(지도에서 위치 보기·지도 장면부터 재생·YouTube에서 보기), 요약, 등장 항목(이름 + 종류), 게임 속 정보(판매가·등록비·보안·추적기 등 2열 칸, 가격은 크게, 불확실한 값은 "확인 필요"), 얻는 방법(번호 목록), 참고, 위치(한국어 지역 · 영문, 위치 설명, 랜드마크(OCR 메모 제거), 연결 장소 버튼), 영상 타임라인(누르면 그 초부터 재생), AI 안내("AI가 영상 화면을 보고 정리한 내용 · 사람 검토 전", 신뢰도, 분석일), 같은 항목·장소의 다른 영상(최대 6개), YouTube 안내. `details`가 없으면 요약은 AI가 본 위치, 얻는 방법은 `how_to_get_ko`로 채운다. "링크 복사"는 `?video=` 주소를 복사한다. 없는 영상 ID로 열면 "링크에 담긴 영상을 찾을 수 없어요".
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
