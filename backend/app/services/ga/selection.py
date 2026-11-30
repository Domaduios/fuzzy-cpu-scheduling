"""Parent selection operators for Genetic Algorithm scheduling."""
from __future__ import annotations

import random

SELECTION_METHODS = ("tournament", "roulette")


def tournament_selection(
    population: list[list[str]],
    fitnesses: list[float],
    rng: random.Random,
    tournament_size: int = 3,
) -> list[str]:
    """Select one parent by sampling k individuals uniformly and picking the highest fitness."""
    if not population:
        raise ValueError("Population cannot be empty")
    k = max(1, min(tournament_size, len(population)))
    contenders = rng.sample(range(len(population)), k)
    winner_idx = max(contenders, key=lambda idx: fitnesses[idx])
    return list(population[winner_idx])


def roulette_selection(
    population: list[list[str]],
    fitnesses: list[float],
    rng: random.Random,
) -> list[str]:
    """Fitness-proportionate (roulette-wheel) selection."""
    if not population:
        raise ValueError("Population cannot be empty")
    total = sum(max(0.0, f) for f in fitnesses)
    if total <= 0.0:
        return list(population[rng.randrange(len(population))])
    pick = rng.uniform(0.0, total)
    cumulative = 0.0
    for chrom, fit in zip(population, fitnesses):
        cumulative += max(0.0, fit)
        if cumulative >= pick:
            return list(chrom)
    return list(population[-1])


def select_parent(
    population: list[list[str]],
    fitnesses: list[float],
    method: str,
    rng: random.Random,
    tournament_size: int = 3,
) -> list[str]:
    """Dispatch parent selection according to the configured method."""
    if method == "tournament":
        return tournament_selection(population, fitnesses, rng, tournament_size=tournament_size)
    if method == "roulette":
        return roulette_selection(population, fitnesses, rng)
    raise ValueError(f"Unknown selection method: {method}")
