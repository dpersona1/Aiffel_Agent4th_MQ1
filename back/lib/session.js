// 세션 쿠키: Supabase 접속 토큰·갱신 토큰을 httpOnly 쿠키에 담는다(TECH_SPEC §5-4).
// 브라우저 자바스크립트는 읽을 수 없고, /api 요청에만 실려 간다.
export const ACCESS_COOKIE = 'gs_at';
export const REFRESH_COOKIE = 'gs_rt';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000; // Supabase 세션 최대 기간(config.jsonc auth.sessions.timebox)과 같게

const baseOptions = {
  httpOnly: true,
  secure: true, // localhost는 브라우저가 안전한 주소로 취급해 http에서도 저장된다
  sameSite: 'lax',
  path: '/api',
};

export function setSessionCookies(res, session) {
  res.cookie(ACCESS_COOKIE, session.access_token, { ...baseOptions, maxAge: WEEK_MS });
  res.cookie(REFRESH_COOKIE, session.refresh_token, { ...baseOptions, maxAge: WEEK_MS });
}

export function clearSessionCookies(res) {
  res.clearCookie(ACCESS_COOKIE, baseOptions);
  res.clearCookie(REFRESH_COOKIE, baseOptions);
}

export function readSessionCookies(req) {
  const cookies = req.cookies || {};
  const accessToken = typeof cookies[ACCESS_COOKIE] === 'string' ? cookies[ACCESS_COOKIE] : '';
  const refreshToken = typeof cookies[REFRESH_COOKIE] === 'string' ? cookies[REFRESH_COOKIE] : '';
  return { accessToken, refreshToken };
}
