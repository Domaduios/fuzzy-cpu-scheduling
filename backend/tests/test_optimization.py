import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.data import SAMPLE_PROCESSES
from app.services.ga.chromosome import validate_chromosome
from app.services.optimization.aco import ACOConfig, run_aco
from app.services.optimization.pso import PSOConfig, decode_random_keys, run_pso
from app.services.scheduler import Proc


def _sample_procs() -> list[Proc]:
    return [Proc(*t) for t in SAMPLE_PROCESSES]


def test_pso_random_key_decoding_valid_permutation():
    pids = ["P1", "P2", "P3", "P4", "P5"]
    decoded = decode_random_keys([0.9, 0.1, 0.5, 0.1, 0.8], pids)
    assert validate_chromosome(decoded, pids)
    # Ties at 0.1 break deterministically by index (P2 before P4)
    assert decoded == ["P2", "P4", "P3", "P5", "P1"]


def test_pso_reproducibility_and_constraints():
    procs = _sample_procs()
    pids = [p.pid for p in procs]
    cfg = PSOConfig(swarm_size=20, iterations=25, seed=42)
    r1 = run_pso(procs, cfg)
    r2 = run_pso(procs, cfg)
    assert r1["best_chromosome"] == r2["best_chromosome"]
    assert r1["best_fitness"] == r2["best_fitness"]
    assert r1["history"] == r2["history"]
    assert validate_chromosome(r1["best_chromosome"], pids)
    assert validate_chromosome(r1["decoded_order"], pids)
    assert r1["history"][-1]["best_fitness"] >= r1["history"][0]["best_fitness"]
    assert set(r1["comparison_metrics"].keys()) == {"fuzzy", "priority", "fcfs", "pso"}


def test_aco_reproducibility_and_constraints():
    procs = _sample_procs()
    pids = [p.pid for p in procs]
    cfg = ACOConfig(num_ants=15, iterations=25, seed=42)
    r1 = run_aco(procs, cfg)
    r2 = run_aco(procs, cfg)
    assert r1["best_chromosome"] == r2["best_chromosome"]
    assert r1["best_fitness"] == r2["best_fitness"]
    assert r1["history"] == r2["history"]
    assert validate_chromosome(r1["best_chromosome"], pids)
    assert validate_chromosome(r1["decoded_order"], pids)
    assert r1["history"][-1]["best_fitness"] >= r1["history"][0]["best_fitness"]
    assert set(r1["comparison_metrics"].keys()) == {"fuzzy", "priority", "fcfs", "aco"}


def test_pso_aco_compare_api_endpoints(tmp_path, monkeypatch):
    from app.database import db as db_mod
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    test_db = tmp_path / "test_opt.db"
    engine = create_engine(f"sqlite:///{test_db}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db_mod.init_db(engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(db_mod, "engine", engine)
    app.dependency_overrides[db_mod.get_db] = override_get_db
    try:
        with TestClient(app) as client:
            # PSO run
            pso_res = client.post(
                "/api/optimization/pso/run",
                json={"dataset": "sample", "swarm_size": 16, "iterations": 15, "seed": 42},
            )
            assert pso_res.status_code == 201
            pso_data = pso_res.json()
            assert pso_data["algorithm"] == "pso"
            assert len(pso_data["decoded_order"]) == 12
            assert pso_data["runtime_ms"] >= 0.0

            # ACO run
            aco_res = client.post(
                "/api/optimization/aco/run",
                json={"dataset": "sample", "num_ants": 12, "iterations": 15, "seed": 42},
            )
            assert aco_res.status_code == 201
            aco_data = aco_res.json()
            assert aco_data["algorithm"] == "aco"
            assert len(aco_data["decoded_order"]) == 12

            # Unified list & filter
            all_runs = client.get("/api/optimization/runs")
            assert all_runs.status_code == 200
            assert len(all_runs.json()) == 2

            pso_only = client.get("/api/optimization/runs?algorithm=pso")
            assert pso_only.status_code == 200
            assert len(pso_only.json()) == 1

            # Compare GA vs PSO vs ACO
            cmp_res = client.post(
                "/api/optimization/compare",
                json={"dataset": "sample", "population_size": 16, "iterations": 15, "seed": 42},
            )
            assert cmp_res.status_code == 200
            cmp_data = cmp_res.json()
            assert set(cmp_data["baselines"].keys()) == {"fcfs", "priority", "fuzzy"}
            assert cmp_data["ga"]["metrics"]["avg_waiting"] > 0
            assert cmp_data["pso"]["metrics"]["avg_waiting"] > 0
            assert cmp_data["aco"]["metrics"]["avg_waiting"] > 0

            # Delete by unified ID
            del_res = client.delete(f"/api/optimization/runs/{pso_data['id']}")
            assert del_res.status_code == 204
            assert client.get(f"/api/optimization/runs/{pso_data['id']}").status_code == 404
    finally:
        app.dependency_overrides.clear()
