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
