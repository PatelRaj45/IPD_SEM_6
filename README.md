# TurfX Run & Verification Guide

## Prerequisites
- PostgreSQL 13+
- Node.js 18+
- Python 3.10+

## Project Structure
- `Turfmate/Backend` — Node.js Express API, Socket.IO, PostgreSQL
- `ai_service` — Python FastAPI AI service (read-only DB access)
- `frontend` — React + Vite + Tailwind client

## Environment Variables

### Backend `.env`
- Database
  - `DB_HOST` — PostgreSQL host (e.g., `localhost`)
  - `DB_PORT` — PostgreSQL port (default `5432`)
  - `DB_USER` — PostgreSQL user
  - `DB_PASSWORD` — PostgreSQL password
  - `DB_NAME` — PostgreSQL database name (e.g., `turfmate`)
- JWT
  - `JWT_SECRET` — Access token signing secret
  - `JWT_EXPIRES_IN` — Access token TTL (e.g., `1h`)
  - `JWT_REFRESH_SECRET` — Refresh token signing secret
  - `JWT_REFRESH_EXPIRES_IN` — Refresh token TTL (e.g., `7d`)
- Integrations
  - `FRONTEND_URL` — Frontend origin for CORS (e.g., `http://localhost:5173`)
  - `SOCKET_CORS_ORIGIN` — Socket.IO CORS origin (e.g., `http://localhost:5173`)
  - `PYTHON_SERVICE_URL` — AI service URL (e.g., `http://localhost:8000`)
  - Razorpay (optional): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - Redis (optional): `REDIS_URL`, `REDIS_PASSWORD`
- Note: If you prefer a single connection string, you can set `DB_URL`, but current code uses the individual `DB_*` variables.

### AI Service `.env`
- Database
  - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- CORS
  - `FRONTEND_URL` — (e.g., `http://localhost:5173`)

### Frontend `.env`
- `VITE_API_URL` — Backend base URL (e.g., `http://localhost:5000`)

## Database Migrations
- Apply SQL migrations in `Turfmate/Backend/src/migrations/` (in order):
  - `001` → `...` → `015`
- Example (Windows/macOS/Linux using `psql`):
  - `psql -h %DB_HOST% -U %DB_USER% -d %DB_NAME% -f Turfmate/Backend/src/migrations/001_create_users.sql`
  - Repeat for all files up to `015_create_booking_participants.sql`

## Startup Commands

### Terminal 1 — AI Service
- `cd ai_service`
- `uvicorn main:app --reload --port 8000`

### Terminal 2 — Backend
- `cd Turfmate/Backend`
- Ensure `.env` configured
- Start server:
  - `npm run dev`
  - Or `node src/index.js`

### Terminal 3 — Frontend
- `cd frontend`
- Ensure `.env` configured
- `npm install`
- `npm run dev`
- Open `http://localhost:5173`

## How to Verify Features

1) Owner Registration & Turf Creation
- Navigate to `/register`
- Select `Owner`, create account
- Go to `/owner/dashboard`
- Add Venue via the form (name, location, price, description)
- Switch to “My Venues” to confirm creation

2) User Booking & Payment
- Logout or use a separate browser, register as `Player`
- Go to `/dashboard`
- “Book Turf”: select a turf, enter start/end times, create booking
- “My Bookings”: view your bookings
- Click “Pay Now” to create a mock payment order

3) Locker Room Chat & AI Scout
- From “My Bookings”, click “Locker Room” to open `/locker-room/:bookingId`
- Chat: messages appear in real-time within the room
- AI Scout: click “Find Teammates” to fetch recommended players
- Invite: click “Invite” to send a notification to selected users

4) Joining a Team via Code
- In Locker Room “Roster” panel, copy “Team Code” (first 8 chars of booking ID)
- Under `/dashboard` “Join Team” card, paste code and click “Join Squad`
- You should be redirected to `/locker-room/:bookingId`
- The Locker Room chat shows a “joined the squad” presence message

## Notes & Troubleshooting
- Ensure PostgreSQL is reachable and migrations are applied before starting services
- Backend must have `PYTHON_SERVICE_URL` pointing to AI service
- Frontend must have `VITE_API_URL` pointing to Backend
- If Socket.IO fails, verify `SOCKET_CORS_ORIGIN` and network ports 5000/8000/5173
- Razorpay integration works in stub mode without keys; with keys, webhook signature validation is enforced

## One-Click Startup (Windows Optional)
- Use `start-all.bat` in project root to launch all three services in separate terminals