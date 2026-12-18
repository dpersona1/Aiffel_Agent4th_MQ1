-- 가성비냥 M3: 비교 기록 (docs/2_TECH_SPEC.md §4-1, §4-2, §4-3)
-- 서버는 사용자의 접속 토큰으로 이 테이블을 다룬다 → 아래 RLS가 그대로 적용된다.
-- 본인 행만 읽기·쓰기·삭제. 수정(update) 정책은 없다(수정 불가). anon은 권한 없음.

create table public.comparisons (
  id             bigint generated always as identity primary key,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_a         jsonb not null,   -- {name, price, qty, unit, pack, promo, coupon, couponUnit, shipping, points} (입력한 글자 그대로)
  item_b         jsonb not null,
  include_points boolean not null default false,
  winner         text not null check (winner in ('A', 'B', 'tie')),
  saving_pct     numeric not null check (saving_pct >= 0 and saving_pct <= 100),
  created_at     timestamptz not null default now(),
  -- 이상한 모양·지나치게 큰 값 막기(서버도 검사하지만 DB에서 한 번 더)
  constraint comparisons_item_a_object check (jsonb_typeof(item_a) = 'object' and pg_column_size(item_a) <= 2048),
  constraint comparisons_item_b_object check (jsonb_typeof(item_b) = 'object' and pg_column_size(item_b) <= 2048)
);

comment on table public.comparisons is '비교 기록. 본인 행만 읽기·추가·삭제(RLS), 수정 불가. 사용자당 100개는 서버가 정리.';

-- 목록(내 기록 최신순)·100개 정리에 쓰는 인덱스
create index comparisons_user_created_idx on public.comparisons (user_id, created_at desc, id desc);

-- 행 수준 보안
alter table public.comparisons enable row level security;

-- 권한: 기본으로 열린 것을 모두 닫고 필요한 것만 연다.
-- 추가는 기록 내용 칸만 허용(user_id·id·created_at은 DB가 정한다 → 남의 user_id로 저장 불가).
revoke all on table public.comparisons from public, anon, authenticated;
grant select, delete on table public.comparisons to authenticated;
grant insert (item_a, item_b, include_points, winner, saving_pct) on table public.comparisons to authenticated;
grant all on table public.comparisons to service_role;

create policy "comparisons: 본인 기록만 읽기"
  on public.comparisons
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "comparisons: 본인 기록만 추가"
  on public.comparisons
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "comparisons: 본인 기록만 삭제"
  on public.comparisons
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
