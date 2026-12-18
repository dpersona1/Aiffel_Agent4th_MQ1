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

async function request(path, { method = 'GET', body, keepalive = false } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive,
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
export async function signup({ nickname, password, question, answer }) {
  const data = await request('/api/auth/signup', { method: 'POST', body: { nickname, password, question, answer } });
  return { nickname: data.nickname };
}

/** 비밀번호 찾기: 닉네임 + 질문 + 답 → 새 비밀번호, 바로 로그인. @returns {Promise<{nickname:string}>} */
export async function resetPassword({ nickname, question, answer, password }) {
  const data = await request('/api/auth/reset', { method: 'POST', body: { nickname, question, answer, password } });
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

/** 로그인 상태 확인. 안 돼 있으면 ApiError(401). @returns {Promise<{nickname:string}>} */
export async function me() {
  const data = await request('/api/auth/me');
  return { nickname: data.nickname };
}

/** 사진 → {price, otherPrices, qty, unit, pack, name}. 서버가 Gemini로 읽는다(저장하지 않음). 실패하면 ApiError */
export async function readPhoto({ image, mime }) {
  return request('/api/ocr', { method: 'POST', body: { image, mime } });
}

// ── 비교 기록 ──
// 기록 한 건: {id, createdAt, a, b, includePoints, winner:'A'|'B'|'tie', savingPct}

/** 내 기록 최신순. before에 마지막 id를 주면 그다음 쪽. @returns {Promise<{items:object[], more:boolean}>} */
export async function listHistory(before) {
  const query = before ? `?before=${encodeURIComponent(before)}` : '';
  const data = await request(`/api/history${query}`);
  return { items: Array.isArray(data.items) ? data.items : [], more: Boolean(data.more) };
}

/** 비교 입력을 저장. 결과(winner 등)는 서버가 다시 계산한다. */
export async function saveHistory({ a, b, includePoints }) {
  return request('/api/history', { method: 'POST', body: { a, b, includePoints: Boolean(includePoints) } });
}

/** 기록 삭제. keepalive는 페이지를 닫는 순간에도 요청을 끝까지 보내게 한다. */
export async function deleteHistory(id, { keepalive = false } = {}) {
  return request(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE', body: {}, keepalive });
}
