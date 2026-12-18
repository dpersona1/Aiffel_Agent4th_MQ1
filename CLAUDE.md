# CLAUDE.md — 가성비냥 프로젝트 규칙

이 폴더(`C:\Users\냥이시대\Desktop\교육\뭘살까`)는 상품 A/B 단위 가격 비교 웹앱 **"가성비냥"**(옛 이름: 뭐가 더 싸지?) 프로젝트다.

## 1. 작업 전에 반드시 읽기
이 프로젝트와 관련된 **모든 세션은 작업 전에 '작업 전 계획 문서'를 먼저 읽는다.**
1. [docs/README.md](docs/README.md) — 문서 목록과 "이 작업엔 뭘 읽어야 하는지" 인덱스
2. 인덱스가 가리키는 문서(PRD, TECH_SPEC, WORK_UNITS의 해당 모듈, FINAL_CHECKLIST)
3. [docs/SESSION_SUMMARY.md](docs/SESSION_SUMMARY.md) — 이전 모듈이 남긴 상태(있다면)

문서와 다르게 만들어야 할 이유가 생기면 **코드보다 문서를 먼저** 고치고 사용자에게 알린다.

## 2. 작업 규칙
- **한 번에 하나**: 한 세션 = 한 모듈([docs/3_WORK_UNITS.md](docs/3_WORK_UNITS.md)). 범위 밖 기능은 만들지 않고 SESSION_SUMMARY의 "다음에 할 일"에 적는다.
- **작동하면 저장**: 잘 돌아가는 단계마다 커밋. 모듈 완료 조건을 모두 통과하면 push. 커밋 전 무엇을 저장하는지 사용자에게 짧게 알린다.
- **막히면 리셋**: 같은 문제로 30분 넘게 막히면 마지막 커밋으로 돌아가 더 작게 나눈다. 사용자에게 먼저 알린다.
- **이해한 것만 배포**: 설명할 수 없는 코드는 배포하지 않는다.
- 모듈이 끝나면 `docs/SESSION_SUMMARY.md` 갱신, 화면이 바뀌었으면 캡처를 `docs/media/`에 두고 `DESIGN_HANDOFF.md` 협업 기록에 남긴다.
- 기획을 바꾸는 결정은 사용자 승인 후 `docs/1_PRD.md` §11 결정 기록에 남긴다.

## 3. 반드시 지킬 것
- **모든 결과물은 이 폴더 안에만** 만든다(코드, 문서, 아이콘, 캡처, 영상). 상위 `교육` 폴더와 그 git 저장소는 건드리지 않는다.
- `assets/` 원본 이미지는 수정·덮어쓰기 금지. 새 이미지는 별도 파일로.
- 모든 화면 하단에 **"제작 : 냥이시대"**.
- 화면은 처음 열 때도, 쓰는 동안에도 **단순하게**(PRD §6-0).
- 비밀 키·토큰·`.env`·개인정보는 커밋·로그·문서·스크린샷·채팅에 남기지 않는다. service role 키는 서버 환경변수에만. 사용자가 키를 입력해야 하면 직접 입력하도록 안내한다.
- 인증·인가는 서버와 DB(RLS) 양쪽에서 확인한다. 보안 관련 항목은 MVP라도 생략하지 않는다.
- Supabase·Render 작업은 **MCP 우선**, 불가피할 때 CLI. Supabase CLI는 `npx supabase …`(이 폴더의 개발 의존성), 로컬 DB 작업 폴더는 `--workdir DB`.
- 공개 GitHub 저장소: https://github.com/dpersona1/Aiffel_Agent4th_MQ1 (강제 push 금지)

## 4. 소통
- 사용자에게는 **한국어**로, 부드럽고 쉬운 말로 설명한다. 다그치는 표현("그러니까" 등)은 쓰지 않는다.
- 사용자가 직접 해야 하는 일(로그인 승인, 키 입력, 결제 관련 화면 등)은 단계별로 안내한다.

## 5. 자주 쓰는 명령
| 목적 | 명령 |
|---|---|
| 로컬 Supabase 시작 | `npx.cmd supabase start --workdir DB` (Docker Desktop 실행 필요, 첫 시작 때 마이그레이션 적용) |
| 로컬 Supabase 상태·주소 | `npx.cmd supabase status --workdir DB` (Studio http://127.0.0.1:54323, 메일함 http://127.0.0.1:54324) |
| 로컬 Supabase 끄기 | `npx.cmd supabase stop --workdir DB` |
| 새 마이그레이션 적용 | `npx.cmd supabase migration up --workdir DB` |
| 로컬 DB 처음부터 다시 | `npx.cmd supabase db reset --workdir DB` (로컬 데이터 모두 지움) |
| `back/.env` 값 확인 | `npx.cmd supabase status -o env --workdir DB` → `API_URL`·`PUBLISHABLE_KEY`·`SECRET_KEY`를 `back/.env`의 `SUPABASE_URL`·`SUPABASE_PUBLISHABLE_KEY`·`SUPABASE_SECRET_KEY`에(값은 채팅·문서에 붙이지 않기) |
| 테스트(계산·입력 규칙·인증) | `npm.cmd test` (= `node --test back/tests/`, 인증 테스트는 로컬 Supabase가 켜져 있어야 함 — 꺼져 있으면 건너뜀) |
| 개발 서버 | `npm.cmd run dev` → http://localhost:3000 (파일 저장 시 자동 재시작) |
| 서버 의존성 설치 | `npm.cmd install --prefix back` |
| 브라우저 미리보기 | `.claude/launch.json`의 `whats-cheaper` (Claude 앱 미리보기용) |
