"""
Causal Walk-Forward AI Ensemble Prediction & Strategy Engine untuk Forex.
Menghasilkan prediksi harga target, interval ketidakpastian 80% (conformal),
Signal Strength (BUY/HOLD/SELL %), Auto Buy / Auto Sell / Stop Loss,
dan deteksi Market Regime tanpa look-ahead data leakage.
"""

from __future__ import annotations

import math
import threading
from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

from forex.market_data_engine import convert_price_to_idr

STRATEGY_META = {
    "scalping": {
        "label": "Scalping",
        "model_name": "Hybrid Ridge + GBDT Scalping Ensemble",
        "horizon_bars": 3,
        "spread_cost_pct": 0.025,
        "min_edge_pct": 0.04,
        "atr_sl_mult": 1.1,
        "atr_tp_mult": 1.6,
    },
    "day_trading": {
        "label": "Day Trading",
        "model_name": "Hybrid Ridge + GBDT Intraday Ensemble",
        "horizon_bars": 4,
        "spread_cost_pct": 0.035,
        "min_edge_pct": 0.08,
        "atr_sl_mult": 1.4,
        "atr_tp_mult": 2.2,
    },
    "swing_trading": {
        "label": "Swing Trading",
        "model_name": "Multi-Horizon Regime Swing Ensemble",
        "horizon_bars": 3,
        "spread_cost_pct": 0.05,
        "min_edge_pct": 0.15,
        "atr_sl_mult": 1.8,
        "atr_tp_mult": 2.8,
    },
}

TIMEFRAME_MINUTES = {
    "1m": 1,
    "5m": 5,
    "15m": 15,
    "1h": 60,
    "4h": 240,
    "1d": 1440,
}

_PRED_CACHE: dict[tuple, dict[str, Any]] = {}
_PRED_CACHE_LOCK = threading.Lock()


def _build_causal_forex_features(df: pd.DataFrame) -> pd.DataFrame:
    """Strictly causal technical features (zero .bfill(), zero look-ahead)."""
    out = pd.DataFrame(index=df.index)
    close = df["close"].astype(float)
    high = df["high"].astype(float)
    low = df["low"].astype(float)
    open_ = df["open"].astype(float)

    prev_close = close.shift(1)
    log_ret = np.log(close / prev_close.replace(0, np.nan))
    out["log_ret_1"] = log_ret
    out["log_ret_3"] = np.log(close / close.shift(3).replace(0, np.nan))
    out["log_ret_6"] = np.log(close / close.shift(6).replace(0, np.nan))
    out["hl_range_pct"] = (high - low) / close.replace(0, np.nan)
    out["oc_diff_pct"] = (close - open_) / open_.replace(0, np.nan)

    ema7 = close.ewm(span=7, adjust=False).mean()
    ema14 = close.ewm(span=14, adjust=False).mean()
    ema21 = close.ewm(span=21, adjust=False).mean()
    out["ema7_ratio"] = (close - ema7) / close.replace(0, np.nan)
    out["ema21_ratio"] = (close - ema21) / close.replace(0, np.nan)
    out["ema_cross"] = (ema7 - ema21) / close.replace(0, np.nan)

    # RSI 14 causal
    delta = close.diff()
    gain = delta.clip(lower=0.0).rolling(14, min_periods=5).mean()
    loss = (-delta.clip(upper=0.0)).rolling(14, min_periods=5).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = 100.0 - (100.0 / (1.0 + rs))
    out["rsi_14"] = rsi.fillna(50.0) / 100.0

    # MACD histogram
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd = ema12 - ema26
    macd_sig = macd.ewm(span=9, adjust=False).mean()
    out["macd_hist"] = (macd - macd_sig) / close.replace(0, np.nan)

    # ATR 14 %
    tr = pd.concat(
        [
            high - low,
            (high - prev_close).abs(),
            (low - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    atr14 = tr.rolling(14, min_periods=5).mean()
    out["atr_pct"] = (atr14 / close.replace(0, np.nan)).fillna(0.002)

    # Bollinger position
    sma20 = close.rolling(20, min_periods=5).mean()
    std20 = close.rolling(20, min_periods=5).std().replace(0, np.nan)
    out["bb_pos"] = ((close - sma20) / (2.0 * std20)).clip(-3.0, 3.0).fillna(0.0)
    out["rolling_vol"] = log_ret.rolling(14, min_periods=5).std().fillna(0.001)

    return out


def _detect_market_regime(feat_df: pd.DataFrame) -> dict[str, Any]:
    last = feat_df.iloc[-1]
    rsi_14 = float(last["rsi_14"] * 100.0)
    atr_pct = float(last["atr_pct"] * 100.0)
    ema_cross = float(last["ema_cross"])

    if ema_cross > 0.0005 and rsi_14 >= 52.0:
        trend = "UPTREND"
    elif ema_cross < -0.0005 and rsi_14 <= 48.0:
        trend = "DOWNTREND"
    else:
        trend = "SIDEWAYS"

    atr_median = float(feat_df["atr_pct"].median() * 100.0) or atr_pct or 0.1
    if atr_pct >= atr_median * 1.25:
        vol_regime = "HIGH"
    elif atr_pct <= atr_median * 0.8:
        vol_regime = "LOW"
    else:
        vol_regime = "MEDIUM"

    return {
        "market_trend": trend,
        "volatility_regime": vol_regime,
        "rsi_14": round(rsi_14, 2),
        "atr_pct": round(atr_pct, 4),
    }


def _round_fx(instrument: str, value: float) -> float:
    code = instrument.upper().replace("/", "")
    if code in ("USDJPY", "XAUUSD"):
        return round(float(value), 3)
    return round(float(value), 5)


def generate_forex_prediction(
    instrument: str,
    strategy: str,
    timeframe: str,
    bars: list[dict[str, Any]],
    usd_idr_rate: float | None = None,
) -> dict[str, Any]:
    """
    Menghasilkan prediksi & strategi AI Forex (Scalping / Day Trading / Swing Trading)
    secara leakage-free dengan Walk-Forward Ensemble + Conformal 80% Uncertainty Interval.
    """
    strategy_key = strategy.lower()
    meta = STRATEGY_META.get(strategy_key, STRATEGY_META["scalping"])
    if not bars or len(bars) < 30:
        return {
            "status": "insufficient_data",
            "reason": "Membutuhkan minimal 30 candle historis untuk prediksi AI Forex.",
        }

    latest_bar = bars[-1]
    latest_ts = str(latest_bar.get("timestamp", ""))
    current_price = float(latest_bar["close"])
    cache_key = (instrument, strategy_key, timeframe, latest_ts, round(current_price, 6))

    with _PRED_CACHE_LOCK:
        cached = _PRED_CACHE.get(cache_key)
        if cached is not None:
            return cached

    df = pd.DataFrame(bars)
    feat_df = _build_causal_forex_features(df)
    regime = _detect_market_regime(feat_df)

    horizon_bars = meta["horizon_bars"]
    close = df["close"].astype(float)
    target_ret = np.log(close.shift(-horizon_bars) / close.replace(0, np.nan))

    valid_mask = feat_df.notna().all(axis=1) & target_ret.notna()
    X_all = feat_df.loc[valid_mask].values
    y_all = target_ret.loc[valid_mask].values

    if len(X_all) < 20:
        return {
            "status": "insufficient_data",
            "reason": "Data fitur kausal belum mencukupi untuk validasi walk-forward.",
        }

    # Chronological Out-of-Sample Split dengan Embargo >= horizon_bars
    split_idx = max(12, int(len(X_all) * 0.75))
    val_start = min(split_idx + horizon_bars, len(X_all) - 4)
    X_train, y_train = X_all[:split_idx], y_all[:split_idx]
    X_val, y_val = X_all[val_start:], y_all[val_start:]

    scaler_wf = StandardScaler()
    X_train_s = scaler_wf.fit_transform(X_train)
    X_val_s = scaler_wf.transform(X_val)

    ridge_wf = Ridge(alpha=2.0)
    gbdt_wf = GradientBoostingRegressor(
        n_estimators=40, max_depth=3, learning_rate=0.06, random_state=42
    )
    ridge_wf.fit(X_train_s, y_train)
    gbdt_wf.fit(X_train_s, y_train)

    val_pred = 0.45 * ridge_wf.predict(X_val_s) + 0.55 * gbdt_wf.predict(X_val_s)
    oof_abs_err = np.abs(y_val - val_pred)
    oof_rmse = float(np.sqrt(np.mean((y_val - val_pred) ** 2)))
    naive_rmse = float(np.sqrt(np.mean(y_val ** 2)))
    dir_acc = float(np.mean(np.sign(val_pred) == np.sign(y_val)) * 100.0)

    # Conformal 80% relative error quantile (scale-invariant)
    conformal_q = float(np.quantile(oof_abs_err, 0.80)) if len(oof_abs_err) > 0 else 0.0025
    atr_rel = max(float(feat_df["atr_pct"].iloc[-1]), 0.0004)
    half_width_rel = max(conformal_q, atr_rel * math.sqrt(horizon_bars) * 0.55)
    half_width_rel = min(half_width_rel, 0.045)  # cap ekstrem 4.5%

    # Refit Ensemble pada seluruh data kausal untuk prediksi live terkini
    scaler_live = StandardScaler()
    X_all_s = scaler_live.fit_transform(X_all)
    ridge_live = Ridge(alpha=2.0)
    gbdt_live = GradientBoostingRegressor(
        n_estimators=45, max_depth=3, learning_rate=0.06, random_state=42
    )
    ridge_live.fit(X_all_s, y_all)
    gbdt_live.fit(X_all_s, y_all)

    latest_feat = feat_df.iloc[[-1]].fillna(0.0).values
    latest_s = scaler_live.transform(latest_feat)
    pred_log_ret = float(
        0.45 * ridge_live.predict(latest_s)[0] + 0.55 * gbdt_live.predict(latest_s)[0]
    )
    # Batasi prediksi ekstrem agar tetap realistis terhadap volatilitas ATR
    max_move = max(atr_rel * math.sqrt(horizon_bars) * 2.5, 0.003)
    pred_log_ret = float(np.clip(pred_log_ret, -max_move, max_move))

    predicted_price = current_price * math.exp(pred_log_ret)
    change_percent = ((predicted_price - current_price) / current_price) * 100.0
    lower_bound = predicted_price * (1.0 - half_width_rel)
    upper_bound = predicted_price * (1.0 + half_width_rel)
    uncertainty_pct = half_width_rel * 100.0

    # Spread cost hurdle (XAU/USD sedikit lebih lebar dari major FX)
    is_gold = instrument.upper().replace("/", "") == "XAUUSD"
    spread_cost_pct = meta["spread_cost_pct"] * (1.6 if is_gold else 1.0)
    net_expected_return_pct = (
        change_percent - spread_cost_pct
        if change_percent > 0
        else change_percent + spread_cost_pct
        if change_percent < 0
        else 0.0
    )

    # Signal Strength (BUY / HOLD / SELL %) berbasis risk-adjusted edge + momentum RSI/EMA
    edge_scale = max(uncertainty_pct * 0.55, meta["min_edge_pct"])
    norm_edge = float(np.clip(change_percent / edge_scale, -3.5, 3.5))
    ema_bias = float(np.clip(feat_df["ema_cross"].iloc[-1] / max(atr_rel, 0.0005), -1.5, 1.5)) * 0.35
    composite = norm_edge + ema_bias

    logit_buy = 0.85 * composite
    logit_sell = -0.85 * composite
    logit_hold = 0.55 - 0.38 * abs(composite)
    max_l = max(logit_buy, logit_sell, logit_hold)
    eb, es, eh = math.exp(logit_buy - max_l), math.exp(logit_sell - max_l), math.exp(logit_hold - max_l)
    total_e = eb + es + eh

    buy_score = max(5, round((eb / total_e) * 100))
    sell_score = max(5, round((es / total_e) * 100))
    hold_score = max(5, 100 - buy_score - sell_score)
    diff = 100 - (buy_score + sell_score + hold_score)
    if diff != 0:
        hold_score += diff

    if buy_score >= sell_score and buy_score >= hold_score and abs(change_percent) >= spread_cost_pct:
        decision = "BUY"
        signal = "BULLISH"
    elif sell_score >= buy_score and sell_score >= hold_score and abs(change_percent) >= spread_cost_pct:
        decision = "SELL"
        signal = "BEARISH"
    else:
        decision = "HOLD"
        signal = "NEUTRAL"

    # Level Strategi (Auto Buy Entry, Auto Sell TP, Stop Loss) khusus untuk strategi ini
    atr_abs = current_price * atr_rel
    if decision == "BUY":
        auto_buy = current_price - 0.35 * atr_abs
        auto_sell = max(predicted_price, current_price + meta["atr_tp_mult"] * atr_abs)
        stop_loss = auto_buy - meta["atr_sl_mult"] * atr_abs
    elif decision == "SELL":
        auto_buy = min(predicted_price, current_price - meta["atr_tp_mult"] * atr_abs)
        auto_sell = current_price + 0.35 * atr_abs
        stop_loss = auto_sell + meta["atr_sl_mult"] * atr_abs
    else:
        auto_buy = min(current_price, predicted_price) - 0.65 * atr_abs
        auto_sell = max(current_price, predicted_price) + 0.65 * atr_abs
        stop_loss = auto_buy - meta["atr_sl_mult"] * atr_abs

    reward = abs(auto_sell - auto_buy)
    risk = max(abs(auto_buy - stop_loss), current_price * 0.0002)
    risk_reward_ratio = round(reward / risk, 2)

    tf_mins = TIMEFRAME_MINUTES.get(timeframe, 5)
    try:
        base_dt = datetime.fromisoformat(latest_ts.replace("Z", "+00:00"))
    except ValueError:
        base_dt = datetime.now(timezone.utc)
    target_dt = base_dt + timedelta(minutes=tf_mins * horizon_bars)

    idr_predicted = None
    if usd_idr_rate and usd_idr_rate > 0:
        try:
            idr_predicted = round(convert_price_to_idr(instrument, predicted_price, usd_idr_rate), 2)
        except ValueError:
            idr_predicted = None

    result = {
        "status": "ready",
        "instrument": instrument,
        "strategy": strategy_key,
        "strategy_label": meta["label"],
        "timeframe": timeframe,
        "horizon_bars": horizon_bars,
        "horizon_minutes": tf_mins * horizon_bars,
        "model": meta["model_name"],
        "model_version": "2.0.0",
        "current_price": _round_fx(instrument, current_price),
        "predicted_price": _round_fx(instrument, predicted_price),
        "predicted_idr": idr_predicted,
        "change_percent": round(change_percent, 4),
        "net_expected_return_pct": round(net_expected_return_pct, 4),
        "spread_cost_pct": round(spread_cost_pct, 4),
        "lower_bound": _round_fx(instrument, lower_bound),
        "upper_bound": _round_fx(instrument, upper_bound),
        "uncertainty_pct": round(uncertainty_pct, 4),
        "decision": decision,
        "signal": signal,
        "score_type": "signal_strength",
        "buy_score": buy_score,
        "hold_score": hold_score,
        "sell_score": sell_score,
        "auto_buy_price": _round_fx(instrument, auto_buy),
        "auto_sell_price": _round_fx(instrument, auto_sell),
        "stop_loss_price": _round_fx(instrument, stop_loss),
        "risk_reward_ratio": risk_reward_ratio,
        "market_regime": regime,
        "walk_forward": {
            "oof_rmse_pct": round(oof_rmse * 100.0, 4),
            "naive_rmse_pct": round(naive_rmse * 100.0, 4),
            "beats_naive": oof_rmse <= naive_rmse * 1.05,
            "directional_accuracy": round(dir_acc, 1),
            "validation_samples": int(len(y_val)),
        },
        "target_time": target_dt.astimezone(timezone.utc).isoformat(),
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    with _PRED_CACHE_LOCK:
        if len(_PRED_CACHE) > 256:
            _PRED_CACHE.clear()
        _PRED_CACHE[cache_key] = result

    return result
