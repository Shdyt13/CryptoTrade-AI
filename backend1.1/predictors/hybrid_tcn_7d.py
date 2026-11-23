import os
import sys
import time
from datetime import datetime, timedelta, timezone
import joblib
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.preprocessing import MinMaxScaler
from tensorflow.keras.callbacks import EarlyStopping
from tensorflow.keras.layers import (
    Add,
    Conv1D,
    Dense,
    Dropout,
    GlobalAveragePooling1D,
    Input,
    LayerNormalization,
)
from tensorflow.keras.losses import Huber
from tensorflow.keras.models import Model

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import COINS, DEFAULT_COIN, MODEL_VERSION, RANDOM_SEED, REQUIRED_DAILY_VARIABLES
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

HORIZON = 7
EPOCHS_WF = 14
EPOCHS_FINAL = 20
BATCH_SIZE = 16
MODEL_NAME = "Hybrid TCN + XGBoost (OOF Residual Stacking)"


def build_tcn_base_model(lookback: int, n_features: int) -> Model:
    """
    Temporal Convolutional Network (TCN) dengan Causal Dilated 1D Convolutions
    (dilation_rate = 1, 2, 4) dan Residual Skip Connections + LayerNormalization.
    """
    inputs = Input(shape=(lookback, n_features))
    x = Conv1D(filters=48, kernel_size=1, padding="same")(inputs)

    for dilation in (1, 2, 4):
        res = x
        conv1 = Conv1D(
            filters=48,
            kernel_size=3,
            padding="causal",
            dilation_rate=dilation,
            activation="relu",
        )(x)
        conv1 = Dropout(0.2)(conv1)
        conv2 = Conv1D(
            filters=48,
            kernel_size=3,
            padding="causal",
            dilation_rate=dilation,
            activation="relu",
        )(conv1)
        conv2 = Dropout(0.2)(conv2)
        x = Add()([res, conv2])
        x = LayerNormalization()(x)

    pooled = GlobalAveragePooling1D()(x)
    dense = Dense(24, activation="relu")(pooled)
    outputs = Dense(1)(dense)

    model = Model(inputs=inputs, outputs=outputs, name="TCN_Base_Learner")
    model.compile(optimizer="adam", loss=Huber())
    return model


def _build_sequences(
    feat_df: pd.DataFrame,
    feature_cols: list[str],
    scaled_ohlcv: np.ndarray,
    scaled_target: np.ndarray,
    lookback: int,
    horizon: int,
):
    x_seq, y_target, tab_features, base_indices = [], [], [], []
    tab_matrix = feat_df[feature_cols].values
    for i in range(len(feat_df) - lookback - horizon + 1):
        end_idx = i + lookback - 1
        target_idx = end_idx + horizon
        x_seq.append(scaled_ohlcv[i : i + lookback, :])
        y_target.append(scaled_target[target_idx, 0])
        tab_features.append(tab_matrix[end_idx])
        base_indices.append(end_idx)
    return (
        np.array(x_seq),
        np.array(y_target),
        np.array(tab_features),
        base_indices,
    )


def _seed_oof_evaluation_history(
    coin: str,
    timeframe: str,
    horizon: int,
    df: pd.DataFrame,
    oof_records: list[dict],
    oof_residuals: np.ndarray,
    model_name: str,
):
    last_closed_wib = str(df["wib_date"].iloc[-1]) if "wib_date" in df.columns else None
    if (
        evaluated_count(timeframe, coin) >= 6
        and last_closed_wib
        and latest_evaluated_target_date_wib(timeframe, coin) == last_closed_wib
    ):
        return
    if not oof_records:
        return

    clear_evaluated_predictions(timeframe, coin)
    recent_records = oof_records[-14:]
    mapes, maes, sq_errs, dir_hits = [], [], [], 0

    for rec in recent_records:
        base_idx = rec["base_idx"]
        target_idx = base_idx + horizon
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
        signal = "BULLISH TREND" if pred_p >= curr_p else "BEARISH TREND"
        rsi_val = float(row_base["rsi_14"]) if "rsi_14" in row_base else None
        dec = generate_decision(
            curr_p,
            pred_p,
            change_pct,
            horizon_days=horizon,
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
                "timeframe": timeframe,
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
                "model": model_name,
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
            timeframe,
            datetime.now(timezone.utc),
            float(np.mean(mapes)),
            float(np.mean(maes)),
            float(np.sqrt(np.mean(sq_errs))),
            (dir_hits / len(mapes)) * 100.0,
            len(mapes),
            coin=coin,
        )


def run_hybrid_tcn_horizon(
    coin: str = DEFAULT_COIN,
    horizon: int = HORIZON,
    timeframe: str = "7d",
    model_name: str = MODEL_NAME,
    update_active: bool = True,
):
    set_global_seeds()
    t0 = time.time()
    coin_code = coin.upper()
    print(
        f"⚡ [{coin_code}] Starting {model_name} ({timeframe} | {horizon * 24}h Cycle | Strictly OOF Residual Stacking)..."
    )

    min_req_rows = max(45, horizon + 35)
    raw_df, validation = fetch_daily_ohlcv_validated(
        coin_code, limit=1000, min_rows=min_req_rows, only_closed=True
    )
    if not validation["valid"] or raw_df is None:
        print(f"⛔ [{coin_code}] Prediksi {timeframe} dibatalkan: {validation['message']}")
        return

    feat_df, feature_cols = build_causal_features(raw_df)
    lookback = resolve_lookback(len(feat_df), horizon, preferred=20)
    if len(feat_df) < lookback + horizon + 8:
        print(f"⛔ [{coin_code}] Data daily setelah fitur kausal belum mencukupi untuk {timeframe}.")
        return

    raw_ohlcv = feat_df[REQUIRED_DAILY_VARIABLES].values
    raw_closes = feat_df[["close"]].values
    n_features = len(REQUIRED_DAILY_VARIABLES)

    n_seq_total = len(feat_df) - lookback - horizon + 1
    folds = generate_walk_forward_folds(
        n_seq_total, horizon=horizon, min_train_items=max(10, lookback // 2), n_folds=3
    )

    oof_rows = []
    early_stop = EarlyStopping(monitor="loss", patience=3, restore_best_weights=True)

    for train_end_seq, val_start_seq, val_end_seq in folds:
        train_row_cutoff = min(len(feat_df), train_end_seq + lookback + horizon - 1)
        f_scaler = MinMaxScaler()
        t_scaler = MinMaxScaler()
        f_scaler.fit(raw_ohlcv[:train_row_cutoff])
        t_scaler.fit(raw_closes[:train_row_cutoff])

        scaled_f = f_scaler.transform(raw_ohlcv)
        scaled_t = t_scaler.transform(raw_closes)
        x_all, y_all, tab_all, base_idx_all = _build_sequences(
            feat_df, feature_cols, scaled_f, scaled_t, lookback, horizon
        )

        x_tr, y_tr = x_all[:train_end_seq], y_all[:train_end_seq]
        x_va = x_all[val_start_seq:val_end_seq]
        tab_va = tab_all[val_start_seq:val_end_seq]
        if len(x_tr) < 5 or len(x_va) == 0:
            continue

        fold_tcn = build_tcn_base_model(lookback, n_features)
        fold_tcn.fit(
            x_tr,
            y_tr,
            epochs=EPOCHS_WF,
            batch_size=BATCH_SIZE,
            verbose=0,
            callbacks=[early_stop],
        )
        base_preds_s = fold_tcn.predict(x_va, verbose=0).ravel()
        base_preds_p = t_scaler.inverse_transform(base_preds_s.reshape(-1, 1)).ravel()

        for offset, seq_i in enumerate(range(val_start_seq, val_end_seq)):
            b_idx = base_idx_all[seq_i]
            t_idx = b_idx + horizon
            act_p = float(feat_df["close"].iloc[t_idx])
            base_p = float(base_preds_p[offset])
            oof_rows.append(
                {
                    "base_idx": b_idx,
                    "prev": float(feat_df["close"].iloc[b_idx]),
                    "actual": act_p,
                    "base_pred": base_p,
                    "residual": act_p - base_p,
                    "meta_x": np.append(tab_va[offset], base_p),
                }
            )

    hybrid_eval_records = []
    if len(oof_rows) >= 8:
        oof_X = np.array([r["meta_x"] for r in oof_rows])
        oof_res = np.array([r["residual"] for r in oof_rows])
        meta_split = max(4, int(len(oof_rows) * 0.5))
        eval_xgb = xgb.XGBRegressor(
            n_estimators=100,
            learning_rate=0.05,
            max_depth=3,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=RANDOM_SEED,
        )
        eval_xgb.fit(oof_X[:meta_split], oof_res[:meta_split])
        corr_eval = eval_xgb.predict(oof_X[meta_split:])
        for idx_o, r in enumerate(oof_rows[meta_split:]):
            hybrid_eval_records.append(
                {
                    "base_idx": r["base_idx"],
                    "prev": r["prev"],
                    "actual": r["actual"],
                    "pred": float(max(r["base_pred"] + corr_eval[idx_o], r["prev"] * 0.15)),
                }
            )
    else:
        for r in oof_rows:
            hybrid_eval_records.append(
                {
                    "base_idx": r["base_idx"],
                    "prev": r["prev"],
                    "actual": r["actual"],
                    "pred": float(max(r["base_pred"], r["prev"] * 0.15)),
                }
            )

    final_xgb_meta = xgb.XGBRegressor(
        n_estimators=120,
        learning_rate=0.05,
        max_depth=4,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=RANDOM_SEED,
    )
    if len(oof_rows) >= 3:
        oof_X_all = np.array([r["meta_x"] for r in oof_rows])
        oof_res_all = np.array([r["residual"] for r in oof_rows])
        final_xgb_meta.fit(oof_X_all, oof_res_all)
    else:
        dummy_x = np.column_stack([feat_df[feature_cols].values[-5:], feat_df["close"].values[-5:]])
        final_xgb_meta.fit(dummy_x, np.zeros(len(dummy_x)))

    models_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")
    os.makedirs(models_dir, exist_ok=True)
    artifact_path = os.path.join(
        models_dir, f"hybrid_tcn_xgb_meta_{coin_code.lower()}_{timeframe}_v{MODEL_VERSION}.pkl"
    )
    joblib.dump(final_xgb_meta, artifact_path)

    eval_actuals = np.array([r["actual"] for r in hybrid_eval_records], dtype=float)
    eval_preds = np.array([r["pred"] for r in hybrid_eval_records], dtype=float)
    eval_prevs = np.array([r["prev"] for r in hybrid_eval_records], dtype=float)
    eval_residuals = eval_actuals - eval_preds

    cand_metrics = summarize_predictions(
        eval_actuals,
        eval_preds,
        eval_prevs,
        oof_residuals=eval_residuals,
        model_name=model_name,
        is_baseline=False,
        folds=len(folds),
    )
    benchmarks = evaluate_benchmarks_walk_forward(feat_df, feature_cols, horizon, n_folds=3)
    selection = select_and_record_best_model(
        coin_code, timeframe, cand_metrics, benchmarks, artifact_path=artifact_path
    )
    log_model_training(
        coin_code,
        timeframe,
        model_name,
        MODEL_VERSION,
        selection["status"],
        len(feat_df),
        len(folds),
        time.time() - t0,
        notes=f"OOF WF RMSE={cand_metrics['wf_rmse']:,.0f} vs Naive={selection['naive_rmse']:,.0f}",
    )

    _seed_oof_evaluation_history(
        coin_code, timeframe, horizon, feat_df, hybrid_eval_records, eval_residuals, model_name
    )

    if not update_active:
        print(f"🔒 [{coin_code}] Siklus aktif {timeframe} ({horizon * 24} jam) masih dikunci s/d jadwal reset 00:00 WIB.")
        return

    final_f_scaler = MinMaxScaler()
    final_t_scaler = MinMaxScaler()
    scaled_f_final = final_f_scaler.fit_transform(raw_ohlcv)
    scaled_t_final = final_t_scaler.fit_transform(raw_closes)
    x_full, y_full, _, _ = _build_sequences(
        feat_df, feature_cols, scaled_f_final, scaled_t_final, lookback, horizon
    )

    final_tcn = build_tcn_base_model(lookback, n_features)
    final_tcn.fit(
        x_full,
        y_full,
        epochs=EPOCHS_FINAL,
        batch_size=BATCH_SIZE,
        verbose=0,
        callbacks=[early_stop],
    )

    last_window = scaled_f_final[-lookback:].reshape(1, lookback, n_features)
    tcn_latest_scaled = final_tcn.predict(last_window, verbose=0)[0][0]
    tcn_latest_price = float(final_t_scaler.inverse_transform([[tcn_latest_scaled]])[0][0])

    latest_tab = feat_df[feature_cols].iloc[-1].values
    meta_latest_input = np.append(latest_tab, tcn_latest_price).reshape(1, -1)
    residual_correction = float(final_xgb_meta.predict(meta_latest_input)[0])

    latest_row = feat_df.iloc[-1]
    last_closed_ts = pd.to_datetime(latest_row["timestamp"]).to_pydatetime()
    if last_closed_ts.tzinfo is None:
        last_closed_ts = last_closed_ts.replace(tzinfo=timezone.utc)

    current_close = float(latest_row["close"])
    raw_pred = tcn_latest_price + residual_correction
    predicted_close = float(max(current_close * 0.45, min(current_close * 1.65, raw_pred)))
    lower_bound, upper_bound, _ = compute_conformal_interval(
        predicted_close, eval_residuals, current_close
    )

    change_pct = ((predicted_close - current_close) / current_close) * 100.0
    signal = "BULLISH TREND" if predicted_close >= current_close else "BEARISH TREND"
    regime_info = summarize_market_regime(raw_df)
    decision_info = generate_decision(
        current_close,
        predicted_close,
        change_pct,
        horizon_days=horizon,
        rsi=float(latest_row["rsi_14"]),
        daily_df=raw_df,
        lower_bound=lower_bound,
        upper_bound=upper_bound,
        volatility_regime=str(regime_info["volatility_regime"]),
    )

    now = datetime.now(timezone.utc)
    today_wib = now.astimezone(WIB_TZ).date()
    target_wib_date = today_wib + timedelta(days=horizon)
    target_time = WIB_TZ.localize(
        datetime(target_wib_date.year, target_wib_date.month, target_wib_date.day, 0, 0, 0)
    ).astimezone(timezone.utc)

    print(
        f"🔮 [{coin_code}] Hybrid TCN+XGBoost {timeframe} Predicted Close (Target {target_wib_date}): "
        f"Rp {predicted_close:,.0f} [{lower_bound:,.0f} - {upper_bound:,.0f}] "
        f"(Base TCN: Rp {tcn_latest_price:,.0f}, OOF XGB: {residual_correction:+,.0f})"
    )

    clear_pending_predictions(timeframe, coin=coin_code)
    insert_prediction(
        {
            "coin": coin_code,
            "timeframe": timeframe,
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
            "model": model_name,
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
    print(f"💾 [{coin_code}] Hybrid TCN + XGBoost {timeframe} Prediction saved!")


def train_and_predict(coin: str = DEFAULT_COIN, update_active: bool = True):
    return run_hybrid_tcn_horizon(
        coin=coin,
        horizon=7,
        timeframe="7d",
        model_name=MODEL_NAME,
        update_active=update_active,
    )


def train_and_predict_all():
    for coin_code in COINS.keys():
        train_and_predict(coin_code)


if __name__ == "__main__":
    train_and_predict_all()
