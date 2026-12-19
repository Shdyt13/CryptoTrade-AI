# Riwayat Perubahan dan Upgrade Sistem

**Tanggal dokumentasi:** 29 November 2026  
**Status:** Fondasi data dan antarmuka Forex sudah ditambahkan; prediksi Forex belum aktif.

Dokumen ini mencatat perubahan Forex dan perbaikan terkait yang dikerjakan pada sesi ini. Perubahan lain yang sudah ada di worktree sebelum pekerjaan ini tidak dianggap sebagai bagian dari upgrade ini.

## 1. Ringkasan

Sistem sebelumnya berfokus pada prediksi kripto harian. Upgrade ini menambahkan fondasi terpisah untuk memperluas dashboard ke data Forex intraday tanpa mengganti pipeline kripto yang sudah ada.

Yang saat ini tersedia:

- Mode **Crypto / Forex** di aplikasi.
- Pilihan enam instrumen: `EUR/USD`, `GBP/USD`, `USD/JPY`, `XAU/USD`, `AUD/USD`, dan `USD/CAD`.
- Panel Scalping, Day Trading, dan Swing Trading dengan pilihan interval serta grafik candlestick.
- Market Data Engine untuk routing provider, fallback, normalisasi candle, cache, dan valuasi indikatif IDR.
- API REST dan WebSocket untuk data Forex.
- Service Dukascopy Node internal untuk mengambil data terbaru.
- Perbaikan lint pada callback hover grafik kripto.

**Upgrade ini belum menghasilkan sinyal trading Forex.** UI memberi status bahwa sinyal dan model belum siap, bukan menampilkan prediksi yang belum dilatih atau diuji.

## 2. Perubahan yang Dibuat

### 2.1 Market Data Engine

Modul [market_data_engine.py](../backend1.1/forex/market_data_engine.py) menyediakan satu jalur normalisasi data untuk berbagai provider. Data candle diseragamkan menjadi timestamp UTC, OHLC numerik, dan volume opsional. Candle dengan OHLC tidak valid dibuang; candle Forex boleh tidak memiliki volume karena spot Forex tidak mempunyai volume bursa terpusat.

Routing provider mengikuti strategi:

| Strategi | Interval yang tersedia | Provider utama → fallback |
|---|---|---|
| Scalping | `1m`, `5m` | MT5 bridge → Dukascopy Node |
| Day Trading | `15m`, `1h` | Trading Data bridge → MT5 |
| Swing Trading | `4h`, `1d` | Twelve Data → Dukascopy Node |

Data `USD/IDR` digunakan sebagai instrumen bantu untuk valuasi IDR, dan diarahkan ke Twelve Data. Hasil yang berhasil diambil disimpan di cache memori agar permintaan berulang tidak langsung memanggil provider lagi. Default cache Twelve Data adalah 900 detik; provider live lainnya 2 detik.

### 2.2 Dukascopy Node

Service [forex-dukascopy-bridge](../forex-dukascopy-bridge/server.cjs) menerima permintaan candle internal, membatasi simbol dan interval yang dapat diminta, lalu mengubah respons menjadi format standar Market Data Engine. Dependensi Node dipatok pada `dukascopy-node` versi `1.51.1`.

Service ini mengambil data terbaru melalui polling Dukascopy Node. Itu **bukan** koneksi push langsung dari Dukascopy; jeda pembaruan bergantung pada provider dan cache. Service ditambahkan ke [docker-compose.yml](../docker-compose.yml) dan tidak membuka port publik tersendiri.

Container bridge harus dapat membuat koneksi HTTPS keluar ke internet. Status health `ok` hanya memastikan HTTP bridge lokal hidup, bukan bahwa feed Dukascopy dapat dijangkau. Jika koneksi provider gagal, bridge mengembalikan kode penyebab jaringan (misalnya `ETIMEDOUT`) agar terlihat di dashboard dan log.

### 2.3 API Backend

Endpoint Forex ditambahkan di [api.py](../backend1.1/api.py):

| Endpoint | Fungsi |
|---|---|
| `GET /api/forex/instruments` | Daftar instrumen, interval, routing provider, dan status konfigurasi. |
| `GET /api/forex/candles/{instrument}` | Candle ternormalisasi untuk strategi dan interval yang diminta. |
| `GET /api/forex/market/{instrument}` | Candle terbaru, harga native, dan valuasi IDR jika data konversi tersedia. |
| `WS /ws/forex/{instrument}` | Mengirim pembaruan saat data provider berubah menurut kebijakan cache. |

Permintaan dengan instrumen atau interval yang tidak didukung menghasilkan respons validasi; jika tidak ada provider yang bisa memasok data, API memberi status layanan tidak tersedia, bukan data contoh seolah-olah nyata.

### 2.4 Valuasi dalam IDR

Harga pair tetap disimpan dan digunakan dalam denominasi aslinya. Sistem menghitung **nilai indikatif per satu unit aset dasar** dalam IDR jika feed `USD/IDR` tersedia. Contohnya, `EUR/USD` menjadi estimasi IDR per EUR; `XAU/USD` menjadi estimasi IDR per troy ounce.

Ini adalah konversi valuasi, bukan pair perdagangan baru dan bukan kurs eksekusi broker. Jika feed USD/IDR tidak tersedia, harga native tetap dapat ditampilkan tetapi nilai IDR tidak diisi.

### 2.5 Antarmuka Forex

Komponen [ForexDashboard.jsx](../frontend_v1.1/src/components/ForexDashboard.jsx) menambahkan:

- Pemilih enam instrumen.
- Panel candlestick terpisah untuk Scalping, Day Trading, dan Swing Trading.
- Pemilih interval sesuai strategi.
- Tampilan harga native, estimasi nilai IDR, provider, dan timestamp candle.
- Status Ensemble, Market Regime, Optimization, serta sinyal yang secara eksplisit menandakan belum aktif.

Mode Forex diintegrasikan ke aplikasi melalui [App.jsx](../frontend_v1.1/src/App.jsx). Dashboard kripto tetap tersedia dalam mode terpisah.

### 2.6 Perbaikan lint grafik kripto

Parameter `chart` yang tidak digunakan di callback hover dihapus dari [CandlestickChart.jsx](../frontend_v1.1/src/components/CandlestickChart.jsx). Ini memperbaiki error ESLint `no-unused-vars` yang dilaporkan.

## 3. Konfigurasi Provider

Variabel konfigurasi diteruskan ke container API melalui Docker Compose:

```dotenv
TWELVE_DATA_API_KEY=
FOREX_MT5_BRIDGE_URL=http://host.docker.internal:5001
FOREX_DUKASCOPY_NODE_URL=http://dukascopy-bridge:5050
FOREX_TRADING_DATA_URL=
FOREX_TWELVE_DATA_CACHE_SECONDS=900
FOREX_LIVE_CACHE_SECONDS=2
```

Simpan key di `.env` lokal dan jangan commit nilainya atau menaruhnya di frontend.

- **Dukascopy Node:** bridge sudah termasuk di Docker Compose.
- **Twelve Data:** membutuhkan API key. Kuota dan lisensi paket gratis berlaku; cache default 15 menit mengutamakan penghematan kuota, bukan pembaruan scalping.
- **MT5 dan Trading Data:** konektornya saat ini berupa adapter bridge generik, bukan service MT5 atau integrasi vendor yang sudah disediakan. Keduanya harus dijalankan/dikonfigurasi terpisah.

Jika error Dukascopy menunjukkan `ETIMEDOUT`, periksa koneksi keluar Docker Desktop, firewall/VPN, atau proxy jaringan; mengisi API key Twelve Data maupun URL MT5 tidak memperbaiki koneksi Dukascopy. Error “URL is not configured” atau “API key is not configured” untuk provider lain berarti variabel yang sesuai belum diisi di `.env`.

Bridge MT5 atau Trading Data harus menyediakan:

```http
GET /api/forex/candles?instrument=EUR/USD&timeframe=5m&limit=200
```

Format respons minimal:

```json
{
  "bars": [
    {
      "timestamp": "2026-11-29T10:00:00Z",
      "open": 1.1,
      "high": 1.2,
      "low": 1.0,
      "close": 1.15,
      "volume": null
    }
  ]
}
```

Timestamp bridge harus UTC. Pada Docker Desktop Windows, `host.docker.internal` dapat digunakan untuk mengakses bridge yang berjalan di host, jika port dan firewall lokal mengizinkannya.

## 4. Fitur yang Belum Diimplementasikan

Hal-hal berikut belum tersedia dan tidak boleh dianggap aktif hanya karena panel atau nama fiturnya sudah muncul:

1. Pelatihan model prediksi Forex dan penyimpanan historis candle Forex untuk training.
2. Sinyal strategi BUY/SELL/HOLD, harga masuk/keluar, stop-loss, atau rekomendasi trading tervalidasi.
3. Pemilihan algoritma berdasarkan hasil walk-forward untuk scalping, day trading, dan swing trading.
4. Ensemble aktual yang menggabungkan model/sinyal.
5. Deteksi Market Regime yang operasional untuk Forex.
6. Optimasi parameter berbasis return bersih dan batas drawdown.
7. Integrasi fundamental ekonomi, kalender rilis, berita, atau sentimen pasar.
8. Konektor MT5 host dan provider “Trading Data” yang konkret.
9. Eksekusi order otomatis. Sistem tetap berstatus decision-support dan tidak mengirim order.

Tahap berikutnya sebelum mengaktifkan rekomendasi adalah menyediakan feed historis yang cukup, menyimpan candle secara konsisten, menyamakan timestamp/biaya/spread, lalu mengevaluasi kandidat model dengan walk-forward dan baseline. Rekomendasi tidak seharusnya diaktifkan hanya berdasarkan grafik live.

## 5. Pengujian dan Batas Verifikasi

Validasi yang dijalankan pada perubahan ini:

- 7 tes Market Data Engine lulus, termasuk routing/fallback, validasi OHLC, cache, normalisasi, dan konversi IDR.
- 5 tes pipeline kripto yang sudah ada lulus.
- Smoke test endpoint Forex lulus untuk daftar instrumen dan validasi permintaan tidak valid.
- ESLint untuk file frontend yang diubah lulus; build frontend berhasil.
- Pemeriksaan konfigurasi Docker Compose lulus.
- Dukascopy Node bridge berstatus healthy melalui endpoint health lokal, tetapi feed candle belum berhasil diuji.
- Uji HTTPS dari container bridge ke `example.com`, `www.dukascopy.com`, dan `datafeed.dukascopy.com` berakhir `ETIMEDOUT`, sementara koneksi host Windows ke situs utama Dukascopy berhasil. Ini menunjukkan kendala koneksi keluar container; belum membuktikan endpoint datafeed dapat dijangkau dari host.
- Feed live provider lain belum diverifikasi karena API key Twelve Data dan URL bridge MT5/Trading Data belum dikonfigurasi.

## 6. File Utama

- [Market Data Engine](../backend1.1/forex/market_data_engine.py)
- [API backend](../backend1.1/api.py)
- [Forex Dashboard](../frontend_v1.1/src/components/ForexDashboard.jsx)
- [Dukascopy Node bridge](../forex-dukascopy-bridge/server.cjs)
- [Docker Compose](../docker-compose.yml)
- [README proyek](../README.md)
