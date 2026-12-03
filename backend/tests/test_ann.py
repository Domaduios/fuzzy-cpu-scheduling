"""Unit and API tests for the ANN CPU utilization prediction module."""
from __future__ import annotations

from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.services.ann import predictor, trainer
from app.services.ann.dataset import (
    inspect_and_clean,
    load_raw_dataframe,
    load_train_test,
)
from app.services.ann.predictor import (
    ANNModelNotReadyError,
    predict_cpu_utilization,
)
from app.services.ann.trainer import ANNConfig, train_ann


def test_dataset_load_clean_and_leakage_free_split():
    raw = load_raw_dataframe()
    cleaned, summary = inspect_and_clean(raw)

    assert summary["clean_rows"] == 8192
    assert summary["num_features"] == 21
    assert summary["target"] == "usr"
    assert summary["missing_values_after"] == 0
    assert cleaned.shape == (8192, 22)

    X_train, X_test, y_train, y_test, split_summary = load_train_test(test_size=0.2, seed=42)
    assert len(X_train) == 6553
    assert len(X_test) == 1639
    assert len(y_train) == 6553
    assert len(y_test) == 1639
    assert set(X_train.index).isdisjoint(set(X_test.index))

    # Leakage-free check: medians must match training split only
    for col in X_train.columns:
        assert split_summary["feature_medians"][col] == pytest.approx(float(X_train[col].median()), rel=1e-6)


def test_train_ann_reproducibility_and_config_validation():
    cfg = ANNConfig(hidden_layers=(32, 16), learning_rate_init=0.01, max_iter=80, seed=42)
    r1 = train_ann(cfg, save_artifacts=False)
    r2 = train_ann(cfg, save_artifacts=False)

    assert r1["train_metrics"] == r2["train_metrics"]
    assert r1["test_metrics"] == r2["test_metrics"]
    assert r1["loss_curve"] == r2["loss_curve"]
    assert r1["test_metrics"]["r2"] > 0.90
    assert r1["test_metrics"]["rmse"] >= r1["test_metrics"]["mae"] >= 0.0
    assert len(r1["feature_importance"]) == 21

    with pytest.raises(ValueError):
        ANNConfig(hidden_layers=()).validate()
    with pytest.raises(ValueError):
        ANNConfig(activation="sigmoid_invalid").validate()
    with pytest.raises(ValueError):
        ANNConfig(solver="rmsprop").validate()
    with pytest.raises(ValueError):
        ANNConfig(max_iter=5).validate()


def test_predict_cpu_utilization_valid_partial_and_errors(monkeypatch, tmp_path):
    # Partial input uses training medians for omitted features
    res = predict_cpu_utilization({"runqsz": 4.0, "fork": 1.2, "exec": 2.5})
    assert 0.0 <= res["predicted_cpu_usr_percent"] <= 100.0
    assert res["target"] == "usr"
    assert len(res["features_used"]) == 21
    assert res["features_used"]["runqsz"] == 4.0

    # Unknown feature rejected
    with pytest.raises(ValueError, match="Unknown feature"):
        predict_cpu_utilization({"nonexistent_metric": 1.0})

    # Negative feature rejected
    with pytest.raises(ValueError, match="non-negative"):
        predict_cpu_utilization({"runqsz": -2.0})

    # Missing model artifact raises ANNModelNotReadyError
    monkeypatch.setattr(predictor, "MODEL_PATH", tmp_path / "missing_model.joblib")
    with pytest.raises(ANNModelNotReadyError):
        predict_cpu_utilization({"runqsz": 2.0})


def test_ann_api_status_predict_and_train(monkeypatch, tmp_path):
    with TestClient(app) as client:
        # 1. Status with existing trained artifact
        status_resp = client.get("/api/ann/status")
        assert status_resp.status_code == 200
        status_data = status_resp.json()
        assert status_data["ready"] is True
        assert status_data["evaluation"]["dataset"]["clean_rows"] == 8192
        assert status_data["evaluation"]["test_metrics"]["r2"] > 0.9

        # 2. Predict endpoint (valid)
        pred_resp = client.post(
            "/api/ann/predict",
            json={"features": {"runqsz": 3.0, "scall": 2500.0, "freemem": 1200.0}},
        )
        assert pred_resp.status_code == 200
        pred_data = pred_resp.json()
        assert 0.0 <= pred_data["predicted_cpu_usr_percent"] <= 100.0
        assert pred_data["id"] >= 1

        # 3. Predict endpoint (invalid feature)
        bad_pred = client.post("/api/ann/predict", json={"features": {"bad_key": 1.0}})
        assert bad_pred.status_code == 422

        # 4. Train endpoint isolated to tmp_path so production artifact stays intact
        tmp_model = tmp_path / "test_mlp.joblib"
        tmp_eval = tmp_path / "test_eval.json"
        monkeypatch.setattr(trainer, "MODEL_PATH", tmp_model)
        monkeypatch.setattr(trainer, "EVAL_PATH", tmp_eval)
        monkeypatch.setattr(predictor, "MODEL_PATH", tmp_model)
        monkeypatch.setattr(predictor, "EVAL_PATH", tmp_eval)

        train_resp = client.post(
            "/api/ann/train",
            json={
                "hidden_layers": [32, 16],
                "activation": "relu",
                "solver": "adam",
                "alpha": 0.001,
                "learning_rate_init": 0.01,
                "max_iter": 80,
                "test_size": 0.2,
                "early_stopping": True,
                "seed": 42,
            },
        )
        assert train_resp.status_code == 201
        train_data = train_resp.json()
        assert train_data["id"] >= 1
        assert train_data["evaluation"]["test_metrics"]["r2"] > 0.90
        assert tmp_model.exists()
        assert tmp_eval.exists()
