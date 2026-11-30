import random
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.data import SAMPLE_PROCESSES
from app.services.ga.chromosome import (
    create_chromosome,
    decode_schedule,
    repair_chromosome,
    validate_chromosome,
)
from app.services.ga.crossover import order_crossover
from app.services.ga.elitism import select_elites
from app.services.ga.engine import GAConfig, population_diversity, run_ga
from app.services.ga.fitness import compute_objective, evaluate_chromosome, objective_to_fitness
from app.services.ga.mutation import swap_mutation
from app.services.ga.selection import roulette_selection, select_parent, tournament_selection
from app.services.scheduler import Proc


def _sample_procs() -> list[Proc]:
    return [Proc(*t) for t in SAMPLE_PROCESSES]


def test_chromosome_creation_and_validation():
    pids = ["P1", "P2", "P3", "P4", "P5"]
    rng = random.Random(42)
    chrom = create_chromosome(pids, rng)
    assert validate_chromosome(chrom, pids)
    assert not validate_chromosome(["P1", "P1", "P3", "P4", "P5"], pids)
    assert not validate_chromosome(["P1", "P2", "P3"], pids)
    assert not validate_chromosome(["P1", "P2", "P3", "P4", "PX"], pids)


def test_chromosome_repair():
    expected = ["P1", "P2", "P3", "P4"]
    broken = ["P2", "P2", "PX", "P4"]
    repaired = repair_chromosome(broken, expected, random.Random(1))
    assert validate_chromosome(repaired, expected)
    assert repaired[0] == "P2"
    assert repaired[1] == "P4"


def test_decode_and_scheduling_constraints():
    procs = _sample_procs()
    pids = [p.pid for p in procs]
    chrom = create_chromosome(pids, random.Random(7))
    sim = decode_schedule(chrom, procs)
    results = sim["results"]
    assert len(results) == len(procs)
    assert {r.pid for r in results} == set(pids)
    prev_end = -1.0
    for r in results:
        assert r.start >= r.arrival
        assert r.start >= prev_end
        assert pytest.approx(r.completion) == r.start + r.burst
        assert pytest.approx(r.turnaround) == r.completion - r.arrival
        assert pytest.approx(r.waiting) == r.turnaround - r.burst
        prev_end = r.completion


def test_fitness_monotonicity():
    assert objective_to_fitness(0.0) == 1.0
    assert objective_to_fitness(10.0) > objective_to_fitness(20.0) > 0.0
    procs = _sample_procs()
    eval_res = evaluate_chromosome([p.pid for p in procs], procs, objective="avg_waiting")
    assert eval_res["objective"] == compute_objective(eval_res["simulation"], "avg_waiting")
    assert pytest.approx(eval_res["fitness"]) == objective_to_fitness(eval_res["objective"])


def test_selection_operators():
    pop = [["P1", "P2", "P3"], ["P3", "P2", "P1"], ["P2", "P1", "P3"]]
    fits = [0.1, 0.9, 0.2]
    rng = random.Random(123)
    t_win = tournament_selection(pop, fits, rng, tournament_size=3)
    assert t_win == ["P3", "P2", "P1"]
    r_win = roulette_selection(pop, fits, rng)
    assert r_win in pop
    assert select_parent(pop, fits, "tournament", rng, tournament_size=2) in pop
    assert select_parent(pop, fits, "roulette", rng) in pop


def test_order_crossover_preserves_permutation():
    pids = [f"P{i}" for i in range(1, 13)]
    rng = random.Random(99)
    for _ in range(30):
        p1 = create_chromosome(pids, rng)
        p2 = create_chromosome(pids, rng)
        c1, c2 = order_crossover(p1, p2, rng)
        assert validate_chromosome(c1, pids)
        assert validate_chromosome(c2, pids)


def test_swap_mutation_preserves_permutation():
    pids = ["P1", "P2", "P3", "P4", "P5"]
    rng = random.Random(11)
    unchanged, did0 = swap_mutation(pids, 0.0, rng)
    assert not did0 and unchanged == pids
    mutated, did1 = swap_mutation(pids, 1.0, rng)
    assert did1
    assert validate_chromosome(mutated, pids)
    assert mutated != pids


def test_elitism_preserves_best():
    pop = [["A", "B"], ["B", "A"], ["C", "D"], ["D", "C"]]
    fits = [0.2, 0.95, 0.5, 0.85]
    elites = select_elites(pop, fits, 2)
    assert elites == [["B", "A"], ["D", "C"]]
    assert select_elites(pop, fits, 0) == []


def test_ga_reproducibility_and_convergence():
    procs = _sample_procs()
    cfg = GAConfig(population_size=20, generations=25, seed=42)
    r1 = run_ga(procs, cfg)
    r2 = run_ga(procs, cfg)
    assert r1["best_chromosome"] == r2["best_chromosome"]
    assert r1["best_fitness"] == r2["best_fitness"]
    assert r1["history"] == r2["history"]
    assert len(r1["history"]) == 25
    assert r1["history"][-1]["best_fitness"] >= r1["history"][0]["best_fitness"]
    assert set(r1["comparison_metrics"].keys()) == {"fuzzy", "priority", "fcfs", "ga"}
    assert 0.0 < population_diversity([r1["best_chromosome"]]) <= 1.0


def test_ga_api_endpoints(tmp_path, monkeypatch):
    from app.database import db as db_mod
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    test_db = tmp_path / "test_ga.db"
    engine = create_engine(f"sqlite:///{test_db}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db_mod.Base.metadata.create_all(bind=engine)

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
            # Empty current dataset -> 422
            empty_res = client.post("/api/optimization/ga/run", json={"dataset": "current"})
            assert empty_res.status_code == 422

            # Invalid config (elitism >= population_size) -> 422
            bad_cfg = client.post(
                "/api/optimization/ga/run",
                json={"dataset": "sample", "population_size": 10, "elitism_count": 10},
            )
            assert bad_cfg.status_code == 422

            # Valid run on sample dataset
            res = client.post(
                "/api/optimization/ga/run",
                json={
                    "dataset": "sample",
                    "name": "Test GA Run",
                    "population_size": 16,
                    "generations": 15,
                    "crossover_prob": 0.85,
                    "mutation_prob": 0.15,
                    "elitism_count": 2,
                    "selection_method": "tournament",
                    "seed": 42,
                },
            )
            assert res.status_code == 201
            data = res.json()
            assert data["name"] == "Test GA Run"
            assert len(data["best_chromosome"]) == 12
            assert len(data["history"]) == 15
            assert set(data["comparison_metrics"].keys()) == {"fuzzy", "priority", "fcfs", "ga"}

            oid = data["id"]
            listed = client.get("/api/optimization/ga/runs")
            assert listed.status_code == 200
            assert any(item["id"] == oid for item in listed.json())

            fetched = client.get(f"/api/optimization/ga/runs/{oid}")
            assert fetched.status_code == 200
            assert fetched.json()["best_fitness"] == data["best_fitness"]

            deleted = client.delete(f"/api/optimization/ga/runs/{oid}")
            assert deleted.status_code == 204
            assert client.get(f"/api/optimization/ga/runs/{oid}").status_code == 404
    finally:
        app.dependency_overrides.clear()
