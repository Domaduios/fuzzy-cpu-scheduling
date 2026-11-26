# Fuzzy design

| Variable | Range | Sets (parameters) |
|---|---|---|
| Waiting time | 0-100 | Short trap(0,0,15,40); Medium tri(20,50,80); Long trap(60,85,100,100) |
| Importance | 0-10 | Low trap(0,0,2,5); Medium tri(2.5,5,7.5); High trap(5,8,10,10) |
| Priority | 0-100 | Very Low trap(0,0,10,25); Low tri(10,30,50); Medium tri(30,50,70); High tri(50,70,90); Very High trap(75,90,100,100) |

Rules (waiting, importance -> priority): S/L->VL, S/M->L, S/H->M, M/L->L, M/M->M, M/H->H, L/L->M, L/M->H, L/H->VH.

Operators: AND = min, implication = min (clipping), aggregation = max, defuzzification = centroid on a 0.5-step universe.
Inputs outside the ranges are clamped. Verified by tests: coverage of all ranges, outputs in [0,100], and score is
non-decreasing in both waiting time and importance for the chosen parameters.

Scheduling: non-preemptive; at each decision the fuzzy score is recomputed with waiting = clock - arrival.
Ties: earlier arrival, then process ID. Conventional priority = round(importance), higher = higher priority.
Utilization = busy time / (last completion - first arrival) x 100; throughput = processes / same interval.
