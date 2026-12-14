# Interactive AI Information Kiosk (RAG + Avatar)

Full-screen college kiosk: idle attract screen → Text/Voice questions → animated avatar + on-screen answer cards → auto-reset after 45 s of inactivity.

**Stack:** React + Vite · FastAPI · PostgreSQL + pgvector · Anthropic (answers) · OpenAI (embeddings + Whisper STT) · ElevenLabs (TTS)

```
backend/   FastAPI app (app/), SQL schema (sql/), sample data (data/), tests (tests/)
frontend/  React kiosk UI (src/), canvas avatar, Web Audio capture + lip-sync
docker-compose.yml   Postgres 16 + pgvector
```

## Run it

```powershell
# 1. Database
docker compose up -d

# 2. Backend (from repo root)
copy .env.example .env            # add API keys (optional, see "Offline demo mode")
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m scripts.ingest_sample      # loads data/sample_records.json
.venv\Scripts\uvicorn app.main:app --reload --port 8000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                         # http://localhost:5173
```

**Every day after that:** just run `.\start.ps1` from the repo root. It starts Docker Desktop and the database, launches the backend and frontend in two windows, and opens the browser. Close those two windows to stop the kiosk. (`http://localhost:5173` only works while they are running.)

For the real kiosk: `npm run build`, then launch Chrome/Edge with `--kiosk http://localhost:5173` (add `--use-fake-ui-for-media-stream` or pre-grant the mic permission).

## Non-negotiable behaviours and where they live

| Constraint | Implementation |
|---|---|
| Answer only from non-expired records | `retrieval.search_active` filters `effective_date <= today <= expiry_date` in SQL; only those rows reach the LLM |
| Refuse instead of guessing | `rag.build_answer`: if nothing clears `MIN_SIMILARITY` the LLM is **never called**; if the model says `answerable: false` we also refuse |
| Direct to the physical office | `rag.refusal`: routes to the best-matching *expired* record's office, else `FALLBACK_OFFICE` |
| Spoken-friendly (2–4 sentences) | `llm.SYSTEM_PROMPT`; room/hours/deadlines shown as cards built from DB fields, not model text |
| Text always shown; mic fallback | `App.jsx`: transcript + answer always rendered; any mic/STT failure opens text input instantly; TTS failure falls back to browser speech |
| 45 s auto-reset | `useIdleReset` (paused while listening/thinking/speaking); reset clears all exchange state |
| Anonymized logs | `query_logs` stores no session/IP; emails & long numbers scrubbed (`logging_db.scrub`) |

## API

- `POST /api/chat` `{message}` → `{answer, answered, cards[], fallback_office}`
- `POST /api/voice-chat` multipart `audio` → same + `transcript`, `audio_base64`, `audio_mime` (422 `stt_failed` ⇒ UI falls back to text)
- `POST /api/ingest` (header `X-Admin-Key`) `{records:[…]}` — upserts records in the standard schema and embeds them
- `GET /api/health` — shows which providers are active

## Offline demo mode

With no API keys the app still runs: hashed-word embeddings + extractive answers (first sentences of the best record). Voice STT is unavailable (UI falls back to text); the avatar speaks via browser `speechSynthesis`. **Embeddings from offline and OpenAI modes are not interchangeable — re-run ingestion after adding keys.**

## Tests

```powershell
cd backend; .venv\Scripts\python -m pytest
```

## Next steps (post-demo)

Swap the canvas avatar for Rive/Live2D (same `{state, ampRef}` interface) · streaming TTS for lower latency · admin UI for records · hardware kiosk lockdown (Windows assigned access / Chrome kiosk policy).
