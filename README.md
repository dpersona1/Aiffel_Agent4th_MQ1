# 🐾 가성비냥 — 어느 쪽이 더 쌀까?

두 상품(A/B)의 **가격·용량·개수**를 넣으면 **100g당(100mL당·1개당) 가격**으로 어느 쪽이 얼마나 더 싼지 알려 주는 웹앱입니다.
쿠폰·배송비·적립금까지 넣으면 **실제로 내는 돈(체감가)** 기준으로 비교해요.

## 🌐 배포 주소
### **https://gasungbinyang.onrender.com**

- 로그인 없이 **바로 쓰기** 가능(기록은 남지 않음). 회원가입하면 비교 기록이 저장돼요.
- 휴대폰·PC 모두 OK. 메뉴의 **"📲 내 기기에 추가"**로 홈 화면에 앱처럼 설치할 수 있어요.

## 🎬 시연 영상
[docs/media/demo.mp4](docs/media/demo.mp4) — 1분 20초, 음성 설명 포함

## ✨ 주요 기능
| 기능 | 설명 |
|---|---|
| 단위 가격 비교 | g↔kg, mL↔L 자동 환산, 개수 비교, 결과를 문장으로("쿠팡우유가 5% 더 저렴해요!") |
| **체감가** | 판매가 − 쿠폰(원·%) + 배송비 − 적립금, 계산 내역도 한 줄로 |
| 묶음·행사 | 판매 개수 −/+ 버튼, 1+1·2+1 |
| 사진으로 자동 입력 | 쇼핑몰 캡처를 넣으면 가격·용량·개수를 읽어 채움(사진은 기기 밖으로 나가지 않음) |
| 비교 기록 | 로그인하면 자동 저장, 불러오기, 삭제·되돌리기 |
| 계정 | 닉네임 + 비밀번호(4~8자), 이메일 없이 **질문으로 비밀번호 찾기** |
| 화면 | 일반/다크 모드, 휴대폰·PC 배치, 앱 설치(PWA), 서버 깨우는 중 안내 |

## 📱 사용 방법
| 1. 시작 | 2. 입력 | 3. 결과 |
|---|---|---|
| ![시작 화면](docs/media/usage-1-login.jpg) | ![가격과 용량 입력](docs/media/usage-2-input.jpg) | ![비교 결과](docs/media/usage-3-result.jpg) |
| "로그인 없이 바로 쓰기" 또는 가입·로그인 | 상품 A·B의 판매가·용량·판매 개수 입력(이름은 "혜택·옵션"에서 선택) | "비교하기" → 더 싼 쪽과 100g당 가격 |

| 4. 체감가 | 5. 사진으로 입력 | 6. 기기에 추가 |
|---|---|---|
| ![체감가 결과](docs/media/usage-4-effective.jpg) | ![사진 자동 입력](docs/media/usage-5-photo.jpg) | ![내 기기에 추가 메뉴](docs/media/usage-6-install.jpg) |
| "혜택·옵션"에 쿠폰·배송비·적립금 → 체감가로 다시 비교 | "사진 가져오기"로 쇼핑몰 캡처 → 자동으로 채움, 맞는지 확인 | 메뉴 ☰ → "📲 내 기기에 추가"(아이폰은 공유 → 홈 화면에 추가) |

## 🧱 기술 구성
- **프론트엔드**: HTML·CSS·JavaScript(빌드 없음), Tesseract.js(브라우저 안 글자 인식), 서비스 워커
- **백엔드**: Node.js + Express 5 (Render 무료 웹 서비스, 싱가포르)
- **DB·인증**: Supabase(서울) — Postgres + RLS, Supabase Auth
- **보안**: HttpOnly·Secure 쿠키, CSP·HSTS 등 보안 헤더, Origin 검사(CSRF), 요청 횟수 제한, 모든 테이블 RLS, 비밀 키는 서버 환경변수에만

## 📁 폴더 구조
```
뭘살까/
├─ front/          화면(index.html, css, js, img, icons, manifest, sw.js)
├─ back/           서버(app.js, routes/ 인증·기록, lib/ 보안·설정, tests/ 테스트 57개)
├─ shared/         화면과 서버가 함께 쓰는 규칙(비교 계산, 입력 검사, 사진 글자 해석)
├─ DB/supabase/    DB 설정과 마이그레이션(테이블·RLS)
├─ docs/           기획(PRD), 기술 명세, 작업 단위, 최종 체크리스트, 작업 요약, media(캡처·영상)
├─ assets/         원본 그림
└─ render.yaml     Render 배포 설정
```

## ▶️ 로컬에서 실행하기
준비물: Node.js 22, Docker Desktop(로컬 DB용)
```bash
npm install                                   # 개발 도구(Supabase CLI)
npm install --prefix back                     # 서버 의존성
npx supabase start --workdir DB               # 로컬 Supabase 시작(처음엔 마이그레이션 적용)
npx supabase status -o env --workdir DB       # 값 확인 → back/.env 에 직접 입력(back/.env.example 참고)
npm run dev                                   # http://localhost:3000
npm test                                      # 테스트(인증 테스트는 로컬 Supabase가 켜져 있어야 함)
```
> `back/.env`의 비밀 키는 절대 커밋하지 마세요(.gitignore에 포함).

## ⚠️ 알려진 한계
- **첫 접속 대기**: 무료 서버라 15분 동안 안 쓰면 잠들어요. 처음 열면 30초쯤 걸릴 수 있어요(한 번 열어 본 기기는 화면이 먼저 뜨고 "서버를 깨우는 중" 안내가 나와요).
- **Supabase 무료 티어**: 1주일 동안 안 쓰면 일시정지될 수 있어요(대시보드에서 다시 켜기).
- **사진 인식**: 쇼핑몰 스크린샷은 잘 읽지만, 모니터를 찍은 휴대폰 사진은 용량 등을 놓칠 수 있어요. 채워진 값은 꼭 확인해 주세요.
- **비교는 2개까지**만 돼요.
- **이메일 기능 없음**: 이메일 등록·메일로 비밀번호 찾기 대신, 가입 때 고른 질문의 답으로 비밀번호를 다시 정해요. 비밀번호 변경 화면은 아직 없어요(찾기 기능으로 새로 정할 수 있어요).
- **아이폰 설치**: 사파리는 자동 설치 창이 없어 "공유 → 홈 화면에 추가"로 직접 추가해요. 아이폰 실제 기기 확인은 못 했어요.

## 📚 문서
[기획(PRD)](docs/1_PRD.md) · [기술 명세](docs/2_TECH_SPEC.md) · [작업 단위](docs/3_WORK_UNITS.md) · [최종 체크리스트](docs/4_FINAL_CHECKLIST.md) · [작업 요약](docs/SESSION_SUMMARY.md) · [디자인 기록](DESIGN_HANDOFF.md)

---
제작 : 냥이시대
