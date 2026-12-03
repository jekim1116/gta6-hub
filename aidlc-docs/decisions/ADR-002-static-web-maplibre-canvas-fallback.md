# ADR-002: 정적 웹 앱, MapLibre 우선, Canvas 대체 렌더러

- 상태: 확정(프로토타입)
- 날짜: 2026-12-01
- 출처: archive/GTA6_goals_and_decisions_2026-12-01.md (5, 8장)

## 배경
외부 사이트 임베드 없이 자체 UI와 자연스러운 지도 조작이 필요하다. 서버 렌더링이나 GPU 서버는 필요하지 않다.

## 결정
HTML/CSS/JS ES module로 만든 정적 앱. 지도는 MapLibre GL JS 5.13.0(로컬 포함). WebGL 초기화 실패 시 자체 Canvas 렌더러(`map-renderer/canvas-map.js`)로 대체한다. 서버는 정적 파일만 전달하고 화면은 사용자 브라우저가 그린다.

## 결과
- npm·빌드 도구 없이 실행 가능. 배포 산출물은 `tools/build.py`가 `dist/`로 조립한다(ADR-008).
- 두 렌더러가 같은 색상·동작을 유지해야 한다. 렌더러 어댑터 인터페이스 분리는 후속 과제다.
- 실기기 WebGL 성능은 미측정이다. GPU 사용 여부만으로 속도를 보장하지 않는다.
