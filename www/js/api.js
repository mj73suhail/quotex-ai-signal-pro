(function () {
  'use strict';

  var UKEY = 'qsp_backend';
  var VALID_TF = { '1m': true, '5m': true, '15m': true };

  function getBackendUrl() {
    try {
      var raw = localStorage.getItem(UKEY);
      var url = raw ? String(JSON.parse(raw)).trim().replace(/\/+$/, '') : '';
      return /^https:\/\//i.test(url) ? url : '';
    } catch (e) {
      return '';
    }
  }

  function normalizeCandle(item) {
    if (!item || typeof item !== 'object') return null;
    var t = Number(item.t !== undefined ? item.t : item.time);
    var o = Number(item.o !== undefined ? item.o : item.open);
    var h = Number(item.h !== undefined ? item.h : item.high);
    var l = Number(item.l !== undefined ? item.l : item.low);
    var c = Number(item.c !== undefined ? item.c : item.close);
    var v = Number(item.v !== undefined ? item.v : (item.volume || 0));

    if (!isFinite(t) || t <= 0) return null;
    if (!isFinite(o) || !isFinite(h) || !isFinite(l) || !isFinite(c)) return null;
    if (o <= 0 || h <= 0 || l <= 0 || c <= 0) return null;
    if (h < Math.max(o, c) || l > Math.min(o, c)) return null;

    return {
      t: t < 1e12 ? t * 1000 : t,
      o: o,
      h: h,
      l: l,
      c: c,
      v: isFinite(v) && v >= 0 ? v : 0
    };
  }

  function getCandles(params) {
    var mode = params && params.mode ? String(params.mode).toLowerCase() : 'forex';
    var pair = params && params.pair ? String(params.pair).trim() : '';
    var tf = params && params.tf ? String(params.tf).trim() : '1m';

    if (mode !== 'forex') {
      return Promise.reject(new Error('OTC DATA UNAVAILABLE: No legitimate, authorised matching OTC feed is connected.'));
    }
    if (!pair) {
      return Promise.reject(new Error('Currency pair is required.'));
    }
    if (!VALID_TF[tf]) {
      return Promise.reject(new Error('Unsupported timeframe: ' + tf));
    }

    var baseUrl = getBackendUrl();
    if (!baseUrl) {
      return Promise.reject(new Error('Backend URL not configured. Open Settings and save your https:// backend URL.'));
    }

    var endpoint = baseUrl + '/api/candles?mode=' + encodeURIComponent(mode) +
      '&pair=' + encodeURIComponent(pair) +
      '&tf=' + encodeURIComponent(tf);

    return fetch(endpoint, {
      method: 'GET',
      headers: { 'Accept': 'application/json' }
    }).then(function (res) {
      return res.json().catch(function () {
        throw new Error('Invalid JSON response from backend (' + res.status + ').');
      }).then(function (data) {
        if (!res.ok) {
          throw new Error((data && data.error) ? data.error : ('Backend request failed with status ' + res.status + '.'));
        }
        if (!data || data.mode !== 'forex') {
          throw new Error('Market mode mismatch from backend data source.');
        }
        if (data.unavailable || !Array.isArray(data.candles)) {
          throw new Error((data && data.reason) ? data.reason : 'DATA UNAVAILABLE from market provider.');
        }

        var cleaned = [];
        for (var i = 0; i < data.candles.length; i++) {
          var c = normalizeCandle(data.candles[i]);
          if (c) cleaned.push(c);
        }

        cleaned.sort(function (a, b) { return a.t - b.t; });
        var deduped = [];
        for (var j = 0; j < cleaned.length; j++) {
          if (!deduped.length || deduped[deduped.length - 1].t !== cleaned[j].t) {
            deduped.push(cleaned[j]);
          } else {
            deduped[deduped.length - 1] = cleaned[j];
          }
        }

        return {
          mode: 'forex',
          pair: pair,
          tf: tf,
          source: data.source || 'backend-forex',
          updated: Number(data.updated) || Date.now(),
          candles: deduped
        };
      });
    });
  }

  window.QApi = {
    getCandles: getCandles
  };
})();
  
