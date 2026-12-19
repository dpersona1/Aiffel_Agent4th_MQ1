-- 가성비냥: 상품 C(선택) 기록 (PRD §11 2026-12-19, TECH_SPEC §4)
-- item_c가 null이면 예전처럼 A·B 2개 비교. RLS 정책은 그대로(본인 행만).

alter table public.comparisons add column item_c jsonb;

alter table public.comparisons
  add constraint comparisons_item_c_object
  check (item_c is null or (jsonb_typeof(item_c) = 'object' and pg_column_size(item_c) <= 2048));

alter table public.comparisons drop constraint comparisons_winner_check;
alter table public.comparisons
  add constraint comparisons_winner_check check (winner in ('A', 'B', 'C', 'tie'));

-- 추가 권한은 내용 칸에만(user_id는 여전히 DB가 정한다)
grant insert (item_c) on table public.comparisons to authenticated;
