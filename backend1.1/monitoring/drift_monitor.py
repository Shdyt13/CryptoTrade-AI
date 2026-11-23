import os
import sys
from typing import Any

import numpy as np
import pandas as pd

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import (
    evaluation_metrics_summary,
    get_daily_candles,
    insert_drift_event,
    prediction_history,
)
from features.feature_pipeline import build_causal_features, summarize_market_regime


def compute_psi(expected: np.ndarray, actual: np.ndarray, bins: int = 8) -> float:
    """
    Population Stability Index (PSI) untuk mendeteksi pergeseran distribusi (Data Drift).
    - PSI < 0.10 : Distribusi stabil (NORMAL)
    - 0.10 <= PSI < 0.25 : Pergeseran moderat (WARNING)
    - PSI >= 0.25 : Pergeseran signifikan (DRIFT_DETECTED)
    """
    exp_arr = np.asarray(expected, dtype=float)
    act_arr = np.asarray(actual, dtype=float)
    exp_arr = exp_arr[np.isfinite(exp_arr)]
    act_arr = act_arr[np.isfinite(act_arr)]

    if exp_arr.size < 4 or act_arr.size < 4:
        return 0.0

    quantiles = np.linspace(0, 100, bins + 1)
    bin_edges = np.unique(np.percentile(exp_arr, quantiles))
    if len(bin_edges) < 3:
        return 0.0

    bin_edges[0] = -np.inf
    bin_edges[-1] = np.inf

    exp_counts, _ = np.histogram(exp_arr, bins=bin_edges)
    act_counts, _ = np.histogram(act_arr, bins=bin_edges)

    eps = 1e-4
    exp_pct = np.clip(exp_counts / max(exp_counts.sum(), 1), eps, None)
    act_pct = np.clip(act_counts / max(act_counts.sum(), 1), eps, None)

    psi = np.sum((act_pct - exp_pct) * np.log(act_pct / exp_pct))
    return round(float(max(0.0, psi)), 4)


def compute_ks_stat(sample_a: np.ndarray, sample_b: np.ndarray) -> float:
    """
    Two-sample Kolmogorov-Smirnov statistic (D = sup |F1(x) - F2(x)|).
    """
    a = np.sort(np.asarray(sample_a, dtype=float))
    b = np.sort(np.asarray(sample_b, dtype=float))
    a = a[np.isfinite(a)]
    b = b[np.isfinite(b)]

    if a.size < 3 or b.size < 3:
        return 0.0

    try:
        from scipy.stats import ks_2samp

        res = ks_2samp(a, b)
        return round(float(res.statistic), 4)
    except Exception:
        all_vals = np.concatenate([a, b])
        cdf_a = np.searchsorted(a, all_vals, side="right") / a.size
        cdf_b = np.searchsorted(b, all_vals, side="right") / b.size
        return round(float(np.max(np.abs(cdf_a - cdf_b))), 4)


def _classify_psi(psi_val: float) -> str:
    if psi_val >= 0.25:
        return "DRIFT_DETECTED"
    if psi_val >= 0.10:
        return "WARNING"
    return "NORMAL"


def analyze_coin_drift(coin: str = "ETH") -> dict[str, Any]:
    """
    Menganalisis Data Drift (PSI & KS Test pada fitur pasar harian) dan
    Concept Drift (Rolling Prediction Error & Interval Coverage) untuk koin terpilih.
    """
    coin_code = coin.upper()
    rows = get_daily_candles(coin_code, limit=160)
    closed_rows = [r for r in rows if r.get("is_closed", True)]
    df = pd.DataFrame(closed_rows) if closed_rows else pd.DataFrame()

    feature_psi = {}
    feature_ks = {}
    regime_summary = summarize_market_regime(df) if not df.empty else {
        "volatility_regime": "MEDIUM",
        "market_trend": "SIDEWAYS",
        "atr_pct": 0.0,
        "rsi_14": 50.0,
    }

    if len(df) >= 45:
        feat_df, _ = build_causal_features(df)
        if len(feat_df) >= 28:
            recent = feat_df.tail(14)
            baseline = feat_df.iloc[:-14]
            for col in ("log_return", "atr_pct", "vol_ratio", "rsi_14"):
                if col in feat_df.columns:
                    feature_psi[col] = compute_psi(baseline[col].values, recent[col].values)
                    feature_ks[col] = compute_ks_stat(baseline[col].values, recent[col].values)

    max_psi = max(feature_psi.values()) if feature_psi else 0.0
    avg_psi = float(np.mean(list(feature_psi.values()))) if feature_psi else 0.0
    max_ks = max(feature_ks.values()) if feature_ks else 0.0
    data_severity = _classify_psi(max_psi)

    # Concept Drift check berbasis rolling MAPE pada prediksi 1d ter-evaluasi
    eval_1d = prediction_history("1d", coin=coin_code, limit=20, only_evaluated=True)
    rolling_error_pct = 0.0
    concept_severity = "NORMAL"
    if eval_1d:
        errs = [
            float(r["error_mape"])
            for r in eval_1d
            if r.get("error_mape") is not None
        ]
        if errs:
            recent_err = float(np.mean(errs[-5:]))
            base_err = float(np.mean(errs[:-5])) if len(errs) > 5 else recent_err
            rolling_error_pct = round(recent_err, 2)
            if recent_err > max(8.0, base_err * 1.65):
                concept_severity = "DRIFT_DETECTED"
            elif recent_err > max(5.0, base_err * 1.3):
                concept_severity = "WARNING"

    eval_summary = evaluation_metrics_summary(coin_code)
    retraining_recommended = (
        data_severity == "DRIFT_DETECTED" or concept_severity == "DRIFT_DETECTED"
    )
    reason = (
        "Pergeseran distribusi atau lonjakan error terdeteksi — disarankan retraining & validasi ulang."
        if retraining_recommended
        else "Distribusi fitur & error prediksi berada dalam batas normal."
    )

    try:
        insert_drift_event(
            coin=coin_code,
            drift_type="data_drift",
            severity=data_severity,
            psi_score=avg_psi,
            ks_stat=max_ks,
            rolling_error_pct=rolling_error_pct,
            details={"feature_psi": feature_psi, "feature_ks": feature_ks, "regime": regime_summary},
        )
        insert_drift_event(
            coin=coin_code,
            drift_type="concept_drift",
            severity=concept_severity,
            psi_score=avg_psi,
            ks_stat=max_ks,
            rolling_error_pct=rolling_error_pct,
            details={"evaluation_summary": eval_summary, "retraining_recommended": retraining_recommended},
        )
    except Exception as e:
        print(f"⚠️ Drift event logging warning [{coin_code}]: {e}")

    return {
        "coin": coin_code,
        "data_drift": {
            "severity": data_severity,
            "avg_psi": round(avg_psi, 4),
            "max_psi": round(max_psi, 4),
            "max_ks": round(max_ks, 4),
            "feature_psi": feature_psi,
            "feature_ks": feature_ks,
        },
        "concept_drift": {
            "severity": concept_severity,
            "rolling_error_pct": rolling_error_pct,
            "evaluation_summary": eval_summary,
        },
        "market_regime": regime_summary,
        "retraining_recommended": retraining_recommended,
        "reason": reason,
    }
