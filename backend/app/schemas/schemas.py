from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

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
