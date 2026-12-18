// 서버 설정: 환경변수에서 읽는다. 값(키)은 절대 로그에 찍지 않는다.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ENV_FILE = path.resolve(here, '..', '.env');

/** back/.env가 있으면 읽는다(이미 정해진 환경변수는 덮어쓰지 않음). 운영(Render)에선 파일 없이 환경변수만. */
export function loadEnvFile() {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
}

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const config = {
    production,
    port: Number(env.PORT) || 3000,
    supabaseUrl: env.SUPABASE_URL || '',
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',
    secretKey: env.SUPABASE_SECRET_KEY || '',
    // 쉼표로 구분한 허용 Origin 목록(요청한 호스트 자신은 항상 허용)
    allowedOrigins: String(env.APP_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
      .split(',').map((s) => s.trim()).filter(Boolean),
    // Render 같은 프록시 뒤에서 실제 IP를 읽으려면 1(M4)
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : false,
    // 사진 글자 읽기(선택): 없으면 브라우저 OCR만 쓴다
    geminiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
  };
  const missing = ['supabaseUrl', 'publishableKey', 'secretKey'].filter((key) => !config[key]);
  config.missing = missing;
  return config;
}
