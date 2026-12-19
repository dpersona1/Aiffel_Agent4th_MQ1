// 비교 기록 API (TECH_SPEC §4, §6, PRD §6-5)
// 모든 DB 호출은 사용자의 접속 토큰(supabase.user)으로 한다 → RLS가 "본인 기록만"을 한 번 더 지킨다.
// 비밀 키(admin)는 여기서 쓰지 않는다.
import { Router } from 'express';
import { compareAll, CompareError, UNITS, PROMOS } from '../../shared/compare.js';
import { requireAuth } from '../lib/require-auth.js';

export const KEEP_PER_USER = 100; // 사용자당 보관 개수(H-6)
export const PAGE_SIZE = 50;

const COLUMNS = 'id, item_a, item_b, item_c, include_points, winner, saving_pct, created_at';
const TEXT_LIMITS = { name: 40, price: 13, qty: 13, pack: 4, coupon: 13, shipping: 13, points: 13 };
const ID_PATTERN = /^[1-9]\d{0,17}$/;
const BAD_INPUT = '기록할 값이 올바르지 않아요.';

/**
 * 화면이 보낸 한 상품의 입력을 정해진 칸만 골라 글자로 정리한다(모르는 칸은 버림).
 * 잘못된 모양이면 null.
 */
function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = {};
  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    let value = raw[field] ?? '';
    if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
    if (typeof value !== 'string') return null;
    value = value.trim();
    if (value.length > max) return null;
    item[field] = value;
  }
  const unit = String(raw.unit ?? '').toLowerCase();
  if (!Object.hasOwn(UNITS, unit)) return null;
  item.unit = unit;
  const promo = raw.promo ? String(raw.promo) : 'none';
  if (!Object.hasOwn(PROMOS, promo)) return null;
  item.promo = promo;
  item.couponUnit = raw.couponUnit === 'percent' ? 'percent' : 'won';
  return item;
}

/** DB 행 → 화면에 주는 모양 */
function toEntry(row) {
  return {
    id: String(row.id),
    createdAt: row.created_at,
    a: row.item_a,
    b: row.item_b,
    c: row.item_c ?? null,
    includePoints: row.include_points,
    winner: row.winner,
    savingPct: Number(row.saving_pct),
  };
}

export function historyRouter({ supabase }) {
  const router = Router();
  router.use(requireAuth(supabase));

  // ── 내 기록 목록: 최신순 50개씩. ?before=<id> 로 다음 쪽 ──
  router.get('/', async (req, res, next) => {
    try {
      const before = typeof req.query.before === 'string' ? req.query.before : '';
      if (before && !ID_PATTERN.test(before)) return res.status(400).json({ error: '요청 형식이 올바르지 않아요.' });

      let query = supabase.user(req.accessToken)
        .from('comparisons')
        .select(COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(PAGE_SIZE + 1);
      if (before) query = query.lt('id', before);

      const { data, error } = await query;
      if (error) throw new Error(`기록 조회 실패: ${error.code}`);
      const rows = data ?? [];
      return res.json({ items: rows.slice(0, PAGE_SIZE).map(toEntry), more: rows.length > PAGE_SIZE });
    } catch (error) {
      return next(error);
    }
  });

  // ── 기록 저장: 결과는 서버가 다시 계산한 값만 쓴다(보낸 winner 등은 무시) ──
  router.post('/', async (req, res, next) => {
    try {
      const a = cleanItem(req.body?.a);
      const b = cleanItem(req.body?.b);
      if (!a || !b) return res.status(400).json({ error: BAD_INPUT });
      // 상품 C는 선택: 없거나 null이면 2개 비교
      const rawC = req.body?.c;
      const c = rawC === undefined || rawC === null ? null : cleanItem(rawC);
      if (rawC !== undefined && rawC !== null && !c) return res.status(400).json({ error: BAD_INPUT });
      const includePoints = req.body?.includePoints === true;

      let result;
      try {
        result = compareAll(c ? { A: a, B: b, C: c } : { A: a, B: b }, { includePoints });
      } catch (error) {
        if (error instanceof CompareError) return res.status(400).json({ error: error.message });
        throw error;
      }

      const db = supabase.user(req.accessToken);
      const inserted = await db.from('comparisons').insert({
        item_a: a,
        item_b: b,
        item_c: c,
        include_points: includePoints,
        winner: result.winner,
        saving_pct: Number(result.savingPct.toFixed(4)),
      }).select(COLUMNS).single();
      if (inserted.error) throw new Error(`기록 저장 실패: ${inserted.error.code}`);

      // 100개 넘은 오래된 기록 정리(실패해도 저장은 성공으로 본다 — 다음 저장 때 다시 정리됨)
      const old = await db.from('comparisons')
        .select('id')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(KEEP_PER_USER, KEEP_PER_USER + 999);
      if (old.error) {
        console.error(`[기록] 오래된 기록 조회 실패: ${old.error.code}`);
      } else if (old.data?.length) {
        const removed = await db.from('comparisons').delete().in('id', old.data.map((row) => row.id));
        if (removed.error) console.error(`[기록] 오래된 기록 삭제 실패: ${removed.error.code}`);
      }

      return res.status(201).json(toEntry(inserted.data));
    } catch (error) {
      return next(error);
    }
  });

  // ── 기록 삭제: 남의 기록·없는 기록은 RLS 때문에 0건 → 404 ──
  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!ID_PATTERN.test(id)) return res.status(404).json({ error: '기록을 찾을 수 없어요.' });

      const { data, error } = await supabase.user(req.accessToken)
        .from('comparisons').delete().eq('id', id).select('id');
      if (error) throw new Error(`기록 삭제 실패: ${error.code}`);
      if (!data?.length) return res.status(404).json({ error: '기록을 찾을 수 없어요.' });
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
