"""Dataset loading, inspection, cleaning, and leakage-free splitting for ANN."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd
from sklearn.datasets import fetch_openml
from sklearn.model_selection import train_test_split

from app.core.config import BASE_DIR

ANN_DATA_DIR = BASE_DIR / "data" / "ann"
DATASET_CSV = ANN_DATA_DIR / "cpu_act_openml_197.csv"
DATASET_INFO = ANN_DATA_DIR / "dataset_info.json"

FEATURE_DESCRIPTIONS: dict[str, str] = {
    "lread": "Reads/sec between system buffers and user memory",
    "lwrite": "Writes/sec between system buffers and user memory",
    "scall": "System calls per second",
    "sread": "System read calls per second",
    "swrite": "System write calls per second",
    "fork": "Process fork system calls per second",
    "exec": "Process exec system calls per second",
    "rchar": "Characters transferred by read calls per second",
    "wchar": "Characters transferred by write calls per second",
    "pgout": "Page-out requests per second",
    "ppgout": "Pages paged out per second",
    "pgfree": "Pages placed on free list per second",
    "pgscan": "Pages scanned by page daemon per second",
    "atch": "Page attaches per second",
    "pgin": "Page-in requests per second",
    "ppgin": "Pages paged in per second",
    "pflt": "Page faults from protection errors per second",
    "vflt": "Page faults from address translation per second",
    "runqsz": "Process run-queue size (scheduled ready processes)",
    "freemem": "Memory pages available to user processes",
    "freeswap": "Disk blocks available for page swapping",
}

TARGET_NAME = "usr"


def load_raw_dataframe() -> pd.DataFrame:
    """Load the Delve cpu_act (OpenML 197) dataset from local CSV or OpenML."""
    ANN_DATA_DIR.mkdir(parents=True, exist_ok=True)
    if DATASET_CSV.exists():
        df = pd.read_csv(DATASET_CSV)
    else:
        ds = fetch_openml(data_id=197, as_frame=True, parser="auto")
        df = ds.frame
        df.to_csv(DATASET_CSV, index=False)
    return df


def inspect_and_clean(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Validate numeric types, drop any missing/duplicate rows if present, and return summary."""
    raw_rows = int(df.shape[0])
    missing_before = int(df.isna().sum().sum())
    cleaned = df.apply(pd.to_numeric, errors="coerce").dropna().reset_index(drop=True)
    missing_after = int(cleaned.isna().sum().sum())

    if TARGET_NAME not in cleaned.columns:
        raise ValueError(f"Expected target column '{TARGET_NAME}' not found in dataset")

    feature_cols = [c for c in cleaned.columns if c != TARGET_NAME]
    summary = {
        "dataset_name": "Delve Computer Activity Database (cpu_act)",
        "openml_id": 197,
        "source_url": "https://www.openml.org/d/197",
        "original_url": "https://www.cs.toronto.edu/~delve/data/comp-activ/desc.html",
        "raw_rows": raw_rows,
        "clean_rows": int(cleaned.shape[0]),
        "num_features": len(feature_cols),
        "features": feature_cols,
        "feature_descriptions": FEATURE_DESCRIPTIONS,
        "target": TARGET_NAME,
        "target_description": "Percentage of time CPUs run in user mode (0–100%)",
        "missing_values_before": missing_before,
        "missing_values_after": missing_after,
        "target_stats": {
            "min": round(float(cleaned[TARGET_NAME].min()), 4),
            "max": round(float(cleaned[TARGET_NAME].max()), 4),
            "mean": round(float(cleaned[TARGET_NAME].mean()), 4),
            "std": round(float(cleaned[TARGET_NAME].std()), 4),
        },
    }
    return cleaned, summary


def load_train_test(test_size: float = 0.2, seed: int = 42):
    """Return (X_train, X_test, y_train, y_test, summary) with strict train/test separation."""
    if not (0.05 <= test_size <= 0.5):
        raise ValueError("test_size must be between 0.05 and 0.5")
    raw = load_raw_dataframe()
    cleaned, summary = inspect_and_clean(raw)
    feature_cols = summary["features"]
    X = cleaned[feature_cols]
    y = cleaned[TARGET_NAME]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=seed
    )
    summary["train_rows"] = int(len(X_train))
    summary["test_rows"] = int(len(X_test))
    summary["test_size"] = test_size
    summary["seed"] = seed
    summary["feature_medians"] = {
        col: round(float(X_train[col].median()), 4) for col in feature_cols
    }
    summary["feature_ranges"] = {
        col: [round(float(X_train[col].min()), 4), round(float(X_train[col].max()), 4)]
        for col in feature_cols
    }
    DATASET_INFO.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return X_train, X_test, y_train, y_test, summary
