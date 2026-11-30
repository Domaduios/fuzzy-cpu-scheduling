"""Elitism operator for preserving top individuals across generations."""
from __future__ import annotations


def select_elites(
    population: list[list[str]],
    fitnesses: list[float],
    elitism_count: int,
) -> list[list[str]]:
    """Return copies of the top elitism_count chromosomes ordered by descending fitness."""
    if elitism_count <= 0 or not population:
        return []
    count = min(elitism_count, len(population))
    ranked_indices = sorted(range(len(population)), key=lambda idx: fitnesses[idx], reverse=True)
    return [list(population[idx]) for idx in ranked_indices[:count]]
