(function () {
  'use strict';
  var FOREX = ['EUR/USD','GBP/USD','USD/JPY','AUD/USD','USD/CAD','USD/CHF','NZD/USD','EUR/GBP','EUR/JPY','GBP/JPY','AUD/JPY','EUR/AUD'];
  var OTC = ['EUR/USD OTC','GBP/USD OTC','USD/JPY OTC','AUD/USD OTC','USD/CAD OTC','USD/CHF OTC','NZD/USD OTC','EUR/GBP OTC'];
  var TF_MS = { '1m': 60000, '5m': 300000, '15m': 900000 };
  var POLL = { '1m': 30000, '5m': 60000, '15m': 60000 };
  var HKEY = 'qsp_history', UKEY = 'qsp_backend';

  var S = { mode: 'forex', pair: 'EUR/USD', tf: '1m', candles: [], ind: null, timer: null, busy: false };
  function $(id) { return document.getElementById(id); }
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function digits(p) { return p.indexOf('JPY') > -1 ? 3 : 5; }
  function fx(n, p) { return (typeof n === 'number' && isFinite(n)) ? n.toFixed(digits(p || S.pair)) : '--'; }
  function hm(ms) { var d = new Date(ms); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }

  function setStatus(t, c) { var e = $('status'); e.textContent = t; e.className = 'status ' + (c || ''); }

  /* ---------- pair list ---------- */
  function fillPairs() {
    var list = S.mode === 'forex' ? FOREX : OTC, sel = $('pairSel');
    sel.innerHTML = list.map(function (p) { return '<option>' + p + '</option>'; }).join('');
    if (list.indexOf(S.pair) < 0) S.pair = list[0];
    sel.value = S.pair;
  }

  /* ---------- unavailable states ---------- */
  function showUnavailable(title, detail) {
    S.candles = []; S.ind = null;
    $('price').textContent = '--'; $('chg').textContent = '--'; $('chg').className = 'chg';
    var m = $('chartMsg'); m.innerHTML = esc(title) + '<br><small style="font-weight:400;color:#7f8fb0">' + esc(detail) + '</small>';
    m.classList.remove('hidden');
    var a = $('sigAction'); a.textContent = 'DATA UNAVAILABLE'; a.className = 'sigAction na';
    $('sigConf').textContent = 'No signal without real data';
    $('sigEntry').textContent = '--'; $('sigExpiry').textContent = '--'; $('sigTime').textContent = '--';
    $('sigConfs').innerHTML = ''; $('sigReason').textContent = detail;
    $('meta').textContent = 'Source: none | Last updated: --';
    $('indMeta').textContent = title; $('indGrid').innerHTML = '<div class="empty" style="grid-column:1/3">' + esc(title) + '</div>';
    if (window.QChart && QChart.clear) QChart.clear($('chart'));
  }

  /* ---------- main load ---------- */
  function refresh() {
    clearTimeout(S.timer);
    $('pairName').textContent = S.pair + ' | ' + S.tf;
    if (S.mode === 'otc') {
      setStatus('OTC: no data', 'bad');
      showUnavailable('OTC DATA UNAVAILABLE', 'No legitimate, authorised data source matching Quotex OTC prices is connected. Normal Forex prices are never used as a substitute.');
      return;
    }
    if (!window.QApi || !window.QInd || !window.QSignals || !window.QChart) {
      setStatus('Modules missing', 'bad');
      showUnavailable('MODULES NOT INSTALLED', 'Add api.js, indicators.js, signals.js and chart.js from Part 2.');
      return;
    }
    if (S.busy) return;
    S.busy = true; setStatus('Loading...', '');
    var mode = S.mode, pair = S.pair, tf = S.tf;
    QApi.getCandles({ pair: pair, tf: tf, mode: mode }).then(function (r) {
      if (mode !== S.mode || pair !== S.pair || tf !== S.tf) return;
      var c = (r && r.candles) || [];
      if (c.length < 60) throw new Error('Not enough candles from data source (' + c.length + '/60).');
      S.candles = c; S.ind = QInd.compute(c);
      render(r);
      setStatus('Live', 'ok');
    }).catch(function (e) {
      if (mode !== S.mode || pair !== S.pair || tf !== S.tf) return;
      setStatus('Data unavailable', 'bad');
      showUnavailable('DATA UNAVAILABLE', (e && e.message) ? e.message : 'Could not reach the data source.');
    }).then(function () {
      S.busy = false;
      if (S.mode === 'forex') S.timer = setTimeout(refresh, POLL[S.tf]);
    });
  }

  function render(r) {
    var c = S.candles, last = c[c.length - 1], prev = c[c.length - 2];
    $('chartMsg').classList.add('hidden');
    $('price').textContent = fx(last.c);
    var d = last.c - prev.c, p = prev.c ? d / prev.c * 100 : 0;
    var ch = $('chg'); ch.textContent = (d >= 0 ? '+' : '') + fx(d) + ' (' + (p >= 0 ? '+' : '') + p.toFixed(3) + '%)';
    ch.className = 'chg ' + (d >= 0 ? 'up' : 'down');
    $('meta').textContent = 'Source: ' + (r.source || 'unknown') + ' | Last updated: ' + hm(r.updated || Date.now());
    QChart.draw($('chart'), c, S.ind);

    var sg = QSignals.generate({ candles: c, ind: S.ind, pair: S.pair, mode: S.mode, tf: S.tf });
    var act = String(sg.action || 'WAIT').toUpperCase();
    var a = $('sigAction'); a.textContent = act; a.className = 'sigAction ' + act.toLowerCase();
    $('sigConf').textContent = 'Confidence: ' + (typeof sg.confidence === 'number' ? Math.round(sg.confidence) + '%' : '--');
    $('sigEntry').textContent = act === 'WAIT' ? '--' : fx(last.c);
    $('sigExpiry').textContent = act === 'WAIT' ? '--' : (sg.expiryMin || TF_MS[S.tf] / 60000) + ' min';
    $('sigTime').textContent = hm(Date.now());
    $('sigConfs').innerHTML = (sg.confirmations || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    $('sigReason').textContent = sg.reason || '';

    renderInd(r);
    recordSignal(sg, act, last);
    resolveHistory();
    renderHistory();
  }

  /* ---------- indicators ---------- */
  function renderInd(r) {
    var i = S.ind, p = S.pair;
    var l = S.candles[S.candles.length - 1].c;
    function cell(name, val, cls) { return '<div class="ind ' + (cls || '') + '"><span>' + name + '</span><b>' + val + '</b></div>'; }
    var rsiCls = i.rsi > 70 ? 'down' : i.rsi < 30 ? 'up' : 'wait';
    $('indMeta').textContent = p + ' | ' + S.tf + ' | ' + (r.source || 'unknown') + ' | ' + hm(r.updated || Date.now());
    $('indGrid').innerHTML = [
      cell('EMA 9', fx(i.ema9), i.ema9 > i.ema21 ? 'up' : 'down'),
      cell('EMA 21', fx(i.ema21)),
      cell('EMA 50', fx(i.ema50), l > i.ema50 ? 'up' : 'down'),
      cell('RSI 14', typeof i.rsi === 'number' ? i.rsi.toFixed(1) : '--', rsiCls),
      cell('MACD', i.macd ? i.macd.macd.toFixed(6) : '--', i.macd && i.macd.hist > 0 ? 'up' : 'down'),
      cell('MACD signal', i.macd ? i.macd.signal.toFixed(6) : '--'),
      cell('MACD hist', i.macd ? i.macd.hist.toFixed(6) : '--', i.macd && i.macd.hist > 0 ? 'up' : 'down'),
      cell('ATR 14', fx(i.atr)),
      cell('BB upper', i.bb ? fx(i.bb.upper) : '--'),
      cell('BB middle', i.bb ? fx(i.bb.mid) : '--'),
      cell('BB lower', i.bb ? fx(i.bb.lower) : '--'),
      cell('Support', fx(i.support)),
      cell('Resistance', fx(i.resistance)),
      cell('Trend', esc(i.trend || '--'), i.trend === 'UP' ? 'up' : i.trend === 'DOWN' ? 'down' : 'wait'),
      cell('Market state', esc(i.regime || '--'), 'wait'),
      cell('Candle pattern', esc(i.pattern || 'None'))
    ].join('');
  }

  /* ---------- history ---------- */
  function recordSignal(sg, act, last) {
    if (act !== 'CALL' && act !== 'PUT') return;
    var key = S.mode + '|' + S.pair + '|' + S.tf + '|' + last.t;
    var h = load(HKEY, []);
    if (h.some(function (x) { return x.key === key; })) return;
    h.unshift({ key: key, mode: S.mode, pair: S.pair, tf: S.tf, action: act, entry: last.c,
      time: Date.now(), expiryMin: sg.expiryMin || TF_MS[S.tf] / 60000, confidence: sg.confidence, result: 'pending', exitPrice: null });
    save(HKEY, h.slice(0, 300));
  }

  function resolveHistory() {
    var h = load(HKEY, []), changed = false;
    h.forEach(function (x) {
      if (x.result !== 'pending' || x.mode !== S.mode || x.pair !== S.pair || x.tf !== S.tf) return;
      var exp = x.time + x.expiryMin * 60000, k;
      for (k = 0; k < S.candles.length; k++) { if (S.candles[k].t >= exp) break; }
      if (k >= S.candles.length) return;
      var px = S.candles[k].o;
      x.exitPrice = px;
      x.result = px === x.entry ? 'draw' : ((x.action === 'CALL') === (px > x.entry) ? 'win' : 'loss');
      changed = true;
    });
    if (changed) save(HKEY, h);
  }

  function renderHistory() {
    var h = load(HKEY, []);
    var w = h.filter(function (x) { return x.result === 'win'; }).length;
    var l = h.filter(function (x) { return x.result === 'loss'; }).length;
    var rate = (w + l) ? Math.round(w / (w + l) * 100) + '%' : '--';
    $('histStats').innerHTML = '<div><span>Total</span><b>' + h.length + '</b></div><div><span>Wins</span><b>' + w + '</b></div><div><span>Losses</span><b>' + l + '</b></div><div><span>Win rate</span><b>' + rate + '</b></div>';
    $('histList').innerHTML = h.length ? h.map(function (x) {
      return '<div class="h"><div class="l"><span class="a ' + x.action.toLowerCase() + '">' + x.action + '</span> ' + esc(x.pair) +
        '<span class="badge ' + x.mode + '">' + x.mode.toUpperCase() + '</span><small>' + x.tf + ' | entry ' + fx(x.entry, x.pair) + ' | ' + new Date(x.time).toLocaleString() + '</small></div>' +
        '<div class="res ' + x.result + '">' + x.result.toUpperCase() + '</div></div>';
    }).join('') : '<div class="empty">No signals recorded yet. Only real CALL/PUT signals are saved.</div>';
  }

  /* ---------- events ---------- */
  $('modeTabs').addEventListener('click', function (e) {
    var b = e.target.closest('.tab'); if (!b) return;
    S.mode = b.dataset.mode;
    [].forEach.call(document.querySelectorAll('.tab'), function (t) { t.classList.toggle('active', t === b); });
    fillPairs(); S.busy = false; refresh();
  });
  $('pairSel').addEventListener('change', function () { S.pair = this.value; S.busy = false; refresh(); });
  $('tfSel').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    S.tf = b.dataset.tf;
    [].forEach.call($('tfSel').children, function (x) { x.classList.toggle('active', x === b); });
    S.busy = false; refresh();
  });
  $('refreshBtn').addEventListener('click', function () { S.busy = false; refresh(); });
  $('nav').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    [].forEach.call($('nav').children, function (x) { x.classList.toggle('active', x === b); });
    [].forEach.call(document.querySelectorAll('.view'), function (v) { v.classList.toggle('active', v.id === 'view-' + b.dataset.view); });
    if (b.dataset.view === 'live' && S.candles.length && window.QChart) QChart.draw($('chart'), S.candles, S.ind);
    if (b.dataset.view === 'hist') renderHistory();
  });
  $('clearHist').addEventListener('click', function () {
    if (confirm('Delete all signal history?')) { save(HKEY, []); renderHistory(); }
  });
  $('saveUrl').addEventListener('click', function () {
    var v = $('backendUrl').value.trim().replace(/\/+$/, '');
    if (v && !/^https:\/\//i.test(v)) { $('setMsg').textContent = 'URL must start with https://'; return; }
    save(UKEY, v); $('setMsg').textContent = v ? 'Saved.' : 'Cleared.';
    S.busy = false; refresh();
  });
  $('testUrl').addEventListener('click', function () {
    var v = $('backendUrl').value.trim().replace(/\/+$/, '');
    if (!v) { $('setMsg').textContent = 'Enter a backend URL first.'; return; }
    $('setMsg').textContent = 'Testing...';
    fetch(v + '/health').then(function (r) { return r.json(); }).then(function (j) {
      $('setMsg').textContent = j && j.ok ? 'Backend reachable.' : 'Backend replied, but not as expected.';
    }).catch(function () { $('setMsg').textContent = 'Could not reach the backend.'; });
  });
  window.addEventListener('resize', function () { if (S.candles.length && window.QChart) QChart.draw($('chart'), S.candles, S.ind); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(S.timer); else { S.busy = false; refresh(); }
  });

  /* ---------- start ---------- */
  $('backendUrl').value = load(UKEY, '');
  fillPairs(); renderHistory(); refresh();
})();
