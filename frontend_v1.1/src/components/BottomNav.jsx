import React, { useState } from 'react';
import {
  LayoutDashboard,
  CandlestickChart,
  TrendingUp,
  Cpu,
  ChevronUp,
  Check,
} from 'lucide-react';
import { CoinLogo } from './CoinIcons';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Prediksi', fullLabel: 'Ringkasan & Prediksi', icon: LayoutDashboard },
  { id: 'chart', label: 'Grafik', fullLabel: 'Grafik Candlestick', icon: CandlestickChart },
  { id: 'analytics', label: 'Analitik', fullLabel: 'Aktual vs Prediksi', icon: TrendingUp },
  { id: 'intelligence', label: 'Intelijen', fullLabel: 'Market Intelligence', icon: Cpu },
];

const MOBILE_COINS = [
  { code: 'BTC', name: 'Bitcoin', pair: 'BTC/IDR' },
  { code: 'ETH', name: 'Ethereum', pair: 'ETH/IDR' },
  { code: 'SOL', name: 'Solana', pair: 'SOL/IDR' },
  { code: 'SUI', name: 'Sui Network', pair: 'SUI/IDR' },
];

const BottomNav = ({
  activeSection = 'overview',
  onNavigate,
  selectedCoin = 'ETH',
  onSelectCoin,
}) => {
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);

  const handlePickCoin = (code) => {
    if (onSelectCoin) onSelectCoin(code);
    setCoinSheetOpen(false);
  };

  return (
    <>
      {/* Backdrop transparan saat pemilih token mobile terbuka */}
      {coinSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setCoinSheetOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Token Switcher Popover tepat di atas Bottom Navigation */}
      {coinSheetOpen && (
        <div
          role="dialog"
          aria-label="Pilih Token Aset"
          className="fixed bottom-[74px] inset-x-3 sm:inset-x-auto sm:right-4 sm:w-72 z-50 lg:hidden bg-[#111827]/98 backdrop-blur-xl border border-[#C6A15B]/60 rounded-2xl p-3 shadow-[0_-12px_40px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-[#393329]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#C6A15B]">
              Ganti Token Aset
            </span>
            <span className="text-[10px] text-[#9299A5]">Spot Indodax</span>
          </div>
          <div className="space-y-1.5">
            {MOBILE_COINS.map((c) => {
              const active = selectedCoin === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => handlePickCoin(c.code)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all border ${
                    active
                      ? 'bg-[#192231] border-[#C6A15B] text-[#F1EEE7] shadow-sm'
                      : 'bg-[#0B0D10]/80 border-[#393329] text-[#9299A5] hover:bg-[#192231] hover:text-[#F1EEE7]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <CoinLogo coin={c.code} size={24} className="shrink-0" />
                    <div className="text-left">
                      <div className="font-bold text-[#F1EEE7] leading-tight">{c.pair}</div>
                      <div className="text-[10px] text-[#9299A5]">{c.name}</div>
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#C6A15B] text-[#0B0D10] flex items-center justify-center">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar Tetap (Mobile & Tablet < lg) */}
      <nav
        aria-label="Navigasi Mobile"
        className="fixed bottom-0 inset-x-0 z-50 lg:hidden bg-[#111827]/95 backdrop-blur-xl border-t border-[#393329] shadow-[0_-8px_32px_rgba(0,0,0,0.75)] safe-bottom"
      >
        <div className="max-w-lg mx-auto px-1.5 pt-1.5 pb-1 grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCoinSheetOpen(false);
                  if (onNavigate) onNavigate(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 min-h-[54px] select-none ${
                  active
                    ? 'text-[#C6A15B] bg-[#192231] border border-[#C6A15B]/40 shadow-inner'
                    : 'text-[#9299A5] hover:text-[#F1EEE7] active:scale-95 border border-transparent'
                }`}
              >
                {active && (
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-6 h-1 rounded-full bg-[#C6A15B] shadow-[0_0_10px_rgba(198,161,91,0.75)]" />
                )}
                <Icon
                  size={18}
                  className={`mb-1 transition-transform duration-200 ${
                    active ? 'text-[#C6A15B] scale-110' : 'text-[#9299A5]'
                  }`}
                />
                <span
                  className={`text-[10px] leading-none tracking-tight ${
                    active ? 'font-bold text-[#F1EEE7]' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Tombol Ganti Token Langsung di Bottom Navigation */}
          <button
            type="button"
            onClick={() => setCoinSheetOpen((prev) => !prev)}
            aria-expanded={coinSheetOpen}
            aria-label="Ganti Token"
            className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 min-h-[54px] select-none border ${
              coinSheetOpen
                ? 'bg-[#C6A15B] text-[#0B0D10] border-[#C6A15B] shadow-md shadow-[#C6A15B]/25'
                : 'bg-[#192231]/90 text-[#F1EEE7] border-[#C6A15B]/45 hover:border-[#C6A15B]'
            }`}
          >
            <div className="flex items-center gap-0.5 mb-1">
              <CoinLogo coin={selectedCoin} size={18} />
              <ChevronUp
                size={11}
                className={`transition-transform duration-200 ${
                  coinSheetOpen ? 'rotate-180 text-[#0B0D10]' : 'text-[#C6A15B]'
                }`}
              />
            </div>
            <span
              className={`text-[10px] leading-none font-bold tracking-tight ${
                coinSheetOpen ? 'text-[#0B0D10]' : 'text-[#C6A15B]'
              }`}
            >
              {selectedCoin}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default BottomNav;
