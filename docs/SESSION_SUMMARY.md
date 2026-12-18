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
