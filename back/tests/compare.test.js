import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareItems, compareAll, evaluateItem, parseNumber, CompareError, formatPercent, formatWon,
} from '../../shared/compare.js';

const item = (over = {}) => ({ price: 1000, qty: 100, unit: 'g', ...over });
const close = (actual, expected, msg) => assert.ok(Math.abs(actual - expected) < 1e-9, `${msg ?? ''} ${actual} ≠ ${expected}`);
const fails = (fn, field, side) => assert.throws(fn, (e) => {
  assert.ok(e instanceof CompareError, `CompareError여야 함: ${e}`);
  if (field) assert.equal(e.field, field);
  if (side) assert.equal(e.side, side);
  assert.ok(e.message.length > 0);
  return true;
});

test('필수: 12,000원/3kg vs 19,000원/5kg → B가 5% 저렴, 100g당 400원/380원', () => {
  const r = compareItems({ price: '12,000', qty: '3', unit: 'kg' }, { price: '19,000', qty: '5', unit: 'kg' });
  assert.equal(r.winner, 'B');
  close(r.a.unitPrice, 400);
  close(r.b.unitPrice, 380);
  close(r.savingPct, 5);
  close(r.diff, 20);
  assert.equal(r.label, '100g');
  assert.equal(formatPercent(r.savingPct), '5%');
});

test('g↔kg 환산: 1kg 5,000원 = 1000g 5,000원 → 동률', () => {
  const r = compareItems({ price: 5000, qty: 1, unit: 'kg' }, { price: 5000, qty: 1000, unit: 'g' });
  assert.equal(r.winner, 'tie');
  assert.equal(r.savingPct, 0);
});

test('mL↔L 환산: 1.5L 3,000원 vs 500mL 1,200원 → A 100mL당 200원, B 240원', () => {
  const r = compareItems({ price: 3000, qty: 1.5, unit: 'l' }, { price: 1200, qty: 500, unit: 'ml' });
  assert.equal(r.winner, 'A');
  close(r.a.unitPrice, 200);
  close(r.b.unitPrice, 240);
  close(r.savingPct, (40 / 240) * 100);
  assert.equal(r.label, '100mL');
});

test('개수: 10개 4,500원 vs 12개 5,000원 → 1개당 450원 vs 416.67원', () => {
  const r = compareItems({ price: 4500, qty: 10, unit: 'ea' }, { price: 5000, qty: 12, unit: 'ea' });
  assert.equal(r.winner, 'B');
  close(r.a.unitPrice, 450);
  close(r.b.unitPrice, 5000 / 12);
  assert.equal(r.label, '1개');
});

test('동률: 같은 단위 가격이면 tie, 절약률 0', () => {
  const r = compareItems(item({ price: 2000, qty: 200 }), item({ price: 1000, qty: 100 }));
  assert.equal(r.winner, 'tie');
  assert.equal(r.diff, 0);
});

test('빈 입력 → 해당 칸 오류', () => {
  fails(() => compareItems({ price: '', qty: '1', unit: 'g' }, item()), 'price', 'A');
  fails(() => compareItems(item(), { price: '1000', qty: '', unit: 'g' }), 'qty', 'B');
  fails(() => compareItems(item(), { price: '1000', qty: '1' }), 'unit', 'B');
});

test('0·음수·글자·소수 가격 → 오류', () => {
  fails(() => compareItems(item({ price: 0 }), item()), 'price');
  fails(() => compareItems(item({ price: '-100' }), item()), 'price');
  fails(() => compareItems(item({ price: -100 }), item()), 'price');
  fails(() => compareItems(item({ price: 'abc' }), item()), 'price');
  fails(() => compareItems(item({ price: '100.5' }), item()), 'price');
  fails(() => compareItems(item({ qty: 0 }), item()), 'qty');
  fails(() => compareItems(item({ qty: '-1' }), item()), 'qty');
  fails(() => compareItems(item({ price: 1e9 + 1 }), item()), 'price');
});

test('개수 단위는 정수만', () => {
  fails(() => compareItems(item({ unit: 'ea', qty: 1.5 }), item({ unit: 'ea', qty: 2 })), 'qty', 'A');
});

test('단위 종류 불일치(무게 vs 부피, 부피 vs 개수) → 오류', () => {
  fails(() => compareItems(item({ unit: 'kg' }), item({ unit: 'ml' })), 'unit');
  fails(() => compareItems(item({ unit: 'l' }), item({ unit: 'ea' })), 'unit');
});

test('쉼표 숫자 읽기', () => {
  assert.equal(parseNumber('12,000'), 12000);
  assert.equal(parseNumber('1,234,567.5'), 1234567.5);
  assert.equal(parseNumber(''), undefined);
  assert.equal(parseNumber('12,00'), null);
  assert.equal(parseNumber('1e5'), null);
});

test('무료(0원) 결제: 쿠폰 100%에 배송비 0 → 단위 가격 0, A가 100% 저렴', () => {
  const r = compareItems(item({ coupon: 100, couponUnit: 'percent' }), item());
  assert.equal(r.a.payable, 0);
  assert.equal(r.winner, 'A');
  close(r.savingPct, 100);
  const both = compareItems(item({ coupon: 1000 }), item({ coupon: 1000 }));
  assert.equal(both.winner, 'tie');
});

test('쿠폰: 원·%(반올림), 100% 초과·판매가 초과는 오류', () => {
  assert.equal(evaluateItem(item({ price: 12345, coupon: 10, couponUnit: 'percent' })).discount, 1235);
  assert.equal(evaluateItem(item({ price: 5000, coupon: '1,000' })).payable, 4000);
  fails(() => evaluateItem(item({ coupon: 101, couponUnit: 'percent' })), 'coupon');
  fails(() => evaluateItem(item({ price: 1000, coupon: 1001 })), 'coupon');
  fails(() => evaluateItem(item({ coupon: '10.5' })), 'coupon');
});

test('배송비: 0원/유료가 결제 금액에 반영', () => {
  assert.equal(evaluateItem(item({ price: 10000, shipping: 0 })).payable, 10000);
  assert.equal(evaluateItem(item({ price: 10000, shipping: '3,000' })).payable, 13000);
  // 12,000원 + 배송비 3,000 / 3kg = 500원 vs 19,000원/5kg = 380원
  const r = compareItems({ price: 12000, qty: 3, unit: 'kg', shipping: 3000 }, { price: 19000, qty: 5, unit: 'kg' });
  close(r.a.unitPrice, 500);
  close(r.savingPct, 24);
});

test('적립: 미포함이면 결제 금액, 포함이면 결제 금액 − 적립금으로 비교', () => {
  const a = { price: 10000, qty: 1, unit: 'kg', points: 2000 };
  const b = { price: 9000, qty: 1, unit: 'kg' };
  const off = compareItems(a, b, { includePoints: false });
  assert.equal(off.winner, 'B');
  assert.equal(off.a.comparePrice, 10000);
  const on = compareItems(a, b, { includePoints: true });
  assert.equal(on.winner, 'A');
  assert.equal(on.a.payable, 10000);
  assert.equal(on.a.comparePrice, 8000);
  close(on.savingPct, (100 / 900) * 100);
  fails(() => evaluateItem({ price: 1000, qty: 1, unit: 'g', points: 1001 }), 'points');
});

test('묶음: 1L × 6개 9,000원 = 6L → 100mL당 150원', () => {
  const r = evaluateItem({ price: 9000, qty: 1, unit: 'l', pack: 6 });
  assert.equal(r.totalQty, 6);
  close(r.unitPrice, 150);
  fails(() => evaluateItem(item({ pack: 0 })), 'pack');
  fails(() => evaluateItem(item({ pack: 1.5 })), 'pack');
  assert.equal(evaluateItem(item({ pack: '' })).pack, 1);
});

test('행사 1+1: 가격 ×1, 용량 ×2', () => {
  const r = evaluateItem({ price: 3000, qty: 500, unit: 'ml', promo: '1+1' });
  assert.equal(r.salePrice, 3000);
  assert.equal(r.totalQty, 1000);
  close(r.unitPrice, 300);
});

test('행사 2+1: 가격 ×2, 용량 ×3 (쿠폰 %는 행사 가격 기준)', () => {
  const r = evaluateItem({ price: 1500, qty: 200, unit: 'g', promo: '2+1', coupon: 10, couponUnit: 'percent' });
  assert.equal(r.salePrice, 3000);
  assert.equal(r.totalQty, 600);
  assert.equal(r.discount, 300);
  assert.equal(r.payable, 2700);
  close(r.unitPrice, 450);
  fails(() => evaluateItem(item({ promo: '3+1' })), 'promo');
});

test('행사 2+1 묶음 vs 단품: 1,500원(200g×2) 2+1 vs 1,200원 400g', () => {
  const r = compareItems(
    { price: 1500, qty: 200, unit: 'g', pack: 2, promo: '2+1' }, // 3,000원 / 1,200g = 250원
    { price: 1200, qty: 400, unit: 'g' }, // 300원
  );
  assert.equal(r.winner, 'A');
  close(r.a.unitPrice, 250);
  close(r.savingPct, (50 / 300) * 100);
});

test('표시 형식', () => {
  assert.equal(formatWon(380), '380원');
  assert.equal(formatWon(416.6666), '416.67원');
  assert.equal(formatWon(0), '0원');
  assert.equal(formatPercent(0.05), '0.1% 미만');
  assert.equal(formatPercent(16.666), '16.7%');
});

// ── 상품 C(선택) ──
test('C 없으면 compareAll = compareItems (예시 12,000원/3kg vs 19,000원/5kg)', () => {
  const A = { price: '12,000', qty: '3', unit: 'kg' };
  const B = { price: '19,000', qty: '5', unit: 'kg' };
  const r = compareAll({ A, B });
  const old = compareItems(A, B);
  assert.deepEqual(r.sides, ['A', 'B']);
  assert.equal(r.winner, old.winner);
  close(r.savingPct, old.savingPct);
  close(r.diff, old.diff);
  assert.equal(r.c, null);
});

test('C가 가장 쌈: 400·380·300원/100g → C, A보다 25%, B보다 약 21.05%, 2등(B)과 차이', () => {
  const r = compareAll({
    A: { price: '12,000', qty: '3', unit: 'kg' },
    B: { price: '19,000', qty: '5', unit: 'kg' },
    C: { price: '30,000', qty: '10', unit: 'kg' },
  });
  assert.equal(r.winner, 'C');
  assert.deepEqual(r.cheapest, ['C']);
  close(r.savings.A, 25);
  close(r.savings.B, (80 / 380) * 100);
  close(r.savingPct, (80 / 380) * 100);
  close(r.diff, 80);
  assert.equal(r.savings.C, undefined);
});

test('가장 싼 값이 둘(A=C) → tie, 나머지(B)와의 차이는 남김', () => {
  const r = compareAll({ A: item(), B: item({ price: 2000 }), C: item({ qty: 0.1, unit: 'kg' }) });
  assert.equal(r.winner, 'tie');
  assert.deepEqual(r.cheapest, ['A', 'C']);
  close(r.savings.B, 50);
  assert.equal(r.savingPct, 0);
});

test('세 상품 모두 같음 → tie, savings 비어 있음', () => {
  const r = compareAll({ A: item(), B: item(), C: item() });
  assert.equal(r.winner, 'tie');
  assert.deepEqual(r.cheapest, ['A', 'B', 'C']);
  assert.deepEqual(r.savings, {});
});

test('C 단위 종류가 다르면 C 칸 오류, C 입력 오류도 C로 표시', () => {
  fails(() => compareAll({ A: item(), B: item(), C: item({ unit: 'ml' }) }), 'unit', 'C');
  fails(() => compareAll({ A: item(), B: item(), C: item({ price: '' }) }), 'price', 'C');
});
