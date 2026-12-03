"""Inference / prediction utilities for the trained ANN MLPRegressor model."""
from __future__ import annotations

import json
from typing import Any

import joblib
import pandas as pd

from app.services.ann.trainer import EVAL_PATH, MODEL_PATH


class ANNModelNotReadyError(RuntimeError):
    """Raised when the trained ANN model or metadata file is unavailable."""


def load_ann_metadata() -> dict[str, Any]:
    if not EVAL_PATH.exists():
        raise ANNModelNotReadyError("ANN evaluation metadata not found. Train the ANN model first.")
    return json.loads(EVAL_PATH.read_text(encoding="utf-8"))


def predict_cpu_utilization(features_input: dict[str, float]) -> dict[str, Any]:
    """Predict CPU user-mode utilization (%) from system workload features."""
    if not MODEL_PATH.exists():
        raise ANNModelNotReadyError("Trained ANN model artifact not found. Train the ANN model first.")

    meta = load_ann_metadata()
    feature_names: list[str] = meta["dataset"]["features"]
    medians: dict[str, float] = meta["dataset"]["feature_medians"]

    unknown = set(features_input.keys()) - set(feature_names)
    if unknown:
        raise ValueError(f"Unknown feature(s): {sorted(unknown)}")

    # Fill any omitted features with training-set medians (never test-set statistics)
    row: dict[str, float] = {}
    for col in feature_names:
        val = features_input.get(col, medians[col])
        fval = float(val)
        if fval < 0:
            raise ValueError(f"Feature '{col}' must be non-negative (got {fval})")
        row[col] = fval

    pipeline = joblib.load(MODEL_PATH)
    df = pd.DataFrame([row], columns=feature_names)
    raw_pred = float(pipeline.predict(df)[0])
    clamped_pred = max(0.0, min(100.0, raw_pred))

    return {
        "predicted_cpu_usr_percent": round(clamped_pred, 4),
        "raw_prediction": round(raw_pred, 4),
        "target": meta["dataset"]["target"],
        "features_used": row,
        "model_test_r2": meta["test_metrics"]["r2"],
        "model_test_rmse": meta["test_metrics"]["rmse"],
    }
