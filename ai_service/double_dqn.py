"""
=============================================================================
 Double Deep Q-Network (Double DQN) — Matchmaking Agent
=============================================================================

 Purpose:
   Implements the Double DQN algorithm for learning optimal matchmaking
   policies. Uses two neural networks to decouple action selection from
   action evaluation, addressing the overestimation bias of vanilla DQN.

 Key Insight (van Hasselt et al., 2016):
   Vanilla DQN uses the same network to both SELECT and EVALUATE actions,
   which systematically overestimates Q-values. Double DQN fixes this:

     Standard DQN target:
       Y = r + γ * max_a Q(s', a; θ⁻)

     Double DQN target:
       Y = r + γ * Q(s', argmax_a Q(s', a; θ), θ⁻)
                      ↑ target net evaluates  ↑ online net selects

   The online network (θ) selects the best action, but the target
   network (θ⁻) evaluates that action's value. This decomposition
   produces more accurate value estimates and faster convergence.

 Architecture:
   Input  →  FC(128) + ReLU  →  FC(128) + ReLU  →  Output (Q-values)
   state_dim                                       action_dim

 Reference:
   van Hasselt, Guez & Silver, "Deep Reinforcement Learning with
   Double Q-learning", AAAI 2016.
=============================================================================
"""

import os
from typing import Optional

import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim

from replay_buffer import ReplayBuffer


# ─────────────────────────────────────────────────────────────────────────────
# Q-Network Architecture
# ─────────────────────────────────────────────────────────────────────────────

class QNetwork(nn.Module):
    """
    Fully connected neural network that approximates the Q-value function.

    Maps a state vector to Q-values for every possible discrete action.
    Uses ReLU activations in hidden layers — no activation on the output
    because Q-values can be any real number (positive or negative).

    Parameters
    ----------
    state_dim  : Dimensionality of the input state vector
    action_dim : Number of discrete actions (output neurons)
    hidden_dim : Width of each hidden layer (default: 128)
    """

    def __init__(self, state_dim: int, action_dim: int, hidden_dim: int = 128):
        super(QNetwork, self).__init__()

        # Sequential network: state → hidden1 → hidden2 → Q-values
        self.network = nn.Sequential(
            # First hidden layer: compress state into latent representation
            nn.Linear(state_dim, hidden_dim),
            nn.ReLU(),

            # Second hidden layer: learn non-linear action-value relationships
            nn.Linear(hidden_dim, hidden_dim),
            nn.ReLU(),

            # Output layer: one Q-value per possible action
            # No activation — Q-values are unbounded real numbers
            nn.Linear(hidden_dim, action_dim),
        )

    def forward(self, state: torch.Tensor) -> torch.Tensor:
        """
        Forward pass: compute Q-values for all actions given a state.

        Parameters
        ----------
        state : Tensor of shape (batch_size, state_dim)

        Returns
        -------
        q_values : Tensor of shape (batch_size, action_dim)
        """
        return self.network(state)


# ─────────────────────────────────────────────────────────────────────────────
# Double DQN Agent
# ─────────────────────────────────────────────────────────────────────────────

class DoubleDQNAgent:
    """
    Double DQN Agent for matchmaking optimization.

    Maintains two separate networks:
      - Online network (θ):  Updated every step via gradient descent.
                              Used to SELECT the best action.
      - Target network (θ⁻): Updated periodically by copying from online.
                              Used to EVALUATE the selected action's value.

    This separation prevents the moving target problem where the network
    chases its own predictions, leading to instability.

    Parameters
    ----------
    state_dim         : Size of the state vector
    action_dim        : Number of possible actions
    hidden_dim        : Hidden layer width (default: 128)
    lr                : Learning rate for Adam optimizer (default: 1e-3)
    gamma             : Discount factor for future rewards (default: 0.99)
    epsilon_start     : Initial exploration rate (default: 1.0)
    epsilon_end       : Minimum exploration rate (default: 0.01)
    epsilon_decay     : Multiplicative decay per episode (default: 0.995)
    buffer_capacity   : Max transitions in replay buffer (default: 10000)
    batch_size        : Mini-batch size for training (default: 64)
    target_update_freq: Episodes between target network syncs (default: 10)
    model_dir         : Directory for saving/loading model weights
    """

    def __init__(
        self,
        state_dim: int,
        action_dim: int,
        hidden_dim: int = 128,
        lr: float = 1e-3,
        gamma: float = 0.99,
        epsilon_start: float = 1.0,
        epsilon_end: float = 0.01,
        epsilon_decay: float = 0.995,
        buffer_capacity: int = 10_000,
        batch_size: int = 64,
        target_update_freq: int = 10,
        model_dir: str = "models",
    ):
        # ── Device selection ──
        # Use GPU if available for faster training, otherwise CPU
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        # ── Hyperparameters ──
        self.state_dim = state_dim
        self.action_dim = action_dim
        self.gamma = gamma                          # Discount factor
        self.epsilon = epsilon_start                # Current exploration rate
        self.epsilon_start = epsilon_start
        self.epsilon_end = epsilon_end
        self.epsilon_decay = epsilon_decay
        self.batch_size = batch_size
        self.target_update_freq = target_update_freq
        self.model_dir = model_dir

        # ── Online Network (θ) — the network we actively train ──
        self.online_net = QNetwork(state_dim, action_dim, hidden_dim).to(self.device)

        # ── Target Network (θ⁻) — frozen copy, updated periodically ──
        self.target_net = QNetwork(state_dim, action_dim, hidden_dim).to(self.device)
        self.sync_target()  # Initialize target with same weights as online

        # Target network is NEVER trained directly — no gradient computation
        self.target_net.eval()

        # ── Optimizer — Adam is standard for DQN (adaptive learning rates) ──
        self.optimizer = optim.Adam(self.online_net.parameters(), lr=lr)

        # ── Loss function — MSE between predicted and target Q-values ──
        self.loss_fn = nn.MSELoss()

        # ── Experience Replay Buffer ──
        self.replay_buffer = ReplayBuffer(capacity=buffer_capacity)

        # ── Training metrics ──
        self.total_episodes_trained = 0
        self.training_losses: list = []

        # ── Ensure model directory exists ──
        os.makedirs(self.model_dir, exist_ok=True)

        # ── Auto-load saved weights if available ──
        self._auto_load()

    # ─────────────────────────────────────────────────────────────────────
    # Action Selection — ε-Greedy Policy
    # ─────────────────────────────────────────────────────────────────────

    def select_action(self, state: np.ndarray, valid_actions: Optional[list] = None) -> int:
        """
        Select an action using epsilon-greedy policy.

        With probability ε: choose a random action (EXPLORATION)
        With probability 1-ε: choose the action with highest Q-value (EXPLOITATION)

        This balance is crucial:
          - Early training (ε ≈ 1.0): mostly random → discovers the environment
          - Late training (ε ≈ 0.01): mostly greedy → exploits learned knowledge

        Parameters
        ----------
        state         : Current state vector
        valid_actions : Optional list of valid action indices (to mask invalid moves)

        Returns
        -------
        action : Selected action index
        """
        if valid_actions is None:
            valid_actions = list(range(self.action_dim))

        # Exploration: random action
        if np.random.random() < self.epsilon:
            return int(np.random.choice(valid_actions))

        # Exploitation: action with highest Q-value
        with torch.no_grad():
            state_tensor = torch.FloatTensor(state).unsqueeze(0).to(self.device)
            q_values = self.online_net(state_tensor).cpu().numpy().flatten()

            # Mask invalid actions with -infinity so they're never selected
            masked_q = np.full(self.action_dim, -np.inf)
            for a in valid_actions:
                masked_q[a] = q_values[a]

            return int(np.argmax(masked_q))

    # ─────────────────────────────────────────────────────────────────────
    # Learning Step — Core Double DQN Update
    # ─────────────────────────────────────────────────────────────────────

    def learn(self) -> Optional[float]:
        """
        Perform one gradient descent step using a mini-batch from the
        replay buffer.

        Double DQN Update Rule:
        ─────────────────────
        1. Online network SELECTS best action:  a* = argmax_a Q(s', a; θ)
        2. Target network EVALUATES that action: Q_target = Q(s', a*; θ⁻)
        3. Compute TD target:  Y = r + γ * Q_target * (1 - done)
        4. Compute loss:       L = MSE(Q(s, a; θ), Y)
        5. Backpropagate and update online network weights

        Returns
        -------
        loss : Scalar loss value, or None if buffer doesn't have enough samples
        """
        # Don't train until we have enough experiences
        if not self.replay_buffer.is_ready(self.batch_size):
            return None

        # ── Sample random mini-batch ──
        states, actions, rewards, next_states, dones = self.replay_buffer.sample(
            self.batch_size
        )

        # Convert to PyTorch tensors
        states_t = torch.FloatTensor(states).to(self.device)
        actions_t = torch.LongTensor(actions).to(self.device)
        rewards_t = torch.FloatTensor(rewards).to(self.device)
        next_states_t = torch.FloatTensor(next_states).to(self.device)
        dones_t = torch.FloatTensor(dones).to(self.device)

        # ── Step 1: Get current Q-values for the actions we actually took ──
        # Q(s, a; θ) → select only the Q-value for the action taken
        current_q = self.online_net(states_t).gather(1, actions_t.unsqueeze(1)).squeeze(1)

        # ── Step 2: Double DQN target computation ──
        with torch.no_grad():
            # Online network SELECTS the best action for next state
            # a* = argmax_a Q(s', a; θ)
            best_actions = self.online_net(next_states_t).argmax(dim=1)

            # Target network EVALUATES that action's Q-value
            # Q(s', a*; θ⁻)
            next_q = self.target_net(next_states_t).gather(
                1, best_actions.unsqueeze(1)
            ).squeeze(1)

            # ── Step 3: Compute TD target ──
            # Y = r + γ * Q(s', a*; θ⁻) * (1 - done)
            # (1 - done) zeroes out future reward for terminal states
            target_q = rewards_t + self.gamma * next_q * (1.0 - dones_t)

        # ── Step 4: Compute loss ──
        loss = self.loss_fn(current_q, target_q)

        # ── Step 5: Backpropagation ──
        self.optimizer.zero_grad()  # Clear old gradients
        loss.backward()             # Compute gradients
        # Gradient clipping to prevent exploding gradients
        torch.nn.utils.clip_grad_norm_(self.online_net.parameters(), max_norm=1.0)
        self.optimizer.step()        # Update weights

        loss_val = loss.item()
        self.training_losses.append(loss_val)
        return loss_val

    # ─────────────────────────────────────────────────────────────────────
    # Target Network Synchronization
    # ─────────────────────────────────────────────────────────────────────

    def sync_target(self) -> None:
        """
        Copy all weights from the online network to the target network.

        θ⁻ ← θ

        This "hard update" is done periodically (every target_update_freq
        episodes). The target network stays frozen between updates, which
        provides stable Q-value targets for the loss computation.
        """
        self.target_net.load_state_dict(self.online_net.state_dict())

    # ─────────────────────────────────────────────────────────────────────
    # Epsilon Decay
    # ─────────────────────────────────────────────────────────────────────

    def decay_epsilon(self) -> None:
        """
        Multiplicatively decay epsilon after each episode.

        ε ← max(ε * decay_rate, ε_min)

        This gradually shifts the policy from exploration to exploitation
        as the agent learns better action-value estimates.
        """
        self.epsilon = max(self.epsilon_end, self.epsilon * self.epsilon_decay)

    # ─────────────────────────────────────────────────────────────────────
    # Model Persistence — Save & Load
    # ─────────────────────────────────────────────────────────────────────

    def save(self, filename: str = "dqn_matchmaking.pth") -> str:
        """
        Save model weights and training state to disk.

        Saves both networks, optimizer state, epsilon, and episode count
        so training can be resumed from the exact same point.

        Returns
        -------
        path : Absolute path to the saved checkpoint file
        """
        path = os.path.join(self.model_dir, filename)
        checkpoint = {
            "online_net": self.online_net.state_dict(),
            "target_net": self.target_net.state_dict(),
            "optimizer": self.optimizer.state_dict(),
            "epsilon": self.epsilon,
            "total_episodes_trained": self.total_episodes_trained,
            "state_dim": self.state_dim,
            "action_dim": self.action_dim,
        }
        torch.save(checkpoint, path)
        return path

    def load(self, filename: str = "dqn_matchmaking.pth") -> bool:
        """
        Load model weights and training state from disk.

        Returns
        -------
        success : True if weights were loaded, False if file not found
        """
        path = os.path.join(self.model_dir, filename)
        if not os.path.exists(path):
            return False

        checkpoint = torch.load(path, map_location=self.device, weights_only=False)
        
        # ── Dimension Safety Check ──
        # If the saved model has different dimensions (e.g. from an old version),
        # we cannot load it. Return False to start fresh.
        if checkpoint.get("state_dim") != self.state_dim or checkpoint.get("action_dim") != self.action_dim:
            print(f"[DoubleDQN] ⚠️ Dimension mismatch (saved: {checkpoint.get('state_dim')}, current: {self.state_dim}). Starting fresh.")
            return False

        try:
            self.online_net.load_state_dict(checkpoint["online_net"])
            self.target_net.load_state_dict(checkpoint["target_net"])
            self.optimizer.load_state_dict(checkpoint["optimizer"])
            self.epsilon = checkpoint.get("epsilon", self.epsilon_end)
            self.total_episodes_trained = checkpoint.get("total_episodes_trained", 0)
            return True
        except Exception as e:
            print(f"[DoubleDQN] ❌ Error loading model weights: {e}")
            return False

    def _auto_load(self) -> None:
        """Attempt to load saved weights at initialization."""
        if self.load():
            print(f"[DoubleDQN] ✓ Loaded saved model (ε={self.epsilon:.4f}, "
                  f"episodes={self.total_episodes_trained})")
        else:
            print("[DoubleDQN] No saved model found — starting fresh.")

    # ─────────────────────────────────────────────────────────────────────
    # Utilities
    # ─────────────────────────────────────────────────────────────────────

    def get_status(self) -> dict:
        """Return current agent status for the API."""
        return {
            "model_loaded": True,
            "device": str(self.device),
            "state_dim": self.state_dim,
            "action_dim": self.action_dim,
            "epsilon": round(self.epsilon, 6),
            "total_episodes_trained": self.total_episodes_trained,
            "replay_buffer_size": len(self.replay_buffer),
            "avg_recent_loss": (
                round(float(np.mean(self.training_losses[-100:])), 6)
                if self.training_losses
                else None
            ),
        }
