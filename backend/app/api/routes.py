import csv, io, json, logging
from pathlib import Path
import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, Query
from fastapi.responses import FileResponse, Response
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from pydantic import ValidationError
from app.core.config import settings
from app.database.db import get_db
from app.models.models import ANNModelRun, ANNPredictionLog, OptimizationRun, ProcessModel, SimulationRun
from app.schemas.schemas import (
    ACOOptimizeRequest,
    ANNPredictRequest,
    ANNTrainRequest,
    GAOptimizeRequest,
    OptimizationCompareRequest,
    ProcessIn,
    ProcessOut,
    PSOOptimizeRequest,
    RunRequest,
    InferRequest,
)
from app.services import fuzzy_engine as fe
from app.services.ann import (
    ANNConfig,
    ANNModelNotReadyError,
    load_ann_metadata,
    predict_cpu_utilization,
    train_ann,
)
from app.services.data import SAMPLE_PROCESSES
from app.services.evaluation import (
    LABELS,
    compare_optimizers,
    fuzzy_settings,
    ga_run_detail,
    ga_run_summary,
    result_dict,
    run_aco_and_store,
    run_and_store,
    run_detail,
    run_ga_and_store,
    run_pso_and_store,
    run_summary,
)
from app.services.ga.engine import GAConfig
from app.services.optimization.aco import ACOConfig
from app.services.optimization.pso import PSOConfig

log = logging.getLogger("api")
router = APIRouter(prefix="/api")
_engine = fe.FuzzyEngine()


def _get_run(db: Session, sid: int) -> SimulationRun:
    run = db.get(SimulationRun, sid)
    if not run:
        raise HTTPException(404, f"Simulation {sid} not found")
    return run


def _get_proc(db: Session, pid: int) -> ProcessModel:
    p = db.get(ProcessModel, pid)
    if not p:
        raise HTTPException(404, f"Process {pid} not found")
    return p


@router.get("/health")
def health():
    return {"status": "ok"}


# ---------------- processes ----------------
@router.get("/processes", response_model=list[ProcessOut])
def list_processes(db: Session = Depends(get_db)):
    return db.query(ProcessModel).order_by(ProcessModel.id).all()


@router.post("/processes", response_model=ProcessOut, status_code=201)
def create_process(body: ProcessIn, db: Session = Depends(get_db)):
    p = ProcessModel(**body.model_dump())
    db.add(p)
    try:
        db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, f"Process ID '{body.pid}' already exists")
    db.refresh(p); return p


@router.post("/processes/bulk", response_model=list[ProcessOut], status_code=201)
def bulk_create(body: list[ProcessIn], replace: bool = False, db: Session = Depends(get_db)):
    if len(body) > settings.max_csv_rows:
        raise HTTPException(413, f"Too many rows (max {settings.max_csv_rows})")
    ids = [b.pid for b in body]
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "Duplicate process IDs in the submitted data")
    if replace:
        db.query(ProcessModel).delete()
    rows = [ProcessModel(**b.model_dump()) for b in body]
    db.add_all(rows)
    try:
        db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, "One or more process IDs already exist")
    return rows


@router.delete("/processes", status_code=204)
def clear_processes(db: Session = Depends(get_db)):
    db.query(ProcessModel).delete(); db.commit()


@router.post("/processes/load-sample", response_model=list[ProcessOut])
def load_sample(db: Session = Depends(get_db)):
    db.query(ProcessModel).delete()
    rows = [ProcessModel(pid=a, arrival=b, burst=c, importance=d, is_sample=True) for a, b, c, d in SAMPLE_PROCESSES]
    db.add_all(rows); db.commit()
    return rows


@router.post("/processes/import-csv", response_model=list[ProcessOut], status_code=201)
async def import_csv(file: UploadFile = File(...), replace: bool = False, db: Session = Depends(get_db)):
    raw = await file.read(settings.max_csv_bytes + 1)
    if len(raw) > settings.max_csv_bytes:
        raise HTTPException(413, "CSV file is too large")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "CSV must be UTF-8 encoded")
    reader = csv.DictReader(io.StringIO(text))
    need = {"pid", "arrival", "burst", "importance"}
    if not reader.fieldnames or not need.issubset({f.strip().lower() for f in reader.fieldnames}):
        raise HTTPException(422, "CSV header must contain: pid, arrival, burst, importance")
    items = []
    for n, row in enumerate(reader, start=2):
        if n - 1 > settings.max_csv_rows:
            raise HTTPException(413, f"Too many rows (max {settings.max_csv_rows})")
        row = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        try:
            items.append(ProcessIn(**{k: row[k] for k in need}))
        except (ValidationError, KeyError) as e:
            msg = e.errors()[0]["msg"] if isinstance(e, ValidationError) else "missing column"
            raise HTTPException(422, f"Row {n}: {msg}")
    if not items:
        raise HTTPException(422, "CSV contains no data rows")
    return bulk_create(items, replace=replace, db=db)


@router.get("/processes/{process_id}", response_model=ProcessOut)
def get_process(process_id: int, db: Session = Depends(get_db)):
    return _get_proc(db, process_id)


@router.put("/processes/{process_id}", response_model=ProcessOut)
def update_process(process_id: int, body: ProcessIn, db: Session = Depends(get_db)):
    p = _get_proc(db, process_id)
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    p.is_sample = False
    try:
        db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409, f"Process ID '{body.pid}' already exists")
    return p


@router.delete("/processes/{process_id}", status_code=204)
def delete_process(process_id: int, db: Session = Depends(get_db)):
    db.delete(_get_proc(db, process_id)); db.commit()


# ---------------- simulations ----------------
@router.post("/simulations/run", status_code=201)
def run_simulation(body: RunRequest, db: Session = Depends(get_db)):
    try:
        run = run_and_store(db, body.algorithm, body.dataset, body.name)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return run_summary(run)


@router.get("/simulations")
def list_simulations(db: Session = Depends(get_db)):
    return [run_summary(r) for r in db.query(SimulationRun).order_by(SimulationRun.id.desc()).all()]


@router.get("/simulations/{sid}")
def get_simulation(sid: int, db: Session = Depends(get_db)):
    return run_detail(_get_run(db, sid))


@router.delete("/simulations/{sid}", status_code=204)
def delete_simulation(sid: int, db: Session = Depends(get_db)):
    db.delete(_get_run(db, sid)); db.commit()


@router.get("/simulations/{sid}/results")
def simulation_results(sid: int, algorithm: str | None = None, db: Session = Depends(get_db)):
    run = _get_run(db, sid)
    alg = algorithm or run.selected_algorithm
    if alg not in run.metrics:
        raise HTTPException(422, "Unknown algorithm")
    return {"id": run.id, "algorithm": alg, "label": LABELS[alg], "metrics": run.metrics[alg],
            "timeline": run.timelines[alg], "results": [result_dict(r) for r in run.results if r.algorithm == alg]}


@router.get("/simulations/{sid}/comparison")
def simulation_comparison(sid: int, db: Session = Depends(get_db)):
    run = _get_run(db, sid)
    return {"id": run.id, "name": run.name, "labels": LABELS, "metrics": run.metrics, "timelines": run.timelines}


@router.get("/simulations/{sid}/export.csv")
def export_csv(sid: int, algorithm: str | None = None, db: Session = Depends(get_db)):
    run = _get_run(db, sid); alg = algorithm or run.selected_algorithm
    rows = [result_dict(r) for r in run.results if r.algorithm == alg]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()) if rows else ["pid"]); w.writeheader(); w.writerows(rows)
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="simulation_{sid}_{alg}.csv"'})


@router.get("/simulations/{sid}/export.json")
def export_json(sid: int, db: Session = Depends(get_db)):
    return Response(json.dumps(run_detail(_get_run(db, sid)), indent=2), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="simulation_{sid}.json"'})


def _report(sid, kind, student_name, student_id, db):
    from app.services import report_generator as rg
    run = _get_run(db, sid)
    out_dir = Path(settings.reports_dir); out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"fuzzy_cpu_scheduling_report_{sid}.{kind}"
    name, ident = student_name or settings.student_name, student_id or settings.student_id
    (rg.build_pdf if kind == "pdf" else rg.build_docx)(run_detail(run), path, name, ident)
    mt = "application/pdf" if kind == "pdf" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    return FileResponse(path, media_type=mt, filename=path.name)


@router.get("/simulations/{sid}/report.pdf")
def report_pdf(sid: int, student_name: str | None = Query(None, max_length=100),
               student_id: str | None = Query(None, max_length=40), db: Session = Depends(get_db)):
    return _report(sid, "pdf", student_name, student_id, db)


@router.get("/simulations/{sid}/report.docx")
def report_docx(sid: int, student_name: str | None = Query(None, max_length=100),
                student_id: str | None = Query(None, max_length=40), db: Session = Depends(get_db)):
    return _report(sid, "docx", student_name, student_id, db)


# ---------------- fuzzy ----------------
def _curve(sets, lo, hi, step):
    xs = np.arange(lo, hi + step / 2, step)
    mus = {k: fe.membership(xs, p) for k, p in sets.items()}
    return [{"x": round(float(x), 3), **{k: round(float(mus[k][i]), 4) for k in sets}} for i, x in enumerate(xs)]


@router.get("/fuzzy/membership-functions")
def membership_functions():
    def var(name, sets, rng, step):
        return {"name": name, "range": list(rng), "sets": {k: list(v) for k, v in sets.items()},
                "types": {k: "triangular" if len(v) == 3 else "trapezoidal" for k, v in sets.items()},
                "curve": _curve(sets, rng[0], rng[1], step)}
    return {"waiting": var("Waiting Time", fe.WAITING_SETS, fe.WAITING_RANGE, 1),
            "importance": var("Process Importance", fe.IMPORTANCE_SETS, fe.IMPORTANCE_RANGE, 0.1),
            "priority": var("Scheduling Priority Score", fe.PRIORITY_SETS, fe.PRIORITY_RANGE, 1)}


@router.get("/fuzzy/rules")
def rules():
    return [{"id": i + 1, "waiting": w, "importance": im, "priority": o,
             "text": f"IF waiting time is {w} AND importance is {im} THEN priority is {o}"}
            for i, (w, im, o) in enumerate(fe.RULES)]


@router.get("/fuzzy/config")
def fuzzy_config():
    return {"settings": fuzzy_settings(), "editable": False,
            "note": "Configuration is defined in backend/app/services/fuzzy_engine.py and is read-only in the UI.",
            "membership_functions": membership_functions(), "rules": rules()}


@router.post("/fuzzy/infer")
def infer(body: InferRequest):
    r = _engine.infer(body.waiting, body.importance)
    agg = np.zeros_like(_engine.universe)
    for s in r.rule_strengths:
        agg = np.maximum(agg, np.minimum(s["strength"], _engine._out_mf[s["priority"]]))
    return {"score": round(r.score, 4), "waiting_memberships": r.waiting_memberships,
            "importance_memberships": r.importance_memberships, "rule_strengths": r.rule_strengths,
            "aggregated": [{"x": float(x), "mu": round(float(m), 4)} for x, m in zip(_engine.universe[::2], agg[::2])]}


# ---------------- dashboard ----------------
@router.get("/dashboard/summary")
def dashboard(db: Session = Depends(get_db)):
    runs = db.query(SimulationRun).order_by(SimulationRun.id.desc()).all()
    latest = runs[0] if runs else None
    sel = lambda r: r.metrics[r.selected_algorithm]
    avg = lambda key: round(sum(sel(r)[key] for r in runs) / len(runs), 3) if runs else None
    return {"total_processes": db.query(func.count(ProcessModel.id)).scalar(), "simulations": len(runs),
            "avg_waiting": avg("avg_waiting"), "avg_turnaround": avg("avg_turnaround"), "avg_response": avg("avg_response"),
            "latest": run_summary(latest) if latest else None,
            "recent": [{"id": r.id, "name": r.name, "algorithm": r.selected_algorithm,
                        "avg_waiting": sel(r)["avg_waiting"], "avg_turnaround": sel(r)["avg_turnaround"],
                        "avg_response": sel(r)["avg_response"]} for r in reversed(runs[:8])]}


# ---------------- genetic algorithm optimization ----------------
def _get_ga_run(db: Session, oid: int) -> OptimizationRun:
    opt = db.get(OptimizationRun, oid)
    if not opt:
        raise HTTPException(404, f"GA optimization run {oid} not found")
    return opt


@router.post("/optimization/ga/run", status_code=201)
def run_ga_optimization(body: GAOptimizeRequest, db: Session = Depends(get_db)):
    cfg = GAConfig(
        population_size=body.population_size,
        generations=body.generations,
        crossover_prob=body.crossover_prob,
        mutation_prob=body.mutation_prob,
        elitism_count=body.elitism_count,
        selection_method=body.selection_method,
        tournament_size=body.tournament_size,
        objective=body.objective,
        seed=body.seed,
    )
    try:
        opt = run_ga_and_store(db, body.dataset, body.name, cfg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return ga_run_detail(opt)


@router.get("/optimization/ga/runs")
def list_ga_optimizations(db: Session = Depends(get_db)):
    rows = db.query(OptimizationRun).filter(OptimizationRun.algorithm == "ga").order_by(OptimizationRun.id.desc()).all()
    return [ga_run_summary(r) for r in rows]


@router.get("/optimization/ga/runs/{oid}")
def get_ga_optimization(oid: int, db: Session = Depends(get_db)):
    return ga_run_detail(_get_ga_run(db, oid))


@router.delete("/optimization/ga/runs/{oid}", status_code=204)
def delete_ga_optimization(oid: int, db: Session = Depends(get_db)):
    db.delete(_get_ga_run(db, oid))
    db.commit()


# ---------------- PSO, ACO & unified optimization endpoints ----------------
@router.post("/optimization/pso/run", status_code=201)
def run_pso_optimization(body: PSOOptimizeRequest, db: Session = Depends(get_db)):
    cfg = PSOConfig(
        swarm_size=body.swarm_size,
        iterations=body.iterations,
        inertia=body.inertia,
        cognitive=body.cognitive,
        social=body.social,
        v_max=body.v_max,
        objective=body.objective,
        seed=body.seed,
    )
    try:
        opt = run_pso_and_store(db, body.dataset, body.name, cfg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return ga_run_detail(opt)


@router.post("/optimization/aco/run", status_code=201)
def run_aco_optimization(body: ACOOptimizeRequest, db: Session = Depends(get_db)):
    cfg = ACOConfig(
        num_ants=body.num_ants,
        iterations=body.iterations,
        alpha=body.alpha,
        beta=body.beta,
        evaporation_rate=body.evaporation_rate,
        deposit_strength=body.deposit_strength,
        objective=body.objective,
        seed=body.seed,
    )
    try:
        opt = run_aco_and_store(db, body.dataset, body.name, cfg)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return ga_run_detail(opt)


@router.get("/optimization/runs")
def list_all_optimizations(algorithm: str | None = Query(None), db: Session = Depends(get_db)):
    q = db.query(OptimizationRun)
    if algorithm:
        if algorithm not in ("ga", "pso", "aco"):
            raise HTTPException(422, "algorithm must be ga, pso, or aco")
        q = q.filter(OptimizationRun.algorithm == algorithm)
    rows = q.order_by(OptimizationRun.id.desc()).all()
    return [ga_run_summary(r) for r in rows]


@router.get("/optimization/runs/{oid}")
def get_any_optimization(oid: int, db: Session = Depends(get_db)):
    return ga_run_detail(_get_ga_run(db, oid))


@router.delete("/optimization/runs/{oid}", status_code=204)
def delete_any_optimization(oid: int, db: Session = Depends(get_db)):
    db.delete(_get_ga_run(db, oid))
    db.commit()


@router.post("/optimization/compare")
def compare_all_optimizers(body: OptimizationCompareRequest, db: Session = Depends(get_db)):
    try:
        return compare_optimizers(
            db,
            body.dataset,
            body.objective,
            body.population_size,
            body.iterations,
            body.seed,
        )
    except ValueError as e:
        raise HTTPException(422, str(e))


# ---------------- artificial neural network (ANN) ----------------
@router.get("/ann/status")
def ann_status(db: Session = Depends(get_db)):
    runs = db.query(ANNModelRun).order_by(ANNModelRun.id.desc()).limit(10).all()
    preds = db.query(ANNPredictionLog).order_by(ANNPredictionLog.id.desc()).limit(15).all()
    history_runs = [
        {
            "id": r.id,
            "name": r.name,
            "model_type": r.model_type,
            "architecture": r.architecture,
            "train_metrics": r.train_metrics,
            "test_metrics": r.test_metrics,
            "runtime_ms": r.runtime_ms,
            "created_at": r.created_at.isoformat(),
        }
        for r in runs
    ]
    recent_preds = [
        {
            "id": p.id,
            "predicted_usr": p.predicted_usr,
            "features": p.features,
            "model_test_r2": p.model_test_r2,
            "created_at": p.created_at.isoformat(),
        }
        for p in preds
    ]
    try:
        meta = load_ann_metadata()
        return {"ready": True, "evaluation": meta, "model_runs": history_runs, "recent_predictions": recent_preds}
    except ANNModelNotReadyError as e:
        return {"ready": False, "detail": str(e), "model_runs": history_runs, "recent_predictions": recent_preds}


@router.post("/ann/train", status_code=201)
def ann_train(body: ANNTrainRequest, db: Session = Depends(get_db)):
    cfg = ANNConfig(
        hidden_layers=tuple(body.hidden_layers),
        activation=body.activation,
        solver=body.solver,
        alpha=body.alpha,
        learning_rate_init=body.learning_rate_init,
        max_iter=body.max_iter,
        test_size=body.test_size,
        early_stopping=body.early_stopping,
        seed=body.seed,
    )
    try:
        res = train_ann(cfg, save_artifacts=True)
    except ValueError as e:
        raise HTTPException(422, str(e))

    row = ANNModelRun(
        name=body.name or f"MLPRegressor {body.hidden_layers} ({body.activation})",
        model_type=res["model_type"],
        dataset_name=res["dataset"]["dataset_name"],
        architecture=res["architecture"],
        train_metrics=res["train_metrics"],
        test_metrics=res["test_metrics"],
        runtime_ms=res["runtime_ms"],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "evaluation": res}


@router.post("/ann/predict")
def ann_predict(body: ANNPredictRequest, db: Session = Depends(get_db)):
    try:
        pred = predict_cpu_utilization(body.features)
    except ANNModelNotReadyError as e:
        raise HTTPException(503, str(e))
    except ValueError as e:
        raise HTTPException(422, str(e))

    log_row = ANNPredictionLog(
        predicted_usr=pred["predicted_cpu_usr_percent"],
        features=body.features,
        model_test_r2=pred["model_test_r2"],
    )
    db.add(log_row)
    db.commit()
    db.refresh(log_row)
    return {"id": log_row.id, **pred}
