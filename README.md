<div align="center">

# AetherSched AI

### Intelligent CPU Scheduling Optimization, Neural Workload Prediction & Autonomous AI Companion

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-0ea5e9?style=for-the-badge&logo=vercel)](https://fuzzy-cpu-scheduling-demo.vercel.app/)
[![React 19](https://img.shields.io/badge/React-19-2563eb?style=for-the-badge&logo=react)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12-059669?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com/)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-MLPRegressor-f59e0b?style=for-the-badge&logo=scikitlearn)](https://scikit-learn.org/)
[![Gemini AI](https://img.shields.io/badge/Gemini-3.5_Flash_Lite-8b5cf6?style=for-the-badge&logo=google)](https://ai.google.dev/)

**AI312 – Computational Intelligence (Fall 2026)** · Non-Preemptive CPU Scheduling (FCFS, Priority, Mamdani FIS, GA, PSO, ACO) · Supervised ANN Regression (`cpu_act`, OpenML #197) · Shimeji-Style **NEXUS-7** Autonomous AI Companion

[Open Live Demo](https://fuzzy-cpu-scheduling-demo.vercel.app/) · [View Repository](https://github.com/Domaduios/fuzzy-cpu-scheduling) · [Defense Guide PDF](FINAL_DELIVERY/AetherSched_AI_Complete_Defense_Guide.pdf)

<br/>

<img src="docs/assets/screenshots/01_homepage_hero.png" alt="AetherSched AI Overview & NEXUS-7 Hero" width="880" />

<br/>

<img src="docs/assets/nexus7_demo.gif" alt="NEXUS-7 Shimeji-Style Autonomous Movement, Dancing & 7s Attention Demo" width="760" />

</div>

---

## Live Demo

- **Production Web Application**: [https://fuzzy-cpu-scheduling-demo.vercel.app/](https://fuzzy-cpu-scheduling-demo.vercel.app/)
- **Interactive Pages**:
  - Overview & KPIs: `/`
  - Process Management: `/processes`
  - Classical & Fuzzy Runner: `/run` · Fuzzy Lab: `/fuzzy` · Results & Gantt: `/results`
  - Metaheuristic Optimizers: `/ga` · `/pso` · `/aco` · `/opt-compare`
  - Neural Network Laboratory: `/ann`
  - Learning & History: `/learn` · `/history`
- **NEXUS-7 AI Companion**: Roams freely across the viewport with real-time **Google Gemini** (`gemini-3.5-flash-lite`) support via `/api/nexus/status` and `/api/nexus/chat`, plus an honest **Local Assistant (Non-LLM)** fallback.

---

## Screenshots Gallery

### Core Scheduling & Classical Baselines

| Homepage & Dual-Phase Overview | Process Management & CSV Import |
| :---: | :---: |
| <img src="docs/assets/screenshots/01_homepage_hero.png" width="420" /> | <img src="docs/assets/screenshots/02_processes.png" width="420" /> |
| **Run Simulation (`/run`)** | **Results & Gantt Timeline (`/results`)** |
| <img src="docs/assets/screenshots/04_run_simulation.png" width="420" /> | <img src="docs/assets/screenshots/05_results_gantt.png" width="420" /> |

### Computational Intelligence Laboratories

| Mamdani Fuzzy Inference (`/fuzzy`) | Baseline Comparison (`/compare`) |
| :---: | :---: |
| <img src="docs/assets/screenshots/03_fuzzy_mamdani.png" width="420" /> | <img src="docs/assets/screenshots/06_baseline_comparison.png" width="420" /> |
| **Genetic Algorithm (`/ga`)** | **Particle Swarm Optimization (`/pso`)** |
| <img src="docs/assets/screenshots/07_ga_optimization.png" width="420" /> | <img src="docs/assets/screenshots/08_pso_optimization.png" width="420" /> |
| **Ant Colony Optimization (`/aco`)** | **GA vs PSO vs ACO Comparison (`/opt-compare`)** |
| <img src="docs/assets/screenshots/09_aco_optimization.png" width="420" /> | <img src="docs/assets/screenshots/10_optimizer_comparison.png" width="420" /> |
| **ANN Neural Laboratory (`/ann`)** | **History & Academic Exports (`/history`)** |
| <img src="docs/assets/screenshots/11_ann_laboratory.png" width="420" /> | <img src="docs/assets/screenshots/14_history_reports.png" width="420" /> |

### NEXUS-7 Autonomous AI Pet & Responsive Mobile UI

| 7-Second Inactivity Roam & Speech Bubble | Mid-Viewport Dance Gesture |
| :---: | :---: |
| <img src="docs/assets/screenshots/20_pet_roam_and_bubble.png" width="420" /> | <img src="docs/assets/screenshots/21_pet_dance_gesture.png" width="420" /> |
| **NEXUS-7 Bilingual Chat (English / Arabic)** | **Labeled Pet, AI & Audio Settings** |
| <img src="docs/assets/screenshots/17_nexus_chat_ar.png" width="420" /> | <img src="docs/assets/screenshots/22_pet_settings_full.png" width="420" /> |
| **Mobile Overview (`390x844`)** | **Mobile NEXUS-7 Roaming (`390x844`)** |
| <img src="docs/assets/screenshots/15_mobile_homepage.png" width="260" /> | <img src="docs/assets/screenshots/23_pet_mobile.png" width="260" /> |

---

## Key Features

- **Six CPU Scheduling Strategies**: FCFS, Conventional Static Priority, 9-Rule Mamdani Fuzzy Inference System (FIS), Permutation Genetic Algorithm (GA), Random-Key Particle Swarm Optimization (PSO), and Ant Colony Optimization (ACO) evaluated on an identical single-CPU non-preemptive simulation engine.
- **Supervised Neural Workload Prediction**: Leakage-free `StandardScaler` + `MLPRegressor(64, 32)` trained on the public **Delve `cpu_act`** dataset (OpenML `#197`, 8,192 rows, 21 OS kernel counters) achieving **`R² = 0.9758`** on 1,639 unseen test samples.
- **NEXUS-7 Shimeji-Style AI Companion**: Full-viewport autonomous robot pet with `requestAnimationFrame` physics, 30+ gestures, 7-second pointer inactivity detection with session-level deduplication, cursor dodging, drag-and-drop, input avoidance, 12 synthesized Web Audio tones, bilingual English/Arabic SpeechSynthesis, and server-side **Gemini** integration.
- **Academic & Export Suite**: Interactive Gantt charts, convergence curves, permutation feature importance, and one-click CSV, JSON, PDF, and DOCX report exports.

---

## Scheduling Problem Explained

Each process $P_i$ is defined by Arrival Time $A_i \ge 0$, Burst Time $B_i > 0$, and Importance $I_i \in [0, 10]$. On a single non-preemptive CPU:

$$S_i \ge \max(\text{clock}, A_i), \quad C_i = S_i + B_i, \quad W_i = S_i - A_i, \quad T_i = C_i - A_i$$

- **Primary Optimization Objective**: Minimize Average Waiting Time $f(x) = \frac{1}{n}\sum_{i=1}^n W_i$, mapped to maximization fitness $F(x) = \frac{1}{1 + f(x)} \in (0, 1]$.
- **Feasible Region**: All $n!$ valid permutations of process IDs where every process executes **exactly once**.

---

## Classical Scheduling Algorithms

- **FCFS (First-Come, First-Served)**: Dispatches jobs strictly by earliest $(A_i, \text{pid})$. Starvation-free, but suffers from the convoy effect (`38.3333` avg wait on the 12-process benchmark).
- **Conventional Priority Scheduling**: Assigns static priority $\text{round}(I_i)$ (higher wins; ties broken by arrival then ID). Improves avg wait to `36.3333`, but risks starvation for low-importance jobs.

---

## Fuzzy Mamdani Logic

Implemented in `backend/app/services/fuzzy_engine.py`:
- **Inputs**: `waiting_time` $\in [0, 100]$ (`Short`, `Medium`, `Long`) and `importance` $\in [0, 10]$ (`Low`, `Medium`, `High`).
- **Output**: `priority_score` $\in [0, 100]$ (`Very Low`, `Low`, `Medium`, `High`, `Very High`).
- **Inference**: 9 monotone IF–THEN rules with `min` implication, `max` aggregation, and centroid defuzzification (`0.5` step). Dynamic aging recalculates waiting time at every decision point, preventing starvation and lowering avg wait to `35.8333`.

---

## Genetic Algorithm

Implemented in `backend/app/services/ga/`:
- **Representation**: Permutation chromosomes validated/repaired by `validate_chromosome` and `repair_chromosome`.
- **Operators**: Tournament (`k=3`) or Roulette selection, **Order Crossover (OX1)**, **Swap Mutation**, and **Elitism** (`E=2`).
- **10-Seed Benchmark**: `30.4167` mean avg waiting time (`112.62 ms` mean runtime).

---

## Particle Swarm Optimization

Implemented in `backend/app/services/optimization/pso/engine.py`:
- **Random-Key Encoding**: Continuous position $x_i \in [0, 1]^n$ and velocity $v_i \in [-v_{\max}, v_{\max}]^n$, decoded via `argsort(x_i)` into guaranteed duplicate-free permutations.
- **Updates**: Inertia $\omega = 0.7$, cognitive $c_1 = 1.5$, social $c_2 = 1.5$, reflecting boundary damping ($v \leftarrow -0.5 v$).
- **10-Seed Benchmark**: `30.4167` mean avg waiting time (`97.30 ms` mean runtime — fastest optimizer).

---

## Ant Colony Optimization

Implemented in `backend/app/services/optimization/aco/engine.py`:
- **Tour Construction**: Ants select unvisited processes probabilistically with $p_{i,j} \propto \tau_{i,j}^\alpha \cdot \eta_j^\beta$, where heuristic desirability $\eta_j = \frac{1}{\max(1, B_j + 0.25 A_j)}$.
- **Pheromone Update**: Evaporation $\tau \leftarrow (1 - \rho)\tau$ ($\rho = 0.3$) and fitness-proportional deposit $Q \cdot F(x)$ ($Q = 10$), clamped to $[0.01, 20.0]$.
- **10-Seed Benchmark**: `30.5417` mean avg waiting time (`30.5000` best, `124.86 ms` mean runtime).

---

## Optimization Comparison

Evaluated on the identical 12-process benchmark (`Makespan = 136.0`, `CPU Utilization = 85.29%` across all permutations):

| Method | Best Avg Wait | Mean Avg Wait (10 Seeds) | Mean Turnaround | Mean Runtime |
| :--- | :---: | :---: | :---: | :---: |
| **FCFS** | `38.3333` | `38.3333` | `48.0000` | Deterministic |
| **Conventional Priority** | `36.3333` | `36.3333` | `46.0000` | Deterministic |
| **Mamdani Fuzzy (9 Rules)** | `35.8333` | `35.8333` | `45.5000` | Deterministic |
| **Genetic Algorithm (OX1)** | `30.4167` | `30.4167` | `40.0833` | `112.62 ms` |
| **Particle Swarm (Random-Key)** | `30.4167` | `30.4167` | `40.0833` | `97.30 ms` |
| **Ant Colony Optimization** | `30.5000` | `30.5417` | `40.2083` | `124.86 ms` |

---

## ANN Prediction

Implemented in `backend/app/services/ann/`:
- **Dataset**: Delve Computer Activity Database (`cpu_act`, OpenML ID `197`), 8,192 clean rows, 21 numeric OS kernel features, 0 missing values.
- **Pipeline**: 80/20 split (`seed=42`, `6,553` train / `1,639` unseen test) **before** fitting `StandardScaler` and training-median imputation, followed by `MLPRegressor(hidden_layer_sizes=(64, 32), activation='relu', solver='adam', alpha=0.001, learning_rate_init=0.001, early_stopping=True)`.
- **Measured Evaluation**:

| Split | Samples | MAE | MSE | RMSE | R² |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Train** | `6,553` | `1.7884%` | `5.7523` | `2.3984%` | `0.983478` |
| **Unseen Test** | `1,639` | `1.9533%` | `7.2573` | `2.6939%` | `0.975782` |

---

## NEXUS-7 Autonomous AI Companion

NEXUS-7 is an original Shimeji-style autonomous companion living inside the browser viewport:
- **Full-Viewport Movement (`NexusMovementEngine.ts`)**: Roams smoothly via `requestAnimationFrame` with safe bounds clamping, resize recovery, drag-and-drop with landing squash-and-stretch, fast-cursor dodging, and active-input avoidance.
- **Event-Driven Speech & Cooldown Lifecycle (`NexusBehaviorBrain.ts`, `NexusAudioController.ts`)**:
  - 7-second pointer inactivity triggers **at most once** per inactivity session (`sessionHandled` resets only on meaningful new user activity, never on robot motion).
  - Enforces unique `eventId` deduplication, `45s` attention cooldown, `120s` same-message cooldown, `20s` AI decision cooldown, and a strict speech lifecycle (`idle → queued → speaking → completed | cancelled | interrupted | failed`).
- **Server-Side Gemini Decisions (`mode="pet_decision"`)**: Validates Gemini (`gemini-3.5-flash-lite`) structured JSON against allowed gesture/movement/emotion/sound enums without exposing API keys to the browser, falling back cleanly to **Local Assistant (Non-LLM)** when opted out or offline.
- **12 Synthesized Sounds & Bilingual Voice**: Web Audio API tones for walk, run, jump, landing, dance, attention, greeting, success, error, click, sleep, and wake, plus English/Arabic SpeechSynthesis and a labeled `NEXUS-7 Settings` drawer.

---

## System Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript Frontend<br/>13 Routes · Recharts · Gantt"] -->|"REST /api/*"| API["FastAPI Backend / Vercel Function"]
    UI <-->|"Viewport Pose, Drag, Cursor, 7s Idle"| PET["NEXUS-7 Pet & Movement Engine<br/>NexusMovementEngine · GestureRegistry"]
    PET <-->|"Session-Deduped Events"| BRAIN["NexusBehaviorBrain<br/>Local Assistant or Real AI"]
    BRAIN -->|"POST /api/nexus/chat<br/>(No Keys in Browser)"| API
    API --> SCHED["Schedulers & Optimizers<br/>FCFS · Priority · Fuzzy · GA · PSO · ACO"]
    API --> ANN["ANN Pipeline<br/>StandardScaler + MLPRegressor"]
    API --> DB[("SQLite / SQLAlchemy")]
    API -->|"Server-Side GEMINI_API_KEY"| GEMINI["Google Gemini API<br/>(gemini-3.5-flash-lite)"]
```

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Recharts 3, Lucide Icons, Web Audio API, SpeechSynthesis |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, SQLite, NumPy, Pandas, scikit-learn, ReportLab, python-docx |
| **AI Provider** | Server-side Google Gemini REST (`gemini-3.5-flash-lite`) or OpenAI-compatible endpoint |
| **Deployment & QA** | Vercel (Frontend + `/api/nexus` Serverless Function), pytest, Node `--test`, Headless Edge CDP |

---

## Project Structure

```text
fuzzy-cpu-scheduling/
├── backend/
│   ├── app/
│   │   ├── api/              # FastAPI routes (scheduling, GA/PSO/ACO, ANN, /api/nexus)
│   │   ├── core/             # Config & SQLAlchemy DB setup
│   │   └── services/         # fuzzy_engine, ga/, optimization/pso & aco, ann/, exports
│   ├── data/ann/             # OpenML #197 dataset_info, ann_evaluation.json, trained joblib
│   └── tests/                # 66 automated pytest tests
├── frontend/
│   ├── api/nexus.ts          # Vercel serverless proxy for /api/nexus/status & /api/nexus/chat
│   ├── src/
│   │   ├── components/       # Navbar, Gantt, NexusPetSprite, NexusPetOverlay, NexusPetSettings, NexusAssistant
│   │   ├── nexus/            # Brain, memory, context, localBrain, knowledge, pet/ engine & tests
│   │   ├── pages/            # All 13 application routes
│   │   └── services/         # api.ts + deterministic localFuzzyBackend.ts fallback
│   └── public/               # Static ann_evaluation.json snapshot
├── docs/assets/              # README GIF & verified screenshots
└── FINAL_DELIVERY/           # University Defense Guide (PDF & DOCX) + screenshot archive
```

---

## Installation and Setup

```bash
# 1. Clone repository
git clone https://github.com/Domaduios/fuzzy-cpu-scheduling.git
cd fuzzy-cpu-scheduling

# 2. Backend setup
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows (or: source .venv/bin/activate on Linux/macOS)
pip install -r requirements.txt
python seed.py

# 3. Frontend setup
cd ../frontend
npm install
```

---

## Environment Variables

Create `backend/.env` (never commit `.env` files to Git):

```env
DATABASE_URL=sqlite:///./data/fuzzy_cpu.db
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
NEXUS_AI_PROVIDER=gemini
NEXUS_GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_API_KEY=your_server_side_gemini_key
```

Optional for frontend (`frontend/.env`):
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

---

## Backend API Overview

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | Backend health check |
| `GET/POST /api/processes` | Process dataset CRUD & CSV import |
| `POST /api/simulations/run` | Run FCFS, Priority, and Mamdani Fuzzy |
| `POST /api/optimization/{ga\|pso\|aco}/run` | Run GA, PSO, or ACO optimization |
| `POST /api/optimization/compare` | Side-by-side GA vs PSO vs ACO comparison |
| `GET /api/ann/status` · `POST /api/ann/{train\|predict}` | ANN metrics, retraining, and live CPU utilization inference |
| `GET /api/nexus/status` · `POST /api/nexus/chat` | Server-side AI status, chat, and `pet_decision` endpoint |

---

## Running Tests

```bash
# Backend pytest suite (66 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend NEXUS-7 AI & Pet engine unit tests (12 tests)
cd ../frontend
node --test src/nexus/brain.test.ts
node --test src/nexus/pet/pet.test.ts

# TypeScript check + production build
npm run build
```

---

## Running Locally

```bash
# Terminal 1 — FastAPI Backend (http://127.0.0.1:8000)
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Vite Frontend (http://127.0.0.1:5173)
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Production Deployment

- **Frontend + `/api/nexus`**: Deployed on Vercel at [https://fuzzy-cpu-scheduling-demo.vercel.app/](https://fuzzy-cpu-scheduling-demo.vercel.app/) with `GEMINI_API_KEY` stored as an encrypted Vercel Production Secret.
- **Static Demo Mode**: When `VITE_API_BASE_URL` points to an unreachable local backend on static hosting, `localFuzzyBackend.ts` deterministically executes FCFS, Priority, Fuzzy, GA, PSO, and ACO in the browser while `/ann` displays the verified static evaluation snapshot (`ann_evaluation.json`).

---

## Documentation and Defense Guide

- **Complete Defense Guide (PDF)**: [FINAL_DELIVERY/AetherSched_AI_Complete_Defense_Guide.pdf](FINAL_DELIVERY/AetherSched_AI_Complete_Defense_Guide.pdf)
- **Complete Defense Guide (DOCX)**: [FINAL_DELIVERY/AetherSched_AI_Complete_Defense_Guide.docx](FINAL_DELIVERY/AetherSched_AI_Complete_Defense_Guide.docx)

---

## Limitations and Demo Mode

- Single-core non-preemptive CPU model (no multi-core migration or context-switch overhead).
- Live ANN retraining/inference (`POST /api/ann/train`, `POST /api/ann/predict`) requires the Python FastAPI backend; static Vercel hosting serves the verified evaluation snapshot.
- `Demo Mode` is always labeled truthfully in the navbar and never pretends to be a live FastAPI server; likewise, `Local Assistant (Non-LLM)` never pretends to be Gemini.

---

## Future Improvements

- Multi-core and preemptive (SRTF / Round-Robin) scheduling support.
- Joint Fuzzy-GA membership tuning.
- Remote Python FastAPI hosting for live ANN retraining in production.

---

## Contributors / Credits

**AI312 – Computational Intelligence (Fall 2026)**

| # | Team Member | Student ID |
| :---: | :--- | :---: |
| 1 | **Domaduios Youssef Farag** | `24030159` |
| 2 | **Nada Magdy Mahmoud** | `24030024` |
| 3 | **Youssef Adel Alsadek** | `24030021` |
