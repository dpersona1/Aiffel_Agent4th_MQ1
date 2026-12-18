// 보안 미들웨어 모음 (TECH_SPEC §8)
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

/** 보안 헤더: CSP(외부 스크립트·인라인 스크립트 차단), 프레임 금지, MIME 추측 금지 등 */
export function securityHeaders({ production }) {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'", "'wasm-unsafe-eval'"], // wasm: 사진 글자 읽기(Tesseract)
        'style-src': ["'self'"],
        'img-src': ["'self'", 'data:', 'blob:'], // blob: 사진 미리보기
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https://cdn.jsdelivr.net'], // 글자 인식 학습 데이터(kor/eng)
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        ...(production ? { 'upgrade-insecure-requests': [] } : {}),
      },
    },
    // HSTS는 운영(HTTPS)에서만 의미가 있다
    strictTransportSecurity: production ? { maxAge: 15552000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
  });
}

/**
 * CSRF 방어: 상태를 바꾸는 /api 요청은
 * ① Origin 헤더가 우리 사이트(요청 호스트 자신 또는 허용 목록)일 것 ② 본문은 JSON일 것
 */
export function originAndJsonGuard({ allowedOrigins }) {
  const allowed = new Set(allowedOrigins);
  return function guard(req, res, next) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();

    const origin = req.get('origin');
    let ok = false;
    if (origin) {
      if (allowed.has(origin)) ok = true;
      else {
        try { ok = new URL(origin).host === req.get('host'); } catch { ok = false; }
      }
    }
    if (!ok) return res.status(403).json({ error: '허용되지 않은 요청이에요.' });

    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'JSON 형식으로 보내 주세요.' });
    }
    return next();
  };
}

const LIMIT_MESSAGE = '시도가 너무 많아요. 15분 뒤에 다시 해 주세요.';

/** IP당 요청 제한. 로그인은 실패만 센다(정상 사용자가 막히지 않게). */
export function authLimiters({ max = 10, windowMs = 15 * 60 * 1000 } = {}) {
  const common = {
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: LIMIT_MESSAGE }),
  };
  return {
    login: rateLimit({ ...common, skipSuccessfulRequests: true }),
    signup: rateLimit({ ...common }),
    reset: rateLimit({ ...common, skipSuccessfulRequests: true }),
  };
}

/** 마지막 오류 처리: 본문 크기·형식 오류는 친절한 문구로, 그 밖은 내부 내용을 숨긴다. */
export function errorHandler({ production }) {
  // eslint-disable-next-line no-unused-vars
  return function handleError(error, req, res, next) {
    if (error?.type === 'entity.too.large') return res.status(413).json({ error: '보낸 내용이 너무 커요.' });
    if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: '요청 형식이 올바르지 않아요.' });

    // 요청 본문(비밀번호 포함)은 절대 기록하지 않는다. 경로와 오류 메시지만.
    const detail = production ? (error?.message || 'unknown') : (error?.stack || error?.message || String(error));
    console.error(`[오류] ${req.method} ${req.path} → ${detail}`);
    if (res.headersSent) return undefined;
    return res.status(500).json({ error: '잠시 후 다시 시도해 주세요.' });
  };
}
