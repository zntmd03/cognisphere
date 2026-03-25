from flask import Blueprint, request, jsonify
from .sound_service import sound_service

sound_bp = Blueprint('sound', __name__)

@sound_bp.route('/sounds/<sound_id>', methods=['GET'])
def get_sound(sound_id):
    """Stream sound file by sound_id or filename"""
    try:
        # Check if this is a filename (contains .mp3)
        if '.mp3' in sound_id:
            # It's a filename, use the filename method
            return sound_service.get_sound_file_by_filename(sound_id)
        else:
            # It's a sound_id, use the normal method
            return sound_service.get_sound_file(sound_id)
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/file/<filename>', methods=['GET'])
def get_sound_by_filename(filename):
    """Stream sound file by direct filename"""
    try:
        return sound_service.get_sound_file_by_filename(filename)
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/<sound_id>/original', methods=['GET'])
def get_original_sound(sound_id):
    """Stream original sound file (no length adjustment)"""
    try:
        return sound_service.get_original_sound_file(sound_id)
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds', methods=['GET'])
def list_sounds():
    """Get list of available sounds"""
    try:
        sounds = sound_service.list_available_sounds()
        
        return jsonify({
            'success': True,
            'sounds': sounds
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/directory-info', methods=['GET'])
def get_directory_info():
    """Get sounds directory information"""
    try:
        info = sound_service.get_sounds_directory_info()
        
        return jsonify({
            'success': True,
            'directory_info': info
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/debug', methods=['GET'])
def debug_sounds():
    """Debug endpoint to check sound files"""
    try:
        debug_info = {
            'sound_directory': str(sound_service.sounds_directory),
            'directory_exists': sound_service.sounds_directory.exists(),
            'sound_mapping': sound_service.sound_mapping,
            'file_checks': {}
        }
        
        # Check each file
        for sound_id, filename in sound_service.sound_mapping.items():
            file_path = sound_service.sounds_directory / filename
            debug_info['file_checks'][sound_id] = {
                'filename': filename,
                'full_path': str(file_path),
                'exists': file_path.exists(),
                'size': file_path.stat().st_size if file_path.exists() else None
            }
        
        return jsonify({
            'success': True,
            'debug_info': debug_info
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/play-sequence', methods=['POST'])
def play_sound_sequence():
    """Play a sequence of sounds with proper timing"""
    try:
        data = request.get_json()
        sound_ids = data.get('sound_ids', [])
        delay_between = data.get('delay_between', 5.0)  # seconds between sounds (5 seconds per sound)
        
        if not sound_ids:
            return jsonify({
                'success': False,
                'error': 'sound_ids is required'
            }), 400
        
        # Validate all sound IDs
        for sound_id in sound_ids:
            if sound_id not in sound_service.sound_mapping:
                return jsonify({
                    'success': False,
                    'error': f'Invalid sound ID: {sound_id}'
                }), 400
        
        # Return sequence information for client-side playback
        sequence_info = []
        for i, sound_id in enumerate(sound_ids):
            sequence_info.append({
                'order': i,
                'sound_id': sound_id,
                'audio_url': f'/api/sounds/{sound_id}',
                'start_time': i * delay_between,
                'duration': 5.0
            })
        
        return jsonify({
            'success': True,
            'sequence': sequence_info,
            'total_duration': len(sound_ids) * delay_between,
            'instructions': 'Play sounds sequentially with 5-second duration each'
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@sound_bp.route('/sounds/upload', methods=['POST'])
def upload_sound():
    """Upload sound file (admin only)"""
    try:
        # File upload handling needed for actual implementation
        data = request.get_json()
        sound_id = data.get('sound_id')
        file_path = data.get('file_path')
        
        if not sound_id or not file_path:
            return jsonify({
                'success': False,
                'error': 'sound_id and file_path are required'
            }), 400
        
        result = sound_service.upload_sound(sound_id, file_path)
        
        return jsonify({
            'success': True,
            'result': result
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500
