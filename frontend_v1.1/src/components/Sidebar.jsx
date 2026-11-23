import React from 'react';
import { Layers } from 'lucide-react';
import { TradingLogoIcon, CoinLogo } from './CoinIcons';
import { NAV_ITEMS } from './BottomNav';

const Sidebar = ({ selectedCoin = 'ETH', onSelectCoin, activeSection = 'overview', onNavigate }) => {
  const coins = [
    { code: 'BTC', name: 'Bitcoin', pair: 'BTC/IDR' },
    { code: 'ETH', name: 'Ethereum', pair: 'ETH/IDR' },
    { code: 'SOL', name: 'Solana', pair: 'SOL/IDR' },
    { code: 'SUI', name: 'Sui Network', pair: 'SUI/IDR' },
  ];

  return (
    <aside className="w-64 bg-[#111827] border-r border-[#393329] h-screen p-4 flex-col fixed left-0 top-0 hidden lg:flex z-30 overflow-y-auto no-scrollbar">
      {/* Brand Lockup HD */}
      <div className="flex items-center gap-2.5 mb-6 px-1 pb-4 border-b border-[#393329]/80">
        <TradingLogoIcon size={44} className="shrink-0" />
        <div className="w-[1.5px] h-9 bg-gradient-to-b from-transparent via-[#C6A15B] to-transparent shrink-0" />
        <div className="min-w-0">
          <h1 className="font-extrabold text-[15px] leading-tight tracking-tight flex items-center gap-1">
            <span className="text-[#F1EEE7] drop-shadow-sm">CryptoTrade</span>
            <span className="bg-gradient-to-b from-[#FAE8B4] via-[#DFBC74] to-[#C6A15B] bg-clip-text text-transparent">
              AI
            </span>
          </h1>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="h-[1px] w-2.5 bg-gradient-to-r from-transparent to-[#C6A15B]" />
            <span className="text-[9.5px] uppercase tracking-[0.12em] text-[#9299A5] font-semibold whitespace-nowrap">
              Daily OHLCV Trading
            </span>
            <span className="h-[1px] w-2.5 bg-gradient-to-l from-transparent to-[#C6A15B]" />
          </div>
        </div>
      </div>

      {/* Menu Navigasi Section */}
      <div className="mb-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9299A5] mb-2 px-2">
          Navigasi Sistem
        </div>
        <div className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate && onNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs transition-all text-left ${
                  active
                    ? 'bg-[#C6A15B] text-[#0B0D10] font-bold shadow-md shadow-[#C6A15B]/20'
                    : 'text-[#9299A5] hover:text-[#F1EEE7] hover:bg-[#192231] font-medium'
                }`}
              >
                <Icon size={16} className={active ? 'text-[#0B0D10]' : 'text-[#C6A15B]'} />
                <span className="truncate">{item.fullLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pilih Koin */}
      <div className="mb-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9299A5] mb-2 px-2">
          Pilih Aset Koin
        </div>
        <div className="space-y-2">
          {coins.map((c) => {
            const active = selectedCoin === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => onSelectCoin && onSelectCoin(c.code)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all border ${
                  active
                    ? 'bg-[#192231] text-[#F1EEE7] border-[#C6A15B] shadow-sm'
                    : 'bg-[#0B0D10]/60 text-[#9299A5] border-[#393329] hover:bg-[#192231] hover:text-[#F1EEE7]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CoinLogo coin={c.code} size={24} className="shrink-0" />
                  <div className="text-left">
                    <div className="font-bold leading-tight">{c.pair}</div>
                    <div className="text-[10px] text-[#9299A5] font-normal">{c.name}</div>
                  </div>
                </div>
                {active && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C6A15B] ring-2 ring-[#C6A15B]/30"></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Info Ringkas Model (4 Horizon) */}
      <div className="bg-[#192231] border border-[#393329] rounded-xl p-3.5 text-[11px] text-[#9299A5] space-y-1.5">
        <div className="text-[#F1EEE7] font-semibold flex items-center gap-1.5 mb-1">
          <Layers size={13} className="text-[#C6A15B]" /> Algoritma Prediksi
        </div>
        <div>
          <span className="text-[#C6A15B] font-semibold">1 Hari:</span>{' '}
          <span className="text-[#F1EEE7]">LSTM</span>
        </div>
        <div>
          <span className="text-[#C6A15B] font-semibold">3 Hari:</span>{' '}
          <span className="text-[#F1EEE7]">Hybrid LSTM + XGB</span>
        </div>
        <div>
          <span className="text-[#C6A15B] font-semibold">7 Hari:</span>{' '}
          <span className="text-[#F1EEE7]">Hybrid TCN + XGB</span>
        </div>
        <div>
          <span className="text-[#C6A15B] font-semibold">30 Hari:</span>{' '}
          <span className="text-[#F1EEE7]">Hybrid TCN + XGB</span>
        </div>
      </div>

      <div className="text-[11px] text-[#9299A5]/70 px-2 mt-auto pt-4">
        &copy; 2025 Sapar Hidayat
      </div>
    </aside>
  );
};

export default Sidebar;
