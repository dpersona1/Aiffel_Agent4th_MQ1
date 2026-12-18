# 세션 진행 기록 (SESSION_SUMMARY)

> 모듈이 끝날 때마다 맨 아래에 추가한다. 다음 세션은 가장 최근 항목부터 읽는다.
> 형식: 바뀐 파일 · 테스트 결과 · 남은 문제 · 다음 세션이 알아야 할 것

---

## 0. 환경 설정 + 계획 문서 (2026-12-18)

**한 일**
- Docker Desktop 29.10.2 + WSL2 설치(가상 머신 플랫폼 켬, 재부팅 완료). `hello-world` 통과.
- Supabase CLI 3.7.0: 이 폴더의 npm 개발 의존성 → `npx supabase …`로 실행. `supabase login` 완료.
- Render CLI 2.44.0: winget 설치, `render login` 완료(워크스페이스 "My Workspace").
- MCP(이 폴더 전용, `.mcp.json`): `supabase`(OAuth 로그인 완료), `render`(헤더 `Authorization: Bearer ${RENDER_API_KEY}` — 키는 Windows 사용자 환경변수에만, 권한: Services·Deploys·Monitoring·Workspaces). 둘 다 `claude mcp list`에서 Connected 확인.
- GitHub CLI 2.108.0 설치·로그인(dpersona1). 이 폴더를 **별도 git 저장소**로 초기화, 공개 저장소 `Aiffel_Agent4th_MQ1` 생성, 첫 커밋(README, .gitignore) push.
- 계획 문서: `docs/1_PRD.md`, `2_TECH_SPEC.md`, `3_WORK_UNITS.md`, `4_FINAL_CHECKLIST.md`, `README.md`, 루트 `CLAUDE.md` 작성.

**주의할 점**
- Supabase 계정에는 이 앱과 **무관한 다른 프로젝트**가 있다. 건드리지 말 것. 이 앱 전용 클라우드 프로젝트는 M4에서 새로 만든다(그 전까지는 로컬 Docker).
- 앱(데스크톱)을 재시작해야 앱 안의 세션이 `RENDER_API_KEY`를 읽는다. Render MCP가 안 보이면 앱 재시작 여부부터 확인.
- 상위 `교육` 폴더는 다른 git 저장소다. 그쪽에서 `git add .` 하지 않기.
- PowerShell 실행 정책 때문에 `npm`/`npx` 대신 `npm.cmd`/`npx.cmd`가 필요할 수 있다.

**다음 작업**: 새 세션에서 **M1(화면과 비교 계산)** 시작.

---

## M1. 화면과 비교 계산 (2026-12-18)

**바뀐 파일**
- `shared/compare.js`(계산: 단위 환산, 묶음 ×개수, 1+1·2+1, 쿠폰 원/%, 배송비, 적립 반영, 입력 검사 → `CompareError{side, field}`), `shared/auth-rules.js`(닉네임 정규화·규칙, 비밀번호·이메일 규칙 — M2 서버도 이걸 쓰면 됨), `shared/package.json`(ES 모듈)
- `back/server.js`(Express 5, `front/`와 `/shared` 정적 제공만), `back/package.json`, `back/tests/compare.test.js`·`auth-rules.test.js`
- `front/index.html`, `front/css/app.css`(최종 파스텔만, 보라색 잔재 없음), `front/js/` app(화면 전환·테마·메뉴) · auth · api(**mock**) · compare-ui · photo · prefs, `front/img/cat-comparison.jpg`
- 루트 `package.json` 명령(dev/start/test), `.claude/launch.json`(미리보기)
- 문서: PRD §11 결정 2건(이름 "가성비냥", 색감 조정), DESIGN_HANDOFF 색표·협업 기록, TECH_SPEC manifest 이름·색, CLAUDE.md §5

**테스트 결과**
- `node --test back/tests/` → 23개 모두 통과(12,000원/3kg vs 19,000원/5kg → B 5%, 100g당 400/380 포함)
- 브라우저(PC 1280·375px·다크): 쉼표 자동, Enter로 다음 칸·마지막 칸 Enter=비교, 혜택·옵션 접기와 요약, 묶음+2+1+쿠폰 %+배송비+적립 반영(손 계산 176.67원 vs 200원과 일치), A⇄B 바꾸기, 결과 복사, 단위·적립·테마 기억, 10억 원 입력 시 칸 안 잘림, 가로 스크롤 없음, mock 가입→비교→로그아웃→로그인 화면, 같은 닉네임(공백만 다름) 재가입 거절

**남은 문제 / 다음에 할 일**
- 사용자 요청 "상품 B 이미지는 확인한 고양이처럼" → **B 카드 사진 자리**로 확인, 기존 그림을 CSS로 잘라 고양이+B 우유팩을 보여 주게 반영. 이미지 생성 도구(nanobanana)는 `GEMINI_API_KEY` 미설정이라 사용 못 함 — 키가 설정되면 전용 그림으로 교체(M7 결과 고양이 3종 때 함께).
- 결과 고양이 3종(M7), "비밀번호를 잊으셨나요?"(M6), ☰ 메뉴의 내 기록(M3)·계정 설정(M6)·기기에 추가(M7) 항목은 아직 없음.
- 다크 모드 로그인 그림 가장자리가 다소 네모나 보임(GPT 검수 요청).
- PC 캡처가 미리보기 창 크기 때문에 축소본. M8에서 큰 화면으로 다시 찍기.

**다음 세션(M2)이 알아야 할 것**
- `front/js/api.js`의 `signup/login/logout/me`가 mock. 함수 이름·반환 모양(`{nickname}`, 실패 시 `ApiError(message, status)`)을 그대로 두고 내부만 `fetch('/api/auth/…')`로 바꾸면 화면은 그대로 동작.
- mock 로그인 상태는 `sessionStorage`의 닉네임뿐(비밀번호 저장 안 함). M2에서 지우기.
- CSP를 켜도 되도록 인라인 스크립트·`onclick`·`innerHTML`(사용자 입력) 없음. 막대 너비는 `element.style`(CSSOM)로만 설정.
- 서버 의존성은 `back/package.json`(express). Render 빌드 명령은 `npm install --prefix back` 필요(M4).
- 폼 안 버튼 id를 `reset`·`submit` 같은 이름으로 짓지 말 것(form.reset()을 가림 — 실제로 겪은 버그).
