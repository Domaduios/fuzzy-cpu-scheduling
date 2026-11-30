"""Permutation chromosome representation, validation, repair, and schedule decoding."""
from __future__ import annotations

import random
from app.services.scheduler import Proc, simulate_order


def create_chromosome(pids: list[str], rng: random.Random) -> list[str]:
    """Generate a random valid permutation chromosome containing each PID once."""
    chrom = list(pids)
    rng.shuffle(chrom)
    return chrom


def validate_chromosome(chromosome: list[str], expected_pids: list[str]) -> bool:
    """Return True iff chromosome is a permutation of expected_pids (every PID appears once)."""
    if len(chromosome) != len(expected_pids):
        return False
    return set(chromosome) == set(expected_pids)


def repair_chromosome(
    chromosome: list[str],
    expected_pids: list[str],
    rng: random.Random | None = None,
) -> list[str]:
    """Repair an invalid chromosome by removing duplicates/unknowns and inserting missing PIDs."""
    expected_set = set(expected_pids)
    seen: set[str] = set()
    repaired: list[str] = []
    for pid in chromosome:
        if pid in expected_set and pid not in seen:
            seen.add(pid)
            repaired.append(pid)

    missing = [pid for pid in expected_pids if pid not in seen]
    if rng is not None and len(missing) > 1:
        rng.shuffle(missing)
    repaired.extend(missing)
    return repaired


def decode_schedule(chromosome: list[str], procs: list[Proc]) -> dict:
    """Decode a permutation chromosome into a non-preemptive single-CPU schedule."""
    expected = [p.pid for p in procs]
    if not validate_chromosome(chromosome, expected):
        raise ValueError("Invalid chromosome: must contain every process PID exactly once")
    return simulate_order(procs, chromosome, algorithm="ga")
