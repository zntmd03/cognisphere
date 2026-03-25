import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./ColorMatch.css";
import "./Shapes.css";
import "./MemoryGame.css";
import { logExerciseAttempt } from "../../api/database";
import { logGameCompletionWithRL } from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver"; 

const initialShapes = ["circle", "square", "triangle", "star"];
const extraShapes = ["diamond", "heart", "pentagon", "hexagon", "oval"];
const totalTime = 45;

function ShapeMatch() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  
  // RL 파라미터 추출
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);

  const [difficulty, setDifficulty] = useState(null);
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(null);
  
  // RL 난이도 순서 상태 (객체 배열로 유지하여 confidence 정보 활용)
  const [orderedLevels, setOrderedLevels] = useState([
    { level: 'easy', confidence: 0.5, displayName: 'Easy' },
    { level: 'medium', confidence: 0.5, displayName: 'Medium' },
    { level: 'hard', confidence: 0.5, displayName: 'Hard' }
  ]);
  const [orderLoading, setOrderLoading] = useState(true);
  const [showLearningNotice, setShowLearningNotice] = useState(false);
  const abortRef = useRef(null);
  const restartAbortRef = useRef(null);
  const sentResultsRef = useRef(false);

  const [guessCount, setGuessCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [sumReactionTime, setSumReactionTime] = useState(0);

  const [leftShape, setLeftShape] = useState("");
  const [displayedShape, setDisplayedShape] = useState("");
  const [rightShapeName, setRightShapeName] = useState("");
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [message, setMessage] = useState("");
  const [gameOver, setGameOver] = useState(false);

  const respondedRef = useRef(false);
  const guessStartTimeRef = useRef(null);

  // RL 난이도 순서 로드 (stale-while-revalidate 패턴, ColorMatch와 동일)
  useEffect(() => {
    if (!rlUserId) return;

    // 이전 요청이 있으면 먼저 취소 (레이스 컨디션 방지)
    if (abortRef.current) {
      abortRef.current.abort();
      console.log('[ShapeMatch] 이전 RL 요청 취소');
    }

    const controller = new AbortController();
    abortRef.current = controller;
    
    (async () => {
      let hasCache = false;
      
      // 1) 캐시 먼저 확인 (stale-while-revalidate)
      const cacheKey = `rl_order:${rlUserId}:color_shape_match`;
      try {
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
        if (cached && cached.data && Array.isArray(cached.data) && cached.data.length > 0) {
          // 캐시된 데이터는 이미 객체 배열 형식
          const cachedLevels = cached.data
            .filter(item => {
              const level = typeof item === 'string' ? item : item.level;
              return ['easy', 'medium', 'hard'].includes(level);
            })
            .map(item => typeof item === 'string' 
              ? { level: item, confidence: 0.5, displayName: item.charAt(0).toUpperCase() + item.slice(1) }
              : item
            );
          if (cachedLevels.length > 0) {
            setOrderedLevels(cachedLevels);
            setOrderLoading(false);
            hasCache = true;
            // 캐시가 cold_start였던 경우 배너 표시 (보통은 서비스가 cold_start를 캐시하지 않지만, 레거시 캐시 방어)
            setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(cached.data));
            console.log('✅ ShapeMatch: 캐시된 난이도 순서 즉시 적용:', cachedLevels.map(l => l.level));
            // 캐시를 먼저 보여주고, 백그라운드에서 최신 데이터 가져오기
          }
        }
      } catch (cacheErr) {
        // 캐시 읽기 실패는 무시하고 API 호출 진행
      }
      
      // 2) 최신 데이터 가져오기 (백그라운드, 캐시가 없을 때만 로딩 표시)
      if (!hasCache) {
        setOrderLoading(true);
      }
      
      try {
        const order = await DifficultyOrderingService.getDifficultyButtonOrder(
          rlUserId,
          'color_shape_match',
          { signal: controller.signal, forceRefresh: true }
        );

        // ✅ Cold-start UX: 서비스가 cold_start로 판단하면 기본 순서 + 배너 표시
        setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
        
        // 응답 처리: DifficultyOrderingService는 이미 객체 배열을 반환
        const list = Array.isArray(order) 
          ? order 
          : (order?.ordering || order?.ordered_levels || []);
        
        // 유효한 레벨만 추출 (객체 배열 유지)
        const validLevels = list
          .filter(item => {
            if (!item) return false;
            const level = typeof item === 'string' ? item : item.level;
            return ['easy', 'medium', 'hard'].includes(level);
          })
          .map(item => typeof item === 'string' 
            ? { level: item, confidence: 0.5, displayName: item.charAt(0).toUpperCase() + item.slice(1) }
            : item
          );
        
        if (validLevels.length > 0) {
          setOrderedLevels(validLevels);
          console.log(hasCache 
            ? '✅ ShapeMatch: RL 난이도 순서 백그라운드 업데이트:' 
            : '✅ ShapeMatch: RL 난이도 순서 적용:', validLevels.map(l => `${l.level}(${((l.confidence ?? 0.5) * 100).toFixed(1)}%)`));
        } else {
          // 빈 응답이거나 유효하지 않은 경우 기본 순서로 폴백
          if (!hasCache) {
            console.warn('⚠️ ShapeMatch: RL 응답이 비어있거나 유효하지 않음. 기본 순서 사용.');
            setOrderedLevels([
              { level: 'easy', confidence: 0.5, displayName: 'Easy' },
              { level: 'medium', confidence: 0.5, displayName: 'Medium' },
              { level: 'hard', confidence: 0.5, displayName: 'Hard' }
            ]);
          }
        }
      } catch (e) {
        // 취소된 요청은 정상적인 동작이므로 무시
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED' || e?.name === 'AbortError' || e?.message === 'canceled') {
          // 조용히 무시
          return;
        }
        if (!hasCache) {
          console.warn('⚠️ ShapeMatch: RL 난이도 순서 로드 실패. 기본 순서 사용.', e);
          setOrderedLevels([
            { level: 'easy', confidence: 0.5, displayName: 'Easy' },
            { level: 'medium', confidence: 0.5, displayName: 'Medium' },
            { level: 'hard', confidence: 0.5, displayName: 'Hard' }
          ]); // 폴백
          setShowLearningNotice(false);
        }
      } finally {
        if (!hasCache) {
          setOrderLoading(false);
        }
      }
    })();
    
    return () => {
      controller.abort();
    };
  }, [rlUserId]);

  const setupNewStimuli = useCallback(() => {
    setMessage("");

    let shapePool = [...initialShapes];
    
    // 난이도에 따른 도형 풀 설정
    if (difficulty === "easy") {
      // Easy: 기본 4개 도형만 사용
      shapePool = [...initialShapes];
    } else if (difficulty === "medium") {
      // Medium: 3번째 문제부터 1개 추가 도형
      if (guessCount >= 3) {
        shapePool = [...initialShapes, "diamond"];
      }
    } else if (difficulty === "hard") {
      // Hard: 5번째 문제부터 모든 추가 도형
      if (guessCount >= 5) {
        shapePool = [...initialShapes, ...extraShapes];
      }
    }

    const randomLeftShape = shapePool[Math.floor(Math.random() * shapePool.length)];
    setLeftShape(randomLeftShape);

    const shapeMap = {
      circle: <div className="shape circle"></div>,
      square: <div className="shape square"></div>,
      triangle: <div className="shape triangle"></div>,
      star: (
        <svg width="50" height="50" viewBox="0 0 24 24" fill="black">
          <polygon points="12,2 15,10 24,10 17,15 20,23 12,18 4,23 7,15 0,10 9,10" />
        </svg>
      ),
      diamond: <div className="shape diamond"></div>,
      pentagon: <div className="shape pentagon"></div>,
      hexagon: <div className="shape hexagon"></div>,
      heart: (
        <svg width="50" height="50" viewBox="0 0 24 24" fill="black">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      ),
      oval: (
        <svg width="80" height="50" viewBox="0 0 100 50" fill="black">
          <ellipse cx="50" cy="25" rx="45" ry="22" />
        </svg>
      )
    };

    setDisplayedShape(shapeMap[randomLeftShape]);

    // 난이도에 따른 매치 확률 설정
    let matchProbability = 0.4; // 기본값 (hard)
    if (difficulty === "easy") {
      matchProbability = 0.5; // Easy: 50%
    } else if (difficulty === "medium") {
      matchProbability = 0.45; // Medium: 45%
    } else if (difficulty === "hard") {
      matchProbability = 0.4; // Hard: 40%
    }

    const isMatchTrial = Math.random() < matchProbability;

    let newRightShapeName;
    if (isMatchTrial) {
      newRightShapeName = randomLeftShape;
    } else {
      const nonMatchPool = shapePool.filter((shape) => shape !== randomLeftShape);
      newRightShapeName = nonMatchPool[Math.floor(Math.random() * nonMatchPool.length)];
    }

    setRightShapeName(newRightShapeName);
    guessStartTimeRef.current = Date.now();
  }, [guessCount, difficulty]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCountdown(null);
      setReady(true);
      respondedRef.current = false;
      setLeftShape("");
      setDisplayedShape("");
      setRightShapeName("");
    }
  }, [countdown]);

  useEffect(() => {
    if (!ready) return;

    const timerId = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setGameOver(true);
          clearInterval(timerId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerId);
  }, [ready]);

  // 게임이 시작되면 첫 번째 문제를 생성
  useEffect(() => {
    if (ready && !gameOver && leftShape === "" && !respondedRef.current) {
      setupNewStimuli();
    }
  }, [ready, gameOver, leftShape, setupNewStimuli]);

  const handleUserResponse = useCallback((isUserSayingMatch) => {
    if (gameOver || respondedRef.current) return;
    respondedRef.current = true;

    const reactionTime = Date.now() - guessStartTimeRef.current;
    const isMatch = leftShape === rightShapeName;

    let isCorrect = false;
    if (isUserSayingMatch && isMatch) {
      isCorrect = true;
    } else if (!isUserSayingMatch && !isMatch) {
      isCorrect = true;
    }

    if (isCorrect) {
      // 정답: 카운트만 증가 (최종 점수는 정확도 × 100)
      setCorrectCount((prev) => prev + 1);
      setSumReactionTime((prev) => prev + reactionTime);
      setMessage(t("exercise.correct"));
    } else {
      // 오답
      setMessage(t("exercise.wrong"));
    }

    setGuessCount((prev) => prev + 1);

    setTimeout(() => {
      if (!gameOver && timeLeft > 0) {
        respondedRef.current = false;
        setupNewStimuli();
      }
    }, 500);
  }, [gameOver, leftShape, rightShapeName, timeLeft, setupNewStimuli, t]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!ready || gameOver) return;

      const key = event.key.toLowerCase();
      if (key === "m") {
        handleUserResponse(true);
      } else if (key === "n") {
        handleUserResponse(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [ready, gameOver, handleUserResponse]);

  const handleRestart = useCallback(async () => {
    setDifficulty(null);
    setGuessCount(0);
    setCorrectCount(0);
    setSumReactionTime(0);
    setTimeLeft(totalTime);
    setGameOver(false);
    setCountdown(null);
    setReady(false);
    respondedRef.current = false;
    sentResultsRef.current = false; // 다음 게임을 위해 전송 플래그 리셋
    setLeftShape("");
    setDisplayedShape("");
    setRightShapeName("");

    // RL 난이도 순서 재로드 (DifficultyOrderingService 사용)
    // 요청 시작 시점의 rlUserId 저장 (레이스 컨디션 방지)
    const currentUserId = rlUserId;
    
    // restart 연타/중복 요청 방지: 이전 restart 요청이 있으면 abort
    if (restartAbortRef.current) {
      restartAbortRef.current.abort();
      console.log('[ShapeMatch] 이전 restart RL 요청 취소');
    }
    const restartController = new AbortController();
    restartAbortRef.current = restartController;
    
    try {
      console.log('🔄 게임 재시작 - RL 난이도 순서 재로드...');
      const order = await DifficultyOrderingService.getDifficultyButtonOrder(
        currentUserId,
        'color_shape_match',
        { signal: restartController.signal, forceRefresh: true }
      );
      
      // rlUserId가 변경되었으면 응답 무시 (계정 전환 등)
      if (currentUserId !== rlUserId) {
        console.log('[ShapeMatch] 재시작 중 rlUserId 변경됨, 응답 무시:', currentUserId, '→', rlUserId);
        return;
      }

      // ✅ Cold-start UX 배너 업데이트 (재시작 시에도 최신 상태 반영)
      setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
      
      const list = Array.isArray(order) 
        ? order 
        : (order?.ordering || order?.ordered_levels || []);
      
      // 유효한 레벨만 추출 (객체 배열 유지)
      const validLevels = list
        .filter(item => {
          if (!item) return false;
          const level = typeof item === 'string' ? item : item.level;
          return ['easy', 'medium', 'hard'].includes(level);
        })
        .map(item => typeof item === 'string' 
          ? { level: item, confidence: 0.5, displayName: item.charAt(0).toUpperCase() + item.slice(1) }
          : item
        );
      
      // 다시 한 번 확인 (응답 처리 중에도 변경될 수 있음)
      if (currentUserId !== rlUserId) {
        console.log('[ShapeMatch] 응답 처리 중 rlUserId 변경됨, setState 무시');
        return;
      }
      
      if (validLevels.length > 0) {
        setOrderedLevels(validLevels);
        console.log('🎯 재시작 후 RL 난이도 순서:', validLevels.map(l => `${l.level}(${((l.confidence ?? 0.5) * 100).toFixed(1)}%)`));
      }
    } catch (err) {
      // 취소된 요청은 정상적인 동작이므로 무시
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || err?.name === 'AbortError' || err?.message === 'canceled') {
        console.log('[ShapeMatch] 재시작 요청 취소됨');
        return;
      }
      console.error('❌ 재시작 시 RL 난이도 순서 재로드 실패:', err);
    } finally {
      // 내가 시작한 controller만 정리 (다른 restart가 이미 시작됐을 수 있음)
      if (restartAbortRef.current === restartController) {
        restartAbortRef.current = null;
      }
    }
  }, [rlUserId]);

  const accuracy = guessCount > 0 ? (correctCount / guessCount) * 100 : 0;
  const finalScore = guessCount > 0 ? (correctCount * 100 / guessCount) : 0; // 점수 = 맞춘문제수 × 100 / 총문제수
  const avgReactionTime = correctCount > 0 ? (sumReactionTime / correctCount) / 1000 : 0;
  
  // send results to database
  useEffect(() => {
    // gameOver가 풀리면 다음 게임을 위해 전송 플래그 리셋
    if (!gameOver) {
      sentResultsRef.current = false;
      return;
    }

    // 중복 전송 방지 (StrictMode/리렌더/상태변경 등)
    if (sentResultsRef.current) return;
    if (!(gameOver && correctCount > 0)) return;
    sentResultsRef.current = true;

    const sendExerciseResults = async () => {
      try {
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "ShapeMatch",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgReactionTime
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "ShapeMatch",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgReactionTime,
            score: finalScore,
            correct_count: correctCount,
            guess_count: guessCount
          };

          // 계정 기반 ID 통일: rlParams.userId 대신 rlUserId 사용
          const result = await logGameCompletionWithRL(
            'color_shape_match',
            gameResult,
            rlUserId,  // rlParams.userId 대신 계정 기반 rlUserId 사용
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Shape Match completion logged:', result.data);
          } else {
            console.error('RL Shape Match completion logging failed:', result.error);
          }
        }

        // Update performance for difficulty ordering RL system
        if (difficulty) {
          try {
            const gameResult = {
              totalQuestions: guessCount,
              correctAnswers: correctCount,
              averageReactionTime: avgReactionTime * 1000, // Convert to milliseconds
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            await DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'color_shape_match', 
              difficulty, 
              gameResult
            );
            console.log('Difficulty ordering performance updated for shape-match');
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        }
      } catch (err) {
        console.error("Error sending ShapeMatch results:", err);
        // 실패 시 다음 렌더에서 재시도 가능하게 열어둠
        sentResultsRef.current = false;
      }
    };

    sendExerciseResults();
  }, [gameOver, accuracy, avgReactionTime, correctCount, isRLMode, rlParams, finalScore, guessCount, difficulty, rlUserId]); 

  return (
    <div className="memory-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/optionsformatching")}>
          ← {t("exercise.common.back")}
        </button>
      </nav>

      {countdown !== null ? (
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : !difficulty ? (
        <div className="inner-box">
          <h1 className="exercise-title" style={{ marginTop: '50px' }}>{t("exercise.common.selectDifficulty")}</h1>
          <div className="difficulty-row" style={{ marginTop: '120px' }}>
            {orderLoading ? (
              <div style={{ color: '#666', textAlign: 'center', width: '100%' }}>
                {t("exercise.common.loadingPersonalizedOrder")}
              </div>
            ) : (
              orderedLevels.map((difficultyOption, idx) => {
                const level = typeof difficultyOption === 'string' ? difficultyOption : difficultyOption.level;
                const confidence = typeof difficultyOption === 'object' ? (difficultyOption.confidence ?? 0.7) : 0.7;
                const hintId = `hint-${level}-${idx}`;
                
                return (
                  <div key={level} className="difficulty-item">
                    <div 
                      className="button-slot"
                      style={{
                        transform: `scale(${0.97 + confidence * 0.12})`,
                        transformOrigin: 'center bottom',
                        transition: 'transform 160ms ease',
                        opacity: Math.max(0.6, confidence)
                      }}
                    >
                      <button
                        className={`difficulty-button ${level}`}
                        onClick={() => setDifficulty(level)}
                        aria-describedby={hintId}
                        style={{
                          order: idx,
                          animationDelay: `${idx * 0.1}s`
                        }}
                        title={typeof difficultyOption === 'object' 
                          ? DifficultyOrderingService.explainRecommendation(difficultyOption)
                          : 'RL 시스템 추천 난이도'
                        }
                      >
                        {t(`exercise.common.${level}`)}
                      </button>
                    </div>
                    <div 
                      id={hintId}
                      role="tooltip"
                      className="recommendation-label"
                    >
                      {idx === 0 ? t("exercise.common.mostRecommended") : idx === orderedLevels.length - 1 ? t("exercise.common.leastRecommended") : ''}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {showLearningNotice && (
            <div style={{
              width: 'min(640px, 100%)',
              margin: '12px auto 0',
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(255, 255, 255, 0.7)',
              fontSize: 20,
              lineHeight: 1.4,
              color: '#333',
              textAlign: 'center',
              alignSelf: 'center'
            }}>
              <strong>{t("exercise.common.learningInProgressTitle")}</strong>
              <br />
              {t("exercise.common.learningInProgressBody")}
            </div>
          )}
        </div>
      ) : !ready ? (
        <div className="inner-box">
          <h2 className="instructions-title">{t("exercise.instructions")}</h2>
          <p className="instructions-subtext">
            {t("exercise.shapeMatch.detailedInstruction")}
          </p>
          <button className="start-button" onClick={() => setCountdown(3)}>
            {t("exercise.ready")}
          </button>
        </div>
      ) : (
        <div className="advanced-shape-match">
          {!gameOver ? (
            <div>
              <h2 className="timer-text">{t("exercise.timeLeft")} {timeLeft}s</h2>
              <h3>{t("exercise.score")} {finalScore.toFixed(2)}</h3>

              <div className="stimuli">
                <div className="left-stimulus">
                  {displayedShape}
                </div>
                <div className="right-stimulus">{rightShapeName}</div>
              </div>

              <div className="response-buttons">
                <button className="no-match-button" onClick={() => handleUserResponse(false)}>{t("exercise.shapeMatch.noMatch")}</button>
                <button className="match-button" onClick={() => handleUserResponse(true)}>{t("exercise.shapeMatch.match")}</button>
              </div>

              <p className="message">{message}</p>
            </div>
          ) : (
            <div className="inner-boxy-box-box">
            <div className="game-over">
              <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
              <h3>{t("exercise.common.yourFinalScore")}: {finalScore.toFixed(2)}</h3>
              <h3>{t("exercise.shapeMatch.youMadeGuesses", { count: guessCount })}</h3>
              <h3>{t("exercise.common.correctAnswers")}: {correctCount}/{guessCount}</h3>
              <h3>{t("exercise.common.accuracy")}: {accuracy.toFixed(1)}%</h3>
              <h3>{t("exercise.common.averageReactionTime")}: {avgReactionTime.toFixed(2)}s</h3>
              <button className="restart-button" onClick={handleRestart}>
                {t("exercise.playAgain")}
              </button>
            </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ShapeMatch;
