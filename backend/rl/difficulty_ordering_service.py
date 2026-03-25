"""
Difficulty Ordering Service
Service for reordering difficulty levels per user
"""
from datetime import datetime, timezone
from typing import Dict, List, Optional
import json

from firebase.initialize import firestore_db
from .difficulty_ordering_agent import DifficultyOrderingAgent


def normalize_difficulty(raw_difficulty: str, game: str) -> str:
    """
    Normalize difficulty level to 3 levels for number_logic game
    - very_easy + easy → easy
    - medium → medium
    - hard + very_hard → hard
    
    For other games, return as-is.
    """
    if game == "number_logic":
        if raw_difficulty in ['very_easy', 'easy']:
            return 'easy'
        elif raw_difficulty == 'medium':
            return 'medium'
        elif raw_difficulty in ['hard', 'very_hard']:
            return 'hard'
        else:
            return 'easy'  # Default
    else:
        # For other games, return as-is
        return raw_difficulty


class DifficultyOrderingService:
    """Service for reordering difficulty levels per user"""
    
    def __init__(self):
        self.agent = DifficultyOrderingAgent()
        self._load_parameters()
    
    def update_user_performance(self, user_id: str, game: str, level: str, 
                               accuracy: float, reaction_time_ms: float, 
                               completed: bool) -> Dict:
        """
        Update user performance
        
        Args:
            user_id: User ID
            game: Game type
            level: Difficulty level
            accuracy: Accuracy (0~1)
            reaction_time_ms: Average reaction time (ms)
            completed: Completion status
            
        Returns:
            result: Update result
        """
        try:
            # Normalize difficulty for number_logic game (5-level → 3-level)
            normalized_level = normalize_difficulty(level, game)
            
            # Validate game/level (use normalized level)
            if game not in self.agent.game_difficulties:
                return {"success": False, "error": f"unknown game: {game}"}
            if normalized_level not in self.agent.game_difficulties[game]:
                return {"success": False, "error": f"unknown level: {normalized_level} (normalized from {level})"}
            
            # Use normalized level for all operations
            level = normalized_level

            # Load user parameters from Firestore if not in memory
            if user_id not in self.agent.beta_params:
                self._load_user_parameters(user_id)
            
            # Ensure params exist even for pre-existing users (deep backfill)
            self.agent._ensure_user_params(user_id)

            # Update agent
            self.agent.update_user_performance(
                user_id, game, level, accuracy, reaction_time_ms, completed
            )
            
            # Save to Firestore
            self._save_user_parameters(user_id)
            
            return {
                "success": True,
                "message": "Performance updated successfully"
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def get_difficulty_ordering(self, user_id: str, game: str) -> Dict:
        """
        Return game difficulty ordering per user
        
        Args:
            user_id: User ID
            game: Game type
            
        Returns:
            result: Difficulty ordering and confidence information
        """
        try:
            # Load user parameters from Firestore if not in memory
            if user_id not in self.agent.beta_params:
                self._load_user_parameters(user_id)
            
            # Get difficulty ordering
            ordered_levels = self.agent.get_difficulty_ordering(user_id, game)
            
            # Calculate confidence for each difficulty level
            level_confidences = {}
            for level in ordered_levels:
                level_confidences[level] = self.agent.get_difficulty_confidence(
                    user_id, game, level
                )
            
            return {
                "success": True,
                "game": game,
                "ordered_levels": ordered_levels,
                "level_confidences": level_confidences,
                "user_id": user_id
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def get_all_games_ordering(self, user_id: str) -> Dict:
        """
        Return difficulty ordering for all user's games
        
        Args:
            user_id: User ID
            
        Returns:
            result: Difficulty ordering for all games
        """
        try:
            all_orderings = {}
            
            for game in self.agent.game_difficulties.keys():
                ordering_result = self.get_difficulty_ordering(user_id, game)
                if ordering_result["success"]:
                    all_orderings[game] = {
                        "ordered_levels": ordering_result["ordered_levels"],
                        "level_confidences": ordering_result["level_confidences"]
                    }
            
            return {
                "success": True,
                "user_id": user_id,
                "game_orderings": all_orderings
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def get_user_statistics(self, user_id: str) -> Dict:
        """
        Return user statistics
        
        Args:
            user_id: User ID
            
        Returns:
            result: User statistics information
        """
        try:
            stats = self.agent.get_user_statistics(user_id)
            return {
                "success": True,
                "statistics": stats
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def apply_time_decay(self, user_id: str) -> Dict:
        """
        Apply time decay
        
        Args:
            user_id: User ID
            
        Returns:
            result: Time decay application result
        """
        try:
            self.agent.apply_time_decay(user_id)
            self._save_user_parameters(user_id)
            
            return {
                "success": True,
                "message": "Time decay applied successfully"
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    def _save_user_parameters(self, user_id: str) -> None:
        """Save user parameters to Firestore"""
        try:
            if user_id not in self.agent.beta_params:
                return
            
            # Prepare user parameters
            user_params = {}
            for game, game_data in self.agent.beta_params[user_id].items():
                user_params[game] = {}
                for level, level_data in game_data.items():
                    user_params[game][level] = {
                        "alpha": level_data["alpha"],
                        "beta": level_data["beta"],
                        "last_updated": level_data["last_updated"].isoformat()
                    }
            
            # Save to Firestore
            doc_ref = firestore_db.collection("difficulty_ordering_params").document(user_id)
            doc_ref.set({
                "parameters": user_params,
                "last_updated": datetime.now(timezone.utc).isoformat()
            })
            
        except Exception as e:
            print(f"Warning: Could not save user parameters: {e}")
    
    def _load_parameters(self) -> None:
        """Load parameters from Firestore"""
        try:
            # Load all user parameters
            docs = firestore_db.collection("difficulty_ordering_params").stream()
            
            for doc in docs:
                user_id = doc.id
                data = doc.to_dict()
                
                if "parameters" in data:
                    # Restore user parameters
                    self.agent.beta_params[user_id] = {}
                    for game, game_data in data["parameters"].items():
                        self.agent.beta_params[user_id][game] = {}
                        for level, level_data in game_data.items():
                            self.agent.beta_params[user_id][game][level] = {
                                "alpha": level_data["alpha"],
                                "beta": level_data["beta"],
                                "last_updated": datetime.fromisoformat(level_data["last_updated"])
                            }
            
        except Exception as e:
            print(f"Warning: Could not load parameters: {e}")
    
    def _load_user_parameters(self, user_id: str) -> None:
        """Load specific user parameters from Firestore"""
        try:
            doc_ref = firestore_db.collection("difficulty_ordering_params").document(user_id)
            doc = doc_ref.get()
            
            if doc.exists:
                data = doc.to_dict()
                if "parameters" in data:
                    # Restore user parameters
                    self.agent.beta_params[user_id] = {}
                    for game, game_data in data["parameters"].items():
                        self.agent.beta_params[user_id][game] = {}
                        for level, level_data in game_data.items():
                            self.agent.beta_params[user_id][game][level] = {
                                "alpha": level_data["alpha"],
                                "beta": level_data["beta"],
                                "last_updated": datetime.fromisoformat(level_data["last_updated"])
                            }
                    print(f"✅ Loaded user parameters from Firestore for {user_id} ({len(data['parameters'])} games)")
                else:
                    print(f"⚠️ No parameters found in Firestore document for {user_id}")
            else:
                print(f"ℹ️ No Firestore document found for {user_id}, will use default parameters")
            
        except Exception as e:
            print(f"Warning: Could not load user parameters for {user_id}: {e}")
    
    def get_available_games(self) -> List[str]:
        """Return available games list"""
        return list(self.agent.game_difficulties.keys())
    
    def get_game_difficulties(self, game: str) -> List[str]:
        """Return difficulty levels for specific game"""
        return self.agent.game_difficulties.get(game, [])
    
    def calculate_reward(self, game: str, level: str, accuracy: float, 
                        reaction_time_ms: float, completed: bool, 
                        user_id: Optional[str] = None) -> Dict:
        """개선된 보상 계산"""
        return self.agent.calculate_reward(game, level, accuracy, reaction_time_ms, completed, user_id)
    
    @property
    def reward_calculator(self):
        """보상 계산기 접근자"""
        return self.agent.reward_calculator
    
    def get_difficulty_ordering_with_confidence(self, user_id: str, game: str, N: int = 500) -> List[Dict]:
        """신뢰도가 포함된 난이도 순서 반환"""
        # Load user parameters from Firestore if not in memory
        if user_id not in self.agent.beta_params:
            self._load_user_parameters(user_id)
        
        return self.agent.get_difficulty_ordering_with_confidence(user_id, game, N)