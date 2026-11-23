import math
from typing import Any
import numpy as np
import pandas as pd

from config import MIN_EXPECTED_RETURN_PCT, SLIPPAGE_PCT, TRANSACTION_FEE_PCT
from data_validation.validator import REQUIRED_VARIABLES, validate_ohlcv_integrity


def validate_daily_ohlcv(df: pd.DataFrame | None, min_rows: int = 15) -> dict[str, Any]:
    """
    Memvalidasi data harian (OHLCV) menggunakan Point-in-Time integrity validator.
    Menghapus objek DataFrame 'clean_df' agar aman diserialisasi ke JSON API.
    """
    res = validate_ohlcv_integrity(df, min_rows=min_rows, require_closed=True)
    res.pop("clean_df", None)
    return res


def _detect_volatility_regime(avg_daily_range_pct: float) -> str:
    if avg_daily_range_pct >= 0.055:
        return "HIGH"
    if avg_daily_range_pct <= 0.020:
        return "LOW"
    return "MEDIUM"


def generate_decision(
    current_price: float,
    predicted_price: float,
    change_pct: float | None = None,
    horizon_days: int = 1,
    rsi: float | None = None,
    daily_df: pd.DataFrame | None = None,
    lower_bound: float | None = None,
    upper_bound: float | None = None,
    volatility_regime: str | None = None,
) -> dict[str, Any]:
    """
    Decision Support Engine (PRD Section 10):
    Menghitung Signal Strength BUY / HOLD / SELL (bukan klaim probabilitas terkalibrasi)
    dengan mempertimbangkan:
    1. Expected return vs Transaction Fee (0.30%) + Slippage (0.15%)
    2. Prediction uncertainty interval (lower_bound .. upper_bound)
    3. Daily volatility / ATR regime & RSI momentum
    4. Risk-Reward Ratio & level Auto Buy / Auto Sell / Stop Loss
    """
    if change_pct is None:
        if current_price and current_price > 0:
            change_pct = ((predicted_price - current_price) / current_price) * 100.0
        else:
            change_pct = 0.0

    expected_return_pct = float(change_pct)
    total_cost_pct = float(TRANSACTION_FEE_PCT + SLIPPAGE_PCT)  # 0.45%

    # Hitung volatilitas/rentang rata-rata harian (ATR%) secara causal dari data OHLCV
    avg_daily_range_pct = 0.025
    if (
        daily_df is not None
        and isinstance(daily_df, pd.DataFrame)
        and all(c in daily_df.columns for c in ("high", "low", "close"))
        and len(daily_df) >= 5
    ):
        recent = daily_df.tail(14)
        ranges = (recent["high"] - recent["low"]) / recent["close"].replace(0, np.nan)
        mean_r = float(ranges.mean())
        if not math.isnan(mean_r) and mean_r > 0:
            avg_daily_range_pct = max(0.01, min(0.12, mean_r))

    vol_regime = volatility_regime or _detect_volatility_regime(avg_daily_range_pct)
    horizon_buffer = avg_daily_range_pct * math.sqrt(max(horizon_days, 1)) * 0.55

    if lower_bound is not None and upper_bound is not None and current_price > 0:
        uncertainty_pct = max(0.5, ((upper_bound - lower_bound) / (2.0 * current_price)) * 100.0)
    else:
        uncertainty_pct = max(1.0, horizon_buffer * 100.0)

    # Net expected return setelah memperhitungkan biaya transaksi & slippage
    net_expected_return_pct = (
        expected_return_pct - total_cost_pct
        if expected_return_pct >= 0
        else expected_return_pct + total_cost_pct
    )

    # Normalisasi skor sinyal mempertimbangkan biaya transaksi & rasio ketidakpastian
    scale = max(math.sqrt(max(horizon_days, 1)), 1.0)
    effective_change = 0.0
    if abs(expected_return_pct) > total_cost_pct:
        effective_change = (
            (expected_return_pct - total_cost_pct)
            if expected_return_pct > 0
            else (expected_return_pct + total_cost_pct)
        )

    uncertainty_dampener = max(0.55, min(1.15, 3.0 / max(uncertainty_pct / scale, 1.5)))
    normalized_change = (effective_change / scale) * uncertainty_dampener

    rsi_bias = 0.0
    if rsi is not None and not math.isnan(rsi):
        if rsi < 35:
            rsi_bias = (35 - rsi) * 0.03
        elif rsi > 65:
            rsi_bias = -(rsi - 65) * 0.03

    score = max(-4.0, min(4.0, normalized_change + rsi_bias))

    logit_buy = 0.45 * score
    logit_sell = -0.45 * score
    logit_hold = 0.45 - 0.24 * abs(score)
    if abs(expected_return_pct) < MIN_EXPECTED_RETURN_PCT:
        logit_hold += 0.65

    max_logit = max(logit_buy, logit_sell, logit_hold)
    exp_buy = math.exp(logit_buy - max_logit)
    exp_sell = math.exp(logit_sell - max_logit)
    exp_hold = math.exp(logit_hold - max_logit)
    total = exp_buy + exp_sell + exp_hold

    buy_pct = max(5, round((exp_buy / total) * 100.0))
    sell_pct = max(5, round((exp_sell / total) * 100.0))
    hold_pct = max(5, 100 - buy_pct - sell_pct)

    diff = 100 - (buy_pct + sell_pct + hold_pct)
    if diff != 0:
        if score > 0.3:
            buy_pct += diff
        elif score < -0.3:
            sell_pct += diff
        else:
            hold_pct += diff

    scores = {"BUY": buy_pct, "HOLD": hold_pct, "SELL": sell_pct}
    decision = max(scores, key=scores.get)

    # Strategi penetapan nilai Auto Buy, Auto Sell, & Stop Loss
    if predicted_price >= current_price:
        auto_buy_price = current_price * (1.0 - min(avg_daily_range_pct * 0.45, 0.03))
        if lower_bound is not None and lower_bound < current_price:
            auto_buy_price = max(auto_buy_price, 0.5 * (auto_buy_price + lower_bound))
        auto_sell_price = max(predicted_price, current_price * (1.0 + horizon_buffer))
        stop_loss_price = auto_buy_price * (1.0 - max(avg_daily_range_pct * 0.8, 0.02))
    else:
        auto_sell_price = current_price * (1.0 + min(avg_daily_range_pct * 0.35, 0.025))
        auto_buy_price = min(predicted_price, current_price * (1.0 - horizon_buffer))
        if lower_bound is not None:
            auto_buy_price = max(lower_bound, min(auto_buy_price, predicted_price))
        stop_loss_price = auto_buy_price * (1.0 - max(avg_daily_range_pct * 0.8, 0.025))

    upside = max(0.0, auto_sell_price - auto_buy_price)
    downside = max(current_price * 0.005, abs(auto_buy_price - stop_loss_price))
    risk_reward_ratio = round(upside / downside, 2)

    return {
        "decision": decision,
        "buy_score": float(buy_pct),
        "hold_score": float(hold_pct),
        "sell_score": float(sell_pct),
        "score_type": "signal_strength",
        "auto_buy_price": round(float(auto_buy_price), 2),
        "auto_sell_price": round(float(auto_sell_price), 2),
        "stop_loss_price": round(float(stop_loss_price), 2),
        "expected_return_pct": round(expected_return_pct, 2),
        "net_expected_return_pct": round(net_expected_return_pct, 2),
        "transaction_cost_pct": round(total_cost_pct, 2),
        "uncertainty_pct": round(uncertainty_pct, 2),
        "risk_reward_ratio": risk_reward_ratio,
        "volatility_regime": vol_regime,
    }
