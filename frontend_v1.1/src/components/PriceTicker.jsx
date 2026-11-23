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
  ETH: {
    name: 'Ethereum',
    pair: 'ETH/IDR',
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
      <div className="animate-pulse h-28 bg-[#192231] rounded-2xl mb-6 border border-[#393329]"></div>
    );
  }

  if (!priceData) {
    return (
      <div className="bg-[#192231] p-5 rounded-2xl border border-[#393329] shadow-lg mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3 text-[#F1EEE7] text-sm">
          <CoinLogo coin={coinKey} size={32} />
          <span>Live Market ({meta.pair} - Indodax)</span>
        </div>
        <div className="text-[#C6A15B] text-xs font-medium">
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
    <div className="bg-[#192231] p-5 rounded-2xl border border-[#393329] shadow-lg mb-6">
      {/* Baris Atas: Status Live Real-Time (Emerald #0F6B50) + Tanggal & Jam Real-Time WIB */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#393329] text-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F6B50] border border-[#159A74]/50 text-[#F1EEE7] font-bold text-[11px]">
            <span className="w-2 h-2 rounded-full bg-[#F1EEE7] animate-ping"></span>
            LIVE REAL-TIME
          </span>
          <span className="text-[#9299A5] flex items-center gap-1.5">
            <Calendar size={13} className="text-[#C6A15B]" />
            <span className="text-[#F1EEE7] font-medium">{formatRealtimeDateWib(now)}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <span className="inline-flex items-center gap-1.5 bg-[#0B0D10] border border-[#393329] px-2.5 py-1 rounded-lg text-[#C6A15B] font-bold">
            <Clock size={13} className="text-[#C6A15B]" />
            {formatRealtimeTimeWib(now)} WIB
          </span>
          <span className="text-[11px] text-[#9299A5]">
            Data Indodax:{' '}
            <b className="text-[#F1EEE7]">{formatDataTimestampWib(priceData.timestamp)}</b>
          </span>
        </div>
      </div>

      {/* Baris Utama: Harga Spot Real-Time, Rentang 24h High/Low, & Volume 24h */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div className="flex items-center gap-4">
          <CoinLogo coin={coinKey} size={46} className="shrink-0 drop-shadow-md" />
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 text-xs font-bold rounded-full border bg-[#111827] text-[#C6A15B] border-[#393329]">
                {meta.pair}
              </span>
              <span className="text-[#9299A5] text-xs font-medium flex items-center gap-1">
                <CandlestickChart size={14} className="text-[#C6A15B]" /> Spot Market Indodax —{' '}
                {meta.name}
              </span>
            </div>
            <div className="text-2xl md:text-3xl font-bold text-[#F1EEE7] tracking-tight font-mono">
              Rp {priceDisplay}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 md:text-right border-t md:border-t-0 border-[#393329] pt-3 md:pt-0">
          <div>
            <div className="text-xs text-[#9299A5] mb-0.5">Rentang Harian (24h High / Low)</div>
            <div className="text-xs font-mono flex items-center md:justify-end gap-2">
              <span className="text-[#22c55e] inline-flex items-center gap-0.5 font-semibold">
                <ArrowUpRight size={13} /> Rp {highDisplay}
              </span>
              <span className="text-[#393329]">|</span>
              <span className="text-[#f87171] inline-flex items-center gap-0.5 font-semibold">
                <ArrowDownRight size={13} /> Rp {lowDisplay}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#9299A5] mb-0.5 flex items-center md:justify-end gap-1">
              <BarChart3 size={12} className="text-[#C6A15B]" /> Volume 24h
            </div>
            <div className="text-[#F1EEE7] font-mono text-sm font-semibold">IDR {volumeDisplay}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PriceTicker;
