"""
=============================================================================
 Training Loop — Double DQN Training Pipeline
=============================================================================

 Purpose:
   Orchestrates the full training cycle for the Double DQN matchmaking
   agent. Manages episode iteration, experience collection, gradient
   updates, target network synchronization, and metrics tracking.

 Training Process (per episode):
   1. Reset environment → get initial state
   2. Loop until episode ends:
      a. Select action via ε-greedy policy
      b. Execute action in environment
      c. Store transition (s, a, r, s', done) in replay buffer
      d. Sample mini-batch and perform gradient descent step
   3. Decay epsilon (reduce exploration over time)
   4. Periodically sync target network weights
   5. Save model checkpoint

 Metrics Tracked:
   - Episode rewards (total reward per episode)
   - Running average reward (last 100 episodes)
   - Reward variance (measures consistency)
   - Training loss
   - Epsilon (exploration rate)
   - Convergence speed (episodes to reach reward threshold)
=============================================================================
"""

import time
import threading
from typing import Dict, List, Optional

import numpy as np

from double_dqn import DoubleDQNAgent
from matchmaking_env import MatchmakingEnv


# ─────────────────────────────────────────────────────────────────────────────
# Training Metrics Storage
# ─────────────────────────────────────────────────────────────────────────────

class TrainingMetrics:
    """
    Thread-safe container for training metrics.

    Stores episode-level data and provides summary statistics
    for the /metrics API endpoint and dashboard visualization.
    """

    def __init__(self):
        self.episode_rewards: List[float] = []
        self.episode_lengths: List[int] = []
        self.losses: List[float] = []
        self.epsilons: List[float] = []
        self.convergence_episode: Optional[int] = None
        self.training_start_time: Optional[float] = None
        self.training_end_time: Optional[float] = None
        self.is_training: bool = False
        self.current_episode: int = 0
        self.total_episodes: int = 0
        self._lock = threading.Lock()

    def record_episode(
        self, reward: float, length: int, loss: Optional[float], epsilon: float
    ) -> None:
        """Record metrics for a completed episode."""
        with self._lock:
            self.episode_rewards.append(reward)
            self.episode_lengths.append(length)
            if loss is not None:
                self.losses.append(loss)
            self.epsilons.append(epsilon)

            # Check for convergence (avg reward > threshold over 100 episodes)
            if (
                self.convergence_episode is None
                and len(self.episode_rewards) >= 100
            ):
                recent_avg = np.mean(self.episode_rewards[-100:])
                if recent_avg > 15.0:  # Convergence threshold
                    self.convergence_episode = len(self.episode_rewards)

    def get_summary(self) -> Dict:
        """
        Return a comprehensive metrics summary for the API.

        Includes rolling averages, variance, and convergence data
        suitable for dashboard charts and monitoring.
        """
        with self._lock:
            if not self.episode_rewards:
                return {
                    "status": "no_data",
                    "is_training": self.is_training,
                    "total_episodes": 0,
                }

            rewards = np.array(self.episode_rewards)
            recent_window = min(100, len(rewards))
            recent_rewards = rewards[-recent_window:]

            # Compute training duration
            duration = None
            if self.training_start_time:
                end = self.training_end_time or time.time()
                duration = round(end - self.training_start_time, 2)

            return {
                "status": "training" if self.is_training else "idle",
                "is_training": self.is_training,
                "current_episode": self.current_episode,
                "total_episodes": len(self.episode_rewards),

                # ── Reward Statistics ──
                "avg_reward": round(float(np.mean(rewards)), 4),
                "avg_reward_recent": round(float(np.mean(recent_rewards)), 4),
                "max_reward": round(float(np.max(rewards)), 4),
                "min_reward": round(float(np.min(rewards)), 4),
                "reward_variance": round(float(np.var(recent_rewards)), 4),
                "reward_std": round(float(np.std(recent_rewards)), 4),

                # ── Convergence ──
                "convergence_episode": self.convergence_episode,
                "converged": self.convergence_episode is not None,

                # ── Training Details ──
                "avg_loss": (
                    round(float(np.mean(self.losses[-100:])), 6)
                    if self.losses else None
                ),
                "current_epsilon": (
                    round(self.epsilons[-1], 6) if self.epsilons else None
                ),
                "training_duration_seconds": duration,

                # ── Chart Data (last 200 episodes for dashboard plots) ──
                "reward_history": [
                    round(float(r), 4)
                    for r in rewards[-200:]
                ],
                "loss_history": [
                    round(float(l), 6)
                    for l in self.losses[-200:]
                ] if self.losses else [],
                "epsilon_history": [
                    round(float(e), 6)
                    for e in self.epsilons[-200:]
                ] if self.epsilons else [],
            }

    def reset(self) -> None:
        """Clear all metrics for a fresh training run."""
        with self._lock:
            self.episode_rewards.clear()
            self.episode_lengths.clear()
            self.losses.clear()
            self.epsilons.clear()
            self.convergence_episode = None
            self.training_start_time = None
            self.training_end_time = None
            self.is_training = False
            self.current_episode = 0
            self.total_episodes = 0


# ─────────────────────────────────────────────────────────────────────────────
# Global metrics instance (shared with main.py API)
# ─────────────────────────────────────────────────────────────────────────────

metrics = TrainingMetrics()


# ─────────────────────────────────────────────────────────────────────────────
# Training Loop
# ─────────────────────────────────────────────────────────────────────────────

def train_model(
    agent: DoubleDQNAgent,
    env: MatchmakingEnv,
    num_episodes: int = 500,
    max_steps_per_episode: int = 50,
    save_interval: int = 50,
    verbose: bool = True,
) -> Dict:
    """
    Execute the Double DQN training loop.

    For each episode:
      1. Reset environment → initial state
      2. Agent selects actions via ε-greedy
      3. Transitions stored in replay buffer
      4. Mini-batch gradient descent after each step
      5. Epsilon decay + periodic target sync

    Parameters
    ----------
    agent         : DoubleDQNAgent instance
    env           : MatchmakingEnv instance
    num_episodes  : Total training episodes (default: 500)
    max_steps_per_episode : Safety limit per episode
    save_interval : Save model every N episodes
    verbose       : Print progress to console

    Returns
    -------
    summary : Dict with final training metrics
    """
    global metrics

    metrics.is_training = True
    metrics.training_start_time = time.time()
    metrics.total_episodes = num_episodes

    if verbose:
        print(f"\n{'='*60}")
        print(f"  Double DQN Training — {num_episodes} Episodes")
        print(f"  State dim: {agent.state_dim}, Action dim: {agent.action_dim}")
        print(f"  Device: {agent.device}")
        print(f"{'='*60}\n")

    for episode in range(1, num_episodes + 1):
        metrics.current_episode = episode

        # ── Step 1: Reset environment ──
        state = env.reset()
        episode_reward = 0.0
        episode_loss = 0.0
        loss_count = 0
        step = 0

        # ── Step 2-4: Episode loop ──
        done = False
        while not done and step < max_steps_per_episode:
            step += 1

            # Get valid actions (pairs where both players are available)
            valid_actions = env.get_valid_actions()
            if not valid_actions:
                break

            # ── Select action using ε-greedy policy ──
            action = agent.select_action(state, valid_actions)

            # ── Execute action in environment ──
            next_state, reward, done, info = env.step(action)

            # ── Store transition in replay buffer ──
            agent.replay_buffer.push(state, action, reward, next_state, done)

            # ── Learn from mini-batch ──
            loss = agent.learn()
            if loss is not None:
                episode_loss += loss
                loss_count += 1

            # Advance to next state
            episode_reward += reward
            state = next_state

        # ── Post-episode updates ──

        # Decay exploration rate
        agent.decay_epsilon()
        agent.total_episodes_trained += 1

        # Periodically sync target network (the "delayed" update)
        if episode % agent.target_update_freq == 0:
            agent.sync_target()
            if verbose:
                print(f"  [Episode {episode}] 🔄 Target network synchronized")

        # Record metrics
        avg_loss = episode_loss / max(loss_count, 1)
        metrics.record_episode(episode_reward, step, avg_loss, agent.epsilon)

        # Save checkpoint periodically
        if episode % save_interval == 0:
            agent.save()
            if verbose:
                print(f"  [Episode {episode}] 💾 Model saved")

        # Console logging
        if verbose and episode % 10 == 0:
            recent_avg = np.mean(metrics.episode_rewards[-100:])
            print(
                f"  Episode {episode:>4d}/{num_episodes} │ "
                f"Reward: {episode_reward:>7.2f} │ "
                f"Avg(100): {recent_avg:>7.2f} │ "
                f"ε: {agent.epsilon:.4f} │ "
                f"Loss: {avg_loss:.6f} │ "
                f"Buffer: {len(agent.replay_buffer)}"
            )

    # ── Training complete ──
    metrics.training_end_time = time.time()
    metrics.is_training = False

    # Final save
    agent.save()
    if verbose:
        duration = metrics.training_end_time - metrics.training_start_time
        print(f"\n{'='*60}")
        print(f"  Training Complete — {duration:.1f}s")
        print(f"  Final ε: {agent.epsilon:.6f}")
        print(f"  Avg Reward: {np.mean(metrics.episode_rewards):.4f}")
        print(f"  Converged: {metrics.convergence_episode is not None}")
        print(f"{'='*60}\n")

    return metrics.get_summary()


# ─────────────────────────────────────────────────────────────────────────────
# Background Training (for non-blocking API calls)
# ─────────────────────────────────────────────────────────────────────────────

_training_thread: Optional[threading.Thread] = None


def start_background_training(
    agent: DoubleDQNAgent,
    env: MatchmakingEnv,
    num_episodes: int = 500,
    reset_metrics: bool = True,
) -> bool:
    """
    Launch training in a background thread so the API remains responsive.

    Returns False if training is already in progress.
    """
    global _training_thread

    if metrics.is_training:
        return False  # Already training

    if reset_metrics:
        metrics.reset()

    _training_thread = threading.Thread(
        target=train_model,
        args=(agent, env, num_episodes),
        kwargs={"verbose": True},
        daemon=True,  # Thread dies when main process exits
    )
    _training_thread.start()
    return True


# ─────────────────────────────────────────────────────────────────────────────
# Standalone Execution (for testing)
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    """
    Quick standalone test: trains for 100 episodes and prints results.
    Run with:  python train.py
    """
    print("🏟️  TurfMate Double DQN — Standalone Training Test\n")

    env = MatchmakingEnv(num_players=10)
    agent = DoubleDQNAgent(
        state_dim=env.state_dim,
        action_dim=env.action_dim,
        hidden_dim=128,
        lr=1e-3,
        gamma=0.99,
        epsilon_start=1.0,
        epsilon_end=0.01,
        epsilon_decay=0.995,
        buffer_capacity=10_000,
        batch_size=64,
        target_update_freq=10,
    )

    summary = train_model(agent, env, num_episodes=100)

    print("\n📊 Final Metrics:")
    for k, v in summary.items():
        if k not in ("reward_history", "loss_history", "epsilon_history"):
            print(f"  {k}: {v}")
