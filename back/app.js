// 가성비냥 앱 조립: 보안 헤더 → API(/api) → 정적 파일(front/, shared/)
// 서버 실행은 server.js, 테스트는 이 createApp()을 직접 띄운다.
import express from 'express';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createSupabase } from './lib/supabase.js';
import { securityHeaders, originAndJsonGuard, authLimiters, errorHandler } from './lib/security.js';
import { authRouter } from './routes/auth.js';
import { historyRouter } from './routes/history.js';
import { ocrRouter } from './routes/ocr.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

/**
 * @param {ReturnType<import('./lib/config.js').readConfig>} config
 * @param {{ rateLimit?: { max?: number, windowMs?: number } }} [options] 테스트에서 요청 제한 값을 바꿀 때
 */
export function createApp(config, options = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(securityHeaders(config));

  // ── 사진 글자 읽기: 사진(base64)이 커서 본문 한도를 따로(1.5MB). 로그인 없이도(비회원) 쓴다 ──
  app.use('/api/ocr',
    express.json({ limit: '1500kb' }),
    (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); },
    originAndJsonGuard(config),
    ocrRouter({ geminiKey: config.geminiKey, geminiModel: config.geminiModel, ...(options.ocr || {}) }));

  // ── API ──
  const api = express.Router();
  api.use(express.json({ limit: '20kb' }));
  api.use(cookieParser());
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(originAndJsonGuard(config));

  api.get('/health', (req, res) => res.json({ ok: true }));

  const supabase = createSupabase(config);
  api.use('/auth', authRouter({ supabase, limiters: authLimiters(options.rateLimit) }));
  api.use('/history', historyRouter({ supabase }));

  api.use((req, res) => res.status(404).json({ error: '없는 주소예요.' }));
  app.use('/api', api);

  // ── 화면 ──
  const staticOptions = { dotfiles: 'ignore', index: 'index.html', extensions: false };
  app.use('/shared', express.static(path.join(root, 'shared'), staticOptions));
  // 사진 글자 읽기 도구(Tesseract.js) — npm 패키지 파일을 그대로 제공(외부 스크립트 CDN 안 씀)
  const modules = path.join(root, 'back', 'node_modules');
  const vendorOptions = { ...staticOptions, index: false, maxAge: '7d' };
  app.use('/vendor/tesseract', express.static(path.join(modules, 'tesseract.js', 'dist'), vendorOptions));
  app.use('/vendor/tesseract-core', express.static(path.join(modules, 'tesseract.js-core'), vendorOptions));
  app.use(express.static(path.join(root, 'front'), staticOptions));
  app.use((req, res) => res.status(404).type('text/plain; charset=utf-8').send('페이지를 찾을 수 없어요.'));

  app.use(errorHandler(config));
  return app;
}
