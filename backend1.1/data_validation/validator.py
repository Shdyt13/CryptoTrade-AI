from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd
import pytz

REQUIRED_VARIABLES = ["open", "high", "low", "close", "volume"]
WIB_TZ = pytz.timezone("Asia/Jakarta")


def _make_failure(
    message: str,
    min_rows: int,
    missing_variables: list[str] | None = None,
    available_rows: int = 0,
    duplicate_count: int = 0,
    missing_candles_count: int = 0,
    outlier_count: int = 0,
    ohlc_violations: int = 0,
) -> dict[str, Any]:
    return {
        "valid": False,
        "variables_complete": False,
        "required_variables": REQUIRED_VARIABLES,
        "missing_variables": missing_variables or [],
        "available_rows": available_rows,
        "row_count": available_rows,
        "min_rows": min_rows,
        "duplicate_count": duplicate_count,
        "missing_candles_count": missing_candles_count,
        "outlier_count": outlier_count,
        "ohlc_violations": ohlc_violations,
        "point_in_time_verified": False,
        "message": message,
        "reason": message,
        "clean_df": None,
    }


def validate_ohlcv_integrity(
    df: pd.DataFrame | None,
    min_rows: int = 15,
    prediction_time: datetime | None = None,
    require_closed: bool = True,
) -> dict[str, Any]:
    """
    Validasi integritas data harian (OHLCV) & Point-in-Time (anti look-ahead bias):
    1. Kolom wajib (open, high, low, close, volume) lengkap & tanpa NaN/Inf.
    2. Invarian OHLC terpenuhi: high >= max(open, close, low), low <= min(open, close, high),
       harga > 0, volume >= 0.
    3. Deduplikasi & pengurutan timestamp kronologis ketat.
    4. Deteksi missing candle harian & outlier return ekstrem (|return| > 50%).
    5. Point-in-Time guard: jika require_closed=True, hanya candle yang sudah selesai
       (is_closed=True dan available_at <= prediction_time) yang diizinkan.
    """
    if df is None or not isinstance(df, pd.DataFrame) or df.empty:
        return _make_failure(
            "Data harian (daily) belum tersedia. Prediksi belum dapat dilakukan.",
            min_rows=min_rows,
            missing_variables=REQUIRED_VARIABLES,
        )

    missing_cols = [col for col in REQUIRED_VARIABLES if col not in df.columns]
    if missing_cols:
        return _make_failure(
            f"Variabel wajib belum lengkap ({', '.join(missing_cols)}). Prediksi belum dapat dilakukan.",
            min_rows=min_rows,
            missing_variables=missing_cols,
            available_rows=len(df),
        )

    work = df.copy()
    if "timestamp" in work.columns:
        work["timestamp"] = pd.to_datetime(work["timestamp"], utc=True, errors="coerce")
        work = work.dropna(subset=["timestamp"])

    # Point-in-Time Filter: hanya gunakan candle yang tersedia saat prediction_time
    pred_dt = prediction_time or datetime.now(timezone.utc)
    if pred_dt.tzinfo is None:
        pred_dt = pred_dt.replace(tzinfo=timezone.utc)
    today_wib = pred_dt.astimezone(WIB_TZ).date()

    if "timestamp" in work.columns:
        work["wib_date"] = work["timestamp"].dt.tz_convert(WIB_TZ).dt.date
        if "is_closed" not in work.columns:
            work["is_closed"] = work["wib_date"] < today_wib
        if "available_at" in work.columns:
            work["available_at"] = pd.to_datetime(work["available_at"], utc=True, errors="coerce")
            work = work[work["available_at"].isna() | (work["available_at"] <= pred_dt)]

    if require_closed and "is_closed" in work.columns:
        work = work[work["is_closed"].astype(bool)]

    if work.empty:
        return _make_failure(
            "Belum ada candle harian yang sudah ditutup (closed). Prediksi ditangguhkan.",
            min_rows=min_rows,
            missing_variables=[],
        )

    # Deduplikasi & urutkan kronologis
    before_dedup = len(work)
    if "wib_date" in work.columns:
        work = work.sort_values("timestamp").drop_duplicates(subset=["wib_date"], keep="last")
    elif "timestamp" in work.columns:
        work = work.sort_values("timestamp").drop_duplicates(subset=["timestamp"], keep="last")
    duplicate_count = max(0, before_dedup - len(work))

    # Konversi numerik dan cek Inf / NaN
    for col in REQUIRED_VARIABLES:
        work[col] = pd.to_numeric(work[col], errors="coerce")
        work[col] = work[col].replace([np.inf, -np.inf], np.nan)

    incomplete_latest = []
    latest_raw = work.iloc[-1]
    for col in REQUIRED_VARIABLES:
        val = latest_raw[col]
        if pd.isna(val) or val is None:
            incomplete_latest.append(col)
        elif col in ("open", "high", "low", "close") and float(val) <= 0:
            incomplete_latest.append(col)
        elif col == "volume" and float(val) < 0:
            incomplete_latest.append(col)

    if incomplete_latest:
        return _make_failure(
            f"Data harian terbaru belum memiliki nilai valid untuk variabel: {', '.join(incomplete_latest)}. Prediksi belum dapat dilakukan.",
            min_rows=min_rows,
            missing_variables=incomplete_latest,
            available_rows=len(work),
            duplicate_count=duplicate_count,
        )

    # Validasi invarian OHLC matematis
    work = work.dropna(subset=REQUIRED_VARIABLES).reset_index(drop=True)
    valid_ohlc_mask = (
        (work["open"] > 0)
        & (work["high"] > 0)
        & (work["low"] > 0)
        & (work["close"] > 0)
        & (work["volume"] >= 0)
        & (work["high"] >= work["low"])
        & (work["high"] >= work["open"])
        & (work["high"] >= work["close"])
        & (work["low"] <= work["open"])
        & (work["low"] <= work["close"])
    )
    ohlc_violations = int((~valid_ohlc_mask).sum())
    work = work[valid_ohlc_mask].reset_index(drop=True)

    if len(work) < min_rows:
        return _make_failure(
            f"Jumlah data harian lengkap & valid baru {len(work)} hari (minimal {min_rows} hari). Prediksi belum dapat dilakukan.",
            min_rows=min_rows,
            available_rows=len(work),
            duplicate_count=duplicate_count,
            ohlc_violations=ohlc_violations,
        )

    # Deteksi missing candles & outlier return ekstrem (hanya sebagai metadata kualitas data)
    missing_candles_count = 0
    if "wib_date" in work.columns and len(work) > 1:
        diffs = pd.Series(work["wib_date"]).apply(lambda d: d.toordinal()).diff().dropna()
        missing_candles_count = int((diffs[diffs > 1] - 1).sum())

    returns = work["close"].pct_change().abs().fillna(0.0)
    outlier_count = int((returns > 0.50).sum())

    latest_row = work.iloc[-1]
    msg = "Seluruh variabel harian (open, high, low, close, volume) lengkap, tervalidasi OHLC, & bebas look-ahead."
    return {
        "valid": True,
        "variables_complete": True,
        "required_variables": REQUIRED_VARIABLES,
        "missing_variables": [],
        "available_rows": len(work),
        "row_count": len(work),
        "min_rows": min_rows,
        "duplicate_count": duplicate_count,
        "missing_candles_count": missing_candles_count,
        "outlier_count": outlier_count,
        "ohlc_violations": ohlc_violations,
        "point_in_time_verified": True,
        "latest_ohlcv": {
            "open": float(latest_row["open"]),
            "high": float(latest_row["high"]),
            "low": float(latest_row["low"]),
            "close": float(latest_row["close"]),
            "volume": float(latest_row["volume"]),
        },
        "message": msg,
        "reason": msg,
        "clean_df": work,
    }
