from datetime import datetime
import os
import sys
import threading

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from config import COINS, REQUIRED_DAILY_VARIABLES
from database import is_evaluation_history_due, is_prediction_cycle_due
from evaluation.evaluator import evaluate_all
from ingestion.fetcher import (
    WIB_TZ,
    fetch_daily_ohlcv_validated,
    ingest_all_coins,
)
from predictors.hybrid_3d import train_and_predict as run_hybrid_3d
from predictors.hybrid_tcn_7d import train_and_predict as run_hybrid_tcn_7d
from predictors.lstm_1d import train_and_predict as run_lstm_1d

_bootstrap_lock = threading.Lock()


def ensure_initial_data(is_startup: bool = False):
    """
    Menjalankan pemeriksaan siklus prediksi berbasis pukul 00:00 WIB:
    - Setiap prediksi aktif memiliki tanggal Start Prediksi (start_date) dan Target Prediksi (target_date = start_date + horizon).
    - Selama tanggal hari ini (today_wib) masih < target_date, prediksi aktif tersebut DIKUNCI
      (tidak digeser dan tidak diprediksi ulang meskipun backend di-restart atau dibuka keesokan harinya).
    - Begitu tanggal hari ini mencapai atau melewati target_date (today_wib >= target_date, baik tepat pukul 00:00 WIB
      maupun saat backend baru dihidupkan setelah melewati batas reset), sistem otomatis mengevaluasi
      prediksi sebelumnya dan memulai siklus prediksi baru dengan Start Prediksi = hari ini.
    """
    if not _bootstrap_lock.acquire(blocking=False):
        return
    try:
        today_wib_str = datetime.now(WIB_TZ).date().isoformat()
        ingest_all_coins()
        evaluate_all()

        for coin in COINS.keys():
            daily_df, validation = fetch_daily_ohlcv_validated(
                coin, limit=365, min_rows=20, only_closed=True
            )
            if not validation["valid"] or daily_df is None or daily_df.empty:
                print(
                    f"⛔ [Bootstrap {coin}] Prediksi belum dapat dilakukan karena variabel daily "
                    f"{REQUIRED_DAILY_VARIABLES} belum lengkap: {validation['reason']}"
                )
                continue

            last_closed_str = str(daily_df["wib_date"].iloc[-1])

            # 1. Horizon 1 Hari (Siklus 24 jam)
            due_1d = is_prediction_cycle_due("1d", coin, today_wib_str)
            eval_due_1d = is_evaluation_history_due("1d", coin, last_closed_str)
            if due_1d or eval_due_1d:
                run_lstm_1d(coin, update_active=due_1d)

            # 2. Horizon 3 Hari (Siklus 72 jam / 24x3 jam)
            due_3d = is_prediction_cycle_due("3d", coin, today_wib_str)
            eval_due_3d = is_evaluation_history_due("3d", coin, last_closed_str)
            if due_3d or eval_due_3d:
                run_hybrid_3d(coin, update_active=due_3d)

            # 3. Horizon 7 Hari (Siklus 168 jam / 24x7 jam)
            due_7d = is_prediction_cycle_due("7d", coin, today_wib_str)
            eval_due_7d = is_evaluation_history_due("7d", coin, last_closed_str)
            if due_7d or eval_due_7d:
                run_hybrid_tcn_7d(coin, update_active=due_7d)
    except Exception as e:
        print(f"⚠️ Bootstrap/Cycle check warning: {e}")
    finally:
        _bootstrap_lock.release()


def start_background_bootstrap(is_startup: bool = False):
    thread = threading.Thread(
        target=ensure_initial_data, kwargs={"is_startup": is_startup}, daemon=True
    )
    thread.start()
