# 유닛: personal-records

- 책임: 저장·발견·메모·제보 초안의 브라우저 저장과 복원.
- 소스: `units/personal-records/src/storage.js` — `readStorage(key, fallback)`, `persist(key, value, onError)`
- 저장 키: `leonida.saved`, `leonida.found`, `leonida.notes`, `leonida.reports`
- 현재 위치가 이 유닛 밖인 것: 내보내기/가져오기 로직(`app.js`의 `exportBtn`, `importFile` 핸들러)과 제보 모달(`report()`). 상태 컨테이너 도입 뒤 이 유닛으로 옮긴다.
- 동작 규칙(현행): 가져오기는 기존 기록에 합친다. 알 수 없는 ID는 버린다. 파일 2MB 초과와 `version !== 1`은 거부한다. 메모는 장소당 10,000자로 자른다. 제보 초안은 가져오지 않는다.
- 관련 결정: ADR-004
- 다음 작업: 서버 동기화 도입 시 `readStorage`/`persist` 경계에서 서비스 계층으로 교체(accounts-sync).
