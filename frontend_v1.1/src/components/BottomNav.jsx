import React, { useState } from 'react';
import { ChevronUp, Check } from 'lucide-react';
import { CoinLogo, ForexPairLogo } from './CoinIcons';
import { NAV_ITEMS, FOREX_NAV_ITEMS, FOREX_PAIRS } from '../constants/navigation';

const MOBILE_COINS = [
  { code: 'BTC', name: 'Bitcoin', pair: 'BTC/IDR' },
  { code: 'ETH', name: 'Ethereum', pair: 'ETH/IDR' },
  { code: 'SOL', name: 'Solana', pair: 'SOL/IDR' },
  { code: 'SUI', name: 'Sui Network', pair: 'SUI/IDR' },
];

const BottomNav = ({
  marketMode = 'crypto',
  activeSection = 'overview',
  onNavigate,
  selectedCoin = 'BTC',
  onSelectCoin,
  selectedForex = 'EURUSD',
  onSelectForex,
}) => {
  const [assetSheetOpen, setAssetSheetOpen] = useState(false);

  const isForex = marketMode === 'forex';
  const navItems = isForex ? FOREX_NAV_ITEMS : NAV_ITEMS;
  const activeIdx = Math.max(
    0,
    navItems.findIndex((n) => n.id === activeSection)
  );
  const activeForexPair = FOREX_PAIRS.find((p) => p.code === selectedForex) || FOREX_PAIRS[0];

  const handlePickAsset = (code) => {
    if (isForex) {
      if (onSelectForex) onSelectForex(code);
    } else if (onSelectCoin) {
      onSelectCoin(code);
    }
    setAssetSheetOpen(false);
  };

  return (
    <>
      {assetSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setAssetSheetOpen(false)}
          aria-hidden="true"
        />
      )}

      {assetSheetOpen && (
        <div
          role="dialog"
          aria-label={isForex ? 'Pilih Pair Forex' : 'Pilih Token Aset'}
          className="fixed bottom-[74px] inset-x-3 sm:inset-x-auto sm:right-4 sm:w-72 z-50 lg:hidden bg-[#0A162E]/98 backdrop-blur-xl border border-[#0066FF]/60 rounded-2xl p-3 shadow-[0_-12px_40px_rgba(2,11,30,0.9)]"
        >
          <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-[#1E355E]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
              {isForex ? 'Ganti Pair Forex' : 'Ganti Token Aset'}
            </span>
            <span className="text-[10px] text-[#94A3B8]">
              {isForex ? 'Live Forex' : 'Spot Indodax'}
            </span>
          </div>
          <div className="space-y-1.5 max-h-72 overflow-y-auto no-scrollbar">
            {(isForex ? FOREX_PAIRS : MOBILE_COINS).map((item) => {
              const active = (isForex ? selectedForex : selectedCoin) === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handlePickAsset(item.code)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all border ${
                    active
                      ? 'bg-[#102040] border-[#0066FF] text-[#F8FAFC] shadow-sm shadow-[#0066FF]/15'
                      : 'bg-[#050B18]/80 border-[#1E355E] text-[#94A3B8] hover:bg-[#102040] hover:text-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {isForex ? (
                      <ForexPairLogo pair={item.code} size={24} />
                    ) : (
                      <CoinLogo coin={item.code} size={24} className="shrink-0" />
                    )}
                    <div className="text-left">
                      <div className="font-bold text-[#F8FAFC] leading-tight font-mono">
                        {item.pair}
                      </div>
                      <div className="text-[10px] text-[#94A3B8]">{item.name}</div>
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#0066FF] text-white flex items-center justify-center">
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
        className="app-bottom-nav fixed bottom-0 inset-x-0 z-50 lg:hidden bg-[#0A162E]/95 backdrop-blur-xl border-t border-[#1E355E] shadow-[0_-8px_32px_rgba(2,11,30,0.8)] safe-bottom"
      >
        <div
          className={`max-w-lg mx-auto px-1.5 pt-1.5 pb-1 grid gap-1 items-center ${
            isForex ? 'grid-cols-3' : 'grid-cols-5'
          }`}
        >
          {/* Menu Utama dengan Sliding Electric Blue Indicator */}
          <div
            className={`relative grid gap-1 ${
              isForex ? 'col-span-2 grid-cols-2' : 'col-span-4 grid-cols-4'
            }`}
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 bottom-0 left-0 px-0.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                isForex ? 'w-1/2' : 'w-1/4'
              }`}
              style={{ transform: `translateX(${activeIdx * 100}%)` }}
            >
              <div className="relative w-full h-full rounded-xl bg-[#102040] border border-[#0066FF]/60 shadow-inner">
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-6 h-1 rounded-full bg-[#38BDF8] shadow-[0_0_10px_rgba(0,102,255,0.9)]" />
              </div>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAssetSheetOpen(false);
                    if (onNavigate) onNavigate(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 min-h-[54px] select-none active:scale-95 ${
                    active ? 'text-[#38BDF8]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Icon
                    size={18}
                    className={`mb-1 transition-transform duration-300 ${
                      active ? 'text-[#38BDF8] -translate-y-0.5 scale-110' : 'text-[#94A3B8]'
                    }`}
                  />
                  <span
                    className={`text-[10px] leading-none tracking-tight transition-colors duration-200 ${
                      active ? 'font-bold text-[#F8FAFC]' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tombol Ganti Token / Pair Langsung di Bottom Navigation */}
          <button
            type="button"
            onClick={() => setAssetSheetOpen((prev) => !prev)}
            aria-expanded={assetSheetOpen}
            aria-label={isForex ? 'Ganti Pair Forex' : 'Ganti Token'}
            className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 min-h-[54px] select-none active:scale-95 border ${
              assetSheetOpen
                ? 'bg-[#0066FF] text-white border-[#0066FF] shadow-md shadow-[#0066FF]/35'
                : 'bg-[#102040]/90 text-[#F8FAFC] border-[#0066FF]/50 hover:border-[#38BDF8]'
            }`}
          >
            <div className="flex items-center gap-0.5 mb-1">
              {isForex ? (
                <ForexPairLogo pair={selectedForex} size={18} />
              ) : (
                <CoinLogo coin={selectedCoin} size={18} />
              )}
              <ChevronUp
                size={11}
                className={`transition-transform duration-200 ${
                  assetSheetOpen ? 'rotate-180 text-white' : 'text-[#38BDF8]'
                }`}
              />
            </div>
            <span
              className={`text-[10px] leading-none font-bold font-mono tracking-tight ${
                assetSheetOpen ? 'text-white' : 'text-[#38BDF8]'
              }`}
            >
              {isForex ? activeForexPair.pair : selectedCoin}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};

export default BottomNav;
