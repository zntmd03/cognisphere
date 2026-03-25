from flask import Blueprint, request, jsonify
from .speed_listening import game_instance, Difficulty

speed_listening_bp = Blueprint('speed_listening', __name__)

# RL 서비스는 필요할 때만 import (순환 import 방지)

@speed_listening_bp.route('/speed-listening/new-game', methods=['POST'])
def new_game():
    """Start a new game"""
    try:
        data = request.get_json()
        difficulty_str = data.get('difficulty', 'easy')
        
        # Validate difficulty level
        try:
            difficulty = Difficulty(difficulty_str)
        except ValueError:
            return jsonify({
                'success': False,
                'error': 'Invalid difficulty level. Use: easy, medium, hard'
            }), 400
        
        # Generate new sequence
        sequence = game_instance.generate_sequence(difficulty)
        
        # Get audio URLs for the sequence
        audio_urls = game_instance.get_sequence_audio_urls()
        
        return jsonify({
            'success': True,
            'game_data': {
                'difficulty': sequence.difficulty.value,
                'sound_count': len(sequence.sounds),
                'total_duration': sequence.duration,
                'sounds': sequence.sounds,
                'audio_urls': audio_urls
            }
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@speed_listening_bp.route('/speed-listening/check-answer', methods=['POST'])
def check_answer():
    """Check user's answer"""
    try:
        data = request.get_json()
        user_answer = data.get('answer', [])
        uid = data.get('uid')
        session_id = data.get('sessionId')
        event_id = data.get('eventId')
        
        if not isinstance(user_answer, list):
            return jsonify({
                'success': False,
                'error': 'Answer must be a list of integers'
            }), 400
        
        # Validate answer
        result = game_instance.check_answer(user_answer)
        
        # RL 피드백 처리 (선택적)
        if uid and session_id and event_id:
            try:
                # 순환 import 방지를 위해 여기서 import
                from rl.services import RLService
                rl_service = RLService()
                
                # 게임플레이 로그 저장
                gameplay_id = rl_service.log_gameplay(
                    uid=uid,
                    session_id=session_id,
                    game_type="speed_listening",
                    score=result.get('score', 0.0),
                    reaction_time_avg=result.get('avg_reaction_time', 0.0),
                    completed=result.get('is_correct', False),
                    duration_sec=result.get('duration', 0),
                    skipped=False,
                    terminated_early=result.get('terminated_early', False)
                )
                
                # RL 피드백 제출
                feedback = rl_service.submit_feedback(
                    event_id=event_id,
                    accepted=True,
                    terminated_early=result.get('terminated_early', False),
                    curr_score=result.get('score', 0.0),
                    prev_score=0.0,  # 이전 점수는 별도로 관리 필요
                    game_type="speed_listening"
                )
                
                result['rl_feedback'] = {
                    'gameplay_id': gameplay_id,
                    'reward': feedback.get('reward', 0.0)
                }
                
            except Exception as rl_error:
                print(f"RL feedback error: {rl_error}")
                # RL 에러는 게임 결과에 영향을 주지 않음
        
        return jsonify({
            'success': True,
            'result': result
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@speed_listening_bp.route('/speed-listening/statistics', methods=['GET'])
def get_statistics():
    """Get game statistics"""
    try:
        stats = game_instance.get_game_statistics()
        
        return jsonify({
            'success': True,
            'statistics': stats
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@speed_listening_bp.route('/speed-listening/sounds', methods=['GET'])
def get_sounds():
    """Get available sound information"""
    try:
        sounds = game_instance.get_sound_info()
        
        return jsonify({
            'success': True,
            'sounds': sounds
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@speed_listening_bp.route('/speed-listening/reset', methods=['POST'])
def reset_game():
    """Reset game state"""
    try:
        game_instance.reset_game()
        
        return jsonify({
            'success': True,
            'message': 'Game reset successfully'
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@speed_listening_bp.route('/speed-listening/current-sequence', methods=['GET'])
def get_current_sequence():
    """Get current active sequence information"""
    try:
        if not game_instance.current_sequence:
            return jsonify({
                'success': False,
                'error': 'No active sequence'
            }), 404
        
        sequence = game_instance.current_sequence
        
        return jsonify({
            'success': True,
            'sequence': {
                'difficulty': sequence.difficulty.value,
                'sounds': sequence.sounds,
                'total_duration': sequence.duration
            }
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500
