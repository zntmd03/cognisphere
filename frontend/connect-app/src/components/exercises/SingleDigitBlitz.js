import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./SingleDigitBlitz.css";
import "./MemoryGame.css";
import { logExerciseAttempt } from "../../api/database";
import { logGameCompletionWithRL } from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver"; 

const ROUND_SECONDS = 60;
const OPS = ["+", "-", "×"];

function generateProblem(difficulty = "hard") {
  let ops = [...OPS];
  let maxNum = 9;
  
  // ?????? ??? ???
  if (difficulty === "easy") {
    // Easy: ????????? 1-5 ??
    ops = ["+", "-"];
    maxNum = 5;
  } else if (difficulty === "medium") {
    // Medium: ???, ??, ??, 1-7 ??
    ops = ["+", "-", "×"];
    maxNum = 7;
  } else if (difficulty === "hard") {
    // Hard: ?? ???, 1-9 ?? (??)
    ops = [...OPS];
    maxNum = 9;
  }
  
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = 1 + Math.floor(Math.random() * maxNum);
  let b = 1 + Math.floor(Math.random() * maxNum);
  if (op === "-" && a < b) [a, b] = [b, a];
  const answer = op === "×" ? a * b : op === "+" ? a + b : a - b;
  return { a, b, op, answer };
}

export default function SingleDigitBlitz() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();

  const getLevelI18nKey = (level) => {
    if (!level) return "easy";
    const raw = String(level).replace(/^unknown:/, "").toLowerCase();
    if (raw === "very_easy") return "veryEasy";
    if (raw === "very_hard") return "veryHard";
    return raw;
  };
  
  // RL ????? ??
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;
  const [difficulty, setDifficulty] = useState(null);
  const [ready,      setReady]      = useState(false);
  const [countdown,  setCountdown]  = useState(null);
  const [difficultyOrder, setDifficultyOrder] = useState(DifficultyOrderingService.getDefaultDifficultyOrder('single_digit_blitz'));
  const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);       
  const [showLearningNotice, setShowLearningNotice] = useState(false);
  const [timeLeft,   setTimeLeft]   = useState(ROUND_SECONDS);
  const [problem,    setProblem]    = useState(null);
  const [input,      setInput]      = useState("");
  const [correct,    setCorrect]    = useState(0);
  const [total,      setTotal]      = useState(0);
  const [finished,   setFinished]   = useState(false);
  const [sumRT, setSumRT] = useState(0);
  const [skipped] = useState(false);
  const [terminatedEarly] = useState(false);

  // Get RL User ID - ??????RL???????ID ???
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);

  const timerRef = useRef(null);
  const problemStartRef = useRef(null);

  // Load difficulty order with safe unmount handling
  useEffect(() => {
    const abortController = new AbortController();
    let isMounted = true;

    const loadDifficultyOrder = async () => {
      if (!isMounted) return;
      setIsLoadingDifficulties(true);
      
      try {
        const order = await DifficultyOrderingService.getDifficultyButtonOrder(
          rlUserId, 
          'single_digit_blitz',
          { signal: abortController.signal, forceRefresh: true }
        );
        
        if (isMounted) {
          setDifficultyOrder(order);
          setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
        }
      } catch (error) {
        if (error.name === 'AbortError' || error.name === 'CanceledError') {
          return;
        }
        console.error('Error loading difficulty order:', error);
        if (isMounted) {
          setDifficultyOrder(DifficultyOrderingService.getDefaultDifficultyOrder('single_digit_blitz'));
          setShowLearningNotice(false);
        }
      } finally {
        if (isMounted) {
          setIsLoadingDifficulties(false);
        }
      }
    };

    loadDifficultyOrder();

    return () => {
      isMounted = false;
      abortController.abort();
    };
  }, [rlUserId]);

  const primeRound = () => {                              
    setCountdown(3);          
    setFinished(false);
    setReady(false);        
  };

  const handleRestart = () => {
    setDifficulty(null);
    setCountdown(3);          
    setFinished(false);
    setReady(false);        
  };

  const actuallyStart = useCallback(() => {                          
    setReady(true);
    setTimeLeft(ROUND_SECONDS);
    const next = generateProblem(difficulty);
    problemStartRef.current = Date.now();
    setProblem(next);
    setInput("");
    setCorrect(0);
    setTotal(0);
    setFinished(false);
  }, [difficulty]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const id = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(id);
    }
    setCountdown(null);
    actuallyStart();
  }, [countdown, actuallyStart]);

  useEffect(() => {
    if (!ready || finished) return;
    clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [ready, finished]);

  const handleSubmit = () => {
    if (input.trim() === "") return;
  
    const isCorrect = parseInt(input, 10) === problem.answer;
    const reactionTime = Date.now() - problemStartRef.current;
  
    if (isCorrect) {
      setCorrect(c => c + 1);
      setSumRT(prev => prev + reactionTime); 
    }
  
    setTotal(t => t + 1);
    setInput("");
  
    const next = generateProblem(difficulty);
    problemStartRef.current = Date.now();
    setProblem(next);
  };  

  const accuracy = total > 0 ? (correct / total) * 100 : 0;
  const avgRT = correct > 0 ? (sumRT / correct) / 1000 : 0;

  // send results to backend
  useEffect(() => {
    const sendExerciseResults = async () => {
      try {
        // ??? ????????? ??
        await logExerciseAttempt({
          exercise: "SingleDigitBlitz",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgRT
        });

        // RL ?????? RL ?????????? ???
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "SingleDigitBlitz",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgRT,
            score: correct,
            correct_count: correct,
            total_count: total
          };

          const result = await logGameCompletionWithRL(
            'single-digit-blitz',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Single Digit Blitz completion logged:', result.data);
          } else {
            console.error('RL Single Digit Blitz completion logging failed:', result.error);
          }
        }
      } catch (err) {
        console.error("Error sending SingleDigitBlitz results:", err);
      }
    };

    if (finished && correct > 0) {
      sendExerciseResults();
      
      // Update performance for difficulty ordering
      if (difficulty) {
        try {
          const gameResult = {
            score: accuracy,
            totalQuestions: total,
            correctAnswers: correct,
            averageReactionTime: avgRT,
            completed: !skipped && !terminatedEarly,
            skipped,
            terminatedEarly
          };
          
          DifficultyOrderingService.updatePerformanceFromGameResult(
            rlUserId, 
            'single_digit_blitz', 
            difficulty, 
            gameResult
          );
        } catch (error) {
          console.error('Error updating difficulty performance:', error);
        }
      }
    }
  }, [finished, accuracy, avgRT, correct, isRLMode, rlParams, total, difficulty, skipped, terminatedEarly, rlUserId]); 

  if (countdown !== null) {
    return (
      <div className="exercise-container">
        <nav className="nav-bar">
          <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        </nav>
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      </div>
    );
  }

  if (!difficulty) {
    return (
      <div className="exercise-container">
        <nav className="nav-bar">
          <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
          <div className="navbar-separator"></div>
          <DarkModeToggle />
          <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
            ? {t("exercise.common.back")}
          </button>
        </nav>
        <div className="inner-box">
          <h1 className="exercise-title" style={{ marginTop: '50px' }}>{t("exercise.common.selectDifficulty")}</h1>
          {isLoadingDifficulties ? (
            <div style={{ marginTop: '120px', textAlign: 'center' }}>
              <p>{t("exercise.common.loadingDifficultyOptions")}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: '20px', flexWrap: 'nowrap', marginTop: '120px' }}>
              {difficultyOrder.map((difficultyOption, index) => {
                const explanation = DifficultyOrderingService.explainRecommendation(difficultyOption);
                const hintId = `hint-${difficultyOption.level}-${index}`;
                const levelKey = getLevelI18nKey(difficultyOption.level);
                return (
                  <div key={difficultyOption.level} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <button
                      className={`difficulty-button ${difficultyOption.level}`}
                      onClick={() => {
                        setDifficulty(difficultyOption.level);
                        primeRound();
                      }}
                      aria-describedby={hintId}
                      style={{
                        opacity: Math.max(0.6, difficultyOption.confidence),
                        transform: `scale(${0.97 + difficultyOption.confidence * 0.12})`,
                        transition: 'opacity 160ms ease, transform 160ms ease',
                        position: 'relative'
                      }}
                      title={explanation}
                    >
                      {t(`exercise.common.${levelKey}`)}
                    </button>
                    <div 
                      id={hintId}
                      role="tooltip"
                      style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px', textAlign: 'center' }}>
                      {index === 0 ? t("exercise.common.mostRecommended") : index === difficultyOrder.length - 1 ? t("exercise.common.leastRecommended") : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {showLearningNotice && !isLoadingDifficulties && (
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
      </div>
    );
  }

  if (!ready && difficulty) {
    return (
      <div className="exercise-container">
        <nav className="nav-bar">
          <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
          <div className="navbar-separator"></div>
          <DarkModeToggle />
          <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
            ? {t("exercise.common.back")}
          </button>
        </nav>
        <div className="inner-box">
          <h2 className="instructions-title">{t("exercise.instructions")}</h2>
          <p className="instructions-subtext">
            {t("exercise.singleDigitBlitz.detailedInstruction")}
          </p>
          <button className="start-button" onClick={primeRound}>
            {t("exercise.ready")}
          </button>
        </div>
      </div>
    );
  }

  /* ?????????????????? game / results ?????????????????? */
  return (
    <div className="exercise-container">
      <div className="nav-bar">
        <div className="title">CogniSphere</div>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ? {t("exercise.common.back")}
        </button>
      </div>

      {!finished ? (
        <div className="inner-box">
        <div className="game-area">
          <h2 className="status-text">{t("exercise.timeLeft")} {timeLeft}s</h2>

          <div className="problem-display">
            {problem.a} {problem.op} {problem.b} =
          </div>

          <div className="answer-area">
            <input
              className="answer-input"
              type="number"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSubmit()}
              autoFocus
            />
            <button className="start-button" onClick={handleSubmit}>{t("exercise.common.submit")}</button>
          </div>

          <p className="status-text">{t("exercise.singleDigitBlitz.correctCount", { correct, total })}</p>
        </div>
        </div>
      ) : (
        <div className="inner-box">
        <div className="game-over">
        <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
          <p>{t("exercise.singleDigitBlitz.youAnsweredProblems", { count: total })}</p>
          <p>{t("exercise.singleDigitBlitz.correctAnswersLabel")} {correct}</p>
          <p>{t("exercise.singleDigitBlitz.accuracyLabel")} {accuracy.toFixed(1)}%</p>
          <p>{t("exercise.singleDigitBlitz.averageReactionTimeSeconds", { time: avgRT.toFixed(2) })}</p> 
          <button className="restart-button" onClick={handleRestart}>{t("exercise.playAgain")}</button>
        </div>
        </div>
      )}
    </div>
  );
}
