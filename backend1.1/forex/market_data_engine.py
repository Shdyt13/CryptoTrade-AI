import math
import os
import threading
import time
from datetime import datetime, timezone
from typing import Any

import requests


INSTRUMENTS = {
    "EURUSD": "EUR/USD",
    "GBPUSD": "GBP/USD",
    "USDJPY": "USD/JPY",
    "XAUUSD": "XAU/USD",
    "AUDUSD": "AUD/USD",
    "USDCAD": "USD/CAD",
    "USDIDR": "USD/IDR",
}

STRATEGY_TIMEFRAMES = {
    "scalping": ("1m", "5m"),
    "day_trading": ("15m", "1h"),
    "swing_trading": ("4h", "1d"),
}

PROVIDER_ROUTES = {
    "scalping": ("mt5", "dukascopy", "yahoo_finance"),
    "day_trading": ("trading_data", "mt5", "dukascopy", "yahoo_finance"),
    "swing_trading": ("twelve_data", "dukascopy", "yahoo_finance"),
}

TWELVE_DATA_INTERVALS = {
    "1m": "1min",
    "5m": "5min",
    "15m": "15min",
    "1h": "1h",
    "4h": "4h",
    "1d": "1day",
}

YAHOO_FINANCE_SYMBOLS = {
    "EUR/USD": "EURUSD=X",
    "GBP/USD": "GBPUSD=X",
    "USD/JPY": "USDJPY=X",
    "XAU/USD": "GC=F",
    "AUD/USD": "AUDUSD=X",
    "USD/CAD": "USDCAD=X",
    "USD/IDR": "USDIDR=X",
}

YAHOO_FINANCE_INTERVALS = {
    "1m": ("1m", "5d"),
    "5m": ("5m", "5d"),
    "15m": ("15m", "5d"),
    "1h": ("60m", "1mo"),
    "4h": ("60m", "3mo"),
    "1d": ("1d", "1y"),
}


class MarketDataError(RuntimeError):
    """Raised when no configured market-data provider returns valid candles."""


class MarketDataEngine:
    def __init__(
        self,
        environ: dict[str, str] | None = None,
        http_get: Any = requests.get,
        timeout: float = 10.0,
    ):
        self.environ = environ if environ is not None else os.environ
        self.http_get = http_get
        self.timeout = timeout
        self._cache = {}
        self._cache_lock = threading.Lock()

    def fetch_bars(
        self,
        instrument: str,
        strategy: str,
        timeframe: str,
        limit: int = 200,
    ) -> dict[str, Any]:
        symbol = self._normalize_instrument(instrument)
        strategy_key = strategy.lower()
        timeframe_key = timeframe.lower()
        if strategy_key not in STRATEGY_TIMEFRAMES:
            raise ValueError(f"Unsupported strategy: {strategy}")
        if timeframe_key not in STRATEGY_TIMEFRAMES[strategy_key]:
            raise ValueError(
                f"Timeframe {timeframe} is not available for {strategy_key}"
            )
        if not 1 <= limit <= 1000:
            raise ValueError("limit must be between 1 and 1000")

        cache_key = (symbol, strategy_key, timeframe_key, limit)
        with self._cache_lock:
            cached = self._cache.get(cache_key)
            if cached and cached[0] > time.monotonic():
                return cached[1]

        errors = []
        providers = (
            ("twelve_data", "yahoo_finance")
            if symbol == "USD/IDR"
            else PROVIDER_ROUTES[strategy_key]
        )
        for provider in providers:
            try:
                bars = self._fetch_from_provider(
                    provider, symbol, timeframe_key, limit
                )
                normalized = self._normalize_bars(bars, limit)
                if normalized:
                    result = {
                        "instrument": symbol,
                        "strategy": strategy_key,
                        "timeframe": timeframe_key,
                        "provider": provider,
                        "bars": normalized,
                        "latest": normalized[-1],
                        "cache_ttl_seconds": self._cache_ttl(provider),
                        "fetched_at": datetime.now(timezone.utc).isoformat(),
                    }
                    with self._cache_lock:
                        self._cache[cache_key] = (
                            time.monotonic() + self._cache_ttl(provider),
                            result,
                        )
                    return result
                errors.append(f"{provider}: provider returned no valid candles")
            except (MarketDataError, requests.RequestException, ValueError) as exc:
                errors.append(f"{provider}: {exc}")

        raise MarketDataError(
            f"No market data available for {symbol} {timeframe_key} "
            f"({strategy_key}); " + "; ".join(errors)
        )

    def _cache_ttl(self, provider: str) -> float:
        if provider == "twelve_data":
            return max(
                60.0,
                float(self.environ.get("FOREX_TWELVE_DATA_CACHE_SECONDS", "900")),
            )
        if provider == "yahoo_finance":
            return max(
                2.0,
                float(self.environ.get("FOREX_YAHOO_CACHE_SECONDS", "3")),
            )
        return max(1.0, float(self.environ.get("FOREX_LIVE_CACHE_SECONDS", "2")))

    @staticmethod
    def _normalize_instrument(instrument: str) -> str:
        clean = instrument.upper().replace("/", "").replace("_", "").replace("-", "")
        if clean not in INSTRUMENTS:
            raise ValueError(f"Unsupported forex instrument: {instrument}")
        return INSTRUMENTS[clean]

    def _fetch_from_provider(
        self, provider: str, symbol: str, timeframe: str, limit: int
    ) -> list[dict[str, Any]]:
        if provider == "twelve_data":
            return self._fetch_twelve_data(symbol, timeframe, limit)
        if provider == "yahoo_finance":
            return self._fetch_yahoo_finance(symbol, timeframe, limit)

        env_key = {
            "mt5": "FOREX_MT5_BRIDGE_URL",
            "dukascopy": "FOREX_DUKASCOPY_NODE_URL",
            "trading_data": "FOREX_TRADING_DATA_URL",
        }[provider]
        base_url = self.environ.get(env_key, "").strip()
        if not base_url:
            raise MarketDataError(f"{env_key} is not configured")
        req_timeout = min(self.timeout, 5.0) if provider == "dukascopy" else self.timeout
        response = self.http_get(
            f"{base_url.rstrip('/')}/api/forex/candles",
            params={
                "instrument": symbol,
                "timeframe": timeframe,
                "limit": limit,
            },
            timeout=req_timeout,
        )
        try:
            response.raise_for_status()
        except requests.HTTPError as exc:
            try:
                error_payload = response.json()
            except ValueError:
                raise
            detail = (
                error_payload.get("detail")
                if isinstance(error_payload, dict)
                else None
            )
            if isinstance(detail, str) and detail:
                raise MarketDataError(detail) from exc
            raise
        payload = response.json()
        bars = payload.get("bars") if isinstance(payload, dict) else None
        if not isinstance(bars, list):
            raise MarketDataError("bridge response must contain a bars array")
        return bars

    def _fetch_twelve_data(
        self, symbol: str, timeframe: str, limit: int
    ) -> list[dict[str, Any]]:
        api_key = self.environ.get("TWELVE_DATA_API_KEY", "").strip()
        if not api_key:
            raise MarketDataError("TWELVE_DATA_API_KEY is not configured")
        response = self.http_get(
            "https://api.twelvedata.com/time_series",
            params={
                "symbol": symbol,
                "interval": TWELVE_DATA_INTERVALS[timeframe],
                "outputsize": limit,
                "order": "ASC",
                "timezone": "UTC",
                "apikey": api_key,
            },
            timeout=self.timeout,
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict) or payload.get("status") == "error":
            message = (
                payload.get("message", "invalid provider response")
                if isinstance(payload, dict)
                else "invalid provider response"
            )
            raise MarketDataError(f"Twelve Data: {message}")
        bars = payload.get("values")
        if not isinstance(bars, list):
            raise MarketDataError("Twelve Data response does not contain values")
        return bars

    def _fetch_yahoo_finance(
        self, symbol: str, timeframe: str, limit: int
    ) -> list[dict[str, Any]]:
        enabled = self.environ.get("FOREX_YAHOO_FINANCE_ENABLED", "").strip().lower()
        if enabled not in ("1", "true", "yes", "on"):
            raise MarketDataError("FOREX_YAHOO_FINANCE_ENABLED is not enabled")

        yf_symbol = YAHOO_FINANCE_SYMBOLS.get(symbol)
        if not yf_symbol:
            raise MarketDataError(f"Yahoo Finance symbol not mapped for {symbol}")

        yf_interval, yf_range = YAHOO_FINANCE_INTERVALS[timeframe]
        response = self.http_get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{yf_symbol}",
            params={"interval": yf_interval, "range": yf_range},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=self.timeout,
        )
        response.raise_for_status()
        payload = response.json()
        results = (payload.get("chart") or {}).get("result") if isinstance(payload, dict) else None
        if not isinstance(results, list) or not results:
            raise MarketDataError("Yahoo Finance returned no chart result")

        series = results[0] or {}
        timestamps = series.get("timestamp") or []
        quotes = ((series.get("indicators") or {}).get("quote") or [{}])[0] or {}
        opens = quotes.get("open") or []
        highs = quotes.get("high") or []
        lows = quotes.get("low") or []
        closes = quotes.get("close") or []
        volumes = quotes.get("volume") or []

        raw_bars = []
        for idx, ts in enumerate(timestamps):
            if ts is None:
                continue
            o = opens[idx] if idx < len(opens) else None
            h = highs[idx] if idx < len(highs) else None
            l = lows[idx] if idx < len(lows) else None
            c = closes[idx] if idx < len(closes) else None
            v = volumes[idx] if idx < len(volumes) else None
            if None in (o, h, l, c):
                continue
            raw_bars.append(
                {
                    "ts_epoch": int(ts),
                    "timestamp": datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat(),
                    "open": o,
                    "high": h,
                    "low": l,
                    "close": c,
                    "volume": v if v is not None and v >= 0 else None,
                }
            )

        if timeframe == "4h" and raw_bars:
            buckets: dict[int, dict[str, Any]] = {}
            for bar in raw_bars:
                bucket = bar["ts_epoch"] - (bar["ts_epoch"] % 14400)
                if bucket not in buckets:
                    buckets[bucket] = {
                        "timestamp": datetime.fromtimestamp(bucket, tz=timezone.utc).isoformat(),
                        "open": bar["open"],
                        "high": bar["high"],
                        "low": bar["low"],
                        "close": bar["close"],
                        "volume": bar["volume"],
                    }
                else:
                    existing = buckets[bucket]
                    existing["high"] = max(existing["high"], bar["high"])
                    existing["low"] = min(existing["low"], bar["low"])
                    existing["close"] = bar["close"]
                    if bar["volume"] is not None:
                        existing["volume"] = (existing["volume"] or 0.0) + bar["volume"]
            return list(buckets.values())[-limit:]

        return raw_bars[-limit:]

    @staticmethod
    def _normalize_bars(
        bars: list[dict[str, Any]], limit: int
    ) -> list[dict[str, Any]]:
        normalized = []
        for bar in bars:
            try:
                timestamp_value = (
                    bar.get("timestamp")
                    or bar.get("datetime")
                    or bar.get("time")
                    or bar.get("date")
                )
                if timestamp_value is None:
                    continue
                timestamp = datetime.fromisoformat(
                    str(timestamp_value).replace("Z", "+00:00")
                )
                if timestamp.tzinfo is None:
                    timestamp = timestamp.replace(tzinfo=timezone.utc)
                values = {
                    key: float(bar[key])
                    for key in ("open", "high", "low", "close")
                }
                if not all(math.isfinite(value) for value in values.values()):
                    continue
                if (
                    values["low"] > values["high"]
                    or values["low"] > min(values["open"], values["close"])
                    or values["high"] < max(values["open"], values["close"])
                ):
                    continue
                raw_volume = bar.get("volume")
                try:
                    volume = float(raw_volume) if raw_volume is not None else None
                    if volume is not None and (
                        not math.isfinite(volume) or volume < 0
                    ):
                        volume = None
                except (TypeError, ValueError):
                    volume = None
                normalized.append(
                    {
                        "timestamp": timestamp.astimezone(timezone.utc).isoformat(),
                        **values,
                        "volume": volume,
                    }
                )
            except (KeyError, TypeError, ValueError, OverflowError):
                continue

        normalized.sort(key=lambda item: item["timestamp"])
        deduplicated = {bar["timestamp"]: bar for bar in normalized}
        return list(deduplicated.values())[-limit:]


def convert_price_to_idr(
    instrument: str, native_price: float, usd_idr_rate: float
) -> float:
    symbol = MarketDataEngine._normalize_instrument(instrument)
    if native_price <= 0 or usd_idr_rate <= 0:
        raise ValueError("Prices used for IDR conversion must be positive")

    base_currency, quote_currency = symbol.split("/")
    if quote_currency == "USD":
        quote_to_idr = usd_idr_rate
    elif base_currency == "USD" and quote_currency in ("JPY", "CAD"):
        quote_to_idr = usd_idr_rate / native_price
    else:
        raise ValueError(f"IDR conversion is not supported for {symbol}")
    return native_price * quote_to_idr
