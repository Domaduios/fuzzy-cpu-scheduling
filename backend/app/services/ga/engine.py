"""Genetic Algorithm evolution engine for CPU scheduling optimization."""
from __future__ import annotations

from dataclasses import asdict, dataclass
import random
import time
from typing import Any

from app.services.ga.chromosome import create_chromosome, decode_schedule, validate_chromosome
from app.services.ga.crossover import order_crossover
from app.services.ga.elitism import select_elites
from app.services.ga.fitness import OBJECTIVES, compute_objective, objective_to_fitness
from app.services.ga.mutation import swap_mutation
from app.services.ga.selection import SELECTION_METHODS, select_parent
from app.services.scheduler import ALGORITHMS, Proc, simulate


@dataclass
class GAConfig:
    population_size: int = 40
    generations: int = 60
    crossover_prob: float = 0.85
    mutation_prob: float = 0.15
    elitism_count: int = 2
    selection_method: str = "tournament"
    tournament_size: int = 3
    objective: str = "avg_waiting"
    seed: int = 42

    def validate(self) -> None:
        if self.population_size < 4 or self.population_size > 500:
            raise ValueError("population_size must be between 4 and 500")
        if self.generations < 1 or self.generations > 500:
            raise ValueError("generations must be between 1 and 500")
        if not (0.0 <= self.crossover_prob <= 1.0):
            raise ValueError("crossover_prob must be between 0.0 and 1.0")
        if not (0.0 <= self.mutation_prob <= 1.0):
            raise ValueError("mutation_prob must be between 0.0 and 1.0")
        if self.elitism_count < 0 or self.elitism_count >= self.population_size:
            raise ValueError("elitism_count must be >= 0 and < population_size")
        if self.selection_method not in SELECTION_METHODS:
            raise ValueError(f"selection_method must be one of {SELECTION_METHODS}")
        if self.tournament_size < 2 or self.tournament_size > self.population_size:
            raise ValueError("tournament_size must be between 2 and population_size")
        if self.objective not in OBJECTIVES:
            raise ValueError(f"objective must be one of {OBJECTIVES}")


def population_diversity(population: list[list[str]]) -> float:
    """Unique chromosome ratio in [0, 1]; 1.0 means all individuals are distinct."""
    if not population:
        return 0.0
    unique_count = len({tuple(chrom) for chrom in population})
    return round(unique_count / len(population), 4)


def run_ga(procs: list[Proc], config: GAConfig | None = None) -> dict[str, Any]:
    """Run permutation-based GA on `procs` and compare with FCFS, Priority, and Fuzzy."""
    if not procs:
        raise ValueError("Process dataset cannot be empty")
    cfg = config or GAConfig()
    cfg.validate()

    t_start = time.perf_counter()
    rng = random.Random(cfg.seed)
    pids = [p.pid for p in procs]

    # 1. Initial population
    population = [create_chromosome(pids, rng) for _ in range(cfg.population_size)]

    history: list[dict[str, Any]] = []
    global_best_chrom: list[str] = list(population[0])
    global_best_fitness = -1.0
    global_best_objective = float("inf")

    for gen in range(1, cfg.generations + 1):
        # 2. Fitness evaluation
        sims = [decode_schedule(chrom, procs) for chrom in population]
        objectives = [compute_objective(s, objective=cfg.objective) for s in sims]
        fitnesses = [objective_to_fitness(obj) for obj in objectives]

        best_idx = max(range(len(population)), key=lambda i: fitnesses[i])
        gen_best_fit = fitnesses[best_idx]
        gen_best_obj = objectives[best_idx]
        gen_best_chrom = list(population[best_idx])

        if gen_best_fit > global_best_fitness:
            global_best_fitness = gen_best_fit
            global_best_objective = gen_best_obj
            global_best_chrom = list(gen_best_chrom)

        mean_fit = sum(fitnesses) / len(fitnesses)
        worst_fit = min(fitnesses)
        history.append(
            {
                "generation": gen,
                "best_fitness": round(gen_best_fit, 6),
                "mean_fitness": round(mean_fit, 6),
                "worst_fitness": round(worst_fit, 6),
                "best_objective": round(gen_best_obj, 4),
                "diversity": population_diversity(population),
                "best_chromosome": gen_best_chrom,
            }
        )

        if gen == cfg.generations:
            break

        # 3-6. Elitism, Parent Selection, Crossover, Mutation, Replacement
        next_pop: list[list[str]] = select_elites(population, fitnesses, cfg.elitism_count)

        while len(next_pop) < cfg.population_size:
            p1 = select_parent(
                population,
                fitnesses,
                cfg.selection_method,
                rng,
                tournament_size=cfg.tournament_size,
            )
            p2 = select_parent(
                population,
                fitnesses,
                cfg.selection_method,
                rng,
                tournament_size=cfg.tournament_size,
            )

            if rng.random() < cfg.crossover_prob:
                c1, c2 = order_crossover(p1, p2, rng)
            else:
                c1, c2 = list(p1), list(p2)

            c1, _ = swap_mutation(c1, cfg.mutation_prob, rng)
            c2, _ = swap_mutation(c2, cfg.mutation_prob, rng)

            if not validate_chromosome(c1, pids) or not validate_chromosome(c2, pids):
                raise RuntimeError("GA variation produced an invalid permutation chromosome")

            next_pop.append(c1)
            if len(next_pop) < cfg.population_size:
                next_pop.append(c2)

        population = next_pop

    # Final decoding of best solution
    best_sim = decode_schedule(global_best_chrom, procs)
    decoded_order = [r.pid for r in best_sim["results"]]

    # Comparison with existing algorithms on the exact same dataset
    baseline_sims = {alg: simulate(procs, alg) for alg in ALGORITHMS}
    comparison_metrics = {alg: sim["metrics"] for alg, sim in baseline_sims.items()}
    comparison_metrics["ga"] = best_sim["metrics"]

    comparison_timelines = {alg: sim["timeline"] for alg, sim in baseline_sims.items()}
    comparison_timelines["ga"] = best_sim["timeline"]

    ga_results = [
        {
            "algorithm": "ga",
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
        for r in best_sim["results"]
    ]

    runtime_ms = round((time.perf_counter() - t_start) * 1000, 3)

    return {
        "algorithm": "ga",
        "config": asdict(cfg),
        "best_chromosome": global_best_chrom,
        "decoded_order": decoded_order,
        "best_fitness": round(global_best_fitness, 6),
        "best_objective": round(global_best_objective, 4),
        "runtime_ms": runtime_ms,
        "ga_metrics": best_sim["metrics"],
        "ga_timeline": best_sim["timeline"],
        "ga_results": ga_results,
        "history": history,
        "comparison_metrics": comparison_metrics,
        "comparison_timelines": comparison_timelines,
    }
