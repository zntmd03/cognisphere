import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./EasyColorMatch.css";
import { logExerciseAttempt } from "../../api/database";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

const COLORS = ["red", "blue", "green", "yellow"];      
const TOTAL_TIME = 45;                                  

export default function EasyColorMatch() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, null);
  }, [user]);

  const [ready,      setReady]      = useState(false);
  const [countdown,  setCountdown]  = useState(null);
  const [timeLeft,   setTimeLeft]   = useState(TOTAL_TIME);

  const [leftColor,  setLeftColor]  = useState("");
  const [rightWord,  setRightWord]  = useState("");
  const [message,    setMessage]    = useState("");

  const [guessCnt,   setGuessCnt]   = useState(0);

  const respondedRef          = useRef(false);
  const guessStartTimeRef     = useRef(null);

  const [correctCnt, setCorrectCnt]   = useState(0);
  const [sumRT,      setSumRT]        = useState(0);  
  const newTrial = useCallback(() => {
    setMessage("");

    const left  = COLORS[Math.floor(Math.random() * COLORS.length)];
    const match = Math.random() < 0.5;                       

    const right = match
      ? left
      : COLORS.filter(c => c !== left)[
          Math.floor(Math.random() * (COLORS.length - 1))
        ];

    setLeftColor(left);
    setRightWord(right);
    guessStartTimeRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(t);
    }
    setCountdown(null);
    setReady(true);
    respondedRef.current = false;
    setLeftColor("");
    setRightWord("");
  }, [countdown]);

  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      setTimeLeft(t => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [ready]);

  // 게임이 시작되면 첫 번째 문제를 생성
  useEffect(() => { 
    if (ready && timeLeft > 0 && leftColor === "" && !respondedRef.current) {
      newTrial(); 
    }
  }, [ready, timeLeft, leftColor, newTrial]);
  useEffect(() => { if (timeLeft === 0) respondedRef.current = true; },
            [timeLeft]);

  const handleAnswer = useCallback(isMatchSaid => {
    if (respondedRef.current || timeLeft === 0) return;
    respondedRef.current = true;

    const rt  = (Date.now() - guessStartTimeRef.current) / 1000; // sec
    const ok  = (leftColor === rightWord) === isMatchSaid;

    if (ok) {
      // 정답: 1점 (최종 점수는 정확도 × 100)
      setMessage(t("exercise.correct"));
      setCorrectCnt(c => c + 1);
      setSumRT(ms => ms + rt * 1000);
    } else {
      // 오답: 0점
      setMessage(t("exercise.wrong"));
    }
    
    setGuessCnt(c => c + 1);

    setTimeout(() => { 
      if (timeLeft > 0) {
        respondedRef.current = false;
        newTrial(); 
      }
    }, 500);
  }, [timeLeft, leftColor, rightWord, newTrial, t]);

  useEffect(() => {
    const onKey = e => {
      if (!ready || timeLeft === 0) return;
      if (e.key.toLowerCase() === "m") handleAnswer(true);
      if (e.key.toLowerCase() === "n") handleAnswer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, timeLeft, handleAnswer]);

  const restart = () => {
    setReady(false); setCountdown(null); setTimeLeft(TOTAL_TIME);
    setGuessCnt(0); setMessage("");
    setCorrectCnt(0);
    setSumRT(0);
    respondedRef.current = false;
    setLeftColor("");
    setRightWord("");
  };

  const accuracy = guessCnt > 0 ? (correctCnt / guessCnt) * 100 : 0;
  const finalScore = guessCnt > 0 ? (correctCnt * 100 / guessCnt) : 0; // 점수 = 맞춘문제수 × 100 / 총문제수
  const avgRT    = correctCnt > 0 ? (sumRT / correctCnt) / 1000 : 0;   // sec

  // send results to database function
  useEffect(() => {
    if (timeLeft === 0 && correctCnt > 0) {
      const sendResults = async () => {
        try {
          await logExerciseAttempt({
            exercise: "EasyColorMatch",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgRT
          });

          // Update performance for difficulty ordering RL system
          try {
            const gameResult = {
              totalQuestions: guessCnt,
              correctAnswers: correctCnt,
              averageReactionTime: avgRT * 1000, // Convert to milliseconds
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            await DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'color_shape_match', 
              'easy', 
              gameResult
            );
            console.log('Difficulty ordering performance updated for color-match easy');
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        } catch (err) {
          console.error("Error sending EasyColorMatch results:", err);
        }
      };
  
      sendResults();
    }
  }, [timeLeft, accuracy, avgRT, correctCnt, guessCnt, rlUserId]);
  
  return (
    <div className="easy-memory-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <button className="logout-button" onClick={() => navigate("/optionsformatching")}>← {t("exercise.common.back")}</button>
      </nav>

      {/* countdown */}
      {countdown !== null && (
        <div className="countdown-screen"><h1>{countdown}</h1></div>
      )}

      {/* instructions */}
      {!ready && countdown === null && (
        <div className="inner-box">
        <h2 className="instructions-title">{t("exercise.instructions")}</h2>
        <p className="instructions-subtext">{t("exercise.colorMatch.detailedInstruction")}</p>
        <button className="start-button" onClick={() => setCountdown(3)}>
          {t("exercise.ready")}</button>
      </div>      
      )}

      {/* game */}
      {ready && countdown === null && timeLeft > 0 && (
        <div className="easy-color-match">
          <h2 className="timer-text">{t("exercise.timeLeft")} {timeLeft}s</h2>
          <h3>{t("exercise.score")} {finalScore.toFixed(2)}</h3>

          <div className="stimuli">
            {/* colored card */}
            <div className="color-card" style={{ background: leftColor }} />
            {/* word */}
            <div className="right-stimulus">{rightWord}</div>
          </div>

          <div className="response-buttons">
            <button className="no-match-button" onClick={() => handleAnswer(false)}>{t("exercise.colorMatch.noMatch")}</button>
            <button className="match-button"    onClick={() => handleAnswer(true)}>{t("exercise.colorMatch.match")}</button>
          </div>

          <p className="message">{message}</p>
        </div>
      )}

      {/* game-over */}
      {ready && timeLeft === 0 && (
        <div className="inner-box">
          <div className="game-over">
            <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
            <h3>{t("exercise.common.finalScore")}: {finalScore.toFixed(2)}</h3>
            <h3>{t("exercise.colorMatch.guessCount", { count: guessCnt })}</h3>
            <h3>{t("exercise.colorMatch.correctAnswers", { correct: correctCnt, total: guessCnt })}</h3>
            <h3>{t("exercise.colorMatch.accuracy", { accuracy: accuracy.toFixed(1) })}</h3>
            <h3>{t("exercise.colorMatch.avgReactionTime", { time: avgRT.toFixed(2) })}</h3>
            <button className="restart-button" onClick={restart}>{t("exercise.playAgain")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
