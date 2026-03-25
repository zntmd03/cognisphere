"""
Contextual Bandit Agent (LinUCB/Thompson Sampling)
Phase 1: Starting with simple bandit algorithms
"""
import numpy as np
import random
from typing import Dict, List, Tuple
import json
import math


class BanditAgent:
    """Contextual Bandit Agent"""
    
    def __init__(self, algorithm: str = "thompson"):
        """
        Args:
            algorithm: "thompson" or "linucb"
        """
        self.algorithm = algorithm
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
        
        # Thompson Sampling parameters - explicitly manage beta distribution parameters
        self.beta_params = {
            game: {"alpha": 1.0, "beta": 1.0} for game in self.available_games
        }
        
        # LinUCB parameters
        self.alpha_ucb = 1.0  # confidence interval parameter
        
        # LinUCB data structures (A, b, θ matrices/vectors)
        self.linucb = {
            game: {"A": None, "A_inv": None, "b": None}
            for game in self.available_games
        }
        
        # Game-specific statistics (simple implementation)
        self.game_stats = {
            game: {
                "plays": 0,
                "rewards": 0.0,
                "avg_reward": 0.0,
                "confidence": 0.5
            }
            for game in self.available_games
        }
        
        # State-specific game preferences (simple implementation)
        self.state_preferences = {}
    
    def _scale_reward(self, reward: float) -> float:
        """Scale reward from [-1, 2.2] range to [0, 1]"""
        r_min, r_max = -1.0, 2.2
        r_scaled = min(max((reward - r_min) / (r_max - r_min), 0.0), 1.0)
        return r_scaled
    
    def _ensure_linucb_dims(self, x: np.ndarray) -> None:
        """Ensure LinUCB dimensions and initialize"""
        d = len(x)
        for game in self.available_games:
            if self.linucb[game]["A"] is None:
                A = np.eye(d)
                self.linucb[game]["A"] = A
                self.linucb[game]["A_inv"] = np.eye(d)
                self.linucb[game]["b"] = np.zeros((d,))
    
    def recommend(self, state: Dict) -> Tuple[str, Dict]:
        """Recommend game based on state"""
        try:
            if self.algorithm == "thompson":
                return self._thompson_sampling(state)
            elif self.algorithm == "linucb":
                return self._linucb(state)
            else:
                return self._random_recommendation()
        except Exception as e:
            print(f"Error in recommendation: {e}")
            return self._random_recommendation()
    
    def _thompson_sampling(self, state: Dict) -> Tuple[str, Dict]:
        """Recommendation using Thompson Sampling - secured with beta-bernoulli approach"""
        # Calculate sampled rewards for each game
        sampled_rewards = {}
        
        for game in self.available_games:
            # Explicitly manage beta distribution parameters
            a = self.beta_params[game]["alpha"]
            b = self.beta_params[game]["beta"]
            sampled_rewards[game] = random.betavariate(a, b)
        
        # Select game with highest sampled reward
        recommended_game = max(sampled_rewards, key=sampled_rewards.get)
        
        # Calculate confidence using uncertainty-based approach
        confidence = self._calculate_uncertainty_confidence(recommended_game, state)
        
        policy = {
            "algorithm": "thompson_sampling",
            "confidence": confidence,
            "sampled_rewards": sampled_rewards,
            "exploration_rate": self._calculate_exploration_rate()
        }
        
        return recommended_game, policy
    
    def _linucb(self, state: Dict) -> Tuple[str, Dict]:
        """Recommendation using standard LinUCB - uses context"""
        # Convert state vector to feature vector
        x = np.array(self._state_to_features(state), dtype=float)
        self._ensure_linucb_dims(x)
        
        # Calculate UCB scores for each game
        ucb_scores = {}
        
        for game in self.available_games:
            A_inv = self.linucb[game]["A_inv"]
            b = self.linucb[game]["b"]
            theta = A_inv @ b
            
            # p = θᵀx + α * sqrt(xᵀA⁻¹x)
            bonus = self.alpha_ucb * np.sqrt(x @ A_inv @ x)
            p = float(theta @ x + bonus)
            ucb_scores[game] = p
        
        # Select game with highest UCB score
        recommended_game = max(ucb_scores, key=ucb_scores.get)
        
        # Calculate confidence using uncertainty-based approach
        confidence = self._calculate_uncertainty_confidence(recommended_game, state)
        
        policy = {
            "algorithm": "linucb",
            "confidence": confidence,
            "ucb_scores": ucb_scores,
            "exploration_rate": self._calculate_exploration_rate()
        }
        
        return recommended_game, policy
    
    def _calculate_uncertainty_confidence(self, recommended_game: str, state: Dict) -> float:
        """Calculate confidence based on uncertainty for all algorithms"""
        try:
            # Convert state to feature vector
            x = np.array(self._state_to_features(state), dtype=float)
            self._ensure_linucb_dims(x)
            
            # Calculate uncertainty using LinUCB approach: √(xᵀA⁻¹x)
            A_inv = self.linucb[recommended_game]["A_inv"]
            uncertainty = np.sqrt(x @ A_inv @ x)
            
            # Higher confidence with lower uncertainty
            # Scale uncertainty to [0, 1] range for confidence calculation
            confidence = max(0.1, min(0.9, 1.0 - min(uncertainty, 1.0)))
            return confidence
        except:
            # Fallback to simple confidence if LinUCB data not available
            return self._calculate_confidence(recommended_game)
    
    def _state_to_features(self, state: Dict) -> List[float]:
        """Convert state vector to feature vector"""
        features = []
        
        # last_game_type (one-hot encoding)
        features.extend(state.get("last_game_type", [0.0] * len(self.available_games)))
        
        # Other features
        features.append(state.get("game_score_recent", 0.0))
        features.append(state.get("avg_reaction_time", 0.5))
        features.append(state.get("games_played_in_session", 0.0))
        features.append(state.get("estimated_fatigue", 0.0))
        features.extend(state.get("time_of_day", [0.0, 1.0]))
        features.append(state.get("time_on_task", 0.0))
        features.append(state.get("completion_rate", 1.0))
        features.append(state.get("consecutive_skips", 0.0))
        
        return features
    
    def _calculate_confidence(self, game: str) -> float:
        """Calculate simple confidence for game (fallback method)"""
        stats = self.game_stats[game]
        
        if stats["plays"] == 0:
            return 0.1  # low confidence
        
        # Confidence based on play count (max 0.9)
        confidence = min(0.9, stats["plays"] / 10.0)
        
        # Also consider reward consistency
        if stats["plays"] > 1:
            reward_consistency = 1.0 - abs(stats["avg_reward"] - 0.5) * 2
            confidence = (confidence + reward_consistency) / 2
        
        return confidence
    
    def _calculate_exploration_rate(self) -> float:
        """Calculate current exploration rate"""
        total_plays = sum(stats["plays"] for stats in self.game_stats.values())
        
        if total_plays == 0:
            return 1.0  # full exploration initially
        
        # Decrease exploration rate over time
        exploration_rate = 1.0 / (1.0 + total_plays * 0.1)
        return max(0.1, exploration_rate)  # minimum 10% exploration
    
    def _random_recommendation(self) -> Tuple[str, Dict]:
        """Random recommendation (fallback)"""
        recommended_game = random.choice(self.available_games)
        
        # Use uncertainty-based confidence for consistency
        confidence = self._calculate_uncertainty_confidence(recommended_game, {})
        
        policy = {
            "algorithm": "random",
            "confidence": confidence,
            "exploration_rate": 1.0
        }
        
        return recommended_game, policy
    
    def update(self, state: Dict, action: Dict, reward: float) -> None:
        """Update agent with feedback - partial success/failure integration approach"""
        try:
            game_type = action.get("recommendedGameType")
            
            if game_type not in self.available_games:
                return
            
            # Scale reward to [0,1]
            r_scaled = self._scale_reward(reward)
            
            # Thompson Sampling: update beta distribution parameters (partial success/failure integration)
            self.beta_params[game_type]["alpha"] += r_scaled
            self.beta_params[game_type]["beta"] += (1.0 - r_scaled)
            
            # LinUCB: update A, b matrices
            x = np.array(self._state_to_features(state), dtype=float)
            self._ensure_linucb_dims(x)
            
            A = self.linucb[game_type]["A"]
            b = self.linucb[game_type]["b"]
            
            # A += x * x^T, b += r_scaled * x
            A += np.outer(x, x)
            b += r_scaled * x
            
            # Update A_inv using Woodbury formula (O(d²) instead of O(d³))
            A_inv = self.linucb[game_type]["A_inv"]
            u = x  # (d,)
            v = x  # (d,)
            den = 1.0 + v @ A_inv @ u
            A_inv_new = A_inv - (A_inv @ np.outer(u, v) @ A_inv) / den
            self.linucb[game_type]["A_inv"] = A_inv_new
            self.linucb[game_type]["A"] = A  # Keep original A if needed
            self.linucb[game_type]["b"] = b
            
            # Update game statistics (managed with EMA of original rewards)
            stats = self.game_stats[game_type]
            stats["plays"] += 1
            stats["rewards"] += reward  # accumulate original rewards
            stats["avg_reward"] = stats["rewards"] / stats["plays"]
            
            # Update state-specific preferences (simple implementation)
            state_key = self._get_state_key(state)
            if state_key not in self.state_preferences:
                self.state_preferences[state_key] = {
                    game: 0.0 for game in self.available_games
                }
            
            # Update game preference for this state
            self.state_preferences[state_key][game_type] += reward * 0.1
            
            print(f"Updated {game_type}: plays={stats['plays']}, avg_reward={stats['avg_reward']:.3f}, "
                  f"alpha={self.beta_params[game_type]['alpha']:.3f}, beta={self.beta_params[game_type]['beta']:.3f}")
            
        except Exception as e:
            print(f"Error updating agent: {e}")
    
    def _get_state_key(self, state: Dict) -> str:
        """Convert state to key (simple implementation)"""
        # Generate key by combining main features of state
        last_game = state.get("last_game_type", [0, 0])
        last_game_idx = last_game.index(1) if 1 in last_game else 0
        
        fatigue_level = "high" if state.get("estimated_fatigue", 0) > 0.7 else "low"
        session_progress = "early" if state.get("games_played_in_session", 0) < 0.3 else "late"
        
        return f"{last_game_idx}_{fatigue_level}_{session_progress}"
    
    def get_statistics(self) -> Dict:
        """Return agent statistics"""
        return {
            "algorithm": self.algorithm,
            "game_stats": self.game_stats,
            "total_plays": sum(stats["plays"] for stats in self.game_stats.values()),
            "avg_reward": np.mean([stats["avg_reward"] for stats in self.game_stats.values()]),
            "exploration_rate": self._calculate_exploration_rate()
        }
