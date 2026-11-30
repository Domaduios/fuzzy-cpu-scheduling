"""Permutation-preserving crossover operators."""
from __future__ import annotations

import random


def order_crossover(
    parent1: list[str],
    parent2: list[str],
    rng: random.Random,
) -> tuple[list[str], list[str]]:
    """Order Crossover (OX1) preserving permutation validity (each PID appears exactly once)."""
    n = len(parent1)
    if n != len(parent2):
        raise ValueError("Parents must have the same length")
    if n < 2:
        return list(parent1), list(parent2)

    cut1, cut2 = sorted(rng.sample(range(n), 2))

    def _ox(p1: list[str], p2: list[str]) -> list[str]:
        child: list[str | None] = [None] * n
        child[cut1 : cut2 + 1] = p1[cut1 : cut2 + 1]
        in_slice = set(p1[cut1 : cut2 + 1])

        fill_order = [
            p2[(cut2 + 1 + offset) % n]
            for offset in range(n)
            if p2[(cut2 + 1 + offset) % n] not in in_slice
        ]
        pos = (cut2 + 1) % n
        for gene in fill_order:
            child[pos] = gene
            pos = (pos + 1) % n
        return [g for g in child if g is not None]

    return _ox(parent1, parent2), _ox(parent2, parent1)
