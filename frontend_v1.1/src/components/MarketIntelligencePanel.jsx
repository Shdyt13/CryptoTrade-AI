import React, { useState } from 'react';
import {
  useModelPerformance,
  useDriftMonitoring,
  usePrediction,
} from '../hooks/useRealtimeData';
import {
  ShieldAlert,
  Activity,
  Award,
  CheckCircle2,
  AlertTriangle,
  Cpu,
} from 'lucide-react';

const formatIdr = (val) => {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return '-';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

const TABS = [
  { id: 'benchmark', label: 'Walk-Forward & Baseline', icon: Award },
  { id: 'risk', label: 'Risk & Uncertainty Analysis', icon: ShieldAlert },
  { id: 'drift', label: 'Data & Concept Drift', icon: Activity },
];

const MarketIntelligencePanel = ({ coin = 'ETH' }) => {
  const [activeTab, setActiveTab] = useState('benchmark');
  const [selectedTf, setSelectedTf] = useState('1d');
  const coinKey = (coin || 'ETH').toUpperCase();

  const { performance, loading: perfLoading } = useModelPerformance(coinKey);
  const { drift, loading: driftLoading } = useDriftMonitoring(coinKey);

  const p1 = usePrediction('1d', coinKey);
  const p3 = usePrediction('3d', coinKey);
  const p7 = usePrediction('7d', coinKey);
  const p30 = usePrediction('30d', coinKey);
  const predsList = [
    { tf: '1d', title: '1 Hari (LSTM)', data: p1 },
    { tf: '3d', title: '3 Hari (Hybrid LSTM+XGB)', data: p3 },
    { tf: '7d', title: '7 Hari (Hybrid TCN+XGB)', data: p7 },
    { tf: '30d', title: '30 Hari (Hybrid TCN+XGB)', data: p30 },
  ];

  const allMetrics = Array.isArray(performance?.metrics) ? performance.metrics : [];
  const filteredMetrics = allMetrics.filter((m) => m.timeframe === selectedTf);
  const registryRows = Array.isArray(performance?.registry) ? performance.registry : [];
  const activeReg = registryRows.find((r) => r.timeframe === selectedTf);

  const dataDrift = drift?.data_drift || {};
  const conceptDrift = drift?.concept_drift || {};
  const regime = drift?.market_regime || {};

  return (
    <div className="bg-[#111827] p-3.5 sm:p-5 rounded-2xl border border-[#393329] shadow-lg">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#393329] mb-4 sm:mb-5">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base md:text-lg font-bold text-[#F1EEE7] flex items-center gap-2 leading-snug">
            <Cpu className="text-[#C6A15B] shrink-0" size={18} />
            <span>Market Intelligence, Walk-Forward &amp; Drift Monitoring ({coinKey}/IDR)</span>
          </h2>
          <p className="text-[11px] sm:text-xs text-[#9299A5] mt-0.5">
            Evaluasi out-of-sample terhadap Naive Baseline, interval ketidakpastian 80%, biaya transaksi, dan deteksi pergeseran pasar (PSI &amp; KS Test).
          </p>
        </div>

        <div className="flex overflow-x-auto no-scrollbar max-w-full w-full lg:w-auto bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-1 shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#C6A15B] text-[#0B0D10] shadow-sm'
                    : 'text-[#9299A5] hover:text-[#F1EEE7] hover:bg-[#192231]'
                }`}
              >
                <Icon size={13} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Walk-Forward Benchmark vs Naive Baseline & Model Registry */}
      {activeTab === 'benchmark' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-1">
              {['1d', '3d', '7d', '30d'].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setSelectedTf(tf)}
                  className={`px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    selectedTf === tf
                      ? 'bg-[#C6A15B] text-[#0B0D10]'
                      : 'text-[#9299A5] hover:text-[#F1EEE7]'
                  }`}
                >
                  Horizon {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {activeReg && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-[#192231] px-3 py-1.5 rounded-xl border border-[#393329]">
                <span className="text-[#9299A5]">Registry:</span>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10.5px] ${
                    activeReg.beats_baseline
                      ? 'bg-[#0F6B50] text-[#F1EEE7]'
                      : 'bg-[#C6A15B]/20 text-[#C6A15B]'
                  }`}
                >
                  {activeReg.status?.toUpperCase()} (v{activeReg.model_version})
                </span>
                <span className="text-[11px] text-[#9299A5]">
                  {activeReg.beats_baseline ? '• Mengungguli Baseline' : '• Mode Challenger'}
                </span>
              </div>
            )}
          </div>

          {perfLoading ? (
            <div className="h-44 flex items-center justify-center text-[#9299A5] text-xs animate-pulse">
              Memuat hasil walk-forward backtesting...
            </div>
          ) : filteredMetrics.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#9299A5] bg-[#0B0D10] rounded-xl border border-[#393329]">
              Hasil walk-forward backtesting sedang diproses oleh worker untuk horizon {selectedTf.toUpperCase()}.
            </div>
          ) : (
            <>
              {/* MOBILE BENCHMARK CARDS (< md) */}
              <div className="md:hidden space-y-2.5">
                {filteredMetrics.map((m, i) => (
                  <div
                    key={m.id || i}
                    className={`p-3.5 rounded-xl border ${
                      !m.is_baseline && i === 0
                        ? 'bg-[#0F6B50]/15 border-[#159A74]/60'
                        : 'bg-[#0B0D10] border-[#393329]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-[#F1EEE7] leading-snug">
                        {m.model_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
                          m.is_baseline
                            ? 'bg-[#192231] text-[#9299A5] border border-[#393329]'
                            : 'bg-[#C6A15B]/20 text-[#C6A15B] border border-[#C6A15B]/40'
                        }`}
                      >
                        {m.is_baseline ? 'BASELINE' : 'ML / HYBRID'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-[10px] text-[#9299A5] font-sans block">WF RMSE</span>
                        <span className="text-[#C6A15B] font-semibold">{formatIdr(m.wf_rmse)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#9299A5] font-sans block">WF MAE</span>
                        <span className="text-[#F1EEE7]">{formatIdr(m.wf_mae)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#9299A5] font-sans block">sMAPE</span>
                        <span className="text-[#F1EEE7]">{Number(m.wf_smape || 0).toFixed(2)}%</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#9299A5] font-sans block">Dir. Acc / Cov.</span>
                        <span className="text-[#22c55e]">{Number(m.wf_dir_acc || 0).toFixed(1)}%</span>
                        <span className="text-[#9299A5]"> / {Number(m.interval_coverage || 0).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* DESKTOP TABLE (md+) */}
              <div className="hidden md:block overflow-x-auto bg-[#0B0D10] rounded-xl border border-[#393329]">
                <table className="w-full text-left text-xs text-[#F1EEE7]">
                  <thead className="bg-[#192231] text-[#C6A15B] uppercase font-semibold border-b border-[#393329]">
                    <tr>
                      <th className="px-4 py-3">Model / Benchmark</th>
                      <th className="px-4 py-3">Tipe</th>
                      <th className="px-4 py-3">WF RMSE (Rp)</th>
                      <th className="px-4 py-3">WF MAE (Rp)</th>
                      <th className="px-4 py-3">sMAPE (%)</th>
                      <th className="px-4 py-3">Directional Acc</th>
                      <th className="px-4 py-3">Interval Coverage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#393329]/70">
                    {filteredMetrics.map((m, i) => (
                      <tr
                        key={m.id || i}
                        className={
                          !m.is_baseline && i === 0
                            ? 'bg-[#0F6B50]/15'
                            : 'hover:bg-[#192231]/60'
                        }
                      >
                        <td className="px-4 py-3 font-semibold text-[#F1EEE7]">
                          {m.model_name}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              m.is_baseline
                                ? 'bg-[#192231] text-[#9299A5] border border-[#393329]'
                                : 'bg-[#C6A15B]/20 text-[#C6A15B] border border-[#C6A15B]/40'
                            }`}
                          >
                            {m.is_baseline ? 'BASELINE' : 'ML / HYBRID'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#C6A15B]">
                          {formatIdr(m.wf_rmse)}
                        </td>
                        <td className="px-4 py-3 font-mono">{formatIdr(m.wf_mae)}</td>
                        <td className="px-4 py-3 font-mono">{Number(m.wf_smape || 0).toFixed(2)}%</td>
                        <td className="px-4 py-3 font-mono text-[#22c55e]">
                          {Number(m.wf_dir_acc || 0).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {Number(m.interval_coverage || 0).toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Risk & Prediction Uncertainty Analysis */}
      {activeTab === 'risk' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3.5 sm:gap-4">
          {predsList.map(({ tf, title, data }) => (
            <div
              key={tf}
              className="bg-[#192231] p-4 rounded-xl border border-[#393329] space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F1EEE7]">{title}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0B0D10] text-[#C6A15B] border border-[#393329]">
                  {data?.volatility_regime || regime?.volatility_regime || 'MEDIUM'} VOL
                </span>
              </div>

              <div className="bg-[#0B0D10] p-3 rounded-lg border border-[#393329] text-[11px] font-mono space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Upper Bound:</span>
                  <span className="text-[#22c55e]">{formatIdr(data?.upper_bound)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Point Forecast:</span>
                  <span className="text-[#C6A15B] font-bold">{formatIdr(data?.predicted_price)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Lower Bound:</span>
                  <span className="text-rose-400">{formatIdr(data?.lower_bound)}</span>
                </div>
              </div>

              <div className="text-[11px] font-mono space-y-1 pt-1">
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Uncertainty (±):</span>
                  <span className="text-[#F1EEE7]">
                    {data?.uncertainty_pct != null ? `${Number(data.uncertainty_pct).toFixed(2)}%` : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Est. Fee + Slippage:</span>
                  <span className="text-[#9299A5]">0.45%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Net Expected Return:</span>
                  <span
                    className={
                      Number(data?.net_expected_return_pct || 0) >= 0
                        ? 'text-[#22c55e] font-bold'
                        : 'text-rose-400 font-bold'
                    }
                  >
                    {data?.net_expected_return_pct != null
                      ? `${Number(data.net_expected_return_pct).toFixed(2)}%`
                      : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9299A5]">Risk / Reward Ratio:</span>
                  <span className="text-[#C6A15B] font-bold">
                    {data?.risk_reward_ratio != null ? `${Number(data.risk_reward_ratio).toFixed(2)}x` : '-'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Data Drift (PSI & KS) & Concept Drift Monitoring */}
      {activeTab === 'drift' && (
        <div className="space-y-4">
          {driftLoading ? (
            <div className="h-36 flex items-center justify-center text-[#9299A5] text-xs animate-pulse">
              Menganalisis PSI, KS Test &amp; Concept Drift...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[#192231] p-4 rounded-xl border border-[#393329]">
                <div className="text-xs text-[#9299A5] mb-1">Data Drift Status (PSI &amp; KS)</div>
                <div className="flex items-center gap-2 mt-1">
                  {dataDrift.severity === 'NORMAL' ? (
                    <CheckCircle2 size={18} className="text-[#22c55e]" />
                  ) : (
                    <AlertTriangle size={18} className="text-[#C6A15B]" />
                  )}
                  <span className="text-lg font-bold text-[#F1EEE7]">
                    {dataDrift.severity || 'NORMAL'}
                  </span>
                </div>
                <div className="text-xs font-mono text-[#9299A5] mt-2 space-y-1">
                  <div>
                    Avg PSI: <b className="text-[#C6A15B]">{Number(dataDrift.avg_psi || 0).toFixed(4)}</b>
                  </div>
                  <div>
                    Max KS Stat: <b className="text-[#F1EEE7]">{Number(dataDrift.max_ks || 0).toFixed(4)}</b>
                  </div>
                </div>
              </div>

              <div className="bg-[#192231] p-4 rounded-xl border border-[#393329]">
                <div className="text-xs text-[#9299A5] mb-1">Concept Drift &amp; Rolling Error</div>
                <div className="text-lg font-bold text-[#F1EEE7] mt-1">
                  {conceptDrift.severity || 'NORMAL'}
                </div>
                <div className="text-xs font-mono text-[#9299A5] mt-2 space-y-1">
                  <div>
                    Rolling MAPE (1d):{' '}
                    <b className="text-[#C6A15B]">
                      {Number(conceptDrift.rolling_error_pct || 0).toFixed(2)}%
                    </b>
                  </div>
                  <div>
                    Retraining Guard:{' '}
                    <b className={drift?.retraining_recommended ? 'text-rose-400' : 'text-[#22c55e]'}>
                      {drift?.retraining_recommended ? 'RETRAIN DISARANKAN' : 'MODEL STABIL'}
                    </b>
                  </div>
                </div>
              </div>

              <div className="bg-[#192231] p-4 rounded-xl border border-[#393329]">
                <div className="text-xs text-[#9299A5] mb-1">Market Regime Terkini</div>
                <div className="text-lg font-bold text-[#C6A15B] mt-1">
                  {regime.market_trend || 'SIDEWAYS'} ({regime.volatility_regime || 'MEDIUM'})
                </div>
                <div className="text-xs font-mono text-[#9299A5] mt-2 space-y-1">
                  <div>
                    ATR Harian: <b className="text-[#F1EEE7]">{Number(regime.atr_pct || 0).toFixed(2)}%</b>
                  </div>
                  <div>
                    RSI (14): <b className="text-[#F1EEE7]">{Number(regime.rsi_14 || 50).toFixed(1)}</b>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MarketIntelligencePanel;
