-- 가성비냥 M2: 닉네임 ↔ 인증 사용자 연결 (docs/2_TECH_SPEC.md §4-1, §4-2, §5-1)
-- 생성·수정은 서버(service role)만. 로그인한 사용자는 자기 행만 읽을 수 있다. anon은 권한 없음.

create table public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  nickname            text not null check (char_length(nickname) between 2 and 20),
  nickname_normalized text not null check (char_length(nickname_normalized) between 2 and 20),
  created_at          timestamptz not null default now(),
  -- 중복 판정은 정규화 키로(동시에 같은 닉네임 가입이 와도 DB가 1건만 허용)
  constraint profiles_nickname_normalized_key unique (nickname_normalized)
);

comment on table public.profiles is '닉네임 프로필. 쓰기는 서버(service role)만, 읽기는 본인 행만(RLS).';

-- 행 수준 보안
alter table public.profiles enable row level security;

-- 권한: 기본으로 열린 것을 모두 닫고 필요한 것만 연다
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

create policy "profiles: 본인 행만 읽기"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);
