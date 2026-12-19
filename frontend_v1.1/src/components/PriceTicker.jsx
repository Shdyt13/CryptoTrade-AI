import React, { useEffect, useState } from 'react';
import { useLatestPrice } from '../hooks/useRealtimeData';
import {
  CandlestickChart,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Calendar,
} from 'lucide-react';
import { CoinLogo } from './CoinIcons';

const COIN_META = {
  BTC: {
    name: 'Bitcoin',
    pair: 'BTC/IDR',
  },
  ETH: {
    name: 'Ethereum',
    pair: 'ETH/IDR',
  },
  SOL: {
    name: 'Solana',
    pair: 'SOL/IDR',
  },
  SUI: {
    name: 'Sui Network',
    pair: 'SUI/IDR',
  },
};

const formatRealtimeDateWib = (dateObj) => {
  if (!dateObj || isNaN(dateObj.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dateObj);
};

const formatRealtimeTimeWib = (dateObj) => {
  if (!dateObj || isNaN(dateObj.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(dateObj)
    .replace(/\./g, ':');
};

const formatDataTimestampWib = (ts) => {
  const d = ts ? new Date(ts) : new Date();
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(validDate);
  const timePart = formatRealtimeTimeWib(validDate);
  return `${datePart}, ${timePart} WIB`;
};

const PriceTicker = ({ coin = 'ETH' }) => {
  const coinKey = (coin || 'ETH').toUpperCase();
  const meta = COIN_META[coinKey] || COIN_META.ETH;
  const { priceData, loading } = useLatestPrice(coinKey);

  // Jam & Tanggal Real-Time yang berdetak setiap 1 detik
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="animate-pulse h-28 bg-[#102040] rounded-2xl mb-6 border border-[#1E355E]"></div>
    );
  }

  if (!priceData) {
    return (
      <div className="bg-[#102040] p-5 rounded-2xl border border-[#1E355E] shadow-lg mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3 text-[#F8FAFC] text-sm">
          <CoinLogo coin={coinKey} size={32} />
          <span>Live Market ({meta.pair} - Indodax)</span>
        </div>
        <div className="text-[#38BDF8] text-xs font-medium">
          Menunggu data harga {coinKey} ({formatRealtimeTimeWib(now)} WIB)...
        </div>
      </div>
    );
  }

  const priceDisplay =
    typeof priceData?.price === 'number'
      ? priceData.price.toLocaleString('id-ID')
      : priceData?.price != null
      ? String(priceData.price)
      : '0';

  const highDisplay =
    typeof priceData?.high === 'number' ? priceData.high.toLocaleString('id-ID') : '-';
  const lowDisplay =
    typeof priceData?.low === 'number' ? priceData.low.toLocaleString('id-ID') : '-';

  const volumeValue = typeof priceData?.volume === 'number' ? priceData.volume : 0;
  const volumeDisplay =
    volumeValue >= 1_000_000_000
      ? `${(volumeValue / 1_000_000_000).toFixed(2)} Miliar`
      : `${(volumeValue / 1_000_000).toFixed(2)} Juta`;

  return (
    <div className="bg-[#102040] p-3.5 sm:p-5 rounded-2xl border border-[#1E355E] shadow-lg mb-5 sm:mb-6">
      {/* Baris Atas: Status Live Real-Time (Emerald #0F6B50) + Tanggal & Jam Real-Time WIB */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#1E355E] text-xs">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F6B50] border border-[#159A74]/50 text-[#F8FAFC] font-bold text-[10.5px] sm:text-[11px] shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#F8FAFC] animate-ping"></span>
            LIVE REAL-TIME
          </span>
          <span className="inline-flex sm:hidden items-center gap-1.5 bg-[#050B18] border border-[#1E355E] px-2.5 py-0.5 rounded-lg text-[#38BDF8] font-mono font-bold text-[11px]">
            <Clock size={12} className="text-[#38BDF8]" />
            {formatRealtimeTimeWib(now)} WIB
          </span>
          <span className="text-[#94A3B8] flex items-center gap-1.5 text-[11px] sm:text-xs">
            <Calendar size={13} className="text-[#38BDF8] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">{formatRealtimeDateWib(now)}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-xs">
          <span className="hidden sm:inline-flex items-center gap-1.5 bg-[#050B18] border border-[#1E355E] px-2.5 py-1 rounded-lg text-[#38BDF8] font-bold">
            <Clock size={13} className="text-[#38BDF8]" />
            {formatRealtimeTimeWib(now)} WIB
          </span>
          <span className="text-[10.5px] sm:text-[11px] text-[#94A3B8]">
            Data Indodax:{' '}
            <b className="text-[#F8FAFC]">{formatDataTimestampWib(priceData.timestamp)}</b>
          </span>
        </div>
      </div>

      {/* Baris Utama: Harga Spot Real-Time, Rentang 24h High/Low, & Volume 24h */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <CoinLogo coin={coinKey} size={42} className="shrink-0 drop-shadow-md sm:w-12 sm:h-12" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
              <span className="px-2 py-0.5 text-[11px] sm:text-xs font-bold rounded-full border bg-[#0A162E] text-[#38BDF8] border-[#1E355E]">
                {meta.pair}
              </span>
              <span className="text-[#94A3B8] text-[11px] sm:text-xs font-medium flex items-center gap-1 truncate">
                <CandlestickChart size={13} className="text-[#38BDF8] shrink-0" />
                <span className="truncate">Spot Indodax — {meta.name}</span>
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] tracking-tight font-mono tabular-nums">
              Rp {priceDisplay}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-wrap gap-3 sm:gap-6 md:text-right border-t md:border-t-0 border-[#1E355E] pt-3 md:pt-0">
          <div className="bg-[#0A162E]/70 md:bg-transparent p-2.5 md:p-0 rounded-xl border border-[#1E355E]/70 md:border-0">
            <div className="text-[11px] sm:text-xs text-[#94A3B8] mb-1">Rentang Harian (24h High / Low)</div>
            <div className="text-xs font-mono flex flex-wrap items-center md:justify-end gap-x-2 gap-y-1 tabular-nums">
              <span className="text-[#22c55e] inline-flex items-center gap-0.5 font-semibold">
                <ArrowUpRight size={13} /> Rp {highDisplay}
              </span>
              <span className="text-[#1E355E]">|</span>
              <span className="text-[#f87171] inline-flex items-center gap-0.5 font-semibold">
                <ArrowDownRight size={13} /> Rp {lowDisplay}
              </span>
            </div>
          </div>
          <div className="bg-[#0A162E]/70 md:bg-transparent p-2.5 md:p-0 rounded-xl border border-[#1E355E]/70 md:border-0">
            <div className="text-[11px] sm:text-xs text-[#94A3B8] mb-1 flex items-center md:justify-end gap-1">
              <BarChart3 size={12} className="text-[#38BDF8]" /> Volume 24h
            </div>
            <div className="text-[#F8FAFC] font-mono text-sm font-semibold tabular-nums">
              IDR {volumeDisplay}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PriceTicker;
