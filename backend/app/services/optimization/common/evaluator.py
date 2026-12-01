"""Shared permutation validation, decoding, fitness, and baseline comparison utilities."""
from __future__ import annotations

from app.services.ga.chromosome import (
    create_chromosome,
    decode_schedule,
    repair_chromosome,
    validate_chromosome,
)
from app.services.ga.engine import population_diversity
from app.services.ga.fitness import OBJECTIVES, compute_objective, objective_to_fitness
from app.services.scheduler import ALGORITHMS, Proc, simulate


def format_schedule_results(sim_result: dict, algorithm: str) -> list[dict]:
    """Serialize ProcResult rows into JSON-ready dictionaries."""
    return [
        {
            "algorithm": algorithm,
            "pid": r.pid,
            "exec_order": r.order,
            "arrival": r.arrival,
            "burst": r.burst,
            "importance": r.importance,
            "decision_waiting": r.decision_waiting,
            "priority_score": round(r.priority_score, 4),
            "start": r.start,
            "completion": r.completion,
            "waiting": r.waiting,
            "turnaround": r.turnaround,
            "response": r.response,
        }
        for r in sim_result["results"]
    ]


def build_baseline_comparison(procs: list[Proc], opt_key: str, opt_sim: dict) -> tuple[dict, dict]:
    """Run FCFS, Priority, and Fuzzy on the exact same dataset alongside the optimizer."""
    baseline_sims = {alg: simulate(procs, alg) for alg in ALGORITHMS}
    comparison_metrics = {alg: sim["metrics"] for alg, sim in baseline_sims.items()}
    comparison_metrics[opt_key] = opt_sim["metrics"]

    comparison_timelines = {alg: sim["timeline"] for alg, sim in baseline_sims.items()}
    comparison_timelines[opt_key] = opt_sim["timeline"]
    return comparison_metrics, comparison_timelines


__all__ = [
    "OBJECTIVES",
    "build_baseline_comparison",
    "compute_objective",
    "create_chromosome",
    "decode_schedule",
    "format_schedule_results",
    "objective_to_fitness",
    "population_diversity",
    "repair_chromosome",
    "validate_chromosome",
]
