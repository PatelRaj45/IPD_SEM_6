import os
import asyncio
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from psycopg_pool import AsyncConnectionPool
from dotenv import load_dotenv

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "turfmate")

app = FastAPI(title="TurfX AI Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL", "http://localhost:5173")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pool: Optional[AsyncConnectionPool] = None


@app.on_event("startup")
async def startup():
    global pool
    dsn = f"host={DB_HOST} port={DB_PORT} dbname={DB_NAME} user={DB_USER} password={DB_PASSWORD}"
    pool = AsyncConnectionPool(conninfo=dsn, max_size=5, open=True)


@app.on_event("shutdown")
async def shutdown():
    global pool
    if pool:
        await pool.close()


class PredictInput(BaseModel):
    booking_id: str
    captain_id: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    skill_score: int
    score_diff: int


@app.post("/predict", response_model=List[UserOut])
async def predict_candidates(payload: PredictInput):
    if not pool:
        raise HTTPException(status_code=500, detail="DB pool not initialized")

    async with pool.connection() as conn:
        async with conn.cursor() as cur:
            await cur.execute("SELECT id, skill_score FROM users WHERE id = %s", (payload.captain_id,))
            captain = await cur.fetchone()
        if not captain:
            raise HTTPException(status_code=404, detail="Captain not found")

        # Exclude members already in teams led by captain
        async with conn.cursor() as cur:
            await cur.execute(
                """
                SELECT u.id, u.name, u.email, u.skill_score
                FROM users u
                WHERE u.id <> %s
                  AND NOT EXISTS (
                    SELECT 1
                    FROM team_members tm
                    JOIN teams t ON tm.team_id = t.id
                    WHERE t.captain_id = %s AND tm.user_id = u.id
                  )
                """,
                (payload.captain_id, payload.captain_id),
            )
            rows = await cur.fetchall()

        cap_score = captain[1]
        candidates: List[UserOut] = []
        for r in rows:
            diff = abs(int(r[3]) - int(cap_score))
            if diff <= 200:
                candidates.append(UserOut(id=str(r[0]), name=r[1], email=r[2], skill_score=int(r[3]), score_diff=diff))

        candidates.sort(key=lambda x: x.score_diff)
        return candidates


class TrainInput(BaseModel):
    captain_id: str
    invited_user_id: str
    action: str  # 'accepted' | 'declined'


@app.post("/train")
async def train_connection(payload: TrainInput):
    if payload.action not in {"accepted", "declined"}:
        raise HTTPException(status_code=400, detail="Invalid action")

    if not pool:
        raise HTTPException(status_code=500, detail="DB pool not initialized")

    delta_captain = 5 if payload.action == "accepted" else -3
    delta_invited = 5 if payload.action == "accepted" else -3

    async with pool.connection() as conn:
        async with conn.cursor() as cur:
            await cur.execute("BEGIN")
            await cur.execute(
                "UPDATE users SET skill_score = GREATEST(800, LEAST(2400, skill_score + %s)) WHERE id = %s",
                (delta_captain, payload.captain_id),
            )
            await cur.execute(
                "UPDATE users SET skill_score = GREATEST(800, LEAST(2400, skill_score + %s)) WHERE id = %s",
                (delta_invited, payload.invited_user_id),
            )
            await cur.execute("COMMIT")

    return {"ok": True}


@app.get("/health")
async def health():
    return {"status": "OK"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))