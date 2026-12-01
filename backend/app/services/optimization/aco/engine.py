"""Ant Colony Optimization (ACO) for discrete CPU scheduling."""
from __future__ import annotations

from dataclasses import asdict, dataclass
import random
import time
from typing import Any

from app.services.optimization.common import (
    OBJECTIVES,
    build_baseline_comparison,
    compute_objective,
    decode_schedule,
    format_schedule_results,
    objective_to_fitness,
    population_diversity,
    validate_chromosome,
)
from app.services.scheduler import Proc

TAU_MIN = 0.01
TAU_MAX = 20.0


@dataclass
class ACOConfig:
    num_ants: int = 30
    iterations: int = 60
    alpha: float = 1.0
    beta: float = 2.0
    evaporation_rate: float = 0.3
    deposit_strength: float = 10.0
    objective: str = "avg_waiting"
    seed: int = 42

    def validate(self) -> None:
        if self.num_ants < 4 or self.num_ants > 200:
            raise ValueError("num_ants must be between 4 and 200")
        if self.iterations < 1 or self.iterations > 500:
            raise ValueError("iterations must be between 1 and 500")
        if not (0.1 <= self.alpha <= 5.0):
            raise ValueError("alpha must be between 0.1 and 5.0")
        if not (0.0 <= self.beta <= 5.0):
            raise ValueError("beta must be between 0.0 and 5.0")
        if not (0.01 <= self.evaporation_rate < 1.0):
            raise ValueError("evaporation_rate (rho) must be in [0.01, 1.0)")
        if not (0.1 <= self.deposit_strength <= 1000.0):
            raise ValueError("deposit_strength (Q) must be between 0.1 and 1000.0")
        if self.objective not in OBJECTIVES:
            raise ValueError(f"objective must be one of {OBJECTIVES}")


def _construct_ant_solution(
    n: int,
    pids: list[str],
    start_tau: list[float],
    edge_tau: list[list[float]],
    eta: list[float],
    alpha: float,
    beta: float,
    rng: random.Random,
) -> list[int]:
    """Construct one valid permutation of indices 0..n-1 using Eq. 4.4 transition rule."""
    remaining = list(range(n))
    tour: list[int] = []

    # First process selection from virtual start node
    weights = [(start_tau[j] ** alpha) * (eta[j] ** beta) for j in remaining]
    chosen = _weighted_choice(remaining, weights, rng)
    tour.append(chosen)
    remaining.remove(chosen)

    # Subsequent steps from previous process
    while remaining:
        prev = tour[-1]
        weights = [(edge_tau[prev][j] ** alpha) * (eta[j] ** beta) for j in remaining]
        chosen = _weighted_choice(remaining, weights, rng)
        tour.append(chosen)
        remaining.remove(chosen)

    return tour


def _weighted_choice(candidates: list[int], weights: list[float], rng: random.Random) -> int:
    total = sum(weights)
    if total <= 0.0:
        return candidates[rng.randrange(len(candidates))]
    pick = rng.uniform(0.0, total)
    acc = 0.0
    for item, w in zip(candidates, weights):
        acc += w
        if acc >= pick:
            return item
    return candidates[-1]


def run_aco(procs: list[Proc], config: ACOConfig | None = None) -> dict[str, Any]:
    """Run Ant Colony Optimization on `procs` and compare with FCFS, Priority, and Fuzzy."""
    if not procs:
        raise ValueError("Process dataset cannot be empty")
    cfg = config or ACOConfig()
    cfg.validate()

    t_start = time.perf_counter()
    rng = random.Random(cfg.seed)
    pids = [p.pid for p in procs]
    n = len(pids)

    # Heuristic desirability: favors shorter burst and earlier arrival
    eta = [1.0 / max(1.0, p.burst + 0.25 * p.arrival) for p in procs]

    # Pheromone initialization
    tau_init = 1.0
    start_tau = [tau_init for _ in range(n)]
    edge_tau = [[tau_init for _ in range(n)] for _ in range(n)]

    gbest_chrom: list[str] = list(pids)
    gbest_fit = -1.0
    gbest_obj = float("inf")
    history: list[dict[str, Any]] = []

    for it in range(1, cfg.iterations + 1):
        ant_tours: list[list[int]] = []
        ant_chroms: list[list[str]] = []
        ant_objs: list[float] = []
        ant_fits: list[float] = []

        for _ in range(cfg.num_ants):
            tour = _construct_ant_solution(
                n, pids, start_tau, edge_tau, eta, cfg.alpha, cfg.beta, rng
            )
            chrom = [pids[idx] for idx in tour]
            if not validate_chromosome(chrom, pids):
                raise RuntimeError("ACO construction produced an invalid permutation")
            sim = decode_schedule(chrom, procs)
            obj = compute_objective(sim, objective=cfg.objective)
            fit = objective_to_fitness(obj)

            ant_tours.append(tour)
            ant_chroms.append(chrom)
            ant_objs.append(obj)
            ant_fits.append(fit)

            if fit > gbest_fit:
                gbest_fit = fit
                gbest_obj = obj
                gbest_chrom = list(chrom)

        iter_best_idx = max(range(cfg.num_ants), key=lambda k: ant_fits[k])
        history.append(
            {
                "generation": it,
                "best_fitness": round(gbest_fit, 6),
                "mean_fitness": round(sum(ant_fits) / len(ant_fits), 6),
                "worst_fitness": round(min(ant_fits), 6),
                "best_objective": round(gbest_obj, 4),
                "iter_best_fitness": round(ant_fits[iter_best_idx], 6),
                "diversity": population_diversity(ant_chroms),
                "best_chromosome": list(gbest_chrom),
            }
        )

        if it == cfg.iterations:
            break

        # Pheromone evaporation (AI312 Chapter 4, Eq. 4.5)
        keep = 1.0 - cfg.evaporation_rate
        for j in range(n):
            start_tau[j] *= keep
            for k in range(n):
                edge_tau[j][k] *= keep

        # Pheromone deposit from all ants proportional to fitness
        for tour, obj in zip(ant_tours, ant_objs):
            delta = cfg.deposit_strength / (1.0 + max(0.0, obj))
            start_tau[tour[0]] += delta
            for step in range(n - 1):
                edge_tau[tour[step]][tour[step + 1]] += delta

        # Clamp pheromones to [TAU_MIN, TAU_MAX] for numerical stability
        for j in range(n):
            start_tau[j] = max(TAU_MIN, min(TAU_MAX, start_tau[j]))
            for k in range(n):
                edge_tau[j][k] = max(TAU_MIN, min(TAU_MAX, edge_tau[j][k]))

    runtime_ms = round((time.perf_counter() - t_start) * 1000, 3)
    best_sim = decode_schedule(gbest_chrom, procs)
    decoded_order = [r.pid for r in best_sim["results"]]
    comparison_metrics, comparison_timelines = build_baseline_comparison(procs, "aco", best_sim)

    return {
        "algorithm": "aco",
        "config": asdict(cfg),
        "best_chromosome": gbest_chrom,
        "decoded_order": decoded_order,
        "best_fitness": round(gbest_fit, 6),
        "best_objective": round(gbest_obj, 4),
        "runtime_ms": runtime_ms,
        "metrics": best_sim["metrics"],
        "timeline": best_sim["timeline"],
        "results": format_schedule_results(best_sim, "aco"),
        "history": history,
        "comparison_metrics": comparison_metrics,
        "comparison_timelines": comparison_timelines,
    }
