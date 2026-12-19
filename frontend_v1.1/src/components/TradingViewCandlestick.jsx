import React, { useEffect, useRef, useCallback } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const computeEMA = (bars, period) => {
  if (!bars || bars.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [];
  let prev = bars[0].close;
  for (let i = 0; i < bars.length; i++) {
    const c = bars[i].close;
    prev = i === 0 ? c : c * k + prev * (1 - k);
    out.push({ time: bars[i].time, value: prev });
  }
  return out;
};

const formatWibCrosshairTime = (unixSec, includeTime) => {
  const d = new Date(unixSec * 1000);
  if (Number.isNaN(d.getTime())) return '';
  if (!includeTime) {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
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
 * Komponen Grafik Candlestick Profesional berbasis TradingView Lightweight Charts v5.
 * Mendukung pan/scroll bebas (samping, atas, bawah), zoom in/out (mouse wheel, pinch, & tombol),
 * pembaruan real-time tanpa mereset posisi zoom pengguna, EMA 7/20, Volume, serta garis strategi AI.
 */
const TradingViewCandlestick = ({
  chartKey,
  bars = [],
  strategyLevels = {},
  showEma = true,
  showVolume = true,
  showInterval = true,
  precision,
  pricePrecision,
  minMove,
  priceFormatter,
  timeVisible,
  intraday,
  onHoverBar,
  onCrosshairCandle,
}) => {
  const { isLight } = useTheme();
  const effectivePrecision = pricePrecision ?? precision ?? 2;
  const effectiveMinMove =
    minMove ??
    (effectivePrecision > 0
      ? Number((1 / 10 ** effectivePrecision).toFixed(effectivePrecision))
      : 1);
  const effectiveTimeVisible = intraday ?? timeVisible ?? true;
  const effectiveOnHover = onCrosshairCandle || onHoverBar;

  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const ema7SeriesRef = useRef(null);
  const ema20SeriesRef = useRef(null);
  const priceLinesRef = useRef([]);

  const loadedKeyRef = useRef('');
  const lastBarTimeRef = useRef(null);
  const barLookupRef = useRef(new Map());
  const onHoverRef = useRef(effectiveOnHover);
  const priceFormatterRef = useRef(priceFormatter);

  useEffect(() => {
    onHoverRef.current = effectiveOnHover;
  }, [effectiveOnHover]);

  useEffect(() => {
    priceFormatterRef.current = priceFormatter;
  }, [priceFormatter]);

  // 1. Inisialisasi Chart TradingView sekali per mount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const chart = createChart(container, {
      width: container.clientWidth || 640,
      height: container.clientHeight || 380,
      layout: {
        background: { type: ColorType.Solid, color: '#050B18' },
        textColor: '#94A3B8',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: 'rgba(16, 32, 64, 0.75)' },
        horzLines: { color: 'rgba(30, 53, 94, 0.5)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(56, 189, 248, 0.55)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#102040',
        },
        horzLine: {
          color: 'rgba(56, 189, 248, 0.55)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0066FF',
        },
      },
      rightPriceScale: {
        borderColor: '#1E355E',
        scaleMargins: { top: 0.1, bottom: 0.2 },
        autoScale: true,
        entireTextOnly: false,
      },
      timeScale: {
        borderColor: '#1E355E',
        timeVisible: effectiveTimeVisible,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 9,
        minBarSpacing: 3,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
        mouseWheel: true,
        pinch: true,
      },
      localization: {
        timeFormatter: (time) => formatWibCrosshairTime(Number(time), effectiveTimeVisible),
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#EF4444',
      borderUpColor: '#22C55E',
      borderDownColor: '#F43F5E',
      wickUpColor: '#22C55E',
      wickDownColor: '#F43F5E',
      priceLineVisible: true,
      lastValueVisible: true,
      priceFormat: {
        type: 'custom',
        precision: effectivePrecision,
        minMove: effectiveMinMove,
        formatter: (p) =>
          priceFormatterRef.current
            ? priceFormatterRef.current(p)
            : Number(p).toFixed(effectivePrecision),
      },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const ema7Series = chart.addSeries(LineSeries, {
      color: '#F5D08A',
      lineWidth: 1.5,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });

    const ema20Series = chart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1.5,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });

    chart.subscribeCrosshairMove((param) => {
      if (!onHoverRef.current) return;
      if (!param || !param.time) {
        onHoverRef.current(null);
        return;
      }
      const found = barLookupRef.current.get(Number(param.time));
      onHoverRef.current(found || null);
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema7SeriesRef.current = ema7Series;
    ema20SeriesRef.current = ema20Series;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema7SeriesRef.current = null;
      ema20SeriesRef.current = null;
      priceLinesRef.current = [];
      loadedKeyRef.current = '';
      lastBarTimeRef.current = null;
    };
  }, [effectivePrecision, effectiveMinMove, effectiveTimeVisible]);

  // 2. Sinkronisasi data candlestick, volume & EMA (preserve pan/zoom saat live tick!)
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const ema7Series = ema7SeriesRef.current;
    const ema20Series = ema20SeriesRef.current;
    if (!chart || !candleSeries || !bars || bars.length === 0) return;

    // Sort & deduplicate strictly increasing timestamps (mendukung b.time Unix sec maupun b.timestamp ISO)
    const dedup = new Map();
    for (const b of bars) {
      let t = Number(b.time);
      if (!Number.isFinite(t)) {
        const rawTs = b.timestamp || b.wib_date;
        const parsedMs = rawTs ? Date.parse(String(rawTs)) : NaN;
        if (Number.isFinite(parsedMs)) {
          t = Math.floor(parsedMs / 1000);
        }
      }
      const open = Number(b.open);
      const high = Number(b.high);
      const low = Number(b.low);
      const close = Number(b.close);
      if (
        !Number.isFinite(t) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close)
      ) {
        continue;
      }
      dedup.set(t, {
        ...b,
        time: t,
        rawTimestamp: b.timestamp || b.wib_date || b.rawTimestamp,
        open,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        close,
        volume: Number(b.volume || 0),
      });
    }
    const sortedRaw = Array.from(dedup.values()).sort((a, b) => a.time - b.time);
    if (sortedRaw.length === 0) return;

    // 1. Perbaiki candle degenerate (feed FX seperti Yahoo =X sering mengirim open === close):
    //    pada pasar spot kontinu, open candle mengikuti close candle sebelumnya jika open === close.
    const degenerateCount = sortedRaw.filter((b) => Math.abs(b.close - b.open) < 1e-12).length;
    const needsContinuousOpen = degenerateCount > sortedRaw.length * 0.4;

    // 2. Deteksi apakah seluruh bar tidak punya volume bursa (Spot Forex = 0) -> gunakan Tick Activity Volume
    const hasExchangeVolume = sortedRaw.some((b) => b.volume > 0);

    const cleanBars = sortedRaw.map((b, idx) => {
      let open = b.open;
      if (needsContinuousOpen && idx > 0) {
        const prevClose = sortedRaw[idx - 1].close;
        if (Math.abs(b.close - b.open) < 1e-12 && Number.isFinite(prevClose)) {
          open = prevClose;
        }
      }
      const close = b.close;
      const high = Math.max(b.high, open, close);
      const low = Math.min(b.low, open, close);

      let volume = b.volume;
      if (!hasExchangeVolume) {
        // Tick-activity proxy (standar terminal FX saat exchange volume = 0)
        const rangeMove = Math.abs(high - low) + Math.abs(close - open) * 0.65;
        const baseScale = close > 0 ? (rangeMove / close) * 100000 : rangeMove;
        volume = Math.max(1, Number(baseScale.toFixed(2)));
      }

      return {
        ...b,
        open,
        high,
        low,
        close,
        volume,
      };
    });

    barLookupRef.current = new Map(cleanBars.map((b) => [b.time, b]));

    const latest = cleanBars[cleanBars.length - 1];
    const isSameChart = loadedKeyRef.current === chartKey;
    const canIncrementalUpdate =
      isSameChart &&
      lastBarTimeRef.current != null &&
      latest.time >= lastBarTimeRef.current &&
      cleanBars.length >= 2;

    const ema7Data = computeEMA(cleanBars, 7);
    const ema20Data = computeEMA(cleanBars, 20);

    if (canIncrementalUpdate) {
      // Live update mulus: posisi scroll & zoom pengguna tetap 100% terjaga!
      candleSeries.update({
        time: latest.time,
        open: latest.open,
        high: latest.high,
        low: latest.low,
        close: latest.close,
      });
      if (volumeSeries) {
        volumeSeries.update({
          time: latest.time,
          value: latest.volume,
          color:
            latest.close >= latest.open
              ? 'rgba(16, 185, 129, 0.35)'
              : 'rgba(239, 68, 68, 0.35)',
        });
      }
      if (ema7Series && showEma && ema7Data.length > 0) {
        ema7Series.update(ema7Data[ema7Data.length - 1]);
      }
      if (ema20Series && showEma && ema20Data.length > 0) {
        ema20Series.update(ema20Data[ema20Data.length - 1]);
      }
      lastBarTimeRef.current = latest.time;
    } else {
      candleSeries.setData(
        cleanBars.map((b) => ({
          time: b.time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
      if (volumeSeries) {
        volumeSeries.setData(
          cleanBars.map((b) => ({
            time: b.time,
            value: b.volume,
            color:
              b.close >= b.open
                ? 'rgba(16, 185, 129, 0.38)'
                : 'rgba(239, 68, 68, 0.38)',
          }))
        );
      }
      if (ema7Series) ema7Series.setData(ema7Data);
      if (ema20Series) ema20Series.setData(ema20Data);

      // Tampilan awal ideal (~65 candle terakhir + ruang kanan) saat berganti instrumen/horizon
      const total = cleanBars.length;
      const visibleCount = Math.min(total, 65);
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, total - visibleCount),
        to: total + 6,
      });
      chart.priceScale('right').applyOptions({ autoScale: true });

      loadedKeyRef.current = chartKey;
      lastBarTimeRef.current = latest.time;
    }
  }, [chartKey, bars, showEma, showVolume]);

  // 3. Toggle visibilitas EMA & Volume secara instan tanpa reset zoom
  useEffect(() => {
    if (ema7SeriesRef.current) ema7SeriesRef.current.applyOptions({ visible: showEma });
    if (ema20SeriesRef.current) ema20SeriesRef.current.applyOptions({ visible: showEma });
    if (volumeSeriesRef.current) volumeSeriesRef.current.applyOptions({ visible: showVolume });
  }, [showEma, showVolume]);

  // 3b. Sinkronisasi tema Gelap / Terang pada kanvas TradingView tanpa reset pan/zoom
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isLight ? '#FFFFFF' : '#050B18' },
        textColor: isLight ? '#475569' : '#94A3B8',
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(203, 213, 225, 0.55)' : 'rgba(16, 32, 64, 0.75)' },
        horzLines: { color: isLight ? 'rgba(203, 213, 225, 0.55)' : 'rgba(30, 53, 94, 0.5)' },
      },
      crosshair: {
        vertLine: {
          color: isLight ? 'rgba(0, 102, 255, 0.45)' : 'rgba(56, 189, 248, 0.55)',
          labelBackgroundColor: isLight ? '#021B54' : '#102040',
        },
        horzLine: {
          color: isLight ? 'rgba(0, 102, 255, 0.45)' : 'rgba(56, 189, 248, 0.55)',
          labelBackgroundColor: '#0066FF',
        },
      },
      rightPriceScale: {
        borderColor: isLight ? '#D5E0F0' : '#1E355E',
      },
      timeScale: {
        borderColor: isLight ? '#D5E0F0' : '#1E355E',
      },
    });
    if (ema7SeriesRef.current) {
      ema7SeriesRef.current.applyOptions({ color: isLight ? '#D97706' : '#F5D08A' });
    }
    if (ema20SeriesRef.current) {
      ema20SeriesRef.current.applyOptions({ color: isLight ? '#0066FF' : '#38BDF8' });
    }
  }, [isLight]);

  // 4. Garis Strategi Trading Aktif di Sumbu Kanan (Auto Sell, Target AI, Auto Buy, Stop Loss, Batas 80%)
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    if (!candleSeries) return;

    for (const line of priceLinesRef.current) {
      try {
        candleSeries.removePriceLine(line);
      } catch {
        // ignore if already removed
      }
    }
    priceLinesRef.current = [];

    const defs = [
      {
        price: strategyLevels.autoSellVal,
        color: '#10B981',
        lineWidth: 1.5,
        lineStyle: LineStyle.Dashed,
        title: 'SELL (TP)',
      },
      {
        price: strategyLevels.predCloseVal,
        color: isLight ? '#0066FF' : '#38BDF8',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        title: 'TARGET AI',
      },
      {
        price: strategyLevels.autoBuyVal,
        color: '#EAB308',
        lineWidth: 1.5,
        lineStyle: LineStyle.Dashed,
        title: 'AUTO BUY',
      },
      {
        price: strategyLevels.stopLossVal,
        color: '#F43F5E',
        lineWidth: 1.5,
        lineStyle: LineStyle.Dotted,
        title: 'STOP LOSS',
      },
    ];

    if (showInterval) {
      defs.push(
        {
          price: strategyLevels.upperBoundVal,
          color: 'rgba(56, 189, 248, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.SparseDotted,
          title: '',
          axisLabelVisible: false,
        },
        {
          price: strategyLevels.lowerBoundVal,
          color: 'rgba(56, 189, 248, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.SparseDotted,
          title: '',
          axisLabelVisible: false,
        }
      );
    }

    for (const d of defs) {
      if (typeof d.price === 'number' && Number.isFinite(d.price) && d.price > 0) {
        const line = candleSeries.createPriceLine({
          price: d.price,
          color: d.color,
          lineWidth: d.lineWidth,
          lineStyle: d.lineStyle,
          axisLabelVisible: d.axisLabelVisible ?? true,
          title: d.title,
        });
        priceLinesRef.current.push(line);
      }
    }
  }, [strategyLevels, showInterval, isLight]);

  // Kontrol Zoom In / Zoom Out / Reset View
  const handleZoom = useCallback((factor) => {
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const center = (range.from + range.to) / 2;
    const halfSpan = ((range.to - range.from) / 2) * factor;
    const clampedHalf = Math.max(6, Math.min(halfSpan, 250));
    chart.timeScale().setVisibleLogicalRange({
      from: center - clampedHalf,
      to: center + clampedHalf,
    });
  }, []);

  const handleResetView = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const total = barLookupRef.current.size;
    const visibleCount = Math.min(total || 65, 65);
    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, total - visibleCount),
      to: total + 6,
    });
    chart.priceScale('right').applyOptions({ autoScale: true });
  }, []);

  return (
    <div className="relative h-80 sm:h-[420px] lg:h-[460px] w-full bg-[#050B18] rounded-xl border border-[#1E355E] overflow-hidden select-none">
      {/* Toolbar Mikro Zoom & Reset (Kiri Atas Kanvas) */}
      <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1 bg-[#0A162E]/90 backdrop-blur-md border border-[#1E355E] rounded-lg p-1 shadow-md">
        <button
          type="button"
          onClick={() => handleZoom(0.75)}
          title="Perbesar Grafik (Zoom In)"
          className="p-1.5 rounded text-[#94A3B8] hover:text-[#38BDF8] hover:bg-[#102040] transition-colors"
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          onClick={() => handleZoom(1.33)}
          title="Perkecil Grafik (Zoom Out)"
          className="p-1.5 rounded text-[#94A3B8] hover:text-[#38BDF8] hover:bg-[#102040] transition-colors"
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          title="Reset Tampilan & Auto-Scale"
          className="px-2 py-1 rounded text-[10px] font-mono font-bold text-[#94A3B8] hover:text-[#38BDF8] hover:bg-[#102040] transition-colors flex items-center gap-1"
        >
          <Maximize2 size={12} />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Petunjuk Interaksi Singkat */}
      <div className="pointer-events-none absolute bottom-8 left-3 z-10 hidden sm:block text-[9.5px] font-mono text-[#94A3B8]/70 bg-[#050B18]/75 px-2 py-0.5 rounded">
        Drag grafik untuk geser · Drag sumbu harga untuk geser atas/bawah · Scroll/Pinch untuk zoom
      </div>

      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};

export default TradingViewCandlestick;
