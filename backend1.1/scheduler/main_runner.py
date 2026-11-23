import os
import sys
import time
import traceback
from datetime import datetime
import schedule

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from bootstrap import ensure_initial_data
from config import COINS
from database import init_db
from ingestion import fetcher
from ingestion.fetcher import WIB_TZ

_last_checked_wib_date = None


def run_safely(job_func, job_name: str):
    """Wrapper agar jika satu job error, scheduler TIDAK mati."""
    now_wib = datetime.now(WIB_TZ).strftime("%Y-%m-%d %H:%M:%S WIB")
    print(f"\n⏳ [{now_wib}] Starting Job: {job_name}")
    try:
        job_func()
        print(f"✅ [{now_wib}] Finished Job: {job_name}")
    except Exception as e:
        print(f"❌ ERROR in {job_name}: {e}")
        traceback.print_exc()


def job_update_live_ticker():
    """
    Memperbarui harga ticker pasar spot (PriceTicker) setiap 10 detik
    TANPA mengubah prediksi maupun strategi Auto Buy / Auto Sell yang sedang aktif.
    """
    for coin_code in COINS.keys():
        price_data = fetcher.get_indodax_price(coin_code)
        if price_data:
            fetcher.save_to_database(price_data, coin=coin_code)


def job_midnight_wib_check():
    """
    Memeriksa apakah waktu sudah melewati pergantian hari pukul 00:00 WIB (Asia/Jakarta).
    Tepat saat masuk pukul 00:00 WIB:
    - Evaluasi prediksi yang horizonnya selesai & deteksi Drift.
    - Reset & prediksi ulang untuk horizon yang siklusnya sudah mencapai tanggal target
      (1d = 24 jam, 3d = 72 jam, 7d = 168 jam, 30d = 720 jam).
    """
    global _last_checked_wib_date
    today_wib = datetime.now(WIB_TZ).date()
    if _last_checked_wib_date != today_wib:
        print(
            f"\n🕛 [00:00 WIB Rollover -> {today_wib}] Menjalankan evaluasi, drift check & pembaruan siklus prediksi..."
        )
        run_safely(
            lambda: ensure_initial_data(is_startup=False),
            f"Midnight 00:00 WIB Cycle Update ({today_wib})",
        )
        _last_checked_wib_date = today_wib


def run_scheduler():
    global _last_checked_wib_date
    init_db()
    today_wib = datetime.now(WIB_TZ).date()
    print(
        "🚀 CryptoTrade AI Scheduler STARTED (PRD v1.0 Production Pipeline)\n"
        "   • Siklus 1 Hari (1d - Multivariate LSTM): Setiap 24 Jam (Reset pukul 00:00 WIB)\n"
        "   • Siklus 3 Hari (3d - Hybrid LSTM+XGBoost OOF): Setiap 72 Jam / 24x3 Jam (Reset pukul 00:00 WIB)\n"
        "   • Siklus 7 Hari (7d - Hybrid TCN+XGBoost OOF): Setiap 168 Jam / 24x7 Jam (Reset pukul 00:00 WIB)\n"
        "   • Siklus 30 Hari (30d - Hybrid TCN+XGBoost OOF): Setiap 720 Jam / 24x30 Jam (Reset pukul 00:00 WIB)\n"
    )

    run_safely(
        lambda: ensure_initial_data(is_startup=True),
        f"Backend Startup Prediction & Cycle Sync ({today_wib})",
    )
    _last_checked_wib_date = today_wib

    schedule.every(10).seconds.do(job_update_live_ticker)
    schedule.every(30).seconds.do(job_midnight_wib_check)

    try:
        while True:
            schedule.run_pending()
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n🛑 System Stopped by User.")


if __name__ == "__main__":
    run_scheduler()
