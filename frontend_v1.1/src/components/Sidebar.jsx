import React from 'react';
import { CandlestickChart, Layers, TrendingUp } from 'lucide-react';
import { TradingLogoIcon, CoinLogo } from './CoinIcons';

const Sidebar = ({ selectedCoin = 'ETH', onSelectCoin }) => {
  const coins = [
    { code: 'ETH', name: 'Ethereum', pair: 'ETH/IDR' },
    { code: 'SUI', name: 'Sui Network', pair: 'SUI/IDR' },
  ];

  return (
    <div className="w-60 bg-[#111827] border-r border-[#393329] min-h-screen p-4 flex-col fixed left-0 top-0 hidden md:flex z-20">
      {/* Logo Sistem Bertema Trading */}
      <div className="flex items-center gap-3 mb-7 px-1.5">
        <TradingLogoIcon size={38} className="shrink-0 shadow-lg shadow-[#0B0D10]/50 rounded-xl" />
        <div>
          <h1 className="font-bold text-[#F1EEE7] text-sm leading-tight tracking-wide">
            CryptoTrade AI
          </h1>
          <p className="text-[11px] text-[#C6A15B] font-medium flex items-center gap-1 mt-0.5">
            <TrendingUp size={11} className="text-[#C6A15B]" /> Daily OHLCV Trading
          </p>
        </div>
      </div>

      {/* Menu Utama (Antique Gold #C6A15B Highlight) */}
      <div className="mb-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9299A5] mb-2 px-2">
          Menu Trading
        </div>
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs bg-[#C6A15B] text-[#0B0D10] font-bold shadow-md shadow-[#C6A15B]/20">
          <CandlestickChart size={16} className="text-[#0B0D10]" />
          <span>Dashboard Trading</span>
        </div>
      </div>

      {/* Pilih Koin dengan Icon Logo Resmi ETH & SUI */}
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

      {/* Info Ringkas Model (Card Background: Dark Slate #192231 + Border Dark Bronze #393329) */}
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
          <span className="text-[#F1EEE7]">Hybrid LSTM + XGBoost</span>
        </div>
        <div>
          <span className="text-[#C6A15B] font-semibold">7 Hari:</span>{' '}
          <span className="text-[#F1EEE7]">Hybrid TCN + XGBoost</span>
        </div>
      </div>

      <div className="text-[11px] text-[#9299A5]/70 px-2 mt-auto pt-4">
        &copy; 2025 Sapar Hidayat
      </div>
    </div>
  );
};

export default Sidebar;
