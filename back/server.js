// 가성비냥 서버 실행 파일 — 설정을 읽고 앱을 띄운다(조립은 app.js).
// 로그에는 요청 본문·토큰·키를 남기지 않는다.
import { loadEnvFile, readConfig } from './lib/config.js';
import { createApp } from './app.js';

loadEnvFile();
const config = readConfig();

if (config.missing.length > 0) {
  console.error(`환경변수가 비어 있어요: ${config.missing.join(', ')} — back/.env.example을 참고해 back/.env를 만들어 주세요.`);
  process.exit(1);
}

// Render 같은 컨테이너에서도 접속을 받도록 모든 주소(0.0.0.0)에서 대기
createApp(config).listen(config.port, '0.0.0.0', () => {
  console.log(`가성비냥 → http://localhost:${config.port}`);
});
