import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractCandidates } from '../../shared/ocr-extract.js';

test('쇼핑몰 화면: 정가·판매가·배송비 중 판매가가 먼저, "8.3kg, 4개" → 8.3kg × 4', () => {
  const text = [
    '김명철 미야옹철 수의사 고양이모래 벤토나이트 카사바 카사벤토 마스터 8.3kg, 4개',
    '183,600원',
    '광고+ 38% 113,600원 3,000원 가격비교',
    '중량 : 8.3kg',
  ].join('\n');
  const r = extractCandidates(text);
  assert.equal(r.price[0], 113600);
  assert.ok(r.price.includes(183600));
  assert.ok(!r.price.includes(3000) || r.price.indexOf(3000) > 1);
  assert.deepEqual(r.qty[0], { v: 8.3, unit: 'kg' });
  assert.equal(r.pack[0], 4);
});

test('배송비·쿠폰·적립·단위가격 줄은 판매가 후보에서 뺀다', () => {
  const r = extractCandidates('서울우유 1L x 6\n12,900원\n배송비 3,000원\n쿠폰 1,000원 할인\n100ml당 215원\n적립 129원');
  assert.deepEqual(r.price, [12900]);
  assert.deepEqual(r.qty[0], { v: 1, unit: 'l' });
  assert.equal(r.pack[0], 6);
});

test('마트 가격표: OCR 오타(O→0, 띄어진 쉼표)도 읽는다', () => {
  const r = extractCandidates('햇반 210g\n9, 98O원');
  assert.deepEqual(r.price, [9980]);
  assert.deepEqual(r.qty[0], { v: 210, unit: 'g' });
});

test('아무것도 없으면 빈 후보', () => {
  assert.deepEqual(extractCandidates('안녕하세요'), { price: [], qty: [], pack: [] });
  assert.deepEqual(extractCandidates(''), { price: [], qty: [], pack: [] });
});

test('실제 OCR 결과(원→8/2, kg→69, 쉼표→점 오인식)에서도 113,600원 · 8.3kg · 4개', () => {
  const text = '김명철 미야옹철 수의사 고양이모래 벤토나이트 카사바 카사벤토 마스터 8.369, 4개\n183.6008\n1+ 38% 113,600 30002 가격비교\n= 가격 22 2026.12.18. =\nHE : 카사바 . 중량 : 8.369 모래기능 : 탈취효과, 먼지날림방지\n※4.85(1.7만) - 018,000 ㆍ찜 207 ㆍ등록일 2025.02.';
  const r = extractCandidates(text);
  assert.equal(r.price[0], 113600);
  assert.ok(r.price.includes(183600));
  assert.deepEqual(r.qty[0], { v: 8.3, unit: 'kg' });
  assert.equal(r.pack[0], 4);
});

test('제목 줄의 "8.3&9, 4개"(kg 오인식)가 점 빠진 "83kg"보다 먼저', () => {
  const r = extractCandidates('카사벤토 마스터 8.3&9, 4개\n21+ 38% 113,600 3 030008 가격비교\n원료 :카사바 E2:83kg 모래기능');
  assert.deepEqual(r.qty[0], { v: 8.3, unit: 'kg' });
  assert.equal(r.price[0], 113600);
});

test('kg 오인식 여러 모양: 8.3\\9 · 8.369 · 8.3&9 · 8.3k9 → 8.3kg', () => {
  for (const s of ['8.3\\9, 4개', '8.369, 4개', '8.3&9, 4개', '8.3k9, 4개']) {
    assert.deepEqual(extractCandidates(s).qty[0], { v: 8.3, unit: 'kg' }, s);
  }
});

test('모니터를 찍은 휴대폰 사진(실제 OCR 결과): 8,900원 · 9kg · 1개, "3,000원 포함"은 제외', () => {
  const text = 'CRUD 듀얼퍼펙트 고양이 모래 카사바 969 1개            컴\n*482 .11건리뷰                                a\n최저 8,900원 10008 sw                          3\n9 a            최저가 사러가기 >\nBODO &3.0008 포함                             is\n최저 8,900원 3,000원 포함';
  const r = extractCandidates(text);
  assert.deepEqual(r.price, [8900]);
  assert.deepEqual(r.qty[0], { v: 9, unit: 'kg' });
  assert.equal(r.pack[0], 1);
});
