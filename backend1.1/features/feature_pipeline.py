import numpy as np
import pandas as pd

META_FEATURE_COLS = [
    "open",
    "high",
    "low",
    "close",
    "volume",
    "log_return",
    "price_change",
    "hl_range",
    "oc_diff",
    "sma_7",
    "sma_14",
    "sma_30",
    "ema_7",
    "ema_14",
    "ema_21",
    "rsi_14",
    "macd",
    "bb_width",
    "atr_14",
    "atr_pct",
    "obv",
    "rolling_std_10",
    "hist_vol_14",
    "rolling_hl_range_14",
    "vol_change",
    "vol_ma_14",
    "vol_ratio",
    "trend_direction",
    "volatility_regime",
    "momentum_regime",
    "market_drawdown",
]


def build_causal_features(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """
    Menghitung fitur harga, indikator teknikal, volatilitas, volume, dan market regime
    secara STRICTLY CAUSAL (hanya menggunakan informasi hingga waktu t, tanpa .bfill() atau look-ahead).
    """
    feat = df.copy()
    feat["open"] = feat["open"].astype(float)
    feat["high"] = feat["high"].astype(float)
    feat["low"] = feat["low"].astype(float)
    feat["close"] = feat["close"].astype(float)
    feat["volume"] = feat["volume"].astype(float)

    prev_close = feat["close"].shift(1)

    # A. Price Features (Causal)
    feat["log_return"] = np.log(feat["close"] / prev_close.replace(0, np.nan))
    feat["price_change"] = feat["close"].pct_change()
    feat["hl_range"] = (feat["high"] - feat["low"]) / feat["close"].replace(0, np.nan)
    feat["oc_diff"] = (feat["close"] - feat["open"]) / feat["open"].replace(0, np.nan)

    # B. Technical Indicators (Causal)
    feat["sma_7"] = feat["close"].rolling(window=7, min_periods=7).mean()
    feat["sma_14"] = feat["close"].rolling(window=14, min_periods=14).mean()
    # Adaptif jika data sedikit (< 45 hari): tetap gunakan min_periods=15 untuk warm-up efisien
    min_sma30 = 30 if len(feat) >= 60 else min(20, len(feat))
    feat["sma_30"] = feat["close"].rolling(window=30, min_periods=min_sma30).mean()

    feat["ema_7"] = feat["close"].ewm(span=7, adjust=False).mean()
    feat["ema_14"] = feat["close"].ewm(span=14, adjust=False).mean()
    feat["ema_21"] = feat["close"].ewm(span=21, adjust=False).mean()

    delta = feat["close"].diff()
    gain = delta.where(delta > 0, 0.0).rolling(window=14, min_periods=14).mean()
    loss = (-delta.where(delta < 0, 0.0)).rolling(window=14, min_periods=14).mean()
    rs = gain / loss.replace(0, np.nan)
    feat["rsi_14"] = (100.0 - (100.0 / (1.0 + rs))).fillna(50.0)

    ema_12 = feat["close"].ewm(span=12, adjust=False).mean()
    ema_26 = feat["close"].ewm(span=26, adjust=False).mean()
    feat["macd"] = ema_12 - ema_26

    sma_20 = feat["close"].rolling(window=20, min_periods=min(20, max(10, len(feat) // 3))).mean()
    std_20 = feat["close"].rolling(window=20, min_periods=min(20, max(10, len(feat) // 3))).std()
    feat["bb_width"] = (4.0 * std_20) / sma_20.replace(0, np.nan)

    tr1 = feat["high"] - feat["low"]
    tr2 = (feat["high"] - prev_close).abs()
    tr3 = (feat["low"] - prev_close).abs()
    true_range = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    feat["atr_14"] = true_range.rolling(window=14, min_periods=14).mean()
    feat["atr_pct"] = feat["atr_14"] / feat["close"].replace(0, np.nan)

    direction = np.sign(delta.fillna(0.0))
    feat["obv"] = (direction * feat["volume"]).cumsum()

    # C. Volatility Features (Strictly Causal — NO bfill!)
    feat["rolling_std_10"] = feat["close"].rolling(window=10, min_periods=10).std()
    feat["hist_vol_14"] = feat["log_return"].rolling(window=14, min_periods=14).std() * np.sqrt(365.0)
    feat["rolling_hl_range_14"] = feat["hl_range"].rolling(window=14, min_periods=14).mean()

    # D. Volume Features (Causal)
    feat["vol_change"] = feat["volume"].pct_change().replace([np.inf, -np.inf], np.nan).fillna(0.0).clip(-5.0, 5.0)
    feat["vol_ma_14"] = feat["volume"].rolling(window=14, min_periods=14).mean()
    feat["vol_ratio"] = (feat["volume"] / feat["vol_ma_14"].replace(0, np.nan)).fillna(1.0).clip(0.0, 10.0)

    # E. Market Regime Features (Causal rolling quantiles)
    feat["trend_direction"] = np.where(feat["ema_7"] >= feat["ema_21"], 1.0, -1.0)

    q_low = feat["atr_pct"].rolling(window=60, min_periods=14).quantile(0.33)
    q_high = feat["atr_pct"].rolling(window=60, min_periods=14).quantile(0.67)
    feat["volatility_regime"] = np.where(
        feat["atr_pct"] >= q_high,
        2.0,
        np.where(feat["atr_pct"] <= q_low, 0.0, 1.0),
    )

    feat["momentum_regime"] = np.where(
        feat["rsi_14"] > 55.0, 1.0, np.where(feat["rsi_14"] < 45.0, -1.0, 0.0)
    )
    feat["market_drawdown"] = (feat["close"] - feat["close"].cummax()) / feat["close"].cummax().replace(0, np.nan)

    feat = feat.replace([np.inf, -np.inf], np.nan)
    feat = feat.dropna(subset=META_FEATURE_COLS).reset_index(drop=True)
    return feat, META_FEATURE_COLS


def summarize_market_regime(df: pd.DataFrame) -> dict[str, str | float]:
    """Ringkasan market regime & volatilitas dari baris terakhir yang sudah terhitung secara causal."""
    if df is None or df.empty:
        return {
            "volatility_regime": "MEDIUM",
            "market_trend": "SIDEWAYS",
            "atr_pct": 2.5,
            "rsi_14": 50.0,
        }
    feat_df, _ = build_causal_features(df)
    if feat_df.empty:
        return {
            "volatility_regime": "MEDIUM",
            "market_trend": "SIDEWAYS",
            "atr_pct": 2.5,
            "rsi_14": 50.0,
        }
    last = feat_df.iloc[-1]
    v_code = float(last["volatility_regime"])
    vol_label = "HIGH" if v_code >= 1.5 else ("LOW" if v_code <= 0.5 else "MEDIUM")
    trend_label = "UPTREND" if float(last["trend_direction"]) > 0 else "DOWNTREND"
    return {
        "volatility_regime": vol_label,
        "market_trend": trend_label,
        "atr_pct": round(float(last["atr_pct"]) * 100.0, 2),
        "rsi_14": round(float(last["rsi_14"]), 2),
        "drawdown_pct": round(float(last["market_drawdown"]) * 100.0, 2),
    }
