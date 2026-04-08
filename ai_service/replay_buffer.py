"""
=============================================================================
 Replay Buffer — Experience Replay for Double DQN
=============================================================================

 Purpose:
   Stores agent transitions (s, a, r, s', done) and provides random
   mini-batch sampling. This breaks temporal correlations between
   consecutive samples, which is critical for stable Q-learning.

 Why it matters:
   Without experience replay, the network trains on sequences of
   highly correlated transitions, leading to divergence. Random
   sampling from a large buffer decorrelates the training data and
   improves convergence speed and stability.

 Reference:
   Mnih et al., "Human-level control through deep reinforcement
   learning", Nature 2015.
=============================================================================
"""

import random
from collections import deque
from typing import Tuple, List

import numpy as np


class ReplayBuffer:
    """
    Fixed-size circular buffer that stores experience tuples and
    supports uniform random sampling for mini-batch training.

    Each transition is stored as:
        (state, action, reward, next_state, done)

    Parameters
    ----------
    capacity : int
        Maximum number of transitions to store. Once full, the oldest
        transitions are automatically evicted (FIFO via deque).
    """

    def __init__(self, capacity: int = 10_000):
        # deque automatically discards oldest entries when maxlen is exceeded
        self.buffer: deque = deque(maxlen=capacity)
        self.capacity = capacity

    def push(
        self,
        state: np.ndarray,
        action: int,
        reward: float,
        next_state: np.ndarray,
        done: bool,
    ) -> None:
        """
        Store a single transition in the buffer.

        Parameters
        ----------
        state       : Current state vector (numpy array)
        action      : Action index taken by the agent
        reward      : Scalar reward received after executing the action
        next_state  : Resulting state vector after the action
        done        : Whether the episode terminated after this transition
        """
        self.buffer.append((state, action, reward, next_state, done))

    def sample(
        self, batch_size: int = 64
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """
        Sample a random mini-batch of transitions.

        Returns numpy arrays for efficient conversion to PyTorch tensors.

        Parameters
        ----------
        batch_size : Number of transitions to sample

        Returns
        -------
        states      : (batch_size, state_dim) float32
        actions     : (batch_size,)            int64
        rewards     : (batch_size,)            float32
        next_states : (batch_size, state_dim) float32
        dones       : (batch_size,)            float32 (0.0 or 1.0)
        """
        # Randomly select `batch_size` transitions without replacement
        batch = random.sample(self.buffer, batch_size)

        # Unzip the list of tuples into separate lists
        states, actions, rewards, next_states, dones = zip(*batch)

        # Stack into numpy arrays with correct dtypes for PyTorch
        return (
            np.array(states, dtype=np.float32),
            np.array(actions, dtype=np.int64),
            np.array(rewards, dtype=np.float32),
            np.array(next_states, dtype=np.float32),
            np.array(dones, dtype=np.float32),
        )

    def __len__(self) -> int:
        """Return current number of stored transitions."""
        return len(self.buffer)

    def is_ready(self, batch_size: int) -> bool:
        """Check if the buffer has enough samples for a mini-batch."""
        return len(self.buffer) >= batch_size

    def clear(self) -> None:
        """Empty the buffer completely."""
        self.buffer.clear()
