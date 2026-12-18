// 화면 전환(로그인 ↔ 비교 ↔ 내 기록), 테마, 상단 메뉴, 비교 자동 저장
import * as api from './api.js';
import { initAuth } from './auth.js';
import { initCompare, loadComparison } from './compare-ui.js';
import { initHistory, refreshHistory, resetHistory } from './history-ui.js';
import { loadPrefs, savePrefs } from './prefs.js';
import { showToast } from './toast.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

// ── 테마: 직접 고른 값을 기억, 고른 적 없으면 기기 설정 ──
function applyTheme(theme) {
  const resolved = theme === 'dark' || theme === 'light' ? theme : (systemDark.matches ? 'dark' : 'light');
  root.dataset.theme = resolved;
  const toDark = resolved === 'light';
  $('themeToggle').textContent = toDark ? '☾' : '☀';
  $('themeToggle').setAttribute('aria-label', toDark ? '다크 모드로 바꾸기' : '일반 모드로 바꾸기');
  $('themeToggle').title = toDark ? '다크 모드' : '일반 모드';
}
applyTheme(loadPrefs().theme);
$('themeToggle').addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  savePrefs({ theme: next });
  applyTheme(next);
});
systemDark.addEventListener?.('change', () => {
  if (!loadPrefs().theme) applyTheme(null);
});

// ── 메뉴(☰) ──
function setMenu(open) {
  $('menuList').hidden = !open;
  $('menuButton').setAttribute('aria-expanded', String(open));
}
$('menuButton').addEventListener('click', () => setMenu($('menuList').hidden));
document.addEventListener('click', (event) => {
  if (!$('menuWrap').contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('menuList').hidden) {
    setMenu(false);
    $('menuButton').focus();
  }
});

// ── 화면 전환 ──
// 로그인한 뒤에는 주소의 #history 여부로 비교/기록 화면을 고른다 → 휴대폰 "뒤로 가기"로 비교 화면에 돌아온다.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let currentUser = null;
let lastSave = Promise.resolve();

function showView(name) {
  const views = { auth: $('authView'), compare: $('compareView'), history: $('historyView') };
  const changed = views[name].hidden;
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  $('menuWrap').hidden = name === 'auth';
  if (changed) window.scrollTo(0, 0);
  return changed;
}

function render() {
  if (!currentUser) return showView('auth');
  if (location.hash === '#history' && !currentUser.guest) {
    if (showView('history')) {
      refreshHistory(lastSave);
      $('historyTitle').focus({ preventScroll: true });
    }
  } else {
    showView('compare');
  }
}

function showCompare(user) {
  currentUser = user;
  const guest = Boolean(user.guest);
  $('menuUser').textContent = guest ? '비회원으로 쓰는 중' : `${user.nickname} 님`;
  $('openHistory').hidden = guest; // 비회원은 기록이 없다
  $('logout').textContent = guest ? '로그인 / 회원가입' : '로그아웃';
  render();
}
function showAuth() {
  currentUser = null;
  setMenu(false);
  $('menuUser').textContent = '';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  showView('auth');
}

function openHistory() {
  setMenu(false);
  if (location.hash !== '#history') history.pushState({ view: 'history' }, '', '#history');
  render();
}
/** 기록 화면 → 비교 화면. 메뉴로 들어왔으면 브라우저 뒤로 가기와 같게. */
function closeHistory() {
  if (history.state?.view === 'history') history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    render();
  }
}
window.addEventListener('popstate', render);

// "비교하기" = 결과 + 자동 저장(따로 저장 버튼 없음). 저장은 뒤에서, 실패할 때만 알린다.
function autoSave(input) {
  if (currentUser?.guest) return; // 비회원: 기록하지 않음
  lastSave = api.saveHistory(input).catch((error) => {
    showToast(error instanceof api.ApiError && error.status === 401
      ? '로그인이 풀려 기록을 저장하지 못했어요. 다시 로그인해 주세요.'
      : '기록을 저장하지 못했어요.');
  });
}

const auth = initAuth({ onLoggedIn: showCompare });
initCompare({ onCompared: autoSave });
initHistory({
  onPick(entry) {
    showView('compare');
    loadComparison(entry); // 값 채우고 결과까지 보여 줌(다시 저장하지 않음)
    if (history.state?.view === 'history') history.back();
    else history.replaceState(null, '', location.pathname + location.search);
  },
});

$('openHistory').addEventListener('click', openHistory);
$('historyBack').addEventListener('click', closeHistory);

$('guestButton').addEventListener('click', () => {
  auth.reset();
  showCompare({ guest: true });
});

$('logout').addEventListener('click', async () => {
  if (currentUser?.guest) {
    showAuth();
    $('nickname').focus();
    return;
  }
  try {
    await resetHistory();
    await api.logout();
  } catch {
    /* 연결 실패여도 화면은 로그인으로 돌린다(서버 쿠키는 다음 접속 때 다시 확인) */
  }
  auth.reset();
  showAuth();
  $('nickname').focus();
});

// ── 내 기기에 추가(앱처럼 설치) ──
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
let installPrompt = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('installApp').hidden = standalone;
$('installHero').hidden = standalone;
$('installAuth').hidden = standalone;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // 브라우저 기본 배너 대신 메뉴에서 설치
  installPrompt = event;
});
window.addEventListener('appinstalled', () => {
  $('installApp').hidden = true;
  $('installHero').hidden = true;
  $('installAuth').hidden = true;
  showToast('설치했어요! 홈 화면의 고양이 아이콘으로 열어 보세요.');
});
async function installApp() {
  $('menuList').hidden = true;
  $('menuButton').setAttribute('aria-expanded', 'false');
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    return;
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  showToast(ios
    ? '사파리 아래쪽 공유 버튼(□↑) → "홈 화면에 추가"를 눌러 주세요.'
    : '브라우저 메뉴(⋮)에서 "앱 설치" 또는 "홈 화면에 추가"를 눌러 주세요.', { duration: 6000 });
}
$('installApp').addEventListener('click', installApp);
$('installHero').addEventListener('click', installApp);
$('installAuth').addEventListener('click', installApp);

// ── 첫 접속: 무료 서버가 잠들어 있으면 깨우는 동안 안내 ──
const wakeTimer = setTimeout(() => { $('wakeNotice').hidden = false; }, 2000);
try {
  showCompare(await api.me());
} catch {
  showAuth();
} finally {
  clearTimeout(wakeTimer);
  $('wakeNotice').hidden = true;
}
