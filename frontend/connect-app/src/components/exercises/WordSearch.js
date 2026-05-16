import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import './WordSearch.css';
import DarkModeToggle from '../DarkModeToggle';
import { getRandomizedMedia, logExerciseAttempt } from "../../api/database";
import { useAuth } from "../../context/AuthContext";
import RequiredGalleryImages from "../RequiredGalleryImages.js";
import { logGameCompletionWithRL } from "../../api/rlService"; 

/** 
 * Helper function: Select up to 5 words from the caption.
 * Filter out short words (<4 letters) and punctuation. 
 */
/**
 * Select up to 5 words from the given caption:
 * 1. Convert words to lowercase but keep an original reference for checks.
 * 2. Remove punctuation and common stopwords like 'this', 'that', 'with', etc.
 * 3. Prioritize words that appear capitalized in the original text (e.g., "Mexico").
 * 4. If the "interesting" list is too short, allow fallback words from the larger filtered set.
 * 5. Return up to 5 unique words.
 */
function selectTargetWords(caption) {
  // Common English stopwords to exclude.
  // Feel free to expand or adjust this list for your audience.
  const STOPWORDS = new Set([
    'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had',
    'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new',
    'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its', 'let', 'put', 'say', 'she',
    'too', 'use', 'that', 'this', 'from', 'they', 'with', 'like', 'what', 'were', 'been', 'then',
    'when', 'where', 'would', 'could', 'there', 'their', 'some', 'your', 'just', 'over', 'into',
    'very', 'once', 'such', 'here', 'have', 'more', 'than', 'much', 'those', 'after', 'also',
    'because', 'which', 'while', 'about', 'could', 'have', 'into', 'other', 'these', 'thing'
  ]);

  // Split on whitespace, preserving the original word (for capitalization checks)
  const rawWords = caption.split(/\s+/);

  // Step 1 & 2: Convert to lowercase, strip punctuation, filter by length & stopwords
  let filteredWords = [];
  rawWords.forEach((originalWord) => {
    // Remove all punctuation except letters and numbers
    const cleaned = originalWord.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
    if (/\d/.test(cleaned)) return; // Skip if it contains numbers
    if (cleaned.length >= 3 && !STOPWORDS.has(cleaned)) {
      filteredWords.push({
        lower: cleaned,
        original: originalWord  // keep the original to detect capitalization
      });
    }
  });

  // Remove duplicates by using a Set keyed by `lower`
  const uniqueMap = new Map();
  filteredWords.forEach((obj) => {
    if (!uniqueMap.has(obj.lower)) {
      uniqueMap.set(obj.lower, obj);
    }
  });
  const uniqueWordsArray = Array.from(uniqueMap.values());

  // Step 3: Prioritize words capitalized in the original text
  // (Heuristic: if the first letter is uppercase in the original text, it might be a place or name)
  const capitalized = [];
  const nonCapitalized = [];
  for (const w of uniqueWordsArray) {
    const firstChar = w.original.charAt(0);
    // Check if it's capitalized (and not all caps from random stylings, etc.)
    if (firstChar === firstChar.toUpperCase() && firstChar !== firstChar.toLowerCase()) {
      capitalized.push(w.lower);
    } else {
      nonCapitalized.push(w.lower);
    }
  }

  // The "interesting" words are capitalized words first, then non-capitalized
  let interestingWords = [...capitalized, ...nonCapitalized];

  // Step 4: If we have fewer than 5 interesting words, we just use them all
  // If we have more than 5, we slice
  interestingWords = interestingWords.slice(0, 5);

  // Step 5: If still no words, we fallback to the original unique set to ensure puzzle is playable
  if (interestingWords.length === 0 && uniqueWordsArray.length > 0) {
    interestingWords = uniqueWordsArray.map((obj) => obj.lower).slice(0, 5);
  }

  return interestingWords;
}

function generateWordSearchGrid(targetWords, gridSize) {
  let grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(''));

  const directions = [
    { rowStep: 0, colStep: 1 },   // left-to-right
    { rowStep: 0, colStep: -1 },  // right-to-left
    { rowStep: 1, colStep: 0 },   // top-to-bottom
    { rowStep: -1, colStep: 0 },  // bottom-to-top
    { rowStep: 1, colStep: 1 },   // diagonal down-right
    { rowStep: 1, colStep: -1 },  // diagonal down-left
    { rowStep: -1, colStep: 1 },  // diagonal up-right
    { rowStep: -1, colStep: -1 }, // diagonal up-left
  ];

  function canPlaceWord(word, startRow, startCol, dir) {
    for (let i = 0; i < word.length; i++) {
      const r = startRow + i * dir.rowStep;
      const c = startCol + i * dir.colStep;
      if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return false;
      if (grid[r][c] !== '') return false;
    }
    return true;
  }

  function placeWord(word, startRow, startCol, dir) {
    for (let i = 0; i < word.length; i++) {
      const r = startRow + i * dir.rowStep;
      const c = startCol + i * dir.colStep;
      grid[r][c] = word[i].toUpperCase();
    }
  }

  targetWords.forEach((word) => {
    let placed = false;
    for (let attempt = 0; attempt < 300 && !placed; attempt++) {
      const dir = directions[Math.floor(Math.random() * directions.length)];
      const startRow = Math.floor(Math.random() * gridSize);
      const startCol = Math.floor(Math.random() * gridSize);

      if (canPlaceWord(word, startRow, startCol, dir)) {
        placeWord(word, startRow, startCol, dir);
        placed = true;
      }
    }
    if (!placed) {
      console.log("Could not place word:", word);
    }
  });

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (grid[r][c] === '') {
        grid[r][c] = alphabet[Math.floor(Math.random() * alphabet.length)];
      }
    }
  }

  return grid;
}

function getLineOfCells(startCell, endCell) {
  const rowDiff = endCell.row - startCell.row;
  const colDiff = endCell.col - startCell.col;
  const rowStep = Math.sign(rowDiff);
  const colStep = Math.sign(colDiff);
  const steps = Math.max(Math.abs(rowDiff), Math.abs(colDiff));

  if (!(rowDiff === 0 || colDiff === 0 || Math.abs(rowDiff) === Math.abs(colDiff))) {
    return [];
  }

  let cells = [];
  let curRow = startCell.row;
  let curCol = startCell.col;
  for (let i = 0; i <= steps; i++) {
    cells.push({ row: curRow, col: curCol });
    curRow += rowStep;
    curCol += colStep;
  }
  return cells;
}

const WordSearch = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = useAuth();
  const { t } = useTranslation();
  
  // RL 파라미터 추출
  const rlParams = location.state?.rlParams || JSON.parse(sessionStorage.getItem('rlParams') || 'null');
  const isRLMode = !!rlParams;

  // ------------------------------
  //  1) Puzzle Data (Fetched)
  // ------------------------------
  const [puzzleData, setPuzzleData] = useState(null);

  // ------------------------------
  //  2) Game / Puzzle States
  // ------------------------------
  const [targetWords, setTargetWords] = useState([]);
  const [grid, setGrid] = useState([]);
  const [foundWordData, setFoundWordData] = useState([]); // array of { word, cells: [...] }

  // Timer
  const [timeTaken, setTimeTaken] = useState(0);
  const [timer, setTimer] = useState(null);

  // Pre-instructions & countdown
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(null);

  // Selection logic
  const [selecting, setSelecting] = useState(false);
  const [startCell, setStartCell] = useState(null);
  const [endCell, setEndCell] = useState(null);
  const [selectedCells, setSelectedCells] = useState([]);
  // Refs mirror the selection state so finalizeSelection always sees the latest
  // values even when mousedown -> mouseup happens within the same React render.
  const startCellRef = useRef(null);
  const endCellRef = useRef(null);
  const selectingRef = useRef(false);
  // Locks drag direction after the user has moved >= 2 cells from the start,
  // so a slight off-axis jitter doesn't expand the selection diagonally.
  const directionRef = useRef(null); // 'horizontal' | 'vertical' | 'diagonal' | null
  const diagSignRef = useRef({ rowSign: 1, colSign: 1 });

  // Reveal flow
  const [showReveal, setShowReveal] = useState(false);

  // Game statistics
  const [gameFinished, setGameFinished] = useState(false);

  // ------------------------------
  //  3) Countdown to "Ready"
  // ------------------------------
  useEffect(() => {

    if (!token) {
      // setError("You are not logged in.");
      setTimeout(() => navigate("/"), 100);
      return;
    }

    if (countdown === null) return;
    if (countdown > 0) {
      const timerId = setTimeout(() => setCountdown(prev => prev - 1), 1000);
      return () => clearTimeout(timerId);
    } else {
      // countdown finished
      setCountdown(null);
      setReady(true);
      setTimer(Date.now());
    }
  }, [countdown, navigate, token]);

  // ------------------------------
  //  4) Fetch Media Once Ready
  // ------------------------------
  useEffect(() => {
    if (ready) {
      fetchPuzzleMedia();
    }
  }, [ready]);

  const fetchPuzzleMedia = async () => {
    try {
      const res = await getRandomizedMedia(1);
      if (res.status === 200 && res.data.media && res.data.media.length > 0) {
        const item = res.data.media[0];
        setPuzzleData({
          id: item.media_id || 'media-0',
          src: item.signed_url,
          caption: item.description || 'No caption provided.'
        });
      } else {
        console.error("No media returned. Using fallback puzzle data.");
        // Fallback: Just set a blank or dummy puzzle
        setPuzzleData({
          id: 'fallback-0',
          src: '',
          caption: 'Fallback puzzle caption.'
        });
      }
    } catch (err) {
      console.error("Error fetching puzzle data:", err);
      // Fallback if error occurs
      setPuzzleData({
        id: 'fallback-0',
        src: '',
        caption: 'Fallback puzzle caption.'
      });
    }
  };

  useEffect(() => {
    if (puzzleData) {
      const words = selectTargetWords(puzzleData.caption);
      setTargetWords(words);

      const gridSize = 12;
      const newGrid = generateWordSearchGrid(words, gridSize);
      setGrid(newGrid);

      setFoundWordData([]);
      setTimeTaken(0);
      setTimer(Date.now());
      setShowReveal(false);
    }
  }, [puzzleData]);

  useEffect(() => {
    if (!startCell || !endCell || !selecting) {
      setSelectedCells([]);
      return;
    }
    const lineCells = getLineOfCells(startCell, endCell);
    setSelectedCells(lineCells);
  }, [startCell, endCell, selecting]);

  const allFound = targetWords.length > 0 && foundWordData.length >= targetWords.length;

  useEffect(() => {
    if (allFound && timer) {
      setTimeTaken(Math.floor((Date.now() - timer) / 1000));
      setGameFinished(true);
    }
  }, [allFound, timer]);

  useEffect(() => {
    // don’t start until timer has a value, 
    // and stop once all words are found
    if (timer === null || allFound) return;

    const intervalId = setInterval(() => {
      setTimeTaken(Math.floor((Date.now() - timer) / 1000));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [timer, allFound]);


  const finalizeSelection = () => {
    if (!startCellRef.current || !endCellRef.current) {
      setSelecting(false);
      selectingRef.current = false;
      setSelectedCells([]);
      return;
    }

    const lineCells = getLineOfCells(startCellRef.current, endCellRef.current);

    if (lineCells.length === 0) {
      setSelecting(false);
      selectingRef.current = false;
      setSelectedCells([]);
      startCellRef.current = null;
      endCellRef.current = null;
      setStartCell(null);
      setEndCell(null);
      return;
    }

    let letters = lineCells.map(({ row, col }) => grid[row][col]).join('');
    const forward = letters.toLowerCase();
    const backward = [...forward].reverse().join('');

    const foundTarget = targetWords.find(
      (w) => w === forward || w === backward
    );

    const alreadyFound = foundWordData.some((fw) => fw.word === foundTarget);
    if (foundTarget && !alreadyFound) {
      setFoundWordData((prev) => [
        ...prev,
        { word: foundTarget, cells: lineCells }
      ]);
    }

    setSelecting(false);
    selectingRef.current = false;
    setSelectedCells([]);
    setStartCell(null);
    startCellRef.current = null;
    setEndCell(null);
    endCellRef.current = null;
    directionRef.current = null;
  };

  const isCellFound = (r, c) => {
    return foundWordData.some((fw) =>
      fw.cells.some(cell => cell.row === r && cell.col === c)
    );
  };

  // Send results to database when game is finished
  useEffect(() => {
    const sendExerciseResults = async () => {
      if (!gameFinished || targetWords.length === 0) return;
      
      try {
        const accuracy = (foundWordData.length / targetWords.length) * 100;
        const avgReactionTime = timeTaken / targetWords.length; // Average time per word
        
        // 일반 데이터베이스 로깅
        await logExerciseAttempt({
          exercise: "WordSearch",
          timestamp: new Date().toISOString(),
          accuracy,
          avg_reaction_time: avgReactionTime
        });

        // RL 모드인 경우 RL 시스템에도 결과 전송
        if (isRLMode && rlParams) {
          const gameResult = {
            exercise: "WordSearch",
            timestamp: new Date().toISOString(),
            accuracy,
            avg_reaction_time: avgReactionTime,
            words_found: foundWordData.length,
            total_words: targetWords.length,
            time_taken: timeTaken
          };

          const result = await logGameCompletionWithRL(
            'word-search',
            gameResult,
            rlParams.userId,
            rlParams.sessionId,
            rlParams.eventId
          );

          if (result.success) {
            console.log('RL Word Search completion logged:', result.data);
          } else {
            console.error('RL Word Search completion logging failed:', result.error);
          }
        }
      } catch (err) {
        console.error("Error sending WordSearch results:", err);
      }
    };

    sendExerciseResults();
  }, [gameFinished, targetWords.length, foundWordData.length, timeTaken, isRLMode, rlParams]);

  return (
    <RequiredGalleryImages min={10}>
    <div className="exercise-container">
      {/* Top Bar */}
      <div className="nav-bar">
        <a href="/primaryhomepage"><div className="title">CogniSphere</div></a>
        <div className="navbar-separator"></div>
        <DarkModeToggle />
        <button className="logout-button" onClick={() => navigate("/exerciseselection")}>
          ← Back
        </button>
      </div>

      {/* 1) Pre-Instructions Screen */}
      {!ready && countdown === null ? (
        <div className="inner-box">
          <h2 className='instructions-title'>{t("exercise.instructions")}</h2>
          <p className='instructions-subtext'>
            {t("exercise.wordSearch.instruction")}
          </p>
          <p className='instructions-subtext'>
            {t("exercise.wordSearch.revealInstruction")}
          </p>
          <button className="start-button" onClick={() => setCountdown(3)}>
            {t("exercise.common.imReady")}
          </button>
        </div>
      ) : !ready && countdown !== null ? (
        /* 2) Countdown Screen */
        <div className="countdown-screen">
          <h1>{countdown}</h1>
        </div>
      ) : (allFound && showReveal) ? (
        /* 3) Show the reveal (photo + caption) if user found all words and clicked "Reveal" */
        <div className="inner-box">
        <div className="reveal-phase">
          <h3>{t("exercise.wordSearch.heresYourMemory")}</h3>
          {puzzleData?.src && (
            <img src={puzzleData.src} alt="Revealed" className="reveal-image" />
          )}
          <p className="caption">{puzzleData?.caption}</p>
        </div>
        </div> 
      ) : (
        /* 4) Main Puzzle UI */
        <div className="game-ui">
          <div className="target-words">
            <div className="find-deez">{t("exercise.wordSearch.wordsToFind")}</div>
            <ul>
              {targetWords.map((word, idx) => {
                const foundIt = foundWordData.some((fw) => fw.word === word);
                return (
                  <li key={idx} className={foundIt ? 'found' : ''}>
                    {word.toUpperCase()}
                  </li>
                );
              })}
            </ul>
          </div>
          <div
            className="grid-container"
            onMouseUp={finalizeSelection}
            onMouseLeave={() => {
              if (selecting) finalizeSelection();
            }}
          >
            {grid.map((row, rowIndex) => (
              <div key={rowIndex} className="grid-row">
                {row.map((letter, colIndex) => {
                  // Is this cell in the current drag selection?
                  const isHighlighted = selectedCells.some(
                    (cell) => cell.row === rowIndex && cell.col === colIndex
                  );
                  // Is this cell part of a found word?
                  const isPersistFound = isCellFound(rowIndex, colIndex);

                  let cellClass = 'grid-cell';
                  if (isHighlighted) cellClass += ' highlighted';
                  if (isPersistFound) cellClass += ' foundWordCell';

                  return (
                    <span
                      key={colIndex}
                      className={cellClass}
                      onMouseDown={() => {
                        const cell = { row: rowIndex, col: colIndex };
                        setSelecting(true);
                        selectingRef.current = true;
                        directionRef.current = null;
                        setStartCell(cell);
                        startCellRef.current = cell;
                        setEndCell(cell);
                        endCellRef.current = cell;
                      }}
                      onMouseEnter={() => {
                        if (selectingRef.current && startCellRef.current) {
                          const rowDiff = rowIndex - startCellRef.current.row;
                          const colDiff = colIndex - startCellRef.current.col;

                          if (!directionRef.current && (Math.abs(rowDiff) >= 2 || Math.abs(colDiff) >= 2)) {
                            if (Math.abs(rowDiff) === 0) {
                              directionRef.current = 'horizontal';
                            } else if (Math.abs(colDiff) === 0) {
                              directionRef.current = 'vertical';
                            } else if (Math.abs(rowDiff) === Math.abs(colDiff)) {
                              directionRef.current = 'diagonal';
                              diagSignRef.current = {
                                rowSign: Math.sign(rowDiff),
                                colSign: Math.sign(colDiff)
                              };
                            }
                          }

                          let adjustedRow = rowIndex;
                          let adjustedCol = colIndex;

                          if (directionRef.current === 'horizontal') {
                            adjustedRow = startCellRef.current.row;
                          } else if (directionRef.current === 'vertical') {
                            adjustedCol = startCellRef.current.col;
                          } else if (directionRef.current === 'diagonal') {
                            const { rowSign, colSign } = diagSignRef.current;
                            const steps = Math.max(
                              Math.abs(rowIndex - startCellRef.current.row),
                              Math.abs(colIndex - startCellRef.current.col)
                            );
                            adjustedRow = startCellRef.current.row + rowSign * steps;
                            adjustedCol = startCellRef.current.col + colSign * steps;
                          }

                          const cell = { row: adjustedRow, col: adjustedCol };
                          setEndCell(cell);
                          endCellRef.current = cell;
                        }
                      }}
                    >
                      {letter}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {ready && countdown === null && (
        <div
          className="timer-display"
          style={{
            /* only show while the game is done but before the Reveal button is pressed */
            visibility: (!showReveal && allFound)
              ? 'visible'
              : 'hidden'
          }}
        >
          {!allFound ? (
            <p>Time elapsed: {timeTaken} seconds</p>
          ) : (
            <div className="finished-phase">
              <h3>Congratulations! You've found all the words!</h3>
              <p>Your time: {timeTaken} seconds</p>
              <button className="reveal-button" onClick={() => setShowReveal(true)}>
                Reveal
              </button>
            </div>
          )}
        </div>
      )}

    </div>
    </RequiredGalleryImages>
  );
};

export default WordSearch;
