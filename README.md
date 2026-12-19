<div align="center">

# 📈 CryptoTrade AI — Production Market Intelligence & Daily OHLCV Trend Predictor

[![Status](https://img.shields.io/badge/Status-Production%20Ready-0F6B50?style=for-the-badge)](https://github.com/Shdyt13/CryptoTrade-AI)
[![Version](https://img.shields.io/badge/Model%20Version-v2.0.0-C6A15B?style=for-the-badge)](https://github.com/Shdyt13/CryptoTrade-AI)
[![Assets](https://img.shields.io/badge/Assets-BTC%20%7C%20ETH%20%7C%20SOL%20%7C%20SUI-192231?style=for-the-badge)](https://github.com/Shdyt13/CryptoTrade-AI)
[![Horizons](https://img.shields.io/badge/Horizons-1d%20%7C%203d%20%7C%207d%20%7C%2030d-111827?style=for-the-badge)](https://github.com/Shdyt13/CryptoTrade-AI)
[![Stack](https://img.shields.io/badge/Stack-FastAPI%20%7C%20React%20%7C%20PostgreSQL%20%7C%20TensorFlow%20%7C%20XGBoost-0B0D10?style=for-the-badge)](https://github.com/Shdyt13/CryptoTrade-AI)

**Platform Market Intelligence & Prediksi Harga `Close` Harian Kripto Multi-Aset (`BTC/IDR`, `ETH/IDR`, `SOL/IDR`, `SUI/IDR`) berbasis Machine Learning & Deep Learning yang bebas *look-ahead data leakage*, dilengkapi *Walk-Forward Backtesting*, *Conformal Prediction Interval 80%*, *Drift Monitoring (PSI & KS Test)*, serta *Live Candlestick & AI Strategy Terminal* responsif untuk Desktop & Mobile.**

[Repository GitHub](https://github.com/Shdyt13/CryptoTrade-AI) • [Arsitektur](#-arsitektur-sistem) • [Keunggulan](#-keunggulan-sistem) • [Kelemahan & Batasan](#-kelemahan--batasan-sistem) • [Cara Menjalankan](#-cara-menjalankan-docker-compose)

</div>

---

## 📑 Daftar Isi

1. [Ringkasan Sistem & Aset yang Didukung](#-ringkasan-sistem--aset-yang-didukung)
2. [Arsitektur Sistem](#-arsitektur-sistem)
3. [Fitur Utama (Backend PRD v1.0 & Frontend Pro Terminal)](#-fitur-utama)
4. [Model Prediksi & Jadwal Siklus 00:00 WIB](#-model-prediksi--jadwal-siklus-0000-wib)
5. [Keunggulan Sistem](#-keunggulan-sistem)
6. [Kelemahan & Batasan Sistem](#-kelemahan--batasan-sistem)
7. [Referensi REST API & WebSocket](#-referensi-rest-api--websocket)
8. [Struktur Direktori](#-struktur-direktori)
9. [Cara Menjalankan (Docker Compose)](#-cara-menjalankan-docker-compose)
10. [Pengujian (Unit Tests)](#-pengujian-unit-tests)
11. [Disclaimer](#-disclaimer)
12. [Dokumentasi Perubahan & Upgrade](dokumentasi/RIWAYAT_PERUBAHAN_DAN_UPGRADE.md)
13. [Catatan Diagnosa Feed Forex](dokumentasi/DIAGNOSA_FEED_FOREX.md)

---

## 🪙 Ringkasan Sistem & Aset yang Didukung

**CryptoTrade AI** memisahkan secara tegas **aliran data real-time** (untuk pemantauan harga spot dan pergerakan *live candle* di dashboard) dengan **aliran data candle harian yang telah ditutup (*Point-in-Time Closed Candles*)** untuk pelatihan model, validasi, dan peramalan. Prinsip utama sistem ini adalah **akurasi historis tidak boleh berasal dari informasi masa depan (*zero look-ahead bias*)**.

| Simbol | Aset Kripto | Pair Spot Indodax | Real-Time Ticker | Daily Closed OHLCV | 4 Horizon AI (`1d/3d/7d/30d`) | Drift & Benchmark |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **BTC** | Bitcoin | `BTC/IDR` | ✅ | ✅ | ✅ | ✅ |
| **ETH** | Ethereum | `ETH/IDR` | ✅ | ✅ | ✅ | ✅ |
| **SOL** | Solana | `SOL/IDR` | ✅ | ✅ | ✅ | ✅ |
| **SUI** | Sui Network | `SUI/IDR` | ✅ | ✅ | ✅ | ✅ |

---

## 🏗️ Arsitektur Sistem

```mermaid
flowchart LR
    IDX["Indodax Exchange API<br/>(Spot Ticker & Daily OHLCV)"] --> ING["Data Ingestion<br/>(ccxt + Retry)"]
    ING -->|"Real-Time 5s Stream"| RT["Live Price & WS Broadcast"]
    ING -->|"Closed Candle Stream"| VAL["Point-in-Time Validator<br/>(OHLC Invariants & Gap Guard)"]
    VAL --> FE["Causal Feature Pipeline<br/>(Zero .bfill() Leakage)"]
    FE --> WF["Walk-Forward & OOF Stacking<br/>(LSTM, Hybrid LSTM+XGB, TCN+XGB)"]
    WF --> DEC["Risk-Aware Decision Engine<br/>(Conformal 80% Bound, Fee 0.45%, R/R)"]
    WF --> MON["Drift & Outcome Monitor<br/>(PSI, KS Test, Rolling MAPE)"]
    RT --> DB[("PostgreSQL 15")]
    DEC --> DB
    MON --> DB
    DB --> API["FastAPI REST & WebSocket<br/>(:8000)"]
    API --> UI["React + Vite + Nginx<br/>(Desktop Sidebar & Mobile Bottom Nav)"]
```

---

## ✨ Fitur Utama

### 1. Backend & Machine Learning Pipeline (PRD v1.0)
- **🛡️ Point-in-Time Data Validation (`backend1.1/data_validation/validator.py`)**
  - Memastikan setiap candle historis berstatus `is_closed = true` dan `available_at <= prediction_time`.
  - Memeriksa invarian harga OHLC (`high >= max(open, close)`, `low <= min(open, close)`), volume non-negatif, duplikasi timestamp, missing candle, serta deteksi outlier.
- **⚙️ Strictly Causal Feature Engineering (`backend1.1/features/feature_pipeline.py`)**
  - Menghitung fitur harga (`log_return`, `hl_range`, `oc_diff`), indikator teknikal (`SMA 7/14/30`, `EMA 7/14/21`, `RSI 14`, `MACD`, `Bollinger Width`, `ATR`, `OBV`), volatilitas historis, rasio volume, dan *market regime* (`UPTREND/DOWNTREND/SIDEWAYS`, `LOW/MEDIUM/HIGH volatility`) tanpa *backward filling* (`.bfill()`).
- **🧠 Leakage-Free Walk-Forward & Out-of-Fold Residual Stacking (`backend1.1/evaluation/walk_forward.py`)**
  - Pemisahan kronologis (*expanding-window*) dengan *embargo >= horizon* dan scaler yang **selalu di-fit hanya pada data latih per fold**.
  - Model hybrid melatih meta-learner **XGBoost** menggunakan residual **Out-of-Fold (OOF)** murni untuk mencegah *overfitting in-sample*.
  - Setiap horizon dibandingkan otomatis terhadap **5 model pembanding**: *Naive Forecast*, *Moving Average (MA-7)*, *Random Forest*, *SVR*, dan *XGBoost Standalone*, lalu disimpan ke tabel `model_metrics` & `model_registry`.
- **🎯 Conformal 80% Uncertainty & Risk-Aware Decision Engine (`backend1.1/decision/signal_engine.py`)**
  - Setiap prediksi dilengkapi rentang ketidakpastian **Lower Bound & Upper Bound (80% Conformal Interval)**.
  - Skor **BUY / HOLD / SELL** menggunakan label **`Signal Strength`** yang memperhitungkan *cost hurdle* biaya transaksi (**0.30%**) + *slippage* (**0.15%**) = **0.45%**, peredam ketidakpastian, **Net Expected Return**, **Risk/Reward Ratio**, serta level **Auto Buy**, **Auto Sell (TP)**, dan **Stop Loss**.
- **🛰️ Data & Concept Drift Monitoring (`backend1.1/monitoring/drift_monitor.py`)**
  - Memantau pergeseran distribusi fitur (*Data Drift*) menggunakan **Population Stability Index (PSI)** & **Kolmogorov-Smirnov (KS) Test**, serta memantau **Concept Drift** berbasis *rolling MAPE* dan *interval coverage*.

### 2. Frontend Pro Trading Terminal & Responsive UX
- **📊 Live Candlestick & AI Strategy Terminal (`frontend_v1.1/src/components/CandlestickChart.jsx`)**
  - Menampilkan candle historis tertutup disambung langsung oleh **LIVE Candle** yang bergerak real-time setiap tick Indodax tanpa *flicker*, plus **Target Projection Candle** berwarna *Antique Gold*.
  - Dilengkapi **Volume Histogram**, overlay **EMA 7 & EMA 20**, **Shaded 80% Uncertainty Zone**, **Interactive Crosshair + Live OHLCV HUD**, kontrol rentang waktu (`20H / 35H / 60H`), dan **5 label harga strategi di kolom sumbu kanan** (`SELL`, `AI`, `LIVE`, `BUY`, `SL`) tanpa menutupi ujung grafik.
- **📱 Responsive Multi-Device + Mobile Bottom Navigation (`BottomNav.jsx`)**
  - **Desktop (`lg+`)**: Sidebar tetap di kiri dengan navigasi section (*scroll-spy*), pemilih 4 aset (`BTC`, `ETH`, `SOL`, `SUI`), dan ringkasan algoritma.
  - **Mobile & Tablet (`< lg`)**: Fixed top bar ringkas + **Bottom Navigation Bar** 5-tombol (*Prediksi, Grafik, Analitik, Intelijen,* dan **Tombol Ganti Token** dengan *floating token drawer*) agar pengguna dapat berpindah menu maupun mengganti token langsung dari bawah layar tanpa perlu scroll ke atas.
  - **Mobile Card View**: Tabel evaluasi kesalahan prediksi dan tabel Walk-Forward Benchmark otomatis berubah menjadi tampilan kartu yang rapi pada layar ponsel (`< 768px`).
- **🎨 Desain Dark-Gold-Emerald Luxury Palette**
  - Menggunakan palet terstandarisasi: Midnight Black (`#0B0D10`), Deep Navy (`#111827`), Dark Slate (`#192231`), Antique Gold (`#C6A15B`), Emerald Green (`#0F6B50`), Ivory White (`#F1EEE7`), Muted Silver (`#9299A5`), dan Dark Bronze (`#393329`), lengkap dengan logo vektor HD untuk CryptoTrade AI, BTC, ETH, SOL, dan SUI.

---

## 🧠 Model Prediksi & Jadwal Siklus `00:00 WIB`

Prediksi tidak dijalankan ulang setiap detik agar sinyal trading stabil dan konsisten. Saat container `worker` baru dinyalakan, sistem menghasilkan prediksi aktif yang **dikunci (*locked*) hingga jadwal reset pukul `00:00 WIB`** sesuai siklus masing-masing horizon:

| Horizon | Siklus Reset | Arsitektur Model | Target Output |
| :--- | :--- | :--- | :--- |
| **1 Hari (`1d`)** | Setiap **24 Jam** (`00:00 WIB`) | **Multivariate LSTM** (2×50 units, Dropout 0.2, Huber Loss) | Close `+1` Hari + 80% Bound |
| **3 Hari (`3d`)** | Setiap **72 Jam** (`24×3 Jam`, `00:00 WIB`) | **Hybrid LSTM + XGBoost** (*OOF Residual Stacking*) | Close `+3` Hari + 80% Bound |
| **7 Hari (`7d`)** | Setiap **168 Jam** (`24×7 Jam`, `00:00 WIB`) | **Hybrid TCN + XGBoost** (*Dilated Conv1D + OOF Stacking*) | Close `+7` Hari + 80% Bound |
| **30 Hari (`30d`)** | Setiap **720 Jam** (`24×30 Jam`, `00:00 WIB`) | **Hybrid TCN + XGBoost 30d** (*OOF Residual Stacking*) | Close `+30` Hari + 80% Bound |

---

## 💪 Keunggulan Sistem

1. **Bebas Look-Ahead Data Leakage (Point-in-Time Rigor)**
   - Validasi ketat memisahkan *running candle* dari *closed candle*, fitur teknikal murni kausal tanpa `.bfill()`, scaler di-fit terpisah per fold latih, dan residual XGBoost dilatih murni secara *Out-of-Fold (OOF)*.
2. **Transparansi Evaluasi Berbasis Walk-Forward & Baseline**
   - Sistem tidak menyembunyikan performa model di balik metrik *in-sample*. Setiap model diuji secara kronologis dan dibandingkan langsung dengan *Naive Forecast* dan *MA-7* di dashboard.
3. **Sadari Risiko & Biaya Transaksi (Risk-Aware Decision Support)**
   - Menyertakan interval ketidakpastian 80% (*conformal interval*), potongan biaya transaksi & *slippage* (`0.45%`), rasio *Risk/Reward*, serta pemantauan *Data/Concept Drift* (PSI & KS Test) untuk memperingatkan pengguna saat rezim pasar berubah drastis.
4. **Arsitektur Multi-Aset yang Sangat Modular**
   - Penambahan koin baru (seperti `BTC`, `ETH`, `SOL`, `SUI`) terpusat pada `COINS` di `backend1.1/config.py`, sehingga seluruh pipeline ingesti, pelatihan 4 horizon, evaluasi, dan drift monitoring aktif otomatis.
5. **Pengalaman Pengguna Kelas Terminal Trading di Semua Perangkat**
   - Grafik candlestick bergerak real-time dengan strategi terintegrasi, dikombinasikan dengan *Bottom Navigation* dan *floating token switcher* di mobile yang membuat navigasi satu tangan sangat cepat.
6. **Siap Operasional dengan Docker Compose**
   - Pemisahan beban kerja antara container `api` (HTTP/WS cepat), `worker` (pelatihan TensorFlow/XGBoost & scheduler), `postgres` (persistensi data & riwayat prediksi), dan `frontend` (Nginx static production build) disertai `healthcheck` dan `restart: unless-stopped`.

---

## ⚠️ Kelemahan & Batasan Sistem

Dokumentasi ini juga mencatat secara jujur keterbatasan sistem saat ini sebagai bahan evaluasi dan pengembangan lanjutan:

1. **Hanya Mengandalkan Data Harga & Volume Harian (Technical-Only)**
   - Model hanya menggunakan data OHLCV harian dari pasar spot Indodax dan **belum memasukkan data eksternal** seperti berita makroekonomi (FOMC/CPI), sentimen media sosial, *funding rate* derivatif, *order book depth*, maupun metrik *on-chain*. Peristiwa *black swan* atau berita mendadak tidak dapat diprediksi oleh model teknikal semata.
2. **Ketergantungan pada Satu Sumber Exchange (Indodax)**
   - Harga dan volume diambil dari satu bursa (`Indodax` pair IDR), sehingga perubahan kurs USD/IDR dan perbedaan likuiditas lokal dapat memengaruhi lebar *spread* atau anomali harga dibandingkan bursa global (seperti Binance/Coinbase).
3. **Tantangan Mengungguli *Naive Baseline* pada Horizon Pendek**
   - Pada pasar kripto yang sangat *noisy* dan mendekati *random walk*, *Naive Forecast* (harga kemarin) sering kali memiliki RMSE jangka pendek (`1d`) yang sangat kompetitif; model ML/Deep Learning lebih kuat pada penangkapan arah tren (*directional accuracy*) dan struktur volatilitas dibanding menebak angka eksak harian.
4. **Waktu Pelatihan Awal di CPU Relatif Lama**
   - Karena pelatihan walk-forward (3 fold × 4 horizon × 4 koin = 48 sesi pelatihan neural network & XGBoost) berjalan di CPU container `worker`, proses *cold-start* saat database kosong membutuhkan waktu beberapa menit hingga seluruh 4 koin dan 4 horizon terisi penuh.
5. **Granularitas Prediksi Harian (Bukan Scalping / Intraday Menitan)**
   - Model dirancang untuk analisis *swing/daily* (`1d`, `3d`, `7d`, `30d`) dengan reset `00:00 WIB`, bukan untuk perdagangan frekuensi tinggi (*scalping* 1m/5m/15m).
6. **Bukan Bot Eksekusi Otomatis (Decision Support Only)**
   - Sistem **tidak terhubung** ke API *private trading* / *wallet* pengguna dan tidak mengeksekusi order beli/jual secara otomatis. Seluruh keputusan transaksi sepenuhnya berada di tangan pengguna.

---

## 🔌 Referensi REST API & WebSocket

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Status kesehatan API, koneksi PostgreSQL, versi model (`2.0.0`), daftar koin & horizon aktif. |
| `GET` | `/api/market/{symbol}` | Harga real-time spot Indodax, *market regime*, dan status validasi OHLCV Point-in-Time. |
| `GET` | `/api/candles/{symbol}?limit=35` | Daftar candlestick harian tertutup (*closed daily OHLCV*) tervalidasi. |
| `GET` | `/api/predictions/coin/{symbol}` | Prediksi aktif 4 horizon (`1d`, `3d`, `7d`, `30d`) lengkap dengan interval 80%, Auto Buy/Sell, & jadwal reset. |
| `GET` | `/api/predictions/history?coin={symbol}&timeframe={tf}` | Riwayat prediksi historis beserta hasil evaluasi aktual & selisih error. |
| `GET` | `/api/models/performance?coin={symbol}` | Hasil *Walk-Forward Backtesting* (ML vs Baseline), *Model Registry*, dan metrik evaluasi live. |
| `GET` | `/api/monitoring/drift?coin={symbol}` | Laporan *Data Drift* (PSI & KS Test), *Concept Drift*, *Market Regime*, dan rekomendasi *retraining*. |
| `WS` | `/ws` / `/ws/market/{symbol}` | Stream WebSocket pembaruan harga pasar real-time. |

---

## 📁 Struktur Direktori

```text
ethereum-trend-predictor/
├── backend1.1/
│   ├── api.py                        # FastAPI REST & WebSocket Server
│   ├── bootstrap.py                  # Inisialisasi awal data & prediksi saat startup
│   ├── config.py                     # Konfigurasi COINS (BTC, ETH, SOL, SUI), TIMEFRAMES, biaya & seed
│   ├── database.py                   # Skema & CRUD PostgreSQL (candles, predictions, metrics, registry, drift)
│   ├── data_validation/validator.py  # Validasi Point-in-Time closed candle & invarian OHLC
│   ├── features/feature_pipeline.py  # Strictly causal feature engineering & market regime
│   ├── ingestion/fetcher.py          # Ingesti real-time & daily OHLCV Indodax (ccxt + retry)
│   ├── predictors/                   # lstm_1d.py, hybrid_3d.py, hybrid_tcn_7d.py, hybrid_30d.py
│   ├── decision/signal_engine.py     # Signal Strength, cost hurdle 0.45%, Auto Buy/Sell & Stop Loss
│   ├── evaluation/                   # metrics.py, walk_forward.py, evaluator.py
│   ├── monitoring/drift_monitor.py   # Data Drift (PSI & KS Test) & Concept Drift
│   ├── scheduler/main_runner.py      # Worker daemon (ticker 5s, reset 00:00 WIB, evaluator & drift)
│   └── tests/test_prd_pipeline.py    # Unit test validasi anti-leakage, embargo, conformal & drift
├── frontend_v1.1/
│   ├── index.html                    # Viewport-fit, theme-color & favicon HD
│   └── src/
│       ├── App.jsx                   # Layout utama responsif, fixed mobile top bar & scroll-spy
│       ├── components/
│       │   ├── Sidebar.jsx           # Navigasi desktop & pemilih 4 koin
│       │   ├── BottomNav.jsx         # Bottom navigation mobile + floating token drawer
│       │   ├── PriceTicker.jsx       # Ticker real-time 5s + jam WIB live
│       │   ├── PredictionCard.jsx    # Kartu prediksi 4 horizon + interval 80% + signal strength
│       │   ├── CandlestickChart.jsx  # Live Candlestick & AI Strategy Terminal (TradingView-style)
│       │   ├── Analytics.jsx         # Grafik Aktual vs Prediksi & tabel/kartu selisih error
│       │   ├── MarketIntelligencePanel.jsx # Walk-Forward Benchmark, Risk Analysis & Drift Monitor
│       │   └── CoinIcons.jsx         # Logo HD CryptoTrade AI, BTC, ETH, SOL, & SUI
│       └── hooks/useRealtimeData.js  # WebSocket & REST hooks
└── docker-compose.yml                # Orkestrasi production (postgres, api, worker, frontend)
```

---

## 🚀 Cara Menjalankan (Docker Compose)

Pastikan **Docker Desktop** sudah berjalan, lalu jalankan perintah berikut di root direktori proyek:

```powershell
# 1. Build frontend production bundle (opsional jika ada perubahan UI)
npm --prefix frontend_v1.1 install
npm --prefix frontend_v1.1 run build

# 2. Jalankan seluruh layanan (PostgreSQL, FastAPI API, ML Worker, Nginx Frontend)
docker compose up -d --build
```

Setelah container berjalan:
- **Dashboard Web UI:** `http://localhost` (atau `http://127.0.0.1`)
- **Backend Health Check:** `http://localhost:8000/api/health`
- **Dokumentasi API (Swagger UI):** `http://localhost:8000/docs`

> **Catatan:** Pada saat dijalankan pertama kali, container `worker` akan mengambil data historis Indodax dan melatih model walk-forward untuk `BTC`, `ETH`, `SOL`, dan `SUI` secara berurutan di latar belakang. Pantau progresnya dengan:
> ```powershell
> docker compose logs -f worker
> ```

---

## 🧪 Pengujian (Unit Tests)

Untuk memverifikasi integritas validasi *Point-in-Time*, *causal feature pipeline* (nol kebocoran data masa depan), *walk-forward embargo*, *conformal interval & cost hurdle*, serta *PSI/KS drift detector*, jalankan suite unit test di dalam container `api`:

```powershell
docker compose exec -T api python /app/tests/test_prd_pipeline.py -v
```

---

## ⚠️ Disclaimer

**CryptoTrade AI** dikembangkan sebagai platform **riset, analitik, dan pendukung keputusan (*decision-support system*)**, bukan sebagai nasihat keuangan atau jaminan keuntungan. Pasar aset kripto memiliki volatilitas sangat tinggi; seluruh risiko dan keputusan investasi sepenuhnya menjadi tanggung jawab pengguna.

---

<div align="center">
  <sub>Dikembangkan oleh <b>Sapar Hidayat</b> • CryptoTrade AI v2.0.0</sub>
</div>
