# 2. 기술명세서 — 가성비냥

> 상태: **초안 v0.1** (2026-12-18) · 작성: Claude Code · 결정권자: 냥이시대
> "무엇을"은 [1_PRD.md](1_PRD.md), 여기서는 "어떻게". 라이브러리 버전은 설치할 때 공식 문서로 확인하고 `package-lock.json`으로 고정한다.

---

## 1. 전체 구조

```
 브라우저 (front/)                  서버 (back/, Render Web Service 1개)            Supabase (DB/)
┌──────────────────────┐   HTTPS   ┌──────────────────────────────┐   HTTPS   ┌─────────────────────┐
│ HTML/CSS/JS (빌드 X) │ ───────▶ │ Node.js + Express             │ ───────▶ │ Auth (비밀번호 해시, │
│ - 비교 계산          │  쿠키     │ - front/ 정적 파일 제공        │ 비밀 키  │  세션, 재설정 메일)  │
│ - OCR (Tesseract.js) │ (httpOnly)│ - /api/auth/*  가입·로그인 등  │          │ Postgres            │
│ - PWA (manifest, SW) │ ◀─────── │ - /api/history/* 비교 기록      │ ◀─────── │  profiles           │
│ - 사진은 밖으로 안 감 │   JSON    │ - 요청 제한, 입력 검사, 보안 헤더│          │  comparisons (RLS)  │
└──────────────────────┘           └──────────────────────────────┘          └─────────────────────┘
```

- **한 주소에서 화면과 API를 함께 제공**한다(서비스 1개). 같은 출처라서 CORS 설정이 필요 없고 쿠키 보안이 단순해진다.
- 브라우저는 Supabase에 **직접 접속하지 않는다.** 모든 요청은 우리 서버를 거친다. 프론트에는 어떤 키도 두지 않는다.
- 비교 계산은 `shared/compare.js` 하나를 브라우저와 서버가 **같이 쓴다**(서버는 기록 저장 시 결과를 다시 계산해 검증).

## 2. 폴더 구조

```
뭘살까/
├─ front/                 화면 (정적 파일)
│  ├─ index.html          로그인·비교·기록·설정을 한 페이지에서 화면 전환
│  ├─ css/app.css         프로토타입 CSS 정리본(최종 파스텔 테마만)
│  ├─ js/                 app.js(화면 전환·자동 저장) · auth.js · compare-ui.js · history-ui.js(내 기록) · toast.js · ocr.js · pwa.js
│  ├─ img/                고양이 일러스트, 결과 고양이 3종, 앱 아이콘
│  ├─ manifest.webmanifest
│  └─ sw.js               서비스 워커(화면 파일만 캐시, API는 캐시 안 함)
├─ shared/compare.js      계산 로직 (브라우저·서버 공용, 순수 함수)
├─ back/
│  ├─ server.js           설정 읽고 서버 시작
│  ├─ app.js              앱 조립(보안 헤더 → /api → 정적 파일), 테스트도 이걸 띄움
│  ├─ routes/auth.js      가입·로그인·로그아웃·비밀번호·이메일
│  ├─ routes/history.js   비교 기록
│  ├─ lib/                config · supabase 클라이언트 · session(쿠키) · require-auth(검증·자동 갱신) · security(helmet·요청 제한·Origin) — 닉네임 정규화·검증은 shared/auth-rules.js 재사용
│  ├─ tests/              계산·인증·RLS 테스트
│  ├─ package.json
│  └─ .env.example        환경변수 이름만(값 없음)
├─ DB/
│  └─ supabase/           Supabase CLI 작업 폴더(config.jsonc — CLI 3.x 형식, migrations/, templates/)
├─ docs/                  계획 문서, SESSION_SUMMARY.md, media/(캡처·영상)
├─ assets/                GPT가 준 원본 이미지(수정 금지)
├─ scripts/               보조 스크립트
└─ render.yaml            Render 배포 설정
```

## 3. 기술 선택
| 영역 | 선택 | 이유 |
|---|---|---|
| 프론트 | 순수 HTML/CSS/JS(ES 모듈), 빌드 도구 없음 | 프로토타입이 이미 순수 JS. 6시간 안에 가장 빠르고 단순 |
| OCR | Tesseract.js (npm 설치 후 서버가 `/vendor/`로 제공) | 브라우저에서 처리, 사진이 서버로 안 감. 한국어 학습 데이터는 첫 실행 때 CDN에서 받아 브라우저가 캐시 |
| 서버 | Node.js(LTS) + Express | 익숙하고 Render 지원이 좋음 |
| 서버 보안 | helmet(보안 헤더·CSP), express-rate-limit(요청 제한), cookie-parser | 검증된 표준 라이브러리 |
| 인증·DB | Supabase Auth + Postgres, `@supabase/supabase-js` | 비밀번호 해싱·세션·재설정 메일을 검증된 서비스에 맡김 |
| 로컬 DB | Supabase CLI + Docker (`npx supabase start --workdir DB`) | 클라우드와 같은 구성을 내 컴퓨터에서. 메일은 로컬 테스트 메일함(Mailpit)으로 확인 |
| 테스트 | Node 내장 테스트(`node --test`) | 추가 설치 없음 |
| 배포 | Render Web Service 1개 + Supabase 클라우드 프로젝트(신규) | 과제 조건 |

## 4. 데이터베이스

### 4-1. 테이블
```sql
-- 닉네임 ↔ 인증 사용자 연결
create table public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  nickname            text not null check (char_length(nickname) between 2 and 20),
  nickname_normalized text not null unique,          -- 중복 판정용(§5-1 정규화 결과)
  created_at          timestamptz not null default now()
);

-- 비교 기록
create table public.comparisons (
  id             bigint generated always as identity primary key,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_a         jsonb not null,   -- {name, price, qty, unit, pack, promo, coupon, couponUnit, shipping, points}
  item_b         jsonb not null,
  item_c         jsonb,            -- 선택(상품 C). 없으면 null = 2개 비교
  include_points boolean not null default false,
  winner         text not null check (winner in ('A','B','C','tie')),
  saving_pct     numeric not null,
  created_at     timestamptz not null default now()
);
create index on public.comparisons (user_id, created_at desc);
```

### 4-2. 행 수준 보안(RLS)
- **두 테이블 모두 RLS 켬.**
- `profiles`: 본인 행 `select`만 허용. 생성·수정은 서버(비밀 키)만.
- `comparisons`: `select`, `insert`, `delete` 모두 `user_id = auth.uid()`인 행만. `update`는 정책·권한 없음(수정 불가). `authenticated`의 insert 권한은 내용 칸(`item_a, item_b, item_c, include_points, winner, saving_pct`)에만 줘서 `user_id`는 늘 DB 기본값 `auth.uid()`가 된다. `item_a/b`는 JSON 객체·2KB 이하, `saving_pct` 0~100 제약.
- 서버는 기록 API를 처리할 때 **사용자의 접속 토큰으로** Supabase를 호출한다 → RLS가 그대로 적용된다. 비밀 키(service role)는 인증 관리(§5)에만 쓴다.
- `anon` 역할에는 아무 권한도 주지 않는다.
- 배포 전 Supabase 보안 점검 도구(advisor)를 돌려 경고 0개를 확인한다.

### 4-3. 보관 정책
- 사용자당 기록 100개 초과 시 서버가 오래된 것부터 삭제.
- 계정이 삭제되면 프로필·기록도 함께 삭제(`on delete cascade`).

## 5. 인증 설계 (가장 중요 — 테스트 최우선)

Supabase Auth는 **이메일**로 사용자를 식별한다. 우리는 **닉네임**으로 로그인하므로, 서버가 닉네임과 인증 사용자를 연결한다.

### 5-1. 닉네임 정규화
`NFKC 정규화 → 공백 모두 제거 → 영문 소문자화` (예: `냥이 시대`, `냥이시대`, `냥이시대 ` → 모두 `냥이시대`)
- 길이 검사는 앞뒤 공백을 뺀 표시용 닉네임 기준 2~20자, 정규화 키도 2자 이상.
- 화면 표시용 `nickname`은 입력한 모양 그대로, 중복 판정은 `nickname_normalized`로.
- 2~20자, 허용 문자: 한글·영문·숫자·공백·`_`·`-`(제어 문자, 이모지 금지).

### 5-2. 내부 이메일
- 가입할 때 Supabase 인증 사용자의 이메일은 **`u-<무작위UUID>@users.invalid`**(내부 주소)로 만든다.
  - `.invalid`는 국제 표준상 절대 존재할 수 없는 도메인 → 메일이 나갈 수 없다.
  - 사용자에게는 보이지 않는다.
- 사용자가 **진짜 이메일을 등록·확인하면** 인증 이메일이 진짜 주소로 바뀐다 → 이후 비밀번호 재설정 메일이 그 주소로 간다.

### 5-3. 흐름
| 동작 | 처리 |
|---|---|
| **가입** `POST /api/auth/signup` | ① 입력 검사(닉네임·비밀번호 규칙) ② 정규화 닉네임 중복 확인 ③ 비밀 키로 인증 사용자 생성(내부 이메일, `email_confirm: true`) ④ `profiles` 삽입 — UNIQUE 위반 시 ③에서 만든 사용자를 지우고 "이미 사용 중" ⑤ 로그인해서 세션 쿠키 발급 ⑥ 이메일을 입력했다면 §5-3 "이메일 등록" 실행 |
| **로그인** `POST /api/auth/login` | 정규화 닉네임으로 `profiles` 조회 → 인증 사용자 이메일 확인 → `signInWithPassword` → 세션 쿠키. 닉네임 없음·비밀번호 틀림은 **같은 문구, 비슷한 응답 시간** |
| **로그아웃** `POST /api/auth/logout` | Supabase 세션 종료 + 쿠키 삭제 |
| **내 정보** `GET /api/auth/me` | 쿠키의 토큰 검증 → 닉네임, 이메일 등록 여부 |
| **비밀번호 변경** `POST /api/auth/password` | 현재 비밀번호로 재로그인 확인 → 새 비밀번호로 변경 |
| **이메일 등록·변경** `POST /api/auth/email` | 사용자 세션으로 이메일 변경 요청 → Supabase가 **새 주소로 확인 메일** 발송 → 링크 클릭 시 확정. (기존 주소가 내부 주소라 "양쪽 확인(secure email change)"은 끈다) |
| **비밀번호 찾기** `POST /api/auth/forgot` | 닉네임 → 확인된 진짜 이메일이 있으면 재설정 메일 발송. 응답은 **항상 같은 문구** |
| **재설정** `GET /reset?token_hash=…` → `POST /api/auth/reset` | 메일 링크의 토큰을 서버가 검증(`verifyOtp`, type recovery) → 새 비밀번호 설정 → 로그인 |

### 5-4. 세션
- 서버가 Supabase 접속 토큰·갱신 토큰을 **httpOnly + Secure + SameSite=Lax 쿠키**에 저장한다. 자바스크립트에서 읽을 수 없어 탈취 위험이 낮다.
- 접속 토큰이 만료되면 서버가 갱신 토큰으로 자동 갱신한다.
- 보호된 API는 모두 미들웨어에서 토큰을 검증한다. 실패하면 `401`, 화면은 로그인으로 이동한다.

### 5-5. 비밀번호 정책
- 8~72자, 영문과 숫자 모두 포함(서버 검사 + Supabase Auth 설정 둘 다).
- 비밀번호는 서버를 지나가기만 하고 **저장·기록하지 않는다**(로그에 요청 본문을 남기지 않음).

## 6. API 목록
| 메서드 | 경로 | 인증 | 설명 |
|---|---|:---:|---|
| POST | /api/auth/signup | ✗ | 가입(+선택 이메일) |
| POST | /api/auth/login | ✗ | 로그인 |
| POST | /api/auth/logout | ✓ | 로그아웃 |
| GET | /api/auth/me | ✓ | 내 정보 |
| POST | /api/auth/password | ✓ | 비밀번호 변경 |
| POST | /api/auth/email | ✓ | 이메일 등록·변경 |
| POST | /api/auth/forgot | ✗ | 비밀번호 찾기 메일 |
| POST | /api/auth/reset | (토큰) | 새 비밀번호 설정 |
| GET | /api/history | ✓ | 내 기록 목록(최신 50개, `?before=<마지막 id>`로 다음 쪽, `{items, more}`) |
| POST | /api/history | ✓ | 기록 저장 `{a, b, c?, includePoints}` — 정해진 칸만 받아 글자로 저장, 결과는 서버가 재계산(보낸 winner 등 무시), 100개 초과분 삭제 |
| DELETE | /api/history/:id | ✓ | 기록 삭제(남의 기록·없는 기록은 404). 화면은 5초 되돌리기 뒤에 보냄 |
| GET | /api/health | ✗ | 서버 상태(콜드 스타트 확인용) |

- 요청·응답은 JSON. 오류는 `{ "error": "사용자에게 보여줄 한국어 문장" }` 형태로 통일하고, 내부 오류 내용은 숨긴다.
- 요청 본문 크기 제한 20KB.

## 7. 계산 규칙 (`shared/compare.js`)

- 상품 C(선택): `compareAll({A, B, C?})` — 단위 가격이 가장 낮은 상품이 winner. 가장 낮은 값이 둘 이상이면 `tie`. `savings[상품] = (그 상품 단위가 − 가장 싼 단위가) / 그 상품 단위가 × 100`. 기록의 `saving_pct`는 2등과의 차이(2개 비교에선 예전과 같음).
| 항목 | 규칙 |
|---|---|
| 단위 | g(×1), kg(×1000) → 무게 / mL(×1), L(×1000) → 부피 / 개 → 개수. 종류가 다르면 오류 |
| 기준 단위 | 무게 100g, 부피 100mL, 개수 1개 |
| 묶음 | 총 용량 = 개당 용량 × 개수(개수 기본 1) |
| 행사 n+m | 판매가 = 개당 가격 × n, 총 용량 = 개당 용량 × (n+m). 없음은 n=1, m=0 |
| 쿠폰 | 원: 그대로 / %: `round(판매가 × % / 100)`. 판매가 초과 불가, % ≤ 100 |
| 결제 금액 | 판매가 − 쿠폰 + 배송비 |
| 비교 기준 | 적립 반영 켜면 결제 금액 − 적립금(적립금 ≤ 결제 금액) |
| 단위 가격 | 비교 기준 금액 ÷ (총 용량 환산값) × 기준 단위 |
| 절약률 | \|단위가격 차\| ÷ 더 비싼 쪽 단위가격 × 100. 상대 오차 1e-12 이하면 동률 |
| 입력 범위 | 가격 1~10억 원 정수, 용량 0 초과 10억 이하, 개수 정수 |

**필수 테스트**: 12,000원/3kg vs 19,000원/5kg → B 5% 저렴, 100g당 400원/380원. 그 밖에 g↔kg·mL↔L 환산, 개수, 동률, 빈 입력, 0·음수, 단위 종류 불일치, 무료(0원) 결제, 쿠폰 100%·초과, 배송비 0/유료, 적립 포함/미포함, 묶음, 1+1·2+1.

## 8. 보안 설계
| 위협 | 대책 |
|---|---|
| 비밀 키 유출 | service role(secret) 키는 **서버 환경변수에만**. `.env`는 git 제외. 프론트 코드·번들·로그·문서·스크린샷에 없음. 유출 의심 시 즉시 재발급 |
| 남의 데이터 접근 | 서버 미들웨어 인증 + **DB RLS**(사용자 토큰으로 조회) 이중 확인. 다른 계정으로 교차 테스트 |
| 로그인 무차별 대입 | IP당 요청 제한: 로그인·가입 15분 10회, 비밀번호 찾기 15분 5회 + Supabase 자체 제한 |
| 닉네임·이메일 존재 여부 탐색 | 로그인 실패·비밀번호 찾기 응답을 항상 같은 문구로 |
| 남의 이메일 등록 | 확인 메일 링크를 눌러야 등록 완료 |
| XSS(화면에 악성 스크립트) | 사용자 입력은 `textContent`로만 출력(`innerHTML` 금지). CSP로 외부 스크립트 차단 |
| CSRF(다른 사이트가 대신 요청) | 쿠키 SameSite=Lax + 변경 요청은 JSON만 허용 + `Origin` 헤더 확인 |
| 세션 탈취 | httpOnly·Secure 쿠키, HTTPS만 |
| 과도한 업로드 | 사진은 서버로 안 보냄. 브라우저에서 10MB 초과 거부. API 본문 20KB 제한 |
| 오류 정보 노출 | 운영 모드에서 스택 트레이스 숨김, 공통 오류 문구 |
| 보안 헤더 | helmet: CSP, HSTS, X-Content-Type-Options, frame-ancestors 'none' 등 |
| 공개 저장소 | 커밋 전 비밀 스캔(키 패턴 검색). `.mcp.json`에는 키 대신 `${RENDER_API_KEY}` 이름만 |

## 9. OCR 설계
- 사진이 들어오면(촬영·파일·드래그·Ctrl+V) 형식(image/*)과 크기(10MB) 확인 → 미리보기 → **A/B 순서대로** OCR 대기열.
- Tesseract.js 워커를 한 번 만들어 재사용(kor+eng). 진행률 표시. 30초 시간 제한.
- 인식된 글자 → 프로토타입의 후보 추출 규칙(가격·용량·쿠폰·배송비·적립금, `1L×6` 묶음 패턴) → 선택 상자로 후보 제시.
- (2026-12-18 변경) 가장 그럴듯한 판매가·용량·개수를 자동으로 채우고, 다른 가격 후보는 버튼으로 제시(`shared/ocr-extract.js`). Tesseract.js는 `/vendor/`(npm 패키지)에서, 학습 데이터만 jsDelivr(CSP connect-src 허용, script-src에 `'wasm-unsafe-eval'`).
- 사진 ×를 누르면 사진·OCR 결과·진행 중 작업을 모두 정리.
- 실패하면 텍스트 붙여넣기·직접 입력 안내.

## 10. PWA
- `manifest.webmanifest`: 이름·짧은 이름 "가성비냥", 테마색 `#FFC7B0`, 배경 `#FFFAF5`, `display: standalone`, 아이콘 192·512(일반·maskable) + Apple 180.
- 아이콘은 `assets/` 원본에서 고양이 얼굴을 잘라 **새 파일로** 만든다(원본 수정 금지).
- `sw.js`: 화면 파일(HTML·CSS·JS·이미지)만 캐시, `/api/*`는 항상 네트워크(로그인 정보 캐시 금지).
- "내 기기에 추가" 메뉴: `beforeinstallprompt`가 있으면 설치 창, iOS면 안내 문구.

## 11. 환경과 배포

### 11-1. 환경변수 (`back/.env.example`에 이름만)
| 이름 | 설명 | 공개 여부 |
|---|---|---|
| `SUPABASE_URL` | 프로젝트 주소 | 공개 가능 |
| `SUPABASE_PUBLISHABLE_KEY` | 공개 키(anon) — 서버에서만 사용 | 공개 가능하지만 프론트에 두지 않음 |
| `SUPABASE_SECRET_KEY` | service role 키 | **비밀** |
| `SITE_URL` | 배포 주소(메일 링크, M6) | 공개 |
| `APP_ORIGINS` | (선택) 허용할 화면 주소, 쉼표 구분. 요청한 호스트 자신은 항상 허용 | 공개 |
| `TRUST_PROXY` | (선택) Render 프록시 뒤에서 `1` — 요청 제한이 실제 IP로 동작 | 공개 |
| `NODE_ENV`, `PORT` | 실행 모드, 포트 | 공개 |

### 11-2. 로컬 개발
1. Docker Desktop 실행 → `npx.cmd supabase start --workdir DB` (DB·Auth·테스트 메일함 실행, 처음 시작할 때 마이그레이션도 적용)
2. 새 마이그레이션을 추가했으면 `npx.cmd supabase migration up --workdir DB` 로 테이블·RLS 적용
3. `back/.env`에 로컬 값(`npx.cmd supabase status -o env --workdir DB`의 `API_URL`·`PUBLISHABLE_KEY`·`SECRET_KEY` — 값은 채팅·문서에 붙이지 않기) → `npm.cmd run dev` → http://localhost:3000
   - 로컬 Supabase 설정: 공개 가입 경로 차단(`enable_signup: false`, 가입은 서버 admin API만), 새 테이블 자동 공개 끔(`auto_expose_new_tables: false`), realtime·storage·edge·analytics 끔
4. 재설정·확인 메일은 로컬 메일함(Mailpit, 기본 http://localhost:54324)에서 확인

### 11-3. 배포 (MCP 우선, 안 되면 CLI)
1. Supabase: 이 앱 전용 **새 프로젝트** 생성(무료, 서울 또는 가까운 지역) → 마이그레이션 적용 → Auth 설정(비밀번호 정책, Site URL·Redirect URL = Render 주소, 이메일 템플릿 링크를 `/reset?token_hash=` 형식으로, secure email change 끄기)
2. 메일: **Gmail SMTP**(앱 전용 Gmail 권장, 앱 비밀번호는 사용자가 Supabase 대시보드에 직접 입력)
3. MCP 범위를 새 프로젝트로 좁힘(`project_ref` 지정)
4. Render: GitHub 저장소 연결, `render.yaml`로 Web Service 1개(무료), 환경변수 입력(비밀 키는 사용자가 대시보드에 직접 입력하거나 MCP로 설정 — 채팅에 키를 쓰지 않음)
5. HTTPS 주소로 전체 기능·보안 점검

### 11-4. 무료 티어 주의
- Render 무료: 15분 미사용 시 잠듦 → 첫 접속 30초~1분. `/api/health`로 깨우며 "서버를 깨우는 중" 표시.
- Supabase 무료: 1주 미사용 시 프로젝트 일시정지 가능. 용량·메일 발송 한도 있음.
- Gmail SMTP: 하루 발송 한도 있음(지인용으로 충분).

## 12. 결정 사항 (2026-12-18, 추천안 적용 — 사용자가 바꾸면 여기 갱신)
1. **닉네임 띄어쓰기**: `냥이 시대`와 `냥이시대`는 **같은 닉네임**. 정규화 키에서 공백을 모두 제거한다(§5-1). 화면 표시는 입력한 모양 그대로.
2. **Supabase 지역**: 서울(ap-northeast-2).
3. **메일 보내는 계정**: 앱 전용 Gmail을 새로 만든다(사용자가 직접 생성, 앱 비밀번호도 사용자가 Supabase 대시보드에 직접 입력).
4. **로그인 유지 기간**: 1주일. 그동안 접속하면 자동 연장, 1주일 동안 안 쓰면 다시 로그인.

---
제작 : 냥이시대
