/**
 * Q-Learning 글로벌 정책 통합 예시
 * 
 * 이 파일은 ExerciseSelection.js와 각 게임 컴포넌트에 Q-Learning을 통합하는 방법을 보여줍니다.
 */

// ===== 1. ExerciseSelection.js에서 사용 예시 =====

/*
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getNextExerciseAction } from "../api/globalRLService";

function ExerciseSelection() {
  const { user } = useAuth();
  const userId = user?.id;
  const navigate = useNavigate();

  const [lastGameType, setLastGameType] = useState(null);
  const [lastGameAccuracy, setLastGameAccuracy] = useState(0.8);
  const [globalRecentAccuracy, setGlobalRecentAccuracy] = useState(0.8);
  const [globalAvgRt, setGlobalAvgRt] = useState(1200);
  const [fatigue, setFatigue] = useState(0.3);

  async function handleStartAutoRecommended() {
    if (!userId) return;

    const context = {
      globalRecentAccuracy,
      globalAvgReactionTimeMs: globalAvgRt,
      fatigueScore: fatigue,
      hourOfDay: new Date().getHours(),
      lastGameType,
      lastGameAccuracy,
    };

    try {
      const res = await getNextExerciseAction({ userId, context });
      if (!res.success) {
        console.error("RL next failed:", res.error);
        return;
      }

      const { state, actionIndex, gameType, difficultyLevel } = res;

      // 이 state, actionIndex는 나중에 update 할 때 넘겨줘야 함
      sessionStorage.setItem(
        "rl_global_prev",
        JSON.stringify({ prevState: state, actionIndex, gameType, difficultyLevel })
      );

      // gameType에 따라 라우팅
      switch (gameType) {
        case "thai_game":
          navigate("/memorygame", { state: { difficulty: difficultyLevel } });
          break;
        case "color_match":
          navigate("/colormatch", { state: { difficulty: difficultyLevel } });
          break;
        case "shape_match":
          navigate("/shapematch", { state: { difficulty: difficultyLevel } });
          break;
        case "single_digit_blitz":
          navigate("/singledigitblitz", { state: { difficulty: difficultyLevel } });
          break;
        case "memory_math":
          navigate("/memorymath", { state: { difficulty: difficultyLevel } });
          break;
        case "number_logic":
          navigate("/numberlogic", { state: { difficulty: difficultyLevel } });
          break;
        case "speed_listening":
          navigate("/speedlistening", { state: { difficulty: difficultyLevel } });
          break;
        // case "number_sprint":  // ❌ Q-learning에서 제외되었으므로 사용 안 함
        //   navigate("/speedprocessing", { state: { difficulty: difficultyLevel } });
        //   break;
        default:
          break;
      }
    } catch (error) {
      console.error("Error getting next exercise:", error);
    }
  }

  return (
    <div className="exercise-container">
      <button onClick={handleStartAutoRecommended}>
        🔁 자동 추천으로 시작하기
      </button>
    </div>
  );
}

export default ExerciseSelection;
*/

// ===== 2. 각 게임 컴포넌트에서 사용 예시 (SingleDigitBlitz.js 예시) =====

/*
import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { updateGlobalRL } from "../api/globalRLService";

function SingleDigitBlitz() {
  const { user } = useAuth();
  const userId = user?.id;

  const [correct, setCorrect] = useState(0);
  const [total, setTotal] = useState(0);
  const [sumRT, setSumRT] = useState(0);
  const [finished, setFinished] = useState(false);
  const [earlyExit, setEarlyExit] = useState(false);

  // 전역 rolling metric 관리 (실제로는 상위 컨텍스트나 Progress에서 가져와도 됨)
  const [globalRecentAccuracy, setGlobalRecentAccuracy] = useState(0.8);
  const [globalAvgRt, setGlobalAvgRt] = useState(1200);
  const [fatigue, setFatigue] = useState(0.3);

  useEffect(() => {
    if (!finished) return;

    const episodeAccuracy = total > 0 ? correct / total : 0;
    const episodeAvgRtMs = correct > 0 ? sumRT / correct : 2000;

    // 이전에 추천받을 때 저장해둔 RL 정보 읽기
    const saved = sessionStorage.getItem("rl_global_prev");
    if (!saved || !userId) return;

    try {
      const { prevState, actionIndex, gameType, difficultyLevel } = JSON.parse(saved);

      // rolling 업데이트 (간단한 EMA)
      const nextGlobalAcc = 0.7 * globalRecentAccuracy + 0.3 * episodeAccuracy;
      const nextGlobalRt = 0.7 * globalAvgRt + 0.3 * episodeAvgRtMs;
      const nextFatigue = Math.min(1.0, fatigue + 0.1);

      setGlobalRecentAccuracy(nextGlobalAcc);
      setGlobalAvgRt(nextGlobalRt);
      setFatigue(nextFatigue);

      const nextContext = {
        globalRecentAccuracy: nextGlobalAcc,
        globalAvgReactionTimeMs: nextGlobalRt,
        fatigueScore: nextFatigue,
        hourOfDay: new Date().getHours(),
        lastGameType: "single_digit_blitz",
        lastGameAccuracy: episodeAccuracy,
      };

      // prevState 검증
      const saved = sessionStorage.getItem("rl_global_prev");
      if (!saved) {
        console.warn("⚠️ RL prevState not found, skipping RL update");
        return;
      }

      const { prevState, actionIndex, gameType, difficultyLevel } = JSON.parse(saved);

      // RL 업데이트
      updateGlobalRL({
        userId,
        prevState,
        actionIndex,
        gameType,
        difficultyLevel,
        episodeAccuracy,
        episodeAvgRtMs: episodeAvgRtMs,
        completed: !earlyExit,
        earlyExit,
        nextContext,
      })
        .then((result) => {
          console.log("RL updated successfully:", result);
          
          // 게임플레이 로깅 (실험/리포트용)
          import('../api/gameplayLoggingService').then(({ logGameplay }) => {
            logGameplay({
              userId,
              gameType,
              difficultyLevel,
              episodeAccuracy,
              episodeAvgRtMs: episodeAvgRtMs,
              completed: !earlyExit,
              wasRecommendedByRL: true, // RL로 추천받은 게임
              reward: result.reward,
            });
          });
          
          // sessionStorage에서 제거
          sessionStorage.removeItem("rl_global_prev");
        })
        .catch((err) => {
          console.error("RL update failed:", err);
          // RL 업데이트 실패해도 게임은 정상 종료
        });
    } catch (error) {
      console.error("Error parsing RL prev data:", error);
    }
  }, [finished, correct, total, sumRT, earlyExit, userId, globalRecentAccuracy, globalAvgRt, fatigue]);

  // 게임 로직...
  return <div>Single Digit Blitz Game</div>;
}

export default SingleDigitBlitz;
*/

// ===== 3. Number Sprint 게임 - RL 업데이트 제외 =====

/*
// NumberSprint.js (또는 SpeedProcessing.js)
// Number Sprint는 Q-Learning 대상에서 제외되었으므로 RL 업데이트를 하지 않음

useEffect(() => {
  if (!finished) return;

  // Number Sprint는 RL 학습에서 제외
  // 게임 결과는 저장하되, Q-Learning 업데이트는 하지 않음
  const episodeAccuracy = total > 0 ? correct / total : 0;
  const episodeAvgRtMs = correct > 0 ? sumRT / correct : 2000;

  // RL 업데이트 없이 게임 종료 처리만 수행
  console.log("Number Sprint completed:", { episodeAccuracy, episodeAvgRtMs });
  
  // 필요시 다른 로깅/저장 로직은 여기에 추가
}, [finished]);
*/

// ===== 4. 다른 게임들도 동일한 패턴으로 적용 =====

/*
Thai Game, ColorMatch, ShapeMatch, MemoryMath, NumberLogic, SpeedListening, NumberSprint도
거의 동일한 패턴으로 적용:

1. 게임이 끝날 때 (finished 상태가 true가 될 때)
2. episodeAccuracy, episodeAvgRtMs 계산
3. sessionStorage에서 rl_global_prev 읽기
4. nextContext 구성 (lastGameType만 각 게임에 맞게 변경)
5. updateGlobalRL 호출

예:
- Thai Game: lastGameType: "thai_game"
- ColorMatch: lastGameType: "color_match"
- ShapeMatch: lastGameType: "shape_match"
- MemoryMath: lastGameType: "memory_math"
- NumberLogic: lastGameType: "number_logic"
- SpeedListening: lastGameType: "speed_listening"
- NumberSprint: RL 대상에서 제외 (RL 업데이트 없음)
*/

export default null; // 이 파일은 예시용이므로 실제로는 사용하지 않음

