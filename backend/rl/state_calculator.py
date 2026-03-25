from datetime import datetime, timezone
from typing import Dict, List, Optional
import numpy as np
import math

from firebase.initialize import firestore_db


class StateCalculator:
    """State Vector Calculator"""
    
    def __init__(self):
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
        self.preprocess_version = "v1.1"  # Updated for dynamic normalization
        
        # Load normalization parameters from Firestore
        self.normalization_params = self._load_normalization_params()
        
        # EMA parameters for dynamic updates
        self.ema_alpha = 0.01  # Learning rate for EMA updates
        
        # 저장 타이밍 관리
        self.last_save_time = None
        self.save_interval_seconds = 300  # 5분마다 저장 (시간 기반)
        self.save_interval_count = 100  # 또는 100회 업데이트마다 저장 (카운트 기반)
    
    def calculate_state(self, uid: str, session_id: str) -> Dict:
        """사용자의 현재 상태 벡터 계산"""
        try:
            # Recent Gameplay Data Inquiry
            recent_gameplays = self._get_recent_gameplays(uid, session_id, limit=5)
            
            # Inquire session information
            session_data = self._get_session_data(session_id)
            
            # Calculate state vector components
            state = {
                "last_game_type": self._encode_last_game_type(recent_gameplays),
                "game_score_recent": self._calculate_recent_score(recent_gameplays),
                "avg_reaction_time": self._calculate_avg_reaction_time(recent_gameplays),
                "games_played_in_session": self._calculate_games_in_session(session_data),
                "estimated_fatigue": self._calculate_fatigue(recent_gameplays),
                "time_of_day": self._encode_time_of_day(session_data),
                "time_on_task": self._calculate_time_on_task(session_data),
                "completion_rate": self._calculate_completion_rate(recent_gameplays),
                "consecutive_skips": self._calculate_consecutive_skips(recent_gameplays),
                "preprocess_version": self.preprocess_version
            }
            
            return state
            
        except Exception as e:
            # Returns default status in case of error
            return self._get_default_state()
    
    def _get_recent_gameplays(self, uid: str, session_id: str, limit: int = 5) -> List[Dict]:
        """Recent Gameplay Data Inquiry"""
        gameplays = firestore_db.collection("gameplays")\
            .where(filter=firestore_db.FieldFilter("uid", "==", uid))\
            .where(filter=firestore_db.FieldFilter("sessionId", "==", session_id))\
            .order_by("timestamp", direction=firestore_db.Query.DESCENDING)\
            .limit(limit)\
            .get()
        
        return [doc.to_dict() for doc in gameplays]
    
    def _get_session_data(self, session_id: str) -> Dict:

        session_doc = firestore_db.collection("sessions").document(session_id).get()
        return session_doc.to_dict() if session_doc.exists else {}
    
    def _encode_last_game_type(self, gameplays: List[Dict]) -> List[float]:
        """last game type one-hot encoding"""
        one_hot = [0.0] * len(self.available_games)
        
        if gameplays:
            last_game = gameplays[0].get("gameType", "")
            if last_game in self.available_games:
                idx = self.available_games.index(last_game)
                one_hot[idx] = 1.0
        
        return one_hot
    
    def _calculate_recent_score(self, gameplays: List[Dict]) -> float:
        """z-score normalization"""
        if not gameplays:
            return 0.0
        
        recent_scores = [gp.get("score", 0) for gp in gameplays[:3] if gp.get("score") is not None]
        
        if not recent_scores:
            return 0.0
        
        avg_score = np.mean(recent_scores)
        
        mean = self.normalization_params["score_z_score"]["mean"]
        std = self.normalization_params["score_z_score"]["std"]
        
        return (avg_score - mean) / std if std > 0 else 0.0
    
    def _calculate_avg_reaction_time(self, gameplays: List[Dict]) -> float:
        if not gameplays:
            return 0.0
        
        recent_rt = [gp.get("reactionTimeAvg", 0) for gp in gameplays[:3] 
                    if gp.get("reactionTimeAvg") is not None]
        
        if not recent_rt:
            return 0.0
        
        avg_rt = np.mean(recent_rt)
        
        # MinMax 정규화
        min_rt = self.normalization_params["reaction_time"]["min"]
        max_rt = self.normalization_params["reaction_time"]["max"]
        
        return (avg_rt - min_rt) / (max_rt - min_rt) if max_rt > min_rt else 0.0
    
    def _calculate_games_in_session(self, session_data: Dict) -> float:
        """Number of games in session (0-1 normalization)"""
        games_played = session_data.get("gamesPlayedInSession", 0)
        
        return min(games_played / 20.0, 1.0)
    
    def _calculate_fatigue(self, gameplays: List[Dict]) -> float:
        """Estimated fatigue calculation"""
        if not gameplays:
            return 0.0
        
        # Average reaction time normalization
        avg_rt = self._calculate_avg_reaction_time(gameplays)
        
        # Completion rate calculation
        completed_games = [gp for gp in gameplays if gp.get("completed", False)]
        completion_rate = len(completed_games) / len(gameplays) if gameplays else 0.0
        
        # Fatigue = (normalized reaction time + (1 - completion rate)) / 2
        fatigue = (avg_rt + (1 - completion_rate)) / 2.0
        
        return np.clip(fatigue, 0.0, 1.0)
    
    def _encode_time_of_day(self, session_data: Dict) -> List[float]:
        """Time of day to sin/cos 2D embedding"""
        time_of_day = session_data.get("timeOfDay", "morning")
        
        # Convert time of day to number
        time_mapping = {
            "morning": 0,    # 6-12
            "afternoon": 1,  # 12-18
            "evening": 2,    # 18-22
            "night": 3       # 22-6
        }
        
        time_value = time_mapping.get(time_of_day, 0)
        
        # 24-hour cycle sin/cos encoding
        hour_angle = (time_value * 6) * (2 * math.pi / 24)  # 6시간 간격
        
        return [math.sin(hour_angle), math.cos(hour_angle)]
    
    def _calculate_time_on_task(self, session_data: Dict) -> float:
        """Average time on task in session (normalization)"""
        if not session_data:
            return 0.0
        
        started_at = session_data.get("startedAt")
        if not started_at:
            return 0.0
        
        # Convert session start time to datetime object
        if isinstance(started_at, str):
            started_at = datetime.fromisoformat(started_at.replace('Z', '+00:00'))
        
        # Calculate difference between current time and session start time (in minutes)
        now = datetime.now(timezone.utc)
        duration_minutes = (now - started_at).total_seconds() / 60
        
        # Normalize to maximum 60 minutes
        return min(duration_minutes / 60.0, 1.0)
    
    def _calculate_completion_rate(self, gameplays: List[Dict]) -> float:
        """Completion rate of recent 5 games"""
        if not gameplays:
            return 0.0
        
        recent_games = gameplays[:5]
        completed_games = [gp for gp in recent_games if gp.get("completed", False)]
        
        return len(completed_games) / len(recent_games)
    
    def _calculate_consecutive_skips(self, gameplays: List[Dict]) -> float:
        """Number of consecutive skips in recent games (normalization)"""
        if not gameplays:
            return 0.0
        
        consecutive_skips = 0
        for gp in gameplays:
            if gp.get("skipped", False):
                consecutive_skips += 1
            else:
                break
        
        max_skips = self.normalization_params["consecutive_skips"]["max"]
        return min(consecutive_skips / max_skips, 1.0)
    
    def _get_default_state(self) -> Dict:
        """Default state vector (in case of error)"""
        return {
            "last_game_type": [0.0] * len(self.available_games),
            "game_score_recent": 0.0,
            "avg_reaction_time": 0.5,
            "games_played_in_session": 0.0,
            "estimated_fatigue": 0.0,
            "time_of_day": [0.0, 1.0],  # Default: morning
            "time_on_task": 0.0,
            "completion_rate": 1.0,
            "consecutive_skips": 0.0,
            "preprocess_version": self.preprocess_version
        }
    
    def _load_normalization_params(self) -> Dict:
        """Load normalization parameters from Firestore"""
        try:
            doc_ref = firestore_db.collection("rl_config").document("normalization_params")
            doc = doc_ref.get()
            
            if doc.exists:
                return doc.to_dict()
            else:
                # Default parameters if not found
                return {
                    "reaction_time": {"min": 200, "max": 3000, "count": 0},
                    "score_z_score": {"mean": 0.5, "std": 0.2, "count": 0},
                    "completion_rate": {"min": 0, "max": 1, "count": 0},
                    "consecutive_skips": {"max": 5, "count": 0}
                }
        except Exception as e:
            print(f"Warning: Could not load normalization params: {e}")
            return {
                "reaction_time": {"min": 200, "max": 3000, "count": 0},
                "score_z_score": {"mean": 0.5, "std": 0.2, "count": 0},
                "completion_rate": {"min": 0, "max": 1, "count": 0},
                "consecutive_skips": {"max": 5, "count": 0}
            }
    
    def _save_normalization_params(self) -> None:
        """Save normalization parameters to Firestore"""
        try:
            doc_ref = firestore_db.collection("rl_config").document("normalization_params")
            doc_ref.set({
                **self.normalization_params,
                "last_updated": datetime.now(timezone.utc),
                "preprocess_version": self.preprocess_version
            })
        except Exception as e:
            print(f"Warning: Could not save normalization params: {e}")
    
    def update_normalization_params(self, gameplay_data: Dict) -> None:
        """Update normalization parameters using EMA"""
        try:
            # Update reaction time statistics
            if "reactionTimeAvg" in gameplay_data:
                rt = gameplay_data["reactionTimeAvg"]
                if rt > 0:
                    self._update_ema_stat("reaction_time", "min", rt, "min")
                    self._update_ema_stat("reaction_time", "max", rt, "max")
                    self._increment_count("reaction_time")
            
            # Update score statistics
            if "score" in gameplay_data:
                score = gameplay_data["score"]
                if 0 <= score <= 1:
                    self._update_ema_stat("score_z_score", "mean", score, "mean")
                    # Update std using online variance formula
                    self._update_online_variance("score_z_score", score)
                    self._increment_count("score_z_score")
            
            # Update completion rate statistics
            if "completed" in gameplay_data:
                completed = 1.0 if gameplay_data["completed"] else 0.0
                self._update_ema_stat("completion_rate", "mean", completed, "mean")
                self._increment_count("completion_rate")
            
            # Update consecutive skips statistics
            if "skipped" in gameplay_data and gameplay_data["skipped"]:
                self._update_ema_stat("consecutive_skips", "max", 1, "max")
                self._increment_count("consecutive_skips")
            
            # Save updated parameters periodically (시간 기반 또는 카운트 기반)
            if self._should_save_params():
                self._save_normalization_params()
                self.last_save_time = datetime.now(timezone.utc)
                
        except Exception as e:
            print(f"Warning: Could not update normalization params: {e}")
    
    def _update_ema_stat(self, param_type: str, stat_name: str, new_value: float, operation: str) -> None:
        """Update EMA statistics"""
        if operation == "mean":
            old_mean = self.normalization_params[param_type][stat_name]
            new_mean = (1 - self.ema_alpha) * old_mean + self.ema_alpha * new_value
            self.normalization_params[param_type][stat_name] = new_mean
        elif operation == "min":
            old_min = self.normalization_params[param_type][stat_name]
            self.normalization_params[param_type][stat_name] = min(old_min, new_value)
        elif operation == "max":
            old_max = self.normalization_params[param_type][stat_name]
            self.normalization_params[param_type][stat_name] = max(old_max, new_value)
    
    def _update_online_variance(self, param_type: str, new_value: float) -> None:
        """Update variance using online algorithm"""
        params = self.normalization_params[param_type]
        count = params["count"]
        
        if count > 1:
            old_mean = params["mean"]
            old_std = params["std"]
            
            # Online variance update
            new_mean = (1 - self.ema_alpha) * old_mean + self.ema_alpha * new_value
            delta = new_value - old_mean
            delta2 = new_value - new_mean
            
            # Update variance
            new_var = (1 - self.ema_alpha) * (old_std ** 2) + self.ema_alpha * (delta * delta2)
            params["std"] = max(0.01, np.sqrt(new_var))  # Prevent std from becoming too small
            params["mean"] = new_mean
    
    def _increment_count(self, param_type: str) -> None:
        """Increment update count for parameter type"""
        self.normalization_params[param_type]["count"] += 1
    
    def _should_save_params(self) -> bool:
        """Check if parameters should be saved (시간 기반 또는 카운트 기반)"""
        total_count = sum(params["count"] for params in self.normalization_params.values())
        
        # 카운트 기반 체크
        count_based = total_count > 0 and total_count % self.save_interval_count == 0
        
        # 시간 기반 체크
        time_based = False
        if self.last_save_time is None:
            # 첫 저장 시 시간 기록
            self.last_save_time = datetime.now(timezone.utc)
        else:
            elapsed = (datetime.now(timezone.utc) - self.last_save_time).total_seconds()
            time_based = elapsed >= self.save_interval_seconds
        
        # OR 조건: 카운트 또는 시간 중 하나라도 만족하면 저장
        return count_based or time_based
