import random
import time
from typing import List, Dict, Tuple
from dataclasses import dataclass
from enum import Enum

class Difficulty(Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"

@dataclass
class SoundSequence:
    """Sound sequence information"""
    difficulty: Difficulty
    sounds: List[str]
    correct_order: List[int]
    duration: int  # Total playback time in seconds
    
class SpeedListeningGame:
    """Speed Listening Training Game Class"""
    
    # Available sound effect files
    AVAILABLE_SOUNDS = [
        "bird_chirp",      # Bird chirping
        "car_horn",        # Car horn
        "bell_ring",       # Bell ringing
        "applause",        # Applause
        "water_drop",      # Water drop
        "dog_bark",        # Dog barking
        "footsteps",       # Footsteps
        "door_knock",      # Door knocking
        "clock_tick",      # Clock ticking
        "rain_drop"        # Rain drop
    ]
    
    def __init__(self):
        self.current_sequence: SoundSequence = None
        self.game_history: List[Dict] = []
        
    def generate_sequence(self, difficulty: Difficulty) -> SoundSequence:
        """Generate sound sequence based on difficulty level"""
        
        # Difficulty-specific configuration
        difficulty_config = {
            Difficulty.EASY: {"count": 3, "duration": 15},     # 3 sounds × 5 seconds = 15 seconds
            Difficulty.MEDIUM: {"count": 4, "duration": 20},   # 4 sounds × 5 seconds = 20 seconds
            Difficulty.HARD: {"count": 5, "duration": 25}      # 5 sounds × 5 seconds = 25 seconds
        }
        
        config = difficulty_config[difficulty]
        sound_count = config["count"]
        total_duration = config["duration"]
        
        # Randomly select sounds
        selected_sounds = random.sample(self.AVAILABLE_SOUNDS, sound_count)
        
        # Each sound plays for 5 seconds
        sound_duration = 5
        
        # Generate correct order (0-based index)
        correct_order = list(range(sound_count))
        
        sequence = SoundSequence(
            difficulty=difficulty,
            sounds=selected_sounds,
            correct_order=correct_order,
            duration=total_duration
        )
        
        self.current_sequence = sequence
        return sequence
    
    def check_answer(self, user_answer: List[int]) -> Dict:
        """Validate user's answer"""
        if not self.current_sequence:
            return {"correct": False, "error": "No active sequence"}
        
        correct_order = self.current_sequence.correct_order
        is_correct = user_answer == correct_order
        
        # Calculate score (correct count / total count * 100)
        correct_count = sum(1 for i, j in zip(user_answer, correct_order) if i == j)
        score = int((correct_count / len(correct_order)) * 100)
        
        # Save game record
        game_record = {
            "timestamp": time.time(),
            "difficulty": self.current_sequence.difficulty.value,
            "sounds": self.current_sequence.sounds,
            "correct_order": correct_order,
            "user_answer": user_answer,
            "is_correct": is_correct,
            "score": score,
            "correct_count": correct_count,
            "total_count": len(correct_order)
        }
        
        self.game_history.append(game_record)
        
        return {
            "correct": is_correct,
            "score": score,
            "correct_count": correct_count,
            "total_count": len(correct_order),
            "correct_order": correct_order,
            "user_answer": user_answer,
            "feedback": self._generate_feedback(is_correct, correct_order, user_answer)
        }
    
    def _generate_feedback(self, is_correct: bool, correct_order: List[int], user_answer: List[int]) -> str:
        """Generate feedback message"""
        if is_correct:
            return "Correct! 🎉"
        
        # Show correct answer for wrong responses
        sound_names = {
            "bird_chirp": "Bird chirping",
            "car_horn": "Car horn", 
            "bell_ring": "Bell ringing",
            "applause": "Applause",
            "water_drop": "Water drop",
            "dog_bark": "Dog barking",
            "footsteps": "Footsteps",
            "door_knock": "Door knocking",
            "clock_tick": "Clock ticking",
            "rain_drop": "Rain drop"
        }
        
        correct_sounds = [self.current_sequence.sounds[i] for i in correct_order]
        correct_names = [sound_names.get(sound, sound) for sound in correct_sounds]
        
        return f"Incorrect. Correct answer: {' → '.join(correct_names)}"
    
    def get_game_statistics(self) -> Dict:
        """Get game statistics"""
        if not self.game_history:
            return {"total_games": 0, "average_score": 0, "best_score": 0}
        
        total_games = len(self.game_history)
        total_score = sum(game["score"] for game in self.game_history)
        average_score = total_score / total_games
        best_score = max(game["score"] for game in self.game_history)
        
        # Statistics by difficulty
        difficulty_stats = {}
        for difficulty in Difficulty:
            difficulty_games = [game for game in self.game_history if game["difficulty"] == difficulty.value]
            if difficulty_games:
                diff_total_score = sum(game["score"] for game in difficulty_games)
                diff_avg_score = diff_total_score / len(difficulty_games)
                difficulty_stats[difficulty.value] = {
                    "games_played": len(difficulty_games),
                    "average_score": round(diff_avg_score, 2),
                    "best_score": max(game["score"] for game in difficulty_games)
                }
        
        return {
            "total_games": total_games,
            "average_score": round(average_score, 2),
            "best_score": best_score,
            "difficulty_stats": difficulty_stats
        }
    
    def reset_game(self):
        """Reset game state"""
        self.current_sequence = None
        self.game_history = []
    
    def get_sound_info(self) -> List[Dict]:
        """Get available sound information"""
        sound_info = {
            "bird_chirp": {"name": "Bird chirping", "emoji": "🐦", "duration": 5},
            "car_horn": {"name": "Car horn", "emoji": "🚗", "duration": 5},
            "bell_ring": {"name": "Bell ringing", "emoji": "🔔", "duration": 5},
            "applause": {"name": "Applause", "emoji": "👏", "duration": 5},
            "water_drop": {"name": "Water drop", "emoji": "💧", "duration": 5},
            "dog_bark": {"name": "Dog barking", "emoji": "🐕", "duration": 5},
            "footsteps": {"name": "Footsteps", "emoji": "👣", "duration": 5},
            "door_knock": {"name": "Door knocking", "emoji": "🚪", "duration": 5},
            "clock_tick": {"name": "Clock ticking", "emoji": "⏰", "duration": 5},
            "rain_drop": {"name": "Rain drop", "emoji": "🌧️", "duration": 5}
        }
        
        return [
            {
                "id": sound_id,
                "name": info["name"],
                "emoji": info["emoji"],
                "duration": info["duration"]
            }
            for sound_id, info in sound_info.items()
        ]
    
    def get_sequence_audio_urls(self) -> List[Dict]:
        """Get audio URLs for current sequence sounds"""
        if not self.current_sequence:
            return []
        
        audio_urls = []
        for i, sound_id in enumerate(self.current_sequence.sounds):
            audio_urls.append({
                "order": i,
                "sound_id": sound_id,
                "audio_url": f"/api/sounds/{sound_id}",
                "duration": 5
            })
        
        return audio_urls

# Create game instance
game_instance = SpeedListeningGame()
