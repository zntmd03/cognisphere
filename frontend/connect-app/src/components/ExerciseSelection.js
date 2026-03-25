import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./ExerciseSelection.css";
import DarkModeToggle from "./DarkModeToggle";
import RLRecommendation from "./RLRecommendation";
import useRLSystem from "../hooks/useRLSystem";
import { useAuth } from "../context/AuthContext";

function ExerciseSelection() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [showRLRecommendation, setShowRLRecommendation] = useState(false);
  const [rlInitialized, setRlInitialized] = useState(false);
  
  // RL 시스템 훅 사용 (토큰 기반으로 변경)
  const {
    sessionId,
    currentRecommendation,
    isLoading: rlLoading,
    error: rlError,
    isHealthy,
    initializeRLSystem,
    cleanupRLSystem,
    getGameRoute,
    createRLParams,
    getRecommendation
  } = useRLSystem();

  // 디버깅을 위한 상태 로그
  useEffect(() => {
    console.log('=== RL SYSTEM DEBUG INFO ===');
    console.log('User object:', user);
    console.log('User object type:', typeof user);
    console.log('User object keys:', user ? Object.keys(user) : 'user is null/undefined');
    console.log('Session storage userData:', sessionStorage.getItem('userData'));
    console.log('Session storage authToken:', sessionStorage.getItem('authToken') ? 'Available' : 'Not available');
    console.log('RL System State:', {
      sessionId,
      currentRecommendation,
      rlLoading,
      rlError,
      isHealthy,
      showRLRecommendation,
      rlInitialized
    });
    console.log('Current Recommendation Details:', currentRecommendation);
    console.log('================================');
  }, [user, sessionId, currentRecommendation, rlLoading, rlError, isHealthy, showRLRecommendation, rlInitialized]);

  // 컴포넌트 마운트 시 RL 시스템 초기화
  useEffect(() => {
    const initRL = async () => {
      console.log('=== RL INITIALIZATION CHECK ===');
      console.log('User:', user);
      console.log('RL Initialized:', rlInitialized);
      console.log('User object keys length:', user ? Object.keys(user).length : 0);
      
      // 사용자 정보가 로드될 때까지 기다림 (최대 5초)
      if (!user || Object.keys(user).length === 0) {
        console.log('Waiting for user data to load...');
        return;
      }
      
      if (!rlInitialized) {
        console.log('✅ All conditions met, initializing RL system');
        try {
          const result = await initializeRLSystem();
          console.log('RL initialization result:', result);
          
          if (result.sessionStarted) {
            setRlInitialized(true);
            // RL 시스템 초기화 성공 시 추천 표시
            setShowRLRecommendation(true);
            console.log('✅ RL system initialized successfully');
            console.log('Current recommendation:', result.recommendation);
          } else {
            console.log('❌ RL system initialization failed, using fallback mode');
            setShowRLRecommendation(false);
          }
        } catch (error) {
          console.error('❌ RL system initialization error:', error);
          console.log('Using fallback mode - showing regular game selection');
          setShowRLRecommendation(false);
        }
      } else {
        console.log('✅ RL system already initialized');
      }
      console.log('================================');
    };
    
    // 5초 후에도 사용자 데이터가 로드되지 않으면 기본 모드로 진행
    const timeoutId = setTimeout(() => {
      if (!user || Object.keys(user).length === 0) {
        console.log('User data loading timeout, proceeding with default mode');
        initRL();
      }
    }, 5000);
    
    initRL();
    
    return () => clearTimeout(timeoutId);
  }, [user, rlInitialized, initializeRLSystem]);

  // 컴포넌트 언마운트 시 RL 시스템 정리
  useEffect(() => {
    return () => {
      if (rlInitialized) {
        cleanupRLSystem();
      }
    };
  }, [rlInitialized, cleanupRLSystem]);

  // 게임 선택 핸들러
  const handleGameSelect = (gameType) => {
    console.log('=== PLAY RECOMMENDED GAME DEBUG ===');
    console.log('Game type received:', gameType);
    console.log('Current recommendation:', currentRecommendation);
    
    if (gameType === 'other') {
      setShowRLRecommendation(false);
      return;
    }

    if (gameType === 'manual_recommendation') {
      // 수동 추천 요청
      console.log('Manual recommendation request...');
      setShowRLRecommendation(true);
      getRecommendation();
      return;
    }

    // RL 추천에 따른 게임 라우팅 (RL 파라미터 포함)
    const route = getGameRoute(gameType);
    console.log('Route found:', route);
    
    if (route) {
      // RL 파라미터를 state로 전달
      const rlParams = createRLParams(
        sessionId,
        currentRecommendation?.eventId
      );
      
      console.log('RL Params created:', rlParams);
      console.log('Navigating to:', route);
      
      navigate(route, { 
        state: { 
          rlParams: rlParams
        } 
      });
    } else {
      console.error('No route found for game type:', gameType);
    }
    console.log('================================');
  };

  // 일반 게임 카드 클릭 핸들러
  const handleExerciseClick = (route) => {
    // RL 파라미터 생성
    const rlParams = createRLParams(
      sessionId,
      currentRecommendation?.eventId
    );
    
    console.log('RL Params for regular game:', rlParams);
    
    // 세션 스토리지에 RL 파라미터 저장 (게임 컴포넌트에서 사용)
    if (rlParams) {
      sessionStorage.setItem('rlParams', JSON.stringify(rlParams));
      console.log('RL params saved to session storage for regular game');
    }
    
    navigate(route, { 
      state: { 
        rlParams: rlParams
      } 
    });
  };

  return (
    <div className="exercise-container">
      {/* Top Bar */}
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/primaryhomepage")}>← Back</button>
      </nav>

      <div className="inner-box" style={{ marginTop: '20px' }}>
        {/* Exercise Title */}
        <h1 className="exercise-title">Exercises</h1>

        {/* RL Recommendation Section */}
        <RLRecommendation
          recommendation={currentRecommendation}
          isLoading={rlLoading}
          error={rlError}
          isHealthy={true}
          onGameSelect={handleGameSelect}
        />
        

        {/* Exercise Grid */}
        <div className="exercise-grid">
          <div className="exercise-card" onClick={() => handleExerciseClick("/speed-processing")}>
            <div className="exercise-icon">⚡</div>
            <p className="exercise-name">{t("exerciseSelection.numberSprint")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/memorygame")}>
            <div className="exercise-icon">🧩</div>
            <p className="exercise-name">{t("exerciseSelection.thaiGame")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/optionsformatching")}>
            <div className="exercise-icon">🎨</div>
            <p className="exercise-name">{t("exerciseSelection.colorShapeMatch")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/writingexercise")}>
            <div className="exercise-icon">✍️</div>
            <p className="exercise-name">{t("exerciseSelection.memoryReflections")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/eventsexercise")}>
            <div className="exercise-icon">📅</div>
            <p className="exercise-name">{t("exerciseSelection.connectMemories")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/wordsearch")}>
            <div className="exercise-icon">🔍</div>
            <p className="exercise-name">{t("exerciseSelection.wordSearch")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/singledigitblitz")}>
            <div className="exercise-icon">🧠</div>
            <p className="exercise-name">{t("exerciseSelection.singleDigitBlitz")}</p>
          </div>
        <div className="exercise-card" onClick={() => handleExerciseClick("/memory-math-interrupt")}>
            <div className="exercise-icon">🧮</div>
            <p className="exercise-name">{t("exerciseSelection.memoryMath")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/number-logic-game")}>
            <div className="exercise-icon">🔢</div>
            <p className="exercise-name">{t("exerciseSelection.numberLogic")}</p>
          </div>
          <div className="exercise-card" onClick={() => handleExerciseClick("/speed-listening")}>
            <div className="exercise-icon">🎧</div>
            <p className="exercise-name">{t("exerciseSelection.speedListening")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExerciseSelection;
