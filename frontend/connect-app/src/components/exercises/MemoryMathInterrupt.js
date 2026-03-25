import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import { easyWords, mediumWords, hardWords } from "../../thaiWords";
import { logExerciseAttempt } from "../../api/database";
import "./MemoryGame.css";
import "./SingleDigitBlitz.css";
import { logGameCompletionWithRL } from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

const PALETTE = ["#FFD700", "#87CEFA", "#DA70D6", "#FFA07A", "#20B2AA", "#9370DB", "#FFB6C1"];
const OPS = ["+", "-", "×"];
const PAIRS_PER_DIFFICULTY = {
  easy: 4,
  medium: 5,
  hard: 6
};
const GRID_LAYOUT = {
  easy: { rows: 2, cols: 4 },
  medium: { rows: 1, cols: 5 },
  hard: { rows: 2, cols: 3 }
};
const MEMORIZATION_TIME = 20; // seconds
const HARD_MEMORIZATION_TIME = 30; // seconds for hard mode
const MATH_PROBLEMS_PER_ROUND = 5;
const ROUNDS_PER_DIFFICULTY = {
  easy: 2,
  medium: 1,
  hard: 1
};

function shuffleArray(array) {
  return [...array].sort(() => Math.random() - 0.5);
}

function getRandomWords(wordsArray, count) {
  const shuffled = shuffleArray(wordsArray);
  return shuffled.slice(0, count);
}

function generateProblem(difficulty) {
  const op = OPS[Math.floor(Math.random() * OPS.length)];
  let a, b;
  
  if (difficulty === "easy") {
    // Easy: use numbers 1,2,3,4,5
    a = 1 + Math.floor(Math.random() * 5);
    b = 1 + Math.floor(Math.random() * 5);
  } else if (difficulty === "medium") {
    // Medium: use numbers 5,6,7,8,9
    a = 5 + Math.floor(Math.random() * 5);
    b = 5 + Math.floor(Math.random() * 5);
  } else {
    // Hard: two-digit numbers up to 50 for addition/subtraction, 7~12 range for multiplication
    if (op === "×") {
      a = 7 + Math.floor(Math.random() * 6); // 7~12
      b = 7 + Math.floor(Math.random() * 6); // 7~12
    } else {
      // Addition/subtraction: two-digit numbers in 10~50 range
      a = 10 + Math.floor(Math.random() * 41); // 10~50
      b = 10 + Math.floor(Math.random() * 41); // 10~50
    }
  }
  
  if (op === "-" && a < b) [a, b] = [b, a];
  const answer = op === "×" ? a * b : op === "+" ? a + b : a - b;
  return { a, b, op, answer };
}

export default function MemoryMathInterrupt() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  
  // RL 파라미터 추출
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;
  const [step, setStep] = useState("difficulty-select"); // difficulty-select, instruction, memorize, math, match, result
  const [round, setRound] = useState(1);
  const [difficulty, setDifficulty] = useState(null);
  const [difficultyOrder, setDifficultyOrder] = useState(DifficultyOrderingService.getDefaultDifficultyOrder('memory-math-interrupt'));
  const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);
  const [showLearningNotice, setShowLearningNotice] = useState(false);

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);
  const [cards, setCards] = useState([]);
  const [memorizePairs, setMemorizePairs] = useState([]);
  const [memorizationTimer, setMemorizationTimer] = useState(MEMORIZATION_TIME);
  const [instructionTimer, setInstructionTimer] = useState(30);
  const [mathProblems, setMathProblems] = useState([]);
  const [currentMathIndex, setCurrentMathIndex] = useState(0);
  const [mathInput, setMathInput] = useState("");
  const [mathCorrect, setMathCorrect] = useState(0);
  const [mathTotal, setMathTotal] = useState(0);
  const [mathSumRT, setMathSumRT] = useState(0);
  const mathStartRef = useRef(null);
  const [selected, setSelected] = useState([]);
  const [guesses, setGuesses] = useState([]);
  const [checked, setChecked] = useState(false);
  const [guessColors, setGuessColors] = useState({});
  const [memoryCorrect, setMemoryCorrect] = useState(0);
  const [memoryTotal, setMemoryTotal] = useState(0);
  const [rounds, setRounds] = useState([]);
  const [finished, setFinished] = useState(false);

  // Track used colors for the round
  const [usedColors, setUsedColors] = useState([]);

  // Load difficulty order
  useEffect(() => {
    const abortController = new AbortController();
    let isMounted = true;

    const loadDifficultyOrder = async () => {
      if (!isMounted) return;
      setIsLoadingDifficulties(true);
      
      try {
        const order = await DifficultyOrderingService.getDifficultyButtonOrder(
          rlUserId, 
          'memory-math-interrupt',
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
          setDifficultyOrder(DifficultyOrderingService.getDefaultDifficultyOrder('memory-math-interrupt'));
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

  // Handle difficulty selection
  const handleDifficultySelect = (level) => {
    setDifficulty(level);
    setRound(1);
    setRounds([]);
    setInstructionTimer(30);
    setStep("instruction");
  };

  // Handle instruction skip
  const handleInstructionSkip = () => {
    startRoundWithDifficulty(difficulty);
  };

  // Instruction timer effect
  useEffect(() => {
    if (step !== "instruction") return;
    if (instructionTimer === 0) {
      startRoundWithDifficulty(difficulty);
      return;
    }
    const countdown = setInterval(() => {
      setInstructionTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(countdown);
  }, [instructionTimer, step, difficulty]);

  // Get instruction content based on difficulty
  const getInstructionContent = () => {
    const pairCount = PAIRS_PER_DIFFICULTY[difficulty] || 4;
    const memorizationTime = difficulty === "hard" ? HARD_MEMORIZATION_TIME : MEMORIZATION_TIME;
    const roundCount = ROUNDS_PER_DIFFICULTY[difficulty] || 1;
    
    return [
      `1. Game sequence: Card memorization phase → Math game phase → Card matching phase. This sequence is 1 round, and in ${difficulty} mode, ${roundCount} round${roundCount > 1 ? 's' : ''} will be played.`,
      `2. When the game starts, you have ${memorizationTime} seconds to memorize ${pairCount} word pairs in the cards.`,
      `3. Solve ${MATH_PROBLEMS_PER_ROUND} math problems.`,
      `4. Complete the card matching game.`
    ];
  };

  // Calculate font size based on text length
  const calculateFontSize = (thaiText, englishText) => {
    const maxLength = Math.max(thaiText.length, englishText.length);
    
    if (maxLength <= 10) return { thai: '1.2em', english: '1.1em' };
    if (maxLength <= 15) return { thai: '1.1em', english: '1.0em' };
    if (maxLength <= 20) return { thai: '1.0em', english: '0.95em' };
    if (maxLength <= 25) return { thai: '0.95em', english: '0.9em' };
    return { thai: '0.9em', english: '0.85em' };
  };

  // Start round with explicit difficulty parameter
  const startRoundWithDifficulty = (difficultyLevel) => {
    setUsedColors([]);
    const pairCount = PAIRS_PER_DIFFICULTY[difficultyLevel] || 4;
    console.log(`Difficulty: ${difficultyLevel}, Pair count: ${pairCount}`);
    
    let words;
    if (difficultyLevel === "easy") {
      // Easy mode: select only Easy words
      words = getRandomWords(easyWords, pairCount);
    } else if (difficultyLevel === "medium") {
      // Medium mode: 50% Easy words + 50% Medium words
      const easyCount = Math.ceil(pairCount / 2);
      const mediumCount = pairCount - easyCount;
      
      const easySelected = getRandomWords(easyWords, easyCount);
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      words = [...easySelected, ...mediumSelected];
    } else {
      // Hard mode: 50% Medium words + 50% Hard words
      const mediumCount = Math.ceil(pairCount / 2);
      const hardCount = pairCount - mediumCount;
      
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      const hardSelected = getRandomWords(hardWords, hardCount);
      words = [...mediumSelected, ...hardSelected];
    }
    
    console.log(`Words loaded: ${words.length}`);
    setMemorizePairs(words); // Store the pairs for memorization phase
    setCards(shuffleArray([
      ...words.map((word) => ({ text: word.thai, match: word.english, type: "thai" })),
      ...words.map((word) => ({ text: word.english, match: word.thai, type: "english" })),
    ]));
    setMemorizationTimer(difficultyLevel === "hard" ? HARD_MEMORIZATION_TIME : MEMORIZATION_TIME);
    setStep("memorize");
    setMathProblems(Array.from({ length: MATH_PROBLEMS_PER_ROUND }, () => generateProblem(difficultyLevel)));
    setCurrentMathIndex(0);
    setMathInput("");
    setMathCorrect(0);
    setMathTotal(0);
    setMathSumRT(0);
    setSelected([]);
    setGuesses([]);
    setChecked(false);
    setGuessColors({});
    setMemoryCorrect(0);
    setMemoryTotal(0);
  };

  // Start a new round (for round progression)
  const startRound = () => {
    setUsedColors([]);
    const pairCount = PAIRS_PER_DIFFICULTY[difficulty] || 4;
    console.log(`Difficulty: ${difficulty}, Pair count: ${pairCount}`);
    
    let words;
    if (difficulty === "easy") {
      // Easy mode: select only Easy words
      words = getRandomWords(easyWords, pairCount);
    } else if (difficulty === "medium") {
      // Medium mode: 50% Easy words + 50% Medium words
      const easyCount = Math.ceil(pairCount / 2);
      const mediumCount = pairCount - easyCount;
      
      const easySelected = getRandomWords(easyWords, easyCount);
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      words = [...easySelected, ...mediumSelected];
    } else {
      // Hard mode: 50% Medium words + 50% Hard words
      const mediumCount = Math.ceil(pairCount / 2);
      const hardCount = pairCount - mediumCount;
      
      const mediumSelected = getRandomWords(mediumWords, mediumCount);
      const hardSelected = getRandomWords(hardWords, hardCount);
      words = [...mediumSelected, ...hardSelected];
    }
    
    console.log(`Words loaded: ${words.length}`);
    setMemorizePairs(words); // Store the pairs for memorization phase
    setCards(shuffleArray([
      ...words.map((word) => ({ text: word.thai, match: word.english, type: "thai" })),
      ...words.map((word) => ({ text: word.english, match: word.thai, type: "english" })),
    ]));
    setMemorizationTimer(difficulty === "hard" ? HARD_MEMORIZATION_TIME : MEMORIZATION_TIME);
    setStep("memorize");
    setMathProblems(Array.from({ length: MATH_PROBLEMS_PER_ROUND }, () => generateProblem(difficulty)));
    setCurrentMathIndex(0);
    setMathInput("");
    setMathCorrect(0);
    setMathTotal(0);
    setMathSumRT(0);
    setSelected([]);
    setGuesses([]);
    setChecked(false);
    setGuessColors({});
    setMemoryCorrect(0);
    setMemoryTotal(0);
  };

  // Memorization timer effect
  useEffect(() => {
    if (step !== "memorize") return;
    if (memorizationTimer === 0) {
      setStep("math");
      mathStartRef.current = Date.now();
      return;
    }
    const countdown = setInterval(() => {
      setMemorizationTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(countdown);
  }, [memorizationTimer, step]);

  // Math phase: handle submit
  const handleMathSubmit = () => {
    if (mathInput.trim() === "") return;
    const isCorrect = parseInt(mathInput, 10) === mathProblems[currentMathIndex].answer;
    const reactionTime = Date.now() - mathStartRef.current;
    if (isCorrect) setMathCorrect((c) => c + 1);
    setMathTotal((t) => t + 1);
    setMathSumRT((prev) => prev + reactionTime);
    if (currentMathIndex + 1 < MATH_PROBLEMS_PER_ROUND) {
      setCurrentMathIndex((idx) => idx + 1);
      setMathInput("");
      mathStartRef.current = Date.now();
    } else {
      setStep("match");
      setMathInput("");
    }
  };

  // Card matching logic
  const handleSelect = (index) => {
    if (selected.length === 2 || checked) return;
    if (selected.includes(index)) return;
    const newSelected = [...selected, index];
    setSelected(newSelected);
    if (newSelected.length === 2) {
      const firstCard = cards[newSelected[0]];
      const secondCard = cards[newSelected[1]];
      // Only allow one thai + one english
      if (firstCard.type === secondCard.type) {
        // Invalid pair, allow retry
        setTimeout(() => setSelected([]), 400);
        return;
      }
      // Assign a unique color for this pair
      let color = null;
      for (let c of PALETTE) {
        if (!usedColors.includes(c)) {
          color = c;
          break;
        }
      }
      // If all colors used, start reusing (fallback)
      if (!color) color = PALETTE[guesses.length % PALETTE.length];
      setGuessColors((prev) => ({ ...prev, [newSelected[0]]: color, [newSelected[1]]: color }));
      setGuesses((prev) => [...prev, newSelected]);
      setUsedColors((prev) => [...prev, color]);
      setTimeout(() => setSelected([]), 800);
    }
  };

  // Check answers for matching
  const handleCheckAnswers = () => {
    let newGuessColors = {};
    let correctCount = 0;
    guesses.forEach(([i, j]) => {
      const a = cards[i], b = cards[j];
      const correct = a.match === b.text && b.match === a.text;
      const color = correct ? "#4CAF50" : "#e74c3c";
      newGuessColors[i] = color;
      newGuessColors[j] = color;
      if (correct) correctCount++;
    });
    setGuessColors(newGuessColors);
    setChecked(true);
    setMemoryCorrect(correctCount);
    setMemoryTotal(guesses.length);
    setTimeout(() => {
      // Save round stats
      const memory_accuracy = guesses.length > 0 ? correctCount / guesses.length : 0;
      const math_accuracy = mathTotal > 0 ? mathCorrect / mathTotal : 0;
      const avg_math_reaction_time = mathCorrect > 0 ? mathSumRT / mathCorrect : 0;
      setRounds((prev) => [...prev, { memory_accuracy, math_accuracy, avg_math_reaction_time }]);
      if (round < ROUNDS_PER_DIFFICULTY[difficulty]) {
        setRound((r) => r + 1);
        startRound();
      } else {
        setStep("result");
        setFinished(true);
      }
    }, 1500);
  };

  // When finished, send results
  useEffect(() => {
    if (!finished) return;
         const totalRounds = rounds.length;
     const memoryAccSum = rounds.reduce((sum, r) => sum + (r.memory_accuracy || 0), 0);
     const mathAccSum = rounds.reduce((sum, r) => sum + (r.math_accuracy || 0), 0);
     const avgMathRTSum = rounds.reduce((sum, r) => sum + (r.avg_math_reaction_time || 0), 0);
     const avg_reaction_time = totalRounds > 0 ? avgMathRTSum / totalRounds : 0;
     const memory_accuracy = totalRounds > 0 ? memoryAccSum / totalRounds : 0;
     const math_accuracy = totalRounds > 0 ? mathAccSum / totalRounds : 0;
     const avg_math_reaction_time = totalRounds > 0 ? avgMathRTSum / totalRounds : 0;
    
    // Calculate Final Score based on the provided formula
    const calculateFinalScore = () => {
      // Matching Score (0~100점) - 맞춘 쌍 개수 × (100/총쌍수)
      const pairCount = PAIRS_PER_DIFFICULTY[difficulty] || 4;
      const correctPairs = Math.round(memory_accuracy * pairCount);
      const matchingScore = (correctPairs / pairCount) * 100;
      const matchingTimeBonus = avg_math_reaction_time <= 3000 ? 10 : avg_math_reaction_time >= 5000 ? -5 : 0;
      const totalMatchingScore = Math.max(0, Math.min(100, matchingScore + matchingTimeBonus));
      
      // Arithmetic Score (0~100점) - 맞춘 문제 개수 × (100/총문제수)
      const correctMathProblems = Math.round(math_accuracy * MATH_PROBLEMS_PER_ROUND);
      const arithmeticScore = (correctMathProblems / MATH_PROBLEMS_PER_ROUND) * 100;
      const arithmeticTimeBonus = avg_math_reaction_time <= 2000 ? 20 : avg_math_reaction_time >= 5000 ? -10 : 0;
      const totalArithmeticScore = Math.max(0, Math.min(100, arithmeticScore + arithmeticTimeBonus));
      
      // Dual-Task Bonus (0~20점) - 전환 반응 시간이 1.5초 이하면 +20점, 3초 이상이면 0점
      const dualTaskBonus = avg_math_reaction_time <= 1500 ? 20 : avg_math_reaction_time >= 3000 ? 0 : 10;
      
      // Final Score with weights
      const alpha = 0.4; // Matching weight
      const beta = 0.4;  // Arithmetic weight
      const gamma = 0.2; // Dual-task weight
      
      const finalScore = alpha * totalMatchingScore + beta * totalArithmeticScore + gamma * dualTaskBonus;
      return Math.round(finalScore);
    };
    
    const finalScore = calculateFinalScore();
    
    // Try to log exercise attempt, but don't break the game if it fails
    const logResults = async () => {
      try {
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "memory_math_interrupt",
          timestamp: new Date().toISOString(),
          avg_reaction_time,
          total_score: finalScore,
          memory_accuracy,
          math_accuracy,
          avg_math_reaction_time,
          rounds
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "memory_math_interrupt",
            timestamp: new Date().toISOString(),
            avg_reaction_time,
            total_score: finalScore,
            memory_accuracy,
            math_accuracy,
            avg_math_reaction_time,
            rounds: rounds.length,
            difficulty: difficulty
          };

          const result = await logGameCompletionWithRL(
            'memory-math-interrupt',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Memory Math Interrupt completion logged:', result.data);
          } else {
            console.error('RL Memory Math Interrupt completion logging failed:', result.error);
          }
        }

        // Update performance for difficulty ordering
        if (difficulty) {
          try {
            const gameResult = {
              score: finalScore,
              totalQuestions: rounds.length * MATH_PROBLEMS_PER_ROUND,
              correctAnswers: Math.round(math_accuracy * rounds.length * MATH_PROBLEMS_PER_ROUND),
              averageReactionTime: avg_math_reaction_time,
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'memory-math-interrupt', 
              difficulty, 
              gameResult
            );
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        }
      } catch (error) {
        console.warn('Failed to log exercise attempt:', error);
        // Don't show error to user, just log it
      }
    };

    logResults();
  }, [finished, rounds, difficulty, isRLMode, rlParams, rlUserId]);

  // UI
  return (
    <div className="memory-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← {t("exercise.common.back")}
        </button>
      </nav>
      <div className="inner-box">
        {step === "difficulty-select" ? (
          <div className="difficulty-selection" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px', marginTop: '-40px' }}>
            <h3 className="game-title">{t("exercise.common.selectDifficulty")}</h3>
            <p style={{ textAlign: 'center', margin: '0', color: '#000', fontSize: '1.5em' }}>{t("exercise.memoryMathInterrupt.description")}</p>
            {isLoadingDifficulties ? (
              <div style={{ marginTop: '40px', textAlign: 'center' }}>
                <p>{t("exercise.common.loadingDifficultyOptions")}</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: '20px', flexWrap: 'nowrap', width: '100%', marginTop: '40px' }}>
                {difficultyOrder && difficultyOrder.length > 0 ? (
                  difficultyOrder.map((difficultyOption, index) => {
                    const explanation = DifficultyOrderingService.explainRecommendation(difficultyOption);
                    const hintId = `hint-${difficultyOption.level}-${index}`;
                    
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
                          {t(`exercise.common.${difficultyOption.level}`)}
                        </button>
                        <div 
                          id={hintId}
                          role="tooltip"
                          style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px', textAlign: 'center' }}>
                          {index === 0 ? t("exercise.common.mostRecommended") : index === difficultyOrder.length - 1 ? t("exercise.common.leastRecommended") : ''}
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
        ) : step === "instruction" ? (
          <div className="instruction-phase" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
            <h2 className="instructions-text">Game Instructions</h2>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '15px', width: '95%', maxWidth: '800px' }}>
              {getInstructionContent().map((instruction, index) => (
                <p key={index} style={{ textAlign: 'left', margin: '0', fontSize: '1.4em', lineHeight: '1.5' }}>
                  {instruction}
                </p>
              ))}
            </div>
            <button className="start-button" onClick={handleInstructionSkip}>
              Skip
            </button>
          </div>
        ) : step === "memorize" ? (
          <div>
            <h3 className="instructions-text">{t("exercise.memoryMathInterrupt.memorizeTheseCards")}</h3>
            {difficulty === "easy" && (
              <h2 className="round-display">{t("exercise.memoryMathInterrupt.roundLabel", { current: round, total: ROUNDS_PER_DIFFICULTY[difficulty] })}</h2>
            )}
            <p className="timer-text">{t("exercise.timeLeft")} {memorizationTimer}s</p>
            <div
              className="grid"
              style={{
                display: 'grid',
                gridTemplateRows: difficulty === "easy" ? 'repeat(2, 1fr)' : `repeat(${GRID_LAYOUT[difficulty].rows}, 1fr)`,
                gridTemplateColumns: difficulty === "easy" ? 'repeat(2, 1fr)' : `repeat(${GRID_LAYOUT[difficulty].cols}, 1fr)`,
                gap: '12px',
                justifyItems: 'center',
                alignItems: 'center',
                marginTop: difficulty === "medium" ? '30px' : '0px',
                justifyContent: difficulty === "medium" ? 'center' : 'start'
              }}
            >
                             {memorizePairs.map((pair, idx) => {
                 const { thai, english } = pair;
                 const { thai: thaiFontSize, english: englishFontSize } = calculateFontSize(thai, english);
                 return (
                 <button key={idx} className="card" disabled style={{ 
                   width: '140px', 
                   height: '120px',
                   fontSize: '1.1em',
                   display: 'flex',
                   flexDirection: 'column',
                   justifyContent: 'center',
                   alignItems: 'center',
                   padding: '8px',
                   textAlign: 'center',
                   overflow: 'hidden',
                   wordWrap: 'break-word',
                   wordBreak: 'break-word'
                 }}>
                  <div style={{ 
                    fontWeight: 'bold', 
                    marginBottom: '4px',
                    whiteSpace: 'normal',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                    color: 'black',
                    fontSize: thaiFontSize,
                    lineHeight: '1.2'
                  }}>{thai}</div>
                  <div style={{
                    whiteSpace: 'normal',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                    color: 'black',
                    fontSize: englishFontSize,
                    lineHeight: '1.2'
                  }}>{english}</div>
                </button>
              );
            })}
            </div>
          </div>
        ) : step === "math" ? (
          <div>
            <h2 className="instructions-text">{t("exercise.memoryMathInterrupt.solveMathProblems", { current: currentMathIndex + 1, total: MATH_PROBLEMS_PER_ROUND })}</h2>
            <div className="problem-display">
              {mathProblems[currentMathIndex].a} {mathProblems[currentMathIndex].op} {mathProblems[currentMathIndex].b} =
            </div>
            <div className="answer-area">
              <input className="answer-input" type="number" value={mathInput} onChange={e => setMathInput(e.target.value)} onKeyDown={e => e.key === "Enter" && handleMathSubmit()} autoFocus />
              <button className="start-button" onClick={handleMathSubmit}>{t("exercise.common.submit")}</button>
            </div>
            {mathTotal > 0 && <p className="status-text">{t("exercise.memoryMathInterrupt.correctCount", { correct: mathCorrect, total: mathTotal })}</p>}
          </div>
        ) : step === "match" && !checked ? (
          <div>
            <h2 className="instructions-text">{t("exercise.memoryMathInterrupt.matchTheCards")}</h2>
                         <div className="grid" style={{
               display: 'grid',
               gridTemplateRows: `repeat(${GRID_LAYOUT[difficulty].rows}, 1fr)`,
               gridTemplateColumns: `repeat(${GRID_LAYOUT[difficulty].cols}, 1fr)`,
               gap: '12px',
               justifyItems: 'center',
               alignItems: 'center'
             }}>
              {cards.map((card, idx) => {
                const isSelected = selected.includes(idx);
                const isGuessed = guesses.flat().includes(idx);
                let classes = ["card"];
                let style = {};
                if (isSelected) classes.push("selected");
                if (guessColors[idx]) {
                  style.backgroundColor = guessColors[idx];
                  style.color = "#000";
                } else if (isGuessed) {
                  classes.push("guessed");
                }
                return (
                  <button key={idx} className={classes.join(" ")} style={{
                    ...style,

                  }} onClick={() => handleSelect(idx)} disabled={isGuessed}>
                    {card.text}
                  </button>
                );
              })}
            </div>
            <button className="check-answers-button" onClick={handleCheckAnswers} disabled={guesses.length === 0}>{t("exercise.memoryMathInterrupt.checkAnswers")}</button>
          </div>
        ) : step === "match" && checked ? (
          <div>
            <h2 className="results-text">{t("exercise.memoryMathInterrupt.matchingResults", { correct: memoryCorrect, total: memoryTotal })}</h2>
            <p>{t("exercise.memoryMathInterrupt.preparingNextRound")}</p>
          </div>
        ) : step === "result" ? (
          <div className="game-over">
            <h2 className="game-over-title">{t("exercise.gameOver")}</h2>
            <div className="results-summary">
              {(() => {
                const totalRounds = rounds.length;
                const memoryAccSum = rounds.reduce((sum, r) => sum + (r.memory_accuracy || 0), 0);
                const mathAccSum = rounds.reduce((sum, r) => sum + (r.math_accuracy || 0), 0);
                const avgMathRTSum = rounds.reduce((sum, r) => sum + (r.avg_math_reaction_time || 0), 0);
                const memory_accuracy = totalRounds > 0 ? memoryAccSum / totalRounds : 0;
                const math_accuracy = totalRounds > 0 ? mathAccSum / totalRounds : 0;
                const avg_math_reaction_time = totalRounds > 0 ? avgMathRTSum / totalRounds : 0;
               
               // Calculate Final Score - (Memory 60% + Math 40%) + Time Bonus, capped at 100
               const memoryScore = Math.round(memory_accuracy * 100); // Memory accuracy as percentage
               const mathScore = Math.round(math_accuracy * 100); // Math accuracy as percentage
               
               // Time bonus based on reaction time (faster = more bonus)
               let timeBonus = 0;
               if (avg_math_reaction_time <= 2000) timeBonus = 20; // Very fast: +20
               else if (avg_math_reaction_time <= 3000) timeBonus = 15; // Fast: +15
               else if (avg_math_reaction_time <= 4000) timeBonus = 10; // Medium: +10
               else if (avg_math_reaction_time <= 5000) timeBonus = 5; // Slow: +5
               else timeBonus = 0; // Very slow: no bonus
               
               // Calculate final score: (Memory 60% + Math 40%) + Time Bonus, but capped at 100
               const accuracyScore = Math.round(0.6 * memoryScore + 0.4 * mathScore);
               const finalScore = Math.min(100, accuracyScore + timeBonus);
               
               // Calculate subscore details
               const totalPairs = PAIRS_PER_DIFFICULTY[difficulty] * totalRounds;
               const totalMathProblems = MATH_PROBLEMS_PER_ROUND * totalRounds;
               
                                 return (
                   <>
                    <p><strong>{t("exercise.memoryMathInterrupt.finalScoreLabel")}</strong> {finalScore}</p>
                                         <p><strong>{t("exercise.memoryMathInterrupt.memoryGameLabel")}</strong> {Math.round(memory_accuracy * totalPairs)} / {totalPairs} ({(memory_accuracy * 100).toFixed(1)}%)</p>
                     <p><strong>{t("exercise.memoryMathInterrupt.mathGameLabel")}</strong> {Math.round(math_accuracy * totalMathProblems)} / {totalMathProblems} ({(math_accuracy * 100).toFixed(1)}%)</p>
                    <p><strong>{t("exercise.memoryMathInterrupt.averageReactionTimeLabel")}</strong> {(avg_math_reaction_time / 1000).toFixed(2)}s</p>
                   </>
                 );
              })()}
            </div>
            <button className="restart-button" onClick={() => window.location.reload()}>{t("exercise.playAgain")}</button>
          </div>
        ) : null}
      </div>
    </div>
  );
} 