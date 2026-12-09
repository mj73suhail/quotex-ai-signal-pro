'use strict';

const express = require('express');
const app = express();

const PORT = process.env.PORT || 3000;
const TWELVE_DATA_KEY = (process.env.TWELVE_DATA_API_KEY || '').trim();

const TF_MAP = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min'
};

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'quotex-ai-signal-pro-backend' });
});

app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'quotex-ai-signal-pro-backend' });
});

app.get('/api/candles', async (req, res) => {
  const mode = String(req.query.mode || 'forex').toLowerCase();
  const pair = String(req.query.pair || '').trim();
  const tf = String(req.query.tf || '1m').trim();

  if (mode !== 'forex') {
    return res.status(400).json({
      mode,
      pair,
      tf,
      unavailable: true,
      reason: 'No authorised OTC market feed connected. Forex data is not substituted for OTC.'
    });
  }

  const interval = TF_MAP[tf];
  if (!pair || !interval) {
    return res.status(400).json({ error: 'Valid pair and tf (1m, 5m, 15m) are required.' });
  }

  if (!TWELVE_DATA_KEY) {
    return res.status(503).json({
      mode: 'forex',
      pair,
      tf,
      unavailable: true,
      reason: 'TWELVE_DATA_API_KEY is not configured on the backend server.'
    });
  }

  try {
    const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(interval)}&outputsize=120&apikey=${encodeURIComponent(TWELVE_DATA_KEY)}`;
    const response = await fetch(url);
    const json = await response.json();

    if (!response.ok || json.status === 'error' || !Array.isArray(json.values)) {
      console.error('TwelveData error:', json);
      return res.status(502).json({
        mode: 'forex',
        pair,
        tf,
        unavailable: true,
        reason: json.message || 'Failed to fetch candles from upstream Forex provider.'
      });
    }

    const candles = json.values
      .map((row) => ({
        t: Date.parse(row.datetime.replace(' ', 'T') + 'Z'),
        o: Number(row.open),
        h: Number(row.high),
        l: Number(row.low),
        c: Number(row.close),
        v: Number(row.volume || 0)
      }))
      .filter((c) => Number.isFinite(c.t) && c.o > 0 && c.h > 0 && c.l > 0 && c.c > 0)
      .sort((a, b) => a.t - b.t);

    return res.json({
      mode: 'forex',
      pair,
      tf,
      source: 'twelvedata',
      updated: Date.now(),
      candles
    });
  } catch (err) {
    console.error('Backend fetch exception:', err);
    return res.status(500).json({
      mode: 'forex',
      pair,
      tf,
      unavailable: true,
      reason: err && err.message ? err.message : 'Unexpected backend error.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
