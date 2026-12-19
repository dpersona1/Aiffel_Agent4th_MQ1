// 가성비냥 — 비교 계산 (브라우저·서버 공용, 순수 함수)
// 규칙: docs/2_TECH_SPEC.md §7

export const UNITS = Object.freeze({
  g: { kind: 'weight', factor: 1, scale: 100, label: '100g', text: 'g' },
  kg: { kind: 'weight', factor: 1000, scale: 100, label: '100g', text: 'kg' },
  ml: { kind: 'volume', factor: 1, scale: 100, label: '100mL', text: 'mL' },
  l: { kind: 'volume', factor: 1000, scale: 100, label: '100mL', text: 'L' },
  ea: { kind: 'count', factor: 1, scale: 1, label: '1개', text: '개' },
});

// 행사: 판매가 = 개당 가격 × pay, 총 용량 = 개당 용량 × get
export const PROMOS = Object.freeze({
  none: { pay: 1, get: 1, text: '' },
  '1+1': { pay: 1, get: 2, text: '1+1' },
  '2+1': { pay: 2, get: 3, text: '2+1' },
});

export const LIMITS = Object.freeze({ max: 1e9, maxPack: 1000 });

const NUMBER_PATTERN = /^(?:\d+(?:\.\d+)?|\.\d+|\d{1,3}(?:,\d{3})+(?:\.\d+)?)$/;

/** 입력 오류. field는 문제가 있는 칸 이름(예: 'price', 'coupon'), side는 'A'/'B'. */
export class CompareError extends Error {
  constructor(message, side = null, field = null) {
    super(message);
    this.name = 'CompareError';
    this.side = side;
    this.field = field;
  }
}

/**
 * 숫자 읽기. 쉼표(12,000)를 허용한다. 빈 칸이면 undefined, 잘못된 값이면 null.
 * @param {string|number|null|undefined} raw
 */
export function parseNumber(raw) {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null;
  const text = String(raw).trim();
  if (text === '') return undefined;
  if (!NUMBER_PATTERN.test(text)) return null;
  const n = Number(text.replaceAll(',', ''));
  return Number.isFinite(n) ? n : null;
}

function required(raw, side, field, { integer = false, min, max, message }) {
  const n = parseNumber(raw);
  if (n === undefined || n === null || n < min || n > max || (integer && !Number.isInteger(n))) {
    throw new CompareError(message, side, field);
  }
  return n;
}

function optional(raw, side, field, { integer = false, max, message }) {
  const n = parseNumber(raw);
  if (n === undefined) return 0;
  if (n === null || n < 0 || n > max || (integer && !Number.isInteger(n))) {
    throw new CompareError(message, side, field);
  }
  return n;
}

/**
 * 한 상품의 입력을 검사하고 결제 금액·총 용량을 계산한다.
 * @param {object} input {name, price, qty, unit, pack, promo, coupon, couponUnit, shipping, points}
 * @param {'A'|'B'} side
 * @param {boolean} includePoints
 */
export function evaluateItem(input = {}, side = 'A', includePoints = false) {
  const p = `상품 ${side}의`;
  const unitKey = String(input.unit ?? '').toLowerCase();
  const unit = UNITS[unitKey];
  if (!unit) throw new CompareError(`${p} 단위를 골라 주세요.`, side, 'unit');

  const price = required(input.price, side, 'price', {
    integer: true, min: 1, max: LIMITS.max,
    message: `${p} 판매가를 1원~10억 원 사이 정수로 입력해 주세요.`,
  });
  const qty = required(input.qty, side, 'qty', {
    min: Number.MIN_VALUE, max: LIMITS.max,
    message: `${p} 용량을 0보다 큰 숫자로 입력해 주세요.`,
  });
  if (unitKey === 'ea' && !Number.isInteger(qty)) {
    throw new CompareError(`${p} 개수는 정수로 입력해 주세요.`, side, 'qty');
  }
  const pack = parseNumber(input.pack) === undefined ? 1 : required(input.pack, side, 'pack', {
    integer: true, min: 1, max: LIMITS.maxPack,
    message: `${p} 묶음 개수는 1~1,000 사이 정수로 입력해 주세요.`,
  });

  const promoKey = input.promo ? String(input.promo) : 'none';
  const promo = PROMOS[promoKey];
  if (!promo) throw new CompareError(`${p} 행사를 다시 골라 주세요.`, side, 'promo');

  const salePrice = price * promo.pay;
  const totalQty = qty * pack * promo.get;
  if (salePrice > LIMITS.max || totalQty > LIMITS.max * LIMITS.maxPack) {
    throw new CompareError(`${p} 숫자가 너무 커요.`, side, 'price');
  }

  const couponUnit = input.couponUnit === 'percent' ? 'percent' : 'won';
  let discount;
  if (couponUnit === 'percent') {
    const pct = optional(input.coupon, side, 'coupon', {
      max: 100, message: `${p} 쿠폰 할인율은 0~100% 사이로 입력해 주세요.`,
    });
    discount = Math.round((salePrice * pct) / 100);
  } else {
    discount = optional(input.coupon, side, 'coupon', {
      integer: true, max: LIMITS.max, message: `${p} 쿠폰 할인은 원 단위 정수로 입력해 주세요.`,
    });
    if (discount > salePrice) {
      throw new CompareError(`${p} 쿠폰 할인은 판매가보다 클 수 없어요.`, side, 'coupon');
    }
  }
  const shipping = optional(input.shipping, side, 'shipping', {
    integer: true, max: LIMITS.max, message: `${p} 배송비는 원 단위 정수로 입력해 주세요.`,
  });
  const points = optional(input.points, side, 'points', {
    integer: true, max: LIMITS.max, message: `${p} 적립금은 원 단위 정수로 입력해 주세요.`,
  });

  const payable = salePrice - discount + shipping;
  if (points > payable) {
    throw new CompareError(`${p} 적립금은 결제 금액보다 클 수 없어요.`, side, 'points');
  }
  const comparePrice = includePoints ? payable - points : payable;
  const baseQty = totalQty * unit.factor; // g, mL, 개
  const unitPrice = (comparePrice / baseQty) * unit.scale;

  return {
    side, unit: unitKey, kind: unit.kind, label: unit.label,
    price, qty, pack, promo: promoKey, salePrice, totalQty, baseQty,
    discount, shipping, points, payable, comparePrice, unitPrice,
  };
}

/**
 * 두 상품을 비교한다.
 * @returns {{winner:'A'|'B'|'tie', savingPct:number, diff:number, label:string, a:object, b:object}}
 */
export function compareItems(inputA, inputB, { includePoints = false } = {}) {
  const a = evaluateItem(inputA, 'A', includePoints);
  const b = evaluateItem(inputB, 'B', includePoints);
  if (a.kind !== b.kind) {
    throw new CompareError('무게는 무게끼리, 부피는 부피끼리, 개수는 개수끼리 비교해 주세요.', 'B', 'unit');
  }
  const max = Math.max(a.unitPrice, b.unitPrice);
  const diff = Math.abs(a.unitPrice - b.unitPrice);
  const tie = max === 0 || diff / max <= 1e-12;
  return {
    winner: tie ? 'tie' : a.unitPrice < b.unitPrice ? 'A' : 'B',
    savingPct: tie ? 0 : (diff / max) * 100,
    diff: tie ? 0 : diff,
    label: a.label,
    includePoints: Boolean(includePoints),
    a,
    b,
  };
}

/**
 * 2개 또는 3개(C는 선택)를 비교한다. inputs = {A, B, C?}
 * 가장 낮은 단위 가격이 winner, 가장 낮은 값이 둘 이상이면 'tie'.
 * savings[상품] = 가장 싼 상품이 그 상품보다 몇 % 싼지. savingPct·diff = 2등과의 차이(2개면 compareItems와 같음).
 * @returns {{winner:'A'|'B'|'C'|'tie', cheapest:string[], sides:string[], savingPct:number, diff:number,
 *   savings:object, label:string, includePoints:boolean, items:object, a:object, b:object, c:object|null}}
 */
export function compareAll(inputs = {}, { includePoints = false } = {}) {
  const sides = inputs.C ? ['A', 'B', 'C'] : ['A', 'B'];
  const items = {};
  for (const side of sides) items[side] = evaluateItem(inputs[side], side, includePoints);
  for (const side of sides.slice(1)) {
    if (items[side].kind !== items.A.kind) {
      throw new CompareError('무게는 무게끼리, 부피는 부피끼리, 개수는 개수끼리 비교해 주세요.', side, 'unit');
    }
  }
  const same = (x, y) => {
    const max = Math.max(x, y);
    return max === 0 || Math.abs(x - y) / max <= 1e-12;
  };
  const low = Math.min(...sides.map((s) => items[s].unitPrice));
  const cheapest = sides.filter((s) => same(items[s].unitPrice, low));
  const others = sides.filter((s) => !cheapest.includes(s));
  const savings = {};
  for (const s of others) savings[s] = ((items[s].unitPrice - low) / items[s].unitPrice) * 100;
  const runnerUp = others.length ? Math.min(...others.map((s) => items[s].unitPrice)) : low;
  const tie = cheapest.length > 1;
  return {
    winner: tie ? 'tie' : cheapest[0],
    cheapest,
    sides,
    savingPct: tie || !others.length ? 0 : ((runnerUp - low) / runnerUp) * 100,
    diff: tie ? 0 : runnerUp - low,
    savings,
    label: items.A.label,
    includePoints: Boolean(includePoints),
    items,
    a: items.A,
    b: items.B,
    c: items.C ?? null,
  };
}

// ── 화면·복사 글에 쓰는 숫자 모양 ──
export function formatNumber(n) {
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
}
export function formatWon(n) {
  if (n === 0) return '0원';
  if (n < 0.01) return '0.01원 미만';
  return `${formatNumber(n)}원`;
}
export function formatPercent(n) {
  if (n > 0 && n < 0.1) return '0.1% 미만';
  return `${n.toFixed(1).replace(/\.0$/, '')}%`;
}
