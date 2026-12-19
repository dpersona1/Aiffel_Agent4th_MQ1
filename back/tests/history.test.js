// M3 비교 기록 테스트 — 로컬 Supabase(Docker)에 대해 실행한다. 없으면 건너뛴다.
// 계정 2개(A·B)로 서로의 기록을 API와 DB(사용자 토큰) 양쪽에서 건드려 본다.
// 테스트가 만든 사용자(와 기록 — on delete cascade)는 마지막에 모두 지운다.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { loadEnvFile, readConfig } from '../lib/config.js';
import { createApp } from '../app.js';
import { KEEP_PER_USER, PAGE_SIZE } from '../routes/history.js';

loadEnvFile();
const config = readConfig();
const skip = config.missing.length > 0 ? '로컬 Supabase 설정(back/.env)이 없어 건너뜀' : false;

const PASSWORD = `p${randomBytes(3).toString('hex')}`; // 4~8자 규칙(7자)
const prefix = `h${randomBytes(3).toString('hex').replace(/\d/g, (d) => 'abcdefghij'[d])}`;
const noPersist = { auth: { persistSession: false, autoRefreshToken: false } };

// 12,000원/3kg vs 19,000원/5kg → B가 5% 저렴(TECH_SPEC §7 필수 예시)
const A_ITEM = { name: '쌀 3kg', price: '12,000', qty: '3', unit: 'kg' };
const B_ITEM = { name: '쌀 5kg', price: '19,000', qty: '5', unit: 'kg' };

let server;
let base;
let admin;
const users = {}; // { A: { cookie, id, token }, B: {...} }

async function call(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(method === 'GET' ? {} : { Origin: base, 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* JSON 아님 */ }
  return { status: response.status, data, text, setCookies: response.headers.getSetCookie() };
}

const save = (who, body) => call('/api/history', { method: 'POST', cookie: users[who].cookie, body });
const list = (who, query = '') => call(`/api/history${query}`, { cookie: users[who].cookie });
const remove = (who, id) => call(`/api/history/${id}`, { method: 'DELETE', cookie: users[who].cookie, body: {} });

/** 사용자 토큰으로 DB를 직접 부르는 클라이언트(브라우저에서 공개 키를 훔쳐 쓴다고 가정) */
const asUser = (who) => createClient(config.supabaseUrl, config.publishableKey, {
  ...noPersist,
  global: { headers: { Authorization: `Bearer ${users[who].token}` } },
});

function listen(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
}

describe('M3 비교 기록 (로컬 Supabase)', { skip }, () => {
  before(async () => {
    server = await listen(createApp(config, { rateLimit: { max: 1000 } }));
    base = `http://127.0.0.1:${server.address().port}`;
    admin = createClient(config.supabaseUrl, config.secretKey, noPersist);

    for (const who of ['A', 'B']) {
      const res = await call('/api/auth/signup', { method: 'POST', body: { nickname: `${prefix}${who.toLowerCase()}`, password: PASSWORD, question: 1, answer: '나비' } });
      assert.equal(res.status, 201, `계정 ${who} 가입`);
      const cookie = res.setCookies.map((c) => c.split(';')[0]).join('; ');
      const at = res.setCookies.find((c) => c.startsWith('gs_at='));
      const token = decodeURIComponent(at.split(';')[0].slice('gs_at='.length));
      const { data } = await admin.auth.getUser(token);
      users[who] = { cookie, token, id: data.user.id };
    }
  });

  after(async () => {
    server?.close();
    const { data } = await admin.from('profiles').select('id').like('nickname_normalized', `${prefix}%`);
    for (const row of data ?? []) await admin.auth.admin.deleteUser(row.id);
  });

  test('로그인 없이 /api/history → 401 (목록·저장·삭제)', async () => {
    assert.equal((await call('/api/history')).status, 401);
    assert.equal((await call('/api/history', { method: 'POST', body: { a: A_ITEM, b: B_ITEM } })).status, 401);
    assert.equal((await call('/api/history/1', { method: 'DELETE', body: {} })).status, 401);
    assert.equal((await call('/api/history', { cookie: 'gs_at=garbage' })).status, 401);
  });

  test('저장 → 목록에 같은 입력값, 결과는 서버 재계산(조작한 winner·savingPct·user_id 무시)', async () => {
    const res = await save('A', {
      a: { ...A_ITEM, extra: '모르는 칸' },
      b: B_ITEM,
      includePoints: false,
      winner: 'A', savingPct: 99, user_id: users.B.id, // 조작 시도
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.winner, 'B');
    assert.ok(Math.abs(res.data.savingPct - 5) < 1e-9, `절약률 5% (받은 값 ${res.data.savingPct})`);
    assert.equal(res.data.a.extra, undefined, '모르는 칸은 저장하지 않음');
    assert.deepEqual(res.data.a, { name: '쌀 3kg', price: '12,000', qty: '3', pack: '', coupon: '', shipping: '', points: '', unit: 'kg', promo: 'none', couponUnit: 'won' });

    const listed = await list('A');
    assert.equal(listed.status, 200);
    assert.equal(listed.data.items[0].id, res.data.id);
    assert.deepEqual(listed.data.items[0].b, { ...res.data.b });
    assert.equal(listed.data.items[0].b.price, '19,000');

    // DB에도 A의 것으로만, 재계산 값으로 저장됨
    const { data: row } = await admin.from('comparisons').select('user_id, winner, saving_pct').eq('id', res.data.id).single();
    assert.equal(row.user_id, users.A.id);
    assert.equal(row.winner, 'B');
    assert.equal(Number(row.saving_pct), 5);
  });

  test('묶음·행사·쿠폰·적립 반영도 서버가 같은 규칙으로 계산', async () => {
    const res = await save('A', {
      a: { price: '1,000', qty: '100', unit: 'g', pack: '2', promo: '2+1', coupon: '10', couponUnit: 'percent', shipping: '3,000', points: '500' },
      b: { price: '5000', qty: '1', unit: 'kg' },
      includePoints: true,
    });
    assert.equal(res.status, 201);
    // A: 판매가 2,000 − 쿠폰 200 + 배송비 3,000 − 적립 500 = 4,300원 / 600g → 100g당 716.67원, B: 100g당 500원
    assert.equal(res.data.winner, 'B');
    assert.equal(res.data.includePoints, true);
    assert.ok(Math.abs(res.data.savingPct - ((716.6666666666 - 500) / 716.6666666666) * 100) < 1e-3);
  });

  test('상품 C(선택): 3개 저장 → winner C, 2등과의 차이, 목록에 c / 없으면 c는 null / 잘못된 c는 400', async () => {
    const res = await save('A', {
      a: { price: '12,000', qty: '3', unit: 'kg' },
      b: { price: '19,000', qty: '5', unit: 'kg' },
      c: { price: '30,000', qty: '10', unit: 'kg', name: '대용량' },
      winner: 'A',
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.winner, 'C');
    assert.equal(res.data.c.name, '대용량');
    assert.ok(Math.abs(res.data.savingPct - (80 / 380) * 100) < 1e-3);
    const two = await save('A', { a: { price: '1', qty: '1', unit: 'g' }, b: { price: '2', qty: '1', unit: 'g' } });
    assert.equal(two.status, 201);
    assert.equal(two.data.c, null);
    const bad = await save('A', { a: { price: '1', qty: '1', unit: 'g' }, b: { price: '2', qty: '1', unit: 'g' }, c: 'x' });
    assert.equal(bad.status, 400);
    const kind = await save('A', { a: { price: '1', qty: '1', unit: 'g' }, b: { price: '2', qty: '1', unit: 'g' }, c: { price: '1', qty: '1', unit: 'ml' } });
    assert.equal(kind.status, 400);
  });

  test('잘못된 입력 → 400, 저장 안 됨', async () => {
    const before = (await list('A')).data.items.length;
    const bad = [
      { a: { ...A_ITEM, unit: 'ml' }, b: B_ITEM },               // 무게 vs 부피
      { a: { ...A_ITEM, price: '0' }, b: B_ITEM },               // 0원
      { a: { ...A_ITEM, unit: 'ton' }, b: B_ITEM },              // 없는 단위
      { a: { ...A_ITEM, promo: '3+1' }, b: B_ITEM },             // 없는 행사
      { a: { ...A_ITEM, name: 'x'.repeat(41) }, b: B_ITEM },     // 이름 너무 김
      { a: { ...A_ITEM, price: { $gt: 1 } }, b: B_ITEM },        // 이상한 타입
      { a: 'A', b: B_ITEM },
      { a: [A_ITEM], b: B_ITEM },
      {},
    ];
    for (const body of bad) {
      const res = await save('A', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(typeof res.data.error, 'string');
    }
    assert.equal((await list('A')).data.items.length, before);
  });

  test('상품 이름의 HTML은 글자 그대로 저장(화면은 textContent로만 표시)', async () => {
    const name = '<img src=x onerror=alert(1)>';
    const res = await save('A', { a: { ...A_ITEM, name }, b: B_ITEM });
    assert.equal(res.status, 201);
    assert.equal(res.data.a.name, name);
  });

  test('계정 A로 계정 B 기록 조회·삭제 → API에서 실패', async () => {
    const mine = await save('B', { a: A_ITEM, b: B_ITEM });
    assert.equal(mine.status, 201);
    const idB = mine.data.id;

    const listedByA = await list('A');
    assert.ok(!listedByA.data.items.some((item) => item.id === idB), 'A 목록에 B 기록이 없어야 함');

    const delByA = await remove('A', idB);
    assert.equal(delByA.status, 404);

    const listedByB = await list('B');
    assert.ok(listedByB.data.items.some((item) => item.id === idB), 'B 기록은 그대로');

    // 본인은 지울 수 있고, 두 번 지우면 404
    assert.equal((await remove('B', idB)).status, 200);
    assert.equal((await remove('B', idB)).status, 404);
  });

  test('계정 A의 토큰으로 DB를 직접 불러도 B 기록은 안 보이고, 못 지우고, 못 바꾸고, B 이름으로 못 넣음(RLS)', async () => {
    const res = await save('B', { a: A_ITEM, b: B_ITEM });
    const idB = res.data.id;
    const dbA = asUser('A');

    const seen = await dbA.from('comparisons').select('id, user_id');
    assert.equal(seen.error, null);
    assert.ok(seen.data.length > 0, 'A 자신의 기록은 보임');
    assert.ok(seen.data.every((row) => row.user_id === users.A.id), 'A 기록만 보임');

    const del = await dbA.from('comparisons').delete().eq('id', idB).select('id');
    assert.deepEqual(del.data ?? [], []);

    const upd = await dbA.from('comparisons').update({ winner: 'A' }).eq('id', idB).select('id');
    assert.ok(upd.error || (upd.data ?? []).length === 0, '수정 불가');
    const ownUpd = await dbA.from('comparisons').update({ winner: 'A' }).eq('user_id', users.A.id).select('id');
    assert.ok(ownUpd.error, '자기 기록도 수정 불가(권한 없음)');

    const spoof = await dbA.from('comparisons').insert({ user_id: users.B.id, item_a: {}, item_b: {}, winner: 'A', saving_pct: 1 });
    assert.ok(spoof.error, '남의 user_id로 추가 불가');

    const { data: still } = await admin.from('comparisons').select('id, winner').eq('id', idB).single();
    assert.equal(still.winner, 'B', 'B 기록은 그대로');
  });

  test('anon(로그인 안 한 공개 키)으로 직접 조회 → 아무것도 안 나옴', async () => {
    const anon = createClient(config.supabaseUrl, config.publishableKey, noPersist);
    const res = await anon.from('comparisons').select('id');
    assert.ok(res.error || res.data.length === 0);
    const ins = await anon.from('comparisons').insert({ item_a: {}, item_b: {}, winner: 'A', saving_pct: 1 });
    assert.ok(ins.error);
  });

  test('삭제 요청은 Origin이 있어야 하고, 이상한 id는 404', async () => {
    const noOrigin = await fetch(`${base}/api/history/1`, {
      method: 'DELETE', headers: { Cookie: users.A.cookie, 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(noOrigin.status, 403);
    for (const id of ['abc', '0', '-1', '1.5', '9'.repeat(30)]) {
      assert.equal((await remove('A', id)).status, 404, id);
    }
    assert.equal((await list('A', '?before=abc')).status, 400);
  });

  test(`사용자당 ${KEEP_PER_USER}개 보관: 넘으면 오래된 것부터 삭제, 목록은 ${PAGE_SIZE}개씩`, async () => {
    // B의 기록을 비우고 오래된 기록 100개를 직접 채운다
    await admin.from('comparisons').delete().eq('user_id', users.B.id);
    const now = Date.now();
    const rows = Array.from({ length: KEEP_PER_USER }, (_, i) => ({
      user_id: users.B.id,
      item_a: { ...A_ITEM, name: `old${i}` },
      item_b: B_ITEM,
      winner: 'B',
      saving_pct: 5,
      created_at: new Date(now - (KEEP_PER_USER - i) * 60_000).toISOString(), // old0이 가장 오래됨
    }));
    const filled = await admin.from('comparisons').insert(rows);
    assert.equal(filled.error, null);

    const res = await save('B', { a: { ...A_ITEM, name: 'newest' }, b: B_ITEM });
    assert.equal(res.status, 201);

    const { count } = await admin.from('comparisons').select('id', { count: 'exact', head: true }).eq('user_id', users.B.id);
    assert.equal(count, KEEP_PER_USER);

    const page1 = await list('B');
    assert.equal(page1.data.items.length, PAGE_SIZE);
    assert.equal(page1.data.more, true);
    assert.equal(page1.data.items[0].a.name, 'newest');
    const last = page1.data.items.at(-1).id;
    const page2 = await list('B', `?before=${last}`);
    assert.equal(page2.data.items.length, KEEP_PER_USER - PAGE_SIZE);
    assert.equal(page2.data.more, false);
    const names = [...page1.data.items, ...page2.data.items].map((item) => item.a.name);
    assert.ok(!names.includes('old0'), '가장 오래된 기록이 지워짐');
    assert.ok(names.includes('old1'));
  });

  test('계정을 지우면 기록도 함께 지워짐(on delete cascade)', async () => {
    const temp = await call('/api/auth/signup', { method: 'POST', body: { nickname: `${prefix}c`, password: PASSWORD, question: 1, answer: '나비' } });
    const cookie = temp.setCookies.map((c) => c.split(';')[0]).join('; ');
    const saved = await call('/api/history', { method: 'POST', cookie, body: { a: A_ITEM, b: B_ITEM } });
    assert.equal(saved.status, 201);
    const { data: profile } = await admin.from('profiles').select('id').eq('nickname_normalized', `${prefix}c`).single();
    await admin.auth.admin.deleteUser(profile.id);
    const { count } = await admin.from('comparisons').select('id', { count: 'exact', head: true }).eq('user_id', profile.id);
    assert.equal(count, 0);
  });
});
