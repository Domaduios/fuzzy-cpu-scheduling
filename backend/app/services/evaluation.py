"""Runs all algorithms on one dataset and persists the outcome."""
from dataclasses import asdict
from sqlalchemy.orm import Session
from app.models.models import OptimizationRun, ProcessModel, SimulationRun, SimulationResultRow
from app.services import fuzzy_engine as fe
from app.services.ga.engine import GAConfig, run_ga
from app.services.optimization.aco import ACOConfig, run_aco
from app.services.optimization.pso import PSOConfig, run_pso
from app.services.scheduler import ALGORITHMS, Proc, simulate
from app.services.data import SAMPLE_PROCESSES

LABELS = {"fuzzy": "Fuzzy-Based Priority", "priority": "Conventional Priority", "fcfs": "FCFS"}


def fuzzy_settings() -> dict:
    return {"inference": "Mamdani", "and_operator": "min", "implication": "min (clipping)",
            "aggregation": "max", "defuzzification": "centroid", "resolution": fe.RESOLUTION,
            "conventional_priority": "round(importance) -> 0..10; higher = higher priority",
            "utilization_interval": "first arrival -> last completion"}


def dataset_for(db: Session, source: str) -> list[Proc]:
    if source == "sample":
        return [Proc(*t) for t in SAMPLE_PROCESSES]
    rows = db.query(ProcessModel).order_by(ProcessModel.id).all()
    return [Proc(r.pid, r.arrival, r.burst, r.importance) for r in rows]


def run_and_store(db: Session, algorithm: str, source: str, name: str | None) -> SimulationRun:
    procs = dataset_for(db, source)
    if not procs:
        raise ValueError("The dataset is empty. Add processes or load the sample dataset first.")
    sims = {a: simulate(procs, a) for a in ALGORITHMS}
    run = SimulationRun(
        name=name or f"{LABELS[algorithm]} run", selected_algorithm=algorithm, dataset_source=source,
        config=fuzzy_settings(), dataset=[asdict(p) for p in procs],
        metrics={a: s["metrics"] for a, s in sims.items()},
        timelines={a: s["timeline"] for a, s in sims.items()})
    for a, s in sims.items():
        for r in s["results"]:
            run.results.append(SimulationResultRow(
                algorithm=a, pid=r.pid, exec_order=r.order, arrival=r.arrival, burst=r.burst,
                importance=r.importance, decision_waiting=r.decision_waiting, priority_score=round(r.priority_score, 4),
                start=r.start, completion=r.completion, waiting=r.waiting, turnaround=r.turnaround, response=r.response))
    db.add(run); db.commit(); db.refresh(run)
    return run


def result_dict(r: SimulationResultRow) -> dict:
    return {k: getattr(r, k) for k in ("algorithm", "pid", "exec_order", "arrival", "burst", "importance",
            "decision_waiting", "priority_score", "start", "completion", "waiting", "turnaround", "response")}


def run_summary(run: SimulationRun) -> dict:
    return {"id": run.id, "name": run.name, "selected_algorithm": run.selected_algorithm,
            "dataset_source": run.dataset_source, "status": run.status, "created_at": run.created_at.isoformat(),
            "process_count": len(run.dataset), "metrics": run.metrics}


def run_detail(run: SimulationRun) -> dict:
    d = run_summary(run)
    d.update(config=run.config, dataset=run.dataset, timelines=run.timelines,
             results=[result_dict(r) for r in run.results])
    return d


def run_ga_and_store(db: Session, source: str, name: str | None, cfg: GAConfig) -> OptimizationRun:
    procs = dataset_for(db, source)
    if not procs:
        raise ValueError("The dataset is empty. Add processes or load the sample dataset first.")
    res = run_ga(procs, cfg)
    opt = OptimizationRun(
        name=name or f"GA Optimization (seed={cfg.seed})",
        algorithm="ga",
        dataset_source=source,
        config=res["config"],
        dataset=[asdict(p) for p in procs],
        best_chromosome=res["best_chromosome"],
        decoded_order=res["decoded_order"],
        best_fitness=res["best_fitness"],
        best_objective=res["best_objective"],
        runtime_ms=res["runtime_ms"],
        ga_metrics=res["ga_metrics"],
        ga_timeline=res["ga_timeline"],
        ga_results=res["ga_results"],
        history=res["history"],
        comparison_metrics=res["comparison_metrics"],
        comparison_timelines=res["comparison_timelines"],
    )
    db.add(opt)
    db.commit()
    db.refresh(opt)
    return opt


def _store_opt_result(db: Session, algorithm: str, source: str, name: str | None, procs: list[Proc], res: dict) -> OptimizationRun:
    opt = OptimizationRun(
        name=name,
        algorithm=algorithm,
        dataset_source=source,
        config=res["config"],
        dataset=[asdict(p) for p in procs],
        best_chromosome=res["best_chromosome"],
        decoded_order=res["decoded_order"],
        best_fitness=res["best_fitness"],
        best_objective=res["best_objective"],
        runtime_ms=res["runtime_ms"],
        ga_metrics=res["metrics"],
        ga_timeline=res["timeline"],
        ga_results=res["results"],
        history=res["history"],
        comparison_metrics=res["comparison_metrics"],
        comparison_timelines=res["comparison_timelines"],
    )
    db.add(opt)
    db.commit()
    db.refresh(opt)
    return opt


def run_pso_and_store(db: Session, source: str, name: str | None, cfg: PSOConfig) -> OptimizationRun:
    procs = dataset_for(db, source)
    if not procs:
        raise ValueError("The dataset is empty. Add processes or load the sample dataset first.")
    res = run_pso(procs, cfg)
    return _store_opt_result(db, "pso", source, name or f"PSO Optimization (seed={cfg.seed})", procs, res)


def run_aco_and_store(db: Session, source: str, name: str | None, cfg: ACOConfig) -> OptimizationRun:
    procs = dataset_for(db, source)
    if not procs:
        raise ValueError("The dataset is empty. Add processes or load the sample dataset first.")
    res = run_aco(procs, cfg)
    return _store_opt_result(db, "aco", source, name or f"ACO Optimization (seed={cfg.seed})", procs, res)


def compare_optimizers(db: Session, source: str, objective: str, pop_size: int, iterations: int, seed: int) -> dict:
    procs = dataset_for(db, source)
    if not procs:
        raise ValueError("The dataset is empty. Add processes or load the sample dataset first.")
    ga_res = run_ga(procs, GAConfig(population_size=pop_size, generations=iterations, objective=objective, seed=seed))
    pso_res = run_pso(procs, PSOConfig(swarm_size=pop_size, iterations=iterations, objective=objective, seed=seed))
    aco_res = run_aco(procs, ACOConfig(num_ants=pop_size, iterations=iterations, objective=objective, seed=seed))
    return {
        "dataset_source": source,
        "process_count": len(procs),
        "objective": objective,
        "seed": seed,
        "population_size": pop_size,
        "iterations": iterations,
        "baselines": {alg: simulate(procs, alg)["metrics"] for alg in ALGORITHMS},
        "ga": {
            "best_fitness": ga_res["best_fitness"],
            "best_objective": ga_res["best_objective"],
            "runtime_ms": ga_res["runtime_ms"],
            "decoded_order": ga_res["decoded_order"],
            "metrics": ga_res["ga_metrics"],
            "timeline": ga_res["ga_timeline"],
            "history": ga_res["history"],
        },
        "pso": {
            "best_fitness": pso_res["best_fitness"],
            "best_objective": pso_res["best_objective"],
            "runtime_ms": pso_res["runtime_ms"],
            "decoded_order": pso_res["decoded_order"],
            "metrics": pso_res["metrics"],
            "timeline": pso_res["timeline"],
            "history": pso_res["history"],
        },
        "aco": {
            "best_fitness": aco_res["best_fitness"],
            "best_objective": aco_res["best_objective"],
            "runtime_ms": aco_res["runtime_ms"],
            "decoded_order": aco_res["decoded_order"],
            "metrics": aco_res["metrics"],
            "timeline": aco_res["timeline"],
            "history": aco_res["history"],
        },
    }


def ga_run_summary(opt: OptimizationRun) -> dict:
    return {
        "id": opt.id,
        "name": opt.name,
        "algorithm": opt.algorithm or "ga",
        "dataset_source": opt.dataset_source,
        "status": opt.status,
        "created_at": opt.created_at.isoformat(),
        "process_count": len(opt.dataset),
        "config": opt.config,
        "best_fitness": opt.best_fitness,
        "best_objective": opt.best_objective,
        "runtime_ms": opt.runtime_ms or 0.0,
        "best_chromosome": opt.best_chromosome,
        "decoded_order": opt.decoded_order,
        "ga_metrics": opt.ga_metrics,
        "metrics": opt.ga_metrics,
    }


def ga_run_detail(opt: OptimizationRun) -> dict:
    d = ga_run_summary(opt)
    d.update(
        dataset=opt.dataset,
        ga_timeline=opt.ga_timeline,
        ga_results=opt.ga_results,
        history=opt.history,
        comparison_metrics=opt.comparison_metrics,
        comparison_timelines=opt.comparison_timelines,
    )
    return d
