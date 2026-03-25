"""
RL (Reinforcement Learning) Service
Reinforcement learning service for game recommendations
"""
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple
import numpy as np
import json

from firebase.initialize import firestore_db
from .state_calculator import StateCalculator
from .bandit_agent import BanditAgent


class RLService:
    """Reinforcement learning based game recommendation service"""
    
    def __init__(self):
        self.state_calculator = StateCalculator()
        self.bandit_agent = BanditAgent()
        self.available_games = [
            "number_logic", 
            "speed_listening",
            "number_sprint",
            "thai_game",
            "color_shape_match",
            "shape_match",
            "memory_reflection",
            "connect_the_memories",
            "word_search",
            "single_digit_blitz",
            "memory_math"
        ]
        
        # Load saved parameters on initialization
        self._load_agent_parameters()
    
    def create_session(self, uid: str) -> str:
        """Create new game session"""
        session_data = {
            "uid": uid,
            "startedAt": datetime.now(timezone.utc),
            "endedAt": None,
            "timeOfDay": self._get_time_of_day(),
            "gamesPlayedInSession": 0
        }
        
        session_ref = firestore_db.collection("sessions").document()
        session_ref.set(session_data)
        return session_ref.id
    
    def end_session(self, session_id: str) -> None:
        """End game session"""
        session_ref = firestore_db.collection("sessions").document(session_id)
        session_ref.update({
            "endedAt": datetime.now(timezone.utc)
        })
    
    def log_gameplay(self, uid: str, session_id: str, game_type: str, 
                    score: float, reaction_time_avg: float, completed: bool,
                    duration_sec: int, skipped: bool = False, 
                    terminated_early: bool = False) -> str:
        """Save game play log"""
        gameplay_data = {
            "uid": uid,
            "sessionId": session_id,
            "gameType": game_type,
            "score": score,
            "reactionTimeAvg": reaction_time_avg,
            "completed": completed,
            "durationSec": duration_sec,
            "skipped": skipped,
            "terminatedEarly": terminated_early,
            "timestamp": datetime.now(timezone.utc)
        }
        
        gameplay_ref = firestore_db.collection("gameplays").document()
        gameplay_ref.set(gameplay_data)
        
        # Update normalization parameters using EMA
        self.state_calculator.update_normalization_params(gameplay_data)
        
        # Update game play count in session (simple method)
        try:
            session_ref = firestore_db.collection("sessions").document(session_id)
            session_doc = session_ref.get()
            if session_doc.exists:
                current_count = session_doc.to_dict().get("gamesPlayedInSession", 0)
                session_ref.update({
                    "gamesPlayedInSession": current_count + 1
                })
        except Exception as e:
            print(f"Warning: Could not update session count: {e}")
            # Session count update failure does not affect game play log saving
        
        return gameplay_ref.id
    
    def get_recommendation(self, uid: str, session_id: str) -> Dict:
        """Generate game recommendation"""
        try:
            # Calculate current state vector
            state = self.state_calculator.calculate_state(uid, session_id)
            
            # Get game recommendation from bandit agent
            recommended_game, policy = self.bandit_agent.recommend(state)
            
            # Create RL event log
            event_data = {
                "uid": uid,
                "sessionId": session_id,
                "timestep": self._get_current_timestep(uid, session_id),
                "state": state,
                "action": {
                    "recommendedGameType": recommended_game,
                    "policy": policy
                },
                "reward": None,  # Updated later from feedback
                "accepted": None,  # Updated later from feedback
                "nextState": None,  # Updated later from feedback
                "preprocess_version": self.state_calculator.preprocess_version,
                "timestamp": datetime.now(timezone.utc)
            }
            
            event_ref = firestore_db.collection("rl_events").document()
            event_ref.set(event_data)
            
            return {
                "recommended": recommended_game,
                "eventId": event_ref.id,
                "confidence": policy.get("confidence", 0.5)
            }
            
        except Exception as e:
            # Random recommendation on error
            import random
            recommended_game = random.choice(self.available_games)
            return {
                "recommended": recommended_game,
                "eventId": None,
                "confidence": 0.1
            }
    
    def submit_feedback(self, event_id: str, accepted: bool, 
                       terminated_early: bool = False, 
                       curr_score: float = None, 
                       prev_score: float = None,
                       game_type: str = None) -> Dict:
        """Submit feedback and calculate reward - with idempotency guarantee"""
        try:
            # Query RL event
            event_ref = firestore_db.collection("rl_events").document(event_id)
            event_doc = event_ref.get()
            
            if not event_doc.exists:
                raise ValueError("Event not found")
            
            event_data = event_doc.to_dict()
            
            # 1) Check if already applied (idempotency guarantee)
            if event_data.get("feedbackApplied", False):
                return {
                    "reward": event_data.get("reward", 0), 
                    "success": True,
                    "message": "Feedback already applied"
                }
            
            # Calculate reward
            reward = self._calculate_reward(
                accepted, terminated_early, curr_score, prev_score
            )
            
            # Calculate next state (after game completion)
            next_state = None
            if accepted and game_type:
                next_state = self.state_calculator.calculate_state(
                    event_data["uid"], event_data["sessionId"]
                )
            
            # 2) Update event with flag/state simultaneously (using transaction)
            @firestore_db.transactional
            def update_event_and_agent(transaction):
                # Update event
                event_ref.update({
                    "reward": reward,
                    "accepted": accepted,
                    "nextState": next_state,
                    "feedbackTimestamp": datetime.now(timezone.utc),
                    "feedbackApplied": True,
                    "status": "feedback_applied"
                }, transaction=transaction)
                
                # Update bandit agent (in memory only)
                self.bandit_agent.update(event_data["state"], 
                                       event_data["action"], 
                                       reward)
            
            # Execute transaction
            update_event_and_agent()
            
            # Save updated parameters to Firestore
            self._save_agent_parameters()
            
            return {
                "reward": reward,
                "success": True
            }
            
        except Exception as e:
            return {
                "reward": 0,
                "success": False,
                "error": str(e)
            }
    
    def _calculate_reward(self, accepted: bool, terminated_early: bool,
                         curr_score: float = None, prev_score: float = None) -> float:
        """Calculate reward function"""
        reward = 0.0
        
        if accepted:
            reward += 1.0  # Start playing recommended game
            
            if not terminated_early:
                reward += 1.0  # No early termination
            
            # Score improvement bonus
            if curr_score is not None and prev_score is not None:
                if prev_score != 0:
                    normalized_improvement = (curr_score - prev_score) / abs(prev_score)
                    improvement_bonus = 0.5 * np.clip(normalized_improvement, -0.2, 0.2)
                    reward += improvement_bonus
        else:
            reward = -1.0  # Reject recommendation/immediate termination
        
        return reward
    
    def _get_time_of_day(self) -> str:
        """Return current time of day"""
        hour = datetime.now().hour
        if 6 <= hour < 12:
            return "morning"
        elif 12 <= hour < 18:
            return "afternoon"
        elif 18 <= hour < 22:
            return "evening"
        else:
            return "night"
    
    def _get_current_timestep(self, uid: str, session_id: str) -> int:
        """Return current timestep of session"""
        events = firestore_db.collection("rl_events")\
            .where(filter=firestore_db.FieldFilter("uid", "==", uid))\
            .where(filter=firestore_db.FieldFilter("sessionId", "==", session_id))\
            .order_by("timestamp")\
            .get()
        
        return len(events)
    
    def _save_agent_parameters(self) -> None:
        """Save agent parameters to Firestore for persistence"""
        try:
            for game in self.available_games:
                # Prepare parameters for this game
                params = {
                    "beta_params": self.bandit_agent.beta_params[game],
                    "linucb": {
                        "A": self.bandit_agent.linucb[game]["A"].tolist() if self.bandit_agent.linucb[game]["A"] is not None else None,
                        "A_inv": self.bandit_agent.linucb[game]["A_inv"].tolist() if self.bandit_agent.linucb[game]["A_inv"] is not None else None,
                        "b": self.bandit_agent.linucb[game]["b"].tolist() if self.bandit_agent.linucb[game]["b"] is not None else None
                    },
                    "last_updated": datetime.now(timezone.utc)
                }
                
                # Save to Firestore
                doc_ref = firestore_db.collection("rl_params").document(game)
                doc_ref.set(params)
                
        except Exception as e:
            print(f"Warning: Could not save agent parameters: {e}")
    
    def _load_agent_parameters(self) -> None:
        """Load agent parameters from Firestore"""
        try:
            for game in self.available_games:
                doc_ref = firestore_db.collection("rl_params").document(game)
                doc = doc_ref.get()
                
                if doc.exists:
                    data = doc.to_dict()
                    
                    # Load beta parameters
                    if "beta_params" in data:
                        self.bandit_agent.beta_params[game] = data["beta_params"]
                    
                    # Load LinUCB parameters
                    if "linucb" in data and data["linucb"]["A"] is not None:
                        self.bandit_agent.linucb[game]["A"] = np.array(data["linucb"]["A"])
                        self.bandit_agent.linucb[game]["A_inv"] = np.array(data["linucb"]["A_inv"])
                        self.bandit_agent.linucb[game]["b"] = np.array(data["linucb"]["b"])
                        
        except Exception as e:
            print(f"Warning: Could not load agent parameters: {e}")
            # Continue with default parameters
