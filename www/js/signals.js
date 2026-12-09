(function () {
  'use strict';

  var EXPIRY_BY_TF = {
    '1m': 2,
    '5m': 10,
    '15m': 30
  };

  function generate(ctx) {
    var candles = (ctx && ctx.candles) || [];
    var ind = ctx && ctx.ind;
    var tf = (ctx && ctx.tf) || '1m';
    var expiryMin = EXPIRY_BY_TF[tf] || 2;

    if (!ind || candles.length < 60) {
      return {
        action: 'WAIT',
        confidence: 0,
        expiryMin: expiryMin,
        confirmations: ['Insufficient candle history (< 60 candles)'],
        reason: 'Waiting for complete candle history before evaluating a signal.'
      };
    }

    var last = candles[candles.length - 1];
    var prev = candles[candles.length - 2];
    var range = last.h - last.l;

    if (!isFinite(range) || range <= 0 || !isFinite(ind.atr) || ind.atr <= 0) {
      return {
        action: 'WAIT',
        confidence: 15,
        expiryMin: expiryMin,
        confirmations: ['Zero or invalid candle range'],
        reason: 'Low or flat price movement detected; avoiding unreliable signal.'
      };
    }

    if (ind.trend === 'SIDEWAYS' || ind.regime.indexOf('RANGING') === 0) {
      return {
        action: 'WAIT',
        confidence: 25,
        expiryMin: expiryMin,
        confirmations: ['Market regime: ' + ind.regime, 'Trend: ' + ind.trend],
        reason: 'Sideways or low-momentum market detected; waiting for clear directional structure.'
      };
    }

    var callConfs = [];
    var putConfs = [];

    if (ind.ema9 > ind.ema21 && ind.ema21 > ind.ema50 && last.c > ind.ema9) {
      callConfs.push('Bullish EMA stack (9 > 21 > 50) with price above EMA 9');
    }
    if (ind.ema9 < ind.ema21 && ind.ema21 < ind.ema50 && last.c < ind.ema9) {
      putConfs.push('Bearish EMA stack (9 < 21 < 50) with price below EMA 9');
    }

    if (ind.rsi >= 52 && ind.rsi <= 72) {
      callConfs.push('RSI 14 (' + ind.rsi.toFixed(1) + ') in bullish momentum zone');
    }
    if (ind.rsi <= 48 && ind.rsi >= 28) {
      putConfs.push('RSI 14 (' + ind.rsi.toFixed(1) + ') in bearish momentum zone');
    }

    if (ind.macd && ind.macd.hist > 0 && ind.macd.macd > ind.macd.signal) {
      callConfs.push('MACD above signal line with positive histogram');
    }
    if (ind.macd && ind.macd.hist < 0 && ind.macd.macd < ind.macd.signal) {
      putConfs.push('MACD below signal line with negative histogram');
    }

    if (last.c > prev.h && last.c > ind.bb.mid) {
      callConfs.push('Bullish candle break above prior high and BB midline');
    }
    if (last.c < prev.l && last.c < ind.bb.mid) {
      putConfs.push('Bearish candle break below prior low and BB midline');
    }

    if (ind.pattern === 'Bullish Engulfing' || ind.pattern === 'Hammer') {
      callConfs.push('Bullish pattern: ' + ind.pattern);
    }
    if (ind.pattern === 'Bearish Engulfing' || ind.pattern === 'Shooting Star') {
      putConfs.push('Bearish pattern: ' + ind.pattern);
    }

    if (callConfs.length >= 3 && putConfs.length === 0 && ind.trend === 'UP') {
      var callConf = Math.min(84, 52 + callConfs.length * 7);
      return {
        action: 'CALL',
        confidence: callConf,
        expiryMin: expiryMin,
        confirmations: callConfs,
        reason: 'Multiple independent bullish indicators align in an uptrend (probabilities only, no profit guarantee).'
      };
    }

    if (putConfs.length >= 3 && callConfs.length === 0 && ind.trend === 'DOWN') {
      var putConf = Math.min(84, 52 + putConfs.length * 7);
      return {
        action: 'PUT',
        confidence: putConf,
        expiryMin: expiryMin,
        confirmations: putConfs,
        reason: 'Multiple independent bearish indicators align in a downtrend (probabilities only, no profit guarantee).'
      };
    }

    var mixed = callConfs.concat(putConfs);
    return {
      action: 'WAIT',
      confidence: 30,
      expiryMin: expiryMin,
      confirmations: mixed.length ? mixed : ['Insufficient aligned confirmations'],
      reason: 'Indicators are mixed or below confirmation threshold; WAIT prevents weak entries.'
    };
  }

  window.QSignals = {
    generate: generate
  };
})();
