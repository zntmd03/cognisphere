// RL (Reinforcement Learning) API Service
import axiosInstance from './axiosInstance';
import { toBackendGameId } from './gameIdMapper';

// RL API 엔드포인트 상수
export const RL_API = {
  // 세션 관리
  SESSION_START: '/rl/session/start',
  SESSION_END: '/rl/session/end',
  
  // 게임 추천
  RECOMMEND: '/rl/recommend',
  
  // 피드백 (자동 처리됨)
  FEEDBACK: '/rl/feedback',
  GAMEPLAY_LOG: '/rl/gameplay/log',
  
  // 모니터링
  STATISTICS: '/rl/statistics',
  HEALTH: '/rl/health'
};

/**
 * RL 세션을 시작합니다
 * @param {string} userId - 사용자 ID
 * @returns {Promise<{sessionId: string}>} 세션 ID
 */
export const startRLSession = async (userId) => {
  try {
    const response = await axiosInstance.post(RL_API.SESSION_START, {
      uid: userId
    });
    return {
      sessionId: response.data.sessionId,
      success: true
    };
  } catch (error) {
    console.error('Error starting RL session:', error);
    return {
      sessionId: null,
      success: false,
      error: error.message
    };
  }
};

/**
 * RL 세션을 종료합니다
 * @param {string} sessionId - 세션 ID
 * @returns {Promise<{success: boolean}>} 성공 여부
 */
export const endRLSession = async (sessionId) => {
  try {
    const response = await axiosInstance.post(RL_API.SESSION_END, {
      sessionId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error ending RL session:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * 게임 추천을 요청합니다
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - 세션 ID
 * @returns {Promise<{recommendedGame: string, eventId: string, confidence: number}>} 추천 결과
 */
export const getGameRecommendation = async (userId, sessionId) => {
  try {
    const response = await axiosInstance.post(RL_API.RECOMMEND, {
      uid: userId,
      sessionId
    });
    return {
      recommendedGame: response.data.recommended, // 'number_logic' 또는 'speed_listening'
      eventId: response.data.eventId,
      confidence: response.data.confidence,
      success: true
    };
  } catch (error) {
    console.error('Error getting game recommendation:', error);
    return {
      recommendedGame: null,
      eventId: null,
      confidence: 0,
      success: false,
      error: error.message
    };
  }
};

/**
 * RL 피드백을 전송합니다 (자동 처리됨)
 * @param {Object} feedbackData - 피드백 데이터
 * @returns {Promise<{success: boolean}>} 성공 여부
 */
export const sendRLFeedback = async (feedbackData) => {
  try {
    const response = await axiosInstance.post(RL_API.FEEDBACK, feedbackData);
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error sending RL feedback:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * 게임플레이 로그를 전송합니다
 * @param {Object} gameplayData - 게임플레이 데이터
 * @returns {Promise<{success: boolean}>} 성공 여부
 */
export const sendGameplayLog = async (gameplayData) => {
  try {
    // 게임 타입을 백엔드 표준 형식으로 변환
    const normalizedData = {
      ...gameplayData,
      gameType: toBackendGameId(gameplayData.gameType) || gameplayData.gameType
    };
    console.log('📝 Sending gameplay log with normalized gameType:', normalizedData.gameType);
    
    const response = await axiosInstance.post(RL_API.GAMEPLAY_LOG, normalizedData);
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error sending gameplay log:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * RL 통계를 조회합니다
 * @returns {Promise<{statistics: Object}>} RL 통계
 */
export const getRLStatistics = async () => {
  try {
    const response = await axiosInstance.get(RL_API.STATISTICS);
    return {
      statistics: response.data.statistics,
      success: true
    };
  } catch (error) {
    console.error('Error getting RL statistics:', error);
    return {
      statistics: null,
      success: false,
      error: error.message
    };
  }
};

/**
 * RL 시스템 상태를 확인합니다
 * @returns {Promise<{healthy: boolean}>} 시스템 상태
 */
export const checkRLHealth = async () => {
  try {
    const response = await axiosInstance.get(RL_API.HEALTH);
    // 백엔드는 {success, status, service}를 반환하므로 success로 판단
    const isHealthy = response.data.success === true && response.data.status === 'healthy';
    return {
      healthy: isHealthy,
      success: true
    };
  } catch (error) {
    console.error('Error checking RL health:', error);
    return {
      healthy: false,
      success: false,
      error: error.message
    };
  }
};

/**
 * Number Logic 게임을 RL 파라미터와 함께 시작합니다
 * @param {string} difficulty - 게임 난이도
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 게임 데이터
 */
export const startNumberLogicGameWithRL = async (difficulty, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post('/number-logic/new-problem', {
      difficulty,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error starting Number Logic game with RL:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Number Logic 게임 답안을 RL 파라미터와 함께 제출합니다
 * @param {number} answer - 사용자 답안
 * @param {number} correctAnswer - 정답
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 결과 데이터
 */
export const submitNumberLogicAnswerWithRL = async (answer, correctAnswer, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post('/number-logic/check-answer', {
      answer,
      correct_answer: correctAnswer,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error submitting Number Logic answer with RL:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Speed Listening 게임을 RL 파라미터와 함께 시작합니다
 * @param {string} difficulty - 게임 난이도
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 게임 데이터
 */
export const startSpeedListeningGameWithRL = async (difficulty, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post('/speed-listening/new-game', {
      difficulty,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error starting Speed Listening game with RL:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Speed Listening 게임 답안을 RL 파라미터와 함께 제출합니다
 * @param {Array} answer - 사용자 답안 배열
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 결과 데이터
 */
export const submitSpeedListeningAnswerWithRL = async (answer, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post('/speed-listening/check-answer', {
      answer,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error submitting Speed Listening answer with RL:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

// ===== 모든 게임을 위한 범용 RL 함수들 =====

/**
 * 범용 게임 시작 함수 (RL 파라미터 포함)
 * @param {string} gameType - 게임 타입 (프론트엔드 형식 가능)
 * @param {Object} gameParams - 게임별 파라미터
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 게임 데이터
 */
export const startGameWithRL = async (gameType, gameParams, userId, sessionId, eventId) => {
  try {
    // 게임 타입을 백엔드 표준 형식으로 변환
    // 단, API 엔드포인트는 프론트엔드 라우팅용이므로 원본 유지
    // 로그 저장 시에만 백엔드 형식 사용
    const response = await axiosInstance.post(`/${gameType}/start`, {
      ...gameParams,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error(`Error starting ${gameType} game with RL:`, error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * 범용 게임 답안 제출 함수 (RL 파라미터 포함)
 * @param {string} gameType - 게임 타입
 * @param {Object} answerData - 답안 데이터
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 결과 데이터
 */
export const submitGameAnswerWithRL = async (gameType, answerData, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post(`/${gameType}/submit`, {
      ...answerData,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error(`Error submitting ${gameType} answer with RL:`, error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * 게임 완료 로그 전송 (RL 파라미터 포함)
 * @param {string} gameType - 게임 타입
 * @param {Object} gameResult - 게임 결과 데이터
 * @param {string} userId - 사용자 ID
 * @param {string} sessionId - RL 세션 ID
 * @param {string} eventId - RL 이벤트 ID
 * @returns {Promise<Object>} 결과 데이터
 */
export const logGameCompletionWithRL = async (gameType, gameResult, userId, sessionId, eventId) => {
  try {
    const response = await axiosInstance.post(`/${gameType}/complete`, {
      ...gameResult,
      uid: userId,
      sessionId: sessionId,
      eventId: eventId
    });
    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error(`Error logging ${gameType} completion with RL:`, error);
    return {
      success: false,
      error: error.message
    };
  }
};

// ===== 게임별 특화 함수들 =====

/**
 * Number Sprint 게임 시작 (RL 파라미터 포함)
 */
export const startNumberSprintWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('speed-processing', { difficulty }, userId, sessionId, eventId);
};

/**
 * Thai Game (Memory Game) 시작 (RL 파라미터 포함)
 */
export const startThaiGameWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('memorygame', { difficulty }, userId, sessionId, eventId);
};

/**
 * Color/Shape Match 게임 시작 (RL 파라미터 포함)
 */
export const startColorShapeMatchWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('optionsformatching', { difficulty }, userId, sessionId, eventId);
};

/**
 * Memory Reflections (Writing Exercise) 시작 (RL 파라미터 포함)
 */
export const startMemoryReflectionsWithRL = async (prompt, userId, sessionId, eventId) => {
  return startGameWithRL('writingexercise', { prompt }, userId, sessionId, eventId);
};

/**
 * Connect the Memories 게임 시작 (RL 파라미터 포함)
 */
export const startConnectMemoriesWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('eventsexercise', { difficulty }, userId, sessionId, eventId);
};

/**
 * 신뢰도가 포함된 난이도 순서 조회
 * @param {string} game - 게임 타입 (프론트엔드 형식 가능)
 * @param {string} userId - 사용자 ID (필수)
 * @param {number} N - Monte-Carlo 샘플 수 (기본값: 500)
 * @returns {Promise<Object>} 난이도 순서 및 신뢰도 정보
 */
export const getDifficultyOrderingWithConfidence = async (game, userId, N = 500) => {
  try {
    // 게임 타입을 백엔드 표준 형식으로 변환
    const backendGameId = toBackendGameId(game);
    console.log('📊 Getting difficulty ordering:', { frontendGame: game, backendGame: backendGameId, userId, N });
    
    // 새로운 라우트 형식: /rl/difficulty/{uid}/{game}/ordering-with-confidence?N=500
    const response = await axiosInstance.get(
      `/rl/difficulty/${userId}/${backendGameId}/ordering-with-confidence?N=${N}`
    );
    
    console.log('✅ Difficulty ordering received:', {
      user_id: response.data.user_id,
      game: response.data.game,
      ordering_count: response.data.ordering?.length
    });
    
    return response.data;
  } catch (error) {
    console.error('Error getting difficulty ordering with confidence:', error);
    throw error;
  }
};

/**
 * Word Search 게임 시작 (RL 파라미터 포함)
 */
export const startWordSearchWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('wordsearch', { difficulty }, userId, sessionId, eventId);
};

/**
 * Single-Digit Blitz 게임 시작 (RL 파라미터 포함)
 */
export const startSingleDigitBlitzWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('singledigitblitz', { difficulty }, userId, sessionId, eventId);
};

/**
 * Memory Math 게임 시작 (RL 파라미터 포함)
 */
export const startMemoryMathWithRL = async (difficulty, userId, sessionId, eventId) => {
  return startGameWithRL('memory-math-interrupt', { difficulty }, userId, sessionId, eventId);
};
