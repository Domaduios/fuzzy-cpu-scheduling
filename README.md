# Fuzzy-Based CPU Scheduling System (AI312 – Fuzzy Systems, Mini Project 7)

## تشغيل سريع (بالعربي)
افتح تيرمينالين. **الأول (الباك إند):** ادخل مجلد `backend`، اعمل virtual environment، ثبّت المتطلبات، شغّل `python seed.py`، ثم `uvicorn app.main:app --port 8000`.
**التاني (الفرونت إند):** ادخل `frontend`، `npm install`، ثم `npm run dev`، وافتح http://localhost:5173. الأوامر الكاملة تحت.

## Purpose
A full-stack application that schedules CPU processes with a **Mamdani fuzzy inference system** (inputs: waiting time, process importance;
output: priority score), simulates it against **FCFS** and **conventional priority** scheduling, stores everything in **SQLite**,
visualises it (Gantt charts, comparisons) and generates an **academic PDF/DOCX report** from the real results.

## Features
Dashboard · process CRUD + CSV import + sample data · fuzzy configuration viewer (membership charts, rules) · run simulation ·
**Genetic Algorithm (GA)**, **Particle Swarm Optimization (PSO)**, **Ant Colony Optimization (ACO)**, and **GA vs PSO vs ACO Comparison** (convergence, runtime, Gantt charts, experiment history) ·
results with Gantt / sorting / filtering · algorithm comparison · interactive fuzzy-logic learning page · saved history, compare runs,
CSV/JSON export, PDF/DOCX report · light/dark theme · responsive layout.

## Stack
Frontend: React 19, Vite, TypeScript, Recharts, Lucide, React Router. Backend: Python 3.11+ (tested 3.12), FastAPI, Uvicorn, Pydantic, SQLAlchemy 2, NumPy,
ReportLab, matplotlib, python-docx. DB: SQLite. Tests: pytest + httpx.
The fuzzy engine is a transparent NumPy Mamdani implementation (scikit-fuzzy is intentionally not used – compatibility with current NumPy).

## Structure
```
fuzzy-cpu-scheduling/
  backend/  app/{api,core,database,models,schemas,services}  tests/  data/  reports/  seed.py  requirements.txt
  frontend/ src/{components,pages,services,hooks,types,styles}
  docs/     architecture.md  fuzzy_design.md  ga_optimization.md  presentation_outline.md (10 slides + 15 Q&A)
  artifacts/ figures/ results/ report/   (real generated outputs)
```

## Prerequisites
Python 3.11+ and Node.js 18+ (verified with Python 3.12, Node 22, npm 10).

## Backend setup
Ubuntu / Linux / macOS:
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # optional
python seed.py                  # creates data/fuzzy_cpu.db and loads 12 SAMPLE processes
uvicorn app.main:app --host 127.0.0.1 --port 8000
```
Windows PowerShell (same steps; not tested on Windows by the author):
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1      # if blocked: Set-ExecutionPolicy -Scope Process Bypass
pip install -r requirements.txt
copy .env.example .env
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8000
```
Tables are also created automatically at startup (`create_all`; no migrations).

## Frontend setup (second terminal)
```bash
cd frontend
cp .env.example .env        # Windows: copy .env.example .env   (VITE_API_BASE_URL=http://127.0.0.1:8000/api)
npm install
npm run dev
```

## URLs and paths
Frontend http://localhost:5173 · Backend http://127.0.0.1:8000 · Swagger http://127.0.0.1:8000/docs ·
Database `backend/data/fuzzy_cpu.db` · Reports `backend/reports/` (downloaded report: `fuzzy_cpu_scheduling_report.pdf`) · Figures `artifacts/figures/`.

## Typical workflow
Processes → *Load sample dataset* (or add/import CSV: `pid,arrival,burst,importance`) → Run Simulation → Results / Comparison →
History & Reports → enter your **student name and ID** → download PDF/DOCX. (Or set `STUDENT_NAME`/`STUDENT_ID` in `backend/.env`.)

## Tests
```bash
cd backend && source .venv/bin/activate && python -m pytest -q      # 58 tests (Fuzzy + GA/PSO/ACO + ANN)
cd frontend && npm run build                                         # type-check + production build
```
Tests use a temporary SQLite database; your data is never touched.

## Artificial Neural Network (ANN) Module (AI312 Chapter 5)
Complementary to the discrete process scheduling (Fuzzy, GA, PSO, ACO — with Optimization already completed and submitted separately), the ANN module performs supervised regression to predict system-wide **CPU user-mode utilization (%)** (`usr`) from 21 OS kernel activity counters.

* **Public Dataset**: Delve Computer Activity Database (`cpu_act`, OpenML ID `197`, `https://www.openml.org/d/197`) — 8,192 clean records, 21 numeric features, 0 missing values, 80/20 split (6,553 train / 1,639 unseen test).
* **Model Pipeline**: Leakage-free `StandardScaler` (fit on train only) + `MLPRegressor` (`hidden_layer_sizes=(64, 32)`, `activation='relu'`, `solver='adam'`, `alpha=0.001`, `early_stopping=True`).
* **Measured Test Performance**: `MAE = 1.9009%`, `MSE = 7.0518`, `RMSE = 2.6555%`, `R² = 0.976467`.
* **API Endpoints**: `GET /api/ann/status`, `POST /api/ann/train`, `POST /api/ann/predict`.
* **Frontend Route**: `/ann` (`ANNPrediction.tsx`) with training controls, loss curve, Actual vs. Predicted scatter plot, permutation importance, and live inference.

## Exports
Results page → CSV / JSON. History page → CSV, JSON, PDF, DOCX. API: `GET /api/simulations/{id}/export.csv|export.json|report.pdf|report.docx`.

## Troubleshooting
* **"Backend offline" in the top bar** – start uvicorn; check `VITE_API_BASE_URL` in `frontend/.env` and restart `npm run dev` after editing it.
* **CORS error** – the frontend origin must be in `CORS_ORIGINS` (default allows localhost/127.0.0.1:5173).
* **Port in use** – use `--port 8001` and update `VITE_API_BASE_URL`.
* **Reset database** – stop the backend, delete `backend/data/fuzzy_cpu.db`, run `python seed.py`.
* **PowerShell script blocked** – `Set-ExecutionPolicy -Scope Process Bypass`.

## Method notes and limitations
Non-preemptive single CPU; fuzzy scores are recomputed at every scheduling decision (waiting = clock − arrival). Ties: earlier arrival, then ID.
Conventional priority = round(importance), higher = higher priority. Utilization/throughput use the interval first arrival → last completion.
Fuzzy configuration is read-only in the UI (defined in `fuzzy_engine.py`). No preemption, I/O, multi-core or context-switch modelling.
Fuzzy scheduling is not guaranteed to beat the baselines; results depend on the workload.

## UI design system & NEXUS-7 Autonomous AI Pet
The frontend (**AetherSched AI**) uses a sidebar-free top horizontal navigation bar (`Navbar.tsx`) with an obsidian-neural dark theme (and crisp light-mode toggle), dedicated algorithm laboratories (`/aco`, `/ga`, `/pso`, `/fuzzy`, `/ann`), and **NEXUS-7**, a Shimeji-style autonomous AI robot pet (`src/nexus/pet/`, `NexusPetSprite.tsx`, `NexusPetOverlay.tsx`, `NexusPetSettings.tsx`, `NexusAssistant.tsx`):

* **Full-Viewport Shimeji Movement (`NexusMovementEngine.ts`)**: `requestAnimationFrame` physics engine roaming across the browser viewport (walking, running, jumping, double-jumping, dancing, breakdancing, spinning, tripping/recovering, edge peeking, sitting, stretching, sleeping), with drag-and-drop, fast-cursor dodging, resize clamping, and active-input avoidance.
* **7-Second Inactivity & Gemini Gesture Brain (`NexusBehaviorBrain.ts`)**: Detects 7s pointer inactivity (configurable) without interrupting typing, modals, or running algorithms, and requests structured JSON actions (`mode="pet_decision"` on `POST /api/nexus/chat`, schema-validated) from Google Gemini (`gemini-3.5-flash-lite`) or Local Assistant fallback.
* **12 Web Audio Sounds & Bilingual Voice (`NexusAudioController.ts`)**: Synthesizes walk, run, jump, landing, dance, attention, greeting, success, error, click, sleep, and wake tones (unlocked only after user interaction) plus optional English/Arabic SpeechSynthesis.
* **Visible Settings (`NexusPetSettings.tsx`)**: Dedicated labeled `NEXUS-7 Settings` dock button with Movement, Attention (7s threshold & cooldown), AI (`Real AI Mode` opt-in, `Test AI`), Sound (Master Mute, SFX, Voice, Volume, Test Sound), Appearance (Size, Area, Always-Visible, Sleep/Wake), and Privacy (Clear Chat, Reset All, Memory toggle).
* **Honest AI & Demo Modes**: Strictly distinguishes **Real AI (Gemini)**, **Local Assistant (Non-LLM)**, and **AI Unavailable**, while `App.tsx` truthfully displays `Demo Mode` using `localFuzzyBackend.ts` when the FastAPI backend is offline.
