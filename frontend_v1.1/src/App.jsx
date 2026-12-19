import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Sun, Moon } from 'lucide-react';
import Sidebar from './components/Sidebar';
import BottomNav from './components/BottomNav';
import PriceTicker from './components/PriceTicker';
import PredictionCard from './components/PredictionCard';
import CandlestickChart from './components/CandlestickChart';
import Analytics from './components/Analytics';
import MarketIntelligencePanel from './components/MarketIntelligencePanel';
import ForexDashboard from './components/ForexDashboard';
import ErrorBoundary from './components/ErrorBoundary';
import { CoinLogo } from './components/CoinIcons';
import { useTheme } from './hooks/useTheme';

const SECTION_IDS = ['overview', 'chart', 'analytics', 'intelligence'];

function App() {
  const { isLight, toggleTheme } = useTheme();
  const [selectedCoin, setSelectedCoin] = useState('BTC');
  const [selectedForex, setSelectedForex] = useState('EURUSD');
  const [activeSection, setActiveSection] = useState('overview');
  const [marketMode, setMarketMode] = useState('crypto');

  const handleChangeMarketMode = useCallback((mode) => {
    setMarketMode(mode);
    setActiveSection('overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Lock scroll-spy saat perpindahan menu diklik agar active menu tidak berkedip bolak-balik
  const navLockRef = useRef(false);
  const unlockTimerRef = useRef(null);
  const rafRef = useRef(null);

  const releaseNavLock = useCallback(() => {
    navLockRef.current = false;
    if (unlockTimerRef.current) {
      clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
  }, []);

  const handleNavigate = useCallback(
    (sectionId) => {
      setActiveSection(sectionId);
      navLockRef.current = true;

      if (unlockTimerRef.current) {
        clearTimeout(unlockTimerRef.current);
      }
      // Fallback unlock jika smooth scroll selesai
      unlockTimerRef.current = setTimeout(() => {
        navLockRef.current = false;
      }, 950);

      const el = document.getElementById(`section-${sectionId}`);
      if (el) {
        const headerOffset = window.innerWidth < 1024 ? 72 : 24;
        const targetTop = Math.max(
          0,
          el.getBoundingClientRect().top + window.scrollY - headerOffset
        );
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    },
    []
  );

  // Scroll-spy halus berbasis viewport & requestAnimationFrame tanpa kedipan
  useEffect(() => {
    const computeActiveSection = () => {
      if (window.scrollY < 40) {
        setActiveSection((prev) => (prev === 'overview' ? prev : 'overview'));
        return;
      }

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        setActiveSection((prev) =>
          prev === 'intelligence' ? prev : 'intelligence'
        );
        return;
      }

      const activationLine = window.innerWidth < 1024 ? 150 : 180;
      let current = 'overview';
      for (const id of SECTION_IDS) {
        const el = document.getElementById(`section-${id}`);
        if (el && el.getBoundingClientRect().top <= activationLine) {
          current = id;
        }
      }
      setActiveSection((prev) => (prev === current ? prev : current));
    };

    const handleScroll = () => {
      if (navLockRef.current) {
        // Perpanjang sebentar selama smooth scroll masih bergerak, lalu lepas otomatis saat berhenti
        if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
        unlockTimerRef.current = setTimeout(() => {
          navLockRef.current = false;
        }, 160);
        return;
      }

      if (rafRef.current) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        computeActiveSection();
      });
    };

    const handleScrollEnd = () => {
      releaseNavLock();
    };

    const handleUserGesture = () => {
      if (navLockRef.current) {
        releaseNavLock();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('scrollend', handleScrollEnd, { passive: true });
    window.addEventListener('wheel', handleUserGesture, { passive: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scrollend', handleScrollEnd);
      window.removeEventListener('wheel', handleUserGesture);
      window.removeEventListener('touchstart', handleUserGesture);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [releaseNavLock]);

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
      <div className="app-shell flex min-h-screen bg-[#050B18] text-[#F8FAFC] font-sans overflow-x-clip">
        {/* SIDEBAR DESKTOP (lg+) — KONSISTEN DI MODE CRYPTO & FOREX */}
        <Sidebar
          marketMode={marketMode}
          onChangeMarketMode={handleChangeMarketMode}
          selectedCoin={selectedCoin}
          onSelectCoin={setSelectedCoin}
          selectedForex={selectedForex}
          onSelectForex={setSelectedForex}
          activeSection={activeSection}
          onNavigate={handleNavigate}
        />

        {/* WRAPPER KONTEN UTAMA */}
        <div className="flex-1 lg:ml-64 min-w-0 flex flex-col min-h-screen pt-[58px] lg:pt-0">
          {/* FIXED TOP BAR KHUSUS MOBILE & TABLET (< lg) — SELALU TERLIHAT SAAT SCROLL */}
          <div className="fixed top-0 inset-x-0 z-40 lg:hidden bg-[#0A162E]/95 backdrop-blur-xl border-b border-[#1E355E] px-3 sm:px-6 py-2 flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={isLight ? '/brand/gendigital-horizontal-light.png' : '/brand/gendigital-horizontal-dark.png'}
                alt="Gendigital.id"
                className="h-7 w-auto object-contain select-none shrink-0"
              />
              <div className="min-w-0 hidden sm:block border-l border-[#1E355E] pl-2.5">
                <div className="text-[10px] font-bold text-[#38BDF8] leading-tight truncate">
                  CryptoTrade AI
                </div>
                <div className="text-[9.5px] text-[#94A3B8] font-medium truncate">
                  {marketMode === 'crypto' ? coinDisplayName : 'Forex Market Intelligence'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Compact Coin Switcher di Top Bar Mobile */}
              {marketMode === 'crypto' && (
                <div className="flex items-center bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-1 shrink-0">
                  {coinOptions.map((item) => {
                    const active = selectedCoin === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setSelectedCoin(item.code)}
                        className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold transition-all ${
                          active
                            ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/35'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        <CoinLogo coin={item.code} size={14} />
                        <span className="hidden sm:inline">{item.label}</span>
                        <span className="sm:hidden">{item.short}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Tombol Ganti Tema Terang / Gelap di Mobile Top Bar */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isLight ? 'Aktifkan Mode Gelap' : 'Aktifkan Mode Terang'}
                title={isLight ? 'Ganti ke Mode Gelap' : 'Ganti ke Mode Terang'}
                className="p-2 rounded-xl bg-[#050B18] border border-[#1E355E] text-[#38BDF8] hover:border-[#0066FF] transition-all shrink-0"
              >
                {isLight ? <Moon size={15} /> : <Sun size={15} />}
              </button>
            </div>
          </div>

          <main className="app-main w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10">
            <div className="mb-5 flex items-center justify-between gap-3 flex-wrap">
              <div className="market-switcher flex items-center gap-1 rounded-xl border border-[#1E355E] bg-[#0A162E] p-1 w-fit">
                {[
                  { id: 'crypto', label: 'Crypto' },
                  { id: 'forex', label: 'Forex' },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleChangeMarketMode(mode.id)}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                      marketMode === mode.id
                        ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/30'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Tombol Cepat Ganti Tema (Desktop & Tablet) */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isLight ? 'Aktifkan Mode Gelap' : 'Aktifkan Mode Terang'}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#1E355E] bg-[#0A162E] text-xs font-semibold text-[#F8FAFC] hover:border-[#0066FF] transition-all shadow-sm"
              >
                {isLight ? (
                  <>
                    <Moon size={14} className="text-[#38BDF8]" />
                    <span>Mode Gelap</span>
                  </>
                ) : (
                  <>
                    <Sun size={14} className="text-[#38BDF8]" />
                    <span>Mode Terang</span>
                  </>
                )}
              </button>
            </div>
            {marketMode === 'forex' ? (
              <ForexDashboard
                selectedInstrument={selectedForex}
                onSelectInstrument={setSelectedForex}
              />
            ) : (
              <>
            {/* HEADER DESKTOP & RINGKASAN ASET */}
            <header className="dashboard-header mb-5 sm:mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 border-b border-[#1E355E] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <CoinLogo
                  coin={selectedCoin}
                  size={36}
                  className="shrink-0 drop-shadow hidden sm:block"
                />
                <div className="min-w-0">
                  <h1 className="text-base sm:text-xl lg:text-2xl font-bold text-[#F8FAFC] leading-snug">
                    {coinDisplayName} — AI Trading Predictor
                  </h1>
                  <p className="text-[#94A3B8] text-[11.5px] sm:text-xs mt-0.5 leading-relaxed">
                    Prediksi Harga Close Harian (1, 3, 7, 30 Hari), Interval Ketidakpastian 80%, Auto Buy/Sell &amp; Walk-Forward Intelligence.
                  </p>
                </div>
              </div>

              {/* Pemilih Koin BTC / ETH / SOL / SUI (Desktop) */}
              <div className="hidden lg:flex items-center bg-[#0A162E] p-1.5 rounded-xl border border-[#1E355E] gap-1.5 shrink-0">
                {coinOptions.map((item) => {
                  const active = selectedCoin === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setSelectedCoin(item.code)}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#0066FF] text-white shadow-md shadow-[#0066FF]/35'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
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
              </>
            )}
          </main>
        </div>

        {/* BOTTOM NAVIGATION KHUSUS MOBILE & TABLET (< lg) — KONSISTEN DI CRYPTO & FOREX */}
        <BottomNav
          marketMode={marketMode}
          activeSection={activeSection}
          onNavigate={handleNavigate}
          selectedCoin={selectedCoin}
          onSelectCoin={setSelectedCoin}
          selectedForex={selectedForex}
          onSelectForex={setSelectedForex}
        />
      </div>
    </ErrorBoundary>
  );
}

export default App;
