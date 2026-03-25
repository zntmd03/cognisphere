import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./SpeedProcessing.css";
import { logExerciseAttempt } from "../../api/database";
import { 
  startNumberSprintWithRL, 
  logGameCompletionWithRL 
} from "../../api/rlService";

function SpeedProcessing() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  
  // RL 파라미터 추출 (URL state에서)
  const rlParams = location.state?.rlParams || null;
  const isRLMode = !!rlParams;
  const [numbers, setNumbers] = useState([]);
  const [startTime, setStartTime] = useState(null);
  const [reactionTime, setReactionTime] = useState(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(100); // exercise timer
  const [gameOver, setGameOver] = useState(false);
  const [countdown, setCountdown] = useState(null); // starting countdown
  const [ready, setReady] = useState(false);
  const [clickedNumbers, setClickedNumbers] = useState({});
  const [guessCount, setGuessCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [sumReactionTime, setSumReactionTime] = useState(0);

  const sampleNums = [2, 4, 5, 1, 3]; // numbers to use for sample
  const correctNumber = 5; // define the correct number for sample

  const handleSampleClick = (num) => {
    setClickedNumbers((prev) => ({
      ...prev,
      [num]: num === correctNumber ? "correct" : "wrong",
    }));
  };

  useEffect(() => {
    console.log("Countdown:", countdown);
    if (countdown === null) return;

    if (countdown > 0) {
      // Exercise start countdown
      const timer1 = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
      return () => clearTimeout(timer1);

    } else {
      // Exercise Timer
      setStartTime(Date.now());
      const timer = setInterval(() => {
        console.log("time left:", timeLeft);
        setTimeLeft(prevTime => {
          if (prevTime <= 1) {
            clearInterval(timer);
            setGameOver(true);
            return 0;
          }
          return prevTime - 1;
        });
      }, 1000);

      return () => clearInterval(timer); // Cleanup on unmount
    }

  }, [countdown, timeLeft]);

  function generateNumbers() {
    if (!gameOver) {
      const newNumbers = new Set();

      while (newNumbers.size < 5) {
        newNumbers.add(Math.floor(Math.random() * 100));
      }

      setNumbers([...newNumbers]); // convert set to array
      setClickedNumbers({})
    }
  }

  function handleClick(number) {
    if (gameOver) return;
  
    const maxNumber = Math.max(...numbers);
    const endTime = Date.now();
    const reaction = endTime - startTime;
  
    setGuessCount(prev => prev + 1);
  
    const isCorrect = number === maxNumber;
    setClickedNumbers((prev) => ({
      ...prev,
      [number]: isCorrect ? "correct" : "wrong",
    }));
  
    if (isCorrect) {
      setCorrectCount(prev => prev + 1);
      setSumReactionTime(prev => prev + reaction);
      setReactionTime(reaction);
      setScore(prev => prev + 1);
      generateNumbers();
      setStartTime(Date.now());
    }
  }

  const startExercise = async () => {
    // RL 모드인 경우 RL 파라미터와 함께 게임 시작
    if (isRLMode && rlParams) {
      try {
        const result = await startNumberSprintWithRL(
          'medium', // 기본 난이도
          rlParams.userId,
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          console.log('RL Number Sprint started:', result.data);
        } else {
          console.error('RL Number Sprint start failed:', result.error);
        }
      } catch (error) {
        console.error('Error starting RL Number Sprint:', error);
      }
    }
    
    generateNumbers()
    setTimeLeft(30);
    setCountdown(3);
    setReady(true);
  };

  const accuracy = guessCount > 0 ? (correctCount / guessCount) * 100 : 0;
  const avgReactionTime = correctCount > 0 ? (sumReactionTime / correctCount) / 1000 : 0;

  // send results to database
  useEffect(() => {
    const sendExerciseResults = async () => {
      try {
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "NumberSprint",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgReactionTime
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "NumberSprint",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgReactionTime,
            score: score,
            correct_count: correctCount,
            guess_count: guessCount
          };

          const result = await logGameCompletionWithRL(
            'speed-processing',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Number Sprint completion logged:', result.data);
          } else {
            console.error('RL Number Sprint completion logging failed:', result.error);
          }
        }
      } catch (err) {
        console.error("Error sending NumberSprint results:", err);
      }
    };

    if (gameOver && correctCount > 0) {
      sendExerciseResults();
    }
  }, [gameOver, accuracy, avgReactionTime, correctCount, isRLMode, rlParams, score, guessCount]);

  return (
    <div className="exercise-container speed-processing-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← {t("exercise.common.back")}
        </button>
      </nav>

      {countdown !== null && countdown !== 0 ? (
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : (
        <div className="inner-box">
          {!ready ? (
            <div className="instructions-container">
              <h1 className="instructions-title">{t("exercise.instructions")}</h1>
              <p className="instructions-text">
                {t("exercise.speedProcessing.instruction")}
              </p>
              <p className="exercise-text">{t("exercise.speedProcessing.tryItOut")}</p>
              <div className="number-container">
                {sampleNums.map((num, index) => (
                  <div key={index} className="button-wrapper">
                    <button
                      key={index}
                      className={`number-button ${clickedNumbers[num]}`}
                      onClick={() => handleSampleClick(num)}
                    >
                      {num}
                    </button>
                    {clickedNumbers[num] === "correct" ? (
                      <span className="correct-check">✓</span>
                    ) : clickedNumbers[num] === "wrong" ? (
                      <span className="wrong-x">✖</span>
                    ) : (
                      <span className="unclicked">.</span>
                    )}
                  </div>
                ))}
              </div>
              <button className="start-exercise-button" onClick={() => startExercise()}>{t("exercise.start")}</button>
            </div>
          ) : (gameOver ? (
            <div className="game-over">
              <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
              <p className="game-over-score">{t("exercise.score")} {score}</p>
              <p className="game-over-score">{t("exercise.common.accuracy")}: {accuracy.toFixed(1)}%</p>
              <p className="game-over-score">{t("exercise.common.averageReactionTime")}: {avgReactionTime.toFixed(2)}s</p>
              <button className="restart-button" onClick={() => window.location.reload()}>{t("exercise.playAgain")}</button>
            </div>
          ) : (
            <>
              <p className="exercise-text">{t("exercise.timeLeft")} {timeLeft}s</p>
              <p className="exercise-text">{t("exercise.speedProcessing.findFive")}</p>
              <div className="number-container">
                {numbers.map((num, index) => (
                  <div key={index} className="button-wrapper">
                    <button
                      key={index}
                      className={`number-button ${clickedNumbers[num]}`}
                      onClick={() => handleClick(num)}
                    >
                      {num}
                    </button>
                    {clickedNumbers[num] === "correct" ? (
                      <span className="correct-check">✓</span>
                    ) : clickedNumbers[num] === "wrong" ? (
                      <span className="wrong-x">✖</span>
                    ) : (
                      <span className="unclicked">.</span>
                    )}
                  </div>
                ))}
              </div>
              {reactionTime && <p>{t("exercise.speedProcessing.reactionTimeMs", { ms: reactionTime })}</p>}
              <p className="exercise-text">{t("exercise.score")} {score}</p>
            </>
          )
          )}
        </div>
      )}

    </div>
  );
}

export default SpeedProcessing;
