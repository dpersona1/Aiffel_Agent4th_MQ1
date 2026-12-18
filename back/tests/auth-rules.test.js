import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNickname, checkNickname, checkPassword, checkRecovery, normalizeAnswer } from '../../shared/auth-rules.js';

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

test('비밀번호 규칙: 4~8자, 숫자만·영문만·섞어도 됨, 띄어쓰기 안 됨', () => {
  assert.equal(checkPassword('1234'), null);
  assert.equal(checkPassword('abcd'), null);
  assert.equal(checkPassword('ab12!@cd'), null); // 8자
  assert.ok(checkPassword('123')); // 3자
  assert.ok(checkPassword('123456789')); // 9자
  assert.ok(checkPassword('12 34'));
  assert.ok(checkPassword(''));
});

test('비밀번호 찾기 질문: 목록의 질문 + 답 1~30자, 답은 공백·대소문자 무시', () => {
  assert.equal(checkRecovery(1, '나비'), null);
  assert.ok(checkRecovery(0, '나비'));
  assert.ok(checkRecovery(99, '나비'));
  assert.ok(checkRecovery(1, '   '));
  assert.ok(checkRecovery(1, 'a'.repeat(31)));
  assert.equal(normalizeAnswer(' Na Bi '), normalizeAnswer('nabi'));
});
