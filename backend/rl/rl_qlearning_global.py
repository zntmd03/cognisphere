# -*- coding: utf-8 -*-
"""
통합 Q-Learning 글로벌 정책 모듈
하나의 Q-learning 정책이 7개 게임에 대해 (게임, 난이도) 조합을 선택
(number_sprint는 RL 대상에서 제외)
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, Tuple, Any, List, Optional
import json
import random
import threading
from datetime import datetime

# Firestore 클라이언트
try:
    from firebase.initialize import firestore_db
except Exception:
    firestore_db = None  # 실제 서비스에서는 firebase_admin.initialize_app(...) 된 상태여야 함


# ----- 게임 / 난이도 정의 -----

GAMES = [
    "thai_game",          # Thai 단어 매칭
    "color_match",
    "shape_match",
    "single_digit_blitz",
    "memory_math",
    "number_logic",
    "speed_listening",
    # "number_sprint",   # ❌ RL 대상에서 제외 (사용자가 직접 선택하는 게임)
]

DIFFICULTIES = [0, 1, 2]  # 0: Easy, 1: Medium, 2: Hard

NUM_ACTIONS = len(GAMES) * len(DIFFICULTIES)


def decode_action(action_index: int) -> Tuple[str, int]:
    """
    action_index -> (gameType, difficultyLevel)
    """
    game_idx = action_index // len(DIFFICULTIES)
    diff_idx = action_index % len(DIFFICULTIES)
    game_type = GAMES[game_idx]
    difficulty = DIFFICULTIES[diff_idx]
    return game_type, difficulty


def encode_action(game_type: str, difficulty: int) -> int:
    """
    (gameType, difficultyLevel) -> action_index
    """
    try:
        game_idx = GAMES.index(game_type)
        diff_idx = DIFFICULTIES.index(difficulty)
        return game_idx * len(DIFFICULTIES) + diff_idx
    except ValueError:
        # 기본값 반환 (thai_game, Easy)
        return 0


# ----- Q-learning 정의 -----

# State: (acc_bucket, rt_bucket, fatigue_bucket, time_bucket, last_game_bucket, last_perf_bucket)
# 각 버킷 범위:
#   - acc_bucket: 0~2 (정확도)
#   - rt_bucket: 0~2 (반응시간)
#   - fatigue_bucket: 0~2 (피로도)
#   - time_bucket: 0~3 (시간대: 오전/오후/밤/새벽)
#   - last_game_bucket: 0~7 (0~6: 게임 인덱스, 7: 없음/기타)
#   - last_perf_bucket: 0~2 (마지막 게임 정확도)
State = Tuple[int, int, int, int, int, int]


@dataclass
class QLearningConfig:
    alpha: float = 0.3
    gamma: float = 0.9
    epsilon: float = 0.15
    num_actions: int = NUM_ACTIONS


@dataclass
class QLearningAgent:
    config: QLearningConfig
    q_table: Dict[str, List[float]] = field(default_factory=dict)

    def _state_key(self, state: State) -> str:
        return json.dumps(state)

    def _ensure_state(self, state: State) -> None:
        key = self._state_key(state)
        if key not in self.q_table:
            self.q_table[key] = [0.0 for _ in range(self.config.num_actions)]

    def select_action(self, state: State) -> int:
        self._ensure_state(state)
        key = self._state_key(state)
        q_values = self.q_table[key]

        # ε-greedy
        if random.random() < self.config.epsilon:
            return random.randint(0, self.config.num_actions - 1)

        max_q = max(q_values)
        candidates = [a for a, q in enumerate(q_values) if q == max_q]
        return random.choice(candidates)

    def update(self, state: State, action: int, reward: float, next_state: State) -> None:
        self._ensure_state(state)
        self._ensure_state(next_state)

        key = self._state_key(state)
        next_key = self._state_key(next_state)

        q_values = self.q_table[key]
        next_q_values = self.q_table[next_key]

        old_q = q_values[action]
        best_next_q = max(next_q_values)
        target = reward + self.config.gamma * best_next_q

        q_values[action] = (1 - self.config.alpha) * old_q + self.config.alpha * target

    def to_dict(self) -> Dict[str, Any]:
        return {
            "version": 3,  # 버전 3: 7개 게임 (21 액션) - number_sprint 제외
            "config": {
                "alpha": self.config.alpha,
                "gamma": self.config.gamma,
                "epsilon": self.config.epsilon,
                "num_actions": self.config.num_actions,
            },
            "q_table": self.q_table,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "QLearningAgent":
        version = data.get("version", 1)  # 버전이 없으면 1로 간주
        
        cfg_dict = data.get("config", {})
        cfg = QLearningConfig(**cfg_dict)
        
        # 버전 3 미만이거나 num_actions가 현재와 다르면 재초기화
        if version < 3:
            print(f"⚠️ Detected old Q-agent version {version}. Reinitializing with version 3 (7 games, 21 actions).")
            return cls(QLearningConfig())
        
        # num_actions가 현재 NUM_ACTIONS와 다르면 새로 초기화
        if cfg.num_actions != NUM_ACTIONS:
            print(f"⚠️ Mismatched num_actions: {cfg.num_actions} vs {NUM_ACTIONS}. Reinitializing.")
            return cls(QLearningConfig())
        
        agent = cls(cfg)
        agent.q_table = data.get("q_table", {})
        return agent


# ----- Firestore 연동 -----

_LOCK = threading.Lock()
_AGENT_CACHE: Dict[str, QLearningAgent] = {}
_AGENT_DIRTY_COUNT: Dict[str, int] = {}  # Firestore 저장 주기 조절용

# ⚠️ 멀티프로세스 환경 주의사항:
# _AGENT_CACHE와 _AGENT_DIRTY_COUNT는 프로세스 메모리 캐시이므로,
# Cloud Run/WSGI에서 프로세스가 여러 개면 사용자별 Q-table이 프로세스별로 분산될 수 있습니다.
# 
# 문제점:
# 1. 캐시 분산: 어떤 프로세스가 로드했는지에 따라 추천이 튀거나 학습이 느려질 수 있음
# 2. Dirty Count 경쟁: 프로세스별로 dirty count가 따로 돌아서
#    "10번마다 저장"이 기대대로 안 맞을 수 있음 (더 자주 저장되거나, 반대로 덜 저장될 수도)
# 
# 해결책:
# - 단일 프로세스 환경: 문제 없음
# - 멀티 워커 환경:
#   * 저장 주기를 너무 믿지 말고, 게임 완료 시 force=True로 확실히 저장
#   * 필요시: 요청마다 Firestore read (비용 증가) 또는 프로세스 간 캐시 동기화 고려
#   * 또는 Redis 등 외부 캐시 사용


def _get_policy_doc_ref(user_id: str):
    """
    Firestore 정책 문서 참조 반환
    
    참고: 문서 ID는 "global_v1"로 고정되어 있고, 내부 version 필드로 버전을 관리합니다.
    - 문서 ID: global_v1 (고정)
    - 내부 version: 3 (현재 버전, 7개 게임, 21 액션)
    """
    if firestore_db is None:
        return None
    return (
        firestore_db.collection("rl_q_agents")
        .document(user_id)
        .collection("policies")
        .document("global_v1")  # 문서 ID는 고정, 내부 version 필드로 버전 관리
    )


def load_agent_from_firestore(user_id: str) -> Optional[QLearningAgent]:
    if firestore_db is None:
        return None
    doc_ref = _get_policy_doc_ref(user_id)
    if doc_ref is None:
        return None
    snap = doc_ref.get()
    if not snap.exists:
        return None
    data = snap.to_dict()
    return QLearningAgent.from_dict(data)


def save_agent_to_firestore(user_id: str, agent: QLearningAgent) -> None:
    if firestore_db is None:
        return
    doc_ref = _get_policy_doc_ref(user_id)
    if doc_ref is None:
        return
    doc_ref.set(agent.to_dict())


def mark_dirty_and_maybe_save(user_id: str, agent: QLearningAgent, every: int = 10, force: bool = False) -> bool:
    """
    Firestore 저장 주기 조절: N번 업데이트마다 한 번 저장
    매번 저장하면 비용과 속도 문제가 발생할 수 있으므로 사용
    
    Args:
        user_id: 사용자 ID
        agent: Q-Learning 에이전트
        every: 몇 번 업데이트마다 저장할지 (기본값: 10)
        force: True면 즉시 저장 (게임 종료 시 등)
    
    Returns:
        bool: 실제로 저장했는지 여부
    """
    with _LOCK:
        if force:
            # 강제 저장 (게임 종료 시 등)
            save_agent_to_firestore(user_id, agent)
            _AGENT_DIRTY_COUNT[user_id] = 0
            print(f"💾 [RL] Force saved agent to Firestore for userId={user_id}")
            return True
        
        _AGENT_DIRTY_COUNT[user_id] = _AGENT_DIRTY_COUNT.get(user_id, 0) + 1
        if _AGENT_DIRTY_COUNT[user_id] >= every:
            save_agent_to_firestore(user_id, agent)
            _AGENT_DIRTY_COUNT[user_id] = 0
            print(f"💾 [RL] Saved agent to Firestore for userId={user_id} (every={every} updates)")
            return True
        
        return False


def get_global_agent(user_id: str) -> QLearningAgent:
    """
    유저별 글로벌 Q-learning 정책.
    캐시 → Firestore → 새로 생성 순으로 로딩.
    """
    with _LOCK:
        if user_id in _AGENT_CACHE:
            return _AGENT_CACHE[user_id]

        agent = load_agent_from_firestore(user_id)
        if agent is None:
            cfg = QLearningConfig()
            agent = QLearningAgent(cfg)
            # 생성 직후도 Firestore에 저장 (옵션)
            save_agent_to_firestore(user_id, agent)

        _AGENT_CACHE[user_id] = agent
        return agent


# ----- 상태 버킷 함수 -----

def bucket_accuracy(acc: float) -> int:
    if acc < 0.5:
        return 0
    elif acc < 0.8:
        return 1
    else:
        return 2


def bucket_rt(rt_ms: float) -> int:
    if rt_ms <= 800:
        return 0
    elif rt_ms <= 1500:
        return 1
    else:
        return 2


def bucket_fatigue(fatigue: float) -> int:
    if fatigue <= 0.33:
        return 0
    elif fatigue <= 0.66:
        return 1
    else:
        return 2


def bucket_time_of_day(hour: int) -> int:
    if 6 <= hour < 12:
        return 0  # 오전
    elif 12 <= hour < 18:
        return 1  # 오후
    elif 18 <= hour < 24:
        return 2  # 밤
    else:
        return 3  # 새벽


def bucket_last_perf(acc: float) -> int:
    return bucket_accuracy(acc)


def encode_last_game(game_type: Optional[str]) -> int:
    """
    마지막 게임의 index. 없으면 len(GAMES) (즉 7)
    RL 대상이 아닌 게임(number_sprint 등)은 len(GAMES)로 처리 (기타/없음)
    """
    if not game_type:
        return len(GAMES)
    try:
        return GAMES.index(game_type)
    except ValueError:
        # RL 대상이 아닌 게임은 "기타/없음" 버킷으로 처리
        return len(GAMES)


def build_state_from_context(context: Dict[str, Any]) -> State:
    """
    context 구조 예시:
    {
      "globalRecentAccuracy": 0.82,
      "globalAvgReactionTimeMs": 1200,
      "fatigueScore": 0.4,
      "hourOfDay": 15,
      "lastGameType": "color_match",
      "lastGameAccuracy": 0.78
    }
    """
    acc = float(context.get("globalRecentAccuracy", 0.8))
    rt = float(context.get("globalAvgReactionTimeMs", 1200))
    fatigue = float(context.get("fatigueScore", 0.3))
    hour = int(context.get("hourOfDay", datetime.now().hour))
    last_game_type = context.get("lastGameType")
    last_game_acc = float(context.get("lastGameAccuracy", 0.8))

    state: State = (
        bucket_accuracy(acc),
        bucket_rt(rt),
        bucket_fatigue(fatigue),
        bucket_time_of_day(hour),
        encode_last_game(last_game_type),
        bucket_last_perf(last_game_acc),
    )
    return state


# ----- 리워드 함수 -----

def compute_reward_multi(
    episode_accuracy: float,
    episode_avg_rt_ms: float,
    completed: bool = True,
    early_exit: bool = False,
    target_acc_low: float = 0.75,
    target_acc_high: float = 0.9,
) -> float:
    """
    리워드 계산 함수
    
    주의: 정확도 점수가 메인이고, 반응속도/참여도는 보조적입니다.
    정확도가 목표 범위(0.75~0.9) 밖이면 패널티가 커질 수 있어,
    "난이도 올리면 정확도 떨어져서 계속 easy로만 가는" 단방향 수렴이 생길 수 있습니다.
    
    Returns:
        float: 리워드 값 (대략 -1.5 ~ +1.4 범위)
    """
    # 1) 정확도 점수 (메인, 범위: 약 -1.0 ~ +1.0)
    if target_acc_low <= episode_accuracy <= target_acc_high:
        acc_score = 1.0
    else:
        if episode_accuracy < target_acc_low:
            diff = target_acc_low - episode_accuracy
        else:
            diff = episode_accuracy - target_acc_high
        acc_score = 1.0 - 2.0 * diff  # 최저 -1 정도까지

    # 2) 반응속도 점수 (보조, 범위: 약 -0.24 ~ +0.2)
    rt_score = 0.0
    if episode_avg_rt_ms > 0:
        rt_norm = min(episode_avg_rt_ms, 3000) / 3000.0  # 0~1
        rt_score = 0.2 * (1.0 - 1.2 * rt_norm)  # 빠르면 +, 느리면 -

    # 3) 참여도 / 중도 이탈 (보조, 범위: -0.3 ~ +0.2)
    engagement_score = 0.0
    if completed and not early_exit:
        engagement_score += 0.2
    if early_exit:
        engagement_score -= 0.3

    reward = acc_score + rt_score + engagement_score
    # 대략 -1.5 ~ +1.4 정도 범위
    return reward

