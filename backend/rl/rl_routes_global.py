# -*- coding: utf-8 -*-
"""
Q-Learning 글로벌 정책 API 라우트
"""
from __future__ import annotations

from flask import Blueprint, request, jsonify
from datetime import datetime

from .rl_qlearning_global import (
    get_global_agent,
    build_state_from_context,
    compute_reward_multi,
    decode_action,
    NUM_ACTIONS,
    GAMES,
    DIFFICULTIES,
    save_agent_to_firestore,
    mark_dirty_and_maybe_save,
)

bp_rl_global = Blueprint("rl_global", __name__, url_prefix="/api/rl/global")


def _to_float(value, default=0.0):
    try:
        return float(value)
    except Exception:
        return default


def _to_int(value, default=0):
    try:
        return int(value)
    except Exception:
        return default


@bp_rl_global.route("/meta", methods=["GET"])
def meta():
    """
    프론트에서 actionIndex -> (gameType, difficulty) 매핑 참고용.
    available_games 필드로 폴백에서도 사용 가능한 게임 목록 제공.
    """
    mapping = []
    for idx in range(NUM_ACTIONS):
        game_idx = idx // len(DIFFICULTIES)
        diff_idx = idx % len(DIFFICULTIES)
        mapping.append({
            "actionIndex": idx,
            "gameType": GAMES[game_idx],
            "difficultyLevel": DIFFICULTIES[diff_idx],
        })
    return jsonify({
        "success": True,
        "games": GAMES,
        "available_games": GAMES,  # 폴백에서 사용 가능한 게임 목록 (현재는 GAMES와 동일)
        "difficulties": DIFFICULTIES,
        "actions": mapping,
    })


@bp_rl_global.route("/next", methods=["POST"])
def next_action_global():
    """
    Body 예시:
    {
      "userId": "abc123",
      "context": {
        "globalRecentAccuracy": 0.82,
        "globalAvgReactionTimeMs": 1200,
        "fatigueScore": 0.4,
        "hourOfDay": 15,
        "lastGameType": "color_match",
        "lastGameAccuracy": 0.78
      }
    }
    """
    data = request.get_json(force=True) or {}
    user_id = data.get("userId")
    context = data.get("context") or {}

    if not user_id:
        return jsonify({"success": False, "error": "userId is required"}), 400

    # hourOfDay가 없으면 여기서 채워주기
    if "hourOfDay" not in context:
        context["hourOfDay"] = datetime.now().hour

    state = build_state_from_context(context)

    agent = get_global_agent(user_id)
    action_index = agent.select_action(state)
    game_type, difficulty = decode_action(action_index)

    # 로깅: 디버깅용
    print(f"🔍 [RL Next] userId={user_id}, state={state}, actionIndex={action_index}, "
          f"gameType={game_type}, difficulty={difficulty}")

    return jsonify({
        "success": True,
        "state": {
            "accBucket": state[0],
            "rtBucket": state[1],
            "fatigueBucket": state[2],
            "timeBucket": state[3],
            "lastGameBucket": state[4],
            "lastPerfBucket": state[5],
        },
        "actionIndex": action_index,
        "gameType": game_type,
        "difficultyLevel": difficulty,
    })


@bp_rl_global.route("/debug-q", methods=["GET"])
def debug_q_values():
    """
    Q-value 디버깅용 엔드포인트
    특정 상태의 Q-value를 조회
    
    Query params:
        userId: 사용자 ID
        stateKey: 상태 키 (JSON 문자열, 선택사항)
    """
    user_id = request.args.get("userId")
    state_key = request.args.get("stateKey")
    
    if not user_id:
        return jsonify({"success": False, "error": "userId is required"}), 400
    
    agent = get_global_agent(user_id)
    
    if state_key:
        # 특정 상태의 Q-value 조회
        try:
            import json
            # stateKey를 파싱하여 state tuple 생성
            state_list = json.loads(state_key)
            
            # 유효성 검증: 길이와 타입 확인
            if not isinstance(state_list, list):
                return jsonify({
                    "success": False,
                    "error": f"stateKey must be a JSON array, got {type(state_list).__name__}"
                }), 400
            
            if len(state_list) != 6:
                return jsonify({
                    "success": False,
                    "error": f"stateKey must have exactly 6 elements, got {len(state_list)}"
                }), 400
            
            # 각 요소가 int인지 확인
            for i, val in enumerate(state_list):
                if not isinstance(val, int):
                    return jsonify({
                        "success": False,
                        "error": f"stateKey element {i} must be an integer, got {type(val).__name__}: {val}"
                    }), 400
            
            state_tuple = tuple(state_list)
            
            # 에이전트가 사용하는 정규화된 key 형식으로 변환
            agent._ensure_state(state_tuple)
            normalized_key = agent._state_key(state_tuple)
            
            # 정규화된 key로 Q-value 조회
            q_values = agent.q_table.get(normalized_key, [])
            
            max_q = max(q_values) if q_values else 0
            best_action = q_values.index(max_q) if q_values else -1
            game_type, difficulty = decode_action(best_action) if best_action >= 0 else (None, None)
            
            return jsonify({
                "success": True,
                "state": state_list,
                "stateKey": normalized_key,  # 실제 사용된 key 반환
                "q_values": q_values,
                "max_q": max_q,
                "best_action": best_action,
                "best_game": game_type,
                "best_difficulty": difficulty,
            })
        except json.JSONDecodeError as e:
            return jsonify({
                "success": False,
                "error": f"Invalid JSON in stateKey: {str(e)}"
            }), 400
        except Exception as e:
            return jsonify({"success": False, "error": str(e)}), 400
    else:
        # 전체 Q-table 요약
        q_table = agent.q_table
        states_summary = []
        
        for key, q_values in list(q_table.items())[:10]:  # 최대 10개만
            try:
                import json
                state = json.loads(key)
                max_q = max(q_values) if q_values else 0
                best_action = q_values.index(max_q) if q_values else -1
                game_type, difficulty = decode_action(best_action) if best_action >= 0 else (None, None)
                
                states_summary.append({
                    "state": state,
                    "max_q": max_q,
                    "best_action": best_action,
                    "best_game": game_type,
                    "best_difficulty": difficulty,
                })
            except:
                continue
        
        return jsonify({
            "success": True,
            "total_states": len(q_table),
            "sample_states": states_summary,
        })


@bp_rl_global.route("/update", methods=["POST"])
def update_global():
    """
    Body 예시:
    {
      "userId": "abc123",
      "prevState": {
        "accBucket": 2,
        "rtBucket": 1,
        "fatigueBucket": 1,
        "timeBucket": 0,
        "lastGameBucket": 3,
        "lastPerfBucket": 2
      },
      "actionIndex": 5,
      "gameType": "single_digit_blitz",
      "difficultyLevel": 2,
      "episodeAccuracy": 0.78,
      "episodeAvgRtMs": 950,
      "completed": true,
      "earlyExit": false,
      "nextContext": {
        "globalRecentAccuracy": 0.80,
        "globalAvgReactionTimeMs": 1000,
        "fatigueScore": 0.5,
        "hourOfDay": 16,
        "lastGameType": "single_digit_blitz",
        "lastGameAccuracy": 0.78
      }
    }
    """
    data = request.get_json(force=True) or {}
    user_id = data.get("userId")
    prev_state_dict = data.get("prevState") or {}
    action_index = _to_int(data.get("actionIndex", 0))

    if not user_id:
        return jsonify({"success": False, "error": "userId is required"}), 400
    
    # actionIndex 범위 검증
    if action_index < 0 or action_index >= NUM_ACTIONS:
        return jsonify({
            "success": False,
            "error": f"actionIndex must be between 0 and {NUM_ACTIONS - 1}, got {action_index}"
        }), 400

    # prevState 복구 및 검증
    prev_state = (
        _to_int(prev_state_dict.get("accBucket", 1)),
        _to_int(prev_state_dict.get("rtBucket", 1)),
        _to_int(prev_state_dict.get("fatigueBucket", 1)),
        _to_int(prev_state_dict.get("timeBucket", 0)),
        _to_int(prev_state_dict.get("lastGameBucket", len(GAMES))),
        _to_int(prev_state_dict.get("lastPerfBucket", 1)),
    )

    # prevState 구조 검증 로깅
    if not prev_state_dict:
        print(f"⚠️ [RL Update] userId={user_id}: prevState is empty, using defaults")
    else:
        print(f"✅ [RL Update] userId={user_id}: prevState received: {prev_state_dict}")

    episode_accuracy = _to_float(data.get("episodeAccuracy", 0.8))
    episode_avg_rt_ms = _to_float(data.get("episodeAvgRtMs", 1200))
    completed = bool(data.get("completed", True))
    early_exit = bool(data.get("earlyExit", False))

    # reward 계산
    reward = compute_reward_multi(
        episode_accuracy,
        episode_avg_rt_ms,
        completed=completed,
        early_exit=early_exit,
    )

    # nextContext 기반 next_state
    next_context = data.get("nextContext") or {}
    if "hourOfDay" not in next_context:
        next_context["hourOfDay"] = datetime.now().hour
    next_state = build_state_from_context(next_context)

    agent = get_global_agent(user_id)
    agent.update(prev_state, action_index, reward, next_state)

    # 로깅: 학습 결과
    print(f"📊 [RL Update] userId={user_id}, prevState={prev_state}, actionIndex={action_index}, "
          f"episodeAccuracy={episode_accuracy:.3f}, episodeAvgRtMs={episode_avg_rt_ms:.1f}, "
          f"reward={reward:.3f}, nextState={next_state}")

    # Firestore에 저장 전략
    # 방법 1: 매번 저장 (기본, 안정적이지만 비용/지연 발생 가능)
    # save_agent_to_firestore(user_id, agent)
    
    # 방법 2: N번마다 저장 + 게임 완료 시 강제 저장 (비용/성능 최적화, 권장)
    # 게임 완료(completed=true)이면 즉시 저장하여 데이터 손실 방지
    # 일반 업데이트는 10번마다 저장하여 비용 절감
    force_save = completed and not early_exit  # 게임 완료 시 강제 저장
    saved = mark_dirty_and_maybe_save(user_id, agent, every=10, force=force_save)
    
    if saved:
        if force_save:
            print(f"💾 [RL Update] userId={user_id}: Force saved (game completed)")
        else:
            print(f"💾 [RL Update] userId={user_id}: Saved (every 10 updates)")
    else:
        print(f"📝 [RL Update] userId={user_id}: Update queued (will save after 10 updates)")

    return jsonify({
        "success": True,
        "reward": reward,
        "nextState": {
            "accBucket": next_state[0],
            "rtBucket": next_state[1],
            "fatigueBucket": next_state[2],
            "timeBucket": next_state[3],
            "lastGameBucket": next_state[4],
            "lastPerfBucket": next_state[5],
        },
    })

