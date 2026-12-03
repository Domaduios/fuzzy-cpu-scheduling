"""Evaluation metrics and inspection helpers for ANN regression."""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.inspection import permutation_importance
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def compute_regression_metrics(y_true, y_pred) -> dict[str, float]:
    """Compute MAE, MSE, RMSE, and R^2 for continuous regression."""
    mae = float(mean_absolute_error(y_true, y_pred))
    mse = float(mean_squared_error(y_true, y_pred))
    rmse = float(math.sqrt(mse))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 4),
        "mse": round(mse, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 6),
    }


def evaluate_model(pipeline, X_train, y_train, X_test, y_test, feature_names: list[str], seed: int = 42) -> dict[str, Any]:
    """Evaluate trained pipeline on train and unseen test splits, plus permutation importance."""
    y_train_pred = pipeline.predict(X_train)
    y_test_pred = pipeline.predict(X_test)

    train_metrics = compute_regression_metrics(y_train, y_train_pred)
    test_metrics = compute_regression_metrics(y_test, y_test_pred)

    # Sample up to 250 test points for Actual vs Predicted visualization
    step = max(1, len(y_test) // 250)
    y_true_arr = np.asarray(y_test, dtype=float)
    y_pred_arr = np.asarray(y_test_pred, dtype=float)
    scatter_points = [
        {"actual": round(float(a), 3), "predicted": round(float(p), 3)}
        for a, p in zip(y_true_arr[::step], y_pred_arr[::step])
    ][:250]

    # Permutation importance on unseen test set (5 repeats for speed & stability)
    perm = permutation_importance(pipeline, X_test, y_test, n_repeats=5, random_state=seed, n_jobs=1)
    importance_list = sorted(
        [
            {
                "feature": name,
                "importance": round(float(mean_imp), 5),
                "std": round(float(std_imp), 5),
            }
            for name, mean_imp, std_imp in zip(feature_names, perm.importances_mean, perm.importances_std)
        ],
        key=lambda item: item["importance"],
        reverse=True,
    )

    return {
        "train_metrics": train_metrics,
        "test_metrics": test_metrics,
        "scatter_points": scatter_points,
        "feature_importance": importance_list,
    }
