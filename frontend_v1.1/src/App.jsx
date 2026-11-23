import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import BottomNav from './components/BottomNav';
import PriceTicker from './components/PriceTicker';
import PredictionCard from './components/PredictionCard';
import CandlestickChart from './components/CandlestickChart';
import Analytics from './components/Analytics';
import MarketIntelligencePanel from './components/MarketIntelligencePanel';
import ErrorBoundary from './components/ErrorBoundary';
import { CoinLogo, TradingLogoIcon } from './components/CoinIcons';

const SECTION_IDS = ['overview', 'chart', 'analytics', 'intelligence'];

function App() {
  const [selectedCoin, setSelectedCoin] = useState('ETH');
  const [activeSection, setActiveSection] = useState('overview');

  const handleNavigate = useCallback((sectionId) => {
    setActiveSection(sectionId);
    const el = document.getElementById(`section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Scroll-spy agar indikator aktif pada BottomNav & Sidebar selalu sinkron saat pengguna scroll
  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 140;
      let current = 'overview';
      for (const id of SECTION_IDS) {
        const el = document.getElementById(`section-${id}`);
        if (el && el.offsetTop <= scrollPosition) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const coinOptions = [
    { code: 'BTC', label: 'BTC/IDR', short: 'BTC' },
    { code: 'ETH', label: 'ETH/IDR', short: 'ETH' },
    { code: 'SOL', label: 'SOL/IDR', short: 'SOL' },
    { code: 'SUI', label: 'SUI/IDR', short: 'SUI' },
  ];

  const coinDisplayName =
    selectedCoin === 'BTC'
      ? 'Bitcoin (BTC/IDR)'
      : selectedCoin === 'SOL'
      ? 'Solana (SOL/IDR)'
      : selectedCoin === 'SUI'
      ? 'Sui Network (SUI/IDR)'
      : 'Ethereum (ETH/IDR)';

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen bg-[#0B0D10] text-[#F1EEE7] font-sans overflow-x-clip">
        {/* SIDEBAR DESKTOP (lg+) */}
        <Sidebar
          selectedCoin={selectedCoin}
          onSelectCoin={setSelectedCoin}
          activeSection={activeSection}
          onNavigate={handleNavigate}
        />

        {/* WRAPPER KONTEN UTAMA */}
        <div className="flex-1 lg:ml-64 min-w-0 flex flex-col min-h-screen pt-[58px] lg:pt-0">
          {/* FIXED TOP BAR KHUSUS MOBILE & TABLET (< lg) — SELALU TERLIHAT SAAT SCROLL */}
          <div className="fixed top-0 inset-x-0 z-40 lg:hidden bg-[#111827]/95 backdrop-blur-xl border-b border-[#393329] px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <TradingLogoIcon size={32} className="shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-sm leading-tight tracking-tight flex items-center gap-1">
                  <span className="text-[#F1EEE7] truncate">CryptoTrade</span>
                  <span className="bg-gradient-to-b from-[#FAE8B4] via-[#DFBC74] to-[#C6A15B] bg-clip-text text-transparent">
                    AI
                  </span>
                </div>
                <div className="text-[9.5px] text-[#9299A5] font-medium truncate">
                  {coinDisplayName}
                </div>
              </div>
            </div>

            {/* Compact Coin Switcher di Top Bar Mobile */}
            <div className="flex items-center bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-1 shrink-0">
              {coinOptions.map((item) => {
                const active = selectedCoin === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setSelectedCoin(item.code)}
                    className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-[#C6A15B] text-[#0B0D10] shadow-sm shadow-[#C6A15B]/20'
                        : 'text-[#9299A5] hover:text-[#F1EEE7]'
                    }`}
                  >
                    <CoinLogo coin={item.code} size={14} />
                    <span className="hidden sm:inline">{item.label}</span>
                    <span className="sm:hidden">{item.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <main className="w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10">
            {/* HEADER DESKTOP & RINGKASAN ASET */}
            <header className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 border-b border-[#393329] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <CoinLogo
                  coin={selectedCoin}
                  size={36}
                  className="shrink-0 drop-shadow hidden sm:block"
                />
                <div className="min-w-0">
                  <h1 className="text-base sm:text-xl lg:text-2xl font-bold text-[#F1EEE7] leading-snug">
                    {coinDisplayName} — AI Trading Predictor
                  </h1>
                  <p className="text-[#9299A5] text-[11.5px] sm:text-xs mt-0.5 leading-relaxed">
                    Prediksi Harga Close Harian (1, 3, 7, 30 Hari), Interval Ketidakpastian 80%, Auto Buy/Sell &amp; Walk-Forward Intelligence.
                  </p>
                </div>
              </div>

              {/* Pemilih Koin ETH / SUI (Desktop) */}
              <div className="hidden lg:flex items-center bg-[#111827] p-1.5 rounded-xl border border-[#393329] gap-1.5 shrink-0">
                {coinOptions.map((item) => {
                  const active = selectedCoin === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setSelectedCoin(item.code)}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#C6A15B] text-[#0B0D10] shadow-md shadow-[#C6A15B]/20'
                          : 'text-[#9299A5] hover:text-[#F1EEE7] hover:bg-[#192231]'
                      }`}
                    >
                      <CoinLogo coin={item.code} size={18} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </header>

            {/* SECTION 1: RINGKASAN HARGA REAL-TIME & 4 KARTU PREDIKSI */}
            <section id="section-overview" className="scroll-mt-20 lg:scroll-mt-6">
              <PriceTicker coin={selectedCoin} />

              <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3.5 sm:gap-4 mb-6 sm:mb-8">
                <PredictionCard
                  coin={selectedCoin}
                  title="Prediksi 1 Hari (1d)"
                  timeframe="1d"
                  modelBadge="LSTM (Daily OHLCV)"
                />
                <PredictionCard
                  coin={selectedCoin}
                  title="Prediksi 3 Hari (3d)"
                  timeframe="3d"
                  modelBadge="Hybrid LSTM + XGBoost"
                />
                <PredictionCard
                  coin={selectedCoin}
                  title="Prediksi 7 Hari (7d)"
                  timeframe="7d"
                  modelBadge="Hybrid TCN + XGBoost"
                />
                <PredictionCard
                  coin={selectedCoin}
                  title="Prediksi 30 Hari (30d)"
                  timeframe="30d"
                  modelBadge="Hybrid TCN + XGBoost"
                />
              </div>
            </section>

            {/* SECTION 2: GRAFIK CANDLESTICK & STRATEGI AUTO BUY / AUTO SELL */}
            <section id="section-chart" className="scroll-mt-20 lg:scroll-mt-6">
              <CandlestickChart coin={selectedCoin} />
            </section>

            {/* SECTION 3: GRAFIK AKTUAL VS PREDIKSI & TABEL SELISIH KESALAHAN */}
            <section id="section-analytics" className="scroll-mt-20 lg:scroll-mt-6">
              <Analytics coin={selectedCoin} />
            </section>

            {/* SECTION 4: WALK-FORWARD BENCHMARK, RISK & UNCERTAINTY, & DRIFT MONITORING */}
            <section id="section-intelligence" className="scroll-mt-20 lg:scroll-mt-6">
              <MarketIntelligencePanel coin={selectedCoin} />
            </section>
          </main>
        </div>

        {/* BOTTOM NAVIGATION KHUSUS MOBILE & TABLET (< lg) */}
        <BottomNav
          activeSection={activeSection}
          onNavigate={handleNavigate}
          selectedCoin={selectedCoin}
          onSelectCoin={setSelectedCoin}
        />
      </div>
    </ErrorBoundary>
  );
}

export default App;
