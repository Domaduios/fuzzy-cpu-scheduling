# Architecture

```
React + TypeScript (Vite, Recharts)  --HTTP/JSON-->  FastAPI (routes, Pydantic validation)
                                                         |-- services/fuzzy_engine.py   (Mamdani, NumPy)
                                                         |-- services/scheduler.py     (Fuzzy / Priority / FCFS simulator)
                                                         |-- services/evaluation.py    (run all algorithms + persist)
                                                         |-- services/report_generator.py (PDF + DOCX + figures)
                                                         `-- SQLAlchemy 2 --> SQLite (backend/data/fuzzy_cpu.db)
```
* Route handlers (`app/api/routes.py`) stay thin; business logic lives in `app/services`.
* Every simulation executes all three algorithms on the same snapshot of the dataset and stores: input snapshot,
  settings, per-process results (table `simulation_results`) and aggregate metrics/timelines (JSON columns of `simulation_runs`).
* Deleting processes never touches saved simulations (the dataset is stored as a snapshot).
* Tables: `processes`, `simulation_runs`, `simulation_results` (FK with cascade delete). Tables are created at startup with
  `create_all`; no migrations (limitation: schema changes require deleting the DB file or adding Alembic).
