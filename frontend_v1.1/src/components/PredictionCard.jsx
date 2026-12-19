import React from 'react';
import { usePrediction } from '../hooks/useRealtimeData';
import {
  TrendingUp,
  TrendingDown,
  CandlestickChart,
  Cpu,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertOctagon,
  Calendar,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { CoinLogo } from './CoinIcons';

const DECISION_STYLES = {
  BUY: 'bg-[#0F6B50] text-[#F8FAFC] border-[#159A74]',
  HOLD: 'bg-[#0066FF]/20 text-[#38BDF8] border-[#0066FF]/70',
  SELL: 'bg-rose-950/70 text-rose-300 border-rose-700/70',
};

const formatFullIdr = (val) => {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return '-';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

const PredictionCard = ({ title, timeframe, modelBadge, coin = 'ETH' }) => {
  const data = usePrediction(timeframe, coin);

  if (!data) {
    return (
      <div className="bg-[#102040] p-5 rounded-2xl border border-[#1E355E] animate-pulse h-64 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="h-4 bg-[#0A162E] w-1/2 rounded"></div>
          <div className="h-7 bg-[#0A162E] w-2/3 rounded"></div>
        </div>
        <div className="h-16 bg-[#0A162E] w-full rounded-xl"></div>
      </div>
    );
  }

  if (data.prediction_blocked || data?.data_validation?.valid === false) {
    return (
      <div className="bg-[#102040] p-5 rounded-2xl border border-[#1E355E] flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-[#F8FAFC] font-semibold text-sm flex items-center gap-2">
              <CoinLogo coin={coin} size={18} /> {title}
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950/60 text-rose-300 border border-rose-700/60">
              DITANGGUHKAN
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#050B18] border border-[#1E355E] text-xs text-[#94A3B8] flex items-start gap-2">
            <AlertOctagon size={15} className="text-[#38BDF8] shrink-0 mt-0.5" />
            <span>
              {data.reason ||
                data?.data_validation?.reason ||
                'Variabel daily (Open, High, Low, Close, Volume) belum lengkap.'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const isBullish = typeof data?.signal === 'string' && data.signal.includes('BULLISH');
  const priceFormatted =
    typeof data?.predicted_price === 'number'
      ? Math.round(data.predicted_price).toLocaleString('id-ID')
      : '0';

  let changePercent = '0.00';
  if (typeof data?.change_percent === 'number' && !isNaN(data.change_percent)) {
    changePercent = data.change_percent.toFixed(2);
  } else if (
    typeof data?.predicted_price === 'number' &&
    typeof data?.current_price_at_prediction === 'number' &&
    data.current_price_at_prediction > 0
  ) {
    changePercent = (
      ((data.predicted_price - data.current_price_at_prediction) /
        data.current_price_at_prediction) *
      100
    ).toFixed(2);
  }

  const buyScore = Math.round(Number(data?.buy_score ?? 0));
  const holdScore = Math.round(Number(data?.hold_score ?? 0));
  const sellScore = Math.round(Number(data?.sell_score ?? 0));
  const decision = (data?.decision || (isBullish ? 'BUY' : 'SELL')).toUpperCase();
  const badgeStyle = DECISION_STYLES[decision] || DECISION_STYLES.HOLD;

  const formatWibDate = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  };

  const horizonDays =
    timeframe === '30d' ? 30 : timeframe === '7d' ? 7 : timeframe === '3d' ? 3 : 1;
  const startDateStr = data?.start_prediction_at
    ? formatWibDate(data.start_prediction_at)
    : data?.created_at
    ? formatWibDate(data.created_at)
    : '-';
  const targetDateStr = formatWibDate(data?.target_time);
  const nextResetStr = data?.next_reset_at ? formatWibDate(data.next_reset_at) : targetDateStr;
  const cycleHours = data?.cycle_hours || horizonDays * 24;
  const cycleLabel =
    timeframe === '30d'
      ? '720 Jam (24x30)'
      : timeframe === '7d'
      ? '168 Jam (24x7)'
      : timeframe === '3d'
      ? '72 Jam (24x3)'
      : `${cycleHours} Jam`;

  const hasInterval = data?.lower_bound != null && data?.upper_bound != null;
  const netReturn =
    typeof data?.net_expected_return_pct === 'number'
      ? data.net_expected_return_pct.toFixed(2)
      : null;
  const rrRatio =
    typeof data?.risk_reward_ratio === 'number' ? data.risk_reward_ratio.toFixed(2) : null;

  return (
    <div className="bg-[#102040] p-4 rounded-2xl border border-[#1E355E] hover:border-[#0066FF]/80 transition-all flex flex-col justify-between shadow-lg">
      <div>
        {/* Baris 1: Icon Koin, Judul Horizon & Siklus Jam */}
        <div className="flex justify-between items-center gap-2 mb-1.5">
          <h3 className="text-[#F8FAFC] font-bold text-sm flex items-center gap-2">
            <CoinLogo coin={coin} size={20} className="shrink-0" />
            <span>{title}</span>
          </h3>
          <span className="text-[10px] font-mono text-[#38BDF8] bg-[#0A162E] px-2 py-0.5 rounded border border-[#1E355E]">
            {cycleLabel}
          </span>
        </div>

        {/* Baris 2: Nama Model & Versi */}
        <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#94A3B8] mb-2.5">
          <span className="flex items-center gap-1.5 truncate">
            <Cpu size={12} className="text-[#38BDF8] shrink-0" />
            <span className="truncate">{modelBadge || data.model}</span>
          </span>
          <span className="text-[9.5px] font-mono text-[#94A3B8] bg-[#050B18] px-1.5 py-0.5 rounded border border-[#1E355E] shrink-0">
            v{data.model_version || '2.0.0'}
          </span>
        </div>

        {/* Baris 3: Informasi Start Prediksi -> Target Prediksi */}
        <div className="bg-[#0A162E] px-3 py-2 rounded-xl border border-[#1E355E] mb-2.5 flex items-center justify-between text-[11px]">
          <div>
            <span className="text-[#94A3B8] block text-[9.5px]">Start Prediksi</span>
            <span className="text-[#F8FAFC] font-mono font-semibold flex items-center gap-1 mt-0.5">
              <Calendar size={11} className="text-[#38BDF8]" />
              {startDateStr}
            </span>
          </div>

          <ArrowRight size={13} className="text-[#38BDF8] shrink-0 mx-1" />

          <div className="text-right">
            <span className="text-[#94A3B8] block text-[9.5px]">
              Target (+{horizonDays} Hari)
            </span>
            <span className="text-[#38BDF8] font-mono font-bold block mt-0.5">
              {targetDateStr}
            </span>
          </div>
        </div>

        {/* Baris 4: Harga Prediksi Close & Prediction Interval (Uncertainty) */}
        <div className="bg-[#050B18] p-3.5 rounded-xl border border-[#1E355E]">
          <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-1">
            <span className="flex items-center gap-1">
              <CandlestickChart size={13} className="text-[#38BDF8]" /> Prediksi Close
            </span>
            <span
              className={`font-bold flex items-center gap-1 ${
                Number(changePercent) >= 0 ? 'text-[#22c55e]' : 'text-[#f87171]'
              }`}
            >
              {isBullish ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {Number(changePercent) >= 0 ? '+' : ''}
              {changePercent}%
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[#F8FAFC] font-mono tabular-nums">
            Rp {priceFormatted}
          </div>

          {hasInterval && (
            <div className="mt-2 pt-2 border-t border-[#1E355E]/70 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono">
              <span className="text-[#94A3B8] shrink-0">Interval 80%:</span>
              <span className="text-[#F8FAFC] tabular-nums">
                {formatFullIdr(data.lower_bound)} – {formatFullIdr(data.upper_bound)}
              </span>
            </div>
          )}
        </div>

        {/* Baris 5: Acuan Auto Buy & Auto Sell */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="bg-[#0A162E] border border-[#1E355E] rounded-xl p-2.5">
            <div className="text-[10px] text-[#38BDF8] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={11} className="text-[#38BDF8]" /> Auto Buy
            </div>
            <div className="text-xs font-bold text-[#F8FAFC] font-mono mt-0.5">
              {formatFullIdr(data.auto_buy_price)}
            </div>
          </div>

          <div className="bg-[#0A162E] border border-[#0F6B50] rounded-xl p-2.5">
            <div className="text-[10px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={11} className="text-[#22c55e]" /> Auto Sell
            </div>
            <div className="text-xs font-bold text-[#F8FAFC] font-mono mt-0.5">
              {formatFullIdr(data.auto_sell_price)}
            </div>
          </div>
        </div>
      </div>

      {/* Baris 6: Signal Strength (Skor Keputusan BUY/HOLD/SELL) & Risk Info */}
      <div className="mt-3.5 pt-3 border-t border-[#1E355E]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] text-[#94A3B8] flex items-center gap-1">
            <ShieldCheck size={12} className="text-[#38BDF8]" />
            Signal Strength:
          </span>
          <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${badgeStyle}`}>
            {decision}
          </span>
        </div>

        <div className="w-full h-2 bg-[#050B18] border border-[#1E355E] rounded-full overflow-hidden flex my-1.5">
          <div style={{ width: `${buyScore}%` }} className="bg-[#0F6B50] h-full" />
          <div style={{ width: `${holdScore}%` }} className="bg-[#0066FF] h-full" />
          <div style={{ width: `${sellScore}%` }} className="bg-rose-600 h-full" />
        </div>

        <div className="flex justify-between text-[10.5px] font-mono">
          <span className="text-[#22c55e]">Buy {buyScore}%</span>
          <span className="text-[#38BDF8]">Hold {holdScore}%</span>
          <span className="text-[#f87171]">Sell {sellScore}%</span>
        </div>

        {(netReturn !== null || rrRatio !== null) && (
          <div className="mt-2 pt-2 border-t border-[#1E355E]/60 flex items-center justify-between text-[10px] font-mono text-[#94A3B8]">
            <span>
              Net Return: <b className="text-[#F8FAFC]">{netReturn}%</b>
            </span>
            <span>
              R/R: <b className="text-[#38BDF8]">{rrRatio}x</b>
            </span>
          </div>
        )}

        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#94A3B8]">
          <span>Reset Siklus:</span>
          <span className="text-[#F8FAFC] font-mono font-semibold">
            {nextResetStr}, 00:00 WIB
          </span>
        </div>
      </div>
    </div>
  );
};

export default PredictionCard;
