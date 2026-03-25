/**
 * 게임 식별자 매핑 유틸리티
 * 프론트엔드와 백엔드 간 게임 ID 불일치를 해결하기 위한 매핑
 */

/**
 * 프론트엔드 게임 ID → 백엔드 표준 게임 ID 매핑
 */
export const GAME_ID_MAP = {
  // 하이픈 형식 → 언더스코어 형식
  'color-match': 'color_shape_match',
  'shape-match': 'shape_match',
  'single-digit-blitz': 'single_digit_blitz',
  'word-search': 'word_search',
  'speed-processing': 'speed_processing',
  'number-sprint': 'speed_processing', // number_sprint는 speed_processing으로 매핑
  'speed-listening': 'speed_listening',
  'number-logic': 'number_logic',
  'events-exercise': 'connect_the_memories',
  'memory-math-interrupt': 'memory_math',
  
  // 이미 언더스코어 형식인 경우 (그대로 유지)
  'memorygame': 'thai_game',
  'thai_game': 'thai_game',
  'optionsformatching': 'color_shape_match',
  'writingexercise': 'memory_reflection',
  'wordsearch': 'word_search',
  'singledigitblitz': 'single_digit_blitz',
  'eventsexercise': 'connect_the_memories',
  'connect_the_memories': 'connect_the_memories',
  'memory_math': 'memory_math',
  'memory_reflection': 'memory_reflection',
  'color_shape_match': 'color_shape_match',
  'single_digit_blitz': 'single_digit_blitz',
  'word_search': 'word_search',
  'speed_listening': 'speed_listening',
  'number_logic': 'number_logic',
  'speed_processing': 'speed_processing',
};

/**
 * 백엔드 표준 게임 ID로 변환
 * @param {string} frontendGameId - 프론트엔드 게임 ID
 * @returns {string} 백엔드 표준 게임 ID
 */
export const toBackendGameId = (frontendGameId) => {
  if (!frontendGameId) return null;
  
  // 매핑에 있으면 변환, 없으면 그대로 반환 (이미 백엔드 형식일 수 있음)
  return GAME_ID_MAP[frontendGameId] || frontendGameId;
};

/**
 * 프론트엔드 라우팅용 게임 ID로 변환 (UI 표시용)
 * @param {string} backendGameId - 백엔드 게임 ID
 * @returns {string} 프론트엔드 라우팅용 게임 ID
 */
export const toFrontendRoute = (backendGameId) => {
  if (!backendGameId) return null;
  
  // 역매핑 (라우팅용)
  const reverseMap = {
    'color_shape_match': 'color-match',
    'shape_match': 'shape-match',
    'single_digit_blitz': 'single-digit-blitz',
    'word_search': 'word-search',
    'speed_processing': 'speed-processing',
    'speed_listening': 'speed-listening',
    'number_logic': 'number-logic',
    'connect_the_memories': 'events-exercise',
    'memory_math': 'memory-math-interrupt',
    'thai_game': 'memorygame',
    'memory_reflection': 'writingexercise',
  };
  
  return reverseMap[backendGameId] || backendGameId;
};

/**
 * 백엔드에서 사용 가능한 모든 게임 ID 목록
 */
export const BACKEND_GAME_IDS = [
  'number_logic',
  'speed_listening',
  'speed_processing',
  'thai_game',
  'color_shape_match',
  'shape_match',
  'memory_reflection',
  'connect_the_memories',
  'word_search',
  'single_digit_blitz',
  'memory_math'
];

/**
 * 기본 추천 후보군 (백엔드 키 기준)
 */
export const DEFAULT_RECOMMENDATION_CANDIDATES = BACKEND_GAME_IDS;

