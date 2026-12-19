import React from 'react';
import { Layers, Sun, Moon } from 'lucide-react';
import { CoinLogo, ForexPairLogo } from './CoinIcons';
import { NAV_ITEMS, FOREX_NAV_ITEMS, FOREX_PAIRS } from '../constants/navigation';
import { useTheme } from '../hooks/useTheme';

const Sidebar = ({
  marketMode = 'crypto',
  onChangeMarketMode,
  selectedCoin = 'BTC',
  onSelectCoin,
  selectedForex = 'EURUSD',
  onSelectForex,
  activeSection = 'overview',
  onNavigate,
}) => {
  const { isLight, setTheme } = useTheme();
  const coins = [
    { code: 'BTC', name: 'Bitcoin', pair: 'BTC/IDR' },
    { code: 'ETH', name: 'Ethereum', pair: 'ETH/IDR' },
    { code: 'SOL', name: 'Solana', pair: 'SOL/IDR' },
    { code: 'SUI', name: 'Sui Network', pair: 'SUI/IDR' },
  ];

  const navItems = marketMode === 'forex' ? FOREX_NAV_ITEMS : NAV_ITEMS;
  const activeIdx = Math.max(
    0,
    navItems.findIndex((n) => n.id === activeSection)
  );

  return (
    <aside className="app-sidebar w-64 bg-[#0A162E] border-r border-[#1E355E] h-screen p-4 flex-col fixed left-0 top-0 hidden lg:flex z-30 overflow-y-auto no-scrollbar">
      {/* Brand Lockup Resmi Gendigital.id (Logo Transparan adaptif Dark / Light) */}
      <div className="mb-5 pb-4 border-b border-[#1E355E]/80">
        <div className="px-1.5 py-1 flex items-center justify-center">
          <img
            src={isLight ? '/brand/gendigital-horizontal-light.png' : '/brand/gendigital-horizontal-dark.png'}
            alt="Gendigital.id — Solusi Aplikasi Digital"
            className="h-10 w-auto object-contain select-none transition-opacity duration-200"
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between px-1">
          <span className="text-[10.5px] font-bold tracking-wide text-[#F8FAFC]">
            CryptoTrade <span className="text-[#38BDF8]">AI</span>
          </span>
          <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0066FF]/15 text-[#38BDF8] border border-[#0066FF]/35 font-semibold">
            {marketMode === 'forex' ? 'Forex Terminal' : 'Crypto OHLCV'}
          </span>
        </div>
      </div>

      {/* Switcher Tema Tampilan (Gelap / Terang) */}
      <div className="mb-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2 px-2">
          Tema Tampilan
        </div>
        <div className="grid grid-cols-2 bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-1">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={!isLight}
            className={`py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
              !isLight
                ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/35'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
            }`}
          >
            <Moon size={13} />
            <span>Gelap</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={isLight}
            className={`py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${
              isLight
                ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/35'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
            }`}
          >
            <Sun size={13} />
            <span>Terang</span>
          </button>
        </div>
      </div>

      {/* Mode Pasar Switcher (Crypto / Forex) */}
      <div className="mb-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2 px-2">
          Mode Pasar
        </div>
        <div className="grid grid-cols-2 bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-1">
          {[
            { id: 'crypto', label: 'Crypto' },
            { id: 'forex', label: 'Forex' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMarketMode && onChangeMarketMode(m.id)}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                marketMode === m.id
                  ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/35'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Navigasi Section dengan Sliding Active Pill */}
      <div className="mb-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2 px-2">
          Navigasi Sistem
        </div>
        <div className="relative space-y-1.5">
          {/* Sliding Electric Blue Indicator Pill */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-0 h-[40px] rounded-xl bg-[#0066FF] shadow-md shadow-[#0066FF]/35 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{ transform: `translateY(${activeIdx * 46}px)` }}
          />
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate && onNavigate(item.id)}
                className={`relative z-10 w-full h-[40px] flex items-center gap-2.5 px-3.5 rounded-xl text-xs transition-colors duration-200 text-left ${
                  active
                    ? 'text-white font-bold'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]/70 font-medium'
                }`}
              >
                <Icon
                  size={16}
                  className={`transition-all duration-200 ${
                    active ? 'text-white scale-105' : 'text-[#38BDF8]'
                  }`}
                />
                <span className="truncate">{item.fullLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pilih Aset (Dinamis: Koin Crypto atau Pair Forex) */}
      <div className="mb-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2 px-2">
          {marketMode === 'forex' ? 'Pilih Pair Forex' : 'Pilih Aset Koin'}
        </div>
        <div className="space-y-1.5">
          {marketMode === 'forex'
            ? FOREX_PAIRS.map((p) => {
                const active = selectedForex === p.code;
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => onSelectForex && onSelectForex(p.code)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all border ${
                      active
                        ? 'bg-[#102040] text-[#F8FAFC] border-[#0066FF] shadow-sm shadow-[#0066FF]/15'
                        : 'bg-[#050B18]/65 text-[#94A3B8] border-[#1E355E] hover:bg-[#102040] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ForexPairLogo pair={p.code} size={24} />
                      <div className="text-left">
                        <div className="font-bold leading-tight font-mono">{p.pair}</div>
                        <div className="text-[10px] text-[#94A3B8] font-normal">{p.name}</div>
                      </div>
                    </div>
                    {active && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] ring-2 ring-[#0066FF]/40" />
                    )}
                  </button>
                );
              })
            : coins.map((c) => {
                const active = selectedCoin === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onSelectCoin && onSelectCoin(c.code)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all border ${
                      active
                        ? 'bg-[#102040] text-[#F8FAFC] border-[#0066FF] shadow-sm shadow-[#0066FF]/15'
                        : 'bg-[#050B18]/65 text-[#94A3B8] border-[#1E355E] hover:bg-[#102040] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <CoinLogo coin={c.code} size={24} className="shrink-0" />
                      <div className="text-left">
                        <div className="font-bold leading-tight">{c.pair}</div>
                        <div className="text-[10px] text-[#94A3B8] font-normal">{c.name}</div>
                      </div>
                    </div>
                    {active && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] ring-2 ring-[#0066FF]/40" />
                    )}
                  </button>
                );
              })}
        </div>
      </div>

      {/* Info Ringkas Model (Menyesuaikan Mode Crypto / Forex) */}
      <div className="bg-[#102040] border border-[#1E355E] rounded-xl p-3.5 text-[11px] text-[#94A3B8] space-y-1.5">
        <div className="text-[#F8FAFC] font-semibold flex items-center gap-1.5 mb-1">
          <Layers size={13} className="text-[#38BDF8]" /> Algoritma Prediksi
        </div>
        {marketMode === 'forex' ? (
          <>
            <div>
              <span className="text-[#38BDF8] font-semibold">Scalping:</span>{' '}
              <span className="text-[#F8FAFC]">Ridge + GBDT (1m/5m)</span>
            </div>
            <div>
              <span className="text-[#38BDF8] font-semibold">Day Trading:</span>{' '}
              <span className="text-[#F8FAFC]">Intraday AI (15m/1h)</span>
            </div>
            <div>
              <span className="text-[#38BDF8] font-semibold">Swing:</span>{' '}
              <span className="text-[#F8FAFC]">Regime AI (4h/1d)</span>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="text-[#38BDF8] font-semibold">1 Hari:</span>{' '}
              <span className="text-[#F8FAFC]">LSTM</span>
            </div>
            <div>
              <span className="text-[#38BDF8] font-semibold">3 Hari:</span>{' '}
              <span className="text-[#F8FAFC]">Hybrid LSTM + XGB</span>
            </div>
            <div>
              <span className="text-[#38BDF8] font-semibold">7 Hari:</span>{' '}
              <span className="text-[#F8FAFC]">Hybrid TCN + XGB</span>
            </div>
            <div>
              <span className="text-[#38BDF8] font-semibold">30 Hari:</span>{' '}
              <span className="text-[#F8FAFC]">Hybrid TCN + XGB</span>
            </div>
          </>
        )}
      </div>

      <div className="text-[10.5px] text-[#94A3B8]/80 px-2 mt-auto pt-4 flex items-center justify-between">
        <span>&copy; 2026 Gendigital.id</span>
        <span className="text-[#38BDF8] font-semibold">v2.0</span>
      </div>
    </aside>
  );
};

export default Sidebar;
