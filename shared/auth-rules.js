// 닉네임·비밀번호·비밀번호 찾기 질문 입력 규칙 (브라우저·서버 공용)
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

/** 비밀번호: 4~8자, 숫자만이어도 되고 섞어도 된다(PRD §11 2026-12-18 사용자 결정) */
export function checkPassword(raw) {
  const pw = String(raw ?? '');
  if (pw.length < 4 || pw.length > 8) return '비밀번호는 4~8자로 입력해 주세요.';
  if (/\s/.test(pw)) return '비밀번호에는 띄어쓰기를 쓸 수 없어요.';
  return null;
}

/** 비밀번호 찾기 질문 (번호는 DB에 저장되므로 바꾸지 말고 뒤에 추가만) */
export const RECOVERY_QUESTIONS = [
  { id: 1, text: '처음 키운 반려동물 이름은?' },
  { id: 2, text: '어릴 때 살던 동네 이름은?' },
  { id: 3, text: '다녔던 초등학교 이름은?' },
  { id: 4, text: '가장 좋아하는 음식은?' },
  { id: 5, text: '내 보물 1호는?' },
];

/** 답 비교용: NFKC → 공백 제거 → 영문 소문자 */
export function normalizeAnswer(raw) {
  return String(raw ?? '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

export function checkRecovery(question, answer) {
  if (!RECOVERY_QUESTIONS.some((q) => q.id === Number(question))) return '비밀번호 찾기 질문을 골라 주세요.';
  const a = normalizeAnswer(answer);
  if (a.length < 1 || a.length > 30) return '질문의 답을 1~30자로 입력해 주세요.';
  return null;
}
