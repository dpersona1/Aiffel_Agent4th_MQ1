// 사진 읽기 API(/api/ocr): Gemini는 가짜(fetchImpl)로 대신한다 — 실제 키·네트워크 없이 검사
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { cleanResult } from '../routes/ocr.js';

const IMAGE = Buffer.from('fake-jpeg-bytes').toString('base64');
let lastRequest = null;

function fakeGemini(reply, status = 200) {
  return async (url, init) => {
    lastRequest = { url, init };
    return {
      ok: status === 200,
      status,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] }),
    };
  };
}

async function start(ocr, geminiKey = 'test-key') {
  const config = {
    production: false, port: 0, supabaseUrl: 'http://127.0.0.1:1', publishableKey: 'x', secretKey: 'y',
    allowedOrigins: [], trustProxy: false, geminiKey, geminiModel: 'test-model',
  };
  const server = createApp(config, { ocr }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/ocr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
    body: JSON.stringify(body),
  });
  return { server, base, post };
}

describe('사진 읽기 API', () => {
  let app;
  before(async () => {
    app = await start({ fetchImpl: fakeGemini({ price: 8900, otherPrices: [3000, 8900], qty: 9, unit: 'kg', pack: 1, name: '보니코 <b>모래</b>' }), limit: 3 });
  });
  after(() => app.server.close());

  test('사진 → 판매가·용량·개수, 키는 헤더로만(주소에 없음)', async () => {
    const res = await app.post({ image: IMAGE, mime: 'image/jpeg' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { price: 8900, otherPrices: [3000], qty: 9, unit: 'kg', pack: 1, name: '보니코 b모래/b' });
    assert.ok(!lastRequest.url.includes('test-key'));
    assert.equal(lastRequest.init.headers['x-goog-api-key'], 'test-key');
    assert.ok(lastRequest.url.includes('test-model'));
  });

  test('잘못된 사진·Origin 없음은 거절, 요청 제한(10분 3장)', async () => {
    assert.equal((await app.post({ image: '' })).status, 400);
    assert.equal((await app.post({ image: '<script>' })).status, 400);
    const noOrigin = await fetch(`${app.base}/api/ocr`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: IMAGE }) });
    assert.equal(noOrigin.status, 403);
    assert.equal((await app.post({ image: IMAGE })).status, 429, '앞의 요청 포함 4번째부터 막힘');
  });
});

test('키가 없거나 Gemini가 실패하면 503(화면은 브라우저 OCR로 넘어감)', async () => {
  const noKey = await start({ fetchImpl: fakeGemini({}) }, '');
  assert.equal((await noKey.post({ image: IMAGE })).status, 503);
  noKey.server.close();

  const broken = await start({ fetchImpl: fakeGemini({}, 429) });
  assert.equal((await broken.post({ image: IMAGE })).status, 503);
  broken.server.close();
});

test('Gemini 답 다시 확인: 이상한 값은 버린다', () => {
  assert.deepEqual(cleanResult({ price: -5, otherPrices: ['x', 1.5], qty: 9, unit: 'ton', pack: 5000, name: 3 }),
    { price: null, otherPrices: [], qty: null, unit: null, pack: null, name: null });
  assert.deepEqual(cleanResult(null), { price: null, otherPrices: [], qty: null, unit: null, pack: null, name: null });
});
