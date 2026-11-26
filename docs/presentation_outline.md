# Presentation outline (10 slides)
1. Title and student details  2. Problem statement  3. Objectives  4. System architecture (diagram in report)
5. Fuzzy inputs/outputs  6. Membership functions and rule base  7. Scheduling algorithm (decision loop)
8. Simulation results and Gantt chart (from the saved run)  9. Performance comparison (bar charts)  10. Conclusion and future work

# Likely instructor questions
1. **Why fuzzy logic?** Waiting "a long time" and being "quite important" are vague concepts; fuzzy sets model them with graded membership and readable rules.
2. **Why Mamdani?** Its consequents are fuzzy sets, so the rule base is easy to read and explain; Sugeno would be more compact but less interpretable.
3. **How does fuzzification work?** Each crisp input is evaluated against every membership function, giving degrees in [0,1] (e.g. waiting 50 is Medium=1, Short=0, Long=0).
4. **What do membership functions represent?** The degree to which a value belongs to a linguistic term such as "Long waiting".
5. **How do rules affect output?** Each rule fires with strength min(antecedent degrees) and clips its output set; stronger rules pull the score toward their consequent.
6. **Why centroid?** It combines all fired rules into one smooth crisp value and changes continuously with the inputs.
7. **How does the scheduler pick a process?** At every decision it scores all arrived unfinished processes and runs the highest score to completion; ties go to earlier arrival, then ID.
8. **How is waiting time calculated?** Waiting = turnaround - burst = completion - arrival - burst. The fuzzy input is the current waiting (clock - arrival) at the decision.
9. **FCFS vs priority?** FCFS orders by arrival only; priority orders by a priority value regardless of arrival (among arrived processes).
10. **How is conventional priority assigned?** round(importance) in 0-10; a higher number means higher priority.
11. **How are utilization and throughput computed?** Utilization = busy time / (first arrival to last completion) x 100; throughput = completed processes / that interval.
12. **How was it validated?** 40 pytest tests: monotonic fuzzy behaviour, hand-checked metrics, invariants (no overlap, no early start, exact burst durations, determinism), API and DB tests.
13. **Why might fuzzy not always win?** Non-preemptive average waiting time is minimised by shortest-job-first; fuzzy ignores burst length, so on some workloads FCFS or priority can do as well or better. In the sample run the differences were small.
14. **What can't it model?** Preemption, I/O, multiple cores, context-switch cost, deadlines, burst-length prediction.
15. **Extensions?** Add remaining-time input, preemptive version, tune membership functions with a genetic algorithm, test on real traces, Sugeno comparison.
