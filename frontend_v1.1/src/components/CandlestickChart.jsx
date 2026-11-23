import React, { useState, useMemo, useRef, useCallback } from 'react';
import { useDailyCandles, usePrediction, useLatestPrice } from '../hooks/useRealtimeData';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';
import {
  CandlestickChart as CandleIcon,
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

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const HORIZONS = [
  { id: '1d', short: '1D', label: '1 Hari (LSTM)' },
  { id: '3d', short: '3D', label: '3 Hari (LSTM+XGB)' },
  { id: '7d', short: '7D', label: '7 Hari (TCN+XGB)' },
  { id: '30d', short: '30D', label: '30 Hari (TCN+XGB)' },
];

const RANGES = [
  { days: 20, label: '20H' },
  { days: 35, label: '35H' },
  { days: 60, label: '60H' },
];

const formatIdr = (val) => {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return '-';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

const formatCompactIdr = (val) => {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return '-';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}M`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}Jt`;
  return Math.round(num).toLocaleString('id-ID');
};

const computeEMA = (values, period) => {
  if (!values || values.length === 0) return [];
  const k = 2 / (period + 1);
  const result = [];
  let prev = values[0];
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if (val == null || isNaN(val)) {
      result.push(null);
      continue;
    }
    prev = i === 0 ? val : val * k + prev * (1 - k);
    result.push(prev);
  }
  return result;
};

const CandlestickChart = ({ coin = 'ETH' }) => {
  const [selectedHorizon, setSelectedHorizon] = useState('1d');
  const [rangeDays, setRangeDays] = useState(35);
  const [showEma, setShowEma] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showInterval, setShowInterval] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const crosshairRef = useRef({ x: null, y: null, active: false });
  const coinKey = (coin || 'ETH').toUpperCase();

  const { candles: rawCandles, validation, loading } = useDailyCandles(coinKey, rangeDays);
  const activePred = usePrediction(selectedHorizon, coinKey);
  const { priceData } = useLatestPrice(coinKey);

  const candles = useMemo(() => (Array.isArray(rawCandles) ? rawCandles : []), [rawCandles]);
  const lastClosedCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const isDataValid = validation ? Boolean(validation.valid) : candles.length >= 14;

  const formatWibShort = (tsOrDate) => {
    if (!tsOrDate) return '';
    const d = new Date(tsOrDate);
    if (isNaN(d.getTime())) return String(tsOrDate);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
    }).format(d);
  };

  const formatWibTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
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

  // Bangun Live Running Candle (Real-Time) yang bergerak setiap tick harga Indodax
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
    return {
      open,
      high,
      low,
      close: livePrice,
      volume: avgHistVol * 0.85,
      isLive: true,
      timestamp: priceData?.timestamp || new Date().toISOString(),
    };
  }, [priceData, lastClosedCandle, candles]);

  const hasProj = Boolean(
    activePred && !activePred.prediction_blocked && Number(activePred.predicted_price) > 0
  );

  // Bangun Proyeksi Target Candle (Strategi AI)
  const projectedCandle = useMemo(() => {
    if (!hasProj) return null;
    const baseClose = liveCandle
      ? liveCandle.close
      : lastClosedCandle
      ? Number(lastClosedCandle.close)
      : Number(activePred.current_price_at_prediction || 0);
    const predClose = Number(activePred.predicted_price);
    const upper = Number(activePred.upper_bound || activePred.auto_sell_price || predClose);
    const lower = Number(activePred.lower_bound || activePred.auto_buy_price || predClose);
    return {
      open: baseClose,
      close: predClose,
      high: Math.max(baseClose, predClose, upper),
      low: Math.min(baseClose, predClose, lower),
      volume: 0,
      isProjection: true,
      target_time: activePred.target_time,
    };
  }, [hasProj, activePred, liveCandle, lastClosedCandle]);

  // Gabungan seri candle lengkap: [Closed Candles..., Live Candle, Projected Target Candle]
  const allCandles = useMemo(() => {
    const list = candles.map((c) => ({
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close),
      volume: Number(c.volume || 0),
      timestamp: c.timestamp || c.wib_date,
      isClosed: true,
    }));
    if (liveCandle) list.push(liveCandle);
    if (projectedCandle) list.push(projectedCandle);
    return list;
  }, [candles, liveCandle, projectedCandle]);

  const targetPredLabel =
    activePred && activePred.target_time ? formatWibShort(activePred.target_time) : '';
  const startPredLabel =
    activePred && (activePred.start_prediction_at || activePred.created_at)
      ? formatWibShort(activePred.start_prediction_at || activePred.created_at)
      : '';
  const lastClosedLabel = lastClosedCandle
    ? formatWibShort(lastClosedCandle.timestamp || lastClosedCandle.wib_date)
    : '-';

  const labels = useMemo(() => {
    const out = candles.map((c) => formatWibShort(c.timestamp || c.wib_date));
    if (liveCandle) out.push('LIVE');
    if (projectedCandle) out.push(`Target ${targetPredLabel || selectedHorizon.toUpperCase()}`);
    return out;
  }, [candles, liveCandle, projectedCandle, targetPredLabel, selectedHorizon]);

  // Indikator EMA 7 & EMA 20 (hanya dihitung pada candle historis + live, tidak termasuk proyeksi)
  const { ema7, ema20 } = useMemo(() => {
    const closes = candles.map((c) => Number(c.close));
    if (liveCandle) closes.push(liveCandle.close);
    const e7 = computeEMA(closes, 7);
    const e20 = computeEMA(closes, 20);
    if (projectedCandle) {
      e7.push(null);
      e20.push(null);
    }
    return { ema7: e7, ema20: e20 };
  }, [candles, liveCandle, projectedCandle]);

  // Strategy levels
  const strategyLevels = useMemo(() => {
    const liveVal = liveCandle ? liveCandle.close : null;
    if (!hasProj) {
      return {
        liveVal,
        predCloseVal: null,
        autoBuyVal: null,
        autoSellVal: null,
        stopLossVal: null,
        upperBoundVal: null,
        lowerBoundVal: null,
      };
    }
    return {
      liveVal,
      predCloseVal: Number(activePred.predicted_price) || null,
      autoBuyVal: Number(activePred.auto_buy_price) || null,
      autoSellVal: Number(activePred.auto_sell_price) || null,
      stopLossVal: Number(activePred.stop_loss_price) || null,
      upperBoundVal: Number(activePred.upper_bound) || null,
      lowerBoundVal: Number(activePred.lower_bound) || null,
    };
  }, [hasProj, activePred, liveCandle]);

  // Batas sumbu Y (dengan ruang ekstra di bawah untuk volume histogram)
  const { yBounds, maxVolume } = useMemo(() => {
    if (allCandles.length === 0) return { yBounds: {}, maxVolume: 1 };
    const lows = allCandles.map((c) => c.low).filter((v) => v > 0);
    const highs = allCandles.map((c) => c.high).filter((v) => v > 0);

    const { predCloseVal, autoBuyVal, autoSellVal, stopLossVal, upperBoundVal, lowerBoundVal } =
      strategyLevels;
    [predCloseVal, autoBuyVal, autoSellVal, stopLossVal].forEach((v) => {
      if (v && v > 0) {
        lows.push(v);
        highs.push(v);
      }
    });
    if (showInterval) {
      [upperBoundVal, lowerBoundVal].forEach((v) => {
        if (v && v > 0) {
          lows.push(v);
          highs.push(v);
        }
      });
    }

    const minVal = Math.min(...lows);
    const maxVal = Math.max(...highs);
    const span = maxVal - minVal || minVal * 0.03;
    const bottomPad = showVolume ? span * 0.16 : span * 0.05;
    const topPad = span * 0.05;

    const vols = allCandles.map((c) => c.volume || 0);
    const maxVol = Math.max(...vols, 1);

    return {
      yBounds: {
        min: Math.max(0, Math.floor(minVal - bottomPad)),
        max: Math.ceil(maxVal + topPad),
      },
      maxVolume: maxVol,
    };
  }, [allCandles, strategyLevels, showInterval, showVolume]);

  const chartData = useMemo(() => {
    const bodyData = allCandles.map((c) => {
      const o = c.open;
      const cl = c.close;
      const minBody = Math.max(o * 0.0012, (yBounds.max - yBounds.min) * 0.004 || 1);
      if (Math.abs(cl - o) < minBody) {
        const mid = (o + cl) / 2;
        return [mid - minBody / 2, mid + minBody / 2];
      }
      return [Math.min(o, cl), Math.max(o, cl)];
    });

    const bgColors = allCandles.map((c) => {
      if (c.isProjection) return 'rgba(198, 161, 91, 0.35)';
      if (c.isLive) {
        return c.close >= c.open ? 'rgba(34, 197, 94, 0.95)' : 'rgba(244, 63, 94, 0.95)';
      }
      return c.close >= c.open ? 'rgba(16, 185, 129, 0.90)' : 'rgba(239, 68, 68, 0.88)';
    });

    const borderColors = allCandles.map((c) => {
      if (c.isProjection) return '#C6A15B';
      if (c.isLive) return c.close >= c.open ? '#4ADE80' : '#FB7185';
      return c.close >= c.open ? '#10B981' : '#EF4444';
    });

    const datasets = [
      {
        type: 'bar',
        label: `Candlestick (${coinKey}/IDR)`,
        data: bodyData,
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: allCandles.map((c) => (c.isLive || c.isProjection ? 2 : 1.2)),
        borderRadius: 2,
        borderSkipped: false,
        grouped: false,
        barPercentage: 0.78,
        categoryPercentage: 0.88,
        yAxisID: 'y',
        order: 3,
      },
    ];

    if (showVolume) {
      datasets.push({
        type: 'bar',
        label: 'Volume',
        data: allCandles.map((c) => (c.isProjection ? 0 : c.volume || 0)),
        backgroundColor: allCandles.map((c) =>
          c.isProjection
            ? 'transparent'
            : c.close >= c.open
            ? 'rgba(16, 185, 129, 0.22)'
            : 'rgba(239, 68, 68, 0.22)'
        ),
        borderWidth: 0,
        grouped: false,
        barPercentage: 0.78,
        categoryPercentage: 0.88,
        yAxisID: 'yVolume',
        order: 5,
      });
    }

    if (showEma) {
      datasets.push(
        {
          type: 'line',
          label: 'EMA 7',
          data: ema7,
          borderColor: '#F5D08A',
          borderWidth: 1.6,
          pointRadius: 0,
          tension: 0.25,
          yAxisID: 'y',
          order: 2,
        },
        {
          type: 'line',
          label: 'EMA 20',
          data: ema20,
          borderColor: '#38BDF8',
          borderWidth: 1.5,
          pointRadius: 0,
          tension: 0.25,
          yAxisID: 'y',
          order: 2,
        }
      );
    }

    return { labels, datasets };
  }, [allCandles, labels, coinKey, showVolume, showEma, ema7, ema20, yBounds]);

  // Plugin custom bergaya TradingView: Wick, Shaded 80% Zone, Horizontal Strategy Lines + Right-Axis Pills, & Crosshair
  const tradingTerminalPlugin = useMemo(
    () => ({
      id: 'tradingTerminalPlugin',
      beforeDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.y) return;
        const yScale = scales.y;

        // 1. Shaded 80% Uncertainty Band
        if (showInterval && strategyLevels.upperBoundVal && strategyLevels.lowerBoundVal) {
          const yTop = Math.max(chartArea.top, yScale.getPixelForValue(strategyLevels.upperBoundVal));
          const yBot = Math.min(chartArea.bottom, yScale.getPixelForValue(strategyLevels.lowerBoundVal));
          if (yBot > yTop) {
            ctx.save();
            const grad = ctx.createLinearGradient(0, yTop, 0, yBot);
            grad.addColorStop(0, 'rgba(198, 161, 91, 0.11)');
            grad.addColorStop(0.5, 'rgba(198, 161, 91, 0.04)');
            grad.addColorStop(1, 'rgba(198, 161, 91, 0.11)');
            ctx.fillStyle = grad;
            ctx.fillRect(chartArea.left, yTop, chartArea.right - chartArea.left, yBot - yTop);

            ctx.strokeStyle = 'rgba(198, 161, 91, 0.30)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(chartArea.left, yTop);
            ctx.lineTo(chartArea.right, yTop);
            ctx.moveTo(chartArea.left, yBot);
            ctx.lineTo(chartArea.right, yBot);
            ctx.stroke();
            ctx.restore();
          }
        }
      },
      afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.y) return;
        const yScale = scales.y;
        const meta = chart.getDatasetMeta(0);
        if (!meta) return;

        ctx.save();
        // 2. Crisp Candlestick Wicks + Glow pada Live Candle
        meta.data.forEach((barElement, index) => {
          const candle = allCandles[index];
          if (!candle) return;
          const highY = yScale.getPixelForValue(candle.high);
          const lowY = yScale.getPixelForValue(candle.low);
          const x = barElement.x;
          const isBull = candle.close >= candle.open;

          if (candle.isLive) {
            ctx.save();
            ctx.shadowColor = isBull ? 'rgba(74, 222, 128, 0.65)' : 'rgba(251, 113, 133, 0.65)';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = isBull ? '#4ADE80' : '#FB7185';
            ctx.lineWidth = 2;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(x, highY);
            ctx.lineTo(x, lowY);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.strokeStyle = candle.isProjection
              ? '#C6A15B'
              : isBull
              ? '#10B981'
              : '#EF4444';
            ctx.lineWidth = candle.isProjection ? 1.8 : 1.4;
            ctx.setLineDash(candle.isProjection ? [3, 3] : []);
            ctx.beginPath();
            ctx.moveTo(x, highY);
            ctx.lineTo(x, lowY);
            ctx.stroke();
          }
        });
        ctx.setLineDash([]);

        // 3. Horizontal Strategy Lines & TradingView-style Right-Edge Price Tags
        const rawLines = [];
        const { liveVal, predCloseVal, autoBuyVal, autoSellVal, stopLossVal } = strategyLevels;

        if (autoSellVal) {
          rawLines.push({
            val: autoSellVal,
            tag: 'SELL',
            color: '#10B981',
            bg: '#0F6B50',
            text: '#F1EEE7',
            dash: [5, 4],
            width: 1.5,
          });
        }
        if (predCloseVal) {
          rawLines.push({
            val: predCloseVal,
            tag: 'AI',
            color: '#C6A15B',
            bg: '#C6A15B',
            text: '#0B0D10',
            dash: [6, 3],
            width: 1.8,
          });
        }
        if (autoBuyVal) {
          rawLines.push({
            val: autoBuyVal,
            tag: 'BUY',
            color: '#EAB308',
            bg: '#854D0E',
            text: '#FEF08A',
            dash: [4, 4],
            width: 1.4,
          });
        }
        if (stopLossVal) {
          rawLines.push({
            val: stopLossVal,
            tag: 'SL',
            color: '#F43F5E',
            bg: '#881337',
            text: '#FECDD3',
            dash: [2, 4],
            width: 1.2,
          });
        }
        if (liveVal) {
          const isLiveUp = liveCandle && liveCandle.close >= liveCandle.open;
          rawLines.push({
            val: liveVal,
            tag: 'LIVE',
            color: isLiveUp ? '#4ADE80' : '#FB7185',
            bg: isLiveUp ? '#15803D' : '#BE123C',
            text: '#FFFFFF',
            dash: [2, 2],
            width: 1.6,
            isLiveLine: true,
          });
        }

        // Gambar garis horizontal terlebih dahulu
        const labelBoxes = [];
        rawLines.forEach((line) => {
          const y = yScale.getPixelForValue(line.val);
          if (y < chartArea.top - 4 || y > chartArea.bottom + 4) return;

          ctx.save();
          ctx.strokeStyle = line.color;
          ctx.lineWidth = line.width;
          ctx.setLineDash(line.dash);
          ctx.beginPath();
          ctx.moveTo(chartArea.left, y);
          ctx.lineTo(chartArea.right, y);
          ctx.stroke();
          ctx.restore();

          labelBoxes.push({ ...line, y });
        });

        // Hindari tabrakan label di kolom sumbu kanan (di luar area candlestick)
        labelBoxes.sort((a, b) => a.y - b.y);
        const pillH = 18;
        const gap = 3;
        for (let i = 1; i < labelBoxes.length; i++) {
          if (labelBoxes[i].y - labelBoxes[i - 1].y < pillH + gap) {
            labelBoxes[i].y = labelBoxes[i - 1].y + pillH + gap;
          }
        }
        // Dorong ke atas jika pill terbawah melewati batas bawah chartArea
        if (labelBoxes.length > 0) {
          const overflow =
            labelBoxes[labelBoxes.length - 1].y + pillH / 2 - (chartArea.bottom - 2);
          if (overflow > 0) {
            labelBoxes.forEach((b) => {
              b.y -= overflow;
            });
          }
        }

        // Gambar pill badge di luar area kanan chart (tepat di kolom sumbu Y kanan)
        ctx.font = 'bold 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        const gutterX = chartArea.right + 6;
        const maxPillW = Math.max(76, chart.width - gutterX - 2);

        labelBoxes.forEach((b) => {
          const labelText = `${b.tag} ${formatCompactIdr(b.val)}`;
          const textW = ctx.measureText(labelText).width;
          const padX = 5;
          const boxW = Math.min(textW + padX * 2, maxPillW);
          const boxX = gutterX;
          const boxY = Math.min(
            Math.max(b.y - pillH / 2, chartArea.top + 2),
            chartArea.bottom - pillH - 2
          );
          const origY = Math.min(Math.max(yScale.getPixelForValue(b.val), chartArea.top), chartArea.bottom);

          ctx.save();
          // Garis konektor tipis dari ujung kanan garis harga ke pill badge
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(chartArea.right, origY);
          ctx.lineTo(boxX, boxY + pillH / 2);
          ctx.stroke();

          ctx.fillStyle = b.bg;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, pillH, 4);
          ctx.fill();

          ctx.strokeStyle = b.color;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = b.text;
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, boxX + padX, boxY + pillH / 2 + 0.5);
          ctx.restore();
        });

        // 4. Interactive Crosshair
        const ch = crosshairRef.current;
        if (ch.active && ch.x != null && ch.y != null) {
          if (
            ch.x >= chartArea.left &&
            ch.x <= chartArea.right &&
            ch.y >= chartArea.top &&
            ch.y <= chartArea.bottom
          ) {
            ctx.save();
            ctx.strokeStyle = 'rgba(198, 161, 91, 0.38)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(ch.x, chartArea.top);
            ctx.lineTo(ch.x, chartArea.bottom);
            ctx.moveTo(chartArea.left, ch.y);
            ctx.lineTo(chartArea.right, ch.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.restore();
      },
    }),
    [allCandles, strategyLevels, showInterval, liveCandle]
  );

  const handleHover = useCallback((event, elements, chart) => {
    if (event?.x != null && event?.y != null) {
      crosshairRef.current = { x: event.x, y: event.y, active: true };
    }
    if (elements && elements.length > 0) {
      setHoveredIdx(elements[0].index);
    }
  }, []);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: {
        padding: { right: 54 },
      },
      interaction: { mode: 'index', intersect: false },
      onHover: handleHover,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(17, 24, 39, 0.96)',
          borderColor: '#C6A15B',
          borderWidth: 1,
          titleColor: '#C6A15B',
          bodyColor: '#F1EEE7',
          titleFont: { size: 11, weight: 'bold' },
          bodyFont: { size: 11, family: 'ui-monospace, monospace' },
          padding: 10,
          displayColors: false,
          callbacks: {
            title: (items) => {
              if (!items || !items.length) return '';
              const idx = items[0].dataIndex;
              const c = allCandles[idx];
              if (c?.isLive) return `⚡ LIVE CANDLE (${coinKey}/IDR)`;
              if (c?.isProjection) return `🎯 PROYEKSI AI (${selectedHorizon.toUpperCase()})`;
              return `📅 ${items[0].label} (${coinKey}/IDR)`;
            },
            label: (ctx) => {
              if (ctx.datasetIndex !== 0) return null;
              const c = allCandles[ctx.dataIndex];
              if (!c) return null;
              const pct = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
              const lines = [
                `Open  : ${formatIdr(c.open)}`,
                `High  : ${formatIdr(c.high)}`,
                `Low   : ${formatIdr(c.low)}`,
                `Close : ${formatIdr(c.close)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`,
              ];
              if (!c.isProjection && c.volume > 0) {
                lines.push(
                  `Vol   : ${Number(c.volume).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`
                );
              }
              return lines;
            },
          },
        },
      },
      scales: {
        y: {
          position: 'right',
          min: yBounds.min,
          max: yBounds.max,
          grid: { color: 'rgba(57, 51, 41, 0.35)', drawBorder: false },
          border: { display: false },
          ticks: {
            color: '#9299A5',
            font: { size: 10, family: 'ui-monospace, monospace' },
            maxTicksLimit: 7,
            callback: (val) => formatCompactIdr(val),
          },
        },
        yVolume: {
          display: false,
          min: 0,
          max: maxVolume * 5.2,
          grid: { display: false },
        },
        x: {
          grid: { color: 'rgba(25, 34, 49, 0.55)', drawBorder: false },
          border: { display: false },
          ticks: {
            color: '#9299A5',
            font: { size: 10 },
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 8,
          },
        },
      },
    }),
    [allCandles, yBounds, maxVolume, coinKey, selectedHorizon, handleHover]
  );

  // Candle yang ditampilkan di HUD OHLCV (hovered candle atau default Live Candle)
  const displayCandle =
    hoveredIdx != null && allCandles[hoveredIdx]
      ? allCandles[hoveredIdx]
      : liveCandle || (allCandles.length > 0 ? allCandles[allCandles.length - 1] : null);
  const displayPct =
    displayCandle && displayCandle.open > 0
      ? ((displayCandle.close - displayCandle.open) / displayCandle.open) * 100
      : 0;
  const isDisplayUp = displayPct >= 0;

  const decision = (activePred?.decision || 'HOLD').toUpperCase();
  const decisionColor =
    decision === 'BUY'
      ? 'bg-[#0F6B50] text-[#F1EEE7] border-[#159A74]'
      : decision === 'SELL'
      ? 'bg-rose-950/80 text-rose-300 border-rose-700/70'
      : 'bg-[#C6A15B]/20 text-[#C6A15B] border-[#C6A15B]';

  return (
    <div className="bg-[#111827] p-3.5 sm:p-5 rounded-2xl border border-[#393329] mb-6 sm:mb-8 shadow-xl">
      {/* BARIS 1: Terminal Header — Pair, Live Badge, Horizon & Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-[#393329]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CoinLogo coin={coinKey} size={22} className="shrink-0" />
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-[#F1EEE7] flex items-center gap-1.5">
              <span>{coinKey}/IDR</span>
              <span className="text-[#9299A5] font-normal hidden sm:inline">•</span>
              <span className="text-[#C6A15B] text-xs sm:text-sm font-semibold">
                Live Candlestick &amp; AI Strategy Terminal
              </span>
            </h2>
            {liveCandle && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0F6B50]/90 border border-[#159A74] text-[#F1EEE7] text-[10px] font-bold">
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
              <span className="text-[10.5px] font-mono bg-[#0B0D10] border border-[#393329] px-2 py-0.5 rounded-lg text-[#9299A5]">
                Siklus: <b className="text-[#F1EEE7]">{startPredLabel}</b> &rarr;{' '}
                <b className="text-[#C6A15B]">{targetPredLabel}</b>
              </span>
            )}
          </div>
        </div>

        {/* Controls: Horizon Selector + Range & Overlay Toggles */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="flex overflow-x-auto no-scrollbar max-w-full bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-1">
            {HORIZONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setSelectedHorizon(h.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
                  selectedHorizon === h.id
                    ? 'bg-[#C6A15B] text-[#0B0D10] shadow-sm'
                    : 'text-[#9299A5] hover:text-[#F1EEE7] hover:bg-[#192231]'
                }`}
              >
                <span className="sm:hidden">{h.short}</span>
                <span className="hidden sm:inline">{h.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between sm:justify-start gap-1.5">
            {/* Rentang Hari */}
            <div className="flex bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-0.5">
              {RANGES.map((r) => (
                <button
                  key={r.days}
                  type="button"
                  onClick={() => setRangeDays(r.days)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-mono font-bold transition-all ${
                    rangeDays === r.days
                      ? 'bg-[#192231] text-[#C6A15B] border border-[#C6A15B]/40'
                      : 'text-[#9299A5] hover:text-[#F1EEE7]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Toggle Indikator */}
            <div className="flex bg-[#0B0D10] p-1 rounded-xl border border-[#393329] gap-0.5">
              <button
                type="button"
                onClick={() => setShowEma((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                  showEma ? 'bg-[#192231] text-[#F5D08A]' : 'text-[#9299A5]'
                }`}
              >
                EMA
              </button>
              <button
                type="button"
                onClick={() => setShowInterval((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                  showInterval ? 'bg-[#192231] text-[#C6A15B]' : 'text-[#9299A5]'
                }`}
              >
                80%
              </button>
              <button
                type="button"
                onClick={() => setShowVolume((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                  showVolume ? 'bg-[#192231] text-[#38BDF8]' : 'text-[#9299A5]'
                }`}
              >
                Vol
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* BARIS 2: Live OHLCV HUD Strip (Bergerak real-time / mengikuti hover candle) */}
      {displayCandle && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-[#0B0D10] border border-[#393329]/90 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 text-[#C6A15B] font-bold font-sans text-[11px]">
              <Activity size={12} />
              {displayCandle.isLive
                ? 'LIVE CANDLE'
                : displayCandle.isProjection
                ? `TARGET ${selectedHorizon.toUpperCase()}`
                : formatWibShort(displayCandle.timestamp)}
            </span>
            <span className="text-[#9299A5]">
              O <b className="text-[#F1EEE7]">{formatIdr(displayCandle.open)}</b>
            </span>
            <span className="text-[#9299A5]">
              H <b className="text-[#22c55e]">{formatIdr(displayCandle.high)}</b>
            </span>
            <span className="text-[#9299A5]">
              L <b className="text-rose-400">{formatIdr(displayCandle.low)}</b>
            </span>
            <span className="text-[#9299A5]">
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
              <span className="flex items-center gap-1 text-[#C6A15B]">
                <span className="w-2.5 h-2 bg-[#C6A15B]/25 border border-[#C6A15B]/60 inline-block rounded-[2px]" />{' '}
                Zona 80%
              </span>
            )}
          </div>
        </div>
      )}

      {/* BARIS 3: Kanvas Grafik Candlestick Pro */}
      {loading ? (
        <div className="h-72 sm:h-96 flex items-center justify-center text-[#9299A5] text-xs animate-pulse">
          Memuat terminal candlestick real-time...
        </div>
      ) : !isDataValid ? (
        <div className="mt-4 p-5 sm:p-6 rounded-xl bg-[#0B0D10] border border-[#393329] text-center">
          <p className="text-xs text-[#9299A5]">
            Data harian belum memiliki seluruh variabel wajib (<b className="text-[#F1EEE7]">open, high, low, close, volume</b>) yang valid.
          </p>
        </div>
      ) : (
        <div
          className="h-72 sm:h-96 lg:h-[430px] mt-3 bg-[#0B0D10] p-2 sm:p-3.5 rounded-xl border border-[#393329] relative"
          onMouseLeave={() => {
            crosshairRef.current = { x: null, y: null, active: false };
            setHoveredIdx(null);
          }}
        >
          <Chart
            key={`${coinKey}-${selectedHorizon}-${rangeDays}`}
            type="bar"
            data={chartData}
            options={chartOptions}
            plugins={[tradingTerminalPlugin]}
          />
        </div>
      )}

      {/* BARIS 4: Panel Level Strategi Trading AI (Auto Buy, Prediksi Close, Auto Sell, Stop Loss) */}
      {hasProj && (
        <div className="mt-3.5 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="col-span-2 lg:col-span-1 bg-[#192231] border border-[#393329] rounded-xl p-2.5 flex items-center justify-between lg:flex-col lg:items-start lg:justify-center gap-1">
            <span className="text-[10.5px] text-[#9299A5] flex items-center gap-1">
              <Layers size={12} className="text-[#C6A15B]" /> Sinyal ({selectedHorizon.toUpperCase()})
            </span>
            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${decisionColor}`}>
              {decision}
            </span>
          </div>

          <div className="bg-[#192231] border border-[#C6A15B]/50 rounded-xl p-2.5">
            <div className="text-[10px] text-[#C6A15B] font-semibold flex items-center gap-1">
              <Target size={11} /> Target Prediksi AI
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F1EEE7] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.predCloseVal)}
            </div>
          </div>

          <div className="bg-[#192231] border border-[#393329] rounded-xl p-2.5">
            <div className="text-[10px] text-[#EAB308] font-semibold flex items-center gap-1">
              <ArrowDownCircle size={11} /> Auto Buy Zone
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F1EEE7] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.autoBuyVal)}
            </div>
          </div>

          <div className="bg-[#192231] border border-[#0F6B50] rounded-xl p-2.5">
            <div className="text-[10px] text-[#22c55e] font-semibold flex items-center gap-1">
              <ArrowUpCircle size={11} /> Auto Sell (TP)
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F1EEE7] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.autoSellVal)}
            </div>
          </div>

          <div className="bg-[#192231] border border-rose-900/70 rounded-xl p-2.5">
            <div className="text-[10px] text-rose-400 font-semibold flex items-center gap-1">
              <ShieldAlert size={11} /> Stop Loss Guard
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#F1EEE7] font-mono mt-0.5 tabular-nums">
              {formatIdr(strategyLevels.stopLossVal)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CandlestickChart;
