import numpy as np
from typing import Dict, Optional, Tuple
from collections import defaultdict, deque
import statistics


class RewardCalculator:

    
    def __init__(self):
        # Default Accuracy Interval
        self.accuracy_bounds = {
            "speed_processing": {"L": 0.65, "U": 0.90},
            "number_logic": {"L": 0.70, "U": 0.95},
            "color_shape_match": {"L": 0.65, "U": 0.90},
            "shape_match": {"L": 0.65, "U": 0.90},
            "default": {"L": 0.65, "U": 0.90}
        }
        
        # 기본 반응시간 목표 (게임/난이도별)
        self.default_target_times = {
            "speed_processing": {
                "very_easy": 1800, "easy": 1500, "medium": 1200, 
                "hard": 900, "very_hard": 750
            },
            "number_logic": {
                "easy": 2500, "medium": 2000, "hard": 1500  # 3단계로 변경 (very_easy → easy, very_hard → hard)
            },
            "color_shape_match": {
                "easy": 2000, "medium": 1500, "hard": 1200 
            },
            "shape_match": {
                "easy": 2000, "medium": 1500, "hard": 1200 
            }
        }
        
        # Dynamic thresholds storage (EMA update)
        # Separate by user to prevent outlier of A user from affecting B user's standards
        self.user_dynamic_accuracy_bounds = defaultdict(lambda: defaultdict(lambda: {"L": 0.65, "U": 0.90}))
        self.user_dynamic_target_times = defaultdict(lambda: defaultdict(lambda: defaultdict(lambda: 1500)))
        
        # Global thresholds (average of all users, used when mixed)
        self.global_dynamic_accuracy_bounds = defaultdict(lambda: {"L": 0.65, "U": 0.90})
        self.global_dynamic_target_times = defaultdict(lambda: defaultdict(lambda: 1500))
        
        # Performance data storage (for dynamic update)
        self.performance_history = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
        
        # Reward weights
        self.reward_weights = {
            "accuracy": 0.6,
            "reaction_time": 0.3, 
            "engagement": 0.1
        }
        
        # Early termination penalty weights (when not completed)
        self.early_termination_weights = {
            "accuracy": 0.3,
            "reaction_time": 0.2,
            "engagement": 0.0  # 미완료 시 참여도는 0
        }
        
        # Extreme value mitigation settings
        self.winsorize_percentile = 0.05 
        
        # EMA 업데이트 계수
        self.ema_alpha = 0.1
        
        # Minimum data points (before dynamic update)
        self.min_data_points = 10
        
        # Dynamic thresholds initialization
        self._initialize_dynamic_thresholds()
    
    def _initialize_dynamic_thresholds(self):
        """Dynamic thresholds initialization"""
        # Global thresholds initialization (user-specific thresholds are created dynamically if needed)
        # Accuracy thresholds initialization
        for game, bounds in self.accuracy_bounds.items():
            if game != "default":
                # Initialize based on actual difficulty levels of each game
                if game in self.default_target_times:
                    for level in self.default_target_times[game].keys():
                        key = f"{game}_{level}"
                        self.global_dynamic_accuracy_bounds[key] = bounds.copy()
                else:
                    # Initialize with default levels
                    for level in ["easy", "medium", "hard"]:
                        key = f"{game}_{level}"
                        self.global_dynamic_accuracy_bounds[key] = bounds.copy()
        
        # Reaction time thresholds initialization
        for game, levels in self.default_target_times.items():
            for level, target_time in levels.items():
                self.global_dynamic_target_times[game][level] = target_time
        
        # Debug print
        print(f"Initialized global dynamic thresholds:")
        print(f"  Accuracy bounds: {dict(self.global_dynamic_accuracy_bounds)}")
        print(f"  Target times: {dict(self.global_dynamic_target_times)}")
    
    def calculate_reward(self, game: str, level: str, accuracy: float, 
                        reaction_time_ms: float, completed: bool, 
                        user_id: Optional[str] = None) -> Dict:

        # 1. Accuracy reward (r_acc)
        r_acc = self._calculate_accuracy_reward(game, level, accuracy, user_id)
        
        # 2. Reaction time reward (r_rt)
        r_rt = self._calculate_reaction_time_reward(game, level, reaction_time_ms, user_id)
        
        # 3. Engagement reward (r_eng)
        r_eng = 1.0 if completed else 0.0
        
        # 4. Weight selection (based on completion)
        weights = self.reward_weights if completed else self.early_termination_weights
        
        # 5. Final reward calculation
        reward = (weights["accuracy"] * r_acc + 
                 weights["reaction_time"] * r_rt + 
                 weights["engagement"] * r_eng)
        
        # 6. Reward range guaranteed [0, 1]
        reward = np.clip(reward, 0.0, 1.0)
        
        # 6. Performance data storage (for dynamic update)
        if user_id:
            self._update_performance_history(user_id, game, level, accuracy, reaction_time_ms, completed)
            self._update_dynamic_thresholds(user_id, game, level)
        
        # Dynamic thresholds lookup (user-specific first, then global)
        if user_id:
            accuracy_bounds = self.user_dynamic_accuracy_bounds[user_id].get(
                f"{game}_{level}",
                self.global_dynamic_accuracy_bounds.get(f"{game}_{level}", {"L": 0.65, "U": 0.90})
            )
            target_time = self.user_dynamic_target_times[user_id][game].get(
                level,
                self.global_dynamic_target_times[game].get(level, 1500)
            )
        else:
            accuracy_bounds = self.global_dynamic_accuracy_bounds.get(f"{game}_{level}", {"L": 0.65, "U": 0.90})
            target_time = self.global_dynamic_target_times[game].get(level, 1500)
        
        return {
            "reward": reward,
            "components": {
                "accuracy_reward": r_acc,
                "reaction_time_reward": r_rt,
                "engagement_reward": r_eng
            },
            "weights": weights,
            "completed": completed,
            "dynamic_thresholds": {
                "accuracy_bounds": accuracy_bounds,
                "target_time": target_time
            }
        }
    
    def _calculate_accuracy_reward(self, game: str, level: str, accuracy: float, user_id: Optional[str] = None) -> float:
        """Accuracy reward calculation (clip normalization)"""
        # Input range guaranteed
        accuracy = np.clip(accuracy, 0.0, 1.0)
        
        key = f"{game}_{level}"
        # User-specific thresholds first, then global thresholds
        if user_id and key in self.user_dynamic_accuracy_bounds[user_id]:
            bounds = self.user_dynamic_accuracy_bounds[user_id][key]
        elif key in self.global_dynamic_accuracy_bounds:
            bounds = self.global_dynamic_accuracy_bounds[key]
        else:
            # Use default values
            bounds = self.accuracy_bounds.get(game, self.accuracy_bounds["default"])
            print(f"Warning: Using default bounds for {key}: {bounds}")
        
        L, U = bounds["L"], bounds["U"]
        return np.clip((accuracy - L) / (U - L), 0.0, 1.0)
    
    def _calculate_reaction_time_reward(self, game: str, level: str, reaction_time_ms: float, user_id: Optional[str] = None) -> float:
        """Reaction time reward calculation (target_rt / actual_rt)"""
        # Input range guaranteed (negative values prevention)
        reaction_time_ms = max(reaction_time_ms, 100)
        
        # User-specific thresholds first, then global thresholds
        if user_id and game in self.user_dynamic_target_times[user_id] and level in self.user_dynamic_target_times[user_id][game]:
            target_rt = self.user_dynamic_target_times[user_id][game][level]
        elif game in self.global_dynamic_target_times and level in self.global_dynamic_target_times[game]:
            target_rt = self.global_dynamic_target_times[game][level]
        else:
            # Use default values
            target_rt = 1500  # Default reaction time
            print(f"Warning: Using default target time for {game}_{level}: {target_rt}")
        
        # Prevent division by zero
        actual_rt = max(reaction_time_ms, 100)
        return np.clip(target_rt / actual_rt, 0.0, 1.0)
    
    def _update_performance_history(self, user_id: str, game: str, level: str, 
                                  accuracy: float, reaction_time_ms: float, completed: bool):
        """Performance data storage"""
        key = f"{game}_{level}"
        self.performance_history[user_id][key]["accuracy"].append(accuracy)
        self.performance_history[user_id][key]["reaction_time"].append(reaction_time_ms)
        self.performance_history[user_id][key]["completed"].append(completed)
        
        # Keep only last 100 data points for memory efficiency
        max_history = 100
        for metric in ["accuracy", "reaction_time", "completed"]:
            if len(self.performance_history[user_id][key][metric]) > max_history:
                self.performance_history[user_id][key][metric] = \
                    self.performance_history[user_id][key][metric][-max_history:]
    
    def _update_dynamic_thresholds(self, user_id: str, game: str, level: str):
        """Dynamic thresholds update (EMA) - both user-specific and global thresholds are updated"""
        key = f"{game}_{level}"
        data = self.performance_history[user_id][key]
        
        # Update only if enough data is available
        if len(data["accuracy"]) < self.min_data_points:
            return
        
        # 1. Accuracy thresholds update (using P30, P70 percentiles)
        accuracies = data["accuracy"]
        if len(accuracies) >= self.min_data_points:
            # Extreme value mitigation (winsorize)
            acc_winsorized = self._winsorize(accuracies)
            
            # Calculate percentiles
            p30 = np.percentile(acc_winsorized, 30)
            p70 = np.percentile(acc_winsorized, 70)
            
            # User-specific thresholds update
            if key not in self.user_dynamic_accuracy_bounds[user_id]:
                # Initialize: use global thresholds or default values
                self.user_dynamic_accuracy_bounds[user_id][key] = self.global_dynamic_accuracy_bounds.get(
                    key, {"L": 0.65, "U": 0.90}
                ).copy()
            
            current_bounds = self.user_dynamic_accuracy_bounds[user_id][key]
            self.user_dynamic_accuracy_bounds[user_id][key] = {
                "L": (1 - self.ema_alpha) * current_bounds["L"] + self.ema_alpha * p30,
                "U": (1 - self.ema_alpha) * current_bounds["U"] + self.ema_alpha * p70
            }
            
            # Global thresholds also update (average of all users)
            if key in self.global_dynamic_accuracy_bounds:
                global_bounds = self.global_dynamic_accuracy_bounds[key]
                self.global_dynamic_accuracy_bounds[key] = {
                    "L": (1 - self.ema_alpha * 0.1) * global_bounds["L"] + self.ema_alpha * 0.1 * p30,
                    "U": (1 - self.ema_alpha * 0.1) * global_bounds["U"] + self.ema_alpha * 0.1 * p70
                }
        
        # 2. Reaction time target update (using P50 percentile)
        reaction_times = data["reaction_time"]
        if len(reaction_times) >= self.min_data_points:
            # Extreme value mitigation
            rt_winsorized = self._winsorize(reaction_times)
            
            # Calculate P50 percentile
            p50 = np.percentile(rt_winsorized, 50)
            
            # User-specific thresholds update
            if game not in self.user_dynamic_target_times[user_id]:
                self.user_dynamic_target_times[user_id][game] = {}
            if level not in self.user_dynamic_target_times[user_id][game]:
                # Initialize: use global thresholds or default values
                self.user_dynamic_target_times[user_id][game][level] = \
                    self.global_dynamic_target_times[game].get(level, 1500)
            
            current_target = self.user_dynamic_target_times[user_id][game][level]
            self.user_dynamic_target_times[user_id][game][level] = \
                (1 - self.ema_alpha) * current_target + self.ema_alpha * p50
            
            # Global thresholds also update
            if game in self.global_dynamic_target_times and level in self.global_dynamic_target_times[game]:
                global_target = self.global_dynamic_target_times[game][level]
                self.global_dynamic_target_times[game][level] = \
                    (1 - self.ema_alpha * 0.1) * global_target + self.ema_alpha * 0.1 * p50
    
    def _winsorize(self, data: list, percentile: float = None) -> list:
        """Extreme value mitigation (winsorize)"""
        if percentile is None:
            percentile = self.winsorize_percentile
        
        if len(data) < 3:  # Return original data if too little data
            return data
        
        data_array = np.array(data)
        lower_bound = np.percentile(data_array, percentile * 100)
        upper_bound = np.percentile(data_array, (1 - percentile) * 100)
        
        # Clip extreme values to boundary values
        return np.clip(data_array, lower_bound, upper_bound).tolist()
    
    def get_dynamic_thresholds(self, game: str, level: str, user_id: Optional[str] = None) -> Dict:
        """Return current dynamic thresholds (user-specific first)"""
        key = f"{game}_{level}"
        
        if user_id:
            accuracy_bounds = self.user_dynamic_accuracy_bounds[user_id].get(
                key,
                self.global_dynamic_accuracy_bounds.get(key, {"L": 0.65, "U": 0.90})
            )
            target_time = self.user_dynamic_target_times[user_id][game].get(
                level,
                self.global_dynamic_target_times[game].get(level, 1500)
            )
        else:
            accuracy_bounds = self.global_dynamic_accuracy_bounds.get(key, {"L": 0.65, "U": 0.90})
            target_time = self.global_dynamic_target_times[game].get(level, 1500)
        
        return {
            "accuracy_bounds": accuracy_bounds,
            "target_time": target_time
        }
    
    def reset_user_data(self, user_id: str):
        """Reset user data"""
        if user_id in self.performance_history:
            del self.performance_history[user_id]
        
        # User-specific dynamic thresholds initialization
        if user_id in self.user_dynamic_accuracy_bounds:
            del self.user_dynamic_accuracy_bounds[user_id]
        if user_id in self.user_dynamic_target_times:
            del self.user_dynamic_target_times[user_id]
    
    def get_performance_stats(self, user_id: str, game: str, level: str) -> Dict:
        """Return user performance statistics"""
        key = f"{game}_{level}"
        data = self.performance_history[user_id][key]
        
        if not data["accuracy"]:
            return {"error": "No data available"}
        
        return {
            "accuracy": {
                "mean": np.mean(data["accuracy"]),
                "std": np.std(data["accuracy"]),
                "count": len(data["accuracy"])
            },
            "reaction_time": {
                "mean": np.mean(data["reaction_time"]),
                "std": np.std(data["reaction_time"]),
                "count": len(data["reaction_time"])
            },
            "completion_rate": np.mean(data["completed"]),
            "total_sessions": len(data["accuracy"])
        }
