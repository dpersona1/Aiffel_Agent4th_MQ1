-- 가성비냥: 비밀번호 찾기 질문 (PRD §11 2026-12-18 결정 — 이메일 대신 질문·답)
-- 답은 서버가 scrypt로 바꾼 값만 저장한다. 로그인한 사용자도 이 두 칸은 읽을 수 없다(서버 service role만).

alter table public.profiles
  add column recovery_question smallint check (recovery_question between 1 and 20),
  add column recovery_hash     text check (char_length(recovery_hash) <= 200);

-- 본인 행 읽기 권한을 "보여도 되는 칸"으로 좁힌다
revoke select on table public.profiles from authenticated;
grant select (id, nickname, nickname_normalized, created_at) on table public.profiles to authenticated;
