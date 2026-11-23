import React, { useState } from 'react';
import { usePredictionHistory } from '../hooks/useRealtimeData';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { CheckCircle, AlertTriangle, TrendingUp, Table2 } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const HORIZON_OPTIONS = [
  { id: '1d', label: '1 Hari (LSTM)' },
  { id: '3d', label: '3 Hari (Hybrid LSTM+XGB)' },
  { id: '7d', label: '7 Hari (Hybrid TCN+XGB)' },
  { id: '30d', label: '30 Hari (Hybrid TCN+XGB)' },
];

const Analytics = ({ coin = 'ETH' }) => {
  const [selectedTimeframe, setSelectedTimeframe] = useState('1d');
  const coinKey = (coin || 'ETH').toUpperCase();

  const { history: allHistory, loading: loadingAll } = usePredictionHistory(
    selectedTimeframe,
    coinKey,
    false,
    40
  );

  const processDate = (inputDate) => {
    if (!inputDate) return new Date();
    if (typeof inputDate.toDate === 'function') return inputDate.toDate();
    const d = new Date(inputDate);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const safeAllHistory = Array.isArray(allHistory) ? allHistory : [];

  const toWibDateKey = (dateInput) => {
    const d = processDate(dateInput);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${day}`;
  };

  const formatWibDateLabel = (dateInput) => {
    const d = processDate(dateInput);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d);
  };

  const todayWibKey = toWibDateKey(new Date());

  const rawEvaluated = safeAllHistory.filter((item) => {
    if (
      !item ||
      !item.evaluated ||
      typeof item.actual_price !== 'number' ||
      isNaN(item.actual_price) ||
      typeof item.predicted_price !== 'number' ||
      isNaN(item.predicted_price)
    ) {
      return false;
    }
    const targetKey = toWibDateKey(item.target_time || item.created_at);
    return targetKey < todayWibKey;
  });

  const dedupMap = new Map();
  rawEvaluated.forEach((item) => {
    const key = toWibDateKey(item.target_time || item.created_at);
    dedupMap.set(key, item);
  });
  const evaluatedData = Array.from(dedupMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map((entry) => entry[1]);

  const labels = evaluatedData.map((item) =>
    formatWibDateLabel(item.target_time || item.created_at)
  );

  const actualVsPredChartData = {
    labels,
    datasets: [
      {
        label: `Harga Aktual Close (${coinKey}/IDR)`,
        data: evaluatedData.map((item) => item.actual_price),
        borderColor: '#159A74',
        backgroundColor: 'rgba(15, 107, 80, 0.2)',
        pointBackgroundColor: '#159A74',
        pointRadius: 3.5,
        borderWidth: 2.5,
        fill: true,
        tension: 0.3,
      },
      {
        label: `Harga Prediksi Out-of-Sample (${selectedTimeframe.toUpperCase()})`,
        data: evaluatedData.map((item) => item.predicted_price),
        borderColor: '#C6A15B',
        backgroundColor: 'rgba(198, 161, 91, 0.1)',
        pointBackgroundColor: '#C6A15B',
        pointRadius: 3.5,
        borderWidth: 2.5,
        borderDash: [5, 4],
        fill: false,
        tension: 0.3,
      },
    ],
  };

  const actualVsPredOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', labels: { color: '#F1EEE7', font: { size: 12 } } },
      tooltip: {
        callbacks: {
          afterBody: (items) => {
            if (!items || items.length === 0) return '';
            const row = evaluatedData[items[0].dataIndex];
            if (!row) return '';
            const act = Number(row.actual_price);
            const pred = Number(row.predicted_price);
            const absDiff = Math.abs(pred - act);
            const pct = act > 0 ? (absDiff / act) * 100 : 0;
            return `Selisih Kesalahan: Rp ${Math.round(absDiff).toLocaleString('id-ID')} (${pct.toFixed(2)}%)`;
          },
        },
      },
    },
    scales: {
      y: {
        grid: { color: '#192231' },
        ticks: {
          color: '#9299A5',
          callback: (val) => `Rp ${Number(val).toLocaleString('id-ID')}`,
        },
      },
      x: { grid: { color: '#192231' }, ticks: { color: '#9299A5', maxRotation: 30 } },
    },
  };

  const pendingRows = safeAllHistory.filter((item) => {
    const targetKey = toWibDateKey(item.target_time || item.created_at);
    return targetKey >= todayWibKey || !item.evaluated || item.actual_price == null;
  });
  const latestPending = pendingRows.length > 0 ? [pendingRows[pendingRows.length - 1]] : [];
  const tableRows = [...evaluatedData, ...latestPending].reverse().slice(0, 15);

  return (
    <div className="space-y-5 sm:space-y-6 mb-6 sm:mb-8">
      {/* Bagian 1: Grafik Aktual vs Prediksi */}
      <div className="bg-[#111827] p-3.5 sm:p-5 rounded-2xl border border-[#393329] shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#393329] mb-4">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-[#F1EEE7] flex items-center gap-2 leading-snug">
              <TrendingUp className="text-[#C6A15B] shrink-0" size={18} />
              <span>Grafik Harga Aktual vs Prediksi Out-of-Sample ({coinKey}/IDR)</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-[#9299A5] mt-0.5">
              Perbandingan harga Close aktual (s/d {labels.length > 0 ? labels[labels.length - 1] : 'Kemarin'}) terhadap hasil walk-forward model.
            </p>
          </div>

          <div className="flex overflow-x-auto no-scrollbar max-w-full w-full lg:w-auto bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-1 shrink-0">
            {HORIZON_OPTIONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setSelectedTimeframe(h.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  selectedTimeframe === h.id
                    ? 'bg-[#C6A15B] text-[#0B0D10] shadow-sm'
                    : 'text-[#9299A5] hover:text-[#F1EEE7] hover:bg-[#192231]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {loadingAll ? (
          <div className="h-60 sm:h-72 flex items-center justify-center text-[#9299A5] text-xs animate-pulse">
            Memuat grafik aktual vs prediksi...
          </div>
        ) : evaluatedData.length === 0 ? (
          <div className="h-48 sm:h-56 flex flex-col items-center justify-center text-[#9299A5] bg-[#0B0D10] rounded-xl border border-[#393329] p-5 text-center">
            <AlertTriangle size={24} className="text-[#C6A15B] mb-2" />
            <p className="text-xs text-[#F1EEE7]">
              Belum ada data prediksi pada horizon {selectedTimeframe.toUpperCase()} yang memiliki nilai aktual.
            </p>
          </div>
        ) : (
          <div className="h-60 sm:h-72 lg:h-80 bg-[#0B0D10] p-2.5 sm:p-4 rounded-xl border border-[#393329]">
            <Line data={actualVsPredChartData} options={actualVsPredOptions} />
          </div>
        )}
      </div>

      {/* Bagian 2: Tabel Selisih Kesalahan Prediksi Berdasarkan Data Aktual */}
      <div className="bg-[#192231] rounded-2xl border border-[#393329] overflow-hidden shadow-lg">
        <div className="p-3.5 sm:p-5 border-b border-[#393329] bg-[#111827]">
          <h3 className="font-bold text-[#F1EEE7] text-sm sm:text-base flex items-center gap-2 leading-snug">
            <Table2 size={17} className="text-[#C6A15B] shrink-0" />
            <span>
              Selisih Kesalahan Prediksi vs Aktual ({coinKey}/IDR — {selectedTimeframe.toUpperCase()})
            </span>
          </h3>
          <p className="text-[11px] sm:text-xs text-[#9299A5] mt-0.5">
            Perbandingan harga Prediksi Close dan Aktual Close beserta selisih kesalahan dan cakupan interval 80%.
          </p>
        </div>

        {/* MOBILE CARD VIEW (< md) */}
        <div className="md:hidden divide-y divide-[#393329]/70 bg-[#0B0D10]">
          {tableRows.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#9299A5]">
              Belum ada riwayat prediksi untuk {coinKey} ({selectedTimeframe}).
            </div>
          ) : (
            tableRows.map((item, index) => {
              const targetKey = toWibDateKey(item.target_time || item.created_at);
              const isDayClosed = targetKey < todayWibKey;
              const predPrice =
                typeof item.predicted_price === 'number'
                  ? Math.round(item.predicted_price).toLocaleString('id-ID')
                  : '-';
              const hasActual =
                isDayClosed &&
                Boolean(item.evaluated) &&
                typeof item.actual_price === 'number' &&
                !isNaN(item.actual_price);
              const actualPrice = hasActual
                ? Math.round(item.actual_price).toLocaleString('id-ID')
                : null;
              const absDiff = hasActual
                ? Math.abs(Number(item.predicted_price) - Number(item.actual_price))
                : null;
              const pctDiff =
                hasActual && Number(item.actual_price) !== 0
                  ? (absDiff / Number(item.actual_price)) * 100
                  : null;
              const insideInterval =
                hasActual && item.lower_bound != null && item.upper_bound != null
                  ? Number(item.actual_price) >= Number(item.lower_bound) &&
                    Number(item.actual_price) <= Number(item.upper_bound)
                  : null;
              const dec = (item.decision || 'HOLD').toUpperCase();

              return (
                <div key={item.id || index} className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F1EEE7]">
                      {formatWibDateLabel(item.target_time || item.created_at)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          dec === 'BUY'
                            ? 'bg-[#0F6B50] text-[#F1EEE7] border-[#159A74]'
                            : dec === 'SELL'
                            ? 'bg-rose-950/70 text-rose-300 border-rose-700/70'
                            : 'bg-[#C6A15B]/20 text-[#C6A15B] border-[#C6A15B]'
                        }`}
                      >
                        {dec}
                      </span>
                      {!hasActual ? (
                        <span className="inline-flex items-center gap-1 text-[#C6A15B] text-[10.5px]">
                          <AlertTriangle size={12} /> Menunggu
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#22c55e] text-[10.5px]">
                          <CheckCircle size={12} /> Selesai
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-[#111827] p-2.5 rounded-xl border border-[#393329]/80">
                    <div>
                      <span className="text-[10px] text-[#9299A5] font-sans block">Prediksi Close</span>
                      <span className="text-[#C6A15B] font-bold">Rp {predPrice}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#9299A5] font-sans block">Aktual Close</span>
                      <span className={actualPrice ? 'text-[#22c55e] font-bold' : 'text-[#9299A5] font-sans'}>
                        {actualPrice ? `Rp ${actualPrice}` : 'Belum Close'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#9299A5] font-sans block">Selisih Error</span>
                      <span className="text-[#F1EEE7]">
                        {absDiff != null
                          ? `Rp ${Math.round(absDiff).toLocaleString('id-ID')} (${pctDiff.toFixed(2)}%)`
                          : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#9299A5] font-sans block">Dalam Interval 80%</span>
                      <span
                        className={
                          insideInterval === true
                            ? 'text-[#22c55e] font-sans font-semibold'
                            : 'text-[#9299A5] font-sans'
                        }
                      >
                        {insideInterval === null ? '-' : insideInterval ? 'Ya' : 'Di Luar'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* DESKTOP & TABLET TABLE VIEW (md+) */}
        <div className="hidden md:block overflow-x-auto bg-[#0B0D10]">
          <table className="w-full text-left text-xs md:text-sm text-[#F1EEE7]">
            <thead className="bg-[#111827] text-[#C6A15B] uppercase font-semibold text-xs border-b border-[#393329]">
              <tr>
                <th className="px-4 py-3">Tanggal Target</th>
                <th className="px-4 py-3">Prediksi Close</th>
                <th className="px-4 py-3">Aktual Close</th>
                <th className="px-4 py-3">Selisih Kesalahan (Rp)</th>
                <th className="px-4 py-3">Selisih (%)</th>
                <th className="px-4 py-3">Dalam Interval</th>
                <th className="px-4 py-3">Keputusan</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#393329]/70">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-6 text-center text-[#9299A5]">
                    Belum ada riwayat prediksi untuk {coinKey} ({selectedTimeframe}).
                  </td>
                </tr>
              ) : (
                tableRows.map((item, index) => {
                  const targetKey = toWibDateKey(item.target_time || item.created_at);
                  const isDayClosed = targetKey < todayWibKey;
                  const predPrice =
                    typeof item.predicted_price === 'number'
                      ? Math.round(item.predicted_price).toLocaleString('id-ID')
                      : '-';
                  const hasActual =
                    isDayClosed &&
                    Boolean(item.evaluated) &&
                    typeof item.actual_price === 'number' &&
                    !isNaN(item.actual_price);
                  const actualPrice = hasActual
                    ? Math.round(item.actual_price).toLocaleString('id-ID')
                    : null;

                  const signedDiff = hasActual
                    ? Number(item.predicted_price) - Number(item.actual_price)
                    : null;
                  const absDiff = hasActual ? Math.abs(signedDiff) : null;
                  const pctDiff =
                    hasActual && Number(item.actual_price) !== 0
                      ? (absDiff / Number(item.actual_price)) * 100
                      : null;

                  const insideInterval =
                    hasActual && item.lower_bound != null && item.upper_bound != null
                      ? Number(item.actual_price) >= Number(item.lower_bound) &&
                        Number(item.actual_price) <= Number(item.upper_bound)
                      : null;

                  const dec = (item.decision || 'HOLD').toUpperCase();

                  return (
                    <tr key={item.id || index} className="hover:bg-[#192231]/70 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap text-[#F1EEE7] font-medium">
                        {formatWibDateLabel(item.target_time || item.created_at)}
                      </td>
                      <td className="px-4 py-3 text-[#C6A15B] font-semibold font-mono whitespace-nowrap">
                        Rp {predPrice}
                      </td>
                      <td className="px-4 py-3 text-[#22c55e] font-semibold font-mono whitespace-nowrap">
                        {actualPrice ? (
                          `Rp ${actualPrice}`
                        ) : (
                          <span className="text-[#9299A5] font-sans">Belum Close</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {absDiff != null ? (
                          <span className="text-[#F1EEE7] font-semibold">
                            Rp {Math.round(absDiff).toLocaleString('id-ID')}
                          </span>
                        ) : (
                          <span className="text-[#9299A5]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {pctDiff != null ? (
                          <span className="text-[#C6A15B] font-semibold">
                            {pctDiff.toFixed(2)}%
                          </span>
                        ) : (
                          <span className="text-[#9299A5]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        {insideInterval === null ? (
                          <span className="text-[#9299A5]">-</span>
                        ) : insideInterval ? (
                          <span className="text-[#22c55e] font-semibold">Ya</span>
                        ) : (
                          <span className="text-[#9299A5]">Di Luar</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                            dec === 'BUY'
                              ? 'bg-[#0F6B50] text-[#F1EEE7] border-[#159A74]'
                              : dec === 'SELL'
                              ? 'bg-rose-950/70 text-rose-300 border-rose-700/70'
                              : 'bg-[#C6A15B]/20 text-[#C6A15B] border-[#C6A15B]'
                          }`}
                        >
                          {dec}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {!hasActual ? (
                          <span className="inline-flex items-center gap-1 text-[#C6A15B] text-xs">
                            <AlertTriangle size={13} /> Menunggu Aktual
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#22c55e] text-xs">
                            <CheckCircle size={13} /> Selesai
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
