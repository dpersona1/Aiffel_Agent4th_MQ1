// 기억해 두는 설정(테마, 마지막 단위, 적립 반영). 개인정보는 넣지 않는다.
const KEY = 'wc-prefs';

export function loadPrefs() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

export function savePrefs(patch) {
  const next = { ...loadPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서는 기억하지 않는다
  }
  return next;
}
