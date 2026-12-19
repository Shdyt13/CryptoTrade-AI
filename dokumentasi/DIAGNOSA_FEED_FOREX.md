# Catatan Diagnosa Feed Forex

**Tanggal:** 29 November 2026  
**Status:** ✅ **TERATASI** — Feed Forex live untuk seluruh strategi (`scalping`, `day_trading`, `swing_trading`), 6 instrumen (`EUR/USD`, `GBP/USD`, `USD/JPY`, `XAU/USD`, `AUD/USD`, `USD/CAD`), serta konversi valuasi `USD/IDR` kini aktif dan merespons `200 OK`.

## Ringkasan Akar Masalah yang Ditemukan

Dari pengujian langsung pada Windows host, container `api`, dan container `dukascopy-bridge`, ditemukan **dua penyebab terpisah** dari error `503 Service Unavailable / ETIMEDOUT`:

1. **Bug Happy Eyeballs IPv6 Node.js (`undici`) di dalam Docker Desktop Windows**
   - Container `api` (Python `requests`) berhasil mengakses `https://example.com` dengan HTTP `200`, sedangkan Node.js `fetch()` di dalam `dukascopy-bridge` gagal `ETIMEDOUT` karena default `autoSelectFamily: true` mencoba jalur IPv6 yang tidak ter-route pada bridge Docker Windows.
   - Setelah menonaktifkan *auto-select family* dan memprioritaskan IPv4 (`NODE_OPTIONS="--no-network-family-autoselection --dns-result-order=ipv4first"` serta `dns.setDefaultResultOrder('ipv4first')` + `net.setDefaultAutoSelectFamily(false)` di `forex-dukascopy-bridge/server.cjs`), koneksi HTTPS keluar container `dukascopy-bridge` ke `https://example.com` kembali berhasil (`HTTP 200`).
2. **Pembajakan DNS ISP (`36.86.63.185`) pada `datafeed.dukascopy.com` & Belum Adanya Fallback Tanpa API Key**
   - Resolusi DNS di dalam container untuk `datafeed.dukascopy.com` mengembalikan IP `36.86.63.185` (IP blokir/DNS hijack ISP lokal), sehingga koneksi ke server Dukascopy tetap gagal meskipun akses HTTPS umum di container sudah normal.
   - Selain itu, provider alternatif lain (`FOREX_MT5_BRIDGE_URL`, `FOREX_TRADING_DATA_URL`, `TWELVE_DATA_API_KEY`) belum dikonfigurasi dan rute `day_trading` belum memiliki fallback ke provider publik.

## Perbaikan yang Diterapkan

1. **Perbaikan Jaringan Node.js pada [server.cjs](../forex-dukascopy-bridge/server.cjs) & [docker-compose.yml](../docker-compose.yml)**
   - Menambahkan `dns.setDefaultResultOrder('ipv4first')`, `net.setDefaultAutoSelectFamily(false)`, dan `NODE_OPTIONS: "--no-network-family-autoselection --dns-result-order=ipv4first"` pada service `dukascopy-bridge`.
2. **Penambahan Fallback Provider Live `yahoo_finance` pada [market_data_engine.py](../backend1.1/forex/market_data_engine.py)**
   - Menambahkan adapter real-time **Yahoo Finance Chart API** (tanpa API key, tidak terblokir DNS ISP) untuk seluruh 6 instrumen Forex (`EUR/USD`, `GBP/USD`, `USD/JPY`, `XAU/USD`, `AUD/USD`, `USD/CAD`) beserta `USD/IDR` untuk valuasi IDR otomatis.
   - Mendukung seluruh interval (`1m`, `5m`, `15m`, `1h`, `4h` dengan resampling UTC 4 jam dari `60m`, dan `1d`) sebagai fallback terakhir setelah MT5 / Trading Data / Twelve Data / Dukascopy, dikendalikan oleh variabel `FOREX_YAHOO_FINANCE_ENABLED=true` (aktif di `docker-compose.yml`, cache default 15 detik).
   - Memperpendek timeout permintaan internal ke `dukascopy-bridge` (maksimal `5.0s`) agar perpindahan ke fallback berlangsung cepat.
   - Menambahkan status `yahoo_finance` pada `providers_ready` di [api.py](../backend1.1/api.py).

## Hasil Verifikasi Akhir

- **Unit Test Forex ([test_forex_market_data.py](../backend1.1/tests/test_forex_market_data.py)):** **9 tes lulus** (`0.002s`), mencakup seluruh 8 tes lama + 1 tes baru fallback `yahoo_finance` & resampling `4h`.
- **Unit Test Crypto ([test_prd_pipeline.py](../backend1.1/tests/test_prd_pipeline.py)):** **5 tes lulus** (`0.692s`).
- **Live Endpoint Verification (`200 OK`):**
  - `GET /api/forex/candles/EURUSD?strategy=scalping&timeframe=5m&limit=5` → `200 OK`, provider `yahoo_finance`, `5` bars.
  - `GET /api/forex/candles/GBPUSD?strategy=day_trading&timeframe=15m&limit=5` → `200 OK`, provider `yahoo_finance`, `5` bars.
  - `GET /api/forex/candles/XAUUSD?strategy=swing_trading&timeframe=4h&limit=5` → `200 OK`, provider `yahoo_finance`, `5` bars.
  - `GET /api/forex/market/EURUSD?strategy=scalping&timeframe=5m` → `200 OK`, `native_price: 1.09385`, `200` bars.
  - `GET /api/forex/market/XAUUSD?strategy=swing_trading&timeframe=4h` → `200 OK`, `native_price: 3668.5`, `200` bars.

## Catatan Lanjutan

- Dashboard Forex kini sudah dapat menampilkan grafik candlestick live, harga native, dan valuasi indikatif IDR pada seluruh strategi.
- Sesuai [RIWAYAT_PERUBAHAN_DAN_UPGRADE.md](./RIWAYAT_PERUBAHAN_DAN_UPGRADE.md), sinyal BUY/SELL/HOLD dan model prediksi Forex masih berstatus `not_configured` hingga pipeline training & walk-forward khusus Forex diimplementasikan.
- Jika di masa mendatang Anda mengisi `TWELVE_DATA_API_KEY`, `FOREX_MT5_BRIDGE_URL`, atau `FOREX_TRADING_DATA_URL` di `.env`, Market Data Engine akan memprioritaskan provider tersebut lebih dulu sebelum jatuh ke fallback `yahoo_finance`.

