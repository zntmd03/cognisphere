// 게임플레이 로깅 서비스 (실험/리포트용 데이터 수집)
import axiosInstance from './axiosInstance';

/**
 * 게임플레이 요약 데이터 저장
 * @param {Object} gameplayData - 게임플레이 데이터
 * @returns {Promise<Object>} 저장 결과
 */
export async function logGameplay(gameplayData) {
  try {
    const res = await axiosInstance.post('/gameplay/log', gameplayData);
    return res.data;
  } catch (error) {
    console.error('Error logging gameplay:', error);
    // 로깅 실패해도 게임 진행에는 영향 없음
    return { success: false, error: error.message };
  }
}

/**
 * 사용자 통계 조회
 * @param {string} userId - 사용자 ID
 * @returns {Promise<Object>} 통계 데이터
 */
export async function getUserGameplayStats(userId) {
  try {
    const res = await axiosInstance.get(`/gameplay/stats/${userId}`);
    return res.data;
  } catch (error) {
    console.error('Error getting user stats:', error);
    throw error;
  }
}

