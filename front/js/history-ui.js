// "내 비교 기록" 화면: 목록, 탭하면 불러오기, 삭제 → "되돌리기"(PRD §6-0, §6-5)
// 삭제는 바로 목록에서 숨기고 몇 초 기다렸다가 서버에 보낸다. 그 사이 "되돌리기"를 누르면 아무 일도 없던 것처럼.
// 사용자 입력(상품 이름 등)은 모두 textContent로만 넣는다.
import * as api from './api.js';
import { UNITS, formatPercent } from '/shared/compare.js';
import { showToast } from './toast.js';

const $ = (id) => document.getElementById(id);
const UNDO_MS = 5000;

let pending = null; // { id, row, timer } — 삭제 대기 중인 기록 하나
let nextBefore = null;
let loading = false;
let onPick = () => {};

const dateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function itemText(item, side) {
  if (item?.name) return item.name;
  const unit = UNITS[item?.unit]?.text || '';
  return item?.price ? `${item.price}원 · ${item.qty}${unit}` : `상품 ${side}`;
}

function resultText(entry) {
  if (entry.winner === 'tie') return entry.c ? '가장 싼 상품이 같아요' : '단위 가격이 같아요';
  if (entry.c) return `${entry.winner}가 가장 저렴`;
  return `${entry.winner}가 ${formatPercent(entry.savingPct)} 더 저렴`;
}

function setStatus(text) {
  $('historyStatus').textContent = text;
  $('historyStatus').hidden = !text;
}

function visibleRows() {
  return [...$('historyList').children].filter((row) => !row.hidden);
}

function updateEmpty() {
  $('historyHint').hidden = visibleRows().length === 0;
  if (!loading && visibleRows().length === 0 && !nextBefore) setStatus('아직 비교 기록이 없어요. 비교하면 여기에 저장돼요.');
  else if (!loading) setStatus('');
}

function buildRow(entry) {
  const row = document.createElement('li');
  row.className = 'history-row';

  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'history-item';

  const names = document.createElement('span');
  names.className = 'history-names';
  const nameA = document.createElement('span');
  nameA.textContent = itemText(entry.a, 'A');
  const vs = document.createElement('span');
  vs.className = 'history-vs';
  vs.textContent = ' vs ';
  const nameB = document.createElement('span');
  nameB.textContent = itemText(entry.b, 'B');
  if (entry.c) nameB.textContent += ` vs ${itemText(entry.c, 'C')}`;
  names.append(nameA, vs, nameB);

  const meta = document.createElement('span');
  meta.className = 'history-meta';
  const result = document.createElement('span');
  result.className = entry.winner === 'tie' ? 'history-result' : 'history-result win';
  result.textContent = resultText(entry);
  const date = document.createElement('time');
  date.dateTime = entry.createdAt;
  date.textContent = dateFormat.format(new Date(entry.createdAt));
  meta.append(result, date);

  pick.append(names, meta);
  pick.setAttribute('aria-label', `${nameA.textContent} 대 ${nameB.textContent}, ${result.textContent}, ${date.textContent} — 불러오기`);
  pick.addEventListener('click', () => onPick(entry));

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'history-delete';
  remove.textContent = '×';
  remove.setAttribute('aria-label', `${nameA.textContent} 대 ${nameB.textContent} 기록 삭제`);
  remove.addEventListener('click', () => removeRow(entry.id, row));

  row.append(pick, remove);
  return row;
}

// ── 삭제와 되돌리기 ──
function removeRow(id, row) {
  flushDelete(); // 앞서 지운 것은 바로 확정
  const focusNext = row.nextElementSibling?.querySelector('.history-delete') || row.previousElementSibling?.querySelector('.history-delete');
  row.hidden = true;
  pending = { id, row, timer: setTimeout(() => flushDelete(), UNDO_MS) };
  updateEmpty();
  showToast('삭제했어요', { duration: UNDO_MS, action: { label: '되돌리기', onClick: undoDelete } });
  (focusNext && !focusNext.closest('[hidden]') ? focusNext : $('historyBack')).focus();
}

function undoDelete() {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending.row.hidden = false;
  pending.row.querySelector('.history-item')?.focus();
  pending = null;
  updateEmpty();
}

/** 대기 중인 삭제를 지금 서버에 보낸다. 실패하면 목록에 다시 보여 준다. */
export async function flushDelete({ keepalive = false } = {}) {
  if (!pending) return;
  const { id, row, timer } = pending;
  pending = null;
  clearTimeout(timer);
  try {
    await api.deleteHistory(id, { keepalive });
    row.remove();
  } catch (error) {
    if (error instanceof api.ApiError && error.status === 404) { row.remove(); return; } // 이미 없음
    row.hidden = false;
    showToast('삭제하지 못했어요. 잠시 후 다시 해 주세요.');
  } finally {
    updateEmpty();
  }
}

// ── 목록 ──
async function loadPage(before) {
  loading = true;
  $('historyMore').hidden = true;
  setStatus('불러오는 중…');
  try {
    const { items, more } = await api.listHistory(before);
    $('historyList').append(...items.map(buildRow));
    nextBefore = more && items.length ? items.at(-1).id : null;
    $('historyMore').hidden = !nextBefore;
    loading = false;
    updateEmpty();
  } catch (error) {
    loading = false;
    setStatus(error instanceof api.ApiError && error.status === 401
      ? '로그인이 풀렸어요. 다시 로그인해 주세요.'
      : '기록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.');
  }
}

/** 기록 화면을 열 때마다 처음부터 새로 불러온다. waitFor: 막 보낸 저장 요청(목록에 바로 보이게) */
export async function refreshHistory(waitFor) {
  await flushDelete();
  $('historyList').replaceChildren();
  nextBefore = null;
  setStatus('불러오는 중…');
  try { await waitFor; } catch { /* 저장 실패는 저장한 쪽에서 알림 */ }
  await loadPage();
}

/** 로그아웃: 대기 중인 삭제를 확정하고 화면을 비운다 */
export async function resetHistory() {
  await flushDelete();
  $('historyList').replaceChildren();
  nextBefore = null;
  setStatus('');
}

export function initHistory(options) {
  onPick = options.onPick;
  $('historyMore').addEventListener('click', () => { if (nextBefore && !loading) loadPage(nextBefore); });
  // 창을 닫거나 다른 페이지로 갈 때도 대기 중인 삭제는 확정
  window.addEventListener('pagehide', () => { flushDelete({ keepalive: true }); });
}
