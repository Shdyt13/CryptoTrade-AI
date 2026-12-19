import os
import sys
import unittest

import requests

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from forex.market_data_engine import (
    MarketDataEngine,
    MarketDataError,
    convert_price_to_idr,
)


class _Response:
    def __init__(self, payload, error=None):
        self.payload = payload
        self.error = error

    def raise_for_status(self):
        if self.error:
            raise self.error
        return None

    def json(self):
        return self.payload


class TestForexMarketDataEngine(unittest.TestCase):
    def test_routes_scalping_to_configured_fallback_and_normalizes_bars(self):
        engine = MarketDataEngine(
            environ={"FOREX_DUKASCOPY_NODE_URL": "http://dukascopy-bridge"},
            http_get=lambda *args, **kwargs: _Response(
                {
                    "bars": [
                        {
                            "timestamp": "2026-11-29T10:01:00Z",
                            "open": 1.1,
                            "high": 1.2,
                            "low": 1.0,
                            "close": 1.15,
                            "volume": "N/A",
                        }
                    ]
                }
            ),
        )

        result = engine.fetch_bars("EUR/USD", "scalping", "1m", 10)

        self.assertEqual(result["provider"], "dukascopy")
        self.assertEqual(result["instrument"], "EUR/USD")
        self.assertEqual(result["latest"]["close"], 1.15)
        self.assertIsNone(result["latest"]["volume"])

    def test_rejects_timeframes_outside_strategy(self):
        engine = MarketDataEngine(environ={})

        with self.assertRaisesRegex(ValueError, "not available"):
            engine.fetch_bars("EURUSD", "scalping", "15m")

    def test_reports_missing_provider_configuration(self):
        engine = MarketDataEngine(environ={})

        with self.assertRaises(MarketDataError) as error:
            engine.fetch_bars("GBPUSD", "day_trading", "15m")

        self.assertIn("FOREX_TRADING_DATA_URL is not configured", str(error.exception))
        self.assertIn("FOREX_MT5_BRIDGE_URL is not configured", str(error.exception))

    def test_includes_bridge_error_detail_when_provider_returns_http_error(self):
        engine = MarketDataEngine(
            environ={"FOREX_DUKASCOPY_NODE_URL": "http://dukascopy-bridge"},
            http_get=lambda *args, **kwargs: _Response(
                {"detail": "Dukascopy data retrieval failed (ETIMEDOUT)"},
                error=requests.HTTPError("502 Server Error"),
            ),
        )

        with self.assertRaises(MarketDataError) as error:
            engine.fetch_bars("EUR/USD", "scalping", "5m")

        self.assertIn("Dukascopy data retrieval failed (ETIMEDOUT)", str(error.exception))

    def test_discards_invalid_ohlc_and_deduplicates_timestamps(self):
        bars = [
            {
                "timestamp": "2026-11-29T10:00:00Z",
                "open": 1.1,
                "high": 1.2,
                "low": 1.0,
                "close": 1.15,
                "volume": 5,
            },
            {
                "timestamp": "2026-11-29T10:00:00Z",
                "open": 1.1,
                "high": 1.3,
                "low": 1.0,
                "close": 1.25,
                "volume": 6,
            },
            {
                "timestamp": "2026-11-29T10:02:00Z",
                "open": 1.1,
                "high": 1.0,
                "low": 1.2,
                "close": 1.15,
                "volume": 5,
            },
        ]

        normalized = MarketDataEngine._normalize_bars(bars, 20)

        self.assertEqual(len(normalized), 1)
        self.assertEqual(normalized[0]["close"], 1.25)

    def test_twelve_data_provider_receives_utc_time_series_request(self):
        requests_seen = []

        def fake_get(url, params, timeout):
            requests_seen.append((url, params, timeout))
            return _Response(
                {
                    "values": [
                        {
                            "datetime": "2026-11-29 10:00:00",
                            "open": "1.1",
                            "high": "1.2",
                            "low": "1.0",
                            "close": "1.15",
                        }
                    ]
                }
            )

        engine = MarketDataEngine(
            environ={"TWELVE_DATA_API_KEY": "test-key"},
            http_get=fake_get,
        )
        result = engine.fetch_bars("XAUUSD", "swing_trading", "4h", 20)
        cached_result = engine.fetch_bars("XAUUSD", "swing_trading", "4h", 20)

        self.assertEqual(result["provider"], "twelve_data")
        self.assertEqual(cached_result["fetched_at"], result["fetched_at"])
        self.assertEqual(requests_seen[0][1]["symbol"], "XAU/USD")
        self.assertEqual(requests_seen[0][1]["interval"], "4h")
        self.assertEqual(requests_seen[0][1]["timezone"], "UTC")
        self.assertEqual(len(requests_seen), 1)

    def test_usd_idr_conversion_rate_uses_twelve_data_for_all_strategies(self):
        requests_seen = []

        def fake_get(url, params, timeout):
            requests_seen.append(params)
            return _Response(
                {
                    "values": [
                        {
                            "datetime": "2026-11-29 10:00:00",
                            "open": "16000",
                            "high": "16010",
                            "low": "15990",
                            "close": "16000",
                        }
                    ]
                }
            )

        engine = MarketDataEngine(
            environ={"TWELVE_DATA_API_KEY": "test-key"},
            http_get=fake_get,
        )

        result = engine.fetch_bars("USD/IDR", "scalping", "1m", 1)

        self.assertEqual(result["provider"], "twelve_data")
        self.assertEqual(requests_seen[0]["symbol"], "USD/IDR")

    def test_idr_valuation_converts_quote_currency_for_supported_pairs(self):
        self.assertAlmostEqual(convert_price_to_idr("EURUSD", 1.1, 16000), 17600)
        self.assertAlmostEqual(convert_price_to_idr("USDJPY", 150, 16000), 16000)
        self.assertAlmostEqual(convert_price_to_idr("USDCAD", 1.4, 16000), 16000)
        self.assertAlmostEqual(convert_price_to_idr("XAUUSD", 2000, 16000), 32000000)

    def test_yahoo_finance_fallback_normalizes_and_resamples_4h_bars(self):
        def fake_get(url, params=None, headers=None, timeout=10):
            return _Response(
                {
                    "chart": {
                        "result": [
                            {
                                "timestamp": [1732838400, 1732842000, 1732852800],
                                "indicators": {
                                    "quote": [
                                        {
                                            "open": [1.09, 1.095, 1.10],
                                            "high": [1.098, 1.102, 1.108],
                                            "low": [1.088, 1.093, 1.099],
                                            "close": [1.095, 1.10, 1.105],
                                            "volume": [10, 20, 15],
                                        }
                                    ]
                                },
                            }
                        ]
                    }
                }
            )

        engine = MarketDataEngine(
            environ={"FOREX_YAHOO_FINANCE_ENABLED": "true"},
            http_get=fake_get,
        )
        result = engine.fetch_bars("EURUSD", "swing_trading", "4h", 10)

        self.assertEqual(result["provider"], "yahoo_finance")
        self.assertEqual(len(result["bars"]), 2)
        self.assertEqual(result["bars"][0]["high"], 1.102)
        self.assertEqual(result["bars"][0]["close"], 1.10)
        self.assertEqual(result["bars"][1]["close"], 1.105)


if __name__ == "__main__":
    unittest.main()
