"""
=============================================================================
 Matchmaking Environment — Custom RL Environment for Sports Pairing
=============================================================================

 Purpose:
   Simulates a pool of sports players with varied attributes and provides
   a discrete action space for the Double DQN agent to learn optimal
   team pairings. Follows the OpenAI Gymnasium interface pattern.

 Episode Flow:
   1. Environment generates a pool of N randomized players
   2. Agent observes the full state (all players' features concatenated)
   3. Agent selects an action (pair index) indicating which two players
      to match together
   4. Matched players are removed from the pool
   5. Agent receives a reward based on match quality
   6. Repeat until no valid pairs remain (pool < 2 players)

 State Vector (per player — 16 dimensions):
   [skill, avail_1, avail_2, avail_3, avail_4, sport_1..5, zone_1..4,
    performance, harmony]

 Action Space:
   Discrete — each action index maps to a unique (player_i, player_j)
   pair from the pool. For N players → N*(N-1)/2 possible actions.

 Reward Function:
   Encourages balanced skill matches with bonuses for shared availability,
   sport preference, and location. Penalizes imbalanced pairings.
=============================================================================
"""

import numpy as np
from typing import Tuple, List, Dict, Optional
from itertools import combinations


# ─────────────────────────────────────────────────────────────────────────────
# Player Feature Configuration
# ─────────────────────────────────────────────────────────────────────────────

NUM_SPORTS = 5         # One-hot: [Cricket, Football, Badminton, Tennis, Basketball]
NUM_ZONES = 4          # One-hot: [North, South, East, West]
NUM_AVAIL_SLOTS = 4    # Binary:  [Morning, Afternoon, Evening, Night]

# Feature dimensions per player
# 1 (skill) + 4 (availability) + 5 (sport) + 4 (zone) + 1 (performance) + 1 (harmony) + 1 (win_rate) = 17
FEATURES_PER_PLAYER = 1 + NUM_AVAIL_SLOTS + NUM_SPORTS + NUM_ZONES + 1 + 1 + 1

SPORT_NAMES = ["Cricket", "Football", "Badminton", "Tennis", "Basketball"]
ZONE_NAMES = ["North", "South", "East", "West"]


# ─────────────────────────────────────────────────────────────────────────────
# Player Data Structure
# ─────────────────────────────────────────────────────────────────────────────

class Player:
    """
    Represents a single player with matchmaking-relevant attributes.

    All numeric features are normalized to [0, 1] for neural network input.
    Categorical features use one-hot encoding.
    """

    def __init__(
        self,
        player_id: int,
        skill: float,
        availability: np.ndarray,
        sport_index: int,
        zone_index: int,
        performance: float,
        harmony: float,
        win_rate: float = 0.5,
    ):
        self.player_id = player_id
        self.skill = skill                    # Normalized [0, 1]
        self.availability = availability      # Binary array of length NUM_AVAIL_SLOTS
        self.sport_index = sport_index        # Index into SPORT_NAMES
        self.zone_index = zone_index          # Index into ZONE_NAMES
        self.performance = performance        # Normalized [0, 1]
        self.harmony = harmony                # Normalized [0, 1]
        self.win_rate = win_rate              # Normalized [0, 1]

    def to_feature_vector(self) -> np.ndarray:
        """
        Convert player attributes to a flat feature vector.

        Layout: [skill, avail(4), sport_onehot(5), zone_onehot(4), perf, harmony]
        Total: 16 dimensions
        """
        # One-hot encode sport type
        sport_onehot = np.zeros(NUM_SPORTS, dtype=np.float32)
        sport_onehot[self.sport_index] = 1.0

        # One-hot encode location zone
        zone_onehot = np.zeros(NUM_ZONES, dtype=np.float32)
        zone_onehot[self.zone_index] = 1.0

        # Concatenate all features into a single vector
        return np.concatenate([
            [self.skill],                             # 1 dim
            self.availability.astype(np.float32),     # 4 dims
            sport_onehot,                             # 5 dims
            zone_onehot,                              # 4 dims
            [self.performance],                       # 1 dim
            [self.harmony],                           # 1 dim
            [self.win_rate],                          # 1 dim
        ]).astype(np.float32)


# ─────────────────────────────────────────────────────────────────────────────
# Matchmaking Environment
# ─────────────────────────────────────────────────────────────────────────────

class MatchmakingEnv:
    """
    Custom environment simulating a player pool for matchmaking.

    Follows a Gymnasium-like interface: reset(), step(action), etc.
    The agent learns to select optimal player pairs by receiving
    rewards based on match quality.

    Parameters
    ----------
    num_players : Number of players to generate per episode (default: 10)
    """

    def __init__(self, num_players: int = 10):
        self.num_players = num_players
        self.max_pairs = num_players * (num_players - 1) // 2

        # These are set on reset()
        self.players: List[Player] = []
        self.available_indices: List[int] = []
        self.valid_pairs: List[Tuple[int, int]] = []
        self.matches_made: List[Tuple[Player, Player]] = []
        self.step_count = 0

    @property
    def state_dim(self) -> int:
        """Full state vector size = num_players * features_per_player."""
        return self.num_players * FEATURES_PER_PLAYER

    @property
    def action_dim(self) -> int:
        """Total possible pair actions = C(num_players, 2)."""
        return self.max_pairs

    def _generate_random_players(self) -> List[Player]:
        """
        Generate a pool of randomized players for a new episode.

        Each player has:
          - Skill: Gaussian-sampled around 0.5, clipped to [0,1]
          - Availability: Random binary slots (at least 1 active)
          - Sport: Random category
          - Zone: Random category
          - Performance: Uniform [0.2, 1.0]
          - Harmony: Uniform [0.3, 1.0]
          - Win Rate: Uniform [0.1, 0.9]
        """
        players = []
        for i in range(self.num_players):
            # Skill follows a bell curve centered at 0.5 (most players mid-range)
            skill = float(np.clip(np.random.normal(0.5, 0.2), 0.0, 1.0))

            # Random availability — at least one slot must be active
            availability = np.random.randint(0, 2, size=NUM_AVAIL_SLOTS)
            if availability.sum() == 0:
                availability[np.random.randint(NUM_AVAIL_SLOTS)] = 1

            sport_index = np.random.randint(NUM_SPORTS)
            zone_index = np.random.randint(NUM_ZONES)
            performance = float(np.random.uniform(0.2, 1.0))
            harmony = float(np.random.uniform(0.3, 1.0))
            win_rate = float(np.random.uniform(0.1, 0.9))

            players.append(Player(
                player_id=i,
                skill=skill,
                availability=availability,
                sport_index=sport_index,
                zone_index=zone_index,
                performance=performance,
                harmony=harmony,
                win_rate=win_rate,
            ))
        return players

    def _build_pair_index(self) -> List[Tuple[int, int]]:
        """
        Build the mapping from action index → (player_i, player_j).

        For N players, generates C(N,2) = N*(N-1)/2 unique pairs.
        Pair order is deterministic: sorted combinations of player indices.
        """
        return list(combinations(range(self.num_players), 2))

    def _get_state(self) -> np.ndarray:
        """
        Construct the full state vector by concatenating all player features.

        Players who have been matched (removed from pool) are represented
        with zero vectors — this preserves a fixed-size state space while
        indicating which players are no longer available.

        Returns
        -------
        state : (num_players * FEATURES_PER_PLAYER,) float32 array
        """
        features = []
        for i in range(self.num_players):
            if i in self.available_indices:
                features.append(self.players[i].to_feature_vector())
            else:
                # Zeroed-out features for matched/removed players
                features.append(np.zeros(FEATURES_PER_PLAYER, dtype=np.float32))
        return np.concatenate(features)

    def get_valid_actions(self) -> List[int]:
        """
        Return indices of actions that correspond to pairs where
        BOTH players are still available in the pool.
        """
        available_set = set(self.available_indices)
        valid = []
        for action_idx, (i, j) in enumerate(self.valid_pairs):
            if i in available_set and j in available_set:
                valid.append(action_idx)
        return valid

    def reset(self) -> np.ndarray:
        """
        Reset the environment for a new episode.

        Generates fresh players and returns the initial state vector.

        Returns
        -------
        state : Initial state vector (num_players * FEATURES_PER_PLAYER,)
        """
        self.players = self._generate_random_players()
        self.available_indices = list(range(self.num_players))
        self.valid_pairs = self._build_pair_index()
        self.matches_made = []
        self.step_count = 0
        return self._get_state()

    def step(self, action: int) -> Tuple[np.ndarray, float, bool, dict]:
        """
        Execute a matchmaking action (pair two players).

        Parameters
        ----------
        action : Index into the pair list (which two players to match)

        Returns
        -------
        next_state : Updated state vector after matching
        reward     : Scalar reward for this pairing
        done       : Whether the episode is finished
        info       : Dictionary with match details for logging
        """
        self.step_count += 1

        # ── Validate action ──
        if action < 0 or action >= len(self.valid_pairs):
            return self._get_state(), -10.0, True, {"error": "invalid_action_index"}

        i, j = self.valid_pairs[action]
        available_set = set(self.available_indices)

        if i not in available_set or j not in available_set:
            # Agent tried to match already-matched players → penalty
            return self._get_state(), -8.0, True, {"error": "players_unavailable"}

        # ── Get the two players ──
        player_a = self.players[i]
        player_b = self.players[j]

        # ── Compute reward ──
        reward = self._compute_reward(player_a, player_b)

        # ── Remove matched players from the pool ──
        self.available_indices.remove(i)
        self.available_indices.remove(j)
        self.matches_made.append((player_a, player_b))

        # ── Check if episode is done (fewer than 2 players left) ──
        done = len(self.available_indices) < 2

        next_state = self._get_state()
        info = {
            "player_a_id": player_a.player_id,
            "player_b_id": player_b.player_id,
            "skill_diff": abs(player_a.skill - player_b.skill),
            "reward": reward,
            "remaining_players": len(self.available_indices),
        }

        return next_state, reward, done, info

    def _compute_reward(self, player_a: Player, player_b: Player) -> float:
        """
        Compute the reward for matching two players.

        Reward Components:
        ──────────────────
        1. Skill balance:   Primary signal — closer skill → higher reward
        2. Availability:    Bonus for overlapping time slots
        3. Sport match:     Bonus for same sport preference
        4. Location:        Bonus for same zone (reduces travel)
        5. Team harmony:    Bonus for high combined harmony scores
        6. Imbalance penalty: Large skill gaps get penalized
        7. Win rate synergy: Bonus for similar win rates (fair matchmaking)
        8. Historical synergy: Bonus based on provided synergy_score

        Parameters
        ----------
        player_a, player_b : The two players being matched

        Returns
        -------
        reward : Float scalar
        """
        reward = 0.0

        # Create a combined lookup for synergy if provided
        synergy_score = getattr(player_a, 'pairing_synergy', {}).get(player_b.player_id, 0.5)

        # ── 1. Skill Balance (primary reward signal) ──
        skill_diff = abs(player_a.skill - player_b.skill)

        if skill_diff < 0.1:
            reward += 10.0    # Excellent skill match
        elif skill_diff < 0.3:
            reward += 5.0     # Good skill match
        elif skill_diff > 0.5:
            reward -= 5.0     # Penalty for large imbalance

        # ── 2. Availability Alignment ──
        # Count overlapping available time slots
        avail_overlap = np.sum(player_a.availability & player_b.availability)
        reward += avail_overlap * 1.0  # +1.0 per overlapping slot (max +4.0)

        # ── 3. Sport Preference Match ──
        if player_a.sport_index == player_b.sport_index:
            reward += 2.0     # Same sport = natural pairing

        # ── 4. Location Proximity ──
        if player_a.zone_index == player_b.zone_index:
            reward += 1.5     # Same zone = less travel friction

        # ── 5. Team Harmony ──
        avg_harmony = (player_a.harmony + player_b.harmony) / 2
        if avg_harmony > 0.7:
            reward += 2.0     # High combined harmony

        # ── 6. Performance bonus ──
        avg_performance = (player_a.performance + player_b.performance) / 2
        reward += avg_performance * 1.0  # Slight bonus for high performers

        # ── 7. Win Rate Similarity (fairness) ──
        wr_diff = abs(player_a.win_rate - player_b.win_rate)
        if wr_diff < 0.1:
            reward += 2.0     # Similar win rates = fairer match
        
        # ── 8. Historical Synergy ──
        if synergy_score > 0.8:
            reward += 5.0     # Exceptional history together
        elif synergy_score > 0.6:
            reward += 2.0     # Good history

        return reward

    def reset_with_players(self, player_data: List[Dict]) -> np.ndarray:
        """
        Reset the environment with specific player data (for API inference).

        Instead of generating random players, uses the provided player
        attributes. This is called by the /match endpoint with real data.

        Parameters
        ----------
        player_data : List of dicts with keys:
            - skill (float, 0-1)
            - availability (list of 4 ints, 0 or 1)
            - sport_index (int, 0-4)
            - zone_index (int, 0-3)
            - performance (float, 0-1)
            - harmony (float, 0-1)
            - win_rate (float, 0-1)
            - synergies (dict, {other_id: score})
            - player_id (optional, defaults to index)

        Returns
        -------
        state : Initial state vector
        """
        self.players = []
        for idx, pd in enumerate(player_data):
            self.players.append(Player(
                player_id=pd.get("player_id", idx),
                skill=float(pd.get("skill", 0.5)),
                availability=np.array(
                    pd.get("availability", [1, 1, 1, 1]), dtype=np.int32
                ),
                sport_index=int(pd.get("sport_index", 0)),
                zone_index=int(pd.get("zone_index", 0)),
                performance=float(pd.get("performance", 0.5)),
                harmony=float(pd.get("harmony", 0.5)),
                win_rate=float(pd.get("win_rate", 0.5)),
            ))
            # Tag synergy data if present
            self.players[-1].pairing_synergy = pd.get("synergies", {})

        # Adjust dimensions for non-standard pool sizes
        actual_count = len(self.players)
        # Pad with dummy zeroed players if fewer than num_players
        while len(self.players) < self.num_players:
            self.players.append(Player(
                player_id=-1, skill=0.0,
                availability=np.zeros(NUM_AVAIL_SLOTS, dtype=np.int32),
                sport_index=0, zone_index=0, performance=0.0, harmony=0.0, win_rate=0.0,
            ))

        self.available_indices = list(range(actual_count))
        self.valid_pairs = self._build_pair_index()
        self.matches_made = []
        self.step_count = 0
        return self._get_state()
