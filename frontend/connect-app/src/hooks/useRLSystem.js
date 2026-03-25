// RL (Reinforcement Learning) System Hook
import { useState, useCallback, useEffect, useRef } from 'react';
import axiosInstance from '../api/axiosInstance';
import { DEFAULT_RECOMMENDATION_CANDIDATES } from '../api/gameIdMapper';

/**
 * Custom hooks to manage RL systems
 * @returns {Object} RL System State and Functions
 */
export const useRLSystem = () => {
  // RL System Status
  const [sessionId, setSessionId] = useState(null);
  const [currentRecommendation, setCurrentRecommendation] = useState(null);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [isHealthy, setIsHealthy] = useState(false);
  
  // RL system status Abort Controller disconnected: referral request only ref (session end and disconnected)
  const recommendAbortRef = useRef(null);
  
  // Strict Mode Defense: First Mount Tracking
  const mountedRef = useRef(false);
  
  // Cleanup timeout tracking ref
  const cleanupTimeoutRef = useRef(null);
  
  // Anti-duplex calls ref
  const initOnceRef = useRef(false);
  const initPromiseRef = useRef(null);
  const recommendingRef = useRef(false);

  /**
   * Start RL session
   */
  const startSession = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Check the token
      const token = sessionStorage.getItem('authToken');
      if (!token) {
        console.warn('⚠️ No auth token found, RL session cannot be started');
        setError('Authentication required for RL system');
        return { success: false, sessionId: null, error: 'No token' };
      }

      // 1. RL system status check (if possible without token)
      try {
        const healthResponse = await axiosInstance.get('/rl/health');
        if (!healthResponse.data.success) {
          throw new Error('RL system is not healthy');
        }
      } catch (healthErr) {
        // Health check failure ignored and continued
        console.warn('RL health check failed, continuing anyway:', healthErr);
      }

      // 2. RL 세션 시작 (UID는 토큰에서 추출됨)
      const sessionResponse = await axiosInstance.post('/rl/session/start');

      if (sessionResponse.data.success) {
        const newSessionId = sessionResponse.data.sessionId;
        setSessionId(newSessionId);
        setIsSessionActive(true);
        console.log('✅ RL Session started:', newSessionId);
        return { success: true, sessionId: newSessionId };
      } else {
        setError('Failed to start RL session');
        return { success: false, sessionId: null };
      }
    } catch (err) {
      // 401 Unauthorized 오류 처리
      if (err.response && err.response.status === 401) {
        const errorMessage = 'Authentication failed. Please log in again.';
        setError(errorMessage);
        console.error('❌ RL session start failed: Token invalid or expired');
        console.error('Error details:', err.response.data);
        return { success: false, sessionId: null, error: 'Unauthorized' };
      }
      
      const errorMessage = err.message || 'Failed to start RL session';
      setError(errorMessage);
      console.error('❌ Error starting RL session:', err);
      return { success: false, sessionId: null, error: errorMessage };
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * RL 세션을 종료합니다
   */
  const endSession = useCallback(async () => {
    if (!sessionId) {
      // 세션이 없으면 조용히 종료 (경고 메시지 제거)
      return false;
    }

    // 세션 종료는 추천 요청을 건드리지 않음
    // recommendAbortRef는 추천 요청 전용이므로 여기서 취소하지 않음

    setIsLoading(true);
    setError(null);

    try {
      // 세션 종료는 navigator.sendBeacon으로 전환하거나 백오프 적용 가능
      // 여기서는 일반 요청 유지
      const response = await axiosInstance.post('/rl/session/end', {
        sessionId: sessionId
      });
      
      if (response.data.success) {
        setSessionId(null);
        setIsSessionActive(false);
        setCurrentRecommendation(null);
        console.log('RL Session ended');
        return true;
      } else {
        setError(response.data.error || 'Failed to end RL session');
        return false;
      }
    } catch (err) {
      const errorMessage = err.message || 'Failed to end RL session';
      setError(errorMessage);
      console.error('Error ending RL session:', err);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [sessionId]);

  /**
   * 게임 추천을 요청합니다
   */
  const getRecommendation = useCallback(async () => {
    // 중복 호출 방지
    if (recommendingRef.current) {
      console.debug('🔁 Recommendation request already in-flight, skipping.');
      return null;
    }
    
    recommendingRef.current = true;
    console.log('=== GET RECOMMENDATION START ===');
    console.log('SessionId:', sessionId);
    
    // sessionId가 없으면 세션을 먼저 시작
    let currentSessionId = sessionId;
    if (!currentSessionId) {
      console.log('No session ID found, starting session first...');
      const sessionResult = await startSession();
      if (!sessionResult.success) {
        // 401 오류인 경우 기본 추천 제공
        if (sessionResult.error === 'Unauthorized' || sessionResult.error === 'No token') {
          console.warn('⚠️ Authentication required for RL, providing default recommendation');
          // 백엔드 키 기준으로 기본 추천 제공
          const randomGame = DEFAULT_RECOMMENDATION_CANDIDATES[
            Math.floor(Math.random() * DEFAULT_RECOMMENDATION_CANDIDATES.length)
          ];
          const defaultRecommendation = {
            recommendedGame: randomGame,
            eventId: 'default_' + Date.now(),
            confidence: 0.5,
            success: true,
            isDefault: true
          };
          console.log('✅ Default recommendation (backend key):', randomGame);
          setCurrentRecommendation(defaultRecommendation);
          return defaultRecommendation;
        }
        setError('Failed to start session for recommendation');
        return null;
      }
      // 세션 시작 후 반환된 sessionId 사용
      currentSessionId = sessionResult.sessionId;
      console.log('Session started, current sessionId:', currentSessionId);
    }

    setIsLoading(true);
    setError(null);

    // 이전 추천 요청 취소 (추천 요청 전용 AbortController)
    if (recommendAbortRef.current) {
      recommendAbortRef.current.abort();
    }
    recommendAbortRef.current = new AbortController();

    // 로컬 변수로 캡처 (로깅 일관성)
    const localSessionId = currentSessionId;

    try {
      console.log('Making recommendation request...');
      console.log('Request parameters:', {
        sessionId: localSessionId
      });
      
      const recommendResponse = await axiosInstance.post('/rl/recommend', {
        sessionId: localSessionId
      }, {
        signal: recommendAbortRef.current.signal
      });

      console.log('Recommendation response:', recommendResponse);
      console.log('Recommendation response data:', recommendResponse.data);

      // RL 서버 응답 형식에 맞게 처리
      if (recommendResponse.data && (recommendResponse.data.success || recommendResponse.data.recommended)) {
        // 백엔드에서 받은 게임 ID는 이미 표준 형식이므로 그대로 사용
        const backendGameId = recommendResponse.data.recommended || recommendResponse.data.recommendedGame;
        console.log('✅ Backend game ID received:', backendGameId);
        
        // 응답 형식을 통일
        const recommendation = {
          recommendedGame: backendGameId, // 백엔드 키 그대로 사용
          eventId: recommendResponse.data.eventId || 'default_' + Date.now(),
          confidence: recommendResponse.data.confidence || 0.5,
          success: true,
          isDefault: false
        };
        
        setCurrentRecommendation(recommendation);
        console.log('✅ Game recommendation received:', recommendation);
        return recommendation;
      } else {
        console.log('❌ Recommendation request failed:', recommendResponse.data);
        
        // 초기 사용자를 위한 기본 추천 제공
        if (recommendResponse.data.error && recommendResponse.data.error.includes('no data')) {
          console.log('🔄 No learning data available, providing default recommendation...');
          
          // 백엔드 키 기준으로 기본 추천 제공
          const randomGame = DEFAULT_RECOMMENDATION_CANDIDATES[
            Math.floor(Math.random() * DEFAULT_RECOMMENDATION_CANDIDATES.length)
          ];
          
          const defaultRecommendation = {
            recommendedGame: randomGame,
            eventId: 'default_' + Date.now(),
            confidence: 0.5,
            success: true,
            isDefault: true
          };
          console.log('✅ Default recommendation (backend key):', randomGame);
          setCurrentRecommendation(defaultRecommendation);
          return defaultRecommendation;
        }
        
        setError('Failed to get game recommendation');
        return null;
      }
    } catch (err) {
      // 요청 취소 오류는 debug 레벨로만 로깅 (의도적인 취소)
      if (err.name === 'AbortError' || err.message === 'canceled' || err.code === 'ERR_CANCELED') {
        console.debug('[recommend] request canceled (expected during dedupe). sessionId=', localSessionId);
        return null;
      }
      
      // 실제 에러만 error 레벨로 로깅
      console.error('❌ Non-cancel error getting recommendation:', err);
      console.error('Error details:', err.response?.data);
      console.error('Error status:', err.response?.status);
      console.error('Error message:', err.message);
      console.error('Request data sent:', {
        sessionId: localSessionId  // 로컬 변수 사용
      });
      
      // 401 Unauthorized 오류 처리
      if (err.response?.status === 401) {
        console.warn('⚠️ 401 Unauthorized - providing default recommendation');
        const randomGame = DEFAULT_RECOMMENDATION_CANDIDATES[
          Math.floor(Math.random() * DEFAULT_RECOMMENDATION_CANDIDATES.length)
        ];
        const defaultRecommendation = {
          recommendedGame: randomGame,
          eventId: 'default_' + Date.now(),
          confidence: 0.5,
          success: true,
          isDefault: true
        };
        console.log('✅ Default recommendation (backend key) after 401:', randomGame);
        setCurrentRecommendation(defaultRecommendation);
        return defaultRecommendation;
      }
      
      // 400 에러가 발생해도 기본 추천 제공
      if (err.response?.status === 400) {
        console.log('🔄 400 error occurred, providing default recommendation...');
        console.log('400 Error response data:', err.response?.data);
        
        // 백엔드 키 기준으로 기본 추천 제공
        const randomGame = DEFAULT_RECOMMENDATION_CANDIDATES[
          Math.floor(Math.random() * DEFAULT_RECOMMENDATION_CANDIDATES.length)
        ];
        
        const defaultRecommendation = {
          recommendedGame: randomGame,
          eventId: 'default_' + Date.now(),
          confidence: 0.5,
          success: true,
          isDefault: true
        };
        console.log('✅ Default recommendation (backend key) after 400:', randomGame);
        setCurrentRecommendation(defaultRecommendation);
        return defaultRecommendation;
      }
      
      const errorMessage = err.message || 'Failed to get game recommendation';
      setError(errorMessage);
      return null;
    } finally {
      recommendingRef.current = false;
      setIsLoading(false);
      console.log('=== GET RECOMMENDATION END ===');
    }
  }, [sessionId, startSession]);

  /**
   * RL 통계를 조회합니다
   */
  const fetchStatistics = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await axiosInstance.get('/rl/statistics');
      
      if (response.data.success) {
        setStatistics(response.data.statistics);
        return response.data.statistics;
      } else {
        setError(response.data.error || 'Failed to fetch RL statistics');
        return null;
      }
    } catch (err) {
      const errorMessage = err.message || 'Failed to fetch RL statistics';
      setError(errorMessage);
      console.error('Error fetching RL statistics:', err);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * RL 시스템 상태를 확인합니다
   */
  const checkHealth = useCallback(async () => {
    try {
      console.log('🔍 Checking RL health...');
      const response = await axiosInstance.get('/rl/health');
      console.log('RL Health response:', response.data);
      const isHealthy = response.data.success;
      setIsHealthy(isHealthy);
      console.log('RL Health status:', isHealthy);
      return isHealthy;
    } catch (err) {
      console.error('❌ Error checking RL health:', err);
      console.error('Health check error details:', err.response?.data);
      setIsHealthy(false);
      return false;
    }
  }, []);

  /**
   * 추천된 게임 이름을 반환합니다
   */
  const getRecommendedGameName = useCallback(() => {
    if (!currentRecommendation) return null;
    
    const gameNames = {
      'number_logic': 'Number Logic Game',
      'speed_listening': 'Speed Listening Game',
      'speed_processing': 'Number Sprint',
      'memorygame': 'Thai Game',
      'optionsformatching': 'Color/Shape Match',
      'writingexercise': 'Memory Reflections',
      'eventsexercise': 'Connect the Memories',
      'wordsearch': 'Word Search',
      'singledigitblitz': 'Single-Digit Blitz',
      'memory_math_interrupt': 'Memory Math'
    };
    
    return gameNames[currentRecommendation.recommendedGame] || currentRecommendation.recommendedGame;
  }, [currentRecommendation]);

  /**
   * 게임 타입에 따른 라우트 경로를 반환합니다
   */
  const getGameRoute = useCallback((gameType) => {
    const gameRoutes = {
      'number_logic': '/number-logic-game',
      'number-logic': '/number-logic-game',
      'speed_listening': '/speed-listening',
      'speed-listening': '/speed-listening',
      'speed_processing': '/speed-processing',
      'number_sprint': '/speed-processing',
      'memorygame': '/memorygame',
      'thai_game': '/memorygame',
      'optionsformatching': '/optionsformatching',
      'color-match': '/optionsformatching',
      'shape-match': '/optionsformatching',
      'color_shape_match': '/optionsformatching',
      'writingexercise': '/writingexercise',
      'eventsexercise': '/eventsexercise',
      'events-exercise': '/eventsexercise',
      'connect_the_memories': '/eventsexercise',
      'wordsearch': '/wordsearch',
      'word-search': '/wordsearch',
      'word_search': '/wordsearch',
      'singledigitblitz': '/singledigitblitz',
      'single-digit-blitz': '/singledigitblitz',
      'single_digit_blitz': '/singledigitblitz',
      'memory_math_interrupt': '/memory-math-interrupt',
      'memory-math-interrupt': '/memory-math-interrupt',
      'memory_math': '/memory-math-interrupt'
    };
    
    return gameRoutes[gameType] || null;
  }, []);

  /**
   * RL 파라미터를 생성합니다
   */
  const createRLParams = useCallback((userId, sessionId, eventId) => {
    return {
      userId,
      sessionId,
      eventId,
      isRLMode: true
    };
  }, []);

  /**
   * 추천 신뢰도를 백분율로 반환합니다
   */
  const getConfidencePercentage = useCallback(() => {
    if (!currentRecommendation) return 0;
    return Math.round(currentRecommendation.confidence * 100);
  }, [currentRecommendation]);

  /**
   * RL 시스템을 초기화합니다 (세션 시작 + 추천 요청)
   * 중복 호출 방지: 이미 초기화 중이거나 완료된 경우 재호출 방지
   */
  const initializeRLSystem = useCallback(async () => {
    // 이미 초기화 중이면 진행 중인 Promise 반환
    if (initPromiseRef.current) {
      console.debug('🔁 Initialization already in progress, returning existing promise');
      return initPromiseRef.current;
    }
    
    // 이미 초기화 완료된 경우 현재 상태 반환
    if (initOnceRef.current) {
      console.debug('✅ RL system already initialized, returning current state');
      return { 
        sessionStarted: !!sessionId || !!currentRecommendation, 
        recommendation: currentRecommendation 
      };
    }
    
    console.log('Starting RL system initialization...');
    
    // 초기화 Promise 생성
    initPromiseRef.current = (async () => {
      try {
        // 추천 요청 시 자동으로 세션도 시작됨
        const recommendation = await getRecommendation();
        console.log('Recommendation received:', recommendation);
        
        initOnceRef.current = true;
        const result = { 
          sessionStarted: !!sessionId || !!recommendation, 
          recommendation 
        };
        
        // Promise 정리
        initPromiseRef.current = null;
        return result;
      } catch (error) {
        console.error('RL system initialization failed:', error);
        initPromiseRef.current = null;
        return { sessionStarted: false, recommendation: null };
      }
    })();
    
    return initPromiseRef.current;
  }, [getRecommendation, sessionId, currentRecommendation]);

  /**
   * RL 시스템을 정리합니다 (세션 종료)
   */
  const cleanupRLSystem = useCallback(async () => {
    return await endSession();
  }, [endSession]);

  // 가시성 변경 시 세션 정리 (페이지 이탈/탭 숨김 시)
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && isSessionActive && sessionId) {
        console.log('📴 Page hidden, ending RL session via beacon');
        try {
          // navigator.sendBeacon으로 비동기 종료 (페이지 이탈 시에도 전송 보장)
          const blob = new Blob([JSON.stringify({ sessionId })], { type: 'application/json' });
          navigator.sendBeacon?.('/api/rl/session/end', blob);
        } catch (err) {
          console.warn('Failed to send session end beacon:', err);
        }
      }
    };
    
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [isSessionActive, sessionId]);

  // 컴포넌트 언마운트 시 세션 정리 (StrictMode 방어 포함)
  // 주의: 언마운트는 SPA 내부 라우팅에서도 발생하므로, 실제 페이지 이탈은 visibilitychange로 처리
  useEffect(() => {
    // StrictMode 방어: 첫 마운트는 무시
    if (!mountedRef.current) {
      mountedRef.current = true;
      return () => {
        // 첫 언마운트: StrictMode로 인한 가짜 언마운트 → 무시
        console.debug('First unmount (StrictMode) - ignoring cleanup');
      };
    }

    // 두 번째 마운트 이후의 실제 cleanup
    return () => {
      // 이전 cleanup timeout이 있으면 정리
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
        cleanupTimeoutRef.current = null;
      }
      
      // 추천 요청은 건드리지 않음 (자체 AbortController로 관리)
      // 세션 종료는 visibilitychange 비콘에 위임 → 불필요한 /rl/session/end 스팸 제거
      console.debug('Component unmount - session cleanup delegated to visibilitychange');
    };
  }, [isSessionActive, sessionId]);

  // RL 시스템 상태 확인 (초기 로드 시)
  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return {
    // 상태
    sessionId,
    currentRecommendation,
    isSessionActive,
    isLoading,
    error,
    statistics,
    isHealthy,
    
    // 함수들
    startSession,
    endSession,
    getRecommendation,
    fetchStatistics,
    checkHealth,
    getRecommendedGameName,
    getConfidencePercentage,
    initializeRLSystem,
    cleanupRLSystem,
    
    // 편의 함수들
    hasRecommendation: !!currentRecommendation,
    recommendedGame: currentRecommendation?.recommendedGame,
    eventId: currentRecommendation?.eventId,
    confidence: currentRecommendation?.confidence,
    
    // 새로운 유틸리티 함수들
    getGameRoute,
    createRLParams
  };
};

export default useRLSystem;
