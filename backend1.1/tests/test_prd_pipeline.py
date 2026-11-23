import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data_validation.validator import validate_ohlcv_integrity
from decision.signal_engine import generate_decision
from evaluation.walk_forward import compute_conformal_interval, generate_walk_forward_folds
from features.feature_pipeline import build_causal_features
from monitoring.drift_monitor import compute_ks_stat, compute_psi


def _make_synthetic_ohlcv(n: int = 90) -> pd.DataFrame:
    base_dt = datetime(2026, 8, 1, 0, 0, 0, tzinfo=timezone.utc)
    rng = np.random.default_rng(42)
    closes = 30_000_000.0 + np.cumsum(rng.normal(0, 250_000.0, size=n))
    rows = []
    for i in range(n):
        c = float(closes[i])
        o = float(closes[i - 1]) if i > 0 else c * 0.99
        h = max(o, c) * 1.015
        l = min(o, c) * 0.985
        rows.append(
            {
                "timestamp": base_dt + timedelta(days=i),
                "open": o,
                "high": h,
                "low": l,
                "close": c,
                "volume": float(100.0 + i * 2.0),
                "is_closed": True,
            }
        )
    return pd.DataFrame(rows)


class TestPRDPipeline(unittest.TestCase):
    def test_ohlcv_validator_rejects_unclosed_and_bad_ohlc(self):
        df = _make_synthetic_ohlcv(40)
        # Inject unclosed candle & OHLC violation (high < low)
        df.loc[df.index[-1], "is_closed"] = False
        df.loc[5, "high"] = df.loc[5, "low"] * 0.5
        res = validate_ohlcv_integrity(df, min_rows=20, require_closed=True)
        self.assertTrue(res["valid"])
        self.assertEqual(res["ohlc_violations"], 1)
        self.assertEqual(res["row_count"], 38)  # 40 - 1 unclosed - 1 invalid OHLC

    def test_causal_features_zero_lookahead_leakage(self):
        df = _make_synthetic_ohlcv(80)
        feat_full, cols = build_causal_features(df)
        self.assertFalse(feat_full[cols].isna().any().any())

        # Modify future rows (last 10 days) and verify historical feature rows remain identical
        df_perturbed = df.copy()
        df_perturbed.loc[df_perturbed.index[-10:], "close"] *= 1.8
        df_perturbed.loc[df_perturbed.index[-10:], "high"] *= 1.9
        df_perturbed.loc[df_perturbed.index[-10:], "low"] *= 1.7
        feat_pert, _ = build_causal_features(df_perturbed)

        # First 15 feature rows correspond to days strictly before the perturbed tail
        np.testing.assert_allclose(
            feat_full[cols].iloc[:15].values,
            feat_pert[cols].iloc[:15].values,
            rtol=1e-7,
            atol=1e-7,
        )

    def test_walk_forward_folds_strict_embargo(self):
        folds = generate_walk_forward_folds(n_items=100, horizon=7, min_train_items=25, n_folds=3)
        self.assertGreaterEqual(len(folds), 2)
        for train_end, val_start, val_end in folds:
            self.assertGreaterEqual(val_start - train_end, 7)
            self.assertLess(val_start, val_end)

    def test_conformal_interval_and_decision_cost_hurdle(self):
        residuals = np.array([-500000, -250000, 0, 200000, 450000, -100000, 300000, -350000])
        lo, hi, cov = compute_conformal_interval(30_000_000.0, residuals, 29_800_000.0)
        self.assertEqual(cov, 80.0)
        self.assertLess(lo, 30_000_000.0)
        self.assertGreater(hi, 30_000_000.0)

        dec = generate_decision(
            29_800_000.0,
            29_850_000.0,
            horizon_days=1,
            lower_bound=lo,
            upper_bound=hi,
        )
        self.assertEqual(dec["score_type"], "signal_strength")
        self.assertEqual(dec["decision"], "HOLD")  # small move below fee+slippage hurdle
        self.assertAlmostEqual(dec["buy_score"] + dec["hold_score"] + dec["sell_score"], 100.0)

    def test_drift_psi_and_ks(self):
        rng = np.random.default_rng(7)
        base = rng.normal(0.0, 1.0, size=200)
        same = rng.normal(0.0, 1.0, size=100)
        shifted = rng.normal(3.0, 1.5, size=100)

        psi_same = compute_psi(base, same)
        psi_shift = compute_psi(base, shifted)
        ks_same = compute_ks_stat(base, same)
        ks_shift = compute_ks_stat(base, shifted)

        self.assertLess(psi_same, 0.25)
        self.assertGreater(psi_shift, 0.5)
        self.assertLess(ks_same, 0.25)
        self.assertGreater(ks_shift, 0.7)


if __name__ == "__main__":
    unittest.main()
