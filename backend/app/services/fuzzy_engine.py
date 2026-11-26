"""Transparent Mamdani fuzzy inference engine (NumPy).

scikit-fuzzy is not used because it is poorly maintained against recent NumPy
releases; this engine implements the same Mamdani pipeline explicitly:
  fuzzification -> AND = min -> implication = min (clipping)
  -> aggregation = max -> centroid defuzzification (discretised universe).
"""
from __future__ import annotations
from dataclasses import dataclass
import numpy as np

WAITING_RANGE = (0.0, 100.0)
IMPORTANCE_RANGE = (0.0, 10.0)
PRIORITY_RANGE = (0.0, 100.0)
RESOLUTION = 0.5  # step of the output universe

# Membership parameters: 3 values = triangle (a,b,c); 4 values = trapezoid (a,b,c,d)
WAITING_SETS = {"Short": (0, 0, 15, 40), "Medium": (20, 50, 80), "Long": (60, 85, 100, 100)}
IMPORTANCE_SETS = {"Low": (0, 0, 2, 5), "Medium": (2.5, 5, 7.5), "High": (5, 8, 10, 10)}
PRIORITY_SETS = {
    "Very Low": (0, 0, 10, 25), "Low": (10, 30, 50), "Medium": (30, 50, 70),
    "High": (50, 70, 90), "Very High": (75, 90, 100, 100),
}
# (waiting, importance) -> priority
RULES: list[tuple[str, str, str]] = [
    ("Short", "Low", "Very Low"), ("Short", "Medium", "Low"), ("Short", "High", "Medium"),
    ("Medium", "Low", "Low"), ("Medium", "Medium", "Medium"), ("Medium", "High", "High"),
    ("Long", "Low", "Medium"), ("Long", "Medium", "High"), ("Long", "High", "Very High"),
]


def membership(x, params: tuple[float, ...]):
    """Triangular/trapezoidal membership; works on scalars and arrays.
    Shoulder edges (a==b or c==d) are handled without division by zero."""
    x = np.asarray(x, dtype=float)
    if len(params) == 3:
        a, b, c = params; d = c; c = b
    else:
        a, b, c, d = params
    up = np.ones_like(x) if b == a else np.clip((x - a) / (b - a), 0.0, 1.0)
    down = np.ones_like(x) if d == c else np.clip((d - x) / (d - c), 0.0, 1.0)
    mu = np.minimum(up, down)
    if b == a:
        mu = np.where(x < a, 0.0, mu)
    if d == c:
        mu = np.where(x > d, 0.0, mu)
    return mu


@dataclass(frozen=True)
class FuzzyResult:
    score: float
    waiting_memberships: dict
    importance_memberships: dict
    rule_strengths: list


class FuzzyEngine:
    def __init__(self):
        self.universe = np.arange(PRIORITY_RANGE[0], PRIORITY_RANGE[1] + RESOLUTION, RESOLUTION)
        self._out_mf = {k: membership(self.universe, v) for k, v in PRIORITY_SETS.items()}

    def fuzzify(self, waiting: float, importance: float):
        w = float(np.clip(waiting, *WAITING_RANGE))      # saturate out-of-range waiting time
        i = float(np.clip(importance, *IMPORTANCE_RANGE))
        return ({k: float(membership(w, p)) for k, p in WAITING_SETS.items()},
                {k: float(membership(i, p)) for k, p in IMPORTANCE_SETS.items()})

    def infer(self, waiting: float, importance: float) -> FuzzyResult:
        wm, im = self.fuzzify(waiting, importance)
        agg = np.zeros_like(self.universe)
        strengths = []
        for w_label, i_label, o_label in RULES:
            s = min(wm[w_label], im[i_label])               # fuzzy AND = min
            strengths.append({"waiting": w_label, "importance": i_label, "priority": o_label, "strength": s})
            agg = np.maximum(agg, np.minimum(s, self._out_mf[o_label]))  # implication=min, aggregation=max
        total = agg.sum()
        score = float(np.sum(agg * self.universe) / total) if total > 0 else 50.0  # centroid
        return FuzzyResult(score, wm, im, strengths)

    def score(self, waiting: float, importance: float) -> float:
        return self.infer(waiting, importance).score
