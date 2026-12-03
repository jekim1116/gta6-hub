# 배포

## 현재 (2026-12-03~)
- Vercel 프로젝트 `gta6-hub`(Hobby 플랜, 비상업 전용이라 ADR-005 경로 A와 맞음)
- 공개 주소: https://gta6-hub-gamma.vercel.app — 공유는 이 주소로 한다.
- 배포마다 생기는 `gta6-<해시>-jeongeun4.vercel.app` 주소는 Vercel Authentication으로 잠겨 있어 소유자만 볼 수 있다(정상).
- 프로젝트 연결 정보는 `dist/.vercel/`에 있고, `tools/build.py`가 빌드 때 `.vercel-link/`에 보관했다가 복원한다(둘 다 git 제외).
- 이전: ChatGPT Sites 소유자 전용 비공개 배포(https://leonida-guide-jeongeun.jekim1116.chatgpt.site, 재편 전 커밋 `0d13e30`).

## 재배포
```bash
python3 tools/build.py
npx vercel deploy dist --prod
```
처음 한 번은 `npx vercel login`이 필요하다(전역 설치 안 함, 항상 `npx`로 실행).

## 공개 전 체크리스트
- [x] ADR-005 권리 확인 완료(경로 A 선택)
- [x] 지도 원본(Rockstar 포스터)과 비공식 고지 표시(소개 창, 지도 하단 크레딧). MapLibre 라이선스 유지
- [x] 상위 데이터(Open GTA 6 Map) 제거 (ADR-009). 배포본에 그 데이터·라이선스 파일이 없음
- [x] 비공개 문구를 공개용으로 교체(헤더 `FAN-MADE BETA`, 소개 창)
- [ ] 실기기 성능 측정(실행 계획 1-b)
- [ ] 글꼴(Google Fonts) 외부 요청 허용 여부 결정
