import asyncio
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone
import pandas as pd
import pytz

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from bootstrap import start_background_bootstrap
from config import COINS, DEFAULT_COIN, MODEL_VERSION, REQUIRED_DAILY_VARIABLES, TIMEFRAMES
from database import (
    check_db_health,
    evaluation_metrics_summary,
    get_daily_candles,
    get_latest_drift_status,
    get_model_metrics,
    get_model_registry,
    init_db,
    latest_active_target_date_wib,
    latest_prediction,
    latest_price,
    prediction_history,
)
from decision.signal_engine import generate_decision, validate_daily_ohlcv
from features.feature_pipeline import summarize_market_regime
from ingestion.fetcher import (
    WIB_TZ,
    fetch_ohlcv_df,
    get_indodax_price,
    save_to_database,
)
from forex.market_data_engine import (
    INSTRUMENTS as FOREX_INSTRUMENTS,
    PROVIDER_ROUTES as FOREX_PROVIDER_ROUTES,
    STRATEGY_TIMEFRAMES as FOREX_STRATEGY_TIMEFRAMES,
    MarketDataEngine,
    MarketDataError,
    convert_price_to_idr,
)
from forex.predictor import generate_forex_prediction
from monitoring.drift_monitor import analyze_coin_drift


raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost,http://localhost:80,http://localhost:5173,http://127.0.0.1,http://127.0.0.1:80,http://127.0.0.1:5173",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app = FastAPI(title="CryptoTrade AI — Production Market Intelligence & Prediction API (ETH & SUI)")
forex_market_data = MarketDataEngine()
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins if allowed_origins != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serialize(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {key: serialize(item) for key, item in value.items()}
    if isinstance(value, list):
        return [serialize(item) for item in value]
    return value


def _normalize_coin(symbol: str) -> str:
    clean = symbol.upper().replace("-IDR", "").replace("_IDR", "").replace("IDR", "")
    return clean if clean in COINS else symbol.upper()


def get_coin_candles_and_validation(coin: str, limit: int = 90, min_rows: int = 14) -> dict:
    """
    Mengambil data candle harian (open, high, low, close, volume) yang SUDAH LENGKAP / CLOSED
    (tanggal < hari ini WIB) untuk input model & grafik, serta memisahkan candle hari ini
    yang sedang berjalan (belum memiliki Close akhir hari).
    """
    coin_code = _normalize_coin(coin)
    today_wib = datetime.now(WIB_TZ).date()
    yesterday_wib = today_wib - timedelta(days=1)
    rows = get_daily_candles(coin_code, limit=limit + 5)

    needs_fresh_fetch = len(rows) < min_rows + 1
    if rows:
        last_ts = rows[-1].get("timestamp")
        last_dt = datetime.fromisoformat(last_ts) if isinstance(last_ts, str) else last_ts
        if last_dt.tzinfo is None:
            last_dt = pytz.utc.localize(last_dt)
        if last_dt.astimezone(WIB_TZ).date() < yesterday_wib:
            needs_fresh_fetch = True

    if needs_fresh_fetch:
        fetch_ohlcv_df(coin_code, timeframe="1d", limit=max(limit, 180), only_closed=False)
        rows = get_daily_candles(coin_code, limit=limit + 5)

    active_1d_target = latest_active_target_date_wib("1d", coin_code)
    if not active_1d_target or today_wib.isoformat() >= active_1d_target:
        start_background_bootstrap(is_startup=False)

    closed_rows = []
    running_candle = None
    for r in rows:
        item = dict(r)
        ts = item.get("timestamp")
        ts_dt = datetime.fromisoformat(ts) if isinstance(ts, str) else ts
        if ts_dt.tzinfo is None:
            ts_dt = pytz.utc.localize(ts_dt)
        wib_date = ts_dt.astimezone(WIB_TZ).date()
        item["wib_date"] = wib_date.isoformat()
        item["is_closed"] = wib_date < today_wib
        if wib_date < today_wib:
            closed_rows.append(item)
        elif wib_date == today_wib:
            running_candle = item

    closed_rows = closed_rows[-limit:]
    df_closed = pd.DataFrame(closed_rows) if closed_rows else None
    val = validate_daily_ohlcv(df_closed, min_rows=min_rows)
    if closed_rows:
        val["last_closed_date"] = closed_rows[-1]["wib_date"]
    val["running_date"] = today_wib.isoformat()
    val["running_candle_status"] = (
        f"Candle tanggal {today_wib.isoformat()} masih berjalan (belum memiliki nilai Close harian akhir)."
    )

    return {
        "coin": coin_code,
        "required_variables": REQUIRED_DAILY_VARIABLES,
        "validation": val,
        "candles": closed_rows,
        "running_candle": running_candle,
    }


def enrich_prediction(
    pred: dict | None,
    horizon_days: int = 1,
    daily_df: pd.DataFrame | None = None,
    validation: dict | None = None,
) -> dict | None:
    """
    Memastikan setiap prediksi lengkap dengan uncertainty interval, decision signal strength,
    expected return vs fee/slippage, risk/reward ratio, volatility regime, serta jadwal siklus 00:00 WIB.
    """
    if not pred:
        return None
    item = dict(pred)
    curr_p = float(item.get("current_price_at_prediction") or item.get("last_close") or 0.0)
    pred_p = float(item.get("predicted_price") or 0.0)

    # Fallback lower/upper bound jika kolom lama bernilai None
    if (item.get("lower_bound") is None or item.get("upper_bound") is None) and curr_p > 0 and pred_p > 0:
        band = max(abs(pred_p - curr_p) * 0.75, curr_p * 0.025 * (horizon_days ** 0.5))
        item["lower_bound"] = round(max(curr_p * 0.15, pred_p - band), 2)
        item["upper_bound"] = round(max(pred_p, pred_p + band), 2)

    buy_s = item.get("buy_score") or 0.0
    hold_s = item.get("hold_score") or 0.0
    sell_s = item.get("sell_score") or 0.0
    needs_dec = (
        (buy_s + hold_s + sell_s) <= 0
        or item.get("auto_buy_price") is None
        or item.get("auto_sell_price") is None
        or item.get("stop_loss_price") is None
        or item.get("risk_reward_ratio") is None
        or item.get("net_expected_return_pct") is None
    )
    if needs_dec and curr_p > 0 and pred_p > 0:
        dec = generate_decision(
            curr_p,
            pred_p,
            item.get("change_percent"),
            horizon_days=horizon_days,
            daily_df=daily_df,
            lower_bound=item.get("lower_bound"),
            upper_bound=item.get("upper_bound"),
            volatility_regime=item.get("volatility_regime"),
        )
        if (buy_s + hold_s + sell_s) <= 0:
            item["decision"] = dec["decision"]
            item["buy_score"] = dec["buy_score"]
            item["hold_score"] = dec["hold_score"]
            item["sell_score"] = dec["sell_score"]
        for key in (
            "auto_buy_price",
            "auto_sell_price",
            "stop_loss_price",
            "expected_return_pct",
            "net_expected_return_pct",
            "uncertainty_pct",
            "risk_reward_ratio",
            "volatility_regime",
            "score_type",
        ):
            if item.get(key) is None:
                item[key] = dec.get(key)

    if item.get("model_version") is None:
        item["model_version"] = MODEL_VERSION
    if item.get("score_type") is None:
        item["score_type"] = "signal_strength"

    if daily_df is not None and not daily_df.empty:
        last_row = daily_df.iloc[-1]
        if item.get("last_open") is None:
            item["last_open"] = float(last_row["open"])
        if item.get("last_high") is None:
            item["last_high"] = float(last_row["high"])
        if item.get("last_low") is None:
            item["last_low"] = float(last_row["low"])
        if item.get("last_close") is None:
            item["last_close"] = float(last_row["close"])
        if item.get("last_volume") is None:
            item["last_volume"] = float(last_row["volume"])

    if validation is not None:
        item["data_validation"] = validation

    tf_key = item.get("timeframe", "1d")
    tf_cfg = TIMEFRAMES.get(tf_key, {})
    item["cycle_hours"] = tf_cfg.get("cycle_hours", horizon_days * 24)
    item["schedule_desc"] = tf_cfg.get(
        "schedule_desc", f"Setiap {horizon_days * 24} Jam (Reset 00:00 WIB)"
    )

    target_ts = item.get("target_time")
    if target_ts is not None:
        t_dt = datetime.fromisoformat(target_ts) if isinstance(target_ts, str) else target_ts
        if t_dt.tzinfo is None:
            t_dt = pytz.utc.localize(t_dt)
        target_wib_date = t_dt.astimezone(WIB_TZ).date()
        start_wib_date = target_wib_date - timedelta(days=horizon_days)

        start_dt = WIB_TZ.localize(
            datetime(start_wib_date.year, start_wib_date.month, start_wib_date.day, 0, 0, 0)
        )
        next_reset_dt = WIB_TZ.localize(
            datetime(target_wib_date.year, target_wib_date.month, target_wib_date.day, 0, 0, 0)
        )
        item["start_prediction_at"] = start_dt.isoformat()
        item["next_reset_at"] = next_reset_dt.isoformat()

    return item


async def _live_price_poller():
    """
    Background loop di dalam API untuk menarik harga spot real-time dari Indodax
    setiap 5 detik.
    """
    loop = asyncio.get_running_loop()
    while True:
        for coin_code in COINS.keys():
            try:
                p_data = await loop.run_in_executor(None, get_indodax_price, coin_code)
                if p_data:
                    await loop.run_in_executor(None, save_to_database, p_data, coin_code)
            except Exception as e:
                print(f"⚠️ Live poller warning [{coin_code}]: {e}")
        await asyncio.sleep(5)


@app.on_event("startup")
async def startup():
    init_db()
    asyncio.create_task(_live_price_poller())


@app.get("/health")
@app.get("/api/health")
def health():
    db_ok = check_db_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "model_version": MODEL_VERSION,
        "coins": list(COINS.keys()),
        "horizons": list(TIMEFRAMES.keys()),
        "required_daily_variables": REQUIRED_DAILY_VARIABLES,
    }


@app.get("/api/coins")
def get_coins():
    return {
        "coins": [
            {"code": "ETH", "symbol": COINS["ETH"], "name": "Ethereum"},
            {"code": "SUI", "symbol": COINS["SUI"], "name": "Sui Network"},
        ],
        "horizons": TIMEFRAMES,
        "required_daily_variables": REQUIRED_DAILY_VARIABLES,
    }


@app.get("/api/prices/latest")
def get_latest_price(coin: str = Query(DEFAULT_COIN, description="ETH atau SUI")):
    return serialize(latest_price(_normalize_coin(coin)))


@app.get("/api/market/{symbol}")
def get_market_overview(symbol: str):
    coin_code = _normalize_coin(symbol)
    p = latest_price(coin_code)
    bundle = get_coin_candles_and_validation(coin_code, limit=90)
    df = pd.DataFrame(bundle["candles"]) if bundle["candles"] else pd.DataFrame()
    regime = summarize_market_regime(df)
    return serialize(
        {
            "coin": coin_code,
            "symbol": COINS.get(coin_code, f"{coin_code}/IDR"),
            "price": p,
            "regime": regime,
            "validation": bundle["validation"],
        }
    )


@app.get("/api/market/{symbol}/history")
def get_market_history(symbol: str, limit: int = Query(90, ge=10, le=365)):
    return serialize(get_coin_candles_and_validation(symbol, limit=limit))


@app.get("/api/candles/{coin}")
def get_daily_candles_endpoint(
    coin: str,
    limit: int = Query(60, ge=10, le=365),
):
    return serialize(get_coin_candles_and_validation(coin, limit=limit))


@app.get("/api/predictions/history")
def get_all_prediction_history(
    coin: str = Query(DEFAULT_COIN, description="ETH atau SUI"),
    timeframe: str = Query("1d", description="1d, 3d, 7d, 30d"),
    limit: int = Query(30, ge=1, le=200),
    only_evaluated: bool = Query(False),
):
    coin_code = _normalize_coin(coin)
    horizon_days = TIMEFRAMES.get(timeframe, {}).get("horizon_days", 1)
    rows = prediction_history(
        timeframe,
        coin=coin_code,
        limit=limit,
        only_evaluated=only_evaluated,
    )
    return serialize([enrich_prediction(r, horizon_days=horizon_days) for r in rows])


@app.get("/api/predictions/coin/{symbol}")
def get_coin_all_predictions(symbol: str):
    coin_code = _normalize_coin(symbol)
    candle_bundle = get_coin_candles_and_validation(coin_code, limit=90)
    validation = candle_bundle["validation"]
    if not validation["valid"]:
        return serialize(
            {
                "coin": coin_code,
                "prediction_blocked": True,
                "reason": validation["reason"],
                "data_validation": validation,
                "predictions": {},
            }
        )
    daily_df = pd.DataFrame(candle_bundle["candles"]) if candle_bundle["candles"] else None
    preds = {
        tf: enrich_prediction(
            latest_prediction(tf, coin=coin_code),
            horizon_days=TIMEFRAMES[tf]["horizon_days"],
            daily_df=daily_df,
            validation=validation,
        )
        for tf in TIMEFRAMES.keys()
    }
    return serialize(
        {
            "coin": coin_code,
            "model_version": MODEL_VERSION,
            "data_validation": validation,
            "predictions": preds,
        }
    )


@app.post("/api/predictions/generate")
def trigger_prediction_generation():
    start_background_bootstrap(is_startup=True)
    return {
        "status": "scheduled",
        "message": "Siklus validasi data, pelatihan walk-forward, & prediksi dijalankan di background.",
    }


@app.get("/api/predictions/{timeframe}")
def get_latest_prediction(
    timeframe: str,
    coin: str = Query(DEFAULT_COIN, description="ETH atau SUI"),
):
    coin_code = _normalize_coin(coin)
    horizon_days = TIMEFRAMES.get(timeframe, {}).get("horizon_days", 1)
    candle_bundle = get_coin_candles_and_validation(coin_code, limit=60)
    validation = candle_bundle["validation"]
    if not validation["valid"]:
        return serialize(
            {
                "coin": coin_code,
                "timeframe": timeframe,
                "prediction_blocked": True,
                "reason": validation["reason"],
                "data_validation": validation,
            }
        )

    daily_df = pd.DataFrame(candle_bundle["candles"]) if candle_bundle["candles"] else None
    pred = latest_prediction(timeframe, coin=coin_code)
    return serialize(
        enrich_prediction(pred, horizon_days=horizon_days, daily_df=daily_df, validation=validation)
    )


@app.get("/api/history/{timeframe}")
def get_prediction_history(
    timeframe: str,
    coin: str = Query(DEFAULT_COIN, description="ETH atau SUI"),
    limit: int = Query(30, ge=1, le=200),
    only_evaluated: bool = Query(False),
):
    coin_code = _normalize_coin(coin)
    horizon_days = TIMEFRAMES.get(timeframe, {}).get("horizon_days", 1)
    rows = prediction_history(
        timeframe,
        coin=coin_code,
        limit=limit,
        only_evaluated=only_evaluated,
    )
    return serialize([enrich_prediction(r, horizon_days=horizon_days) for r in rows])


@app.get("/api/evaluated/{timeframe}")
def get_evaluated_history(
    timeframe: str,
    coin: str = Query(DEFAULT_COIN, description="ETH atau SUI"),
    limit: int = Query(30, ge=1, le=200),
):
    coin_code = _normalize_coin(coin)
    horizon_days = TIMEFRAMES.get(timeframe, {}).get("horizon_days", 1)
    rows = prediction_history(
        timeframe,
        coin=coin_code,
        limit=limit,
        only_evaluated=True,
    )
    return serialize([enrich_prediction(r, horizon_days=horizon_days) for r in rows])


@app.get("/api/evaluation")
def get_evaluation_summary(coin: str = Query(DEFAULT_COIN, description="ETH atau SUI")):
    return serialize(evaluation_metrics_summary(_normalize_coin(coin)))


@app.get("/api/models")
def list_models(coin: str | None = Query(None, description="ETH atau SUI")):
    return serialize(
        {
            "model_version": MODEL_VERSION,
            "registry": get_model_registry(_normalize_coin(coin) if coin else None),
        }
    )


@app.get("/api/models/performance")
def get_models_performance(coin: str = Query(DEFAULT_COIN, description="ETH atau SUI")):
    coin_code = _normalize_coin(coin)
    return serialize(
        {
            "coin": coin_code,
            "model_version": MODEL_VERSION,
            "metrics": get_model_metrics(coin_code),
            "registry": get_model_registry(coin_code),
            "live_evaluation": evaluation_metrics_summary(coin_code),
        }
    )


@app.get("/api/monitoring/drift")
def get_drift_monitoring(coin: str = Query(DEFAULT_COIN, description="ETH atau SUI")):
    coin_code = _normalize_coin(coin)
    events = get_latest_drift_status(coin_code)
    if not events:
        live_report = analyze_coin_drift(coin_code)
        return serialize(live_report)

    data_ev = next((e for e in events if e.get("drift_type") == "data_drift"), {})
    concept_ev = next((e for e in events if e.get("drift_type") == "concept_drift"), {})
    details_d = data_ev.get("details") or {}
    details_c = concept_ev.get("details") or {}
    return serialize(
        {
            "coin": coin_code,
            "data_drift": {
                "severity": data_ev.get("severity", "NORMAL"),
                "avg_psi": float(data_ev.get("psi_score") or 0.0),
                "max_ks": float(data_ev.get("ks_stat") or 0.0),
                "feature_psi": details_d.get("feature_psi", {}),
                "feature_ks": details_d.get("feature_ks", {}),
            },
            "concept_drift": {
                "severity": concept_ev.get("severity", "NORMAL"),
                "rolling_error_pct": float(concept_ev.get("rolling_error_pct") or 0.0),
                "evaluation_summary": details_c.get("evaluation_summary", {}),
            },
            "market_regime": details_d.get("regime", {}),
            "retraining_recommended": bool(details_c.get("retraining_recommended", False)),
            "detected_at": data_ev.get("detected_at"),
        }
    )


@app.get("/api/forex/instruments")
def get_forex_instruments():
    return {
        "instruments": [
            {"code": code, "symbol": symbol, "valuation_currency": "IDR"}
            for code, symbol in FOREX_INSTRUMENTS.items()
            if code != "USDIDR"
        ],
        "strategies": {
            strategy: {
                "timeframes": list(timeframes),
                "providers": list(FOREX_PROVIDER_ROUTES[strategy]),
            }
            for strategy, timeframes in FOREX_STRATEGY_TIMEFRAMES.items()
        },
        "providers_ready": {
            "mt5": bool(os.getenv("FOREX_MT5_BRIDGE_URL")),
            "dukascopy": bool(os.getenv("FOREX_DUKASCOPY_NODE_URL")),
            "trading_data": bool(os.getenv("FOREX_TRADING_DATA_URL")),
            "twelve_data": bool(os.getenv("TWELVE_DATA_API_KEY")),
            "yahoo_finance": os.getenv("FOREX_YAHOO_FINANCE_ENABLED", "").strip().lower()
            in ("1", "true", "yes", "on"),
        },
        "model_status": "ready",
    }


@app.get("/api/forex/candles/{instrument}")
async def get_forex_candles(
    instrument: str,
    strategy: str = Query(..., description="scalping, day_trading, swing_trading"),
    timeframe: str = Query(..., description="Strategy-specific candle interval"),
    limit: int = Query(200, ge=1, le=1000),
):
    try:
        return await asyncio.to_thread(
            forex_market_data.fetch_bars,
            instrument,
            strategy,
            timeframe,
            limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except MarketDataError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/forex/market/{instrument}")
async def get_forex_market(
    instrument: str,
    strategy: str = Query(..., description="scalping, day_trading, swing_trading"),
    timeframe: str = Query(..., description="Strategy-specific candle interval"),
):
    code = instrument.upper().replace("/", "").replace("_", "").replace("-", "")
    symbol = FOREX_INSTRUMENTS.get(code)
    if symbol is None or code == "USDIDR":
        raise HTTPException(status_code=422, detail=f"Unsupported forex instrument: {instrument}")

    try:
        market = await asyncio.to_thread(
            forex_market_data.fetch_bars,
            symbol,
            strategy,
            timeframe,
            200,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except MarketDataError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    latest = market["latest"]
    idr_value = None
    usd_idr_rate = None
    conversion_status = "unavailable"
    try:
        usd_idr = await asyncio.to_thread(
            forex_market_data.fetch_bars,
            "USD/IDR",
            strategy,
            timeframe,
            1,
        )
        usd_idr_rate = usd_idr["latest"]["close"]
        idr_value = convert_price_to_idr(symbol, latest["close"], usd_idr_rate)
        conversion_status = "available"
    except (ValueError, MarketDataError):
        conversion_status = "USD/IDR conversion feed unavailable"

    prediction = await asyncio.to_thread(
        generate_forex_prediction,
        symbol,
        strategy,
        timeframe,
        market["bars"],
        usd_idr_rate,
    )

    return {
        **market,
        "native_price": latest["close"],
        "usd_idr_rate": round(usd_idr_rate, 2) if usd_idr_rate is not None else None,
        "idr_value_per_base": round(idr_value, 4) if idr_value is not None else None,
        "idr_conversion_status": conversion_status,
        "server_time": datetime.now(timezone.utc).isoformat(),
        "prediction": prediction,
    }


@app.websocket("/ws/forex/{instrument}")
async def websocket_forex_market(websocket: WebSocket, instrument: str):
    strategy = websocket.query_params.get("strategy", "scalping")
    timeframe = websocket.query_params.get("timeframe", "5m")
    await websocket.accept()
    try:
        while True:
            try:
                payload = await get_forex_market(instrument, strategy, timeframe)
            except HTTPException as exc:
                await websocket.send_text(
                    json.dumps({"status": "error", "detail": exc.detail})
                )
                await websocket.close(code=1008)
                return

            await websocket.send_text(json.dumps(serialize(payload)))
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        return


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            coins_payload = {}
            for coin_code in COINS.keys():
                candle_bundle = get_coin_candles_and_validation(coin_code, limit=45)
                validation = candle_bundle["validation"]
                candles_list = candle_bundle["candles"]
                daily_df = pd.DataFrame(candles_list) if candles_list else None

                if validation["valid"]:
                    preds_map = {
                        tf: enrich_prediction(
                            latest_prediction(tf, coin=coin_code),
                            horizon_days=TIMEFRAMES[tf]["horizon_days"],
                            daily_df=daily_df,
                            validation=validation,
                        )
                        for tf in TIMEFRAMES.keys()
                    }
                else:
                    preds_map = {tf: None for tf in TIMEFRAMES.keys()}

                coins_payload[coin_code] = {
                    "price": latest_price(coin_code),
                    "predictions": preds_map,
                    "evaluation": evaluation_metrics_summary(coin_code),
                    "candles": candles_list,
                    "validation": validation,
                }

            default_data = coins_payload.get(DEFAULT_COIN, {})
            payload = {
                "coins": coins_payload,
                "price": default_data.get("price"),
                "predictions": default_data.get("predictions"),
            }
            await websocket.send_text(json.dumps(serialize(payload)))
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        return


@app.websocket("/ws/market/{symbol}")
async def websocket_market_symbol(websocket: WebSocket, symbol: str):
    coin_code = _normalize_coin(symbol)
    await websocket.accept()
    try:
        while True:
            candle_bundle = get_coin_candles_and_validation(coin_code, limit=45)
            payload = {
                "coin": coin_code,
                "price": latest_price(coin_code),
                "validation": candle_bundle["validation"],
                "candles": candle_bundle["candles"],
            }
            await websocket.send_text(json.dumps(serialize(payload)))
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        return
