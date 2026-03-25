"""
Difficulty Ordering Agent
RL agent for reordering game difficulty levels per user
Learns suitability for each (user, game, level) using Thompson Sampling based on Beta distribution
"""
import numpy as np
import random
from typing import Dict, List, Tuple, Optional
from datetime import datetime, timezone, timedelta
import json
from .reward_calculator import RewardCalculator


class DifficultyOrderingAgent:
    """RL agent for reordering difficulty levels per user"""
    
    def __init__(self):
        # Game difficulty definitions
        self.game_difficulties = {
            "thai_game": ["easy", "medium", "hard"],
            "color_shape_match": ["easy", "medium", "hard"],
            "shape_match": ["easy", "medium", "hard"],
            "single_digit_blitz": ["easy", "medium", "hard"],
            "memory_math": ["easy", "medium", "hard"],
            "speed_listening": ["easy", "medium", "hard"],
            "number_logic": ["easy", "medium", "hard"]  # 3단계로 변경
        }
        
        # Beta distribution parameters for each (user, game, level)
        # Structure: {user_id: {game: {level: {"alpha": float, "beta": float}}}}
        self.beta_params = {}
        
        # Improved reward calculator
        self.reward_calculator = RewardCalculator()
        
        # Time decay parameters
        self.time_decay_gamma = 0.98
        self.default_alpha = 1.0
        self.default_beta = 1.0
        
        # Caching for performance optimization
        self._confidence_cache = {}
        self._cache_ttl = 300  # 5 minutes cache TTL
    
    def _ensure_user_params(self, user_id: str) -> None:
        """Ensure (user, game, level) nodes exist even for pre-existing users."""
        if user_id not in self.beta_params:
            self.beta_params[user_id] = {}

        # Deep backfill: ensure all games/levels exist for this user
        for game, levels in self.game_difficulties.items():
            if game not in self.beta_params[user_id]:
                self.beta_params[user_id][game] = {}
            for level in levels:
                if level not in self.beta_params[user_id][game]:
                    self.beta_params[user_id][game][level] = {
                        "alpha": self.default_alpha,
                        "beta": self.default_beta,
                        "last_updated": datetime.now(timezone.utc)
                    }
    
    def calculate_reward(self, game: str, level: str, accuracy: float, 
                        reaction_time_ms: float, completed: bool, 
                        user_id: Optional[str] = None) -> Dict:

        return self.reward_calculator.calculate_reward(
            game, level, accuracy, reaction_time_ms, completed, user_id
        )
    
    def update_user_performance(self, user_id: str, game: str, level: str, 
                               accuracy: float, reaction_time_ms: float, 
                               completed: bool) -> Dict:

        self._ensure_user_params(user_id)
        
        # Get confidence before update (for comparison)
        confidence_before = self.get_difficulty_confidence(user_id, game, level)
        
        # Calculate reward using improved calculator
        reward_info = self.calculate_reward(game, level, accuracy, reaction_time_ms, completed, user_id)
        reward = reward_info["reward"]
        
        # Store old alpha and beta for logging
        old_alpha = self.beta_params[user_id][game][level]["alpha"]
        old_beta = self.beta_params[user_id][game][level]["beta"]
        
        # Update Beta distribution parameters
        # α += r, β += (1 - r)
        # Reward range guaranteed [0, 1]
        reward_clipped = max(0.0, min(1.0, reward))
        self.beta_params[user_id][game][level]["alpha"] += reward_clipped
        self.beta_params[user_id][game][level]["beta"] += (1.0 - reward_clipped)
        self.beta_params[user_id][game][level]["last_updated"] = datetime.now(timezone.utc)
        
        # Get confidence after update
        confidence_after = self.get_difficulty_confidence(user_id, game, level)
        confidence_change = confidence_after - confidence_before
        
        # --- Invalidate confidence cache for this user/game ---
        keys_to_delete = [k for k in self._confidence_cache.keys() if k.startswith(f"{user_id}_{game}_")]
        for k in keys_to_delete:
            self._confidence_cache.pop(k, None)
        if keys_to_delete:
            print(f"Invalidated {len(keys_to_delete)} cache entries for {user_id}/{game}")
        
        print(f"Updated {user_id}/{game}/{level}: reward={reward:.3f}, "
              f"alpha={old_alpha:.3f} -> {self.beta_params[user_id][game][level]['alpha']:.3f}, "
              f"beta={old_beta:.3f} -> {self.beta_params[user_id][game][level]['beta']:.3f}")
        print(f"Confidence: {confidence_before:.3f} -> {confidence_after:.3f} (change: {confidence_change:+.3f})")
        print(f"Reward components: {reward_info['components']}")
        print(f"Dynamic thresholds: {reward_info['dynamic_thresholds']}")
        
        return reward_info
    
    def get_difficulty_ordering(self, user_id: str, game: str) -> List[str]:

        self._ensure_user_params(user_id)
        
        if game not in self.game_difficulties:
            return []
        
        levels = self.game_difficulties[game]
        sampled_scores = {}
        
        # Sample scores using Thompson Sampling for each difficulty level
        for level in levels:
            alpha = self.beta_params[user_id][game][level]["alpha"]
            beta = self.beta_params[user_id][game][level]["beta"]
            
            # Sample from Beta distribution
            sampled_score = random.betavariate(alpha, beta)
            sampled_scores[level] = sampled_score
        
        # Sort by score in descending order
        ordered_levels = sorted(sampled_scores.keys(), 
                              key=lambda x: sampled_scores[x], 
                              reverse=True)
        
        return ordered_levels
    
    def get_difficulty_ordering_with_confidence(self, user_id: str, game: str, N: int = 500) -> List[Dict]:

        self._ensure_user_params(user_id)
        
        if game not in self.game_difficulties:
            return []
        
        # Check cache first
        cache_key = f"{user_id}_{game}_{N}"
        current_time = datetime.now(timezone.utc).timestamp()
        
        if cache_key in self._confidence_cache:
            cached_data, cache_time = self._confidence_cache[cache_key]
            # Adaptive TTL: shorter if n_eff is low, longer if n_eff is high
            # Here we use a simple default TTL (can be improved in the future)
            if current_time - cache_time < self._cache_ttl:
                print(f"Cache hit for {cache_key}")
                return cached_data
        
        levels = self.game_difficulties[game]
        
        # Prepare level parameters for vectorized computation
        level_params = []
        for level in levels:
            alpha = self.beta_params[user_id][game][level]["alpha"]
            beta = self.beta_params[user_id][game][level]["beta"]
            level_params.append({
                "alpha": alpha,
                "beta": beta,
                "level": level
            })
        
        # Use vectorized Monte Carlo simulation with user-specific seed
        result = self._p_best_monte_carlo_vectorized(level_params, N, user_id, game)
        
        # Cache the result
        self._confidence_cache[cache_key] = (result, current_time)
        
        # Clean old cache entries
        self._clean_cache()
        
        return result
    
    def _p_best_monte_carlo_vectorized(self, level_params: List[Dict], N: int = 500, user_id: str = None, game: str = None) -> List[Dict]:
        """
        Args:
            level_params: [{"alpha": a, "beta": b, "level": "easy"}, ...]
            N: Number of Monte Carlo samples
            user_id: User ID for deterministic seed (optional)
            game: Game type for deterministic seed (optional)
            
        Returns:
            Enhanced confidence metrics with stability indicators
        """
        import numpy as np
        
        # User-specific deterministic seed generation (reproducibility + user-specific differentiation)
        if user_id and game:
            seed = abs(hash(f"{user_id}:{game}")) % (2**32)
        else:
            seed = 42  # Default seed
        rng = np.random.default_rng(seed)
        
        L = len(level_params)
        if L == 0:
            return []
        
        # Extract parameters
        A = np.array([p["alpha"] for p in level_params], dtype=float)
        B = np.array([p["beta"] for p in level_params], dtype=float)
        levels = [p["level"] for p in level_params]
        
        # Vectorized sampling: shape (N, L)
        samples = rng.beta(A[None, :], B[None, :], size=(N, L))
        
        # Find winners for each simulation
        winners = np.argmax(samples, axis=1)  # (N,)
        counts = np.bincount(winners, minlength=L)  # (L,)
        
        # Calculate probabilities and standard errors
        p_hat = counts / N
        se = np.sqrt(p_hat * (1 - p_hat) / max(N, 1))
        
        # Effective sample size = alpha + beta
        n_eff = A + B
        
        # Early confidence suppression for low effective sample size
        tau = 20  # Suppression parameter
        confidence_suppressed = p_hat * (1 - np.exp(-n_eff / tau))
        
        # Visual confidence scaling to prevent extreme values
        visual_conf = 0.1 + 0.9 * confidence_suppressed
        
        # Calculate additional stability metrics
        margin_top2 = 0.0
        entropy = 0.0
        
        if L >= 2:
            # Sort by confidence to find top-2 margin
            sorted_indices = np.argsort(confidence_suppressed)[::-1]
            margin_top2 = float(confidence_suppressed[sorted_indices[0]] - confidence_suppressed[sorted_indices[1]])
            
            # Calculate entropy for uncertainty measure
            # Avoid log(0) by adding small epsilon
            epsilon = 1e-10
            p_safe = np.maximum(confidence_suppressed, epsilon)
            entropy = -np.sum(p_safe * np.log(p_safe))
        
        # Build result with enhanced metrics
        result = []
        for i in range(L):
            result.append({
                "level": levels[i],
                "p_best": float(p_hat[i]),
                "confidence": float(visual_conf[i]),  # Visual confidence for UI
                "se": float(se[i]),  # Standard error
                "n_eff": float(n_eff[i]),  # Effective sample size
                "confidence_raw": float(confidence_suppressed[i]),  # Raw confidence
                "is_extreme": bool(n_eff[i] < 2 or n_eff[i] > 100),  # Extreme parameter flag
                "is_tied": bool(confidence_suppressed[i] < 0.1)  # Low confidence flag
            })
        
        # Sort by confidence in descending order
        result.sort(key=lambda x: x["confidence"], reverse=True)
        
        # Add global stability metrics
        if result:
            result[0]["margin_top2"] = margin_top2
            result[0]["entropy"] = float(entropy)
            result[0]["stability"] = self._calculate_stability(margin_top2, entropy, N)
        
        return result
    
    def _calculate_stability(self, margin: float, entropy: float, N: int) -> str:
        """
        Calculate stability level based on margin, entropy, and sample size
        
        Returns:
            "high", "medium", or "low" stability
        """
        # High stability: large margin, low entropy, sufficient samples
        if margin > 0.3 and entropy < 0.5 and N >= 500:
            return "high"
        # Low stability: small margin, high entropy, or few samples
        elif margin < 0.1 or entropy > 1.0 or N < 100:
            return "low"
        else:
            return "medium"
    
    def _clean_cache(self):
        """Clean expired cache entries"""
        current_time = datetime.now(timezone.utc).timestamp()
        expired_keys = []
        
        for cache_key, (_, cache_time) in self._confidence_cache.items():
            if current_time - cache_time >= self._cache_ttl:
                expired_keys.append(cache_key)
        
        for key in expired_keys:
            del self._confidence_cache[key]
        
        if expired_keys:
            print(f"Cleaned {len(expired_keys)} expired cache entries")
    
    def get_difficulty_confidence(self, user_id: str, game: str, level: str) -> float:
        """
        Return confidence for specific difficulty level
        
        Args:
            user_id: User ID
            game: Game type
            level: Difficulty level
            
        Returns:
            confidence: Confidence in 0~1 range
        """
        self._ensure_user_params(user_id)
        
        if game not in self.beta_params[user_id] or level not in self.beta_params[user_id][game]:
            return 0.1  # Default confidence
        
        alpha = self.beta_params[user_id][game][level]["alpha"]
        beta = self.beta_params[user_id][game][level]["beta"]
        
        # Total number of trials
        total_trials = alpha + beta - 2  # Exclude initial values 1,1
        
        if total_trials <= 0:
            return 0.1
        
        # Confidence based on trial count and success rate consistency
        success_rate = alpha / (alpha + beta)
        consistency = 1.0 - abs(success_rate - 0.5) * 2  # Lower consistency the further from 0.5
        
        # Higher confidence with more trials and higher consistency
        confidence = min(0.9, (total_trials / 10.0) * consistency)
        
        return max(0.1, confidence)
    
    def apply_time_decay(self, user_id: str, days_passed: int = None) -> None:
        """
        Apply time decay (optional)
        
        Args:
            user_id: User ID
            days_passed: Days passed (auto-calculated if None)
        """
        if user_id not in self.beta_params:
            return
        
        current_time = datetime.now(timezone.utc)
        
        for game in self.beta_params[user_id]:
            for level in self.beta_params[user_id][game]:
                last_updated = self.beta_params[user_id][game][level]["last_updated"]
                
                if days_passed is None:
                    delta = current_time - last_updated
                    days_passed = delta.days
                
                if days_passed > 0:
                    # Apply time decay
                    gamma_power = self.time_decay_gamma ** days_passed
                    
                    alpha = self.beta_params[user_id][game][level]["alpha"]
                    beta = self.beta_params[user_id][game][level]["beta"]
                    
                    # α,β ← γ^(Δdays) * α,β + (1-γ^(Δdays)) * (α0,β0)
                    new_alpha = gamma_power * alpha + (1 - gamma_power) * self.default_alpha
                    new_beta = gamma_power * beta + (1 - gamma_power) * self.default_beta
                    
                    self.beta_params[user_id][game][level]["alpha"] = new_alpha
                    self.beta_params[user_id][game][level]["beta"] = new_beta
                    self.beta_params[user_id][game][level]["last_updated"] = current_time
    
    def get_user_statistics(self, user_id: str) -> Dict:
        """
        Return user statistics
        
        Args:
            user_id: User ID
            
        Returns:
            stats: User-specific statistics
        """
        self._ensure_user_params(user_id)
        
        stats = {
            "user_id": user_id,
            "games": {}
        }
        
        for game in self.game_difficulties:
            if game in self.beta_params[user_id]:
                stats["games"][game] = {}
                
                for level in self.game_difficulties[game]:
                    if level in self.beta_params[user_id][game]:
                        alpha = self.beta_params[user_id][game][level]["alpha"]
                        beta = self.beta_params[user_id][game][level]["beta"]
                        
                        stats["games"][game][level] = {
                            "alpha": alpha,
                            "beta": beta,
                            "expected_reward": alpha / (alpha + beta),
                            "confidence": self.get_difficulty_confidence(user_id, game, level),
                            "total_trials": alpha + beta - 2,
                            "last_updated": self.beta_params[user_id][game][level]["last_updated"].isoformat()
                        }
        
        return stats
    
    def save_parameters(self, file_path: str) -> None:
        """Save parameters to file"""
        # Convert datetime objects to strings
        serializable_params = {}
        for user_id, user_data in self.beta_params.items():
            serializable_params[user_id] = {}
            for game, game_data in user_data.items():
                serializable_params[user_id][game] = {}
                for level, level_data in game_data.items():
                    serializable_params[user_id][game][level] = {
                        "alpha": level_data["alpha"],
                        "beta": level_data["beta"],
                        "last_updated": level_data["last_updated"].isoformat()
                    }
        
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(serializable_params, f, indent=2, ensure_ascii=False)
    
    def load_parameters(self, file_path: str) -> None:
        """Load parameters from file"""
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            for user_id, user_data in data.items():
                self.beta_params[user_id] = {}
                for game, game_data in user_data.items():
                    self.beta_params[user_id][game] = {}
                    for level, level_data in game_data.items():
                        self.beta_params[user_id][game][level] = {
                            "alpha": level_data["alpha"],
                            "beta": level_data["beta"],
                            "last_updated": datetime.fromisoformat(level_data["last_updated"])
                        }
        except FileNotFoundError:
            print(f"Parameter file {file_path} not found. Starting with default parameters.")
        except Exception as e:
            print(f"Error loading parameters: {e}")
