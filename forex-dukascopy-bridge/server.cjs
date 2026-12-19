const dns = require('node:dns');
const http = require('node:http');
const net = require('node:net');

// Hindari ETIMEDOUT Happy Eyeballs IPv6 pada Node.js di dalam Docker Desktop Windows
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}

const { getRealTimeRates } = require('dukascopy-node');

const PORT = Number(process.env.PORT || 5050);
const INSTRUMENTS = new Set([
  'eurusd',
  'gbpusd',
  'usdjpy',
  'xauusd',
  'audusd',
  'usdcad',
]);
const TIMEFRAME_MAP = {
  '1m': 'm1',
  '5m': 'm5',
  '15m': 'm15',
  '1h': 'h1',
  '4h': 'h4',
  '1d': 'd1',
};

const sendJson = (response, status, payload) => {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(JSON.stringify(payload));
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'GET' && url.pathname === '/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  if (request.method !== 'GET' || url.pathname !== '/api/forex/candles') {
    sendJson(response, 404, { detail: 'Not found' });
    return;
  }

  const instrument = String(url.searchParams.get('instrument') || '')
    .replace(/[\/_-]/g, '')
    .toLowerCase();
  const timeframe = String(url.searchParams.get('timeframe') || '').toLowerCase();
  const dukascopyTimeframe = TIMEFRAME_MAP[timeframe];
  const limit = Number(url.searchParams.get('limit') || 200);

  if (!INSTRUMENTS.has(instrument) || !dukascopyTimeframe) {
    sendJson(response, 422, { detail: 'Unsupported instrument or timeframe' });
    return;
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    sendJson(response, 422, { detail: 'limit must be between 1 and 1000' });
    return;
  }

  try {
    const rates = await getRealTimeRates({
      instrument,
      timeframe: dukascopyTimeframe,
      format: 'json',
      last: limit,
      volumes: true,
    });
    if (!Array.isArray(rates)) {
      throw new Error('Dukascopy returned an invalid response');
    }
    const bars = rates.map((rate) => ({
      timestamp: new Date(rate.timestamp).toISOString(),
      open: rate.open,
      high: rate.high,
      low: rate.low,
      close: rate.close,
      volume: rate.volume ?? null,
    }));
    sendJson(response, 200, { bars });
  } catch (error) {
    console.error(`Dukascopy retrieval failed for ${instrument} ${timeframe}:`, error);
    const errorCode = error?.cause?.code || error?.code;
    const detail = errorCode
      ? `Dukascopy data retrieval failed (${errorCode})`
      : 'Dukascopy data retrieval failed';
    sendJson(response, 502, { detail });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Dukascopy bridge listening on ${PORT}`);
});
