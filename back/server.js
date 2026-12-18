// 뭐가 더 싸지? 서버 — M1: 화면(front/)과 공용 계산(shared/) 정적 파일만 제공
// M2에서 보안 헤더·인증 API를 추가한다(docs/2_TECH_SPEC.md §5, §8).
import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const port = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');

const staticOptions = { dotfiles: 'ignore', index: 'index.html', extensions: false };
app.use('/shared', express.static(path.join(root, 'shared'), staticOptions));
app.use(express.static(path.join(root, 'front'), staticOptions));

app.use((req, res) => res.status(404).type('text/plain; charset=utf-8').send('페이지를 찾을 수 없어요.'));

app.listen(port, () => {
  console.log(`뭐가 더 싸지? → http://localhost:${port}`);
});
