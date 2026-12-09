(function () {
  'use strict';

  function emaSeries(values, period) {
    var out = new Array(values.length);
    if (!values.length || period <= 1) {
      return values.slice();
    }
    var k = 2 / (period + 1);
    var seedCount = Math.min(period, values.length);
    var sum = 0;
    for (var i = 0; i < seedCount; i++) {
      sum += values[i];
    }
    var prev = sum / seedCount;
    for (var j = 0; j < values.length; j++) {
      if (j < seedCount - 1) {
        out[j] = prev;
      } else if (j === seedCount - 1) {
        out[j] = prev;
      } else {
        prev = values[j] * k + prev * (1 - k);
        out[j] = prev;
      }
    }
    return out;
  }

  function lastValue(arr) {
    return arr && arr.length ? arr[arr.length - 1] : null;
  }

  function calcRSI(closes, period) {
    period = period || 14;
    if (closes.length <= period) return 50;

    var gains = [];
    var losses = [];
    for (var i = 1; i < closes.length; i++) {
      var diff = closes[i] - closes[i - 1];
      gains.push(diff > 0 ? diff : 0);
      losses.push(diff < 0 ? -diff : 0);
    }

    var avgGain = 0;
    var avgLoss = 0;
    for (var j = 0; j < period; j++) {
      avgGain += gains[j];
      avgLoss += losses[j];
    }
    avgGain /= period;
    avgLoss /= period;

    for (var k = period; k < gains.length; k++) {
      avgGain = (avgGain * (period - 1) + gains[k]) / period;
      avgLoss = (avgLoss * (period - 1) + losses[k]) / period;
    }

    if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
    var rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  function calcMACD(closes) {
    var ema12 = emaSeries(closes, 12);
    var ema26 = emaSeries(closes, 26);
    var macdLine = [];
    for (var i = 0; i < closes.length; i++) {
      macdLine.push(ema12[i] - ema26[i]);
    }
    var signalSeries = emaSeries(macdLine, 9);
    var macdVal = lastValue(macdLine) || 0;
    var sigVal = lastValue(signalSeries) || 0;
    var prevMacd = macdLine.length > 1 ? macdLine[macdLine.length - 2] : macdVal;
    var prevSig = signalSeries.length > 1 ? signalSeries[signalSeries.length - 2] : sigVal;

    return {
      macd: macdVal,
      signal: sigVal,
      hist: macdVal - sigVal,
      prevHist: prevMacd - prevSig,
      series: macdLine
    };
  }

  function calcATR(candles, period) {
    period = period || 14;
    if (candles.length < 2) return 0;
    var trs = [];
    for (var i = 1; i < candles.length; i++) {
      var cur = candles[i];
      var prevClose = candles[i - 1].c;
      var tr = Math.max(
        cur.h - cur.l,
        Math.abs(cur.h - prevClose),
        Math.abs(cur.l - prevClose)
      );
      trs.push(tr);
    }
    var count = Math.min(period, trs.length);
    var sum = 0;
    for (var j = trs.length - count; j < trs.length; j++) {
      sum += trs[j];
    }
    return count ? sum / count : 0;
  }

  function calcBollinger(closes, period, mult) {
    period = period || 20;
    mult = mult || 2;
    var slice = closes.slice(-period);
    var n = slice.length || 1;
    var sum = 0;
    for (var i = 0; i < n; i++) sum += slice[i];
    var mid = sum / n;
    var sqDiff = 0;
    for (var j = 0; j < n; j++) {
      var d = slice[j] - mid;
      sqDiff += d * d;
    }
    var std = Math.sqrt(sqDiff / n);
    return {
      upper: mid + mult * std,
      mid: mid,
      lower: mid - mult * std,
      std: std
    };
  }

  function calcSupportResistance(candles, lookback) {
    lookback = Math.min(lookback || 40, candles.length);
    var sub = candles.slice(-lookback);
    var lows = [];
    var highs = [];
    for (var i = 0; i < sub.length; i++) {
      lows.push(sub[i].l);
      highs.push(sub[i].h);
    }
    lows.sort(function (a, b) { return a - b; });
    highs.sort(function (a, b) { return a - b; });

    var supIdx = Math.max(0, Math.floor(lows.length * 0.1));
    var resIdx = Math.min(highs.length - 1, Math.floor(highs.length * 0.9));
    return {
      support: lows[supIdx],
      resistance: highs[resIdx]
    };
  }

  function detectPattern(candles) {
    if (candles.length < 2) return 'None';
    var prev = candles[candles.length - 2];
    var cur = candles[candles.length - 1];

    var prevBody = Math.abs(prev.c - prev.o);
    var curBody = Math.abs(cur.c - cur.o);
    var curRange = cur.h - cur.l;
    var upperWick = cur.h - Math.max(cur.o, cur.c);
    var lowerWick = Math.min(cur.o, cur.c) - cur.l;

    if (curRange > 0 && curBody <= curRange * 0.1) {
      return 'Doji';
    }
    if (prev.c < prev.o && cur.c > cur.o && cur.c >= prev.o && cur.o <= prev.c && curBody > prevBody) {
      return 'Bullish Engulfing';
    }
    if (prev.c > prev.o && cur.c < cur.o && cur.o >= prev.c && cur.c <= prev.o && curBody > prevBody) {
      return 'Bearish Engulfing';
    }
    if (curRange > 0 && lowerWick >= curBody * 2 && upperWick <= curBody * 0.5 && cur.c >= cur.o) {
      return 'Hammer';
    }
    if (curRange > 0 && upperWick >= curBody * 2 && lowerWick <= curBody * 0.5 && cur.c <= cur.o) {
      return 'Shooting Star';
    }
    return 'None';
  }

  function compute(candles) {
    var closes = candles.map(function (c) { return c.c; });
    var s9 = emaSeries(closes, 9);
    var s21 = emaSeries(closes, 21);
    var s50 = emaSeries(closes, 50);

    var ema9 = lastValue(s9);
    var ema21 = lastValue(s21);
    var ema50 = lastValue(s50);
    var rsi = calcRSI(closes, 14);
    var macd = calcMACD(closes);
    var atr = calcATR(candles, 14);
    var bb = calcBollinger(closes, 20, 2);
    var sr = calcSupportResistance(candles, 40);
    var pattern = detectPattern(candles);

    var lastClose = closes[closes.length - 1];
    var emaSpread = ema50 ? Math.abs(ema9 - ema50) / ema50 : 0;
    var bbWidth = bb.mid ? (bb.upper - bb.lower) / bb.mid : 0;

    var trend = 'SIDEWAYS';
    if (ema9 > ema21 && ema21 > ema50 && lastClose > ema21 && emaSpread > 0.00025) {
      trend = 'UP';
    } else if (ema9 < ema21 && ema21 < ema50 && lastClose < ema21 && emaSpread > 0.00025) {
      trend = 'DOWN';
    }

    var regime = 'RANGING / LOW VOL';
    if (trend !== 'SIDEWAYS' && bbWidth >= 0.0012) {
      regime = 'TRENDING';
    } else if (bbWidth >= 0.0025) {
      regime = 'HIGH VOLATILITY';
    }

    return {
      ema9: ema9,
      ema21: ema21,
      ema50: ema50,
      ema9Series: s9,
      ema21Series: s21,
      ema50Series: s50,
      rsi: rsi,
      macd: macd,
      atr: atr,
      bb: bb,
      support: sr.support,
      resistance: sr.resistance,
      trend: trend,
      regime: regime,
      pattern: pattern
    };
  }

  window.QInd = {
    compute: compute
  };
})();
    
