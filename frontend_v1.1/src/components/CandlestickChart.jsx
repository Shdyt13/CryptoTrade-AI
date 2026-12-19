import React, { useState, useMemo, useCallback } from 'react';
import { useDailyCandles, usePrediction, useLatestPrice } from '../hooks/useRealtimeData';
import {
  CheckCircle2,
  AlertOctagon,
  Activity,
  TrendingUp,
  TrendingDown,
  Target,
  ShieldAlert,
  ArrowDownCircle,
  ArrowUpCircle,
  Layers,
} from 'lucide-react';
import { CoinLogo } from './CoinIcons';
import TradingViewCandlestick from './TradingViewCandlestick';

const HORIZONS = [
  { id: '1d', short: '1D', label: '1 Hari (LSTM)' },
  { id: '3d', short: '3D', label: '3 Hari (LSTM+XGB)' },
  { id: '7d', short: '7D', label: '7 Hari (TCN+XGB)' },
  { id: '30d', short: '30D', label: '30 Hari (TCN+XGB)' },
];

const formatIdr = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '-';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

const formatCompactIdr = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '-';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}M`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}Jt`;
  return Math.round(num).toLocaleString('id-ID');
};

const formatWibShort = (tsOrDate) => {
  if (!tsOrDate) return '';
  const d = new Date(tsOrDate);
  if (Number.isNaN(d.getTime())) return String(tsOrDate);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
  }).format(d);
};

const formatWibTime = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(/\./g, ':');
};

const CandlestickChart = ({ coin = 'ETH' }) => {
  const [selectedHorizon, setSelectedHorizon] = useState('1d');
  const [showEma, setShowEma] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showInterval, setShowInterval] = useState(true);
  const [hoveredBar, setHoveredBar] = useState(null);

  const coinKey = (coin || 'ETH').toUpperCase();

  // Muat 150 candle harian penuh agar pengguna bebas geser kiri/kanan/atas/bawah & zoom tanpa tombol rentang
  const { candles: rawCandles, validation, loading } = useDailyCandles(coinKey, 150);
  const activePred = usePrediction(selectedHorizon, coinKey);
  const { priceData } = useLatestPrice(coinKey);

  const candles = useMemo(() => (Array.isArray(rawCandles) ? rawCandles : []), [rawCandles]);
  const lastClosedCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const isDataValid = validation ? Boolean(validation.valid) : candles.length >= 14;

  // Bangun Live Running Candle (Real-Time) yang bergerak mulus setiap tick Indodax
  const liveCandle = useMemo(() => {
    const livePrice = Number(priceData?.price || 0);
    if (!livePrice || livePrice <= 0) return null;
    const open = lastClosedCandle
      ? Number(lastClosedCandle.close)
      : Number(priceData?.open || livePrice);
    const high = Math.max(open, livePrice, Number(priceData?.high || livePrice));
    const low = Math.min(open, livePrice, Number(priceData?.low || livePrice));
    const avgHistVol =
      candles.length > 0
        ? candles.slice(-7).reduce((acc, c) => acc + Number(c.volume || 0), 0) /
          Math.min(7, candles.length)
        : 0;

    // Pastikan timestamp live candle selalu tepat +1 hari setelah candle terakhir yang tertutup
    const lastMs = lastClosedCandle
      ? Date.parse(lastClosedCandle.timestamp || lastClosedCandle.wib_date)
      : Date.parse(priceData?.timestamp || '');
    if (!Number.isFinite(lastMs)) return null;
    const liveTimeSec = Math.floor(lastMs / 1000) + (lastClosedCandle ? 86400 : 0);

    return {
      time: liveTimeSec,
      open,
      high,
      low,
      close: livePrice,
      volume: avgHistVol * 0.85,
      isLive: true,
      timestamp: priceData?.timestamp || new Date(liveTimeSec * 1000).toISOString(),
    };
  }, [priceData, lastClosedCandle, candles]);

  const chartBars = useMemo(() => {
    const list = [];
    for (const c of candles) {
      const ms = Date.parse(c.timestamp || c.wib_date);
      if (!Number.isFinite(ms)) continue;
      list.push({
        time: Math.floor(ms / 1000),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume || 0),
        timestamp: c.timestamp || c.wib_date,
        isLive: false,
      });
    }
    if (liveCandle) list.push(liveCandle);
    return list;
  }, [candles, liveCandle]);

  const hasProj = Boolean(
    activePred && !activePred.prediction_blocked && Number(activePred.predicted_price) > 0
  );

  const strategyLevels = useMemo(() => {
    if (!hasProj) return {};
    return {
      predCloseVal: Number(activePred.predicted_price) || null,
      autoBuyVal: Number(activePred.auto_buy_price) || null,
      autoSellVal: Number(activePred.auto_sell_price) || null,
      stopLossVal: Number(activePred.stop_loss_price) || null,
      upperBoundVal: Number(activePred.upper_bound) || null,
      lowerBoundVal: Number(activePred.lower_bound) || null,
    };
  }, [hasProj, activePred]);

  const handleHoverBar = useCallback((bar) => {
    setHoveredBar(bar);
  }, []);

  const displayCandle =
    hoveredBar || liveCandle || (chartBars.length > 0 ? chartBars[chartBars.length - 1] : null);
  const displayPct =
    displayCandle && displayCandle.open > 0
      ? ((displayCandle.close - displayCandle.open) / displayCandle.open) * 100
      : 0;
  const isDisplayUp = displayPct >= 0;

  const targetPredLabel =
    activePred && activePred.target_time ? formatWibShort(activePred.target_time) : '';
  const startPredLabel =
    activePred && (activePred.start_prediction_at || activePred.created_at)
      ? formatWibShort(activePred.start_prediction_at || activePred.created_at)
      : '';
  const lastClosedLabel = lastClosedCandle
    ? formatWibShort(lastClosedCandle.timestamp || lastClosedCandle.wib_date)
    : '-';

  const decision = (activePred?.decision || 'HOLD').toUpperCase();
  const decisionColor =
    decision === 'BUY'
      ? 'bg-[#0F6B50] text-[#F8FAFC] border-[#159A74]'
      : decision === 'SELL'
      ? 'bg-rose-950/80 text-rose-300 border-rose-700/70'
      : 'bg-[#0066FF]/20 text-[#38BDF8] border-[#0066FF]/70';

  return (
    <div className="bg-[#0A162E] p-3.5 sm:p-5 rounded-2xl border border-[#1E355E] mb-6 sm:mb-8 shadow-xl">
      {/* Header Terminal — Pair, Live Badge, Horizon & Toggle Indikator (tanpa opsi rentang) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-[#1E355E]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CoinLogo coin={coinKey} size={22} className="shrink-0" />
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <span>{coinKey}/IDR</span>
              <span className="text-[#94A3B8] font-normal hidden sm:inline">•</span>
              <span className="text-[#38BDF8] text-xs sm:text-sm font-semibold">
                Live Candlestick &amp; AI Strategy Terminal
              </span>
            </h2>
            {liveCandle && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0F6B50]/90 border border-[#159A74] text-[#F8FAFC] text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-ping" />
                LIVE {formatWibTime(liveCandle.timestamp)} WIB
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1.5 text-[11px] sm:text-xs">
            {isDataValid ? (
              <span className="text-[#22c55e] flex items-center gap-1 font-medium">
                <CheckCircle2 size={13} className="shrink-0" /> Closed OHLCV s/d {lastClosedLabel} + Live Tick Indodax
              </span>
            ) : (
              <span className="text-rose-400 flex items-center gap-1 font-medium">
                <AlertOctagon size={13} className="shrink-0" /> Variabel Daily Belum Lengkap
              </span>
            )}
            {startPredLabel && targetPredLabel && (
              <span className="text-[10.5px] font-mono bg-[#050B18] border border-[#1E355E] px-2 py-0.5 rounded-lg text-[#94A3B8]">
                Siklus: <b className="text-[#F8FAFC]">{startPredLabel}</b> &rarr;{' '}
                <b className="text-[#38BDF8]">{targetPredLabel}</b>
              </span>
            )}
          </div>
        </div>

        {/* Horizon Selector & Toggle Indikator */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-1">
            {HORIZONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setSelectedHorizon(h.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
                  selectedHorizon === h.id
                    ? 'bg-[#0066FF] text-white shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
                }`}
              >
                <span className="sm:hidden">{h.short}</span>
                <span className="hidden sm:inline">{h.label}</span>
              </button>
            ))}
          </div>

          <div className="flex bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-0.5">
            <button
              type="button"
              onClick={() => setShowEma((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                showEma ? 'bg-[#102040] text-[#F5D08A]' : 'text-[#94A3B8]'
              }`}
            >
              EMA
            </button>
            <button
              type="button"
              onClick={() => setShowInterval((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                showInterval ? 'bg-[#102040] text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              80%
            </button>
            <button
              type="button"
              onClick={() => setShowVolume((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                showVolume ? 'bg-[#102040] text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              Vol
            </button>
          </div>
        </div>
      </div>

      {/* Live OHLCV HUD Strip */}
      {displayCandle && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-[#050B18] border border-[#1E355E]/90 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 text-[#38BDF8] font-bold font-sans text-[11px]">
              <Activity size={12} />
              {displayCandle.isLive ? 'LIVE CANDLE' : formatWibShort(displayCandle.timestamp)}
            </span>
            <span className="text-[#94A3B8]">
              O <b className="text-[#F8FAFC]">{formatIdr(displayCandle.open)}</b>
            </span>
            <span className="text-[#94A3B8]">
              H <b className="text-[#22c55e]">{formatIdr(displayCandle.high)}</b>
            </span>
            <span className="text-[#94A3B8]">
              L <b className="text-rose-400">{formatIdr(displayCandle.low)}</b>
            </span>
            <span className="text-[#94A3B8]">
              C{' '}
              <b className={isDisplayUp ? 'text-[#22c55e]' : 'text-rose-400'}>
                {formatIdr(displayCandle.close)}
              </b>
            </span>
            <span
              className={`inline-flex items-center gap-0.5 font-bold ${
                isDisplayUp ? 'text-[#22c55e]' : 'text-rose-400'
              }`}
            >
              {isDisplayUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {isDisplayUp ? '+' : ''}
              {displayPct.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center gap-3 text-[10px]">
            {showEma && (
              <>
                <span className="flex items-center gap-1 text-[#F5D08A]">
                  <span className="w-2.5 h-0.5 bg-[#F5D08A] inline-block" /> EMA 7
                </span>
                <span className="flex items-center gap-1 text-[#38BDF8]">
                  <span className="w-2.5 h-0.5 bg-[#38BDF8] inline-block" /> EMA 20
                </span>
              </>
            )}
            {showInterval && (
              <span className="flex items-center gap-1 text-[#38BDF8]">
                <span className="w-2.5 h-0.5 border-b border-dotted border-[#0066FF] inline-block" />{' '}
                Batas 80%
              </span>
            )}
          </div>
        </div>
      )}

      {/* Kanvas Grafik Candlestick Interaktif (TradingView Lightweight Charts) */}
      {loading && chartBars.length === 0 ? (
        <div className="h-80 sm:h-[420px] flex items-center justify-center text-[#94A3B8] text-xs animate-pulse">
          Memuat terminal candlestick real-time...
        </div>
      ) : !isDataValid ? (
        <div className="mt-4 p-5 sm:p-6 rounded-xl bg-[#050B18] border border-[#1E355E] text-center">
          <p className="text-xs text-[#94A3B8]">
            Data harian belum memiliki seluruh variabel wajib (
            <b className="text-[#F8FAFC]">open, high, low, close, volume</b>) yang valid.
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <TradingViewCandlestick
            chartKey={`crypto-${coinKey}`}
            bars={chartBars}
            strategyLevels={strategyLevels}
            showEma={showEma}
            showVolume={showVolume}
            showInterval={showInterval}
            precision={0}
            minMove={1}
            priceFormatter={formatCompactIdr}
            timeVisible={false}
            onHoverBar={handleHoverBar}
          />
        </div>
      )}

      {/* Panel Level Strategi Trading AI */}
      {hasProj && (
        <div className="mt-3.5 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="col-span-2 lg:col-span-1 bg-[#102040] border border-[#1E355E] rounded-xl p-2.5 flex items-center justify-between lg:flex-col lg:items-start lg:justify-center gap-1">
            <span className="text-[10.5px] text-[#94A3B8] flex items-center gap-1">
              <Layers size={12} className="text-[#38BDF8]" /> Sinyal ({selectedHorizon.toUpperCase()})
            </span>
            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${decisionColor}`}>
              {decision}
            </span>
          </div>

          <div className="bg-[#102040] border border-[#0066FF]/50 rounded-xl p-2.5">
            <div className="text-[10px] text-[#38BDF8] font-semibold flex items-center gap-1">
              <Target size={11} /> Target Prediksi AI
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.predCloseVal)}
            </div>
          </div>

          <div className="bg-[#102040] border border-[#1E355E] rounded-xl p-2.5">
            <div className="text-[10px] text-[#EAB308] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={11} /> Auto Buy Zone
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.autoBuyVal)}
            </div>
          </div>

          <div className="bg-[#102040] border border-[#0F6B50] rounded-xl p-2.5">
            <div className="text-[10px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={11} /> Auto Sell (TP)
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.autoSellVal)}
            </div>
          </div>

          <div className="bg-[#102040] border border-rose-900/70 rounded-xl p-2.5">
            <div className="text-[10px] text-rose-400 font-semibold flex items-center gap-1">
              <ShieldAlert size={11} /> Stop Loss Guard
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.stopLossVal)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CandlestickChart;
