// 인증 API: 가입·로그인·로그아웃·내 정보 (TECH_SPEC §5-3, §6)
// 비밀번호는 Supabase Auth로 넘기기만 하고 저장·기록하지 않는다.
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { normalizeNickname, checkNickname, checkPassword, checkEmail } from '../../shared/auth-rules.js';
import { setSessionCookies, clearSessionCookies } from '../lib/session.js';
import { requireAuth, NEED_LOGIN } from '../lib/require-auth.js';

export const MESSAGES = {
  loginFailed: '닉네임 또는 비밀번호가 맞지 않아요.',
  nicknameTaken: '이미 사용 중인 닉네임이에요.',
  tryLater: '잠시 후 다시 시도해 주세요.',
};

const INTERNAL_EMAIL_DOMAIN = '@users.invalid';
const LOGIN_FAIL_MIN_MS = 600; // 없는 닉네임·틀린 비밀번호의 응답 시간을 비슷하게 맞춘다

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const text = (value) => (typeof value === 'string' ? value : '');
const internalEmail = () => `u-${randomUUID()}${INTERNAL_EMAIL_DOMAIN}`;
const displayNickname = (raw) => raw.normalize('NFKC').trim();

/** 진짜 이메일을 등록·확인했는지(내부 주소는 '없음'). 주소 자체는 응답에 넣지 않는다. */
const hasRealEmail = (user) => Boolean(user?.email && !user.email.endsWith(INTERNAL_EMAIL_DOMAIN) && user.email_confirmed_at);

export function authRouter({ supabase, limiters }) {
  const router = Router();
  const { admin } = supabase;

  // ── 가입 → 바로 로그인 ──
  router.post('/signup', limiters.signup, async (req, res, next) => {
    try {
      const nickname = text(req.body?.nickname);
      const password = text(req.body?.password);
      const email = text(req.body?.email);

      const problem = checkNickname(nickname) || checkPassword(password) || checkEmail(email);
      if (problem) return res.status(400).json({ error: problem });

      const shown = displayNickname(nickname);
      const key = normalizeNickname(shown);

      // 미리 확인(친절한 빠른 응답). 최종 판정은 DB UNIQUE가 한다.
      const existing = await admin.from('profiles').select('id').eq('nickname_normalized', key).maybeSingle();
      if (existing.error) throw new Error(`profiles 조회 실패: ${existing.error.code}`);
      if (existing.data) return res.status(409).json({ error: MESSAGES.nicknameTaken });

      const created = await admin.auth.admin.createUser({
        email: internalEmail(),
        password,
        email_confirm: true,
      });
      if (created.error || !created.data?.user) {
        if (created.error?.code === 'weak_password') return res.status(400).json({ error: '비밀번호에 영문과 숫자를 모두 넣어 8자 이상으로 해 주세요.' });
        throw new Error(`인증 사용자 생성 실패: ${created.error?.code || 'unknown'}`);
      }
      const userId = created.data.user.id;

      const inserted = await admin.from('profiles').insert({ id: userId, nickname: shown, nickname_normalized: key });
      if (inserted.error) {
        // 프로필을 못 만들었으면 방금 만든 인증 사용자를 지워 정리한다
        await admin.auth.admin.deleteUser(userId).catch(() => {});
        if (inserted.error.code === '23505') return res.status(409).json({ error: MESSAGES.nicknameTaken });
        throw new Error(`profiles 저장 실패: ${inserted.error.code}`);
      }

      // TODO(M6): 이메일을 입력했다면 확인 메일 보내기(PRD A-10). M2에서는 형식만 검사한다.

      const signedIn = await supabase.auth().auth.signInWithPassword({ email: created.data.user.email, password });
      if (signedIn.error || !signedIn.data?.session) {
        throw new Error(`가입 직후 로그인 실패: ${signedIn.error?.code || 'unknown'}`);
      }
      setSessionCookies(res, signedIn.data.session);
      return res.status(201).json({ nickname: shown });
    } catch (error) {
      return next(error);
    }
  });

  // ── 로그인 ──
  router.post('/login', limiters.login, async (req, res, next) => {
    const started = Date.now();
    const fail = async () => {
      const wait = LOGIN_FAIL_MIN_MS - (Date.now() - started);
      if (wait > 0) await sleep(wait);
      return res.status(401).json({ error: MESSAGES.loginFailed });
    };

    try {
      const nickname = text(req.body?.nickname);
      const password = text(req.body?.password);
      if (checkNickname(nickname) || !password || password.length > 72) return await fail();

      const key = normalizeNickname(nickname);
      const profile = await admin.from('profiles').select('id, nickname').eq('nickname_normalized', key).maybeSingle();
      if (profile.error) throw new Error(`profiles 조회 실패: ${profile.error.code}`);
      if (!profile.data) return await fail();

      const found = await admin.auth.admin.getUserById(profile.data.id);
      if (found.error || !found.data?.user?.email) return await fail();

      const signedIn = await supabase.auth().auth.signInWithPassword({ email: found.data.user.email, password });
      if (signedIn.error || !signedIn.data?.session) return await fail();

      setSessionCookies(res, signedIn.data.session);
      return res.json({ nickname: profile.data.nickname });
    } catch (error) {
      return next(error);
    }
  });

  // ── 로그아웃: Supabase 세션 종료(이 기기만) + 쿠키 삭제 ──
  router.post('/logout', requireAuth(supabase), async (req, res, next) => {
    try {
      const result = await admin.auth.admin.signOut(req.accessToken, 'local');
      if (result.error) console.error(`[로그아웃] 세션 종료 실패: ${result.error.code || 'unknown'}`);
      clearSessionCookies(res);
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  // ── 내 정보: 사용자 토큰으로 profiles 조회 → RLS 적용 ──
  router.get('/me', requireAuth(supabase), async (req, res, next) => {
    try {
      const profile = await supabase.user(req.accessToken)
        .from('profiles').select('nickname').eq('id', req.user.id).maybeSingle();
      if (profile.error) throw new Error(`profiles 조회 실패: ${profile.error.code}`);
      if (!profile.data) {
        clearSessionCookies(res);
        return res.status(401).json({ error: NEED_LOGIN });
      }
      return res.json({ nickname: profile.data.nickname, hasEmail: hasRealEmail(req.user) });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
