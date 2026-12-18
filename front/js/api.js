// 서버 API 창구.
// ⚠ M1: 인증은 가짜(mock)다. 서버에 아무것도 보내지 않고, 비밀번호는 어디에도 저장하지 않는다.
// M2에서 함수 이름과 반환 모양은 그대로 두고 내부만 진짜 /api/auth/* 호출로 바꾼다.
import { normalizeNickname, checkNickname, checkPassword, checkEmail } from '/shared/auth-rules.js';

export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const LOGIN_FAILED = '닉네임 또는 비밀번호가 맞지 않아요.';
const SESSION_KEY = 'wc-mock-session'; // 표시용 닉네임만(탭을 닫으면 사라짐)
const takenNicknames = new Set(); // 중복 가입 확인용(이 탭에서만)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startSession(nickname) {
  try { sessionStorage.setItem(SESSION_KEY, nickname); } catch { /* 무시 */ }
  return { nickname };
}

/** 가입 → 바로 로그인. @returns {Promise<{nickname:string}>} */
export async function signup({ nickname, password, email }) {
  await wait(200);
  const problem = checkNickname(nickname) || checkPassword(password) || checkEmail(email);
  if (problem) throw new ApiError(problem, 400);
  const key = normalizeNickname(nickname);
  if (takenNicknames.has(key)) throw new ApiError('이미 사용 중인 닉네임이에요.', 409);
  takenNicknames.add(key);
  return startSession(nickname.normalize('NFKC').trim());
}

/** @returns {Promise<{nickname:string}>} */
export async function login({ nickname, password }) {
  await wait(200);
  if (checkNickname(nickname) || !password) throw new ApiError(LOGIN_FAILED, 401);
  return startSession(nickname.normalize('NFKC').trim());
}

export async function logout() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* 무시 */ }
  return { ok: true };
}

/** 로그인 상태 확인. 안 돼 있으면 ApiError(401). */
export async function me() {
  let nickname = null;
  try { nickname = sessionStorage.getItem(SESSION_KEY); } catch { /* 무시 */ }
  if (!nickname) throw new ApiError('로그인이 필요해요.', 401);
  return { nickname, hasEmail: false };
}
