COINS = {
    "BTC": "BTC/IDR",
    "ETH": "ETH/IDR",
    "SOL": "SOL/IDR",
    "SUI": "SUI/IDR",
}

DEFAULT_COIN = "BTC"
SYMBOL = COINS[DEFAULT_COIN]

MODEL_VERSION = "2.0.0"
RANDOM_SEED = 42

# Biaya transaksi Indodax (round-trip taker/maker + PPN/CFX) & estimasi slippage
TRANSACTION_FEE_PCT = 0.30
SLIPPAGE_PCT = 0.15
MIN_EXPECTED_RETURN_PCT = 0.50

# Kelima variabel wajib pada data harian (daily) agar prediksi dapat dilakukan
REQUIRED_DAILY_VARIABLES = ["open", "high", "low", "close", "volume"]

TIMEFRAMES = {
    "1d": {
        "label": "1 Hari (1d)",
        "candle": "1d",
        "limit": 500,
        "horizon_days": 1,
        "cycle_hours": 24,            # 24 x 1 jam (diperbarui setiap pukul 00:00 WIB)
        "duration_minutes": 1440,
        "min_daily_rows": 40,
        "model_name": "Multivariate LSTM (OHLCV Daily)",
        "schedule_desc": "Setiap 24 Jam (Reset 00:00 WIB)",
    },
    "3d": {
        "label": "3 Hari (3d)",
        "candle": "1d",
        "limit": 500,
        "horizon_days": 3,
        "cycle_hours": 72,            # 24 x 3 jam = 72 jam (diperbarui setiap 3 hari pukul 00:00 WIB)
        "duration_minutes": 4320,
        "min_daily_rows": 50,
        "model_name": "Hybrid LSTM + XGBoost (OOF Residual Stacking)",
        "schedule_desc": "Setiap 72 Jam / 24x3 Jam (Reset 00:00 WIB)",
    },
    "7d": {
        "label": "7 Hari (7d)",
        "candle": "1d",
        "limit": 730,
        "horizon_days": 7,
        "cycle_hours": 168,           # 24 x 7 jam = 168 jam (diperbarui setiap 7 hari pukul 00:00 WIB)
        "duration_minutes": 10080,
        "min_daily_rows": 60,
        "model_name": "Hybrid TCN + XGBoost (OOF Residual Stacking)",
        "schedule_desc": "Setiap 168 Jam / 24x7 Jam (Reset 00:00 WIB)",
    },
    "30d": {
        "label": "30 Hari (30d)",
        "candle": "1d",
        "limit": 1000,
        "horizon_days": 30,
        "cycle_hours": 720,           # 24 x 30 jam = 720 jam (diperbarui setiap 30 hari pukul 00:00 WIB)
        "duration_minutes": 43200,
        "min_daily_rows": 75,
        "model_name": "Hybrid TCN + XGBoost 30d (OOF Residual Stacking)",
        "schedule_desc": "Setiap 720 Jam / 24x30 Jam (Reset 00:00 WIB)",
    },
}
