"""
=============================================================================
 TurfMate AI Service — FastAPI Application
=============================================================================

 This is the main entry point for the TurfMate AI matchmaking service.
 It exposes two sets of endpoints:

 1. LEGACY ENDPOINTS (Gaussian similarity-based):
    - POST /predict   — Candidate ranking using bell-curve similarity
    - POST /train     — Adjust skill scores on accept/decline

 2. DOUBLE DQN ENDPOINTS (reinforcement learning-based):
    - POST /match         — AI-powered optimal team pairings
    - POST /train/dqn     — Trigger a DQN training session
    - GET  /model/status  — Current model performance metrics
    - GET  /metrics       — Full training metrics for dashboard

 The DQN system runs alongside the existing Gaussian approach, allowing
 the frontend to use either matchmaking strategy.
=============================================================================
"""

import os
import math
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import psycopg
from dotenv import load_dotenv
import numpy as np

# ── Double DQN Imports ──
from double_dqn import DoubleDQNAgent
from matchmaking_env import MatchmakingEnv, FEATURES_PER_PLAYER, NUM_AVAIL_SLOTS
from train import start_background_training, metrics as training_metrics

load_dotenv()

# ─────────────────────────────────────────────────────────────────────────────
# Database Configuration
# ─────────────────────────────────────────────────────────────────────────────

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "turfmate")

DSN = f"host={DB_HOST} port={DB_PORT} dbname={DB_NAME} user={DB_USER} password={DB_PASSWORD}"

# ─────────────────────────────────────────────────────────────────────────────
# FastAPI App Initialization
# ─────────────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="TurfX AI Service",
    description="Sports matchmaking powered by Double DQN reinforcement learning",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────────────────────────────────────
# Double DQN Agent Initialization
# ─────────────────────────────────────────────────────────────────────────────

# Default environment with 10 players
dqn_env = MatchmakingEnv(num_players=10)

# Initialize the agent — auto-loads saved weights if available
# state_dim now 170 (10 players * 17 features)
dqn_agent = DoubleDQNAgent(
    state_dim=dqn_env.state_dim,
    action_dim=dqn_env.action_dim,
    hidden_dim=128,
    lr=1e-3,
    gamma=0.99,
    epsilon_start=1.0,
    epsilon_end=0.01,
    epsilon_decay=0.995,
    buffer_capacity=10_000,
    batch_size=64,
    target_update_freq=10,
    model_dir="models",
)


# ─────────────────────────────────────────────────────────────────────────────
# Database Helper
# ─────────────────────────────────────────────────────────────────────────────

def get_db():
    """Create a synchronous connection — fully compatible with Windows."""
    return psycopg.connect(DSN)


# =============================================================================
#  SECTION 1: LEGACY ENDPOINTS (Gaussian Similarity)
# =============================================================================


class PredictInput(BaseModel):
    booking_id: str
    captain_id: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    skill_score: int
    city: Optional[str] = None
    confidence_score: float
    match_reason: str


@app.post("/predict", response_model=List[UserOut])
def predict_candidates(payload: PredictInput):
    """
    AI Matchmaking Engine — Gaussian Similarity + Location Boosting.

    Uses a Gaussian Probability Density Function (Bell Curve) to calculate
    how statistically close each candidate's skill score is to the group's
    mean skill level, then applies a 15% location synergy bonus for
    candidates in the same city as the turf.
    """
    conn = get_db()
    try:
        with conn.cursor() as cur:
            # 1. Fetch Booking's Turf City
            cur.execute(
                """
                SELECT t.city
                FROM bookings b
                JOIN turfs t ON b.turf_id = t.id
                WHERE b.id = %s
                """,
                (payload.booking_id,)
            )
            turf_res = cur.fetchone()
            turf_city = turf_res[0] if turf_res else "Unknown"

            # 2. Fetch Group Participants and Skill Scores
            cur.execute(
                """
                SELECT u.id, u.skill_score
                FROM users u
                WHERE u.id = %s OR u.id IN (
                    SELECT user_id FROM booking_participants WHERE booking_id = %s
                )
                """,
                (payload.captain_id, payload.booking_id)
            )
            participants = cur.fetchall()

        if not participants:
            raise HTTPException(status_code=404, detail="Booking or Captain not found")

        # ──────────────────────────────────────────────
        # Math: Mean (μ) and Standard Deviation (σ)
        # ──────────────────────────────────────────────
        scores = [float(p[1]) for p in participants]
        mu = sum(scores) / len(scores)
        variance = sum((s - mu) ** 2 for s in scores) / len(scores)
        sigma = math.sqrt(variance)
        sigma = max(sigma, 5.0)  # floor to avoid div-by-zero

        # 3. Find Candidate Users (exclude those already in the group)
        with conn.cursor() as cur:
            placeholders = ','.join(['%s'] * len(participants))
            excluded_ids = [p[0] for p in participants]

            cur.execute(
                f"""
                SELECT id, name, email, skill_score, city
                FROM users
                WHERE id NOT IN ({placeholders})
                  AND role = 'user'
                """,
                excluded_ids
            )
            rows = cur.fetchall()

        # ──────────────────────────────────────────────────────────
        # Heavy Math: Gaussian PDF Similarity (Bell Curve)
        # Formula:  similarity = exp( -(x - μ)² / (2σ²) ) × 100
        # ──────────────────────────────────────────────────────────
        candidates: List[UserOut] = []
        for r in rows:
            uid, name, email, skill_score, user_city = r
            skill_score = float(skill_score)

            exponent = -((skill_score - mu) ** 2) / (2 * (sigma ** 2))
            base_similarity = math.exp(exponent) * 100  # 0-100

            # Location Boosting: 15% bonus for same city
            is_same_city = user_city and turf_city and user_city.lower() == turf_city.lower()
            location_bonus = 15.0 if is_same_city else 0.0

            # Final: 85% Skill + 15% Location
            final_confidence = (base_similarity * 0.85) + location_bonus

            if final_confidence > 20.0:
                reason = "Excellent Match" if final_confidence > 80 else "Good Match"
                if is_same_city:
                    reason += " & Nearby"

                candidates.append(UserOut(
                    id=str(uid),
                    name=name,
                    email=email,
                    skill_score=int(skill_score),
                    city=user_city,
                    confidence_score=round(final_confidence, 2),
                    match_reason=reason
                ))

        candidates.sort(key=lambda x: x.confidence_score, reverse=True)
        return candidates
    finally:
        conn.close()


class TrainInput(BaseModel):
    captain_id: str
    invited_user_id: str
    action: str  # 'accepted' | 'declined'


@app.post("/train")
def train_connection(payload: TrainInput):
    if payload.action not in {"accepted", "declined"}:
        raise HTTPException(status_code=400, detail="Invalid action")

    delta = 5 if payload.action == "accepted" else -3

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET skill_score = GREATEST(75, skill_score + %s) WHERE id = %s",
                (delta, payload.captain_id),
            )
            cur.execute(
                "UPDATE users SET skill_score = GREATEST(75, skill_score + %s) WHERE id = %s",
                (delta, payload.invited_user_id),
            )
        conn.commit()
    finally:
        conn.close()

    return {"ok": True}


# =============================================================================
#  SECTION 2: DOUBLE DQN ENDPOINTS (Reinforcement Learning)
# =============================================================================


# ── Pydantic Models for DQN API ──

class PlayerInput(BaseModel):
    """Input schema for a single player in the /match endpoint."""
    player_id: Optional[int] = None
    skill: float = Field(..., ge=0.0, le=1.0, description="Normalized skill level [0,1]")
    availability: List[int] = Field(
        default=[1, 1, 1, 1],
        description="Binary availability for 4 time slots [Morning, Afternoon, Evening, Night]",
    )
    sport_index: int = Field(
        default=0, ge=0, le=4,
        description="Sport type index: 0=Cricket, 1=Football, 2=Badminton, 3=Tennis, 4=Basketball",
    )
    zone_index: int = Field(
        default=0, ge=0, le=3,
        description="Location zone: 0=North, 1=South, 2=East, 3=West",
    )
    performance: float = Field(default=0.5, ge=0.0, le=1.0, description="Performance history [0,1]")
    harmony: float = Field(default=0.5, ge=0.0, le=1.0, description="Team harmony score [0,1]")
    win_rate: float = Field(default=0.5, ge=0.0, le=1.0, description="Previous match results [0,1]")
    synergies: Optional[dict] = Field(default={}, description="Synergy scores with other players")


class MatchRequest(BaseModel):
    """Request body for POST /match."""
    players: List[PlayerInput] = Field(
        ..., min_length=2,
        description="List of available players to match (minimum 2)",
    )


class MatchPair(BaseModel):
    """A single matched pair in the response."""
    player_a_id: int
    player_b_id: int
    skill_diff: float
    match_quality: str
    reward: float


class MatchResponse(BaseModel):
    """Response body for POST /match."""
    pairings: List[MatchPair]
    total_reward: float
    unmatched_players: List[int]
    algorithm: str = "Double DQN"


class DQNTrainRequest(BaseModel):
    """Request body for POST /train/dqn."""
    num_episodes: int = Field(default=500, ge=1, le=10000, description="Number of training episodes")
    reset_metrics: bool = Field(default=True, description="Reset metrics before training")


# ── POST /match — AI-Powered Matchmaking ──

@app.post("/match", response_model=MatchResponse)
def match_players(request: MatchRequest):
    """
    Double DQN Matchmaking Endpoint.

    Accepts a list of available players with their attributes, runs the
    trained DQN agent to find optimal pairings, and returns the results.

    The agent uses its learned Q-values (exploitation) to select the
    best player pairs based on skill balance, availability alignment,
    sport preference, location proximity, and team harmony.
    """
    player_data = [p.model_dump() for p in request.players]
    num_players = len(player_data)

    # Create a temporary environment sized for this specific request
    temp_env = MatchmakingEnv(num_players=max(num_players, 10))
    state = temp_env.reset_with_players(player_data)

    # ── Run the agent in pure exploitation mode (ε = 0) ──
    pairings: List[MatchPair] = []
    total_reward = 0.0

    # Save and override epsilon for inference
    original_epsilon = dqn_agent.epsilon
    dqn_agent.epsilon = 0.0  # Pure greedy — no exploration during inference

    try:
        done = False
        max_steps = num_players // 2 + 1  # At most N/2 pairs possible

        for _ in range(max_steps):
            valid_actions = temp_env.get_valid_actions()
            if not valid_actions or done:
                break

            action = dqn_agent.select_action(state, valid_actions)
            next_state, reward, done, info = temp_env.step(action)

            if "error" not in info:
                skill_diff = info["skill_diff"]
                if skill_diff < 0.1:
                    quality = "Excellent"
                elif skill_diff < 0.3:
                    quality = "Good"
                elif skill_diff < 0.5:
                    quality = "Fair"
                else:
                    quality = "Poor"

                pairings.append(MatchPair(
                    player_a_id=info["player_a_id"],
                    player_b_id=info["player_b_id"],
                    skill_diff=round(skill_diff, 4),
                    match_quality=quality,
                    reward=round(reward, 4),
                ))
                total_reward += reward

            state = next_state
    finally:
        # Restore original epsilon
        dqn_agent.epsilon = original_epsilon

    return MatchResponse(
        pairings=pairings,
        total_reward=round(total_reward, 4),
        unmatched_players=temp_env.available_indices,
        algorithm="Double DQN",
    )


# ── POST /train/dqn — Trigger DQN Training ──

@app.post("/train/dqn")
def train_dqn(request: DQNTrainRequest):
    """
    Start a Double DQN training session in the background.

    Training runs in a separate thread so the API remains responsive.
    Use GET /metrics to monitor training progress.

    Returns immediately with training status.
    """
    success = start_background_training(
        agent=dqn_agent,
        env=dqn_env,
        num_episodes=request.num_episodes,
        reset_metrics=request.reset_metrics,
    )

    if not success:
        raise HTTPException(
            status_code=409,
            detail="Training is already in progress. Check GET /metrics for status.",
        )

    return {
        "status": "training_started",
        "num_episodes": request.num_episodes,
        "message": f"Training {request.num_episodes} episodes in background. "
                   f"Monitor progress at GET /metrics",
    }


# ── GET /model/status — Model Performance Info ──

@app.get("/model/status")
def model_status():
    """
    Return current model status including:
    - Whether the model is loaded
    - Current epsilon (exploration rate)
    - Total episodes trained
    - Device (CPU/GPU)
    - Replay buffer size
    - Recent average loss
    """
    return dqn_agent.get_status()


# ── GET /metrics — Full Training Metrics ──

@app.get("/metrics")
def get_metrics():
    """
    Return comprehensive training metrics for dashboard visualization.

    Includes:
    - Average reward (all-time and recent 100-episode window)
    - Reward variance and standard deviation
    - Convergence detection (whether and when the model converged)
    - Training loss history
    - Epsilon decay history
    - Data arrays for chart plotting
    """
    return training_metrics.get_summary()


# ── GET /health — Health Check ──

@app.get("/health")
def health():
    """Basic health check endpoint."""
    return {
        "status": "OK",
        "model_loaded": True,
        "device": str(dqn_agent.device),
        "episodes_trained": dqn_agent.total_episodes_trained,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Entry Point
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))