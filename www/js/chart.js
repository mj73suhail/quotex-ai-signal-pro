(function () {
  'use strict';

  function clear(canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function resizeCanvas(canvas) {
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(260, Math.floor(rect.width || canvas.parentElement.clientWidth || 320));
    var h = Math.max(180, Math.floor(rect.height || 220));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    return { ctx: canvas.getContext('2d'), width: w, height: h, dpr: dpr };
  }

  function drawLineSeries(ctx, series, startIdx, count, xFor, yFor, color, width) {
    if (!Array.isArray(series) || !series.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < count; i++) {
      var val = series[startIdx + i];
      if (typeof val !== 'number' || !isFinite(val)) continue;
      var x = xFor(i);
      var y = yFor(val);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    if (started) ctx.stroke();
    ctx.restore();
  }

  function draw(canvas, candles, ind) {
    if (!canvas || !Array.isArray(candles) || !candles.length) return;
    var info = resizeCanvas(canvas);
    var ctx = info.ctx;
    var w = info.width;
    var h = info.height;

    ctx.save();
    ctx.scale(info.dpr, info.dpr);
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    var padLeft = 8;
    var padRight = 56;
    var padTop = 14;
    var padBottom = 20;
    var plotW = Math.max(60, w - padLeft - padRight);
    var plotH = Math.max(60, h - padTop - padBottom);

    var maxVisible = Math.max(20, Math.min(candles.length, Math.floor(plotW / 7)));
    var startIdx = candles.length - maxVisible;
    var slice = candles.slice(startIdx);

    var minP = Infinity;
    var maxP = -Infinity;
    for (var i = 0; i < slice.length; i++) {
      if (slice[i].l < minP) minP = slice[i].l;
      if (slice[i].h > maxP) maxP = slice[i].h;
    }

    var seriesList = ind ? [ind.ema9Series, ind.ema21Series, ind.ema50Series] : [];
    for (var s = 0; s < seriesList.length; s++) {
      if (!seriesList[s]) continue;
      for (var k = 0; k < slice.length; k++) {
        var v = seriesList[s][startIdx + k];
        if (typeof v === 'number' && isFinite(v)) {
          if (v < minP) minP = v;
          if (v > maxP) maxP = v;
        }
      }
    }

    if (!isFinite(minP) || !isFinite(maxP) || maxP === minP) {
      maxP = (minP || 1) + 0.001;
      minP = (minP || 1) - 0.001;
    }

    var margin = (maxP - minP) * 0.08;
    minP -= margin;
    maxP += margin;

    function yFor(price) {
      return padTop + ((maxP - price) / (maxP - minP)) * plotH;
    }

    var step = plotW / slice.length;
    var bodyW = Math.max(2, Math.min(9, step * 0.62));

    function xFor(idx) {
      return padLeft + idx * step + step * 0.5;
    }

    ctx.strokeStyle = 'rgba(130, 155, 200, 0.12)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#7f8fb0';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    var ticks = 4;
    for (var t = 0; t <= ticks; t++) {
      var ratio = t / ticks;
      var priceTick = maxP - ratio * (maxP - minP);
      var yTick = padTop + ratio * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, yTick);
      ctx.lineTo(padLeft + plotW, yTick);
      ctx.stroke();
      ctx.fillText(priceTick.toFixed(5), padLeft + plotW + 4, yTick);
    }

    for (var cIdx = 0; cIdx < slice.length; cIdx++) {
      var c = slice[cIdx];
      var x = xFor(cIdx);
      var isBull = c.c >= c.o;
      var color = isBull ? '#16a34a' : '#dc2626';

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, yFor(c.h));
      ctx.lineTo(x, yFor(c.l));
      ctx.stroke();

      var yOpen = yFor(c.o);
      var yClose = yFor(c.c);
      var topY = Math.min(yOpen, yClose);
      var boxH = Math.max(1.5, Math.abs(yClose - yOpen));

      ctx.fillStyle = color;
      ctx.fillRect(x - bodyW * 0.5, topY, bodyW, boxH);
    }

    if (ind) {
      drawLineSeries(ctx, ind.ema9Series, startIdx, slice.length, xFor, yFor, '#38bdf8', 1.4);
      drawLineSeries(ctx, ind.ema21Series, startIdx, slice.length, xFor, yFor, '#f59e0b', 1.4);
      drawLineSeries(ctx, ind.ema50Series, startIdx, slice.length, xFor, yFor, '#a855f7', 1.4);
    }

    ctx.fillStyle = '#38bdf8';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMA9', padLeft + 4, h - 8);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('EMA21', padLeft + 42, h - 8);
    ctx.fillStyle = '#a855f7';
    ctx.fillText('EMA50', padLeft + 84, h - 8);

    ctx.restore();
  }

  window.QChart = {
    draw: draw,
    clear: clear
  };
})();
    
