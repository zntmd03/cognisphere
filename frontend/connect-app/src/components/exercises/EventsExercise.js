import React, { useState, useEffect } from "react";
import { DndContext, useDraggable, useDroppable } from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import "./EventsExercise.css";
import { useNavigate, useLocation } from "react-router-dom";
import DarkModeToggle from "../DarkModeToggle";
import { getRandomizedMedia, logExerciseAttempt } from "../../api/database";
import { useAuth } from "../../context/AuthContext";
import RequiredGalleryImages from "../RequiredGalleryImages.js";
import { logGameCompletionWithRL } from "../../api/rlService";

const DraggableImage = ({ id, image }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id });
  const style = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes} className="draggable-image">
      <img src={image.signed_url || image.src} alt={image.title} className="image" />
    </div>
  );
};

function shuffleArray(array) {
  const newArr = [...array];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
}

const DroppableContainer = ({ id, children, label, result }) => {
  const { setNodeRef, isOver } = useDroppable({ id });
  let borderStyle;
  if (result === "correct") {
    borderStyle = "6px solid #00ff00";
  } else if (result === "incorrect") {
    borderStyle = "6px solid red";
  } else {
    borderStyle = "2px dashed " + (isOver ? "blue" : "gray");
  }
  const style = {
    border: borderStyle,
    width: "300px",
    height: "200px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  };
  return (
    <div ref={setNodeRef} style={style} className="droppable-container">
      <span className="zone-label">{label}</span>
      {children}
    </div>
  );
};

function EventsExercise() {
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = useAuth();
  const { t } = useTranslation();
  
  // RL 파라미터 추출
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;

  const [palette, setPalette] = useState([]);
  const [originalPalette, setOriginalPalette] = useState([]);
  const [dropZones, setDropZones] = useState({
    "drop-0": null,
    "drop-1": null,
    "drop-2": null,
  });
  const [activeFrom, setActiveFrom] = useState(null);

  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [startTime, setStartTime] = useState(null);
  const [results, setResults] = useState(null);
  const [round, setRound] = useState(1);   
  const MAX_ROUNDS = 3;

  // Game statistics
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [totalRounds, setTotalRounds] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [gameFinished, setGameFinished] = useState(false);

  useEffect(() => {

    if (!token) {
      // setError("You are not logged in.");
      setTimeout(() => navigate("/"), 100);
      return;
    }

    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCountdown(null);
      setReady(true);
      setStartTime(Date.now());
    }
  }, [countdown, navigate, token]);

  useEffect(() => {
    if (ready) {
      const fetchRandomMedia = async () => {
        try {
          const res = await getRandomizedMedia(3);
          if (res.status === 200 && res.data.media && res.data.media.length > 0) {
            const transformed = res.data.media.map((m, idx) => ({
              id: m.media_id || `media-${idx}`,
              title: m.description || `Image ${idx + 1}`,
              src: m.signed_url,
              metadata: {
                date: m.approx_date_taken || "2021-01-01",
              },
            }));
            const shuffled = shuffleArray(transformed);
            setOriginalPalette(shuffled);
            setPalette(shuffled);
          } else {
            console.error("No randomized media returned from database");
            setOriginalPalette([]);
            setPalette([]);
          }
        } catch (err) {
          console.error("Error fetching randomized media:", err);
          setOriginalPalette([]);
          setPalette([]);
        }
      };
      fetchRandomMedia();
    }
  }, [ready]);

  const correctOrder = originalPalette
    .slice()
    .sort((a, b) => new Date(a.metadata.date) - new Date(b.metadata.date))
    .map(item => item.id);

  const handleDragStart = (event) => {
    const { active } = event;
    if (palette.find((item) => item.id === active.id)) {
      setActiveFrom("palette");
    } else {
      const zoneKey = Object.keys(dropZones).find(
        (zone) => dropZones[zone] && dropZones[zone].id === active.id
      );
      setActiveFrom(zoneKey || null);
    }
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over) {
      setActiveFrom(null);
      return;
    }
    const destination = over.id;
    if (destination === activeFrom) {
      setActiveFrom(null);
      return;
    }
    if (destination.startsWith("drop")) {
      if (dropZones[destination] !== null) {
        setActiveFrom(null);
        return;
      }
      if (activeFrom === "palette") {
        const item = palette.find((item) => item.id === active.id);
        if (item) {
          setPalette((prev) => prev.filter((i) => i.id !== active.id));
          setDropZones((prev) => ({ ...prev, [destination]: item }));
        }
      }
    }
    if (destination === "palette" && activeFrom !== "palette") {
      const item = dropZones[activeFrom];
      if (item) {
        setDropZones((prev) => ({ ...prev, [activeFrom]: null }));
        setPalette((prev) => [...prev, item]);
      }
    }
    setActiveFrom(null);
  };

  const handleResetBoard = () => {
    setPalette([...originalPalette]);
    setDropZones({
      "drop-0": null,
      "drop-1": null,
      "drop-2": null,
    });
    setResults(null);
  };

  const handleNextRound = async () => {
    try {
      const res = await getRandomizedMedia(3);
      if (res.status === 200 && res.data.media && res.data.media.length > 0) {
        const transformed = res.data.media.map((m, idx) => ({
          id: m.media_id || `media-${idx}`,
          title: m.description || `Image ${idx + 1}`,
          src: m.signed_url,
          metadata: {
            date: m.approx_date_taken || "2021-01-01",
          },
        }));
        const shuffled = shuffleArray(transformed);
        setOriginalPalette(shuffled);
        setPalette(shuffled);
      } else {
        console.error("No randomized media returned, using fallback data");
        const fallback = shuffleArray([...originalPalette]);
        setPalette(fallback);
      }
    } catch (err) {
      console.error("Error fetching randomized media:", err);
      setPalette([...originalPalette]);
    }
    setDropZones({
      "drop-0": null,
      "drop-1": null,
      "drop-2": null,
    });
    setResults(null);
    setRound(prev => prev + 1); 
    setStartTime(Date.now());
  };

  const handleCheckAnswers = () => {
    const zoneKeys = ["drop-0", "drop-1", "drop-2"];
    if (zoneKeys.some(zone => !dropZones[zone])) {
      alert("Please fill all drop zones before checking your answers.");
      return;
    }
    const timeTaken = Math.floor((Date.now() - startTime) / 1000);
    let correctCount = 0;
    zoneKeys.forEach((zone, index) => {
      const placedId = dropZones[zone]?.id;
      const expectedId = correctOrder[index];
      if (placedId === expectedId) {
        correctCount++;
      }
    });
    setResults({
      correctCount,
      total: zoneKeys.length,
      timeTaken,
    });

    // Update statistics
    setTotalCorrect(prev => prev + correctCount);
    setTotalRounds(prev => prev + 1);
    setTotalTime(prev => prev + timeTaken);
  };

  // Send results to database when game is finished
  useEffect(() => {
    const sendExerciseResults = async () => {
      if (!gameFinished || totalRounds === 0) return;
      
      try {
        const accuracy = (totalCorrect / (totalRounds * 3)) * 100; // 3 items per round
        const avgReactionTime = totalRounds > 0 ? totalTime / totalRounds : 0;
        
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "EventsExercise",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgReactionTime
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "EventsExercise",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgReactionTime,
            total_correct: totalCorrect,
            total_rounds: totalRounds,
            rounds_completed: totalRounds
          };

          const result = await logGameCompletionWithRL(
            'events-exercise',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Events Exercise completion logged:', result.data);
          } else {
            console.error('RL Events Exercise completion logging failed:', result.error);
          }
        }
      } catch (err) {
        console.error("Error sending EventsExercise results:", err);
      }
    };

    sendExerciseResults();
  }, [gameFinished, totalCorrect, totalRounds, totalTime, isRLMode, rlParams]);

  return (
    <RequiredGalleryImages min={10}>
    <div className="hp-container">
      <nav className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← Back
        </button>
      </nav>

      {/* Pre-Instructions and Countdown */}
      {!ready && countdown === null ? (
        <div className="inner-box">
          <h2 className="instructions-title">{t("exercise.instructions")}</h2>
          <p className="instructions-subtext">
            {t("exercise.eventsExercise.instruction")}
          </p>
          <p className="instructions-subtext">
            {t("exercise.eventsExercise.dragImages")}
          </p>
          <button className="start-button" onClick={() => setCountdown(3)}>
            {t("exercise.ready")}
          </button>
        </div>
      ) : !ready && countdown !== null ? (
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : (
        // Main game UI (when ready)
        <>
          <div className="inner-box">
            <DndContext onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
              <div className="dropzones-container">
                <h3 className="exercise-text">Drop Zones</h3>
                <div className="dropzones">
                  {["drop-0", "drop-1", "drop-2"].map((zoneId, index) => {
                    let result;
                    if (results && dropZones[zoneId]) {
                      result = (dropZones[zoneId].id === correctOrder[index])
                        ? "correct"
                        : "incorrect";
                    }
                    return (
                      <div key={zoneId} className="zone-and-date">
                        <DroppableContainer
                          id={zoneId}
                          label={index + 1}
                          result={result}
                        >
                          {dropZones[zoneId] && (
                            <DraggableImage
                              id={dropZones[zoneId].id}
                              image={dropZones[zoneId]}
                            />
                          )}
                        </DroppableContainer>
                        {results && dropZones[zoneId] && (
                          <p className="image-date">{dropZones[zoneId].metadata.date}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="palette-container">
                <div id="palette" className="palette">
                  {palette.map((item) => (
                    <DraggableImage key={item.id} id={item.id} image={item} />
                  ))}
                </div>
              </div>
            </DndContext>

            <div className="buttons-container">
              {!results && (
                <>
                  <button className="check-answers-button" onClick={handleCheckAnswers}>
                    Check Answers
                  </button>
                  <button className="check-answers-button" onClick={handleResetBoard}>
                    Reset
                  </button>
                </>
              )}
              {results && round < MAX_ROUNDS && (
                <button className="redo-button" onClick={handleNextRound}>
                  Next Round
                </button>
              )}
              {results && round === MAX_ROUNDS && (
                <div>
                  <p className="results">All three rounds complete! 🎉</p>
                  <button 
                    className="check-answers-button" 
                    onClick={() => setGameFinished(true)}
                  >
                    Finish Game
                  </button>
                </div>
              )}
            </div>

            {results && (
              <div className="results">
                <p>You got {results.correctCount} out of {results.total} correct!</p>
                <p>Time taken: {results.timeTaken} seconds</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
    </RequiredGalleryImages>
  );
}

export default EventsExercise;
