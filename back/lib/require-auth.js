// 인증 미들웨어: 보호된 API 앞에 둔다(TECH_SPEC §5-4, PRD A-8).
// 1) 접속 토큰을 Supabase Auth에 검증(로그아웃된 세션의 토큰은 여기서 거절됨)
// 2) 실패하면 갱신 토큰으로 새 세션을 받아 쿠키를 바꾸고 계속
// 3) 그래도 안 되면 쿠키를 지우고 401
import { readSessionCookies, setSessionCookies, clearSessionCookies } from './session.js';

export const NEED_LOGIN = '로그인이 필요해요.';

export function requireAuth(supabase) {
  return async function requireAuthMiddleware(req, res, next) {
    try {
      const { accessToken, refreshToken } = readSessionCookies(req);
      if (!accessToken && !refreshToken) return res.status(401).json({ error: NEED_LOGIN });

      if (accessToken) {
        const { data, error } = await supabase.auth().auth.getUser(accessToken);
        if (!error && data?.user) {
          req.user = data.user;
          req.accessToken = accessToken;
          return next();
        }
      }

      if (refreshToken) {
        const { data, error } = await supabase.auth().auth.refreshSession({ refresh_token: refreshToken });
        if (!error && data?.session && data?.user) {
          setSessionCookies(res, data.session);
          req.user = data.user;
          req.accessToken = data.session.access_token;
          return next();
        }
      }

      clearSessionCookies(res);
      return res.status(401).json({ error: NEED_LOGIN });
    } catch (error) {
      return next(error);
    }
  };
}
