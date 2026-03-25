/**
 * Difficulty Ordering Service
 * API client for reordering difficulty levels per user
 * 
 * Improvements:
 * - Game key canonicalization (standardization)
 * - SWR pattern with session storage caching
 * - Safe unmount/race condition handling
 * - Network resilience (retry/timeout)
 * - API schema validation
 */
import axiosInstance from './axiosInstance';
import { isColdStart } from '../utils/rlColdStartPolicy';

// Game key canonicalization map
// Maps frontend game keys to backend game keys
const GAME_KEY_MAP = {
  'thai_game': 'thai_game',      // ✅ 프론트/백엔드 모두 thai_game으로 통일
  'memorygame': 'thai_game',     // ✅ memorygame도 thai_game으로 변환
  'speed_listening': 'speed_listening',
  'speed-listening': 'speed_listening',
  'memory_math': 'memory_math',
  'memory-math-interrupt': 'memory_math',
  'color_match': 'color_shape_match',
  'color-match': 'color_shape_match',  // 🔹 프론트엔드 color-match → 백엔드 color_shape_match
  'shape_match': 'color_shape_match',
  'shape-match': 'color_shape_match',
  'single_digit_blitz': 'single_digit_blitz',
  'number_logic': 'number_logic',
};

/**
 * Canonicalize game key to ensure consistency
 * @param {string} game - Game key (any variant)
 * @returns {string} Canonical game key
 */
const canonicalize = (game) => {
  if (!game) return game;
  return GAME_KEY_MAP[game] || game;
};

/**
 * Cache key generator
 * @param {string} userId - User ID
 * @param {string} game - Game key (canonicalized)
 * @returns {string} Cache key
 */
const getCacheKey = (userId, game) => {
  const gameKey = canonicalize(game);
  return `rl_order:${userId}:${gameKey}`;
};

/**
 * Cache TTL in milliseconds (10 minutes)
 */
const CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Known difficulty levels for validation and default ordering
 */
const KNOWN_LEVELS = new Set(['very_easy', 'easy', 'medium', 'hard', 'very_hard']);

/**
 * Default level ranking for stable sort
 */
const DEFAULT_LEVEL_RANK = {
  'very_easy': 0,
  'easy': 1,
  'medium': 2,
  'hard': 3,
  'very_hard': 4
};

/**
 * Safe session storage wrapper (handles private mode, quota exceeded, etc.)
 */
const safeStorage = {
  get(key) {
    try {
      const item = sessionStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (e) {
      console.warn('SessionStorage get error:', e);
      return null;
    }
  },
  set(key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('SessionStorage set error (quota exceeded?):', e);
      return false;
    }
  },
  del(key) {
    try {
      sessionStorage.removeItem(key);
    } catch (e) {
      console.warn('SessionStorage delete error:', e);
    }
  },
  clearPrefix(prefix) {
    try {
      const keys = Object.keys(sessionStorage);
      keys.forEach(key => {
        if (key.startsWith(prefix)) {
          sessionStorage.removeItem(key);
        }
      });
    } catch (e) {
      console.warn('SessionStorage clearPrefix error:', e);
    }
  }
};

/**
 * Inflight request deduplication map
 */
const inflightRequests = new Map();

/**
 * Normalize level name (handle unknown levels)
 * @param {string} level - Level name
 * @returns {string} Normalized level name
 */
const normalizeLevel = (level) => {
  if (!level || typeof level !== 'string') return 'unknown';
  return KNOWN_LEVELS.has(level) ? level : `unknown:${level}`;
};

/**
 * Safe confidence value (clamp NaN/Infinity to valid range)
 * @param {number|undefined} x - Confidence value
 * @returns {number} Safe confidence (0-1)
 */
const safeConfidence = (x) => {
  if (x === undefined || x === null) return 0.5;
  if (!Number.isFinite(x)) return 0.5;
  return Math.min(1, Math.max(0, x));
};

/**
 * Validate API response schema (enhanced with empty array handling)
 * @param {any} result - API response
 * @returns {boolean} True if valid
 */
const validateOrderingResponse = (result) => {
  if (!result || typeof result !== 'object') return false;
  if (!result.success) return false;
  if (!Array.isArray(result.ordering)) return false;
  
  // Empty array is considered invalid (use default instead)
  if (result.ordering.length === 0) return false;
  
  // Validate each ordering item
  for (const item of result.ordering) {
    if (!item || typeof item !== 'object') return false;
    if (!item.level || typeof item.level !== 'string') return false;
    // Confidence validation: allow undefined, but if present must be valid
    if (item.confidence !== undefined) {
      if (typeof item.confidence !== 'number' || !Number.isFinite(item.confidence)) {
        return false;
      }
    }
  }
  
  return true;
};

/**
 * Explain recommendation reason (for tooltip/accessibility)
 * @param {Object} opt - Option with confidence and metadata
 * @returns {string} Explanation text
 */
const explainRecommendation = (opt) => {
  const metadata = opt.metadata || {};
  const n_eff = metadata.n_eff;
  const confidence = opt.confidence ?? 0.5;
  
  if (n_eff !== undefined && n_eff < 10) {
    return `데이터 부족: 탐색 중 (${Math.round(n_eff)}회 시도)`;
  }
  if (confidence > 0.75) {
    return '최근 성과 기준 강하게 추천';
  }
  if (confidence < 0.45) {
    return '불확실성 높음: 가벼운 탐색';
  }
  return '보통 수준으로 추천';
};

/**
 * Compute confidence from uncertainty metrics (improved version)
 * @param {Object} item - Item with confidence, p_best, se
 * @returns {number} Safe confidence value (0-1)
 */
const computeConfidence = (item) => {
  // Use explicit confidence if available and valid
  if (item.confidence !== undefined && Number.isFinite(item.confidence)) {
    return safeConfidence(item.confidence);
  }
  
  // Fallback to p_best with uncertainty penalty
  if (item.p_best !== undefined && Number.isFinite(item.p_best)) {
    const se = Number.isFinite(item.se) ? item.se : 0;
    const penalty = Math.min(0.3, se * 3);
    return safeConfidence(item.p_best - penalty);
  }
  
  // Default confidence
  return 0.5;
};

/**
 * Stable sort for difficulty ordering (confidence + default rank)
 * @param {Array} items - Ordering items
 * @returns {Array} Stable sorted items
 */
const stableSort = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return items;
  }
  
  // 디버깅: 정렬 전 상태
  const beforeSort = items.map(item => ({
    level: item.level,
    confidence: item.confidence ?? 0
  }));
  console.log('[stableSort] 정렬 전:', beforeSort);
  
  const sorted = [...items].sort((a, b) => {
    const confA = a.confidence ?? 0;
    const confB = b.confidence ?? 0;
    
    // Primary sort: confidence (descending)
    if (confB !== confA) {
      return confB - confA;
    }
    
    // Secondary sort: default level rank (ascending)
    const rankA = DEFAULT_LEVEL_RANK[a.level] ?? 999;
    const rankB = DEFAULT_LEVEL_RANK[b.level] ?? 999;
    return rankA - rankB;
  });
  
  // 디버깅: 정렬 후 상태
  const afterSort = sorted.map(item => ({
    level: item.level,
    confidence: item.confidence ?? 0
  }));
  console.log('[stableSort] 정렬 후:', afterSort);
  
  return sorted;
};

/**
 * Retry with exponential backoff
 * @param {Function} fn - Function to retry
 * @param {number} maxRetries - Maximum retry count
 * @param {number} baseDelay - Base delay in ms
 * @returns {Promise<any>} Result
 */
const retryWithBackoff = async (fn, maxRetries = 2, baseDelay = 300) => {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      // 🔴 취소는 재시도 금지
      const canceled =
        error?.code === 'ERR_CANCELED' ||
        error?.name === 'CanceledError' ||
        error?.message === 'canceled';
      if (canceled) throw error;
      
      if (attempt === maxRetries) throw error;
      
      // Don't retry on client errors (4xx)
      if (error.response && error.response.status >= 400 && error.response.status < 500) {
        throw error;
      }
      
      // Exponential backoff
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
};

class DifficultyOrderingService {
  /**
   * UI에서 "학습중(콜드스타트)" 배너를 띄울지 판단하기 위한 헬퍼
   * @param {Array} order - getDifficultyButtonOrder()가 반환한 배열
   * @returns {boolean}
   */
  static isColdStartButtonOrder(order) {
    if (!Array.isArray(order) || order.length === 0) return true;
    return order.some((x) => x?.metadata?.cold_start === true);
  }
  /**
   * Update user performance
   * @param {string} userId - User ID
   * @param {string} game - Game type
   * @param {string} level - Difficulty level
   * @param {number} accuracy - Accuracy (0~1)
   * @param {number} reactionTimeMs - Average reaction time (ms)
   * @param {boolean} completed - Completion status
   * @returns {Promise<Object>} Update result
   */
  static async updatePerformance(userId, game, level, accuracy, reactionTimeMs, completed = false) {
    try {
      const response = await axiosInstance.post('/rl/difficulty/update-performance', {
        userId,
        game,
        level,
        accuracy,
        reactionTimeMs,
        completed
      });
      return response.data;
    } catch (error) {
      console.error('Error updating difficulty performance:', error);
      throw error;
    }
  }

  /**
   * Get game difficulty ordering per user
   * @param {string} userId - User ID
   * @param {string} game - Game type
   * @param {Object} options - Options (signal for AbortController)
   * @returns {Promise<Object>} Difficulty ordering and confidence information
   */
  static async getDifficultyOrdering(userId, game, options = {}) {
    const gameKey = canonicalize(game);
    
    return retryWithBackoff(async () => {
      try {
        const config = {
          timeout: 4000, // 4 second timeout
          ...(options.signal && { signal: options.signal })
        };
        const response = await axiosInstance.get(`/rl/difficulty/ordering/${userId}/${gameKey}`, config);
        return response.data;
      } catch (error) {
        // 🔇 취소는 조용히 상위로 전달 (에러 로그 찍지 않음)
        const canceled =
          error?.code === 'ERR_CANCELED' ||
          error?.name === 'CanceledError' ||
          error?.name === 'AbortError' ||
          error?.message === 'canceled';
        if (canceled) {
          throw error; // Don't retry on abort
        }
        console.error('Error getting difficulty ordering:', error);
        throw error;
      }
    });
  }

  /**
   * Get difficulty ordering for all user's games
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Difficulty ordering for all games
   */
  static async getAllDifficultyOrderings(userId) {
    try {
      const response = await axiosInstance.get(`/rl/difficulty/ordering/${userId}`);
      return response.data;
    } catch (error) {
      console.error('Error getting all difficulty orderings:', error);
      throw error;
    }
  }

  /**
   * Get user difficulty statistics
   * @param {string} userId - User ID
   * @returns {Promise<Object>} User statistics information
   */
  static async getDifficultyStatistics(userId) {
    try {
      const response = await axiosInstance.get(`/rl/difficulty/statistics/${userId}`);
      return response.data;
    } catch (error) {
      console.error('Error getting difficulty statistics:', error);
      throw error;
    }
  }

  /**
   * Get user statistics (alias for getDifficultyStatistics)
   * @param {string} userId - User ID
   * @returns {Promise<Object>} User statistics information
   */
  static async getUserStatistics(userId) {
    return this.getDifficultyStatistics(userId);
  }

  /**
   * Apply time decay
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Time decay application result
   */
  static async applyTimeDecay(userId) {
    try {
      const response = await axiosInstance.post(`/rl/difficulty/apply-time-decay/${userId}`);
      return response.data;
    } catch (error) {
      console.error('Error applying time decay:', error);
      throw error;
    }
  }

  /**
   * Get available games list
   * @returns {Promise<Array>} Games list
   */
  static async getAvailableGames() {
    try {
      const response = await axiosInstance.get('/rl/difficulty/games');
      return response.data;
    } catch (error) {
      console.error('Error getting available games:', error);
      throw error;
    }
  }

  /**
   * Get difficulty levels for specific game
   * @param {string} game - Game type
   * @returns {Promise<Array>} Difficulty levels list
   */
  static async getGameDifficulties(game) {
    try {
      const response = await axiosInstance.get(`/rl/difficulty/games/${game}/levels`);
      return response.data;
    } catch (error) {
      console.error('Error getting game difficulties:', error);
      throw error;
    }
  }

  /**
   * Automatically update performance based on game results
   * @param {string} userId - User ID
   * @param {string} game - Game type
   * @param {string} level - Difficulty level
   * @param {Object} gameResult - Game result object
   * @returns {Promise<Object>} Update result
   */
  static async updatePerformanceFromGameResult(userId, game, level, gameResult) {
    const {
      totalQuestions = 1,
      correctAnswers = 0,
      averageReactionTime = 0,
      completed = true,
      skipped = false,
      terminatedEarly = false
    } = gameResult;

    // Calculate accuracy
    const accuracy = totalQuestions > 0 ? correctAnswers / totalQuestions : 0;
    
    // Convert reaction time to milliseconds (if in seconds)
    const reactionTimeMs = averageReactionTime > 1000 ? averageReactionTime : averageReactionTime * 1000;
    
    // Completion status (false if skipped or terminated early)
    const isCompleted = completed && !skipped && !terminatedEarly;

    return this.updatePerformance(
      userId,
      game,
      level,
      accuracy,
      reactionTimeMs,
      isCompleted
    );
  }

  /**
   * Convert API response to UI button order format
   * Enhanced with level normalization, stable sort, and safe confidence
   * @param {Object} result - API response
   * @param {string} game - Game key
   * @returns {Array} UI button order array (stable sorted)
   */
  static toUIButtonOrder(result, game) {
    // 디버깅: 원본 응답 확인
    console.log(`[toUIButtonOrder] ${game} - 원본 응답:`, result);
    console.log(`[toUIButtonOrder] ${game} - ordering 배열:`, result.ordering);
    
    if (!validateOrderingResponse(result)) {
      console.warn('Invalid response schema, using default order:', result);
      return this.getDefaultDifficultyOrder(game);
    }

    // Map and normalize items
    const items = result.ordering.map(item => {
      const normalizedLevel = normalizeLevel(item.level);
      const confidence = computeConfidence(item);
      
      return {
        level: normalizedLevel,
        confidence: confidence,
        displayName: this.getDifficultyDisplayName(normalizedLevel.replace('unknown:', '')),
        // Additional metadata for UI feedback
        metadata: {
          p_best: item.p_best,
          se: item.se,
          n_eff: item.n_eff,
          is_extreme: item.is_extreme,
          is_tied: item.is_tied,
          original_level: item.level // Keep original for reference
        }
      };
    });

    // 디버깅: 정렬 전 상태 로그
    console.log(`[toUIButtonOrder] ${game} - 정렬 전:`, items.map(i => `${i.level}(${(i.confidence * 100).toFixed(1)}%)`));

    // Apply stable sort (confidence + default rank)
    const sorted = stableSort(items);
    
    // 디버깅: 정렬 후 상태 로그
    console.log(`[toUIButtonOrder] ${game} - 정렬 후:`, sorted.map(i => `${i.level}(${(i.confidence * 100).toFixed(1)}%)`));
    
    // 추가 안전장치: confidence 기준으로 명시적 정렬 (내림차순)
    // 백엔드에서 이미 정렬되어 있지만, 프론트에서도 보장
    sorted.sort((a, b) => {
      const confA = a.confidence ?? a.metadata?.p_best ?? 0;
      const confB = b.confidence ?? b.metadata?.p_best ?? 0;
      if (confB !== confA) {
        return confB - confA; // confidence 내림차순
      }
      // confidence가 같으면 기본 순서 유지
      const rankA = DEFAULT_LEVEL_RANK[a.level] ?? 999;
      const rankB = DEFAULT_LEVEL_RANK[b.level] ?? 999;
      return rankA - rankB;
    });
    
    console.log(`[toUIButtonOrder] ${game} - 최종 정렬:`, sorted.map(i => `${i.level}(${(i.confidence * 100).toFixed(1)}%)`));
    
    return sorted;
  }

  /**
   * Helper function to apply game difficulty ordering to UI
   * Implements SWR pattern: cache-first, then background refresh
   * Includes inflight deduplication and safe storage
   * @param {string} userId - User ID
   * @param {string} game - Game type
   * @param {Object} options - Options (signal for AbortController, forceRefresh)
   * @returns {Promise<Array>} Difficulty button order for UI display
   */
  static async getDifficultyButtonOrder(userId, game, options = {}) {
    const gameKey = canonicalize(game);
    const cacheKey = getCacheKey(userId, gameKey);
    const requestKey = `${userId}:${gameKey}`;
    
    // Inflight deduplication: reuse existing request if in flight
    // forceRefresh가 true면 기존 요청을 무시하고 새로 요청
    if (inflightRequests.has(requestKey) && !options.forceRefresh) {
      console.log(`[RL Inflight Reuse] ${gameKey} - 기존 요청 재사용`);
      return inflightRequests.get(requestKey);
    }
    
    // forceRefresh가 true면 기존 inflight 요청 취소
    if (options.forceRefresh && inflightRequests.has(requestKey)) {
      console.log(`[RL Force Refresh] ${gameKey} - 기존 요청 취소하고 새로 요청`);
      // 기존 요청은 그대로 두고 (취소는 AbortController로 처리), 새 요청 시작
    }
    
    // Create fetch promise
    const fetchPromise = (async () => {
      // 1) Check cache first (unless forceRefresh)
      if (!options.forceRefresh) {
        const cached = safeStorage.get(cacheKey);
        if (cached && cached.data && cached.timestamp) {
          // ✅ cold_start 결과는 캐시에 남더라도 "즉시 stale" 취급하여 곧바로 재검증
          // (데이터가 쌓였을 때 자동으로 RL 순서가 반영되게 하기 위함)
          const cachedData = Array.isArray(cached.data) ? cached.data : [];
          const hasColdStartFlag = cachedData.some((x) => x?.metadata?.cold_start === true);
          if (hasColdStartFlag) {
            console.log(`[RL Cache Skip] ${gameKey} - cold_start 캐시는 재검증을 위해 무시`);
          } else {
          const age = Date.now() - cached.timestamp;
          
          // Check server TTL if available
          const effectiveTTL = Math.min(
            cached.ttl_sec ? cached.ttl_sec * 1000 : CACHE_TTL_MS,
            CACHE_TTL_MS
          );
          
          // Return cached data if still fresh
          if (age < effectiveTTL) {
            console.log(`[RL Cache Hit] ${gameKey} (age: ${Math.round(age / 1000)}s)`);
            // 캐시된 데이터도 confidence 기준으로 정렬 보장
            if (cachedData.length > 0) {
              cachedData.sort((a, b) => {
                const confA = a.confidence ?? a.metadata?.p_best ?? 0;
                const confB = b.confidence ?? b.metadata?.p_best ?? 0;
                if (confB !== confA) {
                  return confB - confA; // confidence 내림차순
                }
                const rankA = DEFAULT_LEVEL_RANK[a.level] ?? 999;
                const rankB = DEFAULT_LEVEL_RANK[b.level] ?? 999;
                return rankA - rankB;
              });
              console.log(`[RL Cache Hit] ${gameKey} - 정렬된 순서:`, cachedData.map(i => `${i.level}(${((i.confidence ?? 0) * 100).toFixed(1)}%)`));
            }
            return cachedData;
          }
          } // end hasColdStartFlag else
        }
      }

      // 2) Fetch fresh data from API
      try {
        const result = await this.getDifficultyOrdering(userId, gameKey, options);

        // ✅ Cold-start UX policy: 데이터 부족이면 UI는 기본 순서로 고정 + 배너용 플래그 추가
        // - stability_metrics.stability === 'low'
        // - max(n_eff) < 5
        // - 전부 tied
        if (isColdStart(result, { nEffThreshold: 5, treatLowStabilityAsCold: true })) {
          console.log(`[RL ColdStart] ${gameKey} - 학습 데이터 부족: 기본 순서로 표시`);
          const base = this.getDefaultDifficultyOrder(gameKey).map((x) => ({
            ...x,
            confidence: 0,
            metadata: {
              ...(x.metadata || {}),
              cold_start: true,
            },
          }));
          // ⚠️ cold_start 결과는 캐시에 저장하지 않음 (데이터가 쌓이면 자동으로 RL 순서 반영)
          return base;
        }

        const order = this.toUIButtonOrder(result, gameKey);
        
        // Extract server metadata for cache
        const generatedAt = result.generated_at ? new Date(result.generated_at).getTime() : Date.now();
        
        // 3) Update cache with server metadata
        safeStorage.set(cacheKey, {
          data: order,
          timestamp: generatedAt,
          ttl_sec: result.ttl_sec || null
        });
        
        return order;
      } catch (error) {
        // 🔇 취소는 조용히 상위로 전달 (에러 로그 찍지 않음)
        const canceled =
          error?.code === 'ERR_CANCELED' ||
          error?.name === 'CanceledError' ||
          error?.name === 'AbortError' ||
          error?.message === 'canceled';
        if (canceled) {
          throw error; // 조용히 상위로 전달
        }
        
        // 4) On error, try stale cache
        if (!options.forceRefresh) {
          const cached = safeStorage.get(cacheKey);
          if (cached && cached.data) {
            console.log(`[RL Cache Fallback] ${gameKey} (stale)`);
            // stale cache도 정렬 보장
            const staleData = Array.isArray(cached.data) ? cached.data : [];
            if (staleData.length > 0) {
              staleData.sort((a, b) => {
                const confA = a.confidence ?? a.metadata?.p_best ?? 0;
                const confB = b.confidence ?? b.metadata?.p_best ?? 0;
                if (confB !== confA) {
                  return confB - confA; // confidence 내림차순
                }
                const rankA = DEFAULT_LEVEL_RANK[a.level] ?? 999;
                const rankB = DEFAULT_LEVEL_RANK[b.level] ?? 999;
                return rankA - rankB;
              });
              console.log(`[RL Cache Fallback] ${gameKey} - 정렬된 순서:`, staleData.map(i => `${i.level}(${((i.confidence ?? 0) * 100).toFixed(1)}%)`));
            }
            return staleData;
          }
        }
        
        // 5) Final fallback: default order
        console.error('Error getting difficulty button order:', error);
        return this.getDefaultDifficultyOrder(gameKey);
      } finally {
        // Clean up inflight request
        inflightRequests.delete(requestKey);
      }
    })();
    
    // Store inflight request
    inflightRequests.set(requestKey, fetchPromise);
    
    return fetchPromise;
  }

  /**
   * Clear cache for a specific user/game or all RL caches
   * @param {string} userId - User ID (optional, if not provided clears all)
   * @param {string} game - Game key (optional)
   */
  static clearCache(userId, game) {
    if (userId && game) {
      const gameKey = canonicalize(game);
      const cacheKey = getCacheKey(userId, gameKey);
      safeStorage.del(cacheKey);
    } else if (userId) {
      // Clear all caches for this user
      safeStorage.clearPrefix(`rl_order:${userId}:`);
    } else {
      // Clear all RL caches
      safeStorage.clearPrefix('rl_order:');
    }
  }

  /**
   * Get explanation text for recommendation (for tooltip/accessibility)
   * @param {Object} option - Difficulty option with confidence and metadata
   * @returns {string} Explanation text
   */
  static explainRecommendation(option) {
    return explainRecommendation(option);
  }

  /**
   * Return display name for difficulty level
   * @param {string} level - Difficulty level
   * @returns {string} Display name
   */
  static getDifficultyDisplayName(level) {
    const displayNames = {
      'very_easy': 'Very Easy',
      'easy': 'Easy',
      'medium': 'Medium',
      'hard': 'Hard',
      'very_hard': 'Very Hard'
    };
    return displayNames[level] || level;
  }

  /**
   * Return default difficulty order
   * Uses canonicalized game key to prevent key mismatches
   * @param {string} game - Game type
   * @returns {Array} Default difficulty order
   */
  static getDefaultDifficultyOrder(game) {
    const gameKey = canonicalize(game);
    
    const defaultOrders = {
      'number_logic': ['easy', 'medium', 'hard'],
      'memorygame': ['easy', 'medium', 'hard'],        // 과거 호환
      'thai_game': ['easy', 'medium', 'hard'],         // 표준 키 추가 ✅
      'color-match': ['easy', 'medium', 'hard'],      // 과거 호환
      'color_shape_match': ['easy', 'medium', 'hard'], // 표준 키 추가 ✅
      'shape-match': ['easy', 'medium', 'hard'],      // 과거 호환
      'shape_match': ['easy', 'medium', 'hard'],       // 표준 키 추가 ✅
      'single_digit_blitz': ['easy', 'medium', 'hard'],
      'memory-math-interrupt': ['easy', 'medium', 'hard'],
      'memory_math': ['easy', 'medium', 'hard'],
      'speed-listening': ['easy', 'medium', 'hard'],
      'speed_listening': ['easy', 'medium', 'hard']
    };

    const levels = defaultOrders[gameKey] || ['easy', 'medium', 'hard'];
    return levels.map(level => ({
      level,
      confidence: 0.5,
      displayName: this.getDifficultyDisplayName(level),
      metadata: {
        is_default: true
      }
    }));
  }
}

export default DifficultyOrderingService;
