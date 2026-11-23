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
} from 'lucide-react';
import { CoinLogo } from './CoinIcons';

const DECISION_STYLES = {
  BUY: 'bg-[#0F6B50] text-[#F1EEE7] border-[#159A74]',
  HOLD: 'bg-[#C6A15B]/20 text-[#C6A15B] border-[#C6A15B]',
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
      <div className="bg-[#192231] p-5 rounded-2xl border border-[#393329] animate-pulse h-64 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="h-4 bg-[#111827] w-1/2 rounded"></div>
          <div className="h-7 bg-[#111827] w-2/3 rounded"></div>
        </div>
        <div className="h-16 bg-[#111827] w-full rounded-xl"></div>
      </div>
    );
  }

  if (data.prediction_blocked || data?.data_validation?.valid === false) {
    return (
      <div className="bg-[#192231] p-5 rounded-2xl border border-[#393329] flex flex-col justify-between">
        <div>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-[#F1EEE7] font-semibold text-sm flex items-center gap-2">
              <CoinLogo coin={coin} size={18} /> {title}
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950/60 text-rose-300 border border-rose-700/60">
              DITANGGUHKAN
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0D10] border border-[#393329] text-xs text-[#9299A5] flex items-start gap-2">
            <AlertOctagon size={15} className="text-[#C6A15B] shrink-0 mt-0.5" />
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

  const horizonDays = timeframe === '7d' ? 7 : timeframe === '3d' ? 3 : 1;
  const startDateStr = data?.start_prediction_at
    ? formatWibDate(data.start_prediction_at)
    : data?.created_at
    ? formatWibDate(data.created_at)
    : '-';
  const targetDateStr = formatWibDate(data?.target_time);
  const nextResetStr = data?.next_reset_at ? formatWibDate(data.next_reset_at) : targetDateStr;
  const cycleHours = data?.cycle_hours || horizonDays * 24;
  const cycleLabel =
    timeframe === '7d'
      ? '168 Jam (24x7 Jam)'
      : timeframe === '3d'
      ? '72 Jam (24x3 Jam)'
      : `${cycleHours} Jam`;

  return (
    <div className="bg-[#192231] p-5 rounded-2xl border border-[#393329] hover:border-[#C6A15B]/80 transition-all flex flex-col justify-between shadow-lg">
      <div>
        {/* Baris 1: Icon Koin, Judul Horizon & Siklus Jam */}
        <div className="flex justify-between items-center gap-2 mb-2">
          <h3 className="text-[#F1EEE7] font-bold text-sm flex items-center gap-2">
            <CoinLogo coin={coin} size={20} className="shrink-0" />
            <span>{title}</span>
          </h3>
          <span className="text-[10px] font-mono text-[#C6A15B] bg-[#111827] px-2 py-0.5 rounded border border-[#393329]">
            Siklus: {cycleLabel}
          </span>
        </div>

        {/* Baris 2: Nama Model */}
        <div className="flex items-center gap-1.5 text-[11px] text-[#9299A5] mb-3">
          <Cpu size={12} className="text-[#C6A15B]" />
          <span>{modelBadge || data.model}</span>
        </div>

        {/* Baris 3: Informasi Start Prediksi -> Target Prediksi */}
        <div className="bg-[#111827] px-3 py-2 rounded-xl border border-[#393329] mb-3 flex items-center justify-between text-[11px]">
          <div>
            <span className="text-[#9299A5] block text-[10px]">Start Prediksi</span>
            <span className="text-[#F1EEE7] font-mono font-semibold flex items-center gap-1 mt-0.5">
              <Calendar size={11} className="text-[#C6A15B]" />
              {startDateStr}
            </span>
          </div>

          <ArrowRight size={14} className="text-[#C6A15B] shrink-0 mx-1" />

          <div className="text-right">
            <span className="text-[#9299A5] block text-[10px]">
              Target Prediksi (+{horizonDays} Hari)
            </span>
            <span className="text-[#C6A15B] font-mono font-bold block mt-0.5">
              {targetDateStr}
            </span>
          </div>
        </div>

        {/* Baris 4: Harga Prediksi Close (Inner Box Midnight Black #0B0D10) */}
        <div className="bg-[#0B0D10] p-3.5 rounded-xl border border-[#393329]">
          <div className="flex items-center justify-between text-xs text-[#9299A5] mb-1">
            <span className="flex items-center gap-1">
              <CandlestickChart size={13} className="text-[#C6A15B]" /> Prediksi Close ({coin}/IDR)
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
          <div className="text-2xl font-bold text-[#F1EEE7] font-mono">
            Rp {priceFormatted}
          </div>
        </div>

        {/* Baris 5: Acuan Auto Buy (Antique Gold) & Auto Sell (Emerald Green) */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="bg-[#111827] border border-[#393329] rounded-xl p-2.5">
            <div className="text-[10px] text-[#C6A15B] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={11} className="text-[#C6A15B]" /> Auto Buy
            </div>
            <div className="text-xs font-bold text-[#F1EEE7] font-mono mt-0.5">
              {formatFullIdr(data.auto_buy_price)}
            </div>
          </div>

          <div className="bg-[#111827] border border-[#0F6B50] rounded-xl p-2.5">
            <div className="text-[10px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={11} className="text-[#22c55e]" /> Auto Sell
            </div>
            <div className="text-xs font-bold text-[#F1EEE7] font-mono mt-0.5">
              {formatFullIdr(data.auto_sell_price)}
            </div>
          </div>
        </div>
      </div>

      {/* Baris 6: Saran Keputusan Buy / Hold / Sell */}
      <div className="mt-4 pt-3 border-t border-[#393329]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs text-[#9299A5]">Saran Keputusan:</span>
          <span className={`px-2.5 py-0.5 rounded text-xs font-bold border ${badgeStyle}`}>
            {decision}
          </span>
        </div>

        <div className="w-full h-2.5 bg-[#0B0D10] border border-[#393329] rounded-full overflow-hidden flex my-2">
          <div style={{ width: `${buyScore}%` }} className="bg-[#0F6B50] h-full" />
          <div style={{ width: `${holdScore}%` }} className="bg-[#C6A15B] h-full" />
          <div style={{ width: `${sellScore}%` }} className="bg-rose-600 h-full" />
        </div>

        <div className="flex justify-between text-[11px] font-mono">
          <span className="text-[#22c55e]">Buy {buyScore}%</span>
          <span className="text-[#C6A15B]">Hold {holdScore}%</span>
          <span className="text-[#f87171]">Sell {sellScore}%</span>
        </div>

        <div className="mt-2.5 pt-2 border-t border-[#393329]/70 flex items-center justify-between text-[10px] text-[#9299A5]">
          <span>Jadwal Reset Prediksi:</span>
          <span className="text-[#F1EEE7] font-mono font-semibold">
            {nextResetStr}, 00:00 WIB
          </span>
        </div>
      </div>
    </div>
  );
};

export default PredictionCard;
