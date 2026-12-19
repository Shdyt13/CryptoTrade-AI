import {
  LayoutDashboard,
  CandlestickChart,
  TrendingUp,
  Cpu,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Prediksi', fullLabel: 'Ringkasan & Prediksi', icon: LayoutDashboard },
  { id: 'chart', label: 'Grafik', fullLabel: 'Grafik Candlestick', icon: CandlestickChart },
  { id: 'analytics', label: 'Analitik', fullLabel: 'Aktual vs Prediksi', icon: TrendingUp },
  { id: 'intelligence', label: 'Intelijen', fullLabel: 'Market Intelligence', icon: Cpu },
];

export const FOREX_NAV_ITEMS = [
  { id: 'overview', label: 'Prediksi', fullLabel: 'Ringkasan & Prediksi', icon: LayoutDashboard },
  { id: 'chart', label: 'Grafik', fullLabel: 'Grafik Candlestick', icon: CandlestickChart },
];

export const FOREX_PAIRS = [
  { code: 'EURUSD', name: 'Euro / USD', pair: 'EUR/USD' },
  { code: 'GBPUSD', name: 'Pound / USD', pair: 'GBP/USD' },
  { code: 'USDJPY', name: 'USD / Yen', pair: 'USD/JPY' },
  { code: 'XAUUSD', name: 'Gold Spot / USD', pair: 'XAU/USD' },
  { code: 'AUDUSD', name: 'Aussie / USD', pair: 'AUD/USD' },
  { code: 'USDCAD', name: 'USD / CAD', pair: 'USD/CAD' },
];
