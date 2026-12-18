// 닉네임·비밀번호·이메일 입력 규칙 (브라우저·서버 공용)
// 규칙: docs/2_TECH_SPEC.md §5-1, §5-5 · docs/1_PRD.md §6-4

const NICKNAME_CHARS = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _-]+$/;

/** 중복 판정용 키: NFKC → 공백 모두 제거 → 영문 소문자 */
export function normalizeNickname(raw) {
  return String(raw ?? '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

/** 문제가 있으면 한국어 문장, 없으면 null */
export function checkNickname(raw) {
  const shown = String(raw ?? '').normalize('NFKC').trim();
  if (shown.length < 2 || shown.length > 20) return '닉네임은 2~20자로 입력해 주세요.';
  if (!NICKNAME_CHARS.test(shown)) return '닉네임에는 한글·영문·숫자·공백·_·-만 쓸 수 있어요.';
  if (normalizeNickname(shown).length < 2) return '닉네임은 2~20자로 입력해 주세요.';
  return null;
}

export function checkPassword(raw) {
  const pw = String(raw ?? '');
  if (pw.length < 8 || pw.length > 72) return '비밀번호는 8~72자로 입력해 주세요.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return '비밀번호에 영문과 숫자를 모두 넣어 주세요.';
  return null;
}

/** 이메일은 선택. 비어 있으면 null(통과) */
export function checkEmail(raw) {
  const email = String(raw ?? '').trim();
  if (email === '') return null;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '이메일 주소를 다시 확인해 주세요.';
  return null;
}
