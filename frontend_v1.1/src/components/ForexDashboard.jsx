import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownCircle,
  ArrowDownRight,
  ArrowUpCircle,
  ArrowUpRight,
  Calendar,
  CandlestickChart as CandleIcon,
  Clock,
  Cpu,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { API_URL } from '../hooks/useRealtimeData';
import TradingViewCandlestick from './TradingViewCandlestick';
import { ForexPairLogo } from './CoinIcons';

const INSTRUMENTS = [
  { code: 'EURUSD', label: 'EUR/USD', name: 'Euro / US Dollar', decimals: 5 },
  { code: 'GBPUSD', label: 'GBP/USD', name: 'British Pound / USD', decimals: 5 },
  { code: 'USDJPY', label: 'USD/JPY', name: 'US Dollar / Japanese Yen', decimals: 3 },
  { code: 'XAUUSD', label: 'XAU/USD', name: 'Gold Spot / US Dollar', decimals: 2 },
  { code: 'AUDUSD', label: 'AUD/USD', name: 'Australian Dollar / USD', decimals: 5 },
  { code: 'USDCAD', label: 'USD/CAD', name: 'US Dollar / Canadian Dollar', decimals: 5 },
];

const STRATEGIES = [
  {
    id: 'scalping',
    label: 'Scalping',
    badge: 'Hybrid Ridge + GBDT',
    timeframes: ['1m', '5m'],
    defaultTf: '5m',
  },
  {
    id: 'day_trading',
    label: 'Day Trading',
    badge: 'Intraday Ensemble AI',
    timeframes: ['15m', '1h'],
    defaultTf: '15m',
  },
  {
    id: 'swing_trading',
    label: 'Swing Trading',
    badge: 'Multi-Horizon Regime AI',
    timeframes: ['4h', '1d'],
    defaultTf: '4h',
  },
];

const ALL_HORIZONS = [
  { tf: '1m', strategy: 'scalping', label: '1m', group: 'Scalping' },
  { tf: '5m', strategy: 'scalping', label: '5m', group: 'Scalping' },
  { tf: '15m', strategy: 'day_trading', label: '15m', group: 'Day' },
  { tf: '1h', strategy: 'day_trading', label: '1h', group: 'Day' },
  { tf: '4h', strategy: 'swing_trading', label: '4h', group: 'Swing' },
  { tf: '1d', strategy: 'swing_trading', label: '1d', group: 'Swing' },
];

const DECISION_STYLES = {
  BUY: 'bg-[#0F6B50] text-[#F8FAFC] border-[#159A74]',
  HOLD: 'bg-[#0066FF]/20 text-[#38BDF8] border-[#0066FF]/70',
  SELL: 'bg-rose-950/80 text-rose-300 border-rose-700/70',
};

const formatFx = (value, instrument = 'EURUSD') => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const meta = INSTRUMENTS.find((i) => i.code === instrument) || INSTRUMENTS[0];
  return num.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, meta.decimals),
    maximumFractionDigits: meta.decimals,
  });
};

const formatIdr = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

const formatWibDate = (dateObj) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dateObj);

const formatWibTime = (dateObj) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(dateObj)
    .replace(/\./g, ':');

const formatBarLabel = (ts, timeframe) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  if (timeframe === '1d') {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
    }).format(d);
  }
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(/\./g, ':');
};

/**
 * Hook WebSocket real-time: hanya memperbarui state saat harga/candle berubah atau terbentuk candle baru.
 */
const useForexStream = (instrument, strategy, timeframe) => {
  const [streamState, setStreamState] = useState({
    key: '',
    market: null,
    error: '',
  });
  const lastFingerprintRef = useRef('');
  const streamKey = `${instrument}|${strategy}|${timeframe}`;

  useEffect(() => {
    let active = true;
    let reconnectTimer;
    let permanentError = false;
    let socket;

    lastFingerprintRef.current = '';

    const connect = () => {
      const wsBase = API_URL.replace(/^http/, 'ws').replace(/\/+$/, '');
      const params = new URLSearchParams({ strategy, timeframe });
      socket = new WebSocket(`${wsBase}/ws/forex/${instrument}?${params.toString()}`);

      socket.onmessage = (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.status === 'error') {
            permanentError = true;
            setStreamState({
              key: streamKey,
              market: null,
              error: payload.detail || 'Data market tidak tersedia',
            });
            socket.close();
            return;
          }
          const latest = payload.latest || {};
          const pred = payload.prediction || {};
          const barCount = Array.isArray(payload.bars) ? payload.bars.length : 0;
          const fp = [
            streamKey,
            barCount,
            latest.timestamp,
            latest.open,
            latest.high,
            latest.low,
            latest.close,
            payload.idr_value_per_base,
            pred.predicted_price,
            pred.decision,
          ].join('|');

          if (fp !== lastFingerprintRef.current) {
            lastFingerprintRef.current = fp;
            setStreamState({ key: streamKey, market: payload, error: '' });
          }
        } catch {
          permanentError = true;
          setStreamState({
            key: streamKey,
            market: null,
            error: 'Respons market data tidak valid',
          });
          socket.close();
        }
      };

      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (active && !permanentError) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      active = false;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [instrument, strategy, timeframe, streamKey]);

  const isCurrent = streamState.key === streamKey;
  return {
    market: isCurrent ? streamState.market : null,
    error: isCurrent ? streamState.error : '',
    loading: !isCurrent,
  };
};

const ForexPredictionCard = ({
  instrument,
  strategyMeta,
  timeframe,
  onTimeframeChange,
  market,
  loading,
  error,
  isSelected,
  onSelectStrategy,
}) => {
  const pred = market?.prediction;
  const ready = pred && pred.status === 'ready';

  if (loading && !market) {
    return (
      <div className="bg-[#102040] p-4 rounded-2xl border border-[#1E355E] animate-pulse h-72 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="h-4 bg-[#0A162E] w-1/2 rounded" />
          <div className="h-7 bg-[#0A162E] w-2/3 rounded" />
        </div>
        <div className="h-20 bg-[#0A162E] w-full rounded-xl" />
      </div>
    );
  }

  if (error && !market) {
    return (
      <div className="bg-[#102040] p-4 rounded-2xl border border-rose-900/60 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-[#F8FAFC]">{strategyMeta.label}</h3>
          <span className="text-[10px] font-mono text-rose-300 bg-rose-950/60 px-2 py-0.5 rounded">
            OFFLINE
          </span>
        </div>
        <div className="text-xs text-rose-200 flex items-start gap-2 bg-[#050B18] p-3 rounded-xl border border-rose-900/50">
          <AlertTriangle size={14} className="shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  const decision = (pred?.decision || 'HOLD').toUpperCase();
  const badgeStyle = DECISION_STYLES[decision] || DECISION_STYLES.HOLD;
  const changePct = Number(pred?.change_percent ?? 0);
  const isBull = changePct >= 0;
  const buyScore = Math.round(Number(pred?.buy_score ?? 33));
  const holdScore = Math.round(Number(pred?.hold_score ?? 34));
  const sellScore = Math.round(Number(pred?.sell_score ?? 33));
  const regime = pred?.market_regime || {};

  return (
    <div
      onClick={onSelectStrategy}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onSelectStrategy();
      }}
      className={`text-left bg-[#102040] p-4 rounded-2xl border transition-all flex flex-col justify-between shadow-lg cursor-pointer ${
        isSelected
          ? 'border-[#0066FF] ring-1 ring-[#0066FF]/40 shadow-[#0066FF]/10'
          : 'border-[#1E355E] hover:border-[#0066FF]/70'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h3 className="text-[#F8FAFC] font-bold text-sm flex items-center gap-2">
            <CandleIcon size={16} className="text-[#38BDF8] shrink-0" />
            <span>{strategyMeta.label}</span>
            {isSelected && (
              <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#0066FF] text-white">
                Aktif di Grafik
              </span>
            )}
          </h3>
          <div
            className="flex bg-[#050B18] p-0.5 rounded-lg border border-[#1E355E] gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {strategyMeta.timeframes.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                  timeframe === tf
                    ? 'bg-[#0066FF] text-white'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#94A3B8] mb-2.5">
          <span className="flex items-center gap-1.5 truncate">
            <Cpu size={12} className="text-[#38BDF8] shrink-0" />
            <span className="truncate">{strategyMeta.badge}</span>
          </span>
          <span className="text-[9.5px] font-mono text-[#38BDF8] bg-[#050B18] px-1.5 py-0.5 rounded border border-[#1E355E] shrink-0">
            {regime.market_trend || 'ANALYZING'} · {regime.volatility_regime || 'MED'}
          </span>
        </div>

        <div className="bg-[#050B18] p-3.5 rounded-xl border border-[#1E355E]">
          <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-1">
            <span className="flex items-center gap-1">
              <Target size={12} className="text-[#38BDF8]" /> Prediksi Target ({timeframe})
            </span>
            {ready && (
              <span
                className={`font-bold flex items-center gap-0.5 font-mono ${
                  isBull ? 'text-[#22c55e]' : 'text-[#f87171]'
                }`}
              >
                {isBull ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {isBull ? '+' : ''}
                {changePct.toFixed(3)}%
              </span>
            )}
          </div>

          <div className="text-xl sm:text-2xl font-bold text-[#F8FAFC] font-mono tabular-nums">
            {ready ? formatFx(pred.predicted_price, instrument) : '—'}
          </div>

          {ready && pred.predicted_idr && (
            <div className="text-[11px] font-mono text-[#38BDF8] mt-0.5">
              ≈ {formatIdr(pred.predicted_idr)} / unit
            </div>
          )}

          {ready && pred.lower_bound != null && pred.upper_bound != null && (
            <div className="mt-2 pt-2 border-t border-[#1E355E]/70 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono">
              <span className="text-[#94A3B8]">Interval 80%:</span>
              <span className="text-[#F8FAFC] tabular-nums">
                {formatFx(pred.lower_bound, instrument)} – {formatFx(pred.upper_bound, instrument)}
              </span>
            </div>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <div className="bg-[#0A162E] border border-[#1E355E] rounded-xl p-2">
            <div className="text-[9.5px] text-[#EAB308] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={10} /> Auto Buy
            </div>
            <div className="text-[11px] font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums truncate">
              {ready ? formatFx(pred.auto_buy_price, instrument) : '—'}
            </div>
          </div>
          <div className="bg-[#0A162E] border border-[#0F6B50] rounded-xl p-2">
            <div className="text-[9.5px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={10} /> Auto Sell
            </div>
            <div className="text-[11px] font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums truncate">
              {ready ? formatFx(pred.auto_sell_price, instrument) : '—'}
            </div>
          </div>
          <div className="bg-[#0A162E] border border-rose-900/70 rounded-xl p-2">
            <div className="text-[9.5px] text-rose-400 font-semibold flex items-center gap-1">
              <ShieldAlert size={10} /> Stop Loss
            </div>
            <div className="text-[11px] font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums truncate">
              {ready ? formatFx(pred.stop_loss_price, instrument) : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3.5 pt-3 border-t border-[#1E355E]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] text-[#94A3B8] flex items-center gap-1">
            <ShieldCheck size={12} className="text-[#38BDF8]" />
            Saran AI (Signal Strength):
          </span>
          <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${badgeStyle}`}>
            {decision}
          </span>
        </div>

        <div className="w-full h-2 bg-[#050B18] border border-[#1E355E] rounded-full overflow-hidden flex my-1.5">
          <div
            style={{ width: `${buyScore}%` }}
            className="bg-[#0F6B50] h-full transition-all duration-300"
          />
          <div
            style={{ width: `${holdScore}%` }}
            className="bg-[#0066FF] h-full transition-all duration-300"
          />
          <div
            style={{ width: `${sellScore}%` }}
            className="bg-rose-600 h-full transition-all duration-300"
          />
        </div>

        <div className="flex justify-between text-[10.5px] font-mono">
          <span className="text-[#22c55e] font-semibold">Buy {buyScore}%</span>
          <span className="text-[#38BDF8] font-semibold">Hold {holdScore}%</span>
          <span className="text-[#f87171] font-semibold">Sell {sellScore}%</span>
        </div>

        {ready && (
          <div className="mt-2 pt-2 border-t border-[#1E355E]/60 flex items-center justify-between text-[10px] font-mono text-[#94A3B8]">
            <span>
              R/R: <b className="text-[#38BDF8]">{pred.risk_reward_ratio}x</b>
            </span>
            <span>
              WF Dir Acc:{' '}
              <b className="text-[#22c55e]">{pred.walk_forward?.directional_accuracy ?? 0}%</b>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Terminal Grafik Candlestick Forex TradingView (Pan/Zoom bebas, tanpa tombol rentang bar)
 */
const ForexCandlestickTerminal = ({
  instrument,
  activeStrategy,
  activeTimeframe,
  market,
  loading,
  error,
  onSelectHorizon,
}) => {
  const [showEma, setShowEma] = useState(true);
  const [showInterval, setShowInterval] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [hoveredBar, setHoveredBar] = useState(null);

  const instMeta = INSTRUMENTS.find((i) => i.code === instrument) || INSTRUMENTS[0];
  const stratMeta = STRATEGIES.find((s) => s.id === activeStrategy) || STRATEGIES[0];
  const pred = market?.prediction?.status === 'ready' ? market.prediction : null;

  const bars = useMemo(() => (Array.isArray(market?.bars) ? market.bars : []), [market]);

  const strategyLevels = useMemo(() => {
    if (!pred) return {};
    return {
      predCloseVal: Number(pred.predicted_price) || null,
      autoBuyVal: Number(pred.auto_buy_price) || null,
      autoSellVal: Number(pred.auto_sell_price) || null,
      stopLossVal: Number(pred.stop_loss_price) || null,
      upperBoundVal: Number(pred.upper_bound) || null,
      lowerBoundVal: Number(pred.lower_bound) || null,
    };
  }, [pred]);

  const handleCrosshair = useCallback((pt) => {
    setHoveredBar(pt);
  }, []);

  const priceFormatter = useCallback(
    (val) => formatFx(val, instrument),
    [instrument]
  );

  const latestBar = bars.length > 0 ? bars[bars.length - 1] : null;
  const displayBar = hoveredBar || latestBar;
  const displayPct =
    displayBar && Number(displayBar.open) > 0
      ? ((Number(displayBar.close) - Number(displayBar.open)) / Number(displayBar.open)) * 100
      : 0;
  const isUp = displayPct >= 0;
  const decision = (pred?.decision || 'HOLD').toUpperCase();
  const decisionStyle = DECISION_STYLES[decision] || DECISION_STYLES.HOLD;

  return (
    <div className="bg-[#0A162E] p-3.5 sm:p-5 rounded-2xl border border-[#1E355E] shadow-xl">
      {/* Header Terminal + Pemilih Horizon Candlestick */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-[#1E355E]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ForexPairLogo pair={instrument} size={24} />
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <span>{instMeta.label}</span>
              <span className="text-[#94A3B8] font-normal hidden sm:inline">•</span>
              <span className="text-[#38BDF8] text-xs sm:text-sm font-semibold">
                Grafik Candlestick &amp; Strategi {stratMeta.label} ({activeTimeframe})
              </span>
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0F6B50]/90 border border-[#159A74] text-[#F8FAFC] text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-ping" />
              LIVE REAL-TIME
            </span>
          </div>
          <p className="text-[11px] text-[#94A3B8] mt-1">
            Menampilkan garis strategi khusus <b className="text-[#38BDF8]">{stratMeta.label}</b>{' '}
            (Auto Buy, Target AI, Auto Sell &amp; Stop Loss) · Feed:{' '}
            <b className="text-[#F8FAFC]">{market?.provider || '—'}</b>
          </p>
        </div>

        {/* Pilihan Horizon Candlestick (1m, 5m, 15m, 1h, 4h, 1d) + Toggle Overlay */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-1">
            {ALL_HORIZONS.map((h) => {
              const active = activeTimeframe === h.tf && activeStrategy === h.strategy;
              return (
                <button
                  key={`${h.strategy}-${h.tf}`}
                  type="button"
                  onClick={() => onSelectHorizon(h.strategy, h.tf)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0066FF] text-white shadow-sm'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
                  }`}
                >
                  {h.label}
                  <span className="ml-1 text-[9px] font-sans opacity-75 hidden md:inline">
                    {h.group}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex bg-[#050B18] p-1 rounded-xl border border-[#1E355E] gap-0.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowEma((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                showEma ? 'bg-[#102040] text-[#F5D08A]' : 'text-[#94A3B8]'
              }`}
            >
              EMA
            </button>
            <button
              type="button"
              onClick={() => setShowInterval((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                showInterval ? 'bg-[#102040] text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              80%
            </button>
            <button
              type="button"
              onClick={() => setShowVolume((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                showVolume ? 'bg-[#102040] text-[#38BDF8]' : 'text-[#94A3B8]'
              }`}
            >
              Vol
            </button>
          </div>
        </div>
      </div>

      {/* Live OHLCV HUD Bar */}
      {displayBar && (
        <div className="mt-3 mb-3 px-3 py-2 rounded-xl bg-[#050B18] border border-[#1E355E]/90 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 text-[#38BDF8] font-bold font-sans text-[11px]">
              <Activity size={12} />
              {hoveredBar
                ? formatBarLabel(hoveredBar.rawTimestamp || hoveredBar.time * 1000, activeTimeframe)
                : 'LIVE CANDLE'}
            </span>
            <span className="text-[#94A3B8]">
              O <b className="text-[#F8FAFC]">{formatFx(displayBar.open, instrument)}</b>
            </span>
            <span className="text-[#94A3B8]">
              H <b className="text-[#22c55e]">{formatFx(displayBar.high, instrument)}</b>
            </span>
            <span className="text-[#94A3B8]">
              L <b className="text-rose-400">{formatFx(displayBar.low, instrument)}</b>
            </span>
            <span className="text-[#94A3B8]">
              C{' '}
              <b className={isUp ? 'text-[#22c55e]' : 'text-rose-400'}>
                {formatFx(displayBar.close, instrument)}
              </b>
            </span>
            <span
              className={`inline-flex items-center gap-0.5 font-bold ${
                isUp ? 'text-[#22c55e]' : 'text-rose-400'
              }`}
            >
              {isUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {isUp ? '+' : ''}
              {displayPct.toFixed(3)}%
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
          </div>
        </div>
      )}

      {/* Kanvas Candlestick TradingView Interaktif */}
      {loading && bars.length === 0 ? (
        <div className="h-[360px] flex items-center justify-center text-[#94A3B8] text-xs animate-pulse bg-[#050B18] rounded-xl border border-[#1E355E]">
          Menghubungkan live candlestick Forex ({instMeta.label})...
        </div>
      ) : error && bars.length === 0 ? (
        <div className="p-5 rounded-xl bg-rose-950/30 border border-rose-900/60 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle size={16} className="text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <TradingViewCandlestick
          chartKey={`forex-${instrument}-${activeStrategy}-${activeTimeframe}`}
          bars={bars}
          strategyLevels={strategyLevels}
          showEma={showEma}
          showVolume={showVolume}
          showInterval={showInterval}
          pricePrecision={instMeta.decimals}
          priceFormatter={priceFormatter}
          intraday={activeTimeframe !== '1d'}
          onCrosshairCandle={handleCrosshair}
        />
      )}

      {/* Panel Level Eksekusi Strategi Aktif */}
      {pred && (
        <div className="mt-3.5 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="col-span-2 lg:col-span-1 bg-[#102040] border border-[#1E355E] rounded-xl p-2.5 flex items-center justify-between lg:flex-col lg:items-start lg:justify-center gap-1">
            <span className="text-[10.5px] text-[#94A3B8] flex items-center gap-1">
              <Layers size={12} className="text-[#38BDF8]" /> {stratMeta.label} ({activeTimeframe})
            </span>
            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${decisionStyle}`}>
              {decision} · {Math.max(pred.buy_score, pred.hold_score, pred.sell_score)}%
            </span>
          </div>

          <div className="bg-[#102040] border border-[#0066FF]/50 rounded-xl p-2.5">
            <div className="text-[10px] text-[#38BDF8] font-semibold flex items-center gap-1">
              <Target size={11} /> Target Prediksi AI
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatFx(pred.predicted_price, instrument)}
            </div>
          </div>

          <div className="bg-[#102040] border border-[#1E355E] rounded-xl p-2.5">
            <div className="text-[10px] text-[#EAB308] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={11} /> Auto Buy Zone
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatFx(pred.auto_buy_price, instrument)}
            </div>
          </div>

          <div className="bg-[#102040] border border-[#0F6B50] rounded-xl p-2.5">
            <div className="text-[10px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={11} /> Auto Sell (TP)
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatFx(pred.auto_sell_price, instrument)}
            </div>
          </div>

          <div className="bg-[#102040] border border-rose-900/70 rounded-xl p-2.5">
            <div className="text-[10px] text-rose-400 font-semibold flex items-center gap-1">
              <ShieldAlert size={11} /> Stop Loss Guard
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-mono mt-0.5 tabular-nums">
              {formatFx(pred.stop_loss_price, instrument)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ForexDashboard = ({
  selectedInstrument: controlledInstrument,
  onSelectInstrument,
}) => {
  const [internalInstrument, setInternalInstrument] = useState('EURUSD');
  const selectedInstrument = controlledInstrument || internalInstrument;
  const setSelectedInstrument = onSelectInstrument || setInternalInstrument;
  const [activeStrategy, setActiveStrategy] = useState('scalping');
  const [selectedTimeframes, setSelectedTimeframes] = useState({
    scalping: '5m',
    day_trading: '15m',
    swing_trading: '4h',
  });
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const scalpingStream = useForexStream(selectedInstrument, 'scalping', selectedTimeframes.scalping);
  const dayStream = useForexStream(selectedInstrument, 'day_trading', selectedTimeframes.day_trading);
  const swingStream = useForexStream(selectedInstrument, 'swing_trading', selectedTimeframes.swing_trading);

  const streamsByStrategy = {
    scalping: scalpingStream,
    day_trading: dayStream,
    swing_trading: swingStream,
  };

  const activeStream = streamsByStrategy[activeStrategy] || scalpingStream;
  const liveMarket = scalpingStream.market || activeStream.market;
  const instMeta = INSTRUMENTS.find((i) => i.code === selectedInstrument) || INSTRUMENTS[0];

  const sessionStats = useMemo(() => {
    const bars = Array.isArray(liveMarket?.bars) ? liveMarket.bars.slice(-48) : [];
    if (bars.length === 0) return { high: null, low: null };
    return {
      high: Math.max(...bars.map((b) => Number(b.high))),
      low: Math.min(...bars.map((b) => Number(b.low))),
    };
  }, [liveMarket]);

  const handleSelectHorizon = (strategyId, tf) => {
    setActiveStrategy(strategyId);
    setSelectedTimeframes((prev) => ({ ...prev, [strategyId]: tf }));
  };

  return (
    <section className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-3 border-b border-[#1E355E] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <ForexPairLogo pair={selectedInstrument} size={36} className="hidden sm:inline-flex" />
          <div>
            <h1 className="text-base sm:text-xl lg:text-2xl font-bold text-[#F8FAFC] flex items-center gap-2">
              <span>
                {instMeta.label} ({instMeta.name}) — AI Forex Predictor
              </span>
            </h1>
            <p className="mt-0.5 text-[11.5px] sm:text-xs text-[#94A3B8]">
              Prediksi AI Real-Time (Scalping, Day Trading, Swing Trading), Interval 80%, Saran BUY/HOLD/SELL &amp; Garis Strategi per Jenis Trading.
            </p>
          </div>
        </div>

        <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#0A162E] p-1 rounded-xl border border-[#1E355E] gap-1 shrink-0">
          {INSTRUMENTS.map((item) => {
            const active = selectedInstrument === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setSelectedInstrument(item.code)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0066FF] text-white shadow-sm shadow-[#0066FF]/20'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#102040]'
                }`}
              >
                <ForexPairLogo pair={item.code} size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div id="section-overview" className="scroll-mt-20 lg:scroll-mt-6 space-y-5 sm:space-y-6">
        <div className="bg-[#102040] p-3.5 sm:p-5 rounded-2xl border border-[#1E355E] shadow-lg">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#1E355E] text-xs">
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F6B50] border border-[#159A74]/50 text-[#F8FAFC] font-bold text-[10.5px] sm:text-[11px] shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#F8FAFC] animate-ping" />
                LIVE REAL-TIME
              </span>
              <span className="inline-flex sm:hidden items-center gap-1.5 bg-[#050B18] border border-[#1E355E] px-2.5 py-0.5 rounded-lg text-[#38BDF8] font-mono font-bold text-[11px]">
                <Clock size={12} className="text-[#38BDF8]" />
                {formatWibTime(now)} WIB
              </span>
              <span className="text-[#94A3B8] flex items-center gap-1.5 text-[11px] sm:text-xs">
                <Calendar size={13} className="text-[#38BDF8] shrink-0" />
                <span className="text-[#F8FAFC] font-medium">{formatWibDate(now)}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-xs">
              <span className="hidden sm:inline-flex items-center gap-1.5 bg-[#050B18] border border-[#1E355E] px-2.5 py-1 rounded-lg text-[#38BDF8] font-bold">
                <Clock size={13} className="text-[#38BDF8]" />
                {formatWibTime(now)} WIB
              </span>
              <span className="text-[10.5px] sm:text-[11px] text-[#94A3B8]">
                Feed:{' '}
                <b className="text-[#F8FAFC]">{liveMarket?.provider || 'Menghubungkan...'}</b>
              </span>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full border bg-[#0A162E] text-[#38BDF8] border-[#1E355E]">
                  {instMeta.label}
                </span>
                <span className="text-[#94A3B8] text-xs font-medium">
                  Spot Forex Real-Time — {instMeta.name}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <div className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] tracking-tight font-mono tabular-nums">
                  {formatFx(liveMarket?.native_price, selectedInstrument)}
                </div>
                {liveMarket?.idr_value_per_base && (
                  <div className="text-sm sm:text-base font-mono font-semibold text-[#38BDF8]">
                    ≈ {formatIdr(liveMarket.idr_value_per_base)}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-wrap gap-3 sm:gap-6 md:text-right border-t md:border-t-0 border-[#1E355E] pt-3 md:pt-0">
              <div className="bg-[#0A162E]/70 md:bg-transparent p-2.5 md:p-0 rounded-xl border border-[#1E355E]/70 md:border-0">
                <div className="text-[11px] sm:text-xs text-[#94A3B8] mb-1">Rentang Sesi (High / Low)</div>
                <div className="text-xs font-mono flex flex-wrap items-center md:justify-end gap-x-2 gap-y-1 tabular-nums">
                  <span className="text-[#22c55e] inline-flex items-center gap-0.5 font-semibold">
                    <ArrowUpRight size={13} /> {formatFx(sessionStats.high, selectedInstrument)}
                  </span>
                  <span className="text-[#1E355E]">|</span>
                  <span className="text-[#f87171] inline-flex items-center gap-0.5 font-semibold">
                    <ArrowDownRight size={13} /> {formatFx(sessionStats.low, selectedInstrument)}
                  </span>
                </div>
              </div>
              <div className="bg-[#0A162E]/70 md:bg-transparent p-2.5 md:p-0 rounded-xl border border-[#1E355E]/70 md:border-0">
                <div className="text-[11px] sm:text-xs text-[#94A3B8] mb-1">Kurs USD/IDR</div>
                <div className="text-[#F8FAFC] font-mono text-sm font-semibold tabular-nums">
                  {liveMarket?.usd_idr_rate ? formatIdr(liveMarket.usd_idr_rate) : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STRATEGIES.map((strategy) => {
            const stream = streamsByStrategy[strategy.id];
            return (
              <ForexPredictionCard
                key={strategy.id}
                instrument={selectedInstrument}
                strategyMeta={strategy}
                timeframe={selectedTimeframes[strategy.id]}
                onTimeframeChange={(tf) => handleSelectHorizon(strategy.id, tf)}
                market={stream.market}
                loading={stream.loading}
                error={stream.error}
                isSelected={activeStrategy === strategy.id}
                onSelectStrategy={() => setActiveStrategy(strategy.id)}
              />
            );
          })}
        </div>
      </div>

      <div id="section-chart" className="scroll-mt-20 lg:scroll-mt-6">
        <ForexCandlestickTerminal
          instrument={selectedInstrument}
          activeStrategy={activeStrategy}
          activeTimeframe={selectedTimeframes[activeStrategy]}
          market={activeStream.market}
          loading={activeStream.loading}
          error={activeStream.error}
          onSelectHorizon={handleSelectHorizon}
        />
      </div>
    </section>
  );
};

export default ForexDashboard;
