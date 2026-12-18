// 화면 전환(로그인 ↔ 비교), 테마, 상단 메뉴
import * as api from './api.js';
import { initAuth } from './auth.js';
import { initCompare } from './compare-ui.js';
import { loadPrefs, savePrefs } from './prefs.js';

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
function showCompare(user) {
  $('authView').hidden = true;
  $('compareView').hidden = false;
  $('menuWrap').hidden = false;
  $('menuUser').textContent = `${user.nickname} 님`;
  window.scrollTo(0, 0);
}
function showAuth() {
  setMenu(false);
  $('compareView').hidden = true;
  $('menuWrap').hidden = true;
  $('authView').hidden = false;
  $('menuUser').textContent = '';
}

const auth = initAuth({ onLoggedIn: showCompare });
initCompare();

$('logout').addEventListener('click', async () => {
  try {
    await api.logout();
  } catch {
    /* 연결 실패여도 화면은 로그인으로 돌린다(서버 쿠키는 다음 접속 때 다시 확인) */
  }
  auth.reset();
  showAuth();
  $('nickname').focus();
});

try {
  showCompare(await api.me());
} catch {
  showAuth();
}
