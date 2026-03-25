import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./MemoryGame.css";
import { easyWords, mediumWords, hardWords } from "../../thaiWords";
import { logExerciseAttempt } from "../../api/database";
import { 
  startThaiGameWithRL, 
  logGameCompletionWithRL 
} from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

const shuffleArray = (array) => [...array].sort(() => Math.random() - 0.5);

const PALETTE = [
  "#FFD700", // gold
  "#87CEFA", // light sky blue
  "#DA70D6", // orchid
  "#FFA07A", // light salmon
  "#20B2AA", // light sea green
  "#9370DB", // medium purple
  "#FFB6C1", // light pink
];

function getRandomWords(wordsArray, count) {
  const shuffled = shuffleArray(wordsArray);
  return shuffled.slice(0, count);
}

function MemoryGame() {
  const [currentRound, setCurrentRound] = useState(1);
  const totalRounds = 3;

  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();

  // RL에서 내려오는 level 값(예: very_easy)을 i18n 키(veryEasy)로 정규화
  const getLevelI18nKey = (level) => {
    if (!level) return "easy";
    const raw = String(level).replace(/^unknown:/, "").toLowerCase();
    if (raw === "very_easy") return "veryEasy";
    if (raw === "very_hard") return "veryHard";
    return raw;
  };
  
  // RL 파라미터 추출 (URL state에서)
  const rlParams = location.state?.rlParams || null;
  const isRLMode = !!rlParams;
  const [difficulty, setDifficulty] = useState(null);
  const [difficultyOrder, setDifficultyOrder] = useState(DifficultyOrderingService.getDefaultDifficultyOrder('thai_game'));
  const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);
  const [showLearningNotice, setShowLearningNotice] = useState(false);

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);
  
  // 디버깅: rlUserId 확인
  useEffect(() => {
    console.log('[MemoryGame] rlUserId:', rlUserId, 'user:', user, 'rlParams:', rlParams);
  }, [rlUserId, user, rlParams]);
  const [showLearningPhase, setShowLearningPhase] = useState(false);
  const [selectedWords, setSelectedWords] = useState([]);
  const [cards, setCards] = useState([]);
  const [selected, setSelected] = useState([]);
  const [guesses, setGuesses] = useState([]);

  const [timer, setTimer] = useState(30);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [guessColors, setGuessColors] = useState({});
  // eslint-disable-next-line no-unused-vars
  const [matched, setMatched] = useState([]);

  // Game statistics
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [gameFinished, setGameFinished] = useState(false);

  // Load difficulty order with safe unmount handling
  useEffect(() => {
    const abortController = new AbortController();
    let isMounted = true;

    const loadDifficultyOrder = async () => {
      if (!isMounted) return;
      setIsLoadingDifficulties(true);
      
      try {
        // forceRefresh: true로 설정하여 캐시 무시하고 최신 데이터 가져오기
        const order = await DifficultyOrderingService.getDifficultyButtonOrder(
          rlUserId, 
          'thai_game',
          { signal: abortController.signal, forceRefresh: true }
        );

        // ✅ Cold-start UX: 서비스가 cold_start로 판단하면 기본 순서 + 배너 표시
        if (isMounted) {
          setShowLearningNotice(DifficultyOrderingService.isColdStartButtonOrder(order));
        }
        
        // 디버깅: 받은 순서 확인
        console.log('[MemoryGame] 받은 난이도 순서:', order?.map(o => `${o.level}(${((o.confidence ?? 0) * 100).toFixed(1)}%)`));
        
        if (isMounted) {
          // 추가 안전장치: confidence 기준으로 한 번 더 정렬
          const sortedOrder = Array.isArray(order) ? [...order].sort((a, b) => {
            const confA = a.confidence ?? a.metadata?.p_best ?? 0;
            const confB = b.confidence ?? b.metadata?.p_best ?? 0;
            if (confB !== confA) {
              return confB - confA; // confidence 내림차순
            }
            // confidence가 같으면 기본 순서 유지
            const rankMap = { 'easy': 1, 'medium': 2, 'hard': 3, 'very_easy': 0, 'very_hard': 4 };
            const rankA = rankMap[a.level] ?? 999;
            const rankB = rankMap[b.level] ?? 999;
            return rankA - rankB;
          }) : order;
          
          console.log('[MemoryGame] 정렬 후 난이도 순서:', sortedOrder?.map(o => `${o.level}(${((o.confidence ?? 0) * 100).toFixed(1)}%)`));
          
          setDifficultyOrder(sortedOrder);
        }
      } catch (error) {
        if (error.name === 'AbortError' || error.name === 'CanceledError') {
          return;
        }
        console.error('Error loading difficulty order:', error);
        if (isMounted) {
          setDifficultyOrder(DifficultyOrderingService.getDefaultDifficultyOrder('thai_game'));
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

  // 게임 완료 시 RL 로깅
  useEffect(() => {
    const sendGameResults = async () => {
      if (!gameFinished || currentRound !== totalRounds) return;
      
      try {
        // 일반 데이터베이스 로깅
        const accuracy = totalAttempts > 0 ? (totalCorrect / totalAttempts) * 100 : 0;
        await logExerciseAttempt({
          exercise: "MemoryGame",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: 0 // MemoryGame doesn't track reaction time
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "MemoryGame",
            timestamp: new Date().toISOString(),
            accuracy,
            total_correct: totalCorrect,
            total_attempts: totalAttempts,
            rounds_completed: totalRounds
          };

          const result = await logGameCompletionWithRL(
            'memorygame',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Memory Game completion logged:', result.data);
          } else {
            console.error('RL Memory Game completion logging failed:', result.error);
          }
        }

        // Update performance for difficulty ordering
        if (difficulty) {
          try {
            const gameResult = {
              score: accuracy,
              totalQuestions: totalAttempts,
              correctAnswers: totalCorrect,
              averageReactionTime: 0, // Memory game doesn't track reaction time
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'thai_game', 
              difficulty, 
              gameResult
            );
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        }
      } catch (err) {
        console.error("Error sending Memory Game results:", err);
      }
    };

    sendGameResults();
  }, [gameFinished, currentRound, totalRounds, totalCorrect, totalAttempts, isRLMode, rlParams, difficulty, rlUserId]); 

  useEffect(() => {
    if (!gameStarted) return;

    if (checked) return;

    if (timer === 0) {
      setGameOver(true);
      return;
    }

    const countdown = setInterval(() => {
      setTimer((prevTime) => (prevTime > 0 ? prevTime - 1 : 0));
    }, 1000);

    return () => clearInterval(countdown);
  }, [timer, gameStarted, checked]);

  const handleDifficultySelect = (level) => {
    setDifficulty(level);
    setShowLearningPhase(true);

    let selectedWordsData;
    let wordCount;
    
    if (level === "easy") {
      // Easy mode: select only Easy words (3 pairs)
      wordCount = 3;
      selectedWordsData = getRandomWords(easyWords, wordCount);
    } else if (level === "medium") {
      // Medium mode: 50% Easy words + 50% Medium words (5 pairs)
      wordCount = 5;
      const easyCount = Math.ceil(wordCount / 2);
      const mediumCount = wordCount - easyCount;
      
      const easySelected = getRandomWords(easyWords, easyCount);
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      selectedWordsData = [...easySelected, ...mediumSelected];
    } else {
      // Hard mode: 50% Medium words + 50% Hard words (6 pairs)
      wordCount = 6;
      const mediumCount = Math.ceil(wordCount / 2);
      const hardCount = wordCount - mediumCount;
      
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      const hardSelected = getRandomWords(hardWords, hardCount);
      selectedWordsData = [...mediumSelected, ...hardSelected];
    }

    setSelectedWords(selectedWordsData);

    const shuffledCards = shuffleArray([
      ...selectedWordsData.map((word) => ({
        text: word.thai,
        match: word.english,
        type: "thai",
      })),
      ...selectedWordsData.map((word) => ({
        text: word.english,
        match: word.thai,
        type: "english",
      })),
    ]);
    setCards(shuffledCards);
  };

  const handleStartGame = async () => {
    // RL 모드인 경우 RL 파라미터와 함께 게임 시작
    if (isRLMode && rlParams) {
      try {
        const result = await startThaiGameWithRL(
          difficulty,
          rlParams.userId,
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          console.log('RL Thai Game started:', result.data);
        } else {
          console.error('RL Thai Game start failed:', result.error);
        }
      } catch (error) {
        console.error('Error starting RL Thai Game:', error);
      }
    }

    let initialTime = 30;
    if (difficulty === "medium") {
      initialTime = 45;
    } else if (difficulty === "hard") {
      initialTime = 60;
    }
    setTimer(initialTime);

    setGameOver(false);
    setShowLearningPhase(false);
    setGameStarted(true);
    setSelected([]);
    setGuesses([]);
    setMatched([]);
    setChecked(false);
    setGuessColors({});
  };

  const handleSelect = (index) => {
    if (selected.length === 2 || checked) return;
    if (selected.includes(index)) return;

    const newSelected = [...selected, index];
    setSelected(newSelected);

    if (newSelected.length === 2) {
      const firstCard = cards[newSelected[0]];
      const secondCard = cards[newSelected[1]];

      if (firstCard.type === secondCard.type) {
        alert("Please connect a Thai word with its English translation.");
        setTimeout(() => {
          setSelected([]);
        }, 500);
        return;
      }
      const color = PALETTE[guesses.length % PALETTE.length];

      setGuessColors((prev) => ({
        ...prev,
        [newSelected[0]]: color,
        [newSelected[1]]: color,
      }));

      setGuesses((prev) => [...prev, newSelected]);
      setTimeout(() => {
        setSelected([]);
      }, 800);
    }
  };


  const handleCheckAnswers = () => {
    let newGuessColors = {};
    let correctCount = 0;
  
    guesses.forEach(([i, j]) => {
      const a = cards[i], b = cards[j];
      const correct = a.match === b.text && b.match === a.text;
      const color = correct ? "#4CAF50" : "#e74c3c"; // green or red
      newGuessColors[i] = color;
      newGuessColors[j] = color;
      if (correct) correctCount++;
    });
  
    setGuessColors(newGuessColors);
    setChecked(true);
    setGameOver(false);
    setMatched(
      Object.entries(newGuessColors)
        .filter(([_, c]) => c === "#4CAF50")
        .flatMap(([idx]) => [+idx])
    );

    // Update statistics
    setTotalCorrect(prev => prev + correctCount);
    setTotalAttempts(prev => prev + guesses.length);
  };
  
  const handleNextRound = () => {
    if (currentRound < totalRounds) {
      setCurrentRound((prevRound) => prevRound + 1);
      setChecked(false);
      setSelected([]);
      setGuesses([]);
      setMatched([]);
      setGameOver(false);
      setShowLearningPhase(true);
      setGuessColors({});

      let selectedWordsData;
      let wordCount;
      
      if (difficulty === "easy") {
        // Easy mode: select only Easy words (3 pairs)
        wordCount = 3;
        selectedWordsData = getRandomWords(easyWords, wordCount);
      } else if (difficulty === "medium") {
        // Medium mode: 50% Easy words + 50% Medium words (5 pairs)
        wordCount = 5;
        const easyCount = Math.ceil(wordCount / 2);
        const mediumCount = wordCount - easyCount;
        
        const easySelected = getRandomWords(easyWords, easyCount);
        const mediumSelected = getRandomWords(mediumWords, mediumCount);
        selectedWordsData = [...easySelected, ...mediumSelected];
      } else {
        // Hard mode: 50% Medium words + 50% Hard words (6 pairs)
        wordCount = 6;
        const mediumCount = Math.ceil(wordCount / 2);
        const hardCount = wordCount - mediumCount;
        
        const mediumSelected = getRandomWords(mediumWords, mediumCount);
        const hardSelected = getRandomWords(hardWords, hardCount);
        selectedWordsData = [...mediumSelected, ...hardSelected];
      }

      setSelectedWords(selectedWordsData);

      const shuffledCards = shuffleArray([
        ...selectedWordsData.map((word) => ({
          text: word.thai,
          match: word.english,
          type: "thai",
        })),
        ...selectedWordsData.map((word) => ({
          text: word.english,
          match: word.thai,
          type: "english",
        })),
      ]);
      setCards(shuffledCards);

      let initialTime = 30;
      if (difficulty === "medium") initialTime = 45;
      if (difficulty === "hard") initialTime = 60;

      setTimer(initialTime);
    } else {
      // Game finished
      setGameFinished(true);
    }
  };

  // Send results to database when game is finished
  useEffect(() => {
    const sendExerciseResults = async () => {
      if (!gameFinished || totalAttempts === 0) return;
      
      try {
        const accuracy = (totalCorrect / totalAttempts) * 100;
        await logExerciseAttempt({
          exercise: "MemoryGame",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: 0 // Memory game doesn't track reaction time
        });
      } catch (err) {
        console.error("Error sending MemoryGame results:", err);
      }
    };

    sendExerciseResults();
  }, [gameFinished, totalCorrect, totalAttempts]);

  return (
    <div className="memory-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button
          className="logout-button"
          onClick={() => navigate("/exerciseselection")}
        >
          ← {t("exercise.common.back")}
        </button>
      </nav>

      <div className="inner-box">
        {!difficulty ? (
          <div className="difficulty-selection" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
            <h3 className="game-title">{t("exercise.common.selectDifficulty")}</h3>
            <p style={{ fontSize: '24px', margin: '0', textAlign: 'center', color: 'var(--primary-text-color)' }}>{t("exercise.memoryGame.matchThaiWords")}</p>
            {isLoadingDifficulties ? (
              <div style={{ marginTop: '40px', textAlign: 'center' }}>
                <p>{t("exercise.common.loadingDifficultyOptions")}</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: '20px', flexWrap: 'nowrap' }}>
                {difficultyOrder && difficultyOrder.length > 0 ? (
                  difficultyOrder.map((difficultyOption, index) => {
                    const explanation = DifficultyOrderingService.explainRecommendation(difficultyOption);
                    const hintId = `hint-${difficultyOption.level}-${index}`;
                    const levelKey = getLevelI18nKey(difficultyOption.level);
                    return (
                      <div key={difficultyOption.level} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <button
                          className={`difficulty-button ${difficultyOption.level}`}
                          onClick={() => handleDifficultySelect(difficultyOption.level)}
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
                          {index === 0
                            ? t("exercise.common.mostRecommended")
                            : index === difficultyOrder.length - 1
                              ? t("exercise.common.leastRecommended")
                              : ""}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  // 기본 버튼들 (RL 시스템이 아직 초기화되지 않았거나 실패한 경우)
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <button
                        className="difficulty-button easy"
                        onClick={() => handleDifficultySelect("easy")}
                      >
                        {t("exercise.common.easy")}
                      </button>
                      <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}>
                        {t("exercise.common.mostRecommended")}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <button
                        className="difficulty-button medium"
                        onClick={() => handleDifficultySelect("medium")}
                      >
                        {t("exercise.common.medium")}
                      </button>
                      <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}></div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <button
                        className="difficulty-button hard"
                        onClick={() => handleDifficultySelect("hard")}
                      >
                        {t("exercise.common.hard")}
                      </button>
                      <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}>
                        {t("exercise.common.leastRecommended")}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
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
        ) : showLearningPhase ? (
          <div className="learning-phase">
            <h3 className="instructions-text">{t("exercise.memoryGame.learningPhase")}</h3>
            <div className="learning-grid">
              {selectedWords.map((pair, index) => (
                <div key={index} className="learning-item">
                  <p className="thai-word">{pair.thai}</p>
                  <p className="english-word">{pair.english}</p>
                </div>
              ))}
            </div>
            <button className="start-button" onClick={handleStartGame}>
              {t("exercise.ready")}
            </button>
          </div>
        ) : (
          <div>
            <p className="round-text">{t("exercise.memoryGame.round", { current: currentRound, total: totalRounds })}</p>
            {gameOver ? <p className="game-over">{t("exercise.gameOver")}</p>
              : <p className="timer-text">{t("exercise.timeLeft")} {timer}s</p>}

            <div className="grid">
            {cards.map((card, idx) => {
              const isSelected = selected.includes(idx);
              const isGuessed  = guesses.flat().includes(idx);
              const isChecked  = checked;

              let classes = ["card"];
              let style   = {};

              if (!isChecked) {
                if (isSelected) classes.push("selected");
            
                if (guessColors[idx]) {
                  style.backgroundColor = guessColors[idx];
                  style.color           = "#000";
                } else if (isGuessed) {
                  classes.push("guessed");
                }
              } else {
                if (guessColors[idx]) {
                  style.backgroundColor = guessColors[idx];
                  style.color           = "#fff";
                }
              }

              return (
                <button
                  key={idx}
                  className={classes.join(" ")}
                  style={style}
                  onClick={() => handleSelect(idx)}
                  disabled={gameOver || isGuessed}
                >
                  {card.text}
                </button>
              );
            })}
            </div>
            <div>
              {!checked && (
                <button
                  className="check-answers-button"
                  onClick={handleCheckAnswers}
                  disabled={guesses.length === 0}
                >
{t("exercise.instructions")}
                </button>
              )}
              {checked && (
                <div className="results-container">
                  <h2 className="results-text">
                  You got{" "}
                  {
                    guesses.filter((guess) => {
                      if (guess.length !== 2) return false;
                      const firstCard = cards[guess[0]];
                      const secondCard = cards[guess[1]];
                      return (
                        firstCard.match === secondCard.text &&
                        secondCard.match === firstCard.text
                      );
                    }).length
                  }{" "}
                  out of {(cards.length / 2)} correct!
                </h2>
                </div>
              )}
              {checked && currentRound < totalRounds && (
                <button
                  className="check-answers-button"
                  onClick={() => handleNextRound()}
                >
{t("exercise.next")}
                </button>
              )}

                {checked && currentRound === totalRounds && (
                  <button
                    className="check-answers-button"
                    onClick={() => {
                      setGameFinished(true);
                      navigate("/exerciseselection");
                    }}
                  >
{t("exercise.backToHome")}
                  </button>
                )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default MemoryGame;
