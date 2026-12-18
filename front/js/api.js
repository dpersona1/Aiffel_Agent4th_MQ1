// 서버 API 창구. 로그인 상태는 서버가 httpOnly 쿠키로 관리한다(이 파일은 토큰을 보거나 저장하지 않는다).
// 함수 이름과 반환 모양은 M1(mock)과 같다: 성공 → 객체, 실패 → ApiError(message, status).

export class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const NETWORK_ERROR = '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';

async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(NETWORK_ERROR, 0);
  }

  let data = null;
  try { data = await response.json(); } catch { /* 본문이 JSON이 아니면 무시 */ }

  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : '잠시 후 다시 시도해 주세요.';
    throw new ApiError(message, response.status);
  }
  return data ?? {};
}

/** 가입 → 바로 로그인. @returns {Promise<{nickname:string}>} */
export async function signup({ nickname, password, email }) {
  const data = await request('/api/auth/signup', { method: 'POST', body: { nickname, password, email } });
  return { nickname: data.nickname };
}

/** @returns {Promise<{nickname:string}>} */
export async function login({ nickname, password }) {
  const data = await request('/api/auth/login', { method: 'POST', body: { nickname, password } });
  return { nickname: data.nickname };
}

/** 로그아웃. 이미 세션이 끝났어도(401) 로그아웃된 것으로 본다. */
export async function logout() {
  try {
    await request('/api/auth/logout', { method: 'POST', body: {} });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }
  return { ok: true };
}

/** 로그인 상태 확인. 안 돼 있으면 ApiError(401). @returns {Promise<{nickname:string, hasEmail:boolean}>} */
export async function me() {
  const data = await request('/api/auth/me');
  return { nickname: data.nickname, hasEmail: Boolean(data.hasEmail) };
}
