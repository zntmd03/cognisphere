/**
 * RL (Reinforcement Learning) User ID Resolver
 * 
 * RL 시스템에서 사용할 일관된 사용자 ID를 제공합니다.
 * 계정별 개인화를 위해 로그인된 사용자는 항상 auth UID를 사용합니다.
 * 
 * 규칙:
 * 1. 로그인된 상태면 무조건 authUser.id/uid/userId 사용 (계정별 분리)
 * 2. 세션 사용자가 있으면 sessionUser.id/uid 사용
 * 3. 둘 다 없으면 게스트 세션 ID 사용 (sessionStorage)
 * 4. localStorage의 전역 rlUserId는 더 이상 사용하지 않음 (계정 전환 문제 방지)
 */

const RL_USER_ID_KEY = 'rlUserId'; // 레거시 키 (마이그레이션용으로만 사용)

// 기존 전역 rlUserId 제거 (1회 실행)
try {
  const legacyRLUserId = localStorage.getItem(RL_USER_ID_KEY);
  if (legacyRLUserId) {
    localStorage.removeItem(RL_USER_ID_KEY);
    console.log('[RLUserId] 기존 전역 rlUserId 제거됨 (마이그레이션):', legacyRLUserId);
  }
} catch (e) {
  // 무시
}

/**
 * 세션별 고유 ID 생성 (계정이 없을 때 사용)
 * @returns {string} 세션별 고유 ID
 */
function generateSessionId() {
  const SESSION_ID_KEY = 'anonSessionId';
  try {
    let sessionId = sessionStorage.getItem(SESSION_ID_KEY);
    if (!sessionId) {
      // 세션별 고유 ID 생성 (타임스탬프 + 랜덤)
      sessionId = `anon_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
      sessionStorage.setItem(SESSION_ID_KEY, sessionId);
      console.log('[RLUserId] 새 세션 ID 생성:', sessionId);
    }
    return sessionId;
  } catch (e) {
    console.warn('[RLUserId] sessionStorage 접근 실패, 임시 ID 생성:', e);
    // sessionStorage 실패 시에도 고유값 반환
    return `anon_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }
}

/**
 * RL용 사용자 ID를 가져오거나 생성합니다
 * 계정별 개인화를 위해 로그인된 사용자는 항상 auth UID를 사용합니다.
 * 
 * @param {Object} authUser - 인증된 사용자 객체 (useAuth()에서 가져온 user)
 * @param {Object} sessionUser - 세션 사용자 객체 (rlParams 등에서 가져온 사용자)
 * @returns {string} RL용 사용자 ID (항상 유효한 값 반환, null 없음)
 */
export function getRLUserId(authUser = null, sessionUser = null) {
  // 1) 로그인 유저가 있으면 무조건 그 UID 사용 (가장 중요 - 계정별 분리)
  const authUid = authUser?.id || authUser?.uid || authUser?.userId;
  if (authUid) {
    console.log('[RLUserId] ✅ Auth UID 사용 (계정별 분리):', authUid);
    return authUid;
  }

  // 2) 세션 유저가 있으면 사용 (선택)
  const sessionUid = sessionUser?.id || sessionUser?.uid || sessionUser?.userId;
  if (sessionUid) {
    console.log('[RLUserId] Session user ID 사용:', sessionUid);
    return sessionUid;
  }

  // 3) 둘 다 없으면 게스트 세션 ID
  const anon = generateSessionId();
  console.warn('[RLUserId] 사용자 ID 없음 → anon 세션 ID 사용:', anon);
  return anon;
}

/**
 * RL User ID를 명시적으로 설정합니다 (관리자/디버깅용)
 * 주의: 이 함수는 더 이상 사용하지 않는 것을 권장합니다.
 * 계정별 개인화를 위해 getRLUserId()가 auth UID를 자동으로 사용합니다.
 * 
 * @param {string} userId - 설정할 사용자 ID
 * @deprecated 계정별 개인화를 위해 사용하지 않는 것을 권장
 */
export function setRLUserId(userId) {
  console.warn('[RLUserId] ⚠️ setRLUserId는 더 이상 권장되지 않습니다. getRLUserId()가 auth UID를 자동으로 사용합니다.');
  // 더 이상 localStorage에 저장하지 않음 (계정 전환 문제 방지)
}

/**
 * RL User ID를 삭제합니다 (리셋용)
 * 주의: 이 함수는 레거시 localStorage 키를 제거합니다.
 * 새로운 로직에서는 getRLUserId()가 auth UID를 자동으로 사용하므로
 * 이 함수를 호출할 필요가 없습니다.
 */
export function clearRLUserId() {
  try {
    localStorage.removeItem(RL_USER_ID_KEY);
    console.log('[RLUserId] 레거시 RL User ID 삭제됨');
  } catch (e) {
    console.warn('[RLUserId] localStorage 삭제 실패:', e);
  }
}

/**
 * 현재 저장된 RL User ID를 가져옵니다 (생성하지 않음)
 * 주의: 새로운 로직에서는 localStorage를 사용하지 않으므로
 * 이 함수는 항상 null을 반환합니다.
 * 
 * @returns {string|null} 항상 null (레거시 지원용)
 * @deprecated 새로운 로직에서는 사용하지 않음
 */
export function getStoredRLUserId() {
  // 새로운 로직에서는 localStorage를 사용하지 않음
  return null;
}

