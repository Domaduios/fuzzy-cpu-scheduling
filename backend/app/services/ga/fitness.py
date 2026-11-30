"""Objective function and fitness transformation for GA CPU scheduling."""
from __future__ import annotations

from app.services.ga.chromosome import decode_schedule
from app.services.scheduler import Proc

OBJECTIVES = ("avg_waiting", "avg_turnaround", "makespan")


def compute_objective(sim_result: dict, objective: str = "avg_waiting") -> float:
    """Extract the scalar minimization objective f(x) from a decoded simulation."""
    if objective not in OBJECTIVES:
        raise ValueError(f"Unsupported objective: {objective}")
    return float(sim_result["metrics"][objective])


def objective_to_fitness(objective_value: float) -> float:
    """Transform minimization objective f(x) >= 0 into maximization fitness F(x) in (0, 1]."""
    return 1.0 / (1.0 + max(0.0, float(objective_value)))


def evaluate_chromosome(
    chromosome: list[str],
    procs: list[Proc],
    objective: str = "avg_waiting",
) -> dict:
    """Decode chromosome, simulate schedule, and compute objective and fitness."""
    sim = decode_schedule(chromosome, procs)
    obj = compute_objective(sim, objective=objective)
    fit = objective_to_fitness(obj)
    return {
        "chromosome": list(chromosome),
        "objective": obj,
        "fitness": fit,
        "simulation": sim,
    }
