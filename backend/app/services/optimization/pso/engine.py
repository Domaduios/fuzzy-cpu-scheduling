"""Discrete Random-Key Particle Swarm Optimization (PSO) for CPU scheduling."""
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


@dataclass
class PSOConfig:
    swarm_size: int = 40
    iterations: int = 60
    inertia: float = 0.7
    cognitive: float = 1.5
    social: float = 1.5
    v_max: float = 0.5
    objective: str = "avg_waiting"
    seed: int = 42

    def validate(self) -> None:
        if self.swarm_size < 4 or self.swarm_size > 500:
            raise ValueError("swarm_size must be between 4 and 500")
        if self.iterations < 1 or self.iterations > 500:
            raise ValueError("iterations must be between 1 and 500")
        if not (0.0 <= self.inertia <= 1.5):
            raise ValueError("inertia (omega) must be between 0.0 and 1.5")
        if not (0.0 <= self.cognitive <= 4.0):
            raise ValueError("cognitive (c1) must be between 0.0 and 4.0")
        if not (0.0 <= self.social <= 4.0):
            raise ValueError("social (c2) must be between 0.0 and 4.0")
        if not (0.05 <= self.v_max <= 1.0):
            raise ValueError("v_max must be between 0.05 and 1.0")
        if self.objective not in OBJECTIVES:
            raise ValueError(f"objective must be one of {OBJECTIVES}")


def decode_random_keys(position: list[float], pids: list[str]) -> list[str]:
    """Map continuous random-key vector x in [0, 1]^n to a valid PID permutation."""
    indexed = sorted(range(len(pids)), key=lambda idx: (position[idx], idx))
    return [pids[idx] for idx in indexed]


def run_pso(procs: list[Proc], config: PSOConfig | None = None) -> dict[str, Any]:
    """Run Random-Key PSO on `procs` and compare with FCFS, Priority, and Fuzzy."""
    if not procs:
        raise ValueError("Process dataset cannot be empty")
    cfg = config or PSOConfig()
    cfg.validate()

    t_start = time.perf_counter()
    rng = random.Random(cfg.seed)
    pids = [p.pid for p in procs]
    n = len(pids)

    # 1. Particle initialization: positions in [0, 1]^n, velocities in [-v_max, v_max]^n
    positions = [[rng.random() for _ in range(n)] for _ in range(cfg.swarm_size)]
    velocities = [[rng.uniform(-cfg.v_max, cfg.v_max) for _ in range(n)] for _ in range(cfg.swarm_size)]

    pbest_pos = [list(pos) for pos in positions]
    pbest_fit = [-1.0 for _ in range(cfg.swarm_size)]
    pbest_obj = [float("inf") for _ in range(cfg.swarm_size)]

    gbest_pos = list(positions[0])
    gbest_chrom: list[str] = decode_random_keys(positions[0], pids)
    gbest_fit = -1.0
    gbest_obj = float("inf")

    history: list[dict[str, Any]] = []

    for it in range(1, cfg.iterations + 1):
        swarm_chroms: list[list[str]] = []
        swarm_fits: list[float] = []
        swarm_objs: list[float] = []

        for i in range(cfg.swarm_size):
            chrom = decode_random_keys(positions[i], pids)
            if not validate_chromosome(chrom, pids):
                raise RuntimeError("PSO random-key decoding produced an invalid permutation")
            sim = decode_schedule(chrom, procs)
            obj = compute_objective(sim, objective=cfg.objective)
            fit = objective_to_fitness(obj)

            swarm_chroms.append(chrom)
            swarm_objs.append(obj)
            swarm_fits.append(fit)

            # Personal best update
            if fit > pbest_fit[i]:
                pbest_fit[i] = fit
                pbest_obj[i] = obj
                pbest_pos[i] = list(positions[i])

            # Global best update
            if fit > gbest_fit:
                gbest_fit = fit
                gbest_obj = obj
                gbest_pos = list(positions[i])
                gbest_chrom = list(chrom)

        iter_best_idx = max(range(cfg.swarm_size), key=lambda i: swarm_fits[i])
        history.append(
            {
                "generation": it,
                "best_fitness": round(gbest_fit, 6),
                "mean_fitness": round(sum(swarm_fits) / len(swarm_fits), 6),
                "worst_fitness": round(min(swarm_fits), 6),
                "best_objective": round(gbest_obj, 4),
                "iter_best_fitness": round(swarm_fits[iter_best_idx], 6),
                "diversity": population_diversity(swarm_chroms),
                "best_chromosome": list(gbest_chrom),
            }
        )

        if it == cfg.iterations:
            break

        # Velocity and position updates (AI312 Chapter 4, Eqs. 4.1-4.2)
        for i in range(cfg.swarm_size):
            for d in range(n):
                r1 = rng.random()
                r2 = rng.random()
                v_new = (
                    cfg.inertia * velocities[i][d]
                    + cfg.cognitive * r1 * (pbest_pos[i][d] - positions[i][d])
                    + cfg.social * r2 * (gbest_pos[d] - positions[i][d])
                )
                v_new = max(-cfg.v_max, min(cfg.v_max, v_new))
                x_new = positions[i][d] + v_new
                # Reflecting/clamping boundary handling in [0, 1]
                if x_new < 0.0:
                    x_new = 0.0
                    v_new *= -0.5
                elif x_new > 1.0:
                    x_new = 1.0
                    v_new *= -0.5
                velocities[i][d] = v_new
                positions[i][d] = x_new

    runtime_ms = round((time.perf_counter() - t_start) * 1000, 3)
    best_sim = decode_schedule(gbest_chrom, procs)
    decoded_order = [r.pid for r in best_sim["results"]]
    comparison_metrics, comparison_timelines = build_baseline_comparison(procs, "pso", best_sim)

    return {
        "algorithm": "pso",
        "config": asdict(cfg),
        "best_chromosome": gbest_chrom,
        "decoded_order": decoded_order,
        "best_fitness": round(gbest_fit, 6),
        "best_objective": round(gbest_obj, 4),
        "runtime_ms": runtime_ms,
        "metrics": best_sim["metrics"],
        "timeline": best_sim["timeline"],
        "results": format_schedule_results(best_sim, "pso"),
        "history": history,
        "comparison_metrics": comparison_metrics,
        "comparison_timelines": comparison_timelines,
    }
