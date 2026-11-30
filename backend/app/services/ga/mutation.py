"""Permutation-preserving mutation operators."""
from __future__ import annotations

import random


def swap_mutation(
    chromosome: list[str],
    mutation_prob: float,
    rng: random.Random,
) -> tuple[list[str], bool]:
    """Swap two distinct genes with probability mutation_prob. Returns (mutated, did_mutate)."""
    mutated = list(chromosome)
    n = len(mutated)
    if n < 2 or mutation_prob <= 0.0:
        return mutated, False
    if rng.random() < mutation_prob:
        i, j = rng.sample(range(n), 2)
        mutated[i], mutated[j] = mutated[j], mutated[i]
        return mutated, True
    return mutated, False
