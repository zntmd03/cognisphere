# -*- coding: utf-8 -*-
"""
게임플레이 로깅용 라우트
실험/리포트용 데이터 수집 (5단계)
"""
from flask import Blueprint, request, jsonify
from datetime import datetime, timezone
from firebase.initialize import firestore_db

bp_gameplay_logging = Blueprint("gameplay_logging", __name__, url_prefix="/api/gameplay")

# 게임별 complete 엔드포인트 (기존 logGameCompletionWithRL 호환용)
bp_game_complete = Blueprint("game_complete", __name__, url_prefix="/api")


@bp_gameplay_logging.route("/log", methods=["POST"])
def log_gameplay():
    """
    게임플레이 요약 데이터 저장
    
    Body 예시:
    {
      "userId": "abc123",
      "gameType": "color_match",
      "difficultyLevel": 1,
      "episodeAccuracy": 0.85,
      "episodeAvgRtMs": 1000,
      "completed": true,
      "wasRecommendedByRL": true,
      "reward": 1.2
    }
    """
    data = request.get_json(force=True) or {}
    user_id = data.get("userId")
    game_type = data.get("gameType")
    difficulty_level = data.get("difficultyLevel")
    episode_accuracy = data.get("episodeAccuracy")
    episode_avg_rt_ms = data.get("episodeAvgRtMs")
    completed = data.get("completed", True)
    was_recommended_by_rl = data.get("wasRecommendedByRL", False)
    reward = data.get("reward")
    
    if not all([user_id, game_type, episode_accuracy is not None, episode_avg_rt_ms is not None]):
        return jsonify({
            "success": False,
            "error": "userId, gameType, episodeAccuracy, episodeAvgRtMs are required"
        }), 400
    
    if firestore_db is None:
        return jsonify({
            "success": False,
            "error": "Firestore not initialized"
        }), 500
    
    try:
        # gameplay_summaries 컬렉션에 저장
        doc_ref = firestore_db.collection("gameplay_summaries").document()
        doc_ref.set({
            "userId": user_id,
            "gameType": game_type,
            "difficultyLevel": difficulty_level,
            "episodeAccuracy": episode_accuracy,
            "episodeAvgRtMs": episode_avg_rt_ms,
            "completed": completed,
            "wasRecommendedByRL": was_recommended_by_rl,
            "reward": reward,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })
        
        return jsonify({
            "success": True,
            "gameplayId": doc_ref.id
        })
        
    except Exception as e:
        print(f"Error logging gameplay: {e}")
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


@bp_gameplay_logging.route("/stats/<user_id>", methods=["GET"])
def get_user_stats(user_id):
    """
    사용자 통계 조회
    """
    if firestore_db is None:
        return jsonify({
            "success": False,
            "error": "Firestore not initialized"
        }), 500
    
    try:
        # 최근 100개 게임플레이 조회
        docs = (
            firestore_db.collection("gameplay_summaries")
            .where("userId", "==", user_id)
            .order_by("timestamp", direction="DESCENDING")
            .limit(100)
            .stream()
        )
        
        gameplays = []
        for doc in docs:
            data = doc.to_dict()
            gameplays.append(data)
        
        # 통계 계산
        if gameplays:
            total = len(gameplays)
            avg_accuracy = sum(g.get("episodeAccuracy", 0) for g in gameplays) / total
            avg_rt = sum(g.get("episodeAvgRtMs", 0) for g in gameplays) / total
            rl_recommended = sum(1 for g in gameplays if g.get("wasRecommendedByRL", False))
            
            return jsonify({
                "success": True,
                "totalGameplays": total,
                "averageAccuracy": avg_accuracy,
                "averageReactionTime": avg_rt,
                "rlRecommendedCount": rl_recommended,
                "recentGameplays": gameplays[:10],  # 최근 10개만
            })
        else:
            return jsonify({
                "success": True,
                "totalGameplays": 0,
                "message": "No gameplay data found"
            })
            
    except Exception as e:
        print(f"Error getting user stats: {e}")
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


# ===== 게임별 complete 엔드포인트 (기존 logGameCompletionWithRL 호환용) =====

@bp_game_complete.route("/single-digit-blitz/complete", methods=["POST"])
def complete_single_digit_blitz():
    """
    Single Digit Blitz 게임 완료 엔드포인트
    기존 logGameCompletionWithRL 호환용
    """
    try:
        data = request.get_json(force=True) or {}
        
        # 게임플레이 로깅으로 전달
        user_id = data.get("uid") or data.get("userId")
        game_type = "single_digit_blitz"
        difficulty_level = data.get("difficulty") or data.get("difficultyLevel")
        
        # score나 accuracy 필드에서 정확도 추출
        score = data.get("score", 0)
        total = data.get("total_count") or data.get("totalQuestions", 1)
        episode_accuracy = score / total if total > 0 else 0.0
        
        # 반응시간 처리 (초 단위면 ms로 변환)
        avg_rt = data.get("avg_reaction_time") or data.get("averageReactionTime", 0.0)
        episode_avg_rt_ms = avg_rt * 1000 if avg_rt < 100 else avg_rt  # 100보다 작으면 초 단위로 간주
        
        completed = data.get("completed", True)
        was_recommended_by_rl = bool(data.get("sessionId") and data.get("eventId"))
        reward = None  # RL 업데이트는 별도로 처리
        
        if user_id and firestore_db:
            # gameplay_summaries에 저장
            try:
                doc_ref = firestore_db.collection("gameplay_summaries").document()
                doc_ref.set({
                    "userId": user_id,
                    "gameType": game_type,
                    "difficultyLevel": difficulty_level,
                    "episodeAccuracy": episode_accuracy,
                    "episodeAvgRtMs": episode_avg_rt_ms,
                    "completed": completed,
                    "wasRecommendedByRL": was_recommended_by_rl,
                    "reward": reward,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })
            except Exception as e:
                print(f"Error logging gameplay: {e}")
        
        return jsonify({
            "success": True,
            "message": "Game completion logged"
        })
        
    except Exception as e:
        print(f"Error in complete_single_digit_blitz: {e}")
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

