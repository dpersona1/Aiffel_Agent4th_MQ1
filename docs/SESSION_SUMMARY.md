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
- B 카드 사진 자리: 처음엔 기존 그림을 잘라 "확인하는 고양이"를 보여 줬으나, **사용자 요청으로 A와 같은 📷 "사진 찍기"로 변경**(2026-12-18, `.placeholder-cat` 제거 — M3 커밋 5db5eb5에 포함).
- 결과 고양이 3종(M7), "비밀번호를 잊으셨나요?"(M6), ☰ 메뉴의 내 기록(M3)·계정 설정(M6)·기기에 추가(M7) 항목은 아직 없음.
- 다크 모드 로그인 그림 가장자리가 다소 네모나 보임(GPT 검수 요청).
- PC 캡처가 미리보기 창 크기 때문에 축소본. M8에서 큰 화면으로 다시 찍기.

**다음 세션(M2)이 알아야 할 것**
- `front/js/api.js`의 `signup/login/logout/me`가 mock. 함수 이름·반환 모양(`{nickname}`, 실패 시 `ApiError(message, status)`)을 그대로 두고 내부만 `fetch('/api/auth/…')`로 바꾸면 화면은 그대로 동작.
- mock 로그인 상태는 `sessionStorage`의 닉네임뿐(비밀번호 저장 안 함). M2에서 지우기.
- CSP를 켜도 되도록 인라인 스크립트·`onclick`·`innerHTML`(사용자 입력) 없음. 막대 너비는 `element.style`(CSSOM)로만 설정.
- 서버 의존성은 `back/package.json`(express). Render 빌드 명령은 `npm install --prefix back` 필요(M4).
- 폼 안 버튼 id를 `reset`·`submit` 같은 이름으로 짓지 말 것(form.reset()을 가림 — 실제로 겪은 버그).

---

## M2. 로컬 DB와 로그인 (2026-12-18)

**바뀐 파일**
- `DB/supabase/config.jsonc`(CLI 3.x는 toml 대신 jsonc): 비밀번호 최소 8자·`letters_digits`, 세션 최대 1주일(`sessions.timebox: 168h`), **공개 가입 경로 차단**(`enable_signup: false` — 가입은 서버 admin API만), 이메일 변경 양쪽 확인 끔, 새 테이블 자동 공개 끔, realtime·storage·edge·analytics 끔, project_id `gasungbinyang`
- `DB/supabase/migrations/20261218000001_profiles.sql`: `profiles`(닉네임 2~20자, `nickname_normalized` UNIQUE), RLS 켬, 정책은 "본인 행 select"만, anon·authenticated 권한 회수 후 authenticated에 select만, service_role 전체
- `back/app.js`(앱 조립, 테스트도 이걸 띄움), `back/server.js`(설정 읽고 시작, 키가 없으면 안내 후 종료)
- `back/lib/`: `config.js`(`back/.env`는 `process.loadEnvFile`로 읽음, dotenv 없음), `supabase.js`(admin=비밀 키 / auth=공개 키 / user=공개 키+사용자 토큰 → RLS 적용), `session.js`(쿠키 `gs_at`·`gs_rt`: HttpOnly·Secure·SameSite=Lax·Path=/api·7일), `require-auth.js`(getUser로 검증 → 실패 시 갱신 토큰으로 자동 갱신 → 그래도 안 되면 쿠키 삭제 + 401), `security.js`(helmet CSP, 로그인 실패만 세는 15분 10회 제한·가입 15분 10회, Origin/JSON 확인, 20KB, 운영 모드 스택 숨김)
- `back/routes/auth.js`: signup(정규화 중복 확인 → 내부 이메일 `u-<uuid>@users.invalid`로 생성 → profiles 삽입, UNIQUE 위반이면 인증 사용자 삭제 후 409 → 로그인 쿠키), login(공통 문구, 실패 응답은 최소 600ms로 맞춤), logout(Supabase 세션 종료 + 쿠키 삭제), me(사용자 토큰으로 profiles 조회)
- `front/js/api.js`: mock → `fetch('/api/auth/…')`(함수 이름·반환 모양 그대로, sessionStorage mock 제거), `front/js/app.js`: 로그아웃 연결 실패에도 화면은 로그인으로
- `back/.env.example`(이름만), `back/package.json`(+@supabase/supabase-js, helmet, express-rate-limit, cookie-parser — audit 0건)
- 문서: TECH_SPEC 폴더 구조·환경변수(`APP_ORIGINS`, `TRUST_PROXY`)·로컬 개발 순서, WORK_UNITS(config.jsonc, M2 체크), CLAUDE.md §5 명령, README 진행 상황

**테스트 결과**
- `npm.cmd test` → 37개 모두 통과(새 `back/tests/auth.test.js` 14개, 로컬 Supabase 대상, 끝나면 만든 사용자 삭제): 가입→쿠키 속성→me→로그아웃→예전 쿠키 401, 공백·대소문자·전각만 다른 닉네임 409, 동시 가입 3건 → 1건만 201·남는 인증 사용자 없음, 없는 닉네임·틀린 비밀번호·빈 칸·이상한 타입 → 같은 401 문구, 비밀번호 7자·숫자만·영문만·73자·1자/21자/이모지/특수문자 닉네임·이메일 형식 → 400, Supabase Auth도 약한 비밀번호·공개 signUp 거절, 망가진 쿠키 401, 접속 토큰이 틀려도 갱신 토큰으로 자동 갱신, RLS(내 행만·쓰기 불가·익명 0행), Origin 없음/다른 사이트 403·form 415·20KB 초과 413·깨진 JSON 400, CSP·nosniff·x-powered-by 없음, 로그인 실패 11번째 429, 로그에 비밀번호·토큰·비밀 키 없음
- 브라우저(미리보기 3001번): 가입 → 바로 비교 화면 → 새로고침해도 "○○ 님" 유지(`document.cookie`는 빈 값 = httpOnly) → 로그아웃 → 새로고침해도 로그인 화면, 공백만 다른 닉네임 가입 → "이미 사용 중인 닉네임이에요." 표시, CSP 위반 콘솔 오류 없음, 서버 로그에 시작 줄 외 출력 없음. 화면 모양은 M1과 같아 새 캡처는 남기지 않음

**남은 문제 / 다음에 할 일**
- 가입 때 입력한 **이메일은 형식만 검사하고 아직 저장·확인 메일을 보내지 않음** → M6(A-10)에서 연결(`routes/auth.js`의 TODO).
- `SITE_URL`(메일 링크용)은 M6에서 사용. 배포(M4) 때 Render에 `TRUST_PROXY=1`, `NODE_ENV=production` 설정 필요(요청 제한이 실제 IP로 동작하려면 필수).
- 클라우드 Supabase(M4)에도 config.jsonc와 같은 Auth 설정(비밀번호 규칙·공개 가입 차단·세션 1주일)을 대시보드/MCP로 맞춰야 함 — 로컬 설정은 클라우드에 자동 반영되지 않음.
- Supabase CLI가 "새 로컬 스택(experimental)으로 바꾸라"고 안내하지만 지금 구성으로 충분해 바꾸지 않음.
- 확인 시점에 3000번 포트에 다른 세션이 띄운 예전(M1) 서버가 떠 있었음. M2 코드를 보려면 그 서버를 다시 시작해야 함(`node --watch`가 아니면 자동 반영 안 됨).

**다음 세션(M3)이 알아야 할 것**
- 보호 API는 `requireAuth(supabase)`를 라우터 앞에 두면 `req.user`(Supabase 사용자)·`req.accessToken`이 생긴다. 기록 API는 **`supabase.user(req.accessToken)`**로 호출해야 RLS가 적용된다(비밀 키 admin 클라이언트 쓰지 말 것).
- 새 테이블은 `auto_expose_new_tables: false`라서 마이그레이션에 **GRANT를 직접** 써야 API로 보인다(profiles 마이그레이션 참고: anon 권한 없음, authenticated에 필요한 것만).
- 상태를 바꾸는 요청은 Origin + `Content-Type: application/json`이 필수(`front/js/api.js`의 `request()`가 자동으로 붙임). DELETE도 본문 `{}`와 함께 보내면 됨.
- 테스트 도우미(가입·쿠키·임의 포트 서버)는 `back/tests/auth.test.js` 위쪽 함수를 참고. 요청 제한은 `createApp(config, { rateLimit: { max: 1000 } })`로 테스트에서 넉넉하게.

---

## M3. 비교 기록 (2026-12-18)

**바뀐 파일**
- `DB/supabase/migrations/20261218000002_comparisons.sql`: `comparisons`(TECH_SPEC §4-1 그대로 + `item_a/b`는 JSON 객체·2KB 이하, `saving_pct` 0~100 제약), 인덱스 `(user_id, created_at desc, id desc)`, RLS 켬, 정책 select·insert(with check)·delete 모두 본인만, update 정책 없음. 권한: anon 없음, authenticated는 select·delete + **insert는 내용 칸만**(user_id는 항상 DB 기본값 `auth.uid()`)
- `back/routes/history.js`: 모든 DB 호출을 `supabase.user(req.accessToken)`로(RLS 적용, admin 안 씀). GET 최신 50개 + `?before=<id>`·`more`, POST는 정해진 칸만 골라 글자로 정리 → `shared/compare.js`로 재계산(보낸 winner·savingPct·user_id 무시) → 저장 → 100개 넘은 오래된 것 삭제, DELETE는 0건이면 404(남의 기록 포함). `back/app.js`에 `/api/history` 연결
- 프론트: `front/js/history-ui.js`(목록·불러오기·삭제 대기 5초·되돌리기·창 닫을 때 keepalive로 확정), `front/js/toast.js`(버튼 달린 토스트, 비교 화면과 공용), `api.js`(+listHistory·saveHistory·deleteHistory), `compare-ui.js`(`calculate({save})`, `loadComparison`), `app.js`(화면 3개 전환, `#history` + 뒤로 가기, 자동 저장, 로그아웃 전 삭제 확정), `index.html`(메뉴 "내 비교 기록", 기록 화면), `app.css`(기록 목록·토스트 버튼)
- 문서: TECH_SPEC §4-2·§6·폴더 구조, WORK_UNITS M3 체크, README 진행 상황, DESIGN_HANDOFF 협업 기록

**테스트 결과**
- `npm.cmd test` → 48개 모두 통과(새 `back/tests/history.test.js` 11개): 로그인 없이 목록·저장·삭제 401, 저장 후 목록에 같은 입력값, 조작한 winner/savingPct/user_id 무시하고 B 5%로 저장, 묶음·2+1·쿠폰 %·배송비·적립 반영 재계산, 잘못된 입력 9종 400(저장 안 됨), HTML 이름은 글자 그대로, 계정 A가 B 기록 조회·삭제 → API 404·목록에 없음, A 토큰으로 DB 직접 select·delete·update·남의 user_id insert 모두 실패, anon 조회·추가 실패, Origin 없는 DELETE 403·이상한 id 404, 100개 보관(가장 오래된 것 삭제)·50개씩 페이지, 계정 삭제 시 기록도 삭제
- 브라우저(미리보기 3000번, PC·375px·다크): 비교하기 3번 → 기록 3건(예시·불러오기는 저장 안 됨), ☰ → 내 비교 기록, `<img src=x onerror=…>` 이름이 글자로 표시, 탭 → 값·결과 채워지고 주소가 비교 화면으로, 삭제 → 토스트 → 되돌리기 시 서버 요청 없음, 5초 지나면 서버에서 삭제, 빈 목록 문구, "← 비교로"·브라우저 뒤로/앞으로, 새로고침해도 기록 화면 유지, 삭제 대기 중 로그아웃해도 삭제 확정, CSP 등 콘솔 오류 없음. 확인용 로컬 계정은 끝나고 지움

**남은 문제 / 다음에 할 일**
- 기록 화면 줄에는 이름·결과·날짜만. 묶음·행사 같은 옵션은 불러온 뒤 "혜택·옵션" 요약 줄에서 보임.
- 같은 값을 불러와 다시 "비교하기"를 누르면 새 기록으로 한 번 더 저장됨(사용자가 다시 비교한 것으로 봄).
- 삭제 대기 중 브라우저가 강제 종료되면(pagehide 없이) 그 삭제는 안 될 수 있음 — 기록이 남는 쪽이라 안전.
- M4: 클라우드 Supabase에 마이그레이션 2개 적용 후 advisor 확인, 온라인에서 두 계정 교차 확인(체크리스트 §3-3).

**다음 세션(M4)이 알아야 할 것**
- 마이그레이션은 `DB/supabase/migrations/`의 2개(profiles, comparisons). 순서대로 적용.
- 기록 API도 Origin·JSON 검사를 거치므로 배포 주소가 `APP_ORIGINS` 또는 요청 Host와 맞아야 저장·삭제가 됨.
- 테스트 `history.test.js`는 로컬 Supabase가 꺼져 있으면 건너뜀.

---

## M4. 배포 (2026-12-18)

**배포 주소**: https://gasungbinyang.onrender.com (Render 무료, 싱가포르, 서비스 `srv-dcid0ebl550s738hn40g`)
**Supabase**: 새 프로젝트 `whats-cheaper`(ref `diguorlmqztzznxahcat`, 서울 ap-northeast-2, 무료). 같은 조직의 기존 `todo-app`은 건드리지 않음.

**바뀐 파일**
- `render.yaml`(Web Service 1개 Blueprint: 빌드 `npm install --prefix back`, 시작 `node back/server.js`, 헬스체크 `/api/health`, `NODE_VERSION=22`·`NODE_ENV=production`·`TRUST_PROXY=1`·`APP_ORIGINS`/`SITE_URL`=배포 주소·공개 URL/키, `SUPABASE_SECRET_KEY`는 `sync:false` → 사용자가 대시보드에 직접 입력)
- `.mcp.json`: Supabase MCP에 `project_ref=diguorlmqztzznxahcat`(새 프로젝트로 범위 축소, account 기능 제거)
- `back/server.js`: `listen(port, '0.0.0.0')`
- (사용자 요청) `front/js/compare-ui.js`·`index.html`·`app.css`: 상품 이름이 있으면 결과 문장 주어로("쿠팡우유A가 …", 받침 따라 이/가), 판매 개수를 카드 본문으로 꺼내 −/+ 버튼. PRD §11에 기록
- `README.md` 배포 주소 임시 기재

**확인 결과**
- Supabase: MCP로 마이그레이션 2개(profiles, comparisons) 적용, **advisor 보안 경고 0**
- 배포 주소 자동 점검(스크립트, 테스트 계정 2개 → 끝나고 삭제): 홈 200·HTTPS, CSP·HSTS·nosniff·X-Frame-Options 있음·x-powered-by 없음, 프론트 파일 9개에 키 흔적(sb_secret/sb_publishable/JWT/supabase.co) 없음, 가입 201·쿠키 HttpOnly·Secure·SameSite=Lax·7일, 저장 201(서버 재계산 B 5%), **B 계정 목록 0건·A 기록 삭제 시도 404**, Origin 없는 POST 403, 로그아웃 후 me 401, 재로그인 후 기록 그대로
- 브라우저(배포 주소): 이름·판매 개수 −/+ → "쿠팡우유A가 5.3% 더 저렴해요!", 4개 = 총 33.2kg
- 콜드 스타트: 잠든 서비스 깨우기 화면이 약 30초 표시 후 열림(배포 직후 측정, 15분 미사용 뒤 정식 측정은 아직)
- 로컬 `npm test` 48개 통과

**남은 문제 / 다음에 할 일**
- ⚠️ **Supabase 대시보드 Auth 설정은 사용자가 직접**(MCP에 Auth 설정 도구 없음): 공개 가입 끄기(`Allow new users to sign up` off — 점검 시점엔 아직 켜져 있었음), Email → Secure email change 끄기·비밀번호 최소 8자·Letters and digits, URL Configuration → Site URL·Redirect URL = 배포 주소. 끝나면 `/auth/v1/settings`의 `disable_signup: true` 확인
- 세션 1주일 제한(timebox)은 Supabase 유료 기능 → 무료에선 앱 쿠키 7일로 대신
- Render 자동 배포(push 시)가 이 서비스에선 동작하지 않았음 → `render deploys create srv-dcid0ebl550s738hn40g --commit <sha> --confirm`으로 배포하거나 대시보드 Manual Deploy. Render MCP는 `unauthorized`(API 키 미반영)라 Render CLI 사용
- Git Bash에서 render CLI에 `/api/...` 같은 경로를 넘기면 Windows 경로로 바뀜 → `MSYS_NO_PATHCONV=1` 붙이기(헬스체크 경로가 이렇게 망가져 배포가 멈췄던 원인)
- **M4 뒤 추가 변경(사용자 요청)**: 비밀번호 4~8자, 가입 이메일 칸 제거, 질문·답 비밀번호 찾기(`POST /api/auth/reset`, 요청 제한 15분 10회 실패, 성공 시 다른 기기 세션 끊고 바로 로그인). 마이그레이션 `20261218000003_recovery_question.sql`(profiles에 `recovery_question`·`recovery_hash`, authenticated는 보여도 되는 칸만 select). 테스트 49개 통과. 클라우드 계정은 사용자 요청으로 모두 삭제(0개에서 다시 시작)
- **비회원 모드(사용자 요청)**: 로그인 칸 맨 위 "🐾 로그인 없이 바로 쓰기" → 비교만, `/api/history` 호출 없음(배포 주소에서 확인), 메뉴는 "비회원으로 쓰는 중"·"로그인 / 회원가입"
- Gemini(nanobanana MCP)는 `GEMINI_API_KEY`가 없어 아직 연결 안 됨 → 사용자가 AI Studio에서 키 복사 후 `scripts/set-gemini-key.ps1` 실행, 앱 재시작
- 사용자가 남긴 다음 순서: M8 정리(README 사용 방법·캡처·짧은 시연 영상 `docs/media/`), 회고록 `retrospective.md`는 **사용자가 직접**(쓸 차례에 알려 주기)

---

## M5. 사진 글자 읽기(OCR) (2026-12-18)

**바뀐 파일**
- `shared/ocr-extract.js`(+`back/tests/ocr-extract.test.js` 6개): 읽은 글자 → 판매가·용량·개수 후보. OCR 오인식 보정("원"→8/2, 쉼표→점, kg→69/&9, O→0), 배송비·쿠폰·적립·단위가격·구매수 줄 제외, 판매가는 "큰 금액의 30% 이상 중 가장 작은 값"을 먼저(정가 취소선보다 판매가가 작음)
- `front/js/ocr.js`: Tesseract.js(kor+eng) 워커 1개 재사용, A/B 차례 대기열, 30초 제한, 작은 사진은 폭 1600px로 키워 읽기
- `front/js/photo.js`: 사진이 들어오면 읽기 → `compare-ui`의 `onRead`로 판매가·용량·단위·판매 개수 채움, 다른 가격 후보 버튼, 사진 삭제·교체·A⇄B 시 늦게 온 결과 버림
- `back/app.js`: `/vendor/tesseract`·`/vendor/tesseract-core`(back/node_modules), `back/lib/security.js`: CSP `'wasm-unsafe-eval'`·connect-src `https://cdn.jsdelivr.net`(학습 데이터)
- `back/package.json`: tesseract.js 5.1.1

**확인 결과**
- `npm test` 54개 통과
- 배포 주소에서 사용자 쇼핑몰 스크린샷(고양이 모래) → **113,600원 · 8.3kg · 4개** 자동 입력(첫 실행 뒤 약 2초), 요청은 `/vendor/tesseract`뿐(사진 전송 없음)

**남은 문제 / 다음에 할 일**
- 마트 가격표 사진·다른 쇼핑몰 스크린샷으로는 아직 시험 안 함(완료 조건 일부), 휴대폰 카메라로 직접 찍기 미확인
- 텍스트 붙여넣기 칸은 만들지 않음(사진 대신 글자를 붙여 넣는 기능)
- OCR 첫 실행은 학습 데이터(kor+eng, 수 MB) 내려받느라 더 오래 걸림(이후 브라우저 캐시)
- 휴대폰 사진 보정 추가(긴 변 1400px + blur·흑백·대비 필터, 작은 스크린샷은 키움, 제한 45초, 가격 못 찾으면 PSM 11로 재시도). 사용자 휴대폰 사진(모니터 촬영, 모아레)에서: 이전엔 시간 초과 → **8,900원은 약 2초에 찾음**, 하지만 "9kg"은 000/00/969 등으로 흔들려 용량은 못 채움. 같은 사진도 실행마다 결과가 조금씩 다름
- Gemini 비전 읽기는 만들었다가 사용자 결정으로 되돌림(앱 주인 키를 모두가 나눠 쓰는 구조라). 브라우저 OCR만 유지

## 2026-12-18 디자인 다듬기·체감가 (배포 완료)
- 시안 5개 중 1번 '딸기우유 몽글' 적용: 주아(제목·숫자·버튼) + 고운돋움(본문), `/vendor/fonts`로 자체 제공. 캡처 `docs/media/looks/`
- 그림: 사용자가 GPT로 만든 랙돌 2장 — `front/img/ragdoll-thinking.webp`(메인·로그인), `ragdoll-happy.webp`(결과, 320px). 원본은 `assets/ragdoll-*-gpt.webp`
- 무료 Gemini 키는 이미지 생성 사용량 0(모든 이미지 모델 429) → 그림은 GPT로
- 결과 '결제액' → '체감가'(판매가 − 쿠폰 + 배송비 − 적립금, 적립금 항상 반영, 체크박스 없앰) + 계산 내역 한 줄
- 사진 칸 안내 "사진을 넣으면 가격을 자동으로 인식한다냥 🐾"
- 규칙: 화면이 바뀌는 작업은 캡처를 먼저 보여 주고 허락받은 뒤 배포
- 남은 것: M6(비밀번호 변경 — 이메일 기능은 빼기로 해서 대부분 해당 없음), M7(PWA·아이콘·깨우기 화면, 결과 고양이 A/B/동률 3종), M8(최종 점검·README·시연 영상·회고록 틀)

## 2026-12-18 M7 꾸미기와 기기 추가 (배포)
- 아이콘: 기뻐하는 랙돌 얼굴 `front/icons/`(192·512·maskable·Apple 180·favicon 32)
- `front/manifest.webmanifest`, `front/sw.js`: 화면 파일 20개를 미리 저장, 서버가 3초 안에 답 없으면 저장본 표시. `/api/*`·다른 사이트·GET 아닌 요청은 손대지 않음(기록·로그인 정보 저장 안 함). **화면 파일을 바꿔 배포할 때 `CACHE` 이름(gsn-v1 → v2…)을 올리고, 새 파일은 SHELL에 추가**
- 메뉴 "📲 내 기기에 추가": beforeinstallprompt가 있으면 설치 창, 아이폰은 공유 → 홈 화면에 추가 안내
- 첫 접속이 2초 넘으면 "잠든 서버를 깨우는 중이에요" 안내
- 결과 고양이: 한쪽이 싸면 기뻐하는 랙돌, 같으면 고민하는 랙돌(3종 대신 2장으로)
- 확인: Edge(실제 브라우저)에서 서비스 워커 활성, 서버를 끈 상태에서도 화면·비회원 비교 동작, /api 미저장. Claude 앱 미리보기 창은 서비스 워커를 지원하지 않음. 아이폰 실제 설치는 미확인

## 2026-12-18 M8 최종 점검과 문서
- 최종 체크리스트 점검 결과를 `docs/4_FINAL_CHECKLIST.md` 끝에 표로 정리(자동 점검: 키 패턴 0, 보안 헤더, 401/403, HTTPS 이동, npm audit 0)
- README 새로 작성: 배포 주소, 기능, 사용법 캡처 6장(`docs/media/usage-*.jpg`), 기술·폴더·실행 방법, 알려진 한계
- 시연 영상 `docs/media/demo.mp4`(1분 20초, 1080×1920, 음성: Microsoft 신경망 음성 SunHi via edge-tts, 장면은 배포 주소를 Edge로 캡처)
- 회고록 빈 틀 `retrospective.md`(작성은 사용자)

## 2026-12-19 업데이트: 홈 화면 버튼·흐린 예시·상품 C (배포 완료)
- 로그인·메인 화면에 "📲 홈 화면에 바로가기" 버튼(앱으로 열면 숨김).
- 예시 숫자(placeholder)를 흐리게 + "예)" 붙임. 판매 개수 1은 진하게.
- **상품 C(선택)**: 큰 "+ 상품 C 추가" 버튼, × 빼기. `compareAll`(shared/compare.js)로 2~3개 비교, 결과 "C가 가장 싸요!" + "상품 A보다 n%, 상품 B보다 m% 더 저렴해요." 기록에 `item_c`(마이그레이션 `20261219000001_item_c.sql`, 클라우드에는 사용자가 SQL 편집기로 같은 SQL 실행 → 마이그레이션 기록표에는 없음).
- 테스트 63개 통과. 서비스 워커 캐시 gsn-v5.
- 알아 둘 것: Render CLI·MCP 배포 권한이 막힘(목록도 거절) → 대시보드 Manual Deploy로 배포. 다음 세션에서 `render login` 다시 하기. Supabase MCP는 /mcp 재승인 필요.
