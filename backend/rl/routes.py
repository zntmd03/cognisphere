"""
RL (Reinforcement Learning) API Routes
게임 추천을 위한 강화학습 API 엔드포인트
"""
from flask import Blueprint, request, jsonify, g
from utils.decorators import token_required
from .services import RLService
from .difficulty_ordering_service import DifficultyOrderingService

rl_bp = Blueprint('rl', __name__)

# RL 서비스 인스턴스
rl_service = RLService()
difficulty_ordering_service = DifficultyOrderingService()


def _canonicalize_game_key(game: str) -> str:
    """
    게임 키를 표준 형식으로 변환
    프론트엔드에서 다양한 형식으로 올 수 있는 게임 키를 백엔드 표준 키로 통일
    """
    game_key_map = {
        'color-match': 'color_shape_match',
        'color_match': 'color_shape_match',
        'shape-match': 'shape_match',
        'shape_match': 'shape_match',
        'speed-listening': 'speed_listening',
        'speed_listening': 'speed_listening',
        'number-logic': 'number_logic',
        'number_logic': 'number_logic',
        'memory-math-interrupt': 'memory_math',
        'memory_math': 'memory_math',
        'single-digit-blitz': 'single_digit_blitz',
        'single_digit_blitz': 'single_digit_blitz',
        'thai_game': 'thai_game',
        'memorygame': 'thai_game',
    }
    return game_key_map.get(game, game)


@rl_bp.route('/rl/session/start', methods=['POST'])
@token_required
def start_session():
    """새로운 게임 세션 시작"""
    try:
        # UID는 토큰에서 추출 (g.uid)
        uid = g.uid
        
        session_id = rl_service.create_session(uid)
        
        return jsonify({
            'success': True,
            'sessionId': session_id
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/session/end', methods=['POST'])
# @token_required  # 테스트용으로 임시 비활성화
def end_session():
    """게임 세션 종료"""
    try:
        data = request.get_json()
        session_id = data.get('sessionId')
        
        if not session_id:
            return jsonify({
                'success': False,
                'error': 'Session ID is required'
            }), 400
        
        rl_service.end_session(session_id)
        
        return jsonify({
            'success': True,
            'message': 'Session ended successfully'
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/recommend', methods=['POST'])
@token_required
def get_recommendation():
    """게임 추천 요청"""
    try:
        data = request.get_json()
        uid = g.uid  # UID는 토큰에서 추출
        session_id = data.get('sessionId')
        
        if not session_id:
            return jsonify({
                'success': False,
                'error': 'Session ID is required'
            }), 400
        
        recommendation = rl_service.get_recommendation(uid, session_id)
        
        return jsonify({
            'success': True,
            'recommended': recommendation['recommended'],
            'eventId': recommendation['eventId'],
            'confidence': recommendation['confidence']
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/feedback', methods=['POST'])
# @token_required  # 테스트용으로 임시 비활성화
def submit_feedback():
    """게임 피드백 제출"""
    try:
        data = request.get_json()
        event_id = data.get('eventId')
        accepted = data.get('accepted', False)
        terminated_early = data.get('terminatedEarly', False)
        curr_score = data.get('currScore')
        prev_score = data.get('prevScore')
        game_type = data.get('gameType')
        
        if not event_id:
            return jsonify({
                'success': False,
                'error': 'Event ID is required'
            }), 400
        
        feedback = rl_service.submit_feedback(
            event_id=event_id,
            accepted=accepted,
            terminated_early=terminated_early,
            curr_score=curr_score,
            prev_score=prev_score,
            game_type=game_type
        )
        
        return jsonify({
            'success': feedback['success'],
            'reward': feedback['reward'],
            'error': feedback.get('error')
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/gameplay/log', methods=['POST'])
# @token_required  # 테스트용으로 임시 비활성화
def log_gameplay():
    """게임플레이 로그 저장"""
    try:
        data = request.get_json()
        uid = data.get('uid')
        session_id = data.get('sessionId')
        game_type = data.get('gameType')
        score = data.get('score', 0.0)
        reaction_time_avg = data.get('reactionTimeAvg', 0.0)
        completed = data.get('completed', False)
        duration_sec = data.get('durationSec', 0)
        skipped = data.get('skipped', False)
        terminated_early = data.get('terminatedEarly', False)
        
        if not all([uid, session_id, game_type]):
            return jsonify({
                'success': False,
                'error': 'uid, sessionId, and gameType are required'
            }), 400
        
        gameplay_id = rl_service.log_gameplay(
            uid=uid,
            session_id=session_id,
            game_type=game_type,
            score=score,
            reaction_time_avg=reaction_time_avg,
            completed=completed,
            duration_sec=duration_sec,
            skipped=skipped,
            terminated_early=terminated_early
        )
        
        return jsonify({
            'success': True,
            'gameplayId': gameplay_id
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/statistics', methods=['GET'])
# @token_required  # 테스트용으로 임시 비활성화
def get_statistics():
    """RL 에이전트 통계 조회"""
    try:
        stats = rl_service.bandit_agent.get_statistics()
        
        return jsonify({
            'success': True,
            'statistics': stats
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/health', methods=['GET'])
def health_check():
    """RL 서비스 상태 확인"""
    return jsonify({
        'success': True,
        'service': 'RL Recommendation Service',
        'status': 'healthy',
        'available_games': rl_service.available_games
    })


# ===== Difficulty Ordering API Endpoints =====

@rl_bp.route('/rl/difficulty/update-performance', methods=['POST'])
# @token_required  # Temporarily disabled for testing
def update_difficulty_performance():
    """Update user difficulty performance"""
    try:
        data = request.get_json()
        user_id = data.get('userId')
        game = data.get('game')
        level = data.get('level')
        accuracy = data.get('accuracy')
        reaction_time_ms = data.get('reactionTimeMs')
        completed = data.get('completed', False)
        
        if not all([user_id, game, level, accuracy is not None, reaction_time_ms is not None]):
            return jsonify({
                'success': False,
                'error': 'userId, game, level, accuracy, and reactionTimeMs are required'
            }), 400
        
        # 게임 키 표준화
        game = _canonicalize_game_key(game)
        
        result = difficulty_ordering_service.update_user_performance(
            user_id=user_id,
            game=game,
            level=level,
            accuracy=accuracy,
            reaction_time_ms=reaction_time_ms,
            completed=completed
        )
        
        return jsonify(result)
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/ordering/<user_id>/<game>', methods=['GET'])
# @token_required  # Temporarily disabled for testing
def get_difficulty_ordering(user_id, game):
    """Get game difficulty ordering per user with confidence (레거시 엔드포인트)"""
    try:
        # 게임 키 표준화
        game = _canonicalize_game_key(game)
        
        # 몬테카를로 샘플 수 (기본값: 500)
        N = request.args.get('N', 500, type=int)
        
        # 신뢰도가 포함된 난이도 순서 조회
        result = difficulty_ordering_service.get_difficulty_ordering_with_confidence(user_id, game, N)
        
        # Extract stability metrics from first item if available
        stability_metrics = {}
        if result and len(result) > 0:
            first_item = result[0]
            stability_metrics = {
                'margin_top2': first_item.get('margin_top2', 0),
                'entropy': first_item.get('entropy', 0),
                'stability': first_item.get('stability', 'unknown')
            }
        
        return jsonify({
            'success': True,
            'user_id': user_id,
            'game': game,
            'ordering': result,
            'monte_carlo_samples': N,
            'stability_metrics': stability_metrics
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/ordering/<user_id>', methods=['GET'])
# @token_required  # Temporarily disabled for testing
def get_all_difficulty_orderings(user_id):
    """Get difficulty ordering for all user's games"""
    try:
        result = difficulty_ordering_service.get_all_games_ordering(user_id)
        return jsonify(result)
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/statistics/<user_id>', methods=['GET'])
# @token_required  # Temporarily disabled for testing
def get_difficulty_statistics(user_id):
    """Get user difficulty statistics"""
    try:
        result = difficulty_ordering_service.get_user_statistics(user_id)
        return jsonify(result)
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/apply-time-decay/<user_id>', methods=['POST'])
# @token_required  # Temporarily disabled for testing
def apply_time_decay(user_id):
    """Apply time decay"""
    try:
        result = difficulty_ordering_service.apply_time_decay(user_id)
        return jsonify(result)
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/games', methods=['GET'])
def get_available_games():
    """Get available games list"""
    try:
        games = difficulty_ordering_service.get_available_games()
        return jsonify({
            'success': True,
            'games': games
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/games/<game>/levels', methods=['GET'])
def get_game_difficulties(game):
    """Get difficulty levels for specific game"""
    try:
        # 게임 키 표준화
        game = _canonicalize_game_key(game)
        
        levels = difficulty_ordering_service.get_game_difficulties(game)
        return jsonify({
            'success': True,
            'game': game,
            'levels': levels
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/reward/calculate', methods=['POST'])
@token_required
def calculate_reward():
    """개선된 보상 계산"""
    try:
        data = request.get_json()
        uid = g.uid
        game = data.get('game')
        level = data.get('level')
        accuracy = data.get('accuracy')
        reaction_time_ms = data.get('reactionTimeMs')
        completed = data.get('completed', True)
        
        if not all([game, level, accuracy is not None, reaction_time_ms is not None]):
            return jsonify({
                'success': False,
                'error': 'game, level, accuracy, and reactionTimeMs are required'
            }), 400
        
        # 개선된 보상 계산
        reward_info = difficulty_ordering_service.calculate_reward(
            game, level, accuracy, reaction_time_ms, completed, uid
        )
        
        return jsonify({
            'success': True,
            'reward_info': reward_info
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/reward/thresholds/<game>/<level>', methods=['GET'])
@token_required
def get_dynamic_thresholds(game: str, level: str):
    """동적 기준치 조회"""
    try:
        uid = g.uid
        
        # 동적 기준치 조회
        thresholds = difficulty_ordering_service.reward_calculator.get_dynamic_thresholds(game, level)
        
        return jsonify({
            'success': True,
            'thresholds': thresholds
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/reward/performance/<game>/<level>', methods=['GET'])
@token_required
def get_performance_stats(game: str, level: str):
    """사용자 성과 통계 조회"""
    try:
        uid = g.uid
        
        # 성과 통계 조회
        stats = difficulty_ordering_service.reward_calculator.get_performance_stats(uid, game, level)
        
        return jsonify({
            'success': True,
            'performance_stats': stats
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@rl_bp.route('/rl/difficulty/<user_id>/<game>/ordering-with-confidence', methods=['GET'])
# @token_required  # Temporarily disabled for testing, but user_id is now in URL
def get_difficulty_ordering_with_confidence(user_id: str, game: str):
    """신뢰도가 포함된 난이도 순서 조회 (user_id를 URL에 포함)"""
    try:
        # 게임 키 표준화
        game = _canonicalize_game_key(game)
        
        N = request.args.get('N', 500, type=int)  # 몬테카를로 샘플 수
        
        # 신뢰도가 포함된 난이도 순서 조회
        ordering_with_confidence = difficulty_ordering_service.get_difficulty_ordering_with_confidence(user_id, game, N)
        
        # Extract stability metrics from first item if available
        stability_metrics = {}
        if ordering_with_confidence and len(ordering_with_confidence) > 0:
            first_item = ordering_with_confidence[0]
            stability_metrics = {
                'margin_top2': first_item.get('margin_top2', 0),
                'entropy': first_item.get('entropy', 0),
                'stability': first_item.get('stability', 'unknown')
            }
        
        return jsonify({
            'success': True,
            'user_id': user_id,  # 명시적으로 user_id 반환 (디버깅용)
            'game': game,
            'ordering': ordering_with_confidence,
            'monte_carlo_samples': N,
            'stability_metrics': stability_metrics
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500
