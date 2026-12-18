import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNickname, checkNickname, checkPassword, checkEmail } from '../../shared/auth-rules.js';

test('닉네임 정규화: 공백 제거·소문자·NFKC', () => {
  assert.equal(normalizeNickname('냥이 시대'), '냥이시대');
  assert.equal(normalizeNickname(' 냥이시대 '), '냥이시대');
  assert.equal(normalizeNickname('Nyang Cat'), 'nyangcat');
  assert.equal(normalizeNickname('ＮＹＡＮＧ'), 'nyang'); // 전각 → 반각
});

test('닉네임 규칙: 2~20자, 허용 문자만', () => {
  assert.equal(checkNickname('냥이'), null);
  assert.equal(checkNickname('냥이 시대_01-a'), null);
  assert.ok(checkNickname('냥'));
  assert.ok(checkNickname('  냥  '));
  assert.ok(checkNickname('가'.repeat(21)));
  assert.ok(checkNickname('냥이🐱'));
  assert.ok(checkNickname('<script>'));
  assert.equal(checkNickname('a b'), null); // 정규화 키 'ab'(2자)
});

test('비밀번호 규칙: 8자 이상, 영문+숫자', () => {
  assert.equal(checkPassword('abcd1234'), null);
  assert.ok(checkPassword('abc1234')); // 7자
  assert.ok(checkPassword('12345678')); // 숫자만
  assert.ok(checkPassword('abcdefgh')); // 영문만
  assert.ok(checkPassword('a1'.repeat(37))); // 74자
});

test('이메일은 선택, 넣으면 형식 확인', () => {
  assert.equal(checkEmail(''), null);
  assert.equal(checkEmail('  '), null);
  assert.equal(checkEmail('cat@example.com'), null);
  assert.ok(checkEmail('cat@'));
  assert.ok(checkEmail('cat example.com'));
});
