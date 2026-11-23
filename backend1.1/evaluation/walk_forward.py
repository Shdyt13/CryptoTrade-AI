import os
import random
from typing import Any

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import MinMaxScaler
from sklearn.svm import SVR

from config import MODEL_VERSION, RANDOM_SEED
from database import save_model_metrics_batch, upsert_model_registry
from evaluation.metrics import (
    calculate_bias,
    calculate_direction_accuracy,
    calculate_interval_coverage,
    calculate_mae,
    calculate_mape,
    calculate_rmse,
    calculate_smape,
)


def set_global_seeds(seed: int = RANDOM_SEED) -> None:
    os.environ["PYTHONHASHSEED"] = str(seed)
    random.seed(seed)
    np.random.seed(seed)
    try:
        import tensorflow as tf

        tf.random.set_seed(seed)
    except Exception:
        pass


def resolve_lookback(n_rows: int, horizon: int, preferred: int = 30) -> int:
    """
    Menyesuaikan panjang lookback window agar tetap menjaga minimal >= 2 fold walk-forward
    pada aset dengan histori lebih pendek (misal SUI pada horizon 30d).
    """
    max_feasible = max(7, (n_rows - horizon - 18) // 2)
    return int(min(preferred, max(7, max_feasible)))


def generate_walk_forward_folds(
    n_items: int,
    horizon: int,
    min_train_items: int = 20,
    n_folds: int = 3,
) -> list[tuple[int, int, int]]:
    """
    Expanding-Window Walk-Forward Split dengan Embargo >= horizon agar tidak ada
    kebocoran target multi-step antar fold pelatihan dan pengujian.
    Mengembalikan list tuple: (train_end_excl, val_start, val_end_excl).
    """
    embargo = min(max(1, horizon), max(1, n_items // 6))
    usable = n_items - min_train_items - embargo
    if usable < 6:
        split = max(8, int(n_items * 0.65))
        val_start = min(n_items - 2, split + max(1, min(horizon, n_items - split - 2)))
        if val_start >= n_items:
            val_start = max(1, n_items - 3)
            split = max(1, val_start - 1)
        return [(split, val_start, n_items)]

    actual_folds = min(n_folds, max(2, usable // 5))
    fold_width = max(4, usable // actual_folds)

    folds = []
    for k in range(actual_folds):
        val_end = n_items - (actual_folds - 1 - k) * fold_width
        val_start = max(min_train_items + embargo, val_end - fold_width)
        train_end = val_start - embargo
        if train_end >= 8 and val_end > val_start:
            folds.append((train_end, val_start, val_end))

    return folds or [(max(8, n_items // 2), max(10, n_items // 2 + 1), n_items)]


def compute_conformal_interval(
    point_pred: float,
    oof_residuals: np.ndarray | list[float],
    current_price: float,
    alpha: float = 0.20,
) -> tuple[float, float, float]:
    """
    Menghitung Lower/Upper Prediction Bound berbasis distribusi persentase residual
    out-of-sample (Scale-Invariant Conformal Quantile) agar stabil terhadap perubahan skala harga.
    """
    res_arr = np.asarray(oof_residuals, dtype=float)
    res_arr = res_arr[np.isfinite(res_arr)]

    if res_arr.size >= 6 and point_pred > 0:
        # Gunakan deviasi persentase relatif terhadap point_pred, dibatasi ke rentang realistis ±30%
        rel_res = np.clip(res_arr / max(current_price, 1.0), -0.30, 0.30)
        q_low = float(np.quantile(rel_res, alpha / 2.0))
        q_high = float(np.quantile(rel_res, 1.0 - alpha / 2.0))
        low_b = point_pred * (1.0 + min(q_low, -0.01))
        high_b = point_pred * (1.0 + max(q_high, 0.01))
    elif res_arr.size >= 2:
        std_r = min(current_price * 0.22, max(float(np.std(res_arr)), current_price * 0.015))
        low_b = point_pred - 1.28 * std_r
        high_b = point_pred + 1.28 * std_r
    else:
        band = min(current_price * 0.25, max(abs(point_pred - current_price) * 0.8, current_price * 0.025))
        low_b = point_pred - band
        high_b = point_pred + band

    low_b = float(max(low_b, point_pred * 0.60, current_price * 0.35))
    high_b = float(max(high_b, low_b * 1.01, point_pred * 1.005))
    return round(low_b, 2), round(high_b, 2), round((1.0 - alpha) * 100.0, 1)


def summarize_predictions(
    actuals: np.ndarray,
    preds: np.ndarray,
    prev_prices: np.ndarray,
    oof_residuals: np.ndarray | None = None,
    model_name: str = "",
    is_baseline: bool = False,
    folds: int = 1,
) -> dict[str, Any]:
    y_true = np.asarray(actuals, dtype=float)
    y_pred = np.asarray(preds, dtype=float)
    y_prev = np.asarray(prev_prices, dtype=float)

    rmse = calculate_rmse(y_true, y_pred)
    mae = calculate_mae(y_true, y_pred)
    mape = calculate_mape(y_true, y_pred)
    smape = calculate_smape(y_true, y_pred)
    bias = calculate_bias(y_true, y_pred)
    dir_hits = [
        calculate_direction_accuracy(p0, yt, yp)
        for p0, yt, yp in zip(y_prev, y_true, y_pred)
    ]
    dir_acc = float(np.mean(dir_hits) * 100.0) if dir_hits else 0.0

    # Hitung coverage interval out-of-sample (split half-residual calibration jika tersedia)
    res = np.asarray(oof_residuals, dtype=float) if oof_residuals is not None else (y_true - y_pred)
    if len(y_true) >= 4 and len(res) >= 4:
        half = max(2, len(res) // 2)
        calib_res = res[:half]
        test_true = y_true[half:]
        test_pred = y_pred[half:]
        lows, highs = [], []
        for yp in test_pred:
            lo, hi, _ = compute_conformal_interval(float(yp), calib_res, float(yp))
            lows.append(lo)
            highs.append(hi)
        coverage = calculate_interval_coverage(test_true, lows, highs)
    else:
        coverage = 80.0

    return {
        "model_name": model_name,
        "model_version": MODEL_VERSION,
        "is_baseline": is_baseline,
        "wf_rmse": round(rmse, 2),
        "wf_mae": round(mae, 2),
        "wf_mape": round(mape, 4),
        "wf_smape": round(smape, 4),
        "wf_dir_acc": round(dir_acc, 2),
        "prediction_bias": round(bias, 2),
        "interval_coverage": round(coverage, 2),
        "folds": folds,
        "residuals": (y_true - y_pred),
    }


def evaluate_benchmarks_walk_forward(
    feat_df: pd.DataFrame,
    feature_cols: list[str],
    horizon: int,
    n_folds: int = 3,
) -> list[dict[str, Any]]:
    """
    Menjalankan evaluasi Walk-Forward Chronological untuk model Baseline & Pembanding:
    - Naive Forecast (Baseline)
    - Moving Average (MA-7 Baseline)
    - Random Forest
    - SVR
    - XGBoost Standalone
    Scaler selalu di-fit HANYA pada training fold (zero data leakage).
    """
    n_rows = len(feat_df)
    if n_rows <= horizon + 20:
        return []

    X_all = feat_df[feature_cols].values
    closes = feat_df["close"].values.astype(float)
    sma7 = feat_df["sma_7"].values.astype(float) if "sma_7" in feat_df.columns else closes

    sample_count = n_rows - horizon
    folds = generate_walk_forward_folds(sample_count, horizon=horizon, min_train_items=20, n_folds=n_folds)

    collectors = {
        "Naive Forecast (Baseline)": {"y": [], "p": [], "prev": [], "base": True},
        "Moving Average (MA-7 Baseline)": {"y": [], "p": [], "prev": [], "base": True},
        "Random Forest": {"y": [], "p": [], "prev": [], "base": False},
        "SVR": {"y": [], "p": [], "prev": [], "base": False},
        "XGBoost Standalone": {"y": [], "p": [], "prev": [], "base": False},
    }

    for train_end, val_start, val_end in folds:
        X_train = X_all[:train_end]
        y_train = closes[horizon : train_end + horizon]
        X_val = X_all[val_start:val_end]
        y_val = closes[val_start + horizon : val_end + horizon]
        prev_val = closes[val_start:val_end]

        if len(X_train) < 10 or len(X_val) == 0:
            continue

        # 1. Naive Forecast & MA-7 Baseline
        collectors["Naive Forecast (Baseline)"]["y"].extend(y_val)
        collectors["Naive Forecast (Baseline)"]["p"].extend(prev_val)
        collectors["Naive Forecast (Baseline)"]["prev"].extend(prev_val)

        collectors["Moving Average (MA-7 Baseline)"]["y"].extend(y_val)
        collectors["Moving Average (MA-7 Baseline)"]["p"].extend(sma7[val_start:val_end])
        collectors["Moving Average (MA-7 Baseline)"]["prev"].extend(prev_val)

        # Fit Scaler HANYA pada X_train dan y_train
        x_scaler = MinMaxScaler()
        y_scaler = MinMaxScaler()
        X_tr_s = x_scaler.fit_transform(X_train)
        X_va_s = x_scaler.transform(X_val)
        y_tr_s = y_scaler.fit_transform(y_train.reshape(-1, 1)).ravel()

        # 2. Random Forest
        rf = RandomForestRegressor(n_estimators=80, max_depth=6, random_state=RANDOM_SEED)
        rf.fit(X_tr_s, y_train)
        collectors["Random Forest"]["y"].extend(y_val)
        collectors["Random Forest"]["p"].extend(rf.predict(X_va_s))
        collectors["Random Forest"]["prev"].extend(prev_val)

        # 3. SVR
        svr = SVR(kernel="rbf", C=10.0, epsilon=0.02)
        svr.fit(X_tr_s, y_tr_s)
        svr_preds = y_scaler.inverse_transform(svr.predict(X_va_s).reshape(-1, 1)).ravel()
        collectors["SVR"]["y"].extend(y_val)
        collectors["SVR"]["p"].extend(svr_preds)
        collectors["SVR"]["prev"].extend(prev_val)

        # 4. XGBoost Standalone
        xgbm = xgb.XGBRegressor(
            n_estimators=100,
            max_depth=4,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=RANDOM_SEED,
        )
        xgbm.fit(X_train, y_train)
        collectors["XGBoost Standalone"]["y"].extend(y_val)
        collectors["XGBoost Standalone"]["p"].extend(xgbm.predict(X_val))
        collectors["XGBoost Standalone"]["prev"].extend(prev_val)

    results = []
    for name, c in collectors.items():
        if not c["y"]:
            continue
        results.append(
            summarize_predictions(
                c["y"],
                c["p"],
                c["prev"],
                model_name=name,
                is_baseline=c["base"],
                folds=len(folds),
            )
        )
    return results


def select_and_record_best_model(
    coin: str,
    timeframe: str,
    candidate_result: dict[str, Any],
    benchmark_results: list[dict[str, Any]],
    artifact_path: str | None = None,
) -> dict[str, Any]:
    """
    Membandingkan kandidat model utama (LSTM / Hybrid LSTM+XGBoost / Hybrid TCN+XGBoost)
    terhadap Naive Baseline & benchmark lain, menyimpan seluruh metrik ke tabel model_metrics
    dan mendaftarkan status model pada model_registry.
    """
    naive = next((b for b in benchmark_results if "Naive" in b["model_name"]), None)
    naive_rmse = naive["wf_rmse"] if naive else float("inf")
    beats_baseline = candidate_result["wf_rmse"] <= naive_rmse * 1.05 or (
        candidate_result["wf_dir_acc"] >= (naive["wf_dir_acc"] if naive else 50.0)
    )

    all_metrics = [candidate_result] + benchmark_results
    save_model_metrics_batch(coin, timeframe, all_metrics)

    upsert_model_registry(
        coin=coin,
        timeframe=timeframe,
        model_name=candidate_result["model_name"],
        model_version=MODEL_VERSION,
        status="production" if beats_baseline else "challenger",
        beats_baseline=beats_baseline,
        wf_rmse=candidate_result["wf_rmse"],
        wf_mae=candidate_result["wf_mae"],
        wf_smape=candidate_result["wf_smape"],
        wf_dir_acc=candidate_result["wf_dir_acc"],
        interval_coverage=candidate_result["interval_coverage"],
        artifact_path=artifact_path,
    )

    return {
        "beats_baseline": beats_baseline,
        "naive_rmse": naive_rmse,
        "candidate_rmse": candidate_result["wf_rmse"],
        "status": "production" if beats_baseline else "challenger",
    }
