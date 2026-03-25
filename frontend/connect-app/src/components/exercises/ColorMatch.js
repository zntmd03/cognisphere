import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./ColorMatch.css";
import "./MemoryGame.css"; // 난이도 버튼 스타일을 위해 추가
import { logExerciseAttempt } from "../../api/database";
import { logGameCompletionWithRL } from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

const initialColors = ["red", "blue", "green", "yellow"];
const extraColors = ["purple", "orange"];
const totalTime = 45;

function ColorMatch() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  
  // ✅ OptionsForColor에서 hard 선택 시 전달되는 값
  const initialDifficulty = location.state?.initialDifficulty || null;

  // RL 파라미터 추출
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);

  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(null);
  // ✅ initialDifficulty가 있으면 난이도 선택 화면을 스킵할 수 있게 초기값으로 설정
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  
  // RL 난이도 순서 상태
  const [orderedLevels, setOrderedLevels] = useState(['easy', 'medium', 'hard']);
  const [orderLoading, setOrderLoading] = useState(true);
  const [showLearningNotice, setShowLearningNotice] = useState(false);
  const abortRef = useRef(null);

  const [guessCount, setGuessCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [sumReactionTime, setSumReactionTime] = useState(0);

  const [leftWord, setLeftWord] = useState("");
  const [leftColor, setLeftColor] = useState("");
  const [rightWord, setRightWord] = useState("");
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [message, setMessage] = useState("");
  const [gameOver, setGameOver] = useState(false);

  const respondedRef = useRef(false);
  const guessStartTimeRef = useRef(null);

  // ✅ initialDifficulty로 들어온 경우: 곧바로 카운트다운 시작 (난이도 선택/설명 화면 우회)
  useEffect(() => {
    if (!initialDifficulty) return;
    if (gameOver) return;
    if (ready) return;
    if (countdown !== null) return;
    // difficulty는 이미 initialDifficulty로 세팅되어 있음
    setCountdown(3);
  }, [initialDifficulty, countdown, ready, gameOver]);

  useEffect(() => {
    console.log("[ColorMatch] MOUNT", location.key, location.pathname);
    return () => console.log("[ColorMatch] UNMOUNT", location.key, location.pathname);
  }, [location.key, location.pathname]);

  // RL 난이도 순서 로드 (stale-while-revalidate 패턴)
  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    
    (async () => {
      let hasCache = false;
      
      // 1) 캐시 먼저 확인 (stale-while-revalidate)
      const cacheKey = `rl_order:${rlUserId}:color-match`;
      try {
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
        if (cached && cached.data && Array.isArray(cached.data) && cached.data.length > 0) {
          const cachedLevels = cached.data
            .map(item => typeof item === 'string' ? item : item.level)
            .filter(level => ['easy', 'medium', 'hard'].includes(level));
          if (cachedLevels.length > 0) {
            setOrderedLevels(cachedLevels);
            setOrderLoading(false);
            hasCache = true;
            console.log('✅ ColorMatch: 캐시된 난이도 순서 즉시 적용:', cachedLevels);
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
          'color-match',
          { signal: controller.signal, forceRefresh: true }
        );

        // ✅ Cold-start UX: 서비스가 cold_start로 판단하면 기본 순서 + 배너 표시
        setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
        
        // 응답 처리: 다양한 형식 지원
        const list = Array.isArray(order) 
          ? order 
          : (order?.ordering || order?.ordered_levels || []);
        
        // 유효한 레벨만 추출
        const validLevels = list
          .filter(item => item && (typeof item === 'string' ? item : item.level))
          .map(item => typeof item === 'string' ? item : item.level)
          .filter(level => ['easy', 'medium', 'hard'].includes(level));
        
        if (validLevels.length > 0) {
          setOrderedLevels(validLevels);
          console.log(hasCache 
            ? '✅ ColorMatch: RL 난이도 순서 백그라운드 업데이트:' 
            : '✅ ColorMatch: RL 난이도 순서 적용:', validLevels);
        } else {
          // 빈 응답이거나 유효하지 않은 경우 기본 순서로 폴백
          if (!hasCache) {
            console.warn('⚠️ ColorMatch: RL 응답이 비어있거나 유효하지 않음. 기본 순서 사용.');
            setOrderedLevels(['easy', 'medium', 'hard']);
          }
        }
      } catch (e) {
        // 취소된 요청은 정상적인 동작이므로 무시
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED' || e?.name === 'AbortError' || e?.message === 'canceled') {
          // 조용히 무시
          return;
        }
        if (!hasCache) {
          console.warn('⚠️ ColorMatch: RL 난이도 순서 로드 실패. 기본 순서 사용.', e);
          setOrderedLevels(['easy', 'medium', 'hard']); // 폴백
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

    let colorPool = [...initialColors];
    // Adjust difficulty based on selected difficulty level
    if (difficulty === "easy") {
      colorPool = [...initialColors]; // Only basic colors
    } else if (difficulty === "medium") {
      if (guessCount >= 3) {
        colorPool = [...initialColors, ...extraColors];
      }
    } else if (difficulty === "hard") {
      if (guessCount >= 2) {
      colorPool = [...initialColors, ...extraColors];
      }
    }

    const randomLeftWord = colorPool[Math.floor(Math.random() * colorPool.length)];
    const randomLeftColor = colorPool[Math.floor(Math.random() * colorPool.length)];

    setLeftWord(randomLeftWord);
    setLeftColor(randomLeftColor);

    const isMatchTrial = Math.random() < 0.4;

    let newRightWord;
    if (isMatchTrial) {
      newRightWord = randomLeftColor;
    } else {
      const nonMatchPool = colorPool.filter((color) => color !== randomLeftColor);
      newRightWord = nonMatchPool[Math.floor(Math.random() * nonMatchPool.length)];
    }

    setRightWord(newRightWord);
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
      setLeftWord("");
      setLeftColor("");
      setRightWord("");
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
    if (ready && !gameOver && leftWord === "" && !respondedRef.current) {
      setupNewStimuli();
    }
  }, [ready, gameOver, leftWord, setupNewStimuli]);

  const handleUserResponse = useCallback((isUserSayingMatch) => {
    if (gameOver || respondedRef.current) return;
    respondedRef.current = true;

    const reactionTime = Date.now() - guessStartTimeRef.current;
    const isMatch = leftColor === rightWord;

    let isCorrect = false;
    if (isUserSayingMatch && isMatch) {
      isCorrect = true;
    } else if (!isUserSayingMatch && !isMatch) {
      isCorrect = true;
    }

    if (isCorrect) {
      // 정답: 카운트만 증가 (최종 점수는 정확도 × 100)
      setMessage(t("exercise.correct"));
      setCorrectCount((prev) => prev + 1);
      setSumReactionTime((prev) => prev + reactionTime);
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
  }, [gameOver, leftColor, rightWord, timeLeft, setupNewStimuli, t]);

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

  const handleRestart = async () => {
    setDifficulty(null);
    setGuessCount(0);
    setCorrectCount(0);
    setSumReactionTime(0);
    setTimeLeft(totalTime);
    setGameOver(false);
    setCountdown(null);
    setReady(false);
    respondedRef.current = false;
    setLeftWord("");
    setLeftColor("");
    setRightWord("");
  };

  const handleDifficultySelect = (level) => {
    console.log("[ColorMatch] select difficulty =", level, "path =", location.pathname);
    setDifficulty(level);
    setCountdown(3);
  };

  const accuracy = guessCount > 0 ? (correctCount / guessCount) * 100 : 0;
  const finalScore = guessCount > 0 ? (correctCount * 100 / guessCount) : 0; // 점수 = 맞춘문제수 × 100 / 총문제수
  const avgReactionTime = correctCount > 0 ? (sumReactionTime / correctCount) / 1000 : 0;

  // send results to database 
  useEffect(() => {
    const sendExerciseResults = async () => {
      try {
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "HardColorMatch",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgReactionTime
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "HardColorMatch",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgReactionTime,
            score: finalScore,
            correct_count: correctCount,
            guess_count: guessCount
          };

          const result = await logGameCompletionWithRL(
            'color-match',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Color Match completion logged:', result.data);
          } else {
            console.error('RL Color Match completion logging failed:', result.error);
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
              'color-match', 
              difficulty, 
              gameResult
            );
            console.log('Difficulty ordering performance updated for color-match hard');
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        }

      } catch (err) {
        console.error("Error sending HardColorMatch results:", err);
      }
    };

    if (gameOver && correctCount > 0) {
      sendExerciseResults();
    }
  }, [gameOver, accuracy, avgReactionTime, correctCount, isRLMode, rlParams, finalScore, guessCount, difficulty, rlUserId]); 

  return (
    <div className="memory-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button
          className="logout-button"
          onClick={() => navigate("/optionsformatching")}
        >
          ← {t("exercise.common.back")}
        </button>
      </nav>

      {!difficulty ? (
        <div className="inner-box">
          <h1 className="exercise-title" style={{ marginTop: '50px' }}>{t("exercise.common.selectDifficulty")}</h1>
          <div className="difficulty-row" style={{ marginTop: '120px' }}>
            {orderLoading ? (
              <div style={{ color: '#666', textAlign: 'center', width: '100%' }}>
                {t("exercise.common.loadingPersonalizedOrder")}
              </div>
            ) : (
              orderedLevels.map((level, idx) => (
                <div key={level} className="difficulty-item">
                  <div className="button-slot">
                    <button
                      className={`difficulty-button ${level}`}
                      onClick={() => handleDifficultySelect(level)}
                      style={{
                        order: idx,
                        animationDelay: `${idx * 0.1}s`
                      }}
                    >
                      {t(`exercise.common.${level}`)}
                    </button>
                  </div>
                </div>
              ))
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
      ) : countdown !== null ? (
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : !ready ? (
        <div className="inner-box">
          <h2 className="instructions-title">{t("exercise.instructions")}</h2>
          <p className="instructions-subtext">
            {t("exercise.colorMatch.detailedInstruction")}
          </p>
          <button className="start-button" onClick={() => setCountdown(3)}>
{t("exercise.ready")}
          </button>
        </div>
      ) : (
        <div className="advanced-color-match">
          {!gameOver ? (
            <div>
              <h2 className="timer-text">{t("exercise.timeLeft")} {timeLeft}s</h2>
              <h3>{t("exercise.score")} {finalScore.toFixed(2)}</h3>

              <div className="stimuli">
                <div className="left-stimulus" style={{ color: leftColor }}>
                  {leftWord}
                </div>
                <div className="right-stimulus">{rightWord}</div>
              </div>

              <div className="response-buttons">
                <button
                  className="no-match-button"
                  onClick={() => handleUserResponse(false)}
                >
{t("exercise.colorMatch.noMatch")}
                </button>
                <button
                  className="match-button"
                  onClick={() => handleUserResponse(true)}
                >
{t("exercise.colorMatch.match")}
                </button>
              </div>

              <p className="message">{message}</p>
            </div>
          ) : (
          <div className="inner-boxy-box">
            <div className="game-over">
              <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
                <h4>{t("exercise.common.finalScore")}: {finalScore.toFixed(2)}</h4>
                <h4>{t("exercise.colorMatch.guessCount", { count: guessCount })}</h4>
                <h4>{t("exercise.colorMatch.correctAnswers", { correct: correctCount, total: guessCount })}</h4>
                <h4>{t("exercise.colorMatch.accuracy", { accuracy: accuracy.toFixed(1) })}</h4>
                <h4>{t("exercise.colorMatch.avgReactionTime", { time: avgReactionTime.toFixed(2) })}</h4>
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

export default ColorMatch;


