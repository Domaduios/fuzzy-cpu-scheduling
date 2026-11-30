"""Non-preemptive single-CPU scheduling simulator: Fuzzy, Conventional Priority, FCFS."""
from __future__ import annotations
from dataclasses import dataclass
from .fuzzy_engine import FuzzyEngine

ALGORITHMS = ("fuzzy", "priority", "fcfs")
_engine = FuzzyEngine()


@dataclass
class Proc:
    pid: str
    arrival: float
    burst: float
    importance: float


@dataclass
class ProcResult:
    pid: str; arrival: float; burst: float; importance: float
    order: int; decision_waiting: float; priority_score: float
    start: float; completion: float; waiting: float; turnaround: float; response: float


def conventional_priority(importance: float) -> int:
    """Importance 0-10 -> integer priority 0-10 (rounded half up). Higher number = higher priority."""
    return int(importance + 0.5)


def _validate(procs: list[Proc]):
    seen = set()
    for p in procs:
        if p.pid in seen: raise ValueError(f"Duplicate process id: {p.pid}")
        seen.add(p.pid)
        if p.arrival < 0 or p.burst <= 0 or not (0 <= p.importance <= 10):
            raise ValueError(f"Invalid values for {p.pid}")


def _pick(algorithm: str, ready: list[Proc], clock: float):
    """Return (selected, score_by_pid). Ties -> earlier arrival, then pid."""
    if algorithm == "fuzzy":
        sc = {p.pid: _engine.score(clock - p.arrival, p.importance) for p in ready}
        key = lambda p: (-round(sc[p.pid], 9), p.arrival, p.pid)
    elif algorithm == "priority":
        sc = {p.pid: float(conventional_priority(p.importance)) for p in ready}
        key = lambda p: (-sc[p.pid], p.arrival, p.pid)
    elif algorithm == "fcfs":
        sc = {p.pid: 0.0 for p in ready}
        key = lambda p: (p.arrival, p.pid)
    else:
        raise ValueError(f"Unknown algorithm: {algorithm}")
    return min(ready, key=key), sc


def simulate(procs: list[Proc], algorithm: str) -> dict:
    if algorithm not in ALGORITHMS:
        raise ValueError(f"Unknown algorithm: {algorithm}")
    return _simulate_with_picker(procs, algorithm, lambda ready, clock: _pick(algorithm, ready, clock))


def simulate_order(procs: list[Proc], order_pids: list[str], algorithm: str = "ga") -> dict:
    """Simulate non-preemptive single-CPU execution using a permutation of PIDs as priority order."""
    rank = {pid: idx for idx, pid in enumerate(order_pids)}
    if len(rank) != len(procs) or any(p.pid not in rank for p in procs):
        raise ValueError("order_pids must be a valid permutation of all process PIDs")

    def pick_by_order(ready: list[Proc], _clock: float):
        sc = {p.pid: float(len(procs) - rank[p.pid]) for p in ready}
        sel = min(ready, key=lambda p: (rank[p.pid], p.arrival, p.pid))
        return sel, sc

    return _simulate_with_picker(procs, algorithm, pick_by_order)


def _simulate_with_picker(procs: list[Proc], algorithm: str, picker) -> dict:
    _validate(procs)
    pending = sorted(procs, key=lambda p: (p.arrival, p.pid))
    results: list[ProcResult] = []; timeline: list[dict] = []; decisions: list[dict] = []
    clock = pending[0].arrival if pending else 0.0
    t0 = clock
    while pending:
        ready = [p for p in pending if p.arrival <= clock]
        if not ready:
            nxt = min(p.arrival for p in pending)
            timeline.append({"type": "idle", "pid": None, "start": clock, "end": nxt})
            clock = nxt; continue
        sel, sc = picker(ready, clock)
        decisions.append({"time": clock, "selected": sel.pid,
                          "scores": {p.pid: round(sc[p.pid], 4) for p in ready}})
        start, end = clock, clock + sel.burst
        tat = end - sel.arrival
        results.append(ProcResult(sel.pid, sel.arrival, sel.burst, sel.importance, len(results) + 1,
                                  clock - sel.arrival, sc[sel.pid], start, end,
                                  tat - sel.burst, tat, start - sel.arrival))
        timeline.append({"type": "run", "pid": sel.pid, "start": start, "end": end})
        clock = end; pending.remove(sel)
    n = len(results)
    busy = sum(r.burst for r in results)
    interval = (clock - t0) if n else 0.0  # first arrival -> last completion
    avg = lambda f: round(sum(f(r) for r in results) / n, 4) if n else 0.0
    return {
        "algorithm": algorithm, "results": results, "timeline": timeline, "decisions": decisions,
        "metrics": {
            "avg_waiting": avg(lambda r: r.waiting), "avg_turnaround": avg(lambda r: r.turnaround),
            "avg_response": avg(lambda r: r.response),
            "cpu_utilization": round(100 * busy / interval, 4) if interval else 0.0,
            "throughput": round(n / interval, 6) if interval else 0.0,  # processes per time unit
            "makespan": clock, "interval_start": t0,
        },
    }
