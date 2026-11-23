import json
import math
import os
from datetime import datetime
from typing import Any

import psycopg2
from psycopg2.extras import RealDictCursor, execute_values


DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://eth_predictor:eth_predictor@localhost:5432/eth_predictor",
)


def _connect():
    return psycopg2.connect(DATABASE_URL)


def init_db() -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS prices (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL DEFAULT 'ETH',
                observed_at TIMESTAMPTZ NOT NULL,
                open DOUBLE PRECISION,
                high DOUBLE PRECISION,
                low DOUBLE PRECISION,
                price DOUBLE PRECISION NOT NULL,
                volume DOUBLE PRECISION
            );

            ALTER TABLE prices ADD COLUMN IF NOT EXISTS coin VARCHAR(10) NOT NULL DEFAULT 'ETH';
            ALTER TABLE prices ADD COLUMN IF NOT EXISTS open DOUBLE PRECISION;

            CREATE INDEX IF NOT EXISTS idx_prices_observed_at
                ON prices (observed_at DESC);
            CREATE INDEX IF NOT EXISTS idx_prices_coin_observed_at
                ON prices (coin, observed_at DESC);

            CREATE TABLE IF NOT EXISTS daily_candles (
                coin VARCHAR(10) NOT NULL DEFAULT 'ETH',
                candle_date TIMESTAMPTZ NOT NULL,
                open DOUBLE PRECISION NOT NULL,
                high DOUBLE PRECISION NOT NULL,
                low DOUBLE PRECISION NOT NULL,
                close DOUBLE PRECISION NOT NULL,
                volume DOUBLE PRECISION NOT NULL,
                source VARCHAR(40) DEFAULT 'indodax',
                is_closed BOOLEAN DEFAULT TRUE,
                candle_close_time TIMESTAMPTZ,
                available_at TIMESTAMPTZ,
                ingested_at TIMESTAMPTZ DEFAULT NOW(),
                PRIMARY KEY (coin, candle_date)
            );

            ALTER TABLE daily_candles ADD COLUMN IF NOT EXISTS source VARCHAR(40) DEFAULT 'indodax';
            ALTER TABLE daily_candles ADD COLUMN IF NOT EXISTS is_closed BOOLEAN DEFAULT TRUE;
            ALTER TABLE daily_candles ADD COLUMN IF NOT EXISTS candle_close_time TIMESTAMPTZ;
            ALTER TABLE daily_candles ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ;
            ALTER TABLE daily_candles ADD COLUMN IF NOT EXISTS ingested_at TIMESTAMPTZ DEFAULT NOW();

            CREATE INDEX IF NOT EXISTS idx_daily_candles_coin_date
                ON daily_candles (coin, candle_date DESC);

            CREATE TABLE IF NOT EXISTS predictions (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL DEFAULT 'ETH',
                timeframe VARCHAR(10) NOT NULL,
                predicted_price DOUBLE PRECISION NOT NULL,
                current_price_at_prediction DOUBLE PRECISION NOT NULL,
                signal VARCHAR(32) NOT NULL,
                change_percent DOUBLE PRECISION,
                lower_bound DOUBLE PRECISION,
                upper_bound DOUBLE PRECISION,
                buy_score DOUBLE PRECISION DEFAULT 0,
                hold_score DOUBLE PRECISION DEFAULT 0,
                sell_score DOUBLE PRECISION DEFAULT 0,
                decision VARCHAR(16) DEFAULT 'HOLD',
                auto_buy_price DOUBLE PRECISION,
                auto_sell_price DOUBLE PRECISION,
                stop_loss_price DOUBLE PRECISION,
                last_open DOUBLE PRECISION,
                last_high DOUBLE PRECISION,
                last_low DOUBLE PRECISION,
                last_close DOUBLE PRECISION,
                last_volume DOUBLE PRECISION,
                created_at TIMESTAMPTZ NOT NULL,
                target_time TIMESTAMPTZ,
                model VARCHAR(100) NOT NULL,
                model_version VARCHAR(32) DEFAULT '2.0.0',
                last_candle_time TIMESTAMPTZ,
                expected_return_pct DOUBLE PRECISION,
                net_expected_return_pct DOUBLE PRECISION,
                uncertainty_pct DOUBLE PRECISION,
                risk_reward_ratio DOUBLE PRECISION,
                volatility_regime VARCHAR(16),
                score_type VARCHAR(32) DEFAULT 'signal_strength',
                actual_price DOUBLE PRECISION,
                error_mape DOUBLE PRECISION,
                error_mae DOUBLE PRECISION,
                error_rmse DOUBLE PRECISION,
                direction_correct BOOLEAN,
                evaluated BOOLEAN NOT NULL DEFAULT FALSE,
                evaluated_at TIMESTAMPTZ
            );

            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS coin VARCHAR(10) NOT NULL DEFAULT 'ETH';
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS buy_score DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS hold_score DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS sell_score DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS decision VARCHAR(16) DEFAULT 'HOLD';
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS auto_buy_price DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS auto_sell_price DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS stop_loss_price DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_open DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_high DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_low DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_close DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_volume DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS target_time TIMESTAMPTZ;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS error_mae DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS error_rmse DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS model_version VARCHAR(32) DEFAULT '2.0.0';
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS last_candle_time TIMESTAMPTZ;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS expected_return_pct DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS net_expected_return_pct DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS uncertainty_pct DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS risk_reward_ratio DOUBLE PRECISION;
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS volatility_regime VARCHAR(16);
            ALTER TABLE predictions ADD COLUMN IF NOT EXISTS score_type VARCHAR(32) DEFAULT 'signal_strength';

            CREATE INDEX IF NOT EXISTS idx_predictions_timeframe_created
                ON predictions (timeframe, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_predictions_coin_tf_created
                ON predictions (coin, timeframe, created_at DESC);

            CREATE TABLE IF NOT EXISTS accuracy (
                coin VARCHAR(10) NOT NULL DEFAULT 'ETH',
                timeframe VARCHAR(10) NOT NULL,
                last_updated TIMESTAMPTZ NOT NULL,
                current_mape DOUBLE PRECISION NOT NULL,
                current_mae DOUBLE PRECISION NOT NULL DEFAULT 0,
                current_rmse DOUBLE PRECISION NOT NULL DEFAULT 0,
                current_accuracy DOUBLE PRECISION NOT NULL,
                samples INTEGER NOT NULL,
                PRIMARY KEY (coin, timeframe)
            );

            ALTER TABLE accuracy ADD COLUMN IF NOT EXISTS coin VARCHAR(10) NOT NULL DEFAULT 'ETH';
            ALTER TABLE accuracy ADD COLUMN IF NOT EXISTS current_mae DOUBLE PRECISION NOT NULL DEFAULT 0;
            ALTER TABLE accuracy ADD COLUMN IF NOT EXISTS current_rmse DOUBLE PRECISION NOT NULL DEFAULT 0;

            -- PRD Section 11 & 13 Tables: Outcome Tracking, Model Registry, Walk-Forward Metrics, Training Logs, Drift Events
            CREATE TABLE IF NOT EXISTS prediction_outcomes (
                id BIGSERIAL PRIMARY KEY,
                prediction_id BIGINT REFERENCES predictions(id) ON DELETE CASCADE,
                coin VARCHAR(10) NOT NULL,
                timeframe VARCHAR(10) NOT NULL,
                target_time TIMESTAMPTZ,
                actual_price DOUBLE PRECISION NOT NULL,
                absolute_error DOUBLE PRECISION NOT NULL,
                percentage_error DOUBLE PRECISION NOT NULL,
                direction_correct BOOLEAN NOT NULL,
                inside_interval BOOLEAN DEFAULT TRUE,
                evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS model_registry (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL,
                timeframe VARCHAR(10) NOT NULL,
                model_name VARCHAR(120) NOT NULL,
                model_version VARCHAR(32) NOT NULL DEFAULT '2.0.0',
                status VARCHAR(24) NOT NULL DEFAULT 'production',
                beats_baseline BOOLEAN NOT NULL DEFAULT FALSE,
                wf_rmse DOUBLE PRECISION DEFAULT 0,
                wf_mae DOUBLE PRECISION DEFAULT 0,
                wf_smape DOUBLE PRECISION DEFAULT 0,
                wf_dir_acc DOUBLE PRECISION DEFAULT 0,
                interval_coverage DOUBLE PRECISION DEFAULT 0,
                artifact_path TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (coin, timeframe, model_version)
            );

            CREATE TABLE IF NOT EXISTS model_metrics (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL,
                timeframe VARCHAR(10) NOT NULL,
                model_name VARCHAR(120) NOT NULL,
                model_version VARCHAR(32) NOT NULL DEFAULT '2.0.0',
                is_baseline BOOLEAN NOT NULL DEFAULT FALSE,
                wf_rmse DOUBLE PRECISION NOT NULL,
                wf_mae DOUBLE PRECISION NOT NULL,
                wf_mape DOUBLE PRECISION NOT NULL,
                wf_smape DOUBLE PRECISION NOT NULL,
                wf_dir_acc DOUBLE PRECISION NOT NULL,
                prediction_bias DOUBLE PRECISION DEFAULT 0,
                interval_coverage DOUBLE PRECISION DEFAULT 0,
                folds INTEGER DEFAULT 1,
                evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS model_training_logs (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL,
                timeframe VARCHAR(10) NOT NULL,
                model_name VARCHAR(120) NOT NULL,
                model_version VARCHAR(32) NOT NULL DEFAULT '2.0.0',
                status VARCHAR(24) NOT NULL,
                train_rows INTEGER DEFAULT 0,
                folds INTEGER DEFAULT 1,
                duration_sec DOUBLE PRECISION DEFAULT 0,
                notes TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS drift_events (
                id BIGSERIAL PRIMARY KEY,
                coin VARCHAR(10) NOT NULL,
                drift_type VARCHAR(32) NOT NULL,
                severity VARCHAR(24) NOT NULL,
                psi_score DOUBLE PRECISION DEFAULT 0,
                ks_stat DOUBLE PRECISION DEFAULT 0,
                rolling_error_pct DOUBLE PRECISION DEFAULT 0,
                details JSONB,
                detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        )

        cursor.execute(
            """
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.key_column_usage kcu
                      ON tc.constraint_name = kcu.constraint_name
                    WHERE tc.table_name = 'accuracy'
                      AND tc.constraint_type = 'PRIMARY KEY'
                    GROUP BY tc.constraint_name
                    HAVING COUNT(*) = 1
                ) THEN
                    ALTER TABLE accuracy DROP CONSTRAINT accuracy_pkey;
                    ALTER TABLE accuracy ADD PRIMARY KEY (coin, timeframe);
                END IF;
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END $$;

            DELETE FROM predictions
            WHERE model LIKE '%Prophet%'
               OR (
                  evaluated = TRUE
                  AND (
                      (target_time AT TIME ZONE 'Asia/Jakarta')::date >= (NOW() AT TIME ZONE 'Asia/Jakarta')::date
                      OR EXTRACT(HOUR FROM (target_time AT TIME ZONE 'Asia/Jakarta')) != 0
                      OR model IN ('LSTM (TensorFlow)', 'Hybrid LSTM + XGBoost (Residual Stacking)')
                  )
               );
            """
        )


def clear_evaluated_predictions(timeframe: str, coin: str = "ETH") -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM predictions
            WHERE coin = %s AND timeframe = %s AND evaluated = TRUE
            """,
            (coin.upper(), timeframe),
        )


def clear_pending_predictions(timeframe: str, coin: str = "ETH") -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM predictions
            WHERE coin = %s AND timeframe = %s AND evaluated = FALSE
            """,
            (coin.upper(), timeframe),
        )


def latest_evaluated_target_date_wib(timeframe: str, coin: str = "ETH") -> str | None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT TO_CHAR((MAX(target_time) AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD')
            FROM predictions
            WHERE coin = %s
              AND timeframe = %s
              AND evaluated = TRUE
              AND actual_price IS NOT NULL
              AND (target_time AT TIME ZONE 'Asia/Jakarta')::date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date
            """,
            (coin.upper(), timeframe),
        )
        row = cursor.fetchone()
        return row[0] if row and row[0] else None


def latest_active_target_date_wib(timeframe: str, coin: str = "ETH") -> str | None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT TO_CHAR((target_time AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD')
            FROM predictions
            WHERE coin = %s AND timeframe = %s AND evaluated = FALSE
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (coin.upper(), timeframe),
        )
        row = cursor.fetchone()
        return row[0] if row and row[0] else None


def is_prediction_cycle_due(
    timeframe: str,
    coin: str,
    today_wib_str: str,
) -> bool:
    """
    Mengecek apakah siklus prediksi aktif untuk horizon tertentu sudah waktunya
    diperbarui (reset pukul 00:00 WIB):
    - Jika belum ada prediksi aktif (evaluated = FALSE), maka WAJIB diprediksi (True).
    - Jika sudah ada prediksi aktif dengan target_date_wib:
      Selama today_wib_str < target_date_wib, siklus masih berjalan (dikunci -> False).
      Begitu today_wib_str >= target_date_wib (pukul 00:00 WIB pada tanggal target/reset),
      siklus lama selesai dan prediksi baru langsung dijalankan (True).
    """
    active_target = latest_active_target_date_wib(timeframe, coin)
    if not active_target:
        return True
    return today_wib_str >= active_target


def is_evaluation_history_due(
    timeframe: str,
    coin: str,
    last_closed_date_str: str,
) -> bool:
    if evaluated_count(timeframe, coin) < 6:
        return True
    if latest_evaluated_target_date_wib(timeframe, coin) != last_closed_date_str:
        return True
    return False


def is_horizon_up_to_date(
    timeframe: str,
    coin: str,
    last_closed_date_str: str,
    today_wib_str: str,
) -> bool:
    if is_evaluation_history_due(timeframe, coin, last_closed_date_str):
        return False
    if is_prediction_cycle_due(timeframe, coin, today_wib_str):
        return False
    return True


def upsert_daily_candles(candles: list[dict[str, Any]], coin: str = "ETH") -> None:
    if not candles:
        return
    coin_code = coin.upper()
    rows = []
    for c in candles:
        if any(c.get(k) is None for k in ("timestamp", "open", "high", "low", "close", "volume")):
            continue
        rows.append(
            (
                coin_code,
                c["timestamp"],
                float(c["open"]),
                float(c["high"]),
                float(c["low"]),
                float(c["close"]),
                float(c["volume"]),
                c.get("source", "indodax"),
                bool(c.get("is_closed", True)),
                c.get("candle_close_time"),
                c.get("available_at"),
                c.get("ingested_at", datetime.utcnow()),
            )
        )
    if not rows:
        return
    with _connect() as connection, connection.cursor() as cursor:
        execute_values(
            cursor,
            """
            INSERT INTO daily_candles (
                coin, candle_date, open, high, low, close, volume,
                source, is_closed, candle_close_time, available_at, ingested_at
            )
            VALUES %s
            ON CONFLICT (coin, candle_date) DO UPDATE SET
                open = EXCLUDED.open,
                high = EXCLUDED.high,
                low = EXCLUDED.low,
                close = EXCLUDED.close,
                volume = EXCLUDED.volume,
                source = EXCLUDED.source,
                is_closed = EXCLUDED.is_closed,
                candle_close_time = EXCLUDED.candle_close_time,
                available_at = EXCLUDED.available_at,
                ingested_at = EXCLUDED.ingested_at
            """,
            rows,
        )


def get_daily_candles(coin: str = "ETH", limit: int = 60) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(
            """
            SELECT coin, candle_date AS timestamp, open, high, low, close, volume,
                   source, is_closed, candle_close_time, available_at, ingested_at
            FROM daily_candles
            WHERE coin = %s
            ORDER BY candle_date DESC
            LIMIT %s
            """,
            (coin.upper(), limit),
        )
        return list(reversed(cursor.fetchall()))


def insert_price(data: dict[str, Any], coin: str = "ETH") -> None:
    coin_code = (data.get("coin") or coin or "ETH").upper()
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO prices (coin, observed_at, open, high, low, price, volume)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                coin_code,
                data["timestamp"],
                data.get("open"),
                data.get("high"),
                data.get("low"),
                data["price"],
                data.get("volume"),
            ),
        )


def insert_prediction(data: dict[str, Any], coin: str = "ETH") -> int | None:
    coin_code = (data.get("coin") or coin or "ETH").upper()
    evaluated = bool(data.get("evaluated", False))
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO predictions (
                coin, timeframe, predicted_price, current_price_at_prediction,
                signal, change_percent, lower_bound, upper_bound,
                buy_score, hold_score, sell_score, decision,
                auto_buy_price, auto_sell_price, stop_loss_price,
                last_open, last_high, last_low, last_close, last_volume,
                created_at, target_time, model, model_version, last_candle_time,
                expected_return_pct, net_expected_return_pct, uncertainty_pct,
                risk_reward_ratio, volatility_regime, score_type,
                actual_price, error_mape, error_mae, error_rmse,
                direction_correct, evaluated, evaluated_at
            )
            VALUES (
                %s, %s, %s, %s,
                %s, %s, %s, %s,
                %s, %s, %s, %s,
                %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s,
                %s, %s, %s,
                %s, %s, %s, %s,
                %s, %s, %s
            )
            RETURNING id
            """,
            (
                coin_code,
                data["timeframe"],
                data["predicted_price"],
                data["current_price_at_prediction"],
                data["signal"],
                data.get("change_percent"),
                data.get("lower_bound"),
                data.get("upper_bound"),
                data.get("buy_score", 0.0),
                data.get("hold_score", 0.0),
                data.get("sell_score", 0.0),
                data.get("decision", "HOLD"),
                data.get("auto_buy_price"),
                data.get("auto_sell_price"),
                data.get("stop_loss_price"),
                data.get("last_open"),
                data.get("last_high"),
                data.get("last_low"),
                data.get("last_close", data["current_price_at_prediction"]),
                data.get("last_volume"),
                data["created_at"],
                data.get("target_time"),
                data["model"],
                data.get("model_version", "2.0.0"),
                data.get("last_candle_time"),
                data.get("expected_return_pct"),
                data.get("net_expected_return_pct"),
                data.get("uncertainty_pct"),
                data.get("risk_reward_ratio"),
                data.get("volatility_regime"),
                data.get("score_type", "signal_strength"),
                data.get("actual_price"),
                data.get("error_mape"),
                data.get("error_mae"),
                data.get("error_rmse"),
                data.get("direction_correct"),
                evaluated,
                data.get("evaluated_at"),
            ),
        )
        row = cursor.fetchone()
        return int(row[0]) if row else None


def latest_price(coin: str = "ETH") -> dict[str, Any] | None:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(
            """
            SELECT coin, open, price, high, low, volume, observed_at AS timestamp
            FROM prices
            WHERE coin = %s
            ORDER BY observed_at DESC
            LIMIT 1
            """,
            (coin.upper(),),
        )
        return cursor.fetchone()


def latest_prediction(timeframe: str, coin: str = "ETH") -> dict[str, Any] | None:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(
            """
            SELECT id, coin, timeframe, predicted_price, current_price_at_prediction,
                   signal, change_percent, lower_bound, upper_bound,
                   buy_score, hold_score, sell_score, decision,
                   auto_buy_price, auto_sell_price, stop_loss_price,
                   last_open, last_high, last_low, last_close, last_volume,
                   created_at, target_time, model, model_version, last_candle_time,
                   expected_return_pct, net_expected_return_pct, uncertainty_pct,
                   risk_reward_ratio, volatility_regime, score_type,
                   actual_price, error_mape, error_mae, error_rmse, evaluated
            FROM predictions
            WHERE coin = %s AND timeframe = %s
            ORDER BY (CASE WHEN evaluated = FALSE THEN 0 ELSE 1 END), created_at DESC
            LIMIT 1
            """,
            (coin.upper(), timeframe),
        )
        return cursor.fetchone()


def prediction_history(
    timeframe: str,
    coin: str = "ETH",
    limit: int = 30,
    only_evaluated: bool = False,
) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        where_clause = "WHERE coin = %s AND timeframe = %s"
        if only_evaluated:
            where_clause += (
                " AND evaluated = TRUE AND actual_price IS NOT NULL"
                " AND (target_time AT TIME ZONE 'Asia/Jakarta')::date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date"
            )

        cursor.execute(
            f"""
            SELECT id, coin, timeframe, predicted_price, current_price_at_prediction,
                   signal, change_percent, lower_bound, upper_bound,
                   buy_score, hold_score, sell_score, decision,
                   auto_buy_price, auto_sell_price, stop_loss_price,
                   last_open, last_high, last_low, last_close, last_volume,
                   created_at, target_time, model, model_version, last_candle_time,
                   expected_return_pct, net_expected_return_pct, uncertainty_pct,
                   risk_reward_ratio, volatility_regime, score_type,
                   actual_price, error_mape, error_mae, error_rmse,
                   error_mape AS error_rate, direction_correct, evaluated, evaluated_at
            FROM predictions
            {where_clause}
            ORDER BY COALESCE(target_time, created_at) DESC
            LIMIT %s
            """,
            (coin.upper(), timeframe, limit),
        )
        return list(reversed(cursor.fetchall()))


def evaluated_count(timeframe: str, coin: str = "ETH") -> int:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COUNT(*)
            FROM predictions
            WHERE coin = %s
              AND timeframe = %s
              AND evaluated = TRUE
              AND actual_price IS NOT NULL
              AND (target_time AT TIME ZONE 'Asia/Jakarta')::date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date
            """,
            (coin.upper(), timeframe),
        )
        row = cursor.fetchone()
        return int(row[0]) if row else 0


def pending_predictions(timeframe: str, coin: str = "ETH", limit: int = 20) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(
            """
            SELECT id, coin, timeframe, predicted_price, current_price_at_prediction,
                   lower_bound, upper_bound, created_at, target_time
            FROM predictions
            WHERE coin = %s AND timeframe = %s AND evaluated = FALSE
            ORDER BY created_at ASC
            LIMIT %s
            """,
            (coin.upper(), timeframe, limit),
        )
        return cursor.fetchall()


def prices_between(start: datetime, end: datetime, coin: str = "ETH") -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute(
            """
            SELECT price, observed_at
            FROM prices
            WHERE coin = %s AND observed_at BETWEEN %s AND %s
            ORDER BY observed_at
            """,
            (coin.upper(), start, end),
        )
        return cursor.fetchall()


def mark_prediction_evaluated(
    prediction_id: int,
    actual_price: float,
    error_mape: float,
    error_mae: float,
    error_rmse: float,
    direction_correct: bool,
    evaluated_at: datetime,
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE predictions
            SET actual_price = %s,
                error_mape = %s,
                error_mae = %s,
                error_rmse = %s,
                direction_correct = %s,
                evaluated = TRUE,
                evaluated_at = %s
            WHERE id = %s
            """,
            (
                actual_price,
                error_mape,
                error_mae,
                error_rmse,
                direction_correct,
                evaluated_at,
                prediction_id,
            ),
        )


def insert_prediction_outcome(
    prediction_id: int | None,
    coin: str,
    timeframe: str,
    target_time: datetime | None,
    actual_price: float,
    absolute_error: float,
    percentage_error: float,
    direction_correct: bool,
    inside_interval: bool,
    evaluated_at: datetime,
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO prediction_outcomes (
                prediction_id, coin, timeframe, target_time, actual_price,
                absolute_error, percentage_error, direction_correct, inside_interval, evaluated_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                prediction_id,
                coin.upper(),
                timeframe,
                target_time,
                actual_price,
                absolute_error,
                percentage_error,
                direction_correct,
                inside_interval,
                evaluated_at,
            ),
        )


def upsert_accuracy(
    timeframe: str,
    updated_at: datetime,
    mape: float,
    mae: float,
    rmse: float,
    accuracy: float,
    samples: int,
    coin: str = "ETH",
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO accuracy
                (coin, timeframe, last_updated, current_mape, current_mae, current_rmse, current_accuracy, samples)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (coin, timeframe) DO UPDATE SET
                last_updated = EXCLUDED.last_updated,
                current_mape = EXCLUDED.current_mape,
                current_mae = EXCLUDED.current_mae,
                current_rmse = EXCLUDED.current_rmse,
                current_accuracy = EXCLUDED.current_accuracy,
                samples = EXCLUDED.samples
            """,
            (coin.upper(), timeframe, updated_at, mape, mae, rmse, accuracy, samples),
        )


def upsert_model_registry(
    coin: str,
    timeframe: str,
    model_name: str,
    model_version: str,
    status: str,
    beats_baseline: bool,
    wf_rmse: float,
    wf_mae: float,
    wf_smape: float,
    wf_dir_acc: float,
    interval_coverage: float,
    artifact_path: str | None = None,
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO model_registry (
                coin, timeframe, model_name, model_version, status, beats_baseline,
                wf_rmse, wf_mae, wf_smape, wf_dir_acc, interval_coverage, artifact_path
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (coin, timeframe, model_version) DO UPDATE SET
                model_name = EXCLUDED.model_name,
                status = EXCLUDED.status,
                beats_baseline = EXCLUDED.beats_baseline,
                wf_rmse = EXCLUDED.wf_rmse,
                wf_mae = EXCLUDED.wf_mae,
                wf_smape = EXCLUDED.wf_smape,
                wf_dir_acc = EXCLUDED.wf_dir_acc,
                interval_coverage = EXCLUDED.interval_coverage,
                artifact_path = EXCLUDED.artifact_path,
                created_at = NOW()
            """,
            (
                coin.upper(),
                timeframe,
                model_name,
                model_version,
                status,
                bool(beats_baseline),
                float(wf_rmse),
                float(wf_mae),
                float(wf_smape),
                float(wf_dir_acc),
                float(interval_coverage),
                artifact_path,
            ),
        )


def get_model_registry(coin: str | None = None) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        if coin:
            cursor.execute(
                """
                SELECT * FROM model_registry
                WHERE coin = %s
                ORDER BY timeframe ASC, created_at DESC
                """,
                (coin.upper(),),
            )
        else:
            cursor.execute("SELECT * FROM model_registry ORDER BY coin ASC, timeframe ASC")
        return cursor.fetchall()


def save_model_metrics_batch(coin: str, timeframe: str, metrics_list: list[dict[str, Any]]) -> None:
    if not metrics_list:
        return
    coin_code = coin.upper()
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "DELETE FROM model_metrics WHERE coin = %s AND timeframe = %s",
            (coin_code, timeframe),
        )
        rows = [
            (
                coin_code,
                timeframe,
                m["model_name"],
                m.get("model_version", "2.0.0"),
                bool(m.get("is_baseline", False)),
                float(m.get("wf_rmse", 0.0)),
                float(m.get("wf_mae", 0.0)),
                float(m.get("wf_mape", 0.0)),
                float(m.get("wf_smape", 0.0)),
                float(m.get("wf_dir_acc", 0.0)),
                float(m.get("prediction_bias", 0.0)),
                float(m.get("interval_coverage", 0.0)),
                int(m.get("folds", 1)),
            )
            for m in metrics_list
        ]
        execute_values(
            cursor,
            """
            INSERT INTO model_metrics (
                coin, timeframe, model_name, model_version, is_baseline,
                wf_rmse, wf_mae, wf_mape, wf_smape, wf_dir_acc,
                prediction_bias, interval_coverage, folds
            )
            VALUES %s
            """,
            rows,
        )


def has_model_metrics(timeframe: str, coin: str = "ETH") -> bool:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM model_metrics WHERE coin = %s AND timeframe = %s",
            (coin.upper(), timeframe),
        )
        row = cursor.fetchone()
        return int(row[0]) > 0 if row else False


def get_model_metrics(coin: str | None = None) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        if coin:
            cursor.execute(
                """
                SELECT * FROM model_metrics
                WHERE coin = %s
                ORDER BY timeframe ASC, wf_rmse ASC
                """,
                (coin.upper(),),
            )
        else:
            cursor.execute(
                "SELECT * FROM model_metrics ORDER BY coin ASC, timeframe ASC, wf_rmse ASC"
            )
        return cursor.fetchall()


def log_model_training(
    coin: str,
    timeframe: str,
    model_name: str,
    model_version: str,
    status: str,
    train_rows: int,
    folds: int,
    duration_sec: float,
    notes: str = "",
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO model_training_logs (
                coin, timeframe, model_name, model_version, status,
                train_rows, folds, duration_sec, notes
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                coin.upper(),
                timeframe,
                model_name,
                model_version,
                status,
                int(train_rows),
                int(folds),
                float(duration_sec),
                notes,
            ),
        )


def insert_drift_event(
    coin: str,
    drift_type: str,
    severity: str,
    psi_score: float,
    ks_stat: float,
    rolling_error_pct: float,
    details: dict[str, Any],
) -> None:
    with _connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO drift_events (
                coin, drift_type, severity, psi_score, ks_stat, rolling_error_pct, details
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                coin.upper(),
                drift_type,
                severity,
                float(psi_score),
                float(ks_stat),
                float(rolling_error_pct),
                json.dumps(details),
            ),
        )


def get_latest_drift_status(coin: str | None = None) -> list[dict[str, Any]]:
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        if coin:
            cursor.execute(
                """
                SELECT DISTINCT ON (coin, drift_type) *
                FROM drift_events
                WHERE coin = %s
                ORDER BY coin, drift_type, detected_at DESC
                """,
                (coin.upper(),),
            )
        else:
            cursor.execute(
                """
                SELECT DISTINCT ON (coin, drift_type) *
                FROM drift_events
                ORDER BY coin, drift_type, detected_at DESC
                """
            )
        return cursor.fetchall()


def check_db_health() -> bool:
    try:
        with _connect() as connection, connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            return cursor.fetchone()[0] == 1
    except Exception:
        return False


def evaluation_metrics_summary(coin: str = "ETH") -> dict[str, Any]:
    coin_code = coin.upper()
    summary: dict[str, Any] = {}
    with _connect() as connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
        for tf in ("1d", "3d", "7d", "30d"):
            cursor.execute(
                """
                SELECT predicted_price, actual_price, current_price_at_prediction,
                       lower_bound, upper_bound,
                       error_mape, error_mae, error_rmse, direction_correct, created_at
                FROM predictions
                WHERE coin = %s
                  AND timeframe = %s
                  AND evaluated = TRUE
                  AND actual_price IS NOT NULL
                  AND (target_time AT TIME ZONE 'Asia/Jakarta')::date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date
                ORDER BY COALESCE(target_time, created_at) DESC
                LIMIT 50
                """,
                (coin_code, tf),
            )
            rows = cursor.fetchall()
            if not rows:
                summary[tf] = {
                    "timeframe": tf,
                    "coin": coin_code,
                    "rmse": 0.0,
                    "mae": 0.0,
                    "mape": 0.0,
                    "direction_accuracy": 0.0,
                    "interval_coverage": 0.0,
                    "samples": 0,
                }
                continue

            n = len(rows)
            sq_errors = []
            abs_errors = []
            pct_errors = []
            dir_hits = 0
            interval_hits = 0
            interval_total = 0

            for r in rows:
                act = float(r["actual_price"])
                pred = float(r["predicted_price"])
                prev = float(r["current_price_at_prediction"] or act)
                diff = act - pred
                sq_errors.append(diff * diff)
                abs_errors.append(abs(diff))
                if act != 0:
                    pct_errors.append(abs(diff / act) * 100.0)
                if (act >= prev and pred >= prev) or (act < prev and pred < prev):
                    dir_hits += 1
                if r.get("lower_bound") is not None and r.get("upper_bound") is not None:
                    interval_total += 1
                    if float(r["lower_bound"]) <= act <= float(r["upper_bound"]):
                        interval_hits += 1

            rmse = math.sqrt(sum(sq_errors) / n) if n else 0.0
            mae = sum(abs_errors) / n if n else 0.0
            mape = sum(pct_errors) / len(pct_errors) if pct_errors else 0.0
            dir_acc = (dir_hits / n) * 100.0 if n else 0.0
            coverage = (interval_hits / interval_total) * 100.0 if interval_total else 0.0

            summary[tf] = {
                "timeframe": tf,
                "coin": coin_code,
                "rmse": round(rmse, 2),
                "mae": round(mae, 2),
                "mape": round(mape, 4),
                "direction_accuracy": round(dir_acc, 2),
                "interval_coverage": round(coverage, 2),
                "samples": n,
            }

    return summary
