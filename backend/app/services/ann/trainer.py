"""Training pipeline for scikit-learn MLPRegressor on Delve cpu_act dataset."""
from __future__ import annotations

from dataclasses import asdict, dataclass
import json
import logging
import time
from typing import Any

import joblib
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.services.ann.dataset import ANN_DATA_DIR, load_train_test
from app.services.ann.evaluator import evaluate_model

log = logging.getLogger("ann.trainer")

MODEL_PATH = ANN_DATA_DIR / "mlp_cpu_act.joblib"
EVAL_PATH = ANN_DATA_DIR / "ann_evaluation.json"

ACTIVATIONS = ("relu", "tanh", "logistic")
SOLVERS = ("adam", "lbfgs", "sgd")


@dataclass
class ANNConfig:
    hidden_layers: tuple[int, ...] = (64, 32)
    activation: str = "relu"
    solver: str = "adam"
    alpha: float = 0.001
    learning_rate_init: float = 0.001
    max_iter: int = 200
    test_size: float = 0.2
    early_stopping: bool = True
    seed: int = 42

    def validate(self) -> None:
        if not self.hidden_layers or len(self.hidden_layers) > 4:
            raise ValueError("hidden_layers must have between 1 and 4 layers")
        if any(h < 2 or h > 256 for h in self.hidden_layers):
            raise ValueError("each hidden layer size must be between 2 and 256")
        if self.activation not in ACTIVATIONS:
            raise ValueError(f"activation must be one of {ACTIVATIONS}")
        if self.solver not in SOLVERS:
            raise ValueError(f"solver must be one of {SOLVERS}")
        if not (0.0 <= self.alpha <= 10.0):
            raise ValueError("alpha must be between 0.0 and 10.0")
        if not (1e-5 <= self.learning_rate_init <= 1.0):
            raise ValueError("learning_rate_init must be between 1e-5 and 1.0")
        if not (10 <= self.max_iter <= 1000):
            raise ValueError("max_iter must be between 10 and 1000")
        if not (0.05 <= self.test_size <= 0.5):
            raise ValueError("test_size must be between 0.05 and 0.5")


def train_ann(config: ANNConfig | None = None, save_artifacts: bool = True) -> dict[str, Any]:
    """Train leakage-free StandardScaler + MLPRegressor pipeline and evaluate on unseen test split."""
    cfg = config or ANNConfig()
    cfg.validate()

    t_start = time.perf_counter()
    X_train, X_test, y_train, y_test, ds_summary = load_train_test(
        test_size=cfg.test_size, seed=cfg.seed
    )

    mlp = MLPRegressor(
        hidden_layer_sizes=cfg.hidden_layers,
        activation=cfg.activation,
        solver=cfg.solver,
        alpha=cfg.alpha,
        learning_rate_init=cfg.learning_rate_init,
        max_iter=cfg.max_iter,
        early_stopping=cfg.early_stopping if cfg.solver != "lbfgs" else False,
        validation_fraction=0.1,
        n_iter_no_change=15,
        random_state=cfg.seed,
    )

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("mlp", mlp),
    ])

    pipeline.fit(X_train, y_train)
    runtime_ms = round((time.perf_counter() - t_start) * 1000, 2)

    eval_res = evaluate_model(
        pipeline,
        X_train,
        y_train,
        X_test,
        y_test,
        feature_names=ds_summary["features"],
        seed=cfg.seed,
    )

    trained_mlp = pipeline.named_steps["mlp"]
    loss_curve = [
        {"epoch": idx + 1, "loss": round(float(val), 6)}
        for idx, val in enumerate(getattr(trained_mlp, "loss_curve_", []))
    ]
    val_scores = [
        {"epoch": idx + 1, "r2": round(float(val), 6)}
        for idx, val in enumerate(getattr(trained_mlp, "validation_scores_", []))
    ]

    result: dict[str, Any] = {
        "model_type": "MLPRegressor (scikit-learn)",
        "architecture": {
            "input_dim": ds_summary["num_features"],
            "hidden_layers": list(cfg.hidden_layers),
            "output_dim": 1,
            "activation": cfg.activation,
            "solver": cfg.solver,
            "alpha": cfg.alpha,
            "learning_rate_init": cfg.learning_rate_init,
            "max_iter": cfg.max_iter,
            "n_iter_completed": int(getattr(trained_mlp, "n_iter_", 0)),
            "early_stopping": bool(mlp.early_stopping),
            "seed": cfg.seed,
        },
        "dataset": ds_summary,
        "train_metrics": eval_res["train_metrics"],
        "test_metrics": eval_res["test_metrics"],
        "loss_curve": loss_curve,
        "validation_scores": val_scores,
        "scatter_points": eval_res["scatter_points"],
        "feature_importance": eval_res["feature_importance"],
        "runtime_ms": runtime_ms,
        "config": asdict(cfg),
    }

    if save_artifacts:
        ANN_DATA_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(pipeline, MODEL_PATH)
        EVAL_PATH.write_text(json.dumps(result, indent=2), encoding="utf-8")
        log.info("Saved ANN model to %s (test R2=%.4f, RMSE=%.4f)", MODEL_PATH, result["test_metrics"]["r2"], result["test_metrics"]["rmse"])

    return result
