// Supabase 클라이언트 3종 (서버 전용 — 브라우저에는 어떤 키도 보내지 않는다)
// - admin: 비밀 키(service role). 인증 사용자 생성·삭제, profiles 쓰기, 닉네임 조회에만 쓴다(TECH_SPEC §4-2).
// - auth : 공개 키. 비밀번호 로그인·토큰 갱신·토큰 검증용. 요청마다 새로 만들어 상태를 공유하지 않는다.
// - user : 공개 키 + 사용자 접속 토큰. DB를 사용자 권한으로 읽는다 → RLS가 그대로 적용된다.
import { createClient } from '@supabase/supabase-js';

const noPersist = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

export function createSupabase(config) {
  const admin = createClient(config.supabaseUrl, config.secretKey, noPersist);

  return {
    admin,
    auth() {
      return createClient(config.supabaseUrl, config.publishableKey, noPersist);
    },
    user(accessToken) {
      return createClient(config.supabaseUrl, config.publishableKey, {
        ...noPersist,
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
      });
    },
  };
}
