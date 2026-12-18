// M2 인증 테스트 — 로컬 Supabase(Docker)에 대해 실행한다.
// 준비: `npx.cmd supabase start --workdir DB` + back/.env. 없으면 건너뛴다.
// 테스트가 만든 사용자는 마지막에 모두 지운다.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { loadEnvFile, readConfig } from '../lib/config.js';
import { createApp } from '../app.js';

loadEnvFile();
const config = readConfig();
const skip = config.missing.length > 0 ? '로컬 Supabase 설정(back/.env)이 없어 건너뜀' : false;

const PASSWORD = `p${randomBytes(3).toString('hex')}`; // 4~8자(7자), 실행마다 다름 → 로그 검사에 사용
const ANSWER = `답${randomBytes(3).toString('hex')}`; // 비밀번호 찾기 답, 로그 검사에도 사용
const prefix = `t${randomBytes(3).toString('hex').replace(/\d/g, (d) => 'abcdefghij'[d])}`; // 영문 소문자 7자
const nick = (suffix) => `${prefix}${suffix}`;
const toFullWidth = (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

const LOGIN_FAILED = '닉네임 또는 비밀번호가 맞지 않아요.';
const noPersist = { auth: { persistSession: false, autoRefreshToken: false } };

let server;
let base;
let origin;
let admin;
const logs = [];
const originalConsole = {};

function cookieHeader(setCookies) {
  return setCookies.map((c) => c.split(';')[0]).join('; ');
}
function cookieValue(setCookies, name) {
  const found = setCookies.find((c) => c.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.split(';')[0].slice(name.length + 1)) : '';
}

async function call(path, { method = 'GET', body, cookie, headers = {}, baseUrl = base } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(method === 'GET' ? {} : { Origin: origin, 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const textBody = await response.text();
  let data = null;
  try { data = JSON.parse(textBody); } catch { /* JSON 아님 */ }
  return { status: response.status, data, text: textBody, setCookies: response.headers.getSetCookie(), headers: response.headers };
}

const signup = (nickname, password = PASSWORD, extra = {}) => call('/api/auth/signup', { method: 'POST', body: { nickname, password, question: 1, answer: ANSWER, ...extra } });
const reset = (body) => call('/api/auth/reset', { method: 'POST', body });
const login = (nickname, password = PASSWORD) => call('/api/auth/login', { method: 'POST', body: { nickname, password } });

function listen(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
}

describe('M2 인증 (로컬 Supabase)', { skip }, () => {
  before(async () => {
    for (const level of ['log', 'warn', 'error', 'info']) {
      originalConsole[level] = console[level];
      console[level] = (...args) => { logs.push(args.map(String).join(' ')); };
    }
    server = await listen(createApp(config, { rateLimit: { max: 1000 } }));
    base = `http://127.0.0.1:${server.address().port}`;
    origin = base;
    admin = createClient(config.supabaseUrl, config.secretKey, noPersist);
  });

  after(async () => {
    server?.close();
    // 이 실행에서 만든 사용자 정리
    const { data } = await admin.from('profiles').select('id').like('nickname_normalized', `${prefix}%`);
    for (const row of data ?? []) await admin.auth.admin.deleteUser(row.id);
    Object.assign(console, originalConsole);
  });

  test('가입 → 바로 로그인(쿠키) → 내 정보 → 로그아웃 → 이전 토큰 거절', async () => {
    const res = await signup(nick('냥이'));
    assert.equal(res.status, 201);
    assert.deepEqual(res.data, { nickname: nick('냥이') });
    assert.ok(!res.text.includes('users.invalid'), '내부 이메일이 응답에 나오면 안 됨');

    // 쿠키 속성: HttpOnly, Secure, SameSite=Lax
    assert.equal(res.setCookies.length, 2);
    for (const c of res.setCookies) {
      assert.match(c, /HttpOnly/i);
      assert.match(c, /Secure/i);
      assert.match(c, /SameSite=Lax/i);
      assert.match(c, /Path=\/api/i);
    }
    const cookie = cookieHeader(res.setCookies);

    const me = await call('/api/auth/me', { cookie });
    assert.equal(me.status, 200);
    assert.deepEqual(me.data, { nickname: nick('냥이') });
    assert.ok(!me.text.includes('users.invalid'));

    const out = await call('/api/auth/logout', { method: 'POST', body: {}, cookie });
    assert.equal(out.status, 200);
    assert.ok(out.setCookies.some((c) => c.startsWith('gs_at=;')), '쿠키 삭제');

    // 로그아웃 뒤 예전 쿠키(접속·갱신 토큰 둘 다)로는 안 됨 → 서버 쪽 세션도 끝남
    const again = await call('/api/auth/me', { cookie });
    assert.equal(again.status, 401);
  });

  test('같은 닉네임(공백·대소문자·전각만 다름)은 두 번째 가입 거절', async () => {
    assert.equal((await signup(nick('ab 냥'))).status, 201);
    for (const variant of [nick('ab 냥'), nick('ab냥'), ` ${nick('a b냥')} `, nick('AB냥').toUpperCase(), toFullWidth(nick('ab')) + '냥']) {
      const res = await signup(variant);
      assert.equal(res.status, 409, `거절돼야 함: "${variant}"`);
      assert.equal(res.data.error, '이미 사용 중인 닉네임이에요.');
    }
  });

  test('동시에 같은 닉네임 가입 2건 → 1건만 성공, 남는 인증 사용자 없음', async () => {
    const countUsers = async () => (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.length;
    const beforeCount = await countUsers();
    const name = nick('동시');
    const results = await Promise.all([signup(name), signup(name), signup(name)]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409]);
    const { data } = await admin.from('profiles').select('id').eq('nickname_normalized', name);
    assert.equal(data.length, 1);
    assert.equal(await countUsers(), beforeCount + 1, '실패한 가입의 인증 사용자는 정리돼야 함');
  });

  test('로그인: 표시 닉네임 그대로 반환, 띄어쓰기만 다른 닉네임으로도 로그인', async () => {
    assert.equal((await signup(nick('Cat 01'))).status, 201);
    const ok = await login(nick('cat01'));
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.data, { nickname: nick('Cat 01') });
    assert.equal(ok.setCookies.length, 2);
  });

  test('없는 닉네임 / 틀린 비밀번호 / 빈 칸 → 같은 공통 문구(401), 서버 오류 없음', async () => {
    assert.equal((await signup(nick('로그인'))).status, 201);
    const cases = [
      await login(nick('없는사람')),
      await login(nick('로그인'), 'wrongpass123'),
      await login('', ''),
      await login(nick('로그인'), ''),
      await login('   ', PASSWORD),
      await call('/api/auth/login', { method: 'POST', body: {} }),
      await call('/api/auth/login', { method: 'POST', body: { nickname: 123, password: ['x'] } }),
    ];
    for (const res of cases) {
      assert.equal(res.status, 401);
      assert.deepEqual(res.data, { error: LOGIN_FAILED });
      assert.equal(res.setCookies.length, 0);
    }
  });

  test('비밀번호·닉네임 규칙 위반 → 서버에서 가입 거절(400)', async () => {
    const bad = [
      [nick('pw1'), '123'], // 3자
      [nick('pw2'), '123456789'], // 9자
      [nick('pw3'), '12 34'], // 띄어쓰기
      ['a', PASSWORD], // 1자
      ['가'.repeat(21), PASSWORD], // 21자
      [`${prefix}😀`, PASSWORD], // 이모지
      [`${prefix}<b>`, PASSWORD], // 특수문자
    ];
    for (const [nickname, password] of bad) {
      const res = await signup(nickname, password);
      assert.equal(res.status, 400, `거절돼야 함: ${nickname}`);
      assert.equal(typeof res.data.error, 'string');
    }
    assert.equal((await signup(nick('질문'), PASSWORD, { question: 99 })).status, 400, '없는 질문');
    assert.equal((await signup(nick('답'), PASSWORD, { answer: '  ' })).status, 400, '빈 답');
    assert.equal((await signup(nick('숫자만'), '1234')).status, 201, '숫자 4자 비밀번호 가능');
    assert.equal((await login(nick('숫자만'), '1234')).status, 200);
  });

  test('Supabase Auth 설정도 약한 비밀번호와 공개 가입 경로를 막는다', async () => {
    const weak = await admin.auth.admin.createUser({ email: `u-weak-${prefix}@users.invalid`, password: 'abcdefgh', email_confirm: true });
    assert.ok(weak.error, '영문만 비밀번호는 Supabase Auth에서도 거절');
    if (weak.data?.user) await admin.auth.admin.deleteUser(weak.data.user.id);

    const publicClient = createClient(config.supabaseUrl, config.publishableKey, noPersist);
    const direct = await publicClient.auth.signUp({ email: `u-direct-${prefix}@users.invalid`, password: `Strong${PASSWORD}9` });
    assert.ok(direct.error, '공개 키로 직접 가입하는 길은 막혀 있어야 함');
  });

  test('비밀번호 찾기: 질문·답이 맞으면 새 비밀번호로 바뀌고 로그인, 틀리면 같은 401 문구', async () => {
    const name = nick('찾기');
    const first = await signup(name);
    assert.equal(first.status, 201);
    const oldCookie = cookieHeader(first.setCookies);

    const FAIL = '닉네임, 질문 또는 답이 맞지 않아요.';
    for (const body of [
      { nickname: name, question: 1, answer: '틀린답', password: '5678' },
      { nickname: name, question: 2, answer: ANSWER, password: '5678' }, // 다른 질문
      { nickname: nick('없는사람'), question: 1, answer: ANSWER, password: '5678' },
    ]) {
      const res = await reset(body);
      assert.equal(res.status, 401);
      assert.deepEqual(res.data, { error: FAIL });
      assert.equal(res.setCookies.length, 0);
    }
    assert.equal((await reset({ nickname: name, question: 1, answer: ANSWER, password: '12' })).status, 400, '새 비밀번호도 규칙 검사');
    assert.equal((await login(name)).status, 200, '실패한 시도로는 비밀번호가 안 바뀜');

    // 답은 띄어쓰기·대소문자를 무시
    const ok = await reset({ nickname: name.toUpperCase(), question: 1, answer: ` ${ANSWER.toUpperCase()} `, password: '5678' });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.nickname, name);
    assert.ok(cookieValue(ok.setCookies, 'gs_at'), '바로 로그인 쿠키');
    assert.equal((await login(name)).status, 401, '예전 비밀번호는 안 됨');
    assert.equal((await login(name, '5678')).status, 200, '새 비밀번호로 로그인');
    assert.equal((await call('/api/auth/me', { cookie: oldCookie })).status, 401, '다른 기기의 예전 로그인은 끊김');

    // 답(해시)은 로그인한 본인도 읽을 수 없다
    const asMe = createClient(config.supabaseUrl, config.publishableKey, {
      ...noPersist, global: { headers: { Authorization: `Bearer ${cookieValue(ok.setCookies, 'gs_at')}` } },
    });
    const hidden = await asMe.from('profiles').select('recovery_hash');
    assert.ok(hidden.error, '본인 토큰으로 recovery_hash 조회 불가');
    const { data: row } = await admin.from('profiles').select('recovery_hash').eq('nickname_normalized', name).single();
    assert.ok(row.recovery_hash.startsWith('scrypt$') && !row.recovery_hash.includes(ANSWER), '답 원문은 저장 안 함');
  });

  test('로그인 없이 보호 API → 401, 망가진 쿠키도 401', async () => {
    assert.equal((await call('/api/auth/me')).status, 401);
    assert.equal((await call('/api/auth/logout', { method: 'POST', body: {} })).status, 401);
    const broken = await call('/api/auth/me', { cookie: 'gs_at=abc.def.ghi; gs_rt=nope' });
    assert.equal(broken.status, 401);
    assert.deepEqual(broken.data, { error: '로그인이 필요해요.' });
  });

  test('접속 토큰이 안 맞으면 갱신 토큰으로 자동 갱신', async () => {
    const res = await signup(nick('갱신'));
    const refreshToken = cookieValue(res.setCookies, 'gs_rt');
    const me = await call('/api/auth/me', { cookie: `gs_at=expired.token.value; gs_rt=${encodeURIComponent(refreshToken)}` });
    assert.equal(me.status, 200);
    assert.equal(me.data.nickname, nick('갱신'));
    assert.equal(me.setCookies.length, 2, '새 토큰을 쿠키로 다시 줌');
    assert.notEqual(cookieValue(me.setCookies, 'gs_rt'), refreshToken);
  });

  test('profiles RLS: 내 행만 보이고, 쓰기·익명 읽기는 안 됨', async () => {
    const a = await signup(nick('알이'));
    assert.equal((await signup(nick('비이'))).status, 201);
    const tokenA = cookieValue(a.setCookies, 'gs_at');

    const asA = createClient(config.supabaseUrl, config.publishableKey, {
      ...noPersist, global: { headers: { Authorization: `Bearer ${tokenA}` } },
    });
    const all = await asA.from('profiles').select('nickname');
    assert.equal(all.error, null);
    assert.deepEqual(all.data.map((r) => r.nickname), [nick('알이')]);

    const insert = await asA.from('profiles').insert({ id: crypto.randomUUID(), nickname: 'zz', nickname_normalized: 'zz' });
    assert.ok(insert.error, '사용자 토큰으로는 profiles에 쓸 수 없음');
    const update = await asA.from('profiles').update({ nickname: '바꿈' }).eq('nickname_normalized', nick('알이')).select();
    assert.ok(update.error || update.data.length === 0, '사용자 토큰으로 수정 불가');

    const anon = createClient(config.supabaseUrl, config.publishableKey, noPersist);
    const anonRead = await anon.from('profiles').select('nickname');
    assert.ok(anonRead.error || anonRead.data.length === 0, '로그인 안 한 사람은 아무것도 못 봄');
  });

  test('CSRF 방어: Origin 없음·다른 사이트 → 403, JSON 아님 → 415, 20KB 초과 → 413', async () => {
    const noOrigin = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(noOrigin.status, 403);
    const evil = await call('/api/auth/login', { method: 'POST', body: {}, headers: { Origin: 'https://evil.example' } });
    assert.equal(evil.status, 403);
    const form = await call('/api/auth/login', { method: 'POST', body: 'nickname=a', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    assert.equal(form.status, 415);
    const big = await call('/api/auth/signup', { method: 'POST', body: { nickname: 'x'.repeat(21 * 1024), password: PASSWORD } });
    assert.equal(big.status, 413);
    assert.equal(big.data.error, '보낸 내용이 너무 커요.');
    const broken = await call('/api/auth/login', { method: 'POST', body: '{"nickname":' });
    assert.equal(broken.status, 400);
  });

  test('보안 헤더(CSP 등)가 화면과 API에 붙는다', async () => {
    const page = await call('/');
    assert.equal(page.status, 200);
    const csp = page.headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('x-powered-by'), null);
    const health = await call('/api/health');
    assert.deepEqual(health.data, { ok: true });
    assert.equal(health.headers.get('cache-control'), 'no-store');
    const missing = await call('/api/nothing');
    assert.equal(missing.status, 404);
    assert.equal(typeof missing.data.error, 'string');
  });

  test('로그인 11번 연속 실패 → 요청 제한(429)', async () => {
    const limited = await listen(createApp(config)); // 기본 제한(15분 10회)
    const limitedBase = `http://127.0.0.1:${limited.address().port}`;
    const saveOrigin = origin;
    origin = limitedBase;
    try {
      const statuses = [];
      for (let i = 0; i < 11; i += 1) {
        const res = await call('/api/auth/login', { method: 'POST', body: { nickname: nick('제한'), password: 'wrong1234' }, baseUrl: limitedBase });
        statuses.push(res.status);
      }
      assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
      assert.equal(statuses[10], 429);
    } finally {
      origin = saveOrigin;
      limited.close();
    }
  });

  test('비밀번호·토큰이 서버 로그에 찍히지 않는다', () => {
    const joined = logs.join('\n');
    assert.ok(!joined.includes(PASSWORD), '비밀번호가 로그에 있음');
    assert.ok(!joined.includes(ANSWER), '질문 답이 로그에 있음');
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(joined), '토큰이 로그에 있음');
    assert.ok(!joined.includes(config.secretKey), '비밀 키가 로그에 있음');
  });
});
