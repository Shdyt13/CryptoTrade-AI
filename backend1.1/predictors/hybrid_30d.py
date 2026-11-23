import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import COINS, DEFAULT_COIN
from predictors.hybrid_tcn_7d import run_hybrid_tcn_horizon

MODEL_NAME_30D = "Hybrid TCN + XGBoost 30d (OOF Residual Stacking)"


def train_and_predict(coin: str = DEFAULT_COIN, update_active: bool = True):
    return run_hybrid_tcn_horizon(
        coin=coin,
        horizon=30,
        timeframe="30d",
        model_name=MODEL_NAME_30D,
        update_active=update_active,
    )


def train_and_predict_all():
    for coin_code in COINS.keys():
        train_and_predict(coin_code)


if __name__ == "__main__":
    train_and_predict_all()
