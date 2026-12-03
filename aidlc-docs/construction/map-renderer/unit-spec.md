# 유닛: map-renderer

- 책임: 좌표 변환, 배경 지도 스타일과 테마, WebGL 불가 시 Canvas 대체 렌더러.
- 소스: `units/map-renderer/src/`
  - `coords.js` `toLL(x,y)`, `toXY({lng,lat})`
  - `palette.js` 밝은/어두운 색상표
  - `map-style.js` `mapStyle(light)`, `applyTheme(map, light)`
  - `canvas-map.js` `CanvasMap` (MapLibre `Map`의 필요한 메서드만 흉내 냄)
- 인터페이스: `place-explorer`가 MapLibre `Map`과 `CanvasMap`을 같은 방식으로 호출한다. `CanvasMap`에는 `isCanvasFallback`, `addLabel`이 추가로 있다.
- 관련 결정: ADR-002
- 알려진 문제: `canvas-map.js`가 좌표 함수를 중복 보유. 두 렌더러가 색상 표현식을 따로 해석함.
- 다음 작업: 실기기 성능 측정(실행 계획 1-b), 어댑터 인터페이스 정의, 좌표 함수 통합.
