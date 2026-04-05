import os
import math
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import psycopg
from dotenv import load_dotenv

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "turfmate")

DSN = f"host={DB_HOST} port={DB_PORT} dbname={DB_NAME} user={DB_USER} password={DB_PASSWORD}"

app = FastAPI(title="TurfX AI Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    """Create a synchronous connection — fully compatible with Windows."""
    return psycopg.connect(DSN)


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


@app.get("/health")
def health():
    return {"status": "OK"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))