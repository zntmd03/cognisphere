import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DarkModeToggle from "../DarkModeToggle";
import "./SpeedListening.css";
import { logExerciseAttempt } from "../../api/database";
import { 
  startSpeedListeningGameWithRL, 
  submitSpeedListeningAnswerWithRL 
} from "../../api/rlService";
import DifficultyOrderingService from "../../api/difficultyOrderingService";
import { useAuth } from "../../context/AuthContext";
import { getRLUserId } from "../../utils/rlUserIdResolver";

function SpeedListening() {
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
  
  // RL 파라미터 추출 (URL state에서)
  const rlParams = location.state?.rlParams || null;
  const isRLMode = !!rlParams;
  const [gameState, setGameState] = useState("difficulty-selection"); // difficulty-selection, instructions, listening, selecting, result
  const [difficulty, setDifficulty] = useState("easy");
  const [difficultyOrder, setDifficultyOrder] = useState(DifficultyOrderingService.getDefaultDifficultyOrder('speed-listening'));
  const [isLoadingDifficulties, setIsLoadingDifficulties] = useState(false);
  const [showLearningNotice, setShowLearningNotice] = useState(false);

  // Get RL User ID - 일관된 RL용 사용자 ID 사용
  const rlUserId = useMemo(() => {
    return getRLUserId(user, rlParams);
  }, [user, rlParams]);
  const [currentGame, setCurrentGame] = useState(null);
  const [userAnswer, setUserAnswer] = useState([]);
  const [timeLeft, setTimeLeft] = useState(10);
  const [score, setScore] = useState(0);
    const [currentSoundIndex, setCurrentSoundIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [shuffledSounds, setShuffledSounds] = useState([]);
   
  const audioRefs = useRef({});
  const answerTimer = useRef(null);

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
          'speed-listening',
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
          setDifficultyOrder(DifficultyOrderingService.getDefaultDifficultyOrder('speed-listening'));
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

  // Sound mapping information - useMemo로 메모이제이션
  const SOUND_MAPPING = useMemo(() => ({
    "bird_chirp": { name: "Bird chirping", emoji: "🐦" },
    "car_horn": { name: "Car horn", emoji: "🚗" },
    "bell_ring": { name: "Bell ringing", emoji: "🔔" },
    "applause": { name: "Applause", emoji: "👏" },
    "water_drop": { name: "Water drop", emoji: "💧" },
    "dog_bark": { name: "Dog barking", emoji: "🐕" },
    "footsteps": { name: "Footsteps", emoji: "👣" },
    "door_knock": { name: "Door knocking", emoji: "🚪" },
    "clock_tick": { name: "Clock ticking", emoji: "⏰" },
    "rain_drop": { name: "Rain drop", emoji: "🌧️" }
  }), []);

  // MP3 file mapping for backend - useMemo로 메모이제이션
  const MP3_FILE_MAPPING = useMemo(() => ({
    "bird_chirp": "bird_v1_001.mp3",
    "car_horn": "car_horn_v1_001.mp3", 
    "bell_ring": "bell_v1_001.mp3",
    "applause": "appluase_v1_001.mp3",
    "water_drop": "water_drop_v1_001.mp3",
    "dog_bark": "dog_bark_v1_001.mp3",
    "footsteps": "footsteps_v1_001.mp3",
    "door_knock": "knocking_on_door_v1_001.mp3",
    "clock_tick": "clock_tick_v1_001.mp3",
    "rain_drop": "rain_drop_v1_001.mp3"
  }), []);

  // Difficulty level configuration - useMemo로 메모이제이션
  const DIFFICULTY_CONFIG = useMemo(() => ({
    easy: { 
      soundCount: 3, 
      totalDuration: 6, 
      timeLimit: 10,
      description: "Easy mode: Listen to 3 sounds and remember their order. Perfect for beginners!"
    },
    medium: { 
      soundCount: 4, 
      totalDuration: 8, 
      timeLimit: 10,
      description: "Medium mode: Challenge yourself with 4 sounds. Test your memory skills!"
    },
    hard: { 
      soundCount: 5, 
      totalDuration: 10, 
      timeLimit: 10,
      description: "Hard mode: Master 5 sounds in sequence. Only for memory experts!"
    }
  }), []);

  // Select difficulty and show instructions
  const selectDifficulty = (selectedDifficulty) => {
    setDifficulty(selectedDifficulty);
    setGameState("instructions");
  };

  // Submit answer - startAnswerTimer에서 사용되므로 먼저 정의
  const submitAnswer = useCallback(async () => {
    if (answerTimer.current) {
      clearInterval(answerTimer.current);
    }
    
    if (!currentGame || userAnswer.length === 0) {
      // Auto-submit due to timeout
      setUserAnswer([]);
      setGameState("result");
      return;
    }

    try {
      let data;
      
      if (isRLMode && rlParams) {
        // RL 모드: RL 파라미터와 함께 답안 제출
        const result = await submitSpeedListeningAnswerWithRL(
          userAnswer.map(soundId => currentGame.sounds.indexOf(soundId)),
          rlParams.userId,
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          data = { success: true, result: result.data };
        } else {
          throw new Error(result.error || 'RL answer submission failed');
        }
      } else {
        // 일반 모드: 기존 방식
        const response = await fetch('/api/speed-listening/check-answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            answer: userAnswer.map(soundId => 
              currentGame.sounds.indexOf(soundId)
            )
          })
        });
        
        data = await response.json();
      }
      
      if (data.success) {
        const newScore = data.result.score;
        setScore(newScore);
        
        // Log to database
        try {
          await logExerciseAttempt({
            exercise: "SpeedListening",
            timestamp: new Date().toISOString(),
            accuracy: newScore,
            avg_reaction_time: 0 // SpeedListening doesn't track reaction time
          });

          // Update performance for difficulty ordering
          try {
            const gameResult = {
              score: newScore,
              totalQuestions: currentGame.sounds.length,
              correctAnswers: Math.round(newScore / 100 * currentGame.sounds.length),
              averageReactionTime: 0, // SpeedListening doesn't track reaction time
              completed: true,
              skipped: false,
              terminatedEarly: false
            };
            
            DifficultyOrderingService.updatePerformanceFromGameResult(
              rlUserId, 
              'speed-listening', 
              difficulty, 
              gameResult
            );
          } catch (error) {
            console.error('Error updating difficulty performance:', error);
          }
        } catch (error) {
          console.error("Error logging exercise attempt:", error);
        }
      }
      
      setGameState("result");
    } catch (error) {
      console.error("Error submitting answer:", error);
      setGameState("result");
    }
  }, [currentGame, userAnswer, isRLMode, rlParams, difficulty, rlUserId]);

  // Start answer timer 
  const startAnswerTimer = useCallback(() => {
    answerTimer.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(answerTimer.current);
          submitAnswer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [submitAnswer]);

  // Play sound sequence - startAnswerTimer를 사용하므로 startAnswerTimer 이후에 정의
  const playSoundSequence = useCallback(async (sounds) => {
    for (let i = 0; i < sounds.length; i++) {
      try {
        const mp3FileName = MP3_FILE_MAPPING[sounds[i]];
        if (!mp3FileName) {
          console.error(`No MP3 file mapping found for sound: ${sounds[i]}`);
          continue;
        }
        
        // Clean up previous audio completely before starting new one
        if (audioRefs.current[sounds[i-1]]) {
          const prevAudio = audioRefs.current[sounds[i-1]];
          prevAudio.pause();
          prevAudio.currentTime = 0;
          if (prevAudio._eventListeners) {
            prevAudio.removeEventListener('ended', prevAudio._eventListeners.onEnded);
            prevAudio.removeEventListener('error', prevAudio._eventListeners.onError);
            prevAudio.removeEventListener('canplaythrough', prevAudio._eventListeners.onCanPlayThrough);
            delete prevAudio._eventListeners;
          }
        }
        
        // Update UI state AFTER cleaning up previous audio
        setCurrentSoundIndex(i);
        setProgress((i / sounds.length) * 100);
        
        const audio = new Audio(`/api/sounds/${mp3FileName}`);
        audioRefs.current[sounds[i]] = audio;
        
        // Promise to wait for audio playback completion
        const playPromise = new Promise((resolve, reject) => {
          let resolved = false;
          
          // Resolve when audio ends naturally
          const onEnded = () => {
            if (!resolved) {
              resolved = true;
              console.log(`Sound ${i + 1} finished playing`);
              resolve();
            }
          };
          
          // Handle audio errors
          const onError = (error) => {
            if (!resolved) {
              resolved = true;
              console.error(`Error playing sound ${i + 1}:`, error);
              reject(error);
            }
          };
          
          // Play audio after it's fully loaded
          const onCanPlayThrough = async () => {
            try {
              console.log(`Starting to play sound ${i + 1}: ${mp3FileName}`);
              await audio.play();
              // Don't use setTimeout - let the 'ended' event handle completion
            } catch (error) {
              onError(error);
            }
          };
          
          audio.addEventListener('ended', onEnded);
          audio.addEventListener('error', onError);
          audio.addEventListener('canplaythrough', onCanPlayThrough);
          
          // Store event listeners for cleanup
          audio._eventListeners = { onEnded, onError, onCanPlayThrough };
        });
        
        // Wait for current sound to finish playing completely
        await playPromise;
        
        // Ensure audio is completely finished and clean up current audio
        if (audioRefs.current[sounds[i]]) {
          const currentAudio = audioRefs.current[sounds[i]];
          currentAudio.pause();
          currentAudio.currentTime = 0;
        }
        
        // Small delay to ensure audio is completely finished
        await new Promise(resolve => setTimeout(resolve, 200));
        
      } catch (error) {
        console.error("Error playing sound:", error);
      }
    }
    
    // Clean up all audio
    Object.values(audioRefs.current).forEach(audio => {
      if (audio && audio._eventListeners) {
        audio.pause();
        audio.currentTime = 0;
        audio.removeEventListener('ended', audio._eventListeners.onEnded);
        audio.removeEventListener('error', audio._eventListeners.onError);
        audio.removeEventListener('canplaythrough', audio._eventListeners.onCanPlayThrough);
        delete audio._eventListeners;
      }
    });
    
    // Move to selecting state only after all sounds are played
    setGameState("selecting");
    startAnswerTimer();
  }, [startAnswerTimer, MP3_FILE_MAPPING]);

  // Start game - playSoundSequence와 startAnswerTimer를 사용하므로 마지막에 정의
  const startGame = useCallback(async () => {
    try {
      let data;
      
      if (isRLMode && rlParams) {
        // RL 모드: RL 파라미터와 함께 요청
        const result = await startSpeedListeningGameWithRL(
          difficulty,
          rlParams.userId,
          rlParams.sessionId,
          rlParams.eventId
        );
        
        if (result.success) {
          data = { success: true, game_data: result.data };
        } else {
          throw new Error(result.error || 'RL game start failed');
        }
      } else {
        // 일반 모드: 기존 방식
        const response = await fetch('/api/speed-listening/new-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ difficulty })
        });
        
        data = await response.json();
      }
      
      if (data.success) {
        setCurrentGame(data.game_data);
        setGameState("listening");
        setUserAnswer([]);
        setTimeLeft(DIFFICULTY_CONFIG[difficulty].timeLimit);
        setProgress(0);
        setCurrentSoundIndex(0);
        // 아이콘 순서를 한 번 섞어서 저장
        setShuffledSounds([...data.game_data.sounds].sort(() => Math.random() - 0.5));
        
        // Start playing sound sequence - disable user interaction during playback
        setTimeout(() => {
          playSoundSequence(data.game_data.sounds).catch(error => {
            console.error("Error in sound sequence:", error);
            // Change game state to selecting when error occurs
            setGameState("selecting");
            startAnswerTimer();
          });
        }, 1000);
      } else {
        console.error("Failed to start game:", data.error);
      }
    } catch (error) {
      console.error("Error starting game:", error);
    }
  }, [difficulty, playSoundSequence, startAnswerTimer, DIFFICULTY_CONFIG, isRLMode, rlParams]);

  // Sound selection
  const handleSoundSelect = (soundId) => {
    if (gameState !== "selecting") return;
    
    setUserAnswer(prev => {
      const newAnswer = [...prev];
      if (!newAnswer.includes(soundId)) {
        newAnswer.push(soundId);
      }
      return newAnswer;
    });
  };

  // Remove selected sound
  const removeSelectedSound = (index) => {
    setUserAnswer(prev => prev.filter((_, i) => i !== index));
  };


  // Finish game
  const finishGame = () => {
    setGameState("difficulty-selection");
    setScore(0);
    setTimeLeft(10);
    setCurrentGame(null);
    setUserAnswer([]);
    setProgress(0);
    setCurrentSoundIndex(0);
    setShuffledSounds([]);
  };

  // Auto-start game after instructions
  useEffect(() => {
    if (gameState === "instructions") {
      const timer = setTimeout(() => {
        startGame();
      }, 30000); // Auto-start after 30 seconds
      
      return () => clearTimeout(timer);
    }
  }, [gameState, startGame]);

  // Cleanup on component unmount
  useEffect(() => {
    const currentAnswerTimer = answerTimer.current;
    const currentAudioRefs = audioRefs.current;
    
    return () => {
      if (currentAnswerTimer) {
        clearInterval(currentAnswerTimer);
      }
      // Clean up audio
      if (currentAudioRefs) {
        Object.values(currentAudioRefs).forEach(audio => {
          if (audio) {
            audio.pause();
            audio.currentTime = 0;
          }
        });
      }
    };
  }, []);

    // Render based on game state
  const renderDifficultySelection = () => (
    <div className="instructions-container">
      <div className="difficulty-selection">
        <h2 className="instructions-subtext" style={{color: 'black'}}>{t("exercise.common.selectDifficulty")}</h2>
        {isLoadingDifficulties ? (
          <div style={{ textAlign: 'center', marginTop: '20px' }}>
            <p>{t("exercise.common.loadingDifficultyOptions")}</p>
          </div>
        ) : (
          <div className="difficulty-buttons" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: '20px' }}>
            {difficultyOrder && difficultyOrder.length > 0 ? (
              difficultyOrder.map((difficultyOption, index) => {
                const explanation = DifficultyOrderingService.explainRecommendation(difficultyOption);
                const hintId = `hint-${difficultyOption.level}-${index}`;
                const levelKey = getLevelI18nKey(difficultyOption.level);
                return (
                  <div key={difficultyOption.level} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <button
                      className={`difficulty-button ${difficultyOption.level} ${difficulty === difficultyOption.level ? 'selected' : ''}`}
                      onClick={() => selectDifficulty(difficultyOption.level)}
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
              })
            ) : (
              // 기본 버튼들 (RL 시스템이 아직 초기화되지 않았거나 실패한 경우)
              <>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <button
                    className="difficulty-button easy"
                    onClick={() => selectDifficulty("easy")}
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
                    onClick={() => selectDifficulty("medium")}
                  >
                    {t("exercise.common.medium")}
                  </button>
                  <div style={{ fontSize: '12px', marginTop: '5px', color: '#666', minHeight: '20px' }}></div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <button
                    className="difficulty-button hard"
                    onClick={() => selectDifficulty("hard")}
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
    </div>
  );

  const renderInstructions = () => (
    <div className="instructions-container">
      <h1 className="instructions-title">Game Instructions</h1>
      
      <div className="game-rules">
        <h2 className="instructions-subtext">How to Play:</h2>
        <ul className="rules-list">
          <li>Listen to {DIFFICULTY_CONFIG[difficulty].soundCount} sounds that play for 3~5 seconds each.</li>
          <li>Remember the exact order they were played.</li>
          <li>After playback ends, select the sounds in the correct sequence.</li>
          <li>You have {DIFFICULTY_CONFIG[difficulty].timeLimit} seconds to answer.</li>
        </ul>
      </div>

      <button className="skip-button" onClick={startGame}>
        Skip
      </button>
    </div>
  );

  const renderListening = () => (
    <div className="listening-container">
      <div className="progress-container">
        <div className="progress-bar">
          <div 
            className="progress-fill" 
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <p className="progress-text">
          {currentSoundIndex + 1} / {currentGame.sounds.length}
        </p>
      </div>

      <div className="current-sound-display">
        <div className="sound-emoji">
          {currentGame.sounds[currentSoundIndex] && 
           SOUND_MAPPING[currentGame.sounds[currentSoundIndex]]?.emoji}
        </div>
        <p className="sound-name">
          {currentGame.sounds[currentSoundIndex] && 
           SOUND_MAPPING[currentGame.sounds[currentSoundIndex]]?.name}
        </p>
      </div>

      <div className="listening-instruction">
        <p>Listen to the sounds and remember their order...</p>
      </div>
    </div>
  );

  const renderSelecting = () => {
    return (
      <div className="selecting-container">
        <h1 className="game-title">Select in Order</h1>
        
        <div className="timer-container">
          <p className="timer-text">Time remaining: {timeLeft} seconds</p>
        </div>

        <div className="selected-sounds">
          <h3>Selected Order:</h3>
          <div className="selected-list">
            {userAnswer.map((soundId, index) => (
              <div key={index} className="selected-sound">
                <span className="selected-emoji">
                  {SOUND_MAPPING[soundId]?.emoji}
                </span>
                <button 
                  className="remove-button"
                  onClick={() => removeSelectedSound(index)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="sound-options">
          <h3>Select Sounds:</h3>
          <div className="sound-grid">
            {shuffledSounds.map((soundId) => (
              <button
                key={soundId}
                className={`sound-option ${userAnswer.includes(soundId) ? 'selected' : ''}`}
                onClick={() => handleSoundSelect(soundId)}
                disabled={userAnswer.includes(soundId)}
              >
                <span className="sound-emoji-large">
                  {SOUND_MAPPING[soundId]?.emoji}
                </span>
                <span className="sound-name-small">
                  {SOUND_MAPPING[soundId]?.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <button 
          className="submit-button"
          onClick={submitAnswer}
          disabled={userAnswer.length === 0}
        >
          Submit
        </button>
      </div>
    );
  };

  const renderResult = () => (
    <div className="result-container">
      <h1 className="game-title">Game Result</h1>
      
      <div className="score-display">
        <h2>Score: {score} points</h2>
        <p>Correct answers: {Math.round(score / 100 * currentGame.sounds.length)} / {currentGame.sounds.length}</p>
      </div>

      <div className="result-buttons">
        <button className="finish-button" onClick={finishGame}>
          Finish
        </button>
      </div>
    </div>
  );

  return (
    <div className="exercise-container">
      {/* Top Bar */}
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← {t("exercise.common.back")}
        </button>
      </nav>
      
      <div className="inner-box">
        {gameState === "difficulty-selection" && renderDifficultySelection()}
        {gameState === "instructions" && renderInstructions()}
        {gameState === "listening" && renderListening()}
        {gameState === "selecting" && renderSelecting()}
        {gameState === "result" && renderResult()}
      </div>
    </div>
  );
}

export default SpeedListening;
