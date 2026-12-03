from datetime import datetime, timezone
from sqlalchemy import CheckConstraint, ForeignKey, JSON, String, Float, Integer, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.db import Base


def now():
    return datetime.now(timezone.utc)


class ProcessModel(Base):
    __tablename__ = "processes"
    __table_args__ = (CheckConstraint("arrival >= 0"), CheckConstraint("burst > 0"),
                      CheckConstraint("importance >= 0 AND importance <= 10"))
    id: Mapped[int] = mapped_column(primary_key=True)
    pid: Mapped[str] = mapped_column(String(20), unique=True)
    arrival: Mapped[float] = mapped_column(Float)
    burst: Mapped[float] = mapped_column(Float)
    importance: Mapped[float] = mapped_column(Float)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    selected_algorithm: Mapped[str] = mapped_column(String(20))
    dataset_source: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="completed")
    config: Mapped[dict] = mapped_column(JSON)        # fuzzy settings used
    dataset: Mapped[list] = mapped_column(JSON)       # snapshot of input processes
    metrics: Mapped[dict] = mapped_column(JSON)       # {algorithm: aggregate metrics}
    timelines: Mapped[dict] = mapped_column(JSON)     # {algorithm: [segments]}
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    results: Mapped[list["SimulationResultRow"]] = relationship(
        back_populates="run", cascade="all, delete-orphan", order_by="SimulationResultRow.id")


class SimulationResultRow(Base):
    __tablename__ = "simulation_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("simulation_runs.id", ondelete="CASCADE"))
    algorithm: Mapped[str] = mapped_column(String(20))
    pid: Mapped[str] = mapped_column(String(20))
    exec_order: Mapped[int] = mapped_column(Integer)
    arrival: Mapped[float] = mapped_column(Float)
    burst: Mapped[float] = mapped_column(Float)
    importance: Mapped[float] = mapped_column(Float)
    decision_waiting: Mapped[float] = mapped_column(Float)
    priority_score: Mapped[float] = mapped_column(Float)
    start: Mapped[float] = mapped_column(Float)
    completion: Mapped[float] = mapped_column(Float)
    waiting: Mapped[float] = mapped_column(Float)
    turnaround: Mapped[float] = mapped_column(Float)
    response: Mapped[float] = mapped_column(Float)
    run: Mapped[SimulationRun] = relationship(back_populates="results")


class OptimizationRun(Base):
    __tablename__ = "optimization_runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    algorithm: Mapped[str] = mapped_column(String(20), default="ga")
    dataset_source: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="completed")
    config: Mapped[dict] = mapped_column(JSON)
    dataset: Mapped[list] = mapped_column(JSON)
    best_chromosome: Mapped[list] = mapped_column(JSON)
    decoded_order: Mapped[list] = mapped_column(JSON)
    best_fitness: Mapped[float] = mapped_column(Float)
    best_objective: Mapped[float] = mapped_column(Float)
    runtime_ms: Mapped[float] = mapped_column(Float, default=0.0)
    ga_metrics: Mapped[dict] = mapped_column(JSON)
    ga_timeline: Mapped[list] = mapped_column(JSON)
    ga_results: Mapped[list] = mapped_column(JSON)
    history: Mapped[list] = mapped_column(JSON)
    comparison_metrics: Mapped[dict] = mapped_column(JSON)
    comparison_timelines: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ANNModelRun(Base):
    __tablename__ = "ann_model_runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    model_type: Mapped[str] = mapped_column(String(60))
    dataset_name: Mapped[str] = mapped_column(String(120))
    architecture: Mapped[dict] = mapped_column(JSON)
    train_metrics: Mapped[dict] = mapped_column(JSON)
    test_metrics: Mapped[dict] = mapped_column(JSON)
    runtime_ms: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class ANNPredictionLog(Base):
    __tablename__ = "ann_predictions"
    id: Mapped[int] = mapped_column(primary_key=True)
    predicted_usr: Mapped[float] = mapped_column(Float)
    features: Mapped[dict] = mapped_column(JSON)
    model_test_r2: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
