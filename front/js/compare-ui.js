// 비교 화면: 상품 카드, 입력 도우미, 결과 표시, 바꾸기·복사
import {
  compareAll, CompareError, UNITS, PROMOS, parseNumber, formatNumber, formatWon, formatPercent,
} from '/shared/compare.js';
import { loadPrefs, savePrefs } from './prefs.js';
import { initPhotos, clearPhotos, swapPhotos, removePhoto } from './photo.js';
import { showToast } from './toast.js';

const $ = (id) => document.getElementById(id);
const ALL_SIDES = ['A', 'B', 'C'];
let hasC = false; // "+ 상품 C 추가"로 C 카드를 열었는지
const activeSides = () => (hasC ? ALL_SIDES : ['A', 'B']);
const TEXT_FIELDS = ['name', 'price', 'qty', 'pack', 'coupon', 'shipping', 'points'];
const SELECT_FIELDS = ['unit', 'couponUnit'];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let lastResult = null;
let onCompared = null; // "비교하기"로 결과가 나왔을 때(자동 저장) — app.js가 넘겨 준다

// ── 카드 만들기: 틀(template)의 @ 자리를 A/B로 바꿔 붙인다 (정적 마크업이라 안전) ──
function buildCards() {
  const source = $('cardTemplate').innerHTML;
  for (const side of ALL_SIDES) {
    const tpl = document.createElement('template');
    tpl.innerHTML = source.replaceAll('@', side);
    $('cards').append(tpl.content);
  }
  $('priceB').placeholder = '예) 19,000';
  $('qtyB').placeholder = '예) 5';
  $('priceC').placeholder = '예) 30,000';
  $('qtyC').placeholder = '예) 10';
  // C 카드: 처음엔 숨김, 제목 옆에 "× 빼기"
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove-c';
  remove.id = 'removeC';
  const word = document.createElement('span');
  word.className = 'remove-word';
  word.textContent = ' 빼기';
  remove.append('×', word);
  remove.setAttribute('aria-label', '상품 C 빼기');
  $('cardC').querySelector('.card-title').append(remove);
  $('cardC').hidden = true;
}

/** 상품 C 카드 열기/닫기. 닫으면 C 입력은 비운다. */
function setC(on, { focus = false } = {}) {
  hasC = on;
  $('cardC').hidden = !on;
  $('cards').classList.toggle('has-c', on);
  $('addC').hidden = on;
  if (!on) {
    writeSide('C', { unit: $('unitA').value });
    $('optionsC').open = false;
    updateSummary('C');
    removePhoto('C');
  } else if (!$('priceC').value) {
    $('unitC').value = $('unitA').value; // 보통 같은 단위끼리 비교하니 A 단위로 맞춰 둔다
  }
  clearErrors();
  hideResult();
  if (focus) (on ? $('priceC') : $('addC')).focus();
}

// ── 값 읽기·쓰기 ──
function promoInput(side, value) {
  return document.querySelector(`input[name="promo${side}"][value="${value}"]`);
}
function readSide(side) {
  const data = {};
  for (const f of TEXT_FIELDS) data[f] = $(f + side).value.trim();
  for (const f of SELECT_FIELDS) data[f] = $(f + side).value;
  data.promo = document.querySelector(`input[name="promo${side}"]:checked`)?.value || 'none';
  return data;
}
// 긴 숫자(예: 1,000,000,000)는 글자를 줄여 좁은 칸에서도 잘리지 않게
function fitText(input) {
  input.classList.toggle('long', input.value.length > 9);
}
function writeSide(side, data) {
  for (const f of TEXT_FIELDS) {
    $(f + side).value = data[f] ?? '';
    fitText($(f + side));
  }
  if (data.unit) $(`unit${side}`).value = data.unit;
  $(`couponUnit${side}`).value = data.couponUnit || 'won';
  (promoInput(side, data.promo) || promoInput(side, 'none')).checked = true;
}

// ── 숫자 칸: 쉼표 자동(12000 → 12,000), 글자 걸러내기, 커서 위치 유지 ──
function tidyNumber(input, { decimal, commas }) {
  const before = input.value;
  const caret = input.selectionStart ?? before.length;
  const keep = decimal ? /[\d.]/ : /\d/;
  const countBefore = [...before.slice(0, caret)].filter((ch) => keep.test(ch)).length;

  let cleaned = [...before].filter((ch) => keep.test(ch)).join('');
  if (decimal) {
    const [head, ...rest] = cleaned.split('.');
    cleaned = rest.length ? `${head}.${rest.join('')}` : head;
  }
  let [intPart, decPart] = cleaned.split('.');
  intPart = intPart.replace(/^0+(?=\d)/, '');
  if (commas) intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const after = decPart === undefined ? intPart : `${intPart}.${decPart}`;
  if (after === before) return;

  input.value = after;
  let pos = 0;
  for (let seen = 0; pos < after.length && seen < countBefore; pos += 1) {
    if (keep.test(after[pos])) seen += 1;
  }
  if (document.activeElement === input) input.setSelectionRange(pos, pos);
}
function numberRule(input) {
  const field = input.id.slice(0, -1);
  if (field === 'price' || field === 'shipping' || field === 'points') return { decimal: false, commas: true };
  if (field === 'qty') return { decimal: true, commas: true };
  if (field === 'pack') return { decimal: false, commas: false };
  if (field === 'coupon') {
    const percent = $(`couponUnit${input.id.slice(-1)}`).value === 'percent';
    return { decimal: percent, commas: !percent };
  }
  return null;
}

// ── 접힌 "혜택·옵션"의 한 줄 요약 ──
function wonText(raw) {
  const n = parseNumber(raw);
  return typeof n === 'number' ? `${formatNumber(n)}원` : raw;
}
function updateSummary(side) {
  const d = readSide(side);
  const parts = [];
  if (d.name) parts.push(d.name);
  const pack = parseNumber(d.pack);
  if (typeof pack === 'number' && pack > 1) parts.push(`×${formatNumber(pack)}개`);
  if (d.promo !== 'none') parts.push(PROMOS[d.promo]?.text || d.promo);
  if (d.coupon && parseNumber(d.coupon) !== 0) parts.push(`쿠폰 ${d.couponUnit === 'percent' ? `${d.coupon}%` : wonText(d.coupon)}`);
  if (d.shipping && parseNumber(d.shipping) !== 0) parts.push(`배송비 ${wonText(d.shipping)}`);
  if (d.points && parseNumber(d.points) !== 0) parts.push(`적립 ${wonText(d.points)}`);
  $(`optionsSummary${side}`).textContent = parts.join(' · ');
}

// ── 오류 표시: 그 칸에 빨간 테두리 + 아래 한 줄 ──
function clearErrors() {
  $('compareError').hidden = true;
  document.querySelectorAll('#cards .invalid').forEach((el) => el.classList.remove('invalid'));
}
function showError(error) {
  const message = error instanceof CompareError ? error.message : '계산하지 못했어요. 입력을 다시 확인해 주세요.';
  $('compareError').textContent = message;
  $('compareError').hidden = false;
  if (!(error instanceof CompareError) || !error.side) return;
  const target = error.field === 'promo'
    ? document.querySelector(`input[name="promo${error.side}"]:checked`)
    : $(error.field + error.side);
  if (!target) return;
  const details = target.closest('details');
  if (details && !details.open) details.open = true;
  target.closest('.input-wrap')?.classList.add('invalid');
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
}

// ── 결과 ──
function hideResult() {
  lastResult = null;
  $('result').hidden = true;
  for (const side of ALL_SIDES) {
    $(`card${side}`).classList.remove('winner');
    $(`badge${side}`).textContent = '';
  }
}

function qtyText(item) {
  return `${formatNumber(item.totalQty)}${UNITS[item.unit].text}`;
}

// 결과 문장의 주어: 이름을 넣었으면 "쿠팡우유A가", 아니면 "상품 A가"
function subjectOf(side, names) {
  const name = (names?.[side] || '').trim();
  if (!name) return `상품 ${side}가`;
  const last = name.charCodeAt(name.length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  return `${name}${hangul && (last - 0xac00) % 28 !== 0 ? '이' : '가'}`;
}

// "상품 A" 또는 넣은 이름
function nameOf(side, names) {
  return (names?.[side] || '').trim() || `상품 ${side}`;
}
// 받침에 따라 이/가, 와/과
function josa(word, withFinal, without) {
  const last = word.charCodeAt(word.length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  return `${word}${hangul && (last - 0xac00) % 28 !== 0 ? withFinal : without}`;
}

function renderResult(r, names) {
  const tie = r.winner === 'tie';
  const three = r.sides.length === 3;
  const title = $('resultTitle');
  // 같으면 고민하는 랙돌, 한쪽이 싸면 기뻐하는 랙돌
  document.querySelector('.result-cat').src = tie ? '/img/ragdoll-thinking.webp' : '/img/ragdoll-happy.webp';
  const others = r.sides.filter((s) => !r.cheapest.includes(s));
  const vsText = others.map((s) => `${nameOf(s, names)}보다 ${formatPercent(r.savings[s])}`).join(', ');
  if (!three) {
    if (tie) {
      title.textContent = '두 상품의 단위 가격이 같아요!';
    } else {
      const strong = document.createElement('strong');
      strong.textContent = `${formatPercent(r.savingPct)} 더 저렴해요!`;
      title.replaceChildren(`${subjectOf(r.winner, names)} `, strong);
    }
    $('resultSub').textContent = tie
      ? `${r.label}당 ${formatWon(r.a.unitPrice)}으로 같아요.`
      : `${r.label}당 ${formatWon(r.diff)} 더 싸요.`;
  } else if (!tie) {
    // "C가 가장 싸요!" + "상품 A보다 25%, 상품 B보다 21.1% 더 저렴해요."
    const strong = document.createElement('strong');
    strong.textContent = '가장 싸요!';
    title.replaceChildren(`${subjectOf(r.winner, names)} `, strong);
    $('resultSub').textContent = `${vsText} 더 저렴해요.`;
  } else if (others.length) {
    const [x, y] = r.cheapest;
    title.textContent = `${josa(nameOf(x, names), '과', '와')} ${subjectOf(y, names)} 똑같이 가장 싸요!`;
    $('resultSub').textContent = `${vsText} 더 저렴해요.`;
  } else {
    title.textContent = '세 상품의 단위 가격이 같아요!';
    $('resultSub').textContent = `${r.label}당 ${formatWon(r.a.unitPrice)}으로 같아요.`;
  }

  const best = (side) => r.cheapest.includes(side) && !(tie && others.length === 0);
  const max = Math.max(...r.sides.map((s) => r.items[s].unitPrice)) || 1;
  $('rateC').hidden = !three;
  $('result').querySelector('.rates').classList.toggle('three', three);
  for (const side of r.sides) {
    const item = r.items[side];
    $(`rate${side}`).classList.toggle('best', tie ? false : r.winner === side);
    $(`unitPrice${side}`).textContent = formatWon(item.unitPrice);
    $(`unitLabel${side}`).textContent = `/ ${r.label}`;
    $(`bar${side}`).style.width = `${Math.max(2, (item.unitPrice / max) * 100)}%`;
    $(`card${side}`).classList.toggle('winner', !tie && r.winner === side);
    $(`badge${side}`).textContent = !tie && r.winner === side ? (three ? '가장 저렴' : '더 저렴') : '';
    if (tie && three && best(side)) $(`badge${side}`).textContent = '가장 저렴';
  }

  // 체감가 = 쿠폰·배송비·적립금까지 계산한, 실제로 느끼는 가격. 그 아래 어떻게 나왔는지 한 줄
  const rows = [];
  for (const side of r.sides) {
    const item = r.items[side];
    const who = names[side] ? `${side} ${names[side]}` : `상품 ${side}`;
    const parts = [];
    if (item.discount) parts.push(`쿠폰 −${formatWon(item.discount)}`);
    if (item.shipping) parts.push(`배송 +${formatWon(item.shipping)}`);
    if (item.points) parts.push(`적립금 −${formatWon(item.points)}`);
    const nb = (t) => t.replaceAll(' ', '\u00a0'); // 항목 중간에서 줄이 바뀌지 않게
    const how = parts.length ? [`판매가 ${formatWon(item.salePrice)}`, ...parts].map(nb).join(' ') : '쿠폰·적립금 없음';
    rows.push([`${who} 체감가`, `${formatWon(item.comparePrice)} · 총 ${qtyText(item)}`, how]);
  }
  const list = $('breakdown');
  list.replaceChildren();
  for (const [term, value, how] of rows) {
    const wrap = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = term;
    dd.textContent = value;
    wrap.append(dt, dd);
    if (how) {
      const note = document.createElement('dd');
      note.className = 'breakdown-how';
      note.textContent = how;
      wrap.append(note);
    }
    list.append(wrap);
  }
  $('resultNote').textContent = '쿠폰·적립금은 빼고 배송비는 더한 체감가로 비교했어요.';

  $('result').hidden = false;
  $('result').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'nearest' });
}

/** 계산해서 결과를 보여 준다. save가 true면(= 사용자가 "비교하기"를 누름) 기록 저장을 맡긴다. */
function calculate({ save = false } = {}) {
  clearErrors();
  hideResult();
  const inputs = {};
  for (const side of activeSides()) inputs[side] = readSide(side);
  let r;
  try {
    r = compareAll(inputs, { includePoints: true } /* 적립금은 쿠폰처럼 항상 뺀다(PRD §11) */);
  } catch (error) {
    showError(error);
    return false;
  }
  const names = {};
  for (const side of r.sides) names[side] = inputs[side].name;
  lastResult = { r, names };
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); // 휴대폰 자판 닫기
  renderResult(r, names);
  if (save && onCompared) onCompared({ a: inputs.A, b: inputs.B, c: inputs.C ?? null, includePoints: r.includePoints });
  return true;
}

/** 기록 하나를 비교 화면에 채우고 결과를 다시 보여 준다(다시 저장하지 않음). 사진은 저장하지 않으므로 비운다. */
export function loadComparison(entry) {
  clearPhotos();
  setC(Boolean(entry.c));
  writeSide('A', entry.a || {});
  writeSide('B', entry.b || {});
  if (entry.c) writeSide('C', entry.c);
  for (const side of ALL_SIDES) {
    $(`options${side}`).open = false;
    updateSummary(side);
  }
  calculate();
}

// ── 결과 복사 ──
export function shareText(r, names) {
  if (r.sides.length === 3) {
    const others = r.sides.filter((s) => !r.cheapest.includes(s));
    const vs = others.map((s) => `${nameOf(s, names)}보다 ${formatPercent(r.savings[s])}`).join(', ');
    if (r.winner !== 'tie') return `${subjectOf(r.winner, names)} 가장 싸요! (${vs} 저렴) — 가성비냥`;
    if (others.length) {
      const [x, y] = r.cheapest;
      return `${josa(nameOf(x, names), '과', '와')} ${subjectOf(y, names)} 똑같이 가장 싸요! (${vs} 저렴) — 가성비냥`;
    }
    return `세 상품의 ${r.label}당 가격이 ${formatWon(r.a.unitPrice)}으로 같아요! — 가성비냥`;
  }
  if (r.winner === 'tie') {
    return `두 상품의 ${r.label}당 가격이 ${formatWon(r.a.unitPrice)}으로 같아요! — 가성비냥`;
  }
  const win = r.winner === 'A' ? r.a : r.b;
  const lose = r.winner === 'A' ? r.b : r.a;
  return `${subjectOf(r.winner, names)} ${formatPercent(r.savingPct)} 더 저렴해요! `
    + `${r.label}당 ${formatWon(win.unitPrice)} vs ${formatWon(lose.unitPrice)} — 가성비냥`;
}

const toast = (text) => showToast(text);

async function copyResult() {
  if (!lastResult) return;
  const text = shareText(lastResult.r, lastResult.names);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) return toast('복사하지 못했어요. 직접 선택해 복사해 주세요.');
  }
  toast('결과를 복사했어요!');
}

// ── 도구: 바꾸기·예시·초기화 ──
function swap() {
  const hadResult = Boolean(lastResult);
  const a = readSide('A');
  const b = readSide('B');
  const openA = $('optionsA').open;
  writeSide('A', b);
  writeSide('B', a);
  $('optionsA').open = $('optionsB').open;
  $('optionsB').open = openA;
  swapPhotos();
  ['A', 'B'].forEach(updateSummary);
  clearErrors();
  hideResult();
  rememberUnits();
  if (hadResult) calculate();
  toast('A와 B를 바꿨어요.');
}

function applySavedChoices() {
  const prefs = loadPrefs();
  for (const side of ALL_SIDES) {
    const unit = prefs.units?.[side] || prefs.units?.A;
    if (unit && UNITS[unit]) $(`unit${side}`).value = unit;
  }
}

function rememberUnits() {
  savePrefs({ units: { A: $('unitA').value, B: $('unitB').value, C: $('unitC').value } });
}

function example() {
  writeSide('A', { price: '12,000', qty: '3', unit: 'kg' });
  writeSide('B', { price: '19,000', qty: '5', unit: 'kg' });
  if (hasC) writeSide('C', { price: '30,000', qty: '10', unit: 'kg' });
  ALL_SIDES.forEach(updateSummary);
  calculate();
}

function reset() {
  $('compareForm').reset();
  document.querySelectorAll('#cards input.long').forEach((el) => el.classList.remove('long'));
  applySavedChoices();
  clearPhotos();
  clearErrors();
  hideResult();
  setC(false);
  for (const side of ALL_SIDES) {
    $(`options${side}`).open = false;
    updateSummary(side);
  }
  $('priceA').focus();
}

// ── 시작 ──
export function initCompare(options = {}) {
  onCompared = options.onCompared || null;
  buildCards();
  // 사진에서 읽은 값 채우기 → 입력한 것과 똑같이 처리(input 이벤트)
  initPhotos({
    onRead(side, { price, qty, unit, pack }) {
      const set = (id, value) => {
        if (value === undefined || value === null) return;
        const el = $(id);
        el.value = String(value);
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      };
      set(`price${side}`, price);
      set(`qty${side}`, qty);
      set(`unit${side}`, unit);
      if (pack) set(`pack${side}`, pack);
    },
  });
  applySavedChoices();
  const form = $('compareForm');

  // 판매 개수 − / + 버튼 (1~999개)
  form.addEventListener('click', (event) => {
    const button = event.target.closest?.('button.step');
    if (!button) return;
    const input = $(button.dataset.target);
    const now = Number.parseInt(input.value, 10) || 1;
    input.value = String(Math.min(999, Math.max(1, now + Number(button.dataset.step))));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  form.addEventListener('input', (event) => {
    const input = event.target;
    if (input instanceof HTMLInputElement && input.type === 'text') {
      const rule = numberRule(input);
      if (rule) tidyNumber(input, rule);
      fitText(input);
      input.closest('.input-wrap')?.classList.remove('invalid');
    }
    const side = input.id?.slice(-1) || input.name?.slice(-1);
    if (ALL_SIDES.includes(side)) updateSummary(side);
    $('compareError').hidden = true;
    hideResult();
  });

  form.addEventListener('change', (event) => {
    const el = event.target;
    // 글자 칸은 input 이벤트에서 이미 처리. (비교 후 blur로 생기는 change가 결과를 지우지 않게)
    if (el instanceof HTMLInputElement && el.type === 'text') return;
    if (/^unit[ABC]$/.test(el.id)) {
      rememberUnits();
      el.closest('.input-wrap')?.classList.remove('invalid');
    }
    if (/^couponUnit[ABC]$/.test(el.id)) updateSummary(el.id.slice(-1));
    hideResult();
  });

  // Enter → 다음 칸, 마지막 칸에서 Enter → 비교하기
  form.addEventListener('keydown', (event) => {
    const input = event.target;
    if (event.key !== 'Enter' || event.isComposing || !(input instanceof HTMLInputElement) || input.type !== 'text') return;
    event.preventDefault();
    // 접힌 <details> 안의 칸은 건너뛴다(최신 크롬은 접힌 칸에도 offsetParent가 있음)
    const visible = [...form.querySelectorAll('input[type="text"]')]
      .filter((el) => el.offsetParent !== null && !el.closest('details:not([open])'));
    const next = visible[visible.indexOf(input) + 1];
    if (next) next.focus();
    else form.requestSubmit();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    calculate({ save: true });
  });

  $('swapButton').addEventListener('click', swap);
  $('exampleButton').addEventListener('click', example);
  $('resetButton').addEventListener('click', reset);
  $('copyResult').addEventListener('click', copyResult);
  $('addC').addEventListener('click', () => setC(true, { focus: true }));
  $('removeC').addEventListener('click', () => setC(false, { focus: true }));
  ALL_SIDES.forEach(updateSummary);
}
