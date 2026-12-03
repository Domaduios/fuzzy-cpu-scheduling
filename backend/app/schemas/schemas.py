from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

PID = Field(min_length=1, max_length=20, pattern=r"^[A-Za-z0-9_\-]+$")


class ProcessIn(BaseModel):
    pid: str = PID
    arrival: float = Field(ge=0, description="Arrival time, >= 0")
    burst: float = Field(gt=0, description="Burst time, > 0")
    importance: float = Field(ge=0, le=10, description="Importance 0-10")


class ProcessOut(ProcessIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_sample: bool = False
    created_at: datetime


class RunRequest(BaseModel):
    algorithm: Literal["fuzzy", "priority", "fcfs"] = "fuzzy"
    dataset: Literal["current", "sample"] = "current"
    name: Optional[str] = Field(default=None, max_length=100)


class InferRequest(BaseModel):
    waiting: float = Field(ge=0, le=100)
    importance: float = Field(ge=0, le=10)


class GAOptimizeRequest(BaseModel):
    dataset: Literal["current", "sample"] = "current"
    name: Optional[str] = Field(default=None, max_length=100)
    population_size: int = Field(default=40, ge=4, le=500)
    generations: int = Field(default=60, ge=1, le=500)
    crossover_prob: float = Field(default=0.85, ge=0.0, le=1.0)
    mutation_prob: float = Field(default=0.15, ge=0.0, le=1.0)
    elitism_count: int = Field(default=2, ge=0, le=50)
    selection_method: Literal["tournament", "roulette"] = "tournament"
    tournament_size: int = Field(default=3, ge=2, le=20)
    objective: Literal["avg_waiting", "avg_turnaround", "makespan"] = "avg_waiting"
    seed: int = Field(default=42, ge=0, le=2147483647)

    @model_validator(mode="after")
    def check_bounds(self):
        if self.elitism_count >= self.population_size:
            raise ValueError("elitism_count must be strictly less than population_size")
        if self.tournament_size > self.population_size:
            raise ValueError("tournament_size cannot exceed population_size")
        return self


class PSOOptimizeRequest(BaseModel):
    dataset: Literal["current", "sample"] = "current"
    name: Optional[str] = Field(default=None, max_length=100)
    swarm_size: int = Field(default=40, ge=4, le=500)
    iterations: int = Field(default=60, ge=1, le=500)
    inertia: float = Field(default=0.7, ge=0.0, le=1.5)
    cognitive: float = Field(default=1.5, ge=0.0, le=4.0)
    social: float = Field(default=1.5, ge=0.0, le=4.0)
    v_max: float = Field(default=0.5, ge=0.05, le=1.0)
    objective: Literal["avg_waiting", "avg_turnaround", "makespan"] = "avg_waiting"
    seed: int = Field(default=42, ge=0, le=2147483647)


class ACOOptimizeRequest(BaseModel):
    dataset: Literal["current", "sample"] = "current"
    name: Optional[str] = Field(default=None, max_length=100)
    num_ants: int = Field(default=30, ge=4, le=200)
    iterations: int = Field(default=60, ge=1, le=500)
    alpha: float = Field(default=1.0, ge=0.1, le=5.0)
    beta: float = Field(default=2.0, ge=0.0, le=5.0)
    evaporation_rate: float = Field(default=0.3, ge=0.01, lt=1.0)
    deposit_strength: float = Field(default=10.0, ge=0.1, le=1000.0)
    objective: Literal["avg_waiting", "avg_turnaround", "makespan"] = "avg_waiting"
    seed: int = Field(default=42, ge=0, le=2147483647)


class OptimizationCompareRequest(BaseModel):
    dataset: Literal["current", "sample"] = "sample"
    objective: Literal["avg_waiting", "avg_turnaround", "makespan"] = "avg_waiting"
    population_size: int = Field(default=40, ge=4, le=300)
    iterations: int = Field(default=60, ge=1, le=300)
    seed: int = Field(default=42, ge=0, le=2147483647)


class ANNTrainRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=100)
    hidden_layers: list[int] = Field(default=[64, 32], min_length=1, max_length=4)
    activation: Literal["relu", "tanh", "logistic"] = "relu"
    solver: Literal["adam", "lbfgs", "sgd"] = "adam"
    alpha: float = Field(default=0.001, ge=0.0, le=10.0)
    learning_rate_init: float = Field(default=0.001, ge=1e-5, le=1.0)
    max_iter: int = Field(default=200, ge=10, le=1000)
    test_size: float = Field(default=0.2, ge=0.05, le=0.5)
    early_stopping: bool = True
    seed: int = Field(default=42, ge=0, le=2147483647)

    @model_validator(mode="after")
    def check_layers(self):
        if any(h < 2 or h > 256 for h in self.hidden_layers):
            raise ValueError("each hidden layer size must be between 2 and 256")
        return self


class ANNPredictRequest(BaseModel):
    features: dict[str, float] = Field(default_factory=dict)
