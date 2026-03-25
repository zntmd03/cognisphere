// Q-Learning 글로벌 정책 API 서비스
import axiosInstance from './axiosInstance';

/**
 * 액션 매핑 메타 정보 조회
 * @returns {Promise<Object>} 게임, 난이도, 액션 매핑 정보
 */
export async function fetchRLMeta() {
  try {
    const res = await axiosInstance.get('/rl/global/meta');
    return res.data;
  } catch (error) {
    console.error('Error fetching RL meta:', error);
    throw error;
  }
}

/**
 * 다음 게임 추천 요청
 * @param {string} userId - 사용자 ID
 * @param {Object} context - 컨텍스트 정보
 * @param {number} context.globalRecentAccuracy - 최근 전체 정확도 (0~1)
 * @param {number} context.globalAvgReactionTimeMs - 최근 전체 평균 반응시간 (ms)
 * @param {number} context.fatigueScore - 피로도 점수 (0~1)
 * @param {number} context.hourOfDay - 시간대 (0~23, 선택사항)
 * @param {string} context.lastGameType - 마지막 게임 타입
 * @param {number} context.lastGameAccuracy - 마지막 게임 정확도 (0~1)
 * @returns {Promise<Object>} 추천 결과 {success, state, actionIndex, gameType, difficultyLevel}
 */
export async function getNextExerciseAction({ userId, context }) {
  try {
    const res = await axiosInstance.post('/rl/global/next', {
      userId,
      context,
    });
    return res.data;
  } catch (error) {
    console.error('Error getting next exercise action:', error);
    // 폴백: RL 실패 시 랜덤 게임 + medium 난이도 추천
    console.warn('⚠️ RL recommendation failed, using random fallback');
    
    // 랜덤 게임 선택 (7개 게임 중)
    const games = [
      'thai_game',
      'color_match',
      'shape_match',
      'single_digit_blitz',
      'memory_math',
      'number_logic',
      'speed_listening',
    ];
    const randomGame = games[Math.floor(Math.random() * games.length)];
    
    return {
      success: false,
      error: error.message,
      fallback: true,
      // 랜덤 게임 + medium 난이도
      gameType: randomGame,
      difficultyLevel: 1,
    };
  }
}

/**
 * Q-Learning 업데이트
 * @param {string} userId - 사용자 ID
 * @param {Object} prevState - 이전 상태
 * @param {number} actionIndex - 선택된 액션 인덱스
 * @param {string} gameType - 게임 타입
 * @param {number} difficultyLevel - 난이도 레벨
 * @param {number} episodeAccuracy - 에피소드 정확도 (0~1)
 * @param {number} episodeAvgRtMs - 에피소드 평균 반응시간 (ms)
 * @param {boolean} completed - 완료 여부
 * @param {boolean} earlyExit - 조기 종료 여부
 * @param {Object} nextContext - 다음 컨텍스트
 * @returns {Promise<Object>} 업데이트 결과 {success, reward, nextState}
 */
export async function updateGlobalRL({
  userId,
  prevState,
  actionIndex,
  gameType,
  difficultyLevel,
  episodeAccuracy,
  episodeAvgRtMs,
  completed,
  earlyExit,
  nextContext,
}) {
  try {
    const res = await axiosInstance.post('/rl/global/update', {
      userId,
      prevState,
      actionIndex,
      gameType,
      difficultyLevel,
      episodeAccuracy,
      episodeAvgRtMs,
      completed,
      earlyExit,
      nextContext,
    });
    return res.data;
  } catch (error) {
    console.error('Error updating global RL:', error);
    // 폴백: RL 업데이트 실패해도 게임은 정상 종료되도록
    // 에러를 throw하지 않고 경고만 남김
    console.warn('⚠️ RL update failed, but game completion continues normally');
    return { success: false, error: error.message };
  }
}

/**
 * Q-value 디버깅용 조회
 * @param {string} userId - 사용자 ID
 * @param {string} stateKey - 상태 키 (선택사항)
 * @returns {Promise<Object>} Q-value 정보
 */
export async function getQValues({ userId, stateKey = null }) {
  try {
    const params = { userId };
    if (stateKey) {
      params.stateKey = stateKey;
    }
    const res = await axiosInstance.get('/rl/global/debug-q', { params });
    return res.data;
  } catch (error) {
    console.error('Error getting Q values:', error);
    throw error;
  }
}

