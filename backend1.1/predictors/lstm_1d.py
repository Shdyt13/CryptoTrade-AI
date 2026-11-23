import os
import sys
import time
from datetime import datetime, timedelta, timezone
import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler
from tensorflow.keras.callbacks import EarlyStopping
from tensorflow.keras.layers import Dense, Dropout, LSTM
from tensorflow.keras.losses import Huber
from tensorflow.keras.models import Sequential

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import COINS, DEFAULT_COIN, MODEL_VERSION, REQUIRED_DAILY_VARIABLES
from database import (
    clear_evaluated_predictions,
    clear_pending_predictions,
    evaluated_count,
    insert_prediction,
    latest_evaluated_target_date_wib,
    log_model_training,
    upsert_accuracy,
)
from decision.signal_engine import generate_decision
from evaluation.metrics import (
    calculate_direction_accuracy,
    calculate_mae,
    calculate_mape,
    calculate_rmse,
)
from evaluation.walk_forward import (
    compute_conformal_interval,
    evaluate_benchmarks_walk_forward,
    generate_walk_forward_folds,
    resolve_lookback,
    select_and_record_best_model,
    set_global_seeds,
    summarize_predictions,
)
from features.feature_pipeline import build_causal_features, summarize_market_regime
from ingestion.fetcher import WIB_TZ, fetch_daily_ohlcv_validated

HORIZON = 1
EPOCHS_WF = 14
EPOCHS_FINAL = 20
BATCH_SIZE = 16
MODEL_NAME = "Multivariate LSTM (OHLCV Daily)"


def _build_lstm_model(lookback: int, n_features: int) -> Sequential:
    model = Sequential(
        [
            LSTM(units=50, return_sequences=True, input_shape=(lookback, n_features)),
            Dropout(0.2),
            LSTM(units=50),
            Dropout(0.2),
            Dense(units=24, activation="relu"),
            Dense(units=1),
        ]
    )
    model.compile(optimizer="adam", loss=Huber())
    return model


def _build_sequences(
    scaled_features: np.ndarray,
    scaled_target: np.ndarray,
    lookback: int,
    horizon: int = HORIZON,
):
    data_x, data_y, base_indices = [], [], []
    for i in range(len(scaled_features) - lookback - horizon + 1):
        base_idx = i + lookback - 1
        target_idx = base_idx + horizon
        data_x.append(scaled_features[i : i + lookback, :])
        data_y.append(scaled_target[target_idx, 0])
        base_indices.append(base_idx)
    return np.array(data_x), np.array(data_y), base_indices


def _seed_oof_evaluation_history(
    coin: str,
    df: pd.DataFrame,
    oof_records: list[dict],
    oof_residuals: np.ndarray,
):
    last_closed_wib = str(df["wib_date"].iloc[-1]) if "wib_date" in df.columns else None
    if (
        evaluated_count("1d", coin) >= 6
        and last_closed_wib
        and latest_evaluated_target_date_wib("1d", coin) == last_closed_wib
    ):
        return
    if not oof_records:
        return

    clear_evaluated_predictions("1d", coin)
    recent_records = oof_records[-14:]
    mapes, maes, sq_errs, dir_hits = [], [], [], 0

    for rec in recent_records:
        base_idx = rec["base_idx"]
        target_idx = base_idx + HORIZON
        row_base = df.iloc[base_idx]
        curr_p = float(row_base["close"])
        act_p = float(rec["actual"])
        pred_p = float(max(rec["pred"], curr_p * 0.1))
        lo_b, hi_b, _ = compute_conformal_interval(pred_p, oof_residuals, curr_p)

        created_ts = pd.to_datetime(row_base["timestamp"]).to_pydatetime()
        if created_ts.tzinfo is None:
            created_ts = created_ts.replace(tzinfo=timezone.utc)
        target_ts = pd.to_datetime(df["timestamp"].iloc[target_idx]).to_pydatetime()
        if target_ts.tzinfo is None:
            target_ts = target_ts.replace(tzinfo=timezone.utc)

        change_pct = ((pred_p - curr_p) / curr_p) * 100.0 if curr_p else 0.0
        signal = "BULLISH" if pred_p >= curr_p else "BEARISH"
        rsi_val = float(row_base["rsi_14"]) if "rsi_14" in row_base else None
        dec = generate_decision(
            curr_p,
            pred_p,
            change_pct,
            horizon_days=HORIZON,
            rsi=rsi_val,
            daily_df=df.iloc[: base_idx + 1],
            lower_bound=lo_b,
            upper_bound=hi_b,
        )

        err_mape = calculate_mape(act_p, pred_p)
        err_mae = calculate_mae(act_p, pred_p)
        err_rmse = calculate_rmse(act_p, pred_p)
        dir_ok = bool(calculate_direction_accuracy(curr_p, act_p, pred_p))

        mapes.append(err_mape)
        maes.append(err_mae)
        sq_errs.append((act_p - pred_p) ** 2)
        dir_hits += int(dir_ok)

        insert_prediction(
            {
                "coin": coin,
                "timeframe": "1d",
                "predicted_price": pred_p,
                "current_price_at_prediction": curr_p,
                "signal": signal,
                "change_percent": change_pct,
                "lower_bound": lo_b,
                "upper_bound": hi_b,
                "buy_score": dec["buy_score"],
                "hold_score": dec["hold_score"],
                "sell_score": dec["sell_score"],
                "decision": dec["decision"],
                "auto_buy_price": dec["auto_buy_price"],
                "auto_sell_price": dec["auto_sell_price"],
                "stop_loss_price": dec["stop_loss_price"],
                "last_open": float(row_base["open"]),
                "last_high": float(row_base["high"]),
                "last_low": float(row_base["low"]),
                "last_close": curr_p,
                "last_volume": float(row_base["volume"]),
                "created_at": created_ts,
                "target_time": target_ts,
                "model": MODEL_NAME,
                "model_version": MODEL_VERSION,
                "last_candle_time": created_ts,
                "expected_return_pct": dec["expected_return_pct"],
                "net_expected_return_pct": dec["net_expected_return_pct"],
                "uncertainty_pct": dec["uncertainty_pct"],
                "risk_reward_ratio": dec["risk_reward_ratio"],
                "volatility_regime": dec["volatility_regime"],
                "score_type": dec["score_type"],
                "actual_price": act_p,
                "error_mape": err_mape,
                "error_mae": err_mae,
                "error_rmse": err_rmse,
                "direction_correct": dir_ok,
                "evaluated": True,
                "evaluated_at": target_ts,
            },
            coin=coin,
        )

    if mapes:
        upsert_accuracy(
            "1d",
            datetime.now(timezone.utc),
            float(np.mean(mapes)),
            float(np.mean(maes)),
            float(np.sqrt(np.mean(sq_errs))),
            (dir_hits / len(mapes)) * 100.0,
            len(mapes),
            coin=coin,
        )


def train_and_predict(coin: str = DEFAULT_COIN, update_active: bool = True):
    set_global_seeds()
    t0 = time.time()
    coin_code = coin.upper()
    print(
        f"🧠 [{coin_code}] Starting Multivariate Daily LSTM Engine (1-Day / 24h Cycle | Leakage-Free Walk-Forward)..."
    )

    raw_df, validation = fetch_daily_ohlcv_validated(
        coin_code, limit=500, min_rows=38, only_closed=True
    )
    if not validation["valid"] or raw_df is None:
        print(f"⛔ [{coin_code}] Prediksi 1d dibatalkan: {validation['message']}")
        return

    feat_df, feature_cols = build_causal_features(raw_df)
    if len(feat_df) < 22:
        print(f"⛔ [{coin_code}] Data daily setelah fitur kausal belum mencukupi untuk 1d.")
        return

    lookback = resolve_lookback(len(feat_df), HORIZON, preferred=20)
    raw_ohlcv = feat_df[REQUIRED_DAILY_VARIABLES].values
    raw_closes = feat_df[["close"]].values
    n_features = len(REQUIRED_DAILY_VARIABLES)

    # Walk-Forward Chronological Validation (Fit scaler HANYA di training slice per fold!)
    n_seq_total = len(feat_df) - lookback - HORIZON + 1
    folds = generate_walk_forward_folds(n_seq_total, horizon=HORIZON, min_train_items=max(12, lookback), n_folds=3)

    oof_records = []
    early_stop = EarlyStopping(monitor="loss", patience=3, restore_best_weights=True)

    for train_end_seq, val_start_seq, val_end_seq in folds:
        # Baris terakhir yang terlibat di target training fold adalah train_end_seq + lookback + HORIZON - 2
        train_row_cutoff = min(len(feat_df), train_end_seq + lookback + HORIZON - 1)
        f_scaler = MinMaxScaler()
        t_scaler = MinMaxScaler()
        f_scaler.fit(raw_ohlcv[:train_row_cutoff])
        t_scaler.fit(raw_closes[:train_row_cutoff])

        scaled_f = f_scaler.transform(raw_ohlcv)
        scaled_t = t_scaler.transform(raw_closes)
        x_all, y_all, base_idx_all = _build_sequences(scaled_f, scaled_t, lookback, HORIZON)

        x_tr, y_tr = x_all[:train_end_seq], y_all[:train_end_seq]
        x_va = x_all[val_start_seq:val_end_seq]
        if len(x_tr) < 6 or len(x_va) == 0:
            continue

        fold_model = _build_lstm_model(lookback, n_features)
        fold_model.fit(
            x_tr,
            y_tr,
            epochs=EPOCHS_WF,
            batch_size=BATCH_SIZE,
            verbose=0,
            callbacks=[early_stop],
        )
        preds_s = fold_model.predict(x_va, verbose=0)
        preds_p = t_scaler.inverse_transform(preds_s).ravel()

        for offset, seq_i in enumerate(range(val_start_seq, val_end_seq)):
            b_idx = base_idx_all[seq_i]
            t_idx = b_idx + HORIZON
            oof_records.append(
                {
                    "base_idx": b_idx,
                    "prev": float(feat_df["close"].iloc[b_idx]),
                    "actual": float(feat_df["close"].iloc[t_idx]),
                    "pred": float(max(preds_p[offset], float(feat_df["close"].iloc[b_idx]) * 0.1)),
                }
            )

    oof_actuals = np.array([r["actual"] for r in oof_records], dtype=float)
    oof_preds = np.array([r["pred"] for r in oof_records], dtype=float)
    oof_prevs = np.array([r["prev"] for r in oof_records], dtype=float)
    oof_residuals = oof_actuals - oof_preds

    cand_metrics = summarize_predictions(
        oof_actuals,
        oof_preds,
        oof_prevs,
        oof_residuals=oof_residuals,
        model_name=MODEL_NAME,
        is_baseline=False,
        folds=len(folds),
    )
    benchmarks = evaluate_benchmarks_walk_forward(feat_df, feature_cols, HORIZON, n_folds=3)
    selection = select_and_record_best_model(coin_code, "1d", cand_metrics, benchmarks)
    log_model_training(
        coin_code,
        "1d",
        MODEL_NAME,
        MODEL_VERSION,
        selection["status"],
        len(feat_df),
        len(folds),
        time.time() - t0,
        notes=f"WF RMSE={cand_metrics['wf_rmse']:,.0f} vs Naive={selection['naive_rmse']:,.0f}",
    )

    _seed_oof_evaluation_history(coin_code, feat_df, oof_records, oof_residuals)

    if not update_active:
        print(f"🔒 [{coin_code}] Siklus aktif 1d masih berlaku s/d 00:00 WIB berikutnya.")
        return

    # Latih final model hanya menggunakan seluruh candle yang sudah CLOSED (fit scaler pada closed training data)
    final_f_scaler = MinMaxScaler()
    final_t_scaler = MinMaxScaler()
    scaled_f_final = final_f_scaler.fit_transform(raw_ohlcv)
    scaled_t_final = final_t_scaler.fit_transform(raw_closes)
    x_full, y_full, _ = _build_sequences(scaled_f_final, scaled_t_final, lookback, HORIZON)

    final_model = _build_lstm_model(lookback, n_features)
    final_model.fit(
        x_full,
        y_full,
        epochs=EPOCHS_FINAL,
        batch_size=BATCH_SIZE,
        verbose=0,
        callbacks=[early_stop],
    )

    last_window = scaled_f_final[-lookback:].reshape(1, lookback, n_features)
    predicted_scaled = final_model.predict(last_window, verbose=0)
    predicted_close = float(final_t_scaler.inverse_transform(predicted_scaled)[0][0])

    latest_row = feat_df.iloc[-1]
    last_closed_ts = pd.to_datetime(latest_row["timestamp"]).to_pydatetime()
    if last_closed_ts.tzinfo is None:
        last_closed_ts = last_closed_ts.replace(tzinfo=timezone.utc)

    current_close = float(latest_row["close"])
    predicted_close = float(max(predicted_close, current_close * 0.1))
    lower_bound, upper_bound, _ = compute_conformal_interval(
        predicted_close, oof_residuals, current_close
    )

    change_pct = ((predicted_close - current_close) / current_close) * 100.0
    signal = "BULLISH" if predicted_close >= current_close else "BEARISH"
    regime_info = summarize_market_regime(raw_df)
    decision_info = generate_decision(
        current_close,
        predicted_close,
        change_pct,
        horizon_days=HORIZON,
        rsi=float(latest_row["rsi_14"]),
        daily_df=raw_df,
        lower_bound=lower_bound,
        upper_bound=upper_bound,
        volatility_regime=str(regime_info["volatility_regime"]),
    )

    now = datetime.now(timezone.utc)
    today_wib = now.astimezone(WIB_TZ).date()
    target_wib_date = today_wib + timedelta(days=HORIZON)
    target_time = WIB_TZ.localize(
        datetime(target_wib_date.year, target_wib_date.month, target_wib_date.day, 0, 0, 0)
    ).astimezone(timezone.utc)

    print(
        f"🔮 [{coin_code}] LSTM 1d Predicted Close (Target {target_wib_date}): "
        f"Rp {predicted_close:,.0f} [{lower_bound:,.0f} - {upper_bound:,.0f}] ({change_pct:+.2f}%)"
    )

    clear_pending_predictions("1d", coin=coin_code)
    insert_prediction(
        {
            "coin": coin_code,
            "timeframe": "1d",
            "predicted_price": predicted_close,
            "lower_bound": lower_bound,
            "upper_bound": upper_bound,
            "current_price_at_prediction": current_close,
            "signal": signal,
            "change_percent": float(change_pct),
            "buy_score": decision_info["buy_score"],
            "hold_score": decision_info["hold_score"],
            "sell_score": decision_info["sell_score"],
            "decision": decision_info["decision"],
            "auto_buy_price": decision_info["auto_buy_price"],
            "auto_sell_price": decision_info["auto_sell_price"],
            "stop_loss_price": decision_info["stop_loss_price"],
            "last_open": float(latest_row["open"]),
            "last_high": float(latest_row["high"]),
            "last_low": float(latest_row["low"]),
            "last_close": current_close,
            "last_volume": float(latest_row["volume"]),
            "created_at": now,
            "target_time": target_time,
            "model": MODEL_NAME,
            "model_version": MODEL_VERSION,
            "last_candle_time": last_closed_ts,
            "expected_return_pct": decision_info["expected_return_pct"],
            "net_expected_return_pct": decision_info["net_expected_return_pct"],
            "uncertainty_pct": decision_info["uncertainty_pct"],
            "risk_reward_ratio": decision_info["risk_reward_ratio"],
            "volatility_regime": decision_info["volatility_regime"],
            "score_type": decision_info["score_type"],
        },
        coin=coin_code,
    )
    print(f"💾 [{coin_code}] Multivariate LSTM 1d Prediction saved!")


def train_and_predict_all():
    for coin_code in COINS.keys():
        train_and_predict(coin_code)


if __name__ == "__main__":
    train_and_predict_all()
