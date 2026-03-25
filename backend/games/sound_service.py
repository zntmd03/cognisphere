import os
from flask import send_file, abort, Response
from pathlib import Path
import io
import wave
import pyaudio
import numpy as np

class SoundService:
    """Sound file management and streaming service"""
    
    def __init__(self, sounds_directory: str = "sounds"):
        # Use absolute path to avoid path issues
        if os.path.isabs(sounds_directory):
            self.sounds_directory = Path(sounds_directory)
        else:
            # Get the directory where this script is located
            current_dir = Path(__file__).parent.parent
            self.sounds_directory = current_dir / sounds_directory
        
        print(f"Sound directory: {self.sounds_directory}")
        print(f"Directory exists: {self.sounds_directory.exists()}")
        
        self.sounds_directory.mkdir(exist_ok=True)
        
        # Supported sound file formats
        self.supported_formats = ['.mp3', '.wav', '.ogg', '.m4a']
        
        # Required sound duration for the game (seconds)
        self.required_duration = 5.0
        
        # Sound file mapping (game ID to actual filename)
        self.sound_mapping = {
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
        }
    
    def get_sound_file(self, sound_id: str):
        """Provide sound file (stream original MP3)"""
        try:
            if sound_id not in self.sound_mapping:
                print(f"Sound ID not found: {sound_id}")
                abort(404, description=f"Sound {sound_id} not found")
            
            filename = self.sound_mapping[sound_id]
            file_path = self.sounds_directory / filename
            
            print(f"Looking for file: {file_path}")
            print(f"File exists: {file_path.exists()}")
            
            if not file_path.exists():
                print(f"File not found: {file_path}")
                abort(404, description=f"Sound file {filename} not found")
            
            # Stream the original MP3 file directly
            return send_file(
                file_path,
                mimetype='audio/mpeg',
                as_attachment=False,
                download_name=f"{sound_id}.mp3"
            )
        except Exception as e:
            print(f"Error in get_sound_file: {e}")
            raise
    
    def get_sound_file_by_filename(self, filename: str):
        """Provide sound file by direct filename"""
        try:
            file_path = self.sounds_directory / filename
            
            print(f"Looking for file by filename: {file_path}")
            print(f"File exists: {file_path.exists()}")
            
            if not file_path.exists():
                print(f"File not found: {file_path}")
                abort(404, description=f"Sound file {filename} not found")
            
            print(f"Streaming file: {file_path}")
            
            # Stream the original MP3 file directly
            return send_file(
                file_path,
                mimetype='audio/mpeg',
                as_attachment=False,
                download_name=filename
            )
        except Exception as e:
            print(f"Error in get_sound_file_by_filename: {e}")
            raise
    
    def _adjust_audio_duration(self, file_path: Path):
        """Adjust audio file to 2 seconds"""
        try:
            # For MP3 files, we'll return the original file
            # Duration adjustment for MP3 requires more complex processing
            # For now, we'll stream the original file
            return None
            
        except Exception as e:
            raise Exception(f"Failed to adjust audio duration: {e}")
    
    def get_original_sound_file(self, sound_id: str):
        """Provide original sound file (no length adjustment)"""
        if sound_id not in self.sound_mapping:
            abort(404, description=f"Sound {sound_id} not found")
        
        filename = self.sound_mapping[sound_id]
        file_path = self.sounds_directory / filename
        
        if not file_path.exists():
            abort(404, description=f"Sound file {filename} not found")
        
        return send_file(
            file_path,
            mimetype='audio/mpeg',
            as_attachment=False
        )
    
    def list_available_sounds(self):
        """Get list of available sounds"""
        available_sounds = []
        
        for sound_id, filename in self.sound_mapping.items():
            file_path = self.sounds_directory / filename
            if file_path.exists():
                # Get file information
                file_info = self._get_file_info(file_path)
                available_sounds.append({
                    "id": sound_id,
                    "filename": filename,
                    "exists": True,
                    "original_duration": file_info.get('duration', 'Unknown'),
                    "adjusted_duration": self.required_duration
                })
            else:
                available_sounds.append({
                    "id": sound_id,
                    "filename": filename,
                    "exists": False,
                    "original_duration": None,
                    "adjusted_duration": self.required_duration
                })
        
        return available_sounds
    
    def _get_file_info(self, file_path: Path):
        """Get file information"""
        try:
            # For MP3 files, we can't use wave module
            # Return a default duration for now
            if str(file_path).endswith('.mp3'):
                return {'duration': 'Unknown (MP3)'}
            
            # Try WAV files if they exist
            with wave.open(str(file_path), 'rb') as wav_file:
                frames = wav_file.getnframes()
                sample_rate = wav_file.getframerate()
                duration = frames / sample_rate
                return {'duration': round(duration, 2)}
        except:
            return {'duration': 'Unknown'}
    
    def upload_sound(self, sound_id: str, file_path: str):
        """Upload sound file (admin only)"""
        if sound_id not in self.sound_mapping:
            raise ValueError(f"Invalid sound ID: {sound_id}")
        
        filename = self.sound_mapping[sound_id]
        target_path = self.sounds_directory / filename
        
        # Copy or move file
        import shutil
        shutil.copy2(file_path, target_path)
        
        return {
            "success": True,
            "message": f"Sound {sound_id} uploaded successfully",
            "file_path": str(target_path)
        }
    
    def get_sounds_directory_info(self):
        """Get sounds directory information"""
        return {
            "directory": str(self.sounds_directory),
            "exists": self.sounds_directory.exists(),
            "total_files": len(list(self.sounds_directory.glob("*"))),
            "supported_formats": self.supported_formats,
            "required_duration": self.required_duration
        }

# Create global instance
sound_service = SoundService()
