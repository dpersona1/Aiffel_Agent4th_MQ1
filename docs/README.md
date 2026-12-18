# 문서 목록과 작업 인덱스

> 세션을 시작하면 이 파일을 먼저 보고, **지금 할 작업에 필요한 문서만** 읽는다. 전부 다 읽을 필요는 없다.

## 문서 목록
| 문서 | 내용 | 언제 고치나 |
|---|---|---|
| [1_PRD.md](1_PRD.md) | 무엇을·왜·누구를 위해. 기능 목록(ID), 화면 단순화 원칙, 제외 기능, 성공 기준, 결정 기록 | 기능 범위가 바뀔 때(사용자 승인 후) |
| [2_TECH_SPEC.md](2_TECH_SPEC.md) | 어떻게. 구조, 폴더, DB·RLS, 닉네임 인증 설계, API, 계산 규칙, 보안, OCR, PWA, 배포 | 기술 결정이 바뀔 때 |
| [3_WORK_UNITS.md](3_WORK_UNITS.md) | 모듈 M1~M8의 작업·테스트·완료 조건, 공통 진행 규칙 | 모듈 순서·범위가 바뀔 때 |
| [4_FINAL_CHECKLIST.md](4_FINAL_CHECKLIST.md) | 전체 완성 후 기능·예외·**보안**·배포 점검 목록 | 점검 항목이 늘 때, M8에서 체크 |
| [SESSION_SUMMARY.md](SESSION_SUMMARY.md) | 모듈별 진행 기록(바뀐 파일, 테스트, 남은 문제, 다음 작업) | **모듈이 끝날 때마다** |
| [../DESIGN_HANDOFF.md](../DESIGN_HANDOFF.md) | GPT 디자인 인수인계: 색, 이미지, 화면 기준, 협업 기록 | 화면이 바뀌거나 GPT 피드백을 받을 때 |
| [../CLAUDE.md](../CLAUDE.md) | 모든 세션의 작업 규칙 | 규칙이 바뀔 때 |
| `media/` | 화면 캡처·시연 영상 | 모듈 끝, M8 |

참고 자료(읽기 전용): `../price-compare-prototype.html`(UI 기준 프로토타입), `../claude-project-instructions.md`(원 작업지시서), `../assets/`(원본 이미지 — 수정 금지)

## 작업별로 읽을 문서

| 하려는 작업 | 꼭 읽기 | 필요하면 |
|---|---|---|
| **새 모듈 시작** (공통) | CLAUDE.md → 이 파일 → 3_WORK_UNITS 해당 모듈 → SESSION_SUMMARY | — |
| M1 화면·계산 | PRD §5·§6-0·§6-1·§6-2·§6-6, TECH_SPEC §2·§3·§7, 프로토타입, DESIGN_HANDOFF | — |
| M2 로컬 DB·로그인 | PRD §6-4, TECH_SPEC §4·§5·§6·§8·§11-2 | 체크리스트 §2-1·§3-2 |
| M3 비교 기록 | PRD §6-0·§6-5, TECH_SPEC §4·§6·§8 | 체크리스트 §3-3 |
| M4 배포 | TECH_SPEC §11·§8 | 체크리스트 §3 전체 |
| M5 OCR | PRD §6-3, TECH_SPEC §9·§8(CSP) | 프로토타입 OCR 코드 |
| M6 계정 관리 | PRD §6-4(A-9~12), TECH_SPEC §5-3·§8·§11 | 체크리스트 §2-1 |
| M7 꾸미기·PWA | PRD §6-2·§6-6, TECH_SPEC §10, DESIGN_HANDOFF | — |
| M8 최종 점검 | 4_FINAL_CHECKLIST 전체 | PRD §9 |
| 버그 수정 | SESSION_SUMMARY(남은 문제), 해당 기능의 PRD·TECH_SPEC 절 | — |
| 디자인 수정(GPT 피드백) | DESIGN_HANDOFF, PRD §6-0·§6-6 | — |
| 범위 변경 요청 | PRD §7·§10·§11 → 사용자와 상의 후 문서 먼저 고치기 | — |

## 현재 진행 상황
| 모듈 | 상태 |
|---|---|
| 환경 설정(Docker, Supabase·Render CLI·MCP, Git·GitHub) | ✅ 완료 |
| 계획 문서 5개 + CLAUDE.md | ✅ 초안 완료 |
| M1 화면과 비교 계산 | ✅ 완료 (2026-12-18, 앱 이름 "가성비냥"으로 변경) |
| M2 로컬 DB와 로그인 | ✅ 완료 (2026-12-18, 로컬 Supabase·닉네임 가입/로그인·세션 쿠키·RLS) |
| M3 비교 기록 | ✅ 완료 (2026-12-18, 자동 저장·내 기록 화면·되돌리기·RLS 교차 테스트) |
| M4 ~ M8 | ⏳ 대기 — 다음: **M4 배포**(진행 전 사용자 확인) |

---
제작 : 냥이시대
