# 유닛: map-data

- 책임: Rockstar 인쇄용 지도 포스터로 지도 도형과 지명을 만든다. 직접 채우는 장소 데이터를 보관하고 검사한다 (ADR-009).
- 소스: `units/map-data/` (실행 방법은 그 폴더의 `README.md`)
  - `pipeline/poster_common.py`: 좌표 변환(지도 단위 = 포스터 px / 12 + 160), 포스터 색 프로필 변환
  - `pipeline/poster_classify.py`: 1단계, 픽셀 분류. 격자·범례·지명·도로 표지판을 지운다
  - `pipeline/poster_vectorize.py`: 2단계, `land`, `surface`, `roads`, `rails` GeoJSON 생성
  - `pipeline/labels_source.py`: 포스터에서 눈으로 읽은 지명 74개 → `labels.json`
  - `pipeline/validate.py`, `validate_videos.py`, `validate_verified.py`: 검사 (표준 라이브러리만)
  - `data/`: 사이트가 읽는 파일. `locations.json`, `verified.json`, `videos.json`은 빈 상태로 시작해 직접 채운다
- 입력: `source/Leonida_Map_Poster_Printable.jpg` (rockstargames.com/VI/media, 저장소에 넣지 않음)
- 출력 계약: `locations.json` 장소 형식은 `units/map-data/README.md`와 `validate.py` 머리말을 따른다
- 관련 결정: ADR-005(경로 A, 비상업), ADR-009
- 제약: 파이프라인을 다시 돌리면 `data/`의 지도 파일 4개를 덮어쓴다. 장소·검증·영상 파일은 건드리지 않는다
- 알려진 한계: 지명에 가려진 도로 일부가 끊긴다. 도로 등급은 추정값이다. 고도·얕은 바다·도로 이름은 없다
