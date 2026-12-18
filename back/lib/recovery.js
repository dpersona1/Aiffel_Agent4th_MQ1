// 비밀번호 관련 도우미 (서버 전용)
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { normalizeAnswer } from '../../shared/auth-rules.js';

const scryptAsync = promisify(scrypt);

/**
 * Supabase Auth는 비밀번호를 6자 이상(우리 설정은 8자+영문·숫자)만 받는다.
 * 사용자 비밀번호는 4~8자라서, 정해진 앞글자를 붙여 Supabase에 넘긴다.
 * 앞글자는 모두에게 같으므로 강도는 사용자 비밀번호 그대로다(약해지지도 강해지지도 않음).
 */
export const toAuthPassword = (password) => `gsn-Pw1:${password}`;

/** 질문 답 → "scrypt$소금$값" (답 원문은 저장하지 않는다) */
export async function hashAnswer(answer) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(normalizeAnswer(answer), salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

/** 저장된 값과 답이 맞는지. 저장값이 없거나 망가졌으면 false */
export async function verifyAnswer(answer, stored) {
  const [kind, saltB64, hashB64] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !saltB64 || !hashB64) {
    await scryptAsync('dummy', 'dummy-salt', 32); // 응답 시간을 비슷하게
    return false;
  }
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scryptAsync(normalizeAnswer(answer), Buffer.from(saltB64, 'base64'), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
