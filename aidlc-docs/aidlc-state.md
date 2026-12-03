# AI-DLC 진행 상태

프로젝트: LEONIDA (GTA6 한국어 지도 헬퍼 허브) · 유형: Brownfield (기존 프로토타입 인계)
최종 갱신: 2026-12-03

## 단계 현황

| 단계 | 상태 | 산출물 |
|---|---|---|
| **0. 구조 재편** | 완료 | 폴더 트리 재편, 코드 유닛 분리, 결정사항 md 분리 |
| Inception: Reverse Engineering | 완료 | `inception/reverse-engineering/` |
| Inception: Requirements | 완료. FR/NFR 확정 | `inception/requirements/` |
| Inception: Application Design (유닛 정의) | 완료 | `inception/application-design/units-of-work.md` |
| Inception: Workflow Planning | 완료(초안) | `inception/plans/execution-plan.md` |
| Construction: E2E 테스트 | 완료 (19건 통과) | `tests/e2e/`, `construction/build-and-test/` |
| Construction: 코드 개선 | 미착수 | 유닛별 `construction/<unit>/` |
| Operations | 미착수 | `operations/` (현재 배포 메모만 있음) |

## 다음 행동

> 2026-12-03: 상위 저장소를 버리고 지도를 공식 포스터로 다시 만들었다. 장소는 빈 상태에서 사용자가 직접 채운다(ADR-009). 아래 목록 중 옛 데이터 전제 항목은 이 결정을 따른다.


1. 사용자: 디자인·사용감을 직접 검토하고 개선점을 정한다(실행 계획 1-a).
2. 권리 1차 조사 완료(`inception/rights-review.md`). 사용자가 경로 A/B/C를 선택한다.
3. 디자인 개선점이 정해지면 `app.js` 상태 컨테이너 도입과 모듈 분리를 한다. 변경 전후로 E2E를 돌린다.

## 규칙

- 결정은 `decisions/ADR-*.md`에 한 건씩 기록한다. 상태가 바뀌면 파일 안의 상태와 `decisions/README.md` 표를 함께 고친다.
- 사용자 입력과 승인은 `audit.md`에 시간순으로 추가한다. 기존 항목은 수정하지 않는다.
- 코드는 `units/`, 문서는 `aidlc-docs/`에만 둔다.
