/* FOMAXO India Store System - staff app (works offline for cash, UPI and card-machine sales). */
(function () {
  'use strict';

  // ---------------------------------------------------------------- helpers
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  function money(f) { return (Number(f || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function inr(f) { var n = Number(f || 0); return (n < 0 ? '-' : '') + '₹' + money(Math.abs(n)); }
  function toFils(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : Math.round(n * 100); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function stamp(d) { d = d || new Date(); return ymd(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function niceDate(s) {
    var d = new Date(String(s).replace(' ', 'T'));
    if (isNaN(d)) return esc(s);
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return pad(d.getDate()) + ' ' + months[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function niceTime(s) { var d = new Date(String(s).replace(' ', 'T')); return isNaN(d) ? '' : pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function randHex(bytes) {
    var a = new Uint8Array(bytes); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var h = randHex(16).split('');
    h[12] = '4'; h[16] = '89ab'[parseInt(h[16], 16) & 3];
    h = h.join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  // Customer names are written in capitals: aisha khan -> AISHA KHAN
  function titleCase(n) {
    return String(n || '').trim().replace(/\s+/g, ' ').toUpperCase();
  }
  function initials(n) { return String(n || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
  function pName(p) { return p.name + (p.variant ? ' · ' + p.variant : ''); }

  var WORDMARK = '<svg class="wm" viewBox="0 0 3196 481" role="img" aria-label="FOMAXO"><path fill="currentColor" fill-rule="evenodd" d="M1068 147 1068 480 1135 480 1135 214ZM1778 123 1581 480 1672 479 1815 221 1823 204ZM0 480 68 480 69 257 377 257 377 189 69 189 68 105 0 105ZM2934 1 2911 4 2871 15 2837 31 2801 56 2768 90 2743 128 2726 168 2720 191 2716 218 2716 263 2723 303 2739 346 2750 366 2766 389 2776 401 2802 426 2837 450 2864 463 2890 472 2926 479 2973 480 3003 476 3023 471 3048 462 3069 452 3108 426 3141 393 3166 356 3185 311 3194 267 3194 215 3186 174 3178 151 3165 124 3154 106 3138 85 3110 57 3089 41 3069 29 3027 11 2998 4 2976 1ZM2933 70 2966 69 3005 76 3038 90 3064 108 3087 131 3105 157 3120 192 3126 222 3126 259 3120 289 3107 321 3092 344 3064 373 3039 390 3013 402 2976 411 2934 411 2902 404 2869 389 2847 374 2822 349 2803 321 2789 287 2784 262 2783 229 2790 191 2805 157 2823 131 2847 107 2872 90 2901 77ZM2623 1 2538 1 2431 145 2421 161 2463 217ZM2198 1 2366 233 2184 480 2269 480 2411 293 2417 299 2550 480 2635 480 2276 1ZM722 1 677 9 654 17 625 31 590 55 555 91 533 124 520 151 513 171 504 216 504 265 513 311 531 354 557 393 591 427 623 449 647 461 671 470 714 479 760 480 785 477 811 471 855 453 897 425 928 394 948 366 958 348 974 307 982 265 982 217 973 171 954 126 939 102 925 84 893 53 869 36 851 26 815 11 786 4 763 1ZM721 70 754 69 793 76 829 92 848 105 873 129 894 159 908 193 914 224 914 258 907 292 893 324 876 349 854 371 825 391 792 405 764 411 721 411 693 405 660 391 635 374 609 348 592 323 580 297 572 264 571 227 577 194 583 177 594 155 610 132 636 106 658 91 689 77ZM0 1 0 69 423 69 423 1ZM1847 0 1802 82 2022 480 2113 480ZM1068 0 1068 97 1282 311 1425 169 1426 170 1426 480 1494 480 1494 4 1282 215Z"/></svg>';
  var ICON = {
    sliders: '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    sell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
    stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
    sales: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    staff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4V5z"/><path d="M8 9h8M8 12h5"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
    clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  // ---------------------------------------------------------------- light / dark
  ICON.sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  ICON.moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themeChoice() { var t = LS.get('fx_theme', 'auto'); return t === 'light' || t === 'dark' ? t : 'auto'; }
  function isDark() { var t = themeChoice(); return t === 'auto' ? !(darkQuery && !darkQuery.matches) : t === 'dark'; }
  function applyTheme() {
    var t = themeChoice();
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', isDark() ? '#0a0a0b' : '#fbf9f4');
    var b = document.getElementById('theme-btn');
    if (b) { b.innerHTML = isDark() ? ICON.sun : ICON.moon; b.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode'); b.title = b.getAttribute('aria-label'); }
  }
  function setTheme(t) { LS.set('fx_theme', t); applyTheme(); }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);

  // ---------------------------------------------------------------- state
  // Shortcuts on the app icon (long-press / right-click) open a screen directly: ./?go=sell | sales | reports
  function startView() {
    var m = /[?&]go=(sell|sales|reports)\b/.exec(location.search);
    if (m && history.replaceState) history.replaceState(null, '', location.pathname);
    return m ? m[1] : 'sell';
  }
  var S = {
    token: LS.get('fx_token', null),
    user: LS.get('fx_user', null),
    settings: LS.get('fx_settings', null),
    stores: LS.get('fx_stores', []),
    store: LS.get('fx_store', null),
    stockScope: 'store', salesStore: 'all', reportStore: 'all',
    sellView: LS.get('fx_sell_view', 'grid'), sellSort: LS.get('fx_sell_sort', 'az'),
    teamTab: 'performance', team: { preset: 'today', from: null, to: null, user: '' },
    products: LS.get('fx_products', []),
    queue: LS.get('fx_queue', []),
    online: navigator.onLine,
    view: startView(),
    cart: [], discount: null, customer: null, coupon: null,
    category: 'All', search: '',
    stockFilter: 'all', stockSearch: '',
    salesDate: ymd(),
    report: { preset: 'today', from: ymd(), to: ymd() },
    syncing: false, cartOpen: false,
    execs: LS.get('fx_execs', []), exec: null, clientTab: 'calls', callTab: 'due'
  };
  function isManager() { return S.user && S.user.role === 'manager'; }
  function activeStores() { return S.stores.filter(function (x) { return x.active; }); }
  function storeLocked() { return !isManager() && S.user && S.user.store_id; }
  // The store this device is selling from.
  function curStoreId() {
    if (storeLocked()) return S.user.store_id;
    var act = activeStores();
    for (var i = 0; i < act.length; i++) if (act[i].id === S.store) return S.store;
    // A manager tied to a store starts there until they pick another one on this device.
    for (var j = 0; j < act.length; j++) if (S.user && act[j].id === S.user.store_id) return S.user.store_id;
    return act.length ? act[0].id : null;
  }
  function storeById(id) { for (var i = 0; i < S.stores.length; i++) if (S.stores[i].id === id) return S.stores[i]; return null; }
  function curStore() { return storeById(curStoreId()) || { id: null, name: '', address: '', phone: '' }; }
  function multiStore() { return S.stores.length > 1; }
  function saveQueue() { LS.set('fx_queue', S.queue); }

  // ---------------------------------------------------------------- server
  function api(action, opts) {
    opts = opts || {};
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, opts.timeout || 15000);
    var headers = { 'Accept': 'application/json' };
    if (S.token) headers['X-Auth-Token'] = S.token;
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch('api.php?a=' + action + (opts.query || ''), {
      method: opts.body ? 'POST' : 'GET', headers: headers, cache: 'no-store',
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      setOnline(true);
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || ('Server error ' + res.status));
          err.status = res.status;
          if (res.status === 401 && action !== 'login') sessionExpired();
          throw err;
        }
        return data;
      });
    }, function () {
      clearTimeout(timer);
      setOnline(false);
      var err = new Error('No internet connection.');
      err.offline = true;
      throw err;
    });
  }

  function sessionExpired() {
    S.token = null; LS.del('fx_token');
    closeModal();
    renderLogin('Your login has expired. Please log in again.' + (S.queue.length ? ' Your ' + S.queue.length + ' waiting sale(s) are kept safe on this device.' : ''));
  }

  function setOnline(v) {
    if (S.online === v) return;
    S.online = v;
    updateNet();
    if (S.view === 'sell' && $('#cart')) renderCart();
    if (v) { syncQueue(); refreshProducts(); }
  }

  var lastProducts = '';
  // Runs a job when the screen is not busy, so taps and scrolling stay quick.
  function whenIdle(fn) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 4000 }); else setTimeout(fn, 1500); }
  function refreshProducts() {
    if (!S.token) return Promise.resolve();
    return api('products', { query: '&store=' + (curStoreId() || '') }).then(function (d) {
      // Nothing changed since the last check (the usual case every 30 seconds): leave the screen alone.
      var json = JSON.stringify(d.products);
      if (json === lastProducts) { updateNavCounts(); return; }
      lastProducts = json;
      S.products = d.products;
      LS.set('fx_products', S.products);
      whenIdle(preloadPhotos);
      if (S.view === 'sell' && $('#tiles')) { renderChips(); renderTiles(); renderCart(); }
      if (S.view === 'stock' && $('#stock-body')) renderStockBody();
      updateStoreBtn();
      updateNavCounts();
    }).catch(function () { /* keep cached list */ });
  }

  function refreshMe() {
    return api('me').then(function (d) {
      S.user = d.user; S.settings = d.settings; S.stores = d.stores || []; S.execs = d.execs || [];
      LS.set('fx_execs', S.execs); LS.set('fx_user', S.user); LS.set('fx_settings', S.settings); LS.set('fx_stores', S.stores);
      updateStoreBtn();
      if ($('#nav') && !!$('#nav [data-view=chat]') !== canChat()) { $('#nav').innerHTML = navButtons(); $('#bnav').innerHTML = navButtons(); updateNavCounts(); updateCallCount(); updateChatCount(); }
    }).catch(function () { /* offline: use cached */ });
  }

  // ---------------------------------------------------------------- offline queue
  function syncQueue() {
    if (S.syncing || !S.token || !S.queue.length) { updateNet(); return Promise.resolve(); }
    S.syncing = true; updateNet();
    var uploaded = 0;
    var list = S.queue.slice();
    var chain = Promise.resolve();
    var stop = false;
    list.forEach(function (item) {
      chain = chain.then(function () {
        if (stop || item.error) return;
        return api('sale', { body: item.payload }).then(function () {
          S.queue = S.queue.filter(function (q) { return q.payload.uuid !== item.payload.uuid; });
          saveQueue(); uploaded++; nativeRefresh();
        }, function (e) {
          if (e.offline || e.status === 401 || e.status >= 500) { stop = true; return; }
          item.error = e.message; saveQueue();
        });
      });
    });
    return chain.then(function () {
      S.syncing = false; updateNet(); updateNavCounts();
      if (uploaded) {
        toast(uploaded + ' offline sale' + (uploaded > 1 ? 's' : '') + ' uploaded.');
        refreshProducts();
        if (S.view === 'sales') renderSales();
      }
    });
  }

  // ---------------------------------------------------------------- money maths (same as server)
  function couponFils(sub) {
    var c = S.coupon; if (!c || c.kind === 'free') return 0;
    if (c.kind === 'pct') return Math.round(sub * Math.min(100, Math.max(0, c.amount)) / 100);
    return Math.min(sub, Math.round(c.amount * 100));
  }
  function couponMinOk(sub) { return !S.coupon || !S.coupon.min || sub >= Math.round(S.coupon.min * 100); }
  function cartTotals() {
    var lines = cartLines(), t0 = calcTotals(lines, S.discount);
    var cf = couponMinOk(t0.subtotal - t0.discount) ? couponFils(t0.subtotal - t0.discount) : 0;
    var t = calcTotals(lines, S.discount, cf);
    t.couponOk = couponMinOk(t0.subtotal - t0.discount);
    return t;
  }
  function calcTotals(lines, discount, coupon) {
    var st = S.settings || { vat_rate: 0, prices_include_vat: true };
    var subtotal = 0;
    lines.forEach(function (l) { subtotal += l.price * l.qty; });
    var disc = 0;
    if (discount && Number(discount.value) > 0) {
      if (discount.type === 'percent') disc = Math.round(subtotal * Math.min(100, Math.max(0, Number(discount.value))) / 100);
      else disc = Math.min(subtotal, toFils(discount.value));
    }
    coupon = Math.max(0, Math.min(coupon || 0, subtotal - disc));
    var after = subtotal - disc - coupon, rate = Number(st.vat_rate), vat, total;
    if (st.prices_include_vat) { vat = Math.round(after * rate / (100 + rate)); total = after; }
    else { vat = Math.round(after * rate / 100); total = after + vat; }
    return { subtotal: subtotal, discount: disc, coupon: coupon, vat: vat, total: total };
  }
  function cartLines() {
    return S.cart.map(function (c) {
      var p = productById(c.product_id) || { name: c.name, variant: c.variant, price: c.price };
      var deal = c.deal != null && c.product_id > 0;
      return { product_id: c.product_id, name: p.name, variant: p.variant, price: deal ? c.deal : p.price, list: deal ? p.price : null, dealSrc: deal ? c.dealSrc : null, qty: c.qty };
    });
  }
  function productById(id) { for (var i = 0; i < S.products.length; i++) if (S.products[i].id === id) return S.products[i]; return null; }
  function wasHtml(p) { return p.compare_at > p.price ? '<s class="was num">' + money(p.compare_at) + '</s>' : ''; }
  function stockState(p) { return !p.active ? 'off' : p.stock <= 0 ? 'out' : p.stock <= p.low_at ? 'low' : 'ok'; }
  function stockBadge(p) {
    var s = stockState(p);
    var label = s === 'ok' ? p.stock + ' in stock' : s === 'low' ? 'Low · ' + p.stock + ' left' :
      s === 'out' ? (p.stock < 0 ? 'Out · recount (' + p.stock + ')' : 'Out of stock') : 'Switched off';
    return '<span class="badge ' + s + '">' + esc(label) + '</span>';
  }

  // ---------------------------------------------------------------- toast, modal, menu
  var toastTimer;
  function toast(msg, bad) {
    var old = $('.toast'); if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, bad ? 5000 : 3000);
  }
  var modalState = null;
  function openModal(title, html, opts) {
    closeModal();
    opts = opts || {};
    var back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal' + (opts.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>' + esc(title) + '</h2>' +
      (opts.noClose ? '' : '<button class="btn icon-btn ghost" data-act="modal-close" aria-label="Close">' + ICON.close + '</button>') +
      '</div><div class="modal-body">' + html + '</div></div>';
    if (!opts.sticky) back.addEventListener('mousedown', function (e) { if (e.target === back) closeModal(); });
    document.body.appendChild(back);
    modalState = { el: back, onClose: opts.onClose };
    var first = $('[autofocus]', back); if (first) setTimeout(function () { first.focus(); }, 50);
    return back;
  }
  function closeModal() {
    if (!modalState) return;
    var m = modalState; modalState = null;
    if (S._map) { clearTimeout(S._map.timer); S._map = null; }
    m.el.remove();
    if (m.onClose) m.onClose();
  }
  function setModalBody(html) { if (modalState) $('.modal-body', modalState.el).innerHTML = html; }
  function modalErr(msg) {
    if (!modalState) { toast(msg, true); return; }
    var box = $('.m-err', modalState.el);
    if (box) { box.textContent = msg; box.classList.remove('hidden'); } else toast(msg, true);
  }
  function closeMenu() { var m = $('.menu'); if (m) m.remove(); }

  // ---------------------------------------------------------------- Android app (FOMAXO POS for Android)
  // Inside the Android app, tell it to update the home-screen widget (after a sale, login or logout).
  function nativeRefresh() { try { if (window.FomaxoAndroid) window.FomaxoAndroid.refresh(); } catch (e) { /* not in the app */ } }
  // The widget buttons open a screen without reloading the page, so a bag in progress is kept.
  window.fxGo = function (v) {
    if (!S.token || !S.user || ['sell', 'sales', 'reports'].indexOf(v) < 0) return;
    if (v === 'reports' && !isManager()) v = 'sales';
    closeModal(); closeMenu(); S.view = v; S.cartOpen = false; renderView();
    if (v === 'sell') refreshProducts();
  };

  // ---------------------------------------------------------------- install on this device
  // Chrome and Edge (Android, Windows, Mac) offer the install themselves; other browsers get short steps.
  var installEvt = null;
  function isInstalled() { return !!window.FomaxoAndroid || window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  // How to install in this browser when it has no install button of its own.
  function installSteps() {
    var ua = navigator.userAgent;
    if (isIOS()) return 'Tap <b>Share</b> <span aria-hidden="true">⎙</span> then <b>Add to Home Screen</b>.';
    if (/Firefox/.test(ua)) return 'Firefox cannot install apps. Open this page in <b>Chrome</b>, <b>Edge</b> or <b>Safari</b> to install it.';
    if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'In the Safari menu bar choose <b>File</b> → <b>Add to Dock</b>.';
    if (/Android/.test(ua)) return 'Open the browser menu <b>⋮</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.';
    return 'Click the <b>install icon</b> at the right end of the address bar, or open the menu <b>⋮</b> and choose <b>Install FOMAXO</b>.';
  }
  function installHtml() {
    if (isInstalled()) return '';
    if (installEvt) return '<button class="btn block install-btn" data-act="install">⬇ Install app on this device</button>';
    return '<p class="small muted install-tip">To install the app: ' + installSteps() + '</p>';
  }
  function refreshInstall() { $$('.install-slot').forEach(function (el) { el.innerHTML = installHtml(); }); updateInstallBar(); }
  // Inside the app, after login: a banner above the screen until the app is installed (✕ hides it on this device).
  function updateInstallBar() {
    var bar = $('#install-bar'); if (!bar) return;
    var show = !isInstalled() && !LS.get('fx_install_hide2', false);
    bar.classList.toggle('hidden', !show);
    bar.innerHTML = !show ? '' : '<span class="ib-text"><b>Install the FOMAXO app</b> on this ' + (/Mobi|Android/.test(navigator.userAgent) || isIOS() ? 'phone' : 'computer') +
      ': it opens in its own window and works without internet.' + (installEvt ? '' : '<br><span class="small">' + installSteps() + '</span>') + '</span>' +
      (installEvt ? '<button class="btn gold" data-act="install">Install</button>' : '') +
      '<button class="btn icon-btn ghost" data-act="install-hide" aria-label="Hide">' + ICON.close + '</button>';
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; refreshInstall(); });
  window.addEventListener('appinstalled', function () { installEvt = null; refreshInstall(); toast('✓ App installed. Open FOMAXO from your home screen, Dock or apps.'); });
  function installApp() {
    closeMenu();
    if (!installEvt) {
      openModal('Install the FOMAXO app', '<p style="margin:0 0 14px">' + installSteps() + '</p><p class="small muted" style="margin:0 0 14px">Then open FOMAXO from the ' + (isIOS() ? 'home screen' : 'Dock, taskbar or apps list') + '. It works without internet, and sales upload by themselves when it is back.</p>' +
        '<div class="modal-foot"><button class="btn gold" data-act="modal-close">OK</button></div>');
      return;
    }
    var ev = installEvt;
    ev.prompt();
    ev.userChoice.then(function (r) { if (r && r.outcome === 'accepted') installEvt = null; refreshInstall(); }).catch(function () {});
  }

  // ---------------------------------------------------------------- login
  function renderLogin(msg) {
    closeMenu();
    $('#root').innerHTML =
      '<div class="login-wrap"><div class="login">' +
      '<div class="h-brand">' + WORDMARK + '</div><div class="tag">Store system</div>' +
      '<form id="login-form" autocomplete="on">' +
      (msg ? '<div class="note" style="margin-bottom:12px">' + esc(msg) + '</div>' : '') +
      '<div class="err m-err hidden"></div>' +
      '<label class="field"><span>Username</span><input class="input" name="username" autocapitalize="characters" autocorrect="off" spellcheck="false" autocomplete="username" required autofocus value="' + esc(S.user ? S.user.username.toUpperCase() : '') + '"></label>' +
      '<label class="field"><span>Password</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>' +
      '<button class="btn gold block big" type="submit">Log in</button>' +
      '<p class="small muted" style="margin:12px 0 0;text-align:center">Logging in needs internet. After that, sales keep working offline.</p>' +
      '</form><div class="install-slot">' + installHtml() + '</div></div></div>';
    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, btn = $('button', f), err = $('.m-err', f);
      btn.disabled = true; err.classList.add('hidden');
      var prevUser = S.user;
      api('login', { body: { username: f.username.value, password: f.password.value } }).then(function (d) {
        if (prevUser && prevUser.id !== d.user.id && S.queue.length) {
          // Waiting sales stay with the device; they upload under the new login.
        }
        S.token = d.token; S.user = d.user;
        LS.set('fx_token', S.token); LS.set('fx_user', S.user);
        nativeRefresh();
        return refreshMe().then(refreshProducts).then(function () { S.view = isExec() ? 'me' : 'sell'; renderApp(); syncQueue(); });
      }).catch(function (e2) {
        btn.disabled = false;
        err.textContent = e2.offline ? 'No internet. Connect to Wi-Fi or mobile data to log in.' : e2.message;
        err.classList.remove('hidden');
      });
    });
  }

  // ---------------------------------------------------------------- app shell
  function navItems() {
    var items = isExec() ? [['me', 'My day'], ['sell', 'Sell'], ['clients', 'Clients'], ['chat', 'Chat'], ['stock', 'Stock'], ['sales', 'Sales']] : [['sell', 'Sell'], ['stock', 'Stock'], ['sales', 'Sales'], ['clients', 'Clients']];
    if (isManager() && (S.execs || []).length) items.push(['chat', 'Chat']);
    if (isManager()) items.push(['reports', 'Reports'], ['staff', 'Team']);
    return items;
  }
  function navButtons() {
    return navItems().map(function (n) {
      return '<button data-act="nav" data-view="' + n[0] + '" class="' + (S.view === n[0] ? 'active' : '') + '">' + ICON[n[0]] + '<span>' + n[1] + '</span><span class="count hidden" data-count="' + n[0] + '"></span></button>';
    }).join('');
  }
  function renderApp() {
    if (!S.token || !S.user || !S.settings) { renderLogin(); return; }
    $('#root').innerHTML =
      '<div class="app"><header class="topbar">' +
      '<div class="h-brand">' + WORDMARK + '</div>' +
      '<nav class="nav" id="nav">' + navButtons() + '</nav>' +
      '<div class="spacer"></div>' +
      '<button class="store-btn hidden" id="store-btn" data-act="store-menu"></button>' +
      '<button class="net" id="net" data-act="net"></button>' +
      '<button class="btn icon-btn ghost theme-btn" id="theme-btn" data-act="theme-toggle"></button>' +
      '<button class="user-btn" data-act="user-menu"><span class="avatar">' + esc(initials(S.user.name)) + '</span><span class="u-name">' + esc(S.user.name) + '</span></button>' +
      '</header><div class="ask-bar hidden" id="ask-bar"></div><div class="ask-bar sum-bar hidden" id="sum-bar"></div><div class="install-bar hidden" id="install-bar"></div><main class="view" id="view"></main>' +
      '<nav class="bnav" id="bnav">' + navButtons() + '</nav></div>';
    updateNet(); updateNavCounts(); applyTheme(); updateStoreBtn(); updateInstallBar(); renderView(); updateCallCount(); checkPriceAsks(); updateChatCount(); checkSummaryBar(); loadAtt();
  }
  function updateStoreBtn() {
    var b = $('#store-btn'); if (!b) return;
    var show = multiStore() || (S.stores.length === 1 && isManager());
    b.classList.toggle('hidden', !show || !curStoreId());
    b.innerHTML = '<span class="pin"></span><span class="s-name">' + esc(curStore().name) + '</span>' + (storeLocked() ? '' : '<span class="caret">▾</span>');
    b.disabled = !!storeLocked();
  }
  function storeMenu(btn) {
    closeMenu();
    if (storeLocked()) return;
    var r = btn.getBoundingClientRect();
    var m = document.createElement('div');
    m.className = 'menu';
    m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 240)) + 'px';
    m.innerHTML = '<div class="m-head"><b>Selling from</b><div class="small muted">Sales and stock on this device use this store</div></div>' +
      activeStores().map(function (x) {
        return '<button data-act="store-pick" data-id="' + x.id + '">' + (x.id === curStoreId() ? '✓ ' : '') + esc(x.name) + '</button>';
      }).join('') + (isManager() ? '<button data-act="nav" data-view="staff" data-tab="stores" class="muted">Manage stores…</button>' : '');
    document.body.appendChild(m);
  }
  function pickStore(id) {
    if (S.cart.length && !confirm('Switch store? The current cart will be cleared.')) return;
    S.store = id; LS.set('fx_store', id);
    S.cart = []; S.discount = null; S.customer = null;
    closeMenu(); updateStoreBtn();
    refreshProducts().then(function () { renderView(); });
    toast('Now selling from ' + curStore().name + '.');
  }
  function updateNet() {
    var el = $('#net'); if (!el) return;
    var n = S.queue.length;
    el.className = 'net' + (S.online ? '' : ' off');
    el.textContent = S.online ? (S.syncing ? 'Uploading…' : n ? 'Online · ' + n + ' to upload' : 'Online') : 'Offline' + (n ? ' · ' + n + ' waiting' : '');
    updateNavCounts();
  }
  function updateNavCounts() {
    var low = S.products.filter(function (p) { var s = stockState(p); return s === 'low' || s === 'out'; }).length;
    $$('[data-count="stock"]').forEach(function (c1) { c1.textContent = low; c1.classList.toggle('hidden', !low); });
    $$('[data-count="sales"]').forEach(function (c2) { c2.textContent = S.queue.length; c2.classList.toggle('hidden', !S.queue.length); });
  }
  function renderView() {
    if (S.view === 'reports' && !isManager()) S.view = 'sell'; // staff have no Reports
    if (S.view === 'me' && !isExec() && !S.meUser) S.view = 'sell';
    if (S.view !== 'me') S.meUser = null;
    $$('#nav button, #bnav button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === S.view); });
    var v = $('#view'); v.scrollTop = 0;
    if (S.view === 'sell') renderSell();
    else if (S.view === 'stock') renderStock();
    else if (S.view === 'sales') renderSales();
    else if (S.view === 'reports') renderReports();
    else if (S.view === 'staff') renderStaff();
    else if (S.view === 'me') renderMyDay();
    else if (S.view === 'clients') renderClients();
    else if (S.view === 'chat') { if (!canChat()) { S.view = 'sell'; renderSell(); } else renderChat(); }
  }

  // ---------------------------------------------------------------- SELL
  function renderSell() {
    $('#view').innerHTML =
      '<div class="sell"><section class="catalog">' +
      '<div class="catalog-tools"><label class="search">' + ICON.search +
      '<input class="input" id="q" type="search" placeholder="Search product, size or SKU" value="' + esc(S.search) + '" autocomplete="off"></label>' +
      '<button class="sort-btn' + (S.sellView !== 'grid' || S.sellSort !== 'az' ? ' on' : '') + '" data-act="sort-open" aria-label="View and sort" title="View and sort">' + ICON.sliders + '<span id="sort-lbl" class="sort-lbl">' + esc(viewLabel()) + '</span></button>' +
      '<div class="chips" id="chips"></div></div>' +
      '<div class="ptiles' + (S.sellView === 'list' ? ' list' : '') + '" id="tiles"></div></section>' +
      '<aside class="cart' + (S.cartOpen ? ' open' : '') + '" id="cart"></aside></div>' +
      '<button class="cart-fab hidden" id="cart-fab" data-act="cart-open"></button>';
    $('#q').addEventListener('input', function (e) { S.search = e.target.value; renderTiles(); });
    renderChips(); renderTiles(); renderCart();
  }
  function categories() {
    var cats = [];
    S.products.forEach(function (p) { if (p.active && p.category && cats.indexOf(p.category) < 0) cats.push(p.category); });
    return ['All'].concat(cats.sort());
  }
  function renderChips() {
    var el = $('#chips'); if (!el) return;
    var cats = categories();
    if (cats.indexOf(S.category) < 0) S.category = 'All';
    el.innerHTML = cats.length > 2 ? cats.map(function (c) {
      return '<button class="chip' + (c === S.category ? ' active' : '') + '" data-act="cat" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('') : '';
  }
  // Products are shown as one photo tile per fragrance; tapping it asks for the size.
  // One tile per product: its sizes (10ml, 50ml, 100ml) are picked after tapping it. Same name = same product.
  function groupKey(p) { return p.category + '|' + shortName(p.name).trim().toLowerCase().replace(/\s+/g, ' '); }
  function shortName(n) { return String(n || '').replace(/^fomaxo\s+/i, ''); }
  function sizeNum(v) { var m = /(\d+)/.exec(v || ''); return m ? parseInt(m[1], 10) : 0; }
  function productGroups() {
    var q = S.search.trim().toLowerCase(), map = {}, order = [];
    S.products.forEach(function (p) {
      if (!p.active) return;
      if (S.category !== 'All' && p.category !== S.category) return;
      if (q && (p.name + ' ' + p.variant + ' ' + p.sku + ' ' + p.family).toLowerCase().indexOf(q) < 0) return;
      var k = groupKey(p);
      if (!map[k]) { map[k] = { key: k, name: shortName(p.name), family: p.family, image: '', sizes: [] }; order.push(k); }
      map[k].sizes.push(p);
    });
    return order.map(function (k) {
      var g = map[k];
      g.sizes.sort(function (a, b) { return sizeNum(a.variant) - sizeNum(b.variant); });
      // The tile shows the main bottle (the dearest size with a photo); each size shows its own photo when picked.
      g.sizes.forEach(function (p) { if (p.image) g.image = p.image; });
      return g;
    }).map(function (g) {
      g.from = Infinity; g.sold = 0; g.stock = 0;
      g.sizes.forEach(function (p) { if (p.price < g.from) g.from = p.price; g.sold += p.sold30 || 0; g.stock += Math.max(0, p.stock); });
      return g;
    }).sort(sortGroups);
  }
  var SORTS = { az: 'A–Z', best: 'Best sellers', low: 'Price: low → high', high: 'Price: high → low', stock: 'In stock first' };
  function sortGroups(a, b) {
    var byName = a.name.localeCompare(b.name);
    switch (S.sellSort) {
      case 'best': return (b.sold - a.sold) || byName;
      case 'low': return (a.from - b.from) || byName;
      case 'high': return (b.from - a.from) || byName;
      case 'stock': return ((b.stock > 0) - (a.stock > 0)) || (b.stock - a.stock) || byName;
      default: return byName;
    }
  }
  function viewLabel() { return (S.sellView === 'list' ? 'List' : 'Grid') + ' · ' + (SORTS[S.sellSort] || SORTS.az); }
  function sortModal() {
    var icons = { az: '🔤', best: '⭐', low: '⬆', high: '⬇', stock: '✅' };
    var sub = { az: 'By name', best: 'Most sold in the last 30 days', low: 'Cheapest first', high: 'Most expensive first', stock: 'Available perfumes on top' };
    openModal('View & sort', '<div class="set-h">Show as</div>' +
      '<div class="view-pick"><button class="pchoice slim' + (S.sellView === 'grid' ? ' picked' : '') + '" data-act="sv" data-v="grid"><span class="pi">▦</span><b>Grid' + (S.sellView === 'grid' ? ' ✓' : '') + '</b><small>Big photos</small></button>' +
      '<button class="pchoice slim' + (S.sellView === 'list' ? ' picked' : '') + '" data-act="sv" data-v="list"><span class="pi">☰</span><b>List' + (S.sellView === 'list' ? ' ✓' : '') + '</b><small>More on screen</small></button></div>' +
      '<div class="set-h" style="margin-top:16px">Sort by</div><div class="more-choices">' + Object.keys(SORTS).map(function (k) {
        return '<button class="pchoice slim' + (S.sellSort === k ? ' picked' : '') + '" data-act="sort-set" data-k="' + k + '"><span class="pi">' + icons[k] + '</span><b>' + esc(SORTS[k]) + (S.sellSort === k ? ' ✓' : '') + '</b><small>' + sub[k] + '</small></button>';
      }).join('') + '</div>');
  }
  function syncSortBtn() {
    var b = $('.sort-btn'); if (!b) return;
    b.classList.toggle('on', S.sellView !== 'grid' || S.sellSort !== 'az');
    if ($('#sort-lbl')) $('#sort-lbl').textContent = viewLabel();
  }
  function thumb(url, w) { return url ? url + (url.indexOf('?') >= 0 ? '&' : '?') + 'w=' + w : ''; }
  function tileImg(g) {
    return g.image ? '<img src="' + esc(thumb(g.image, 360)) + '" alt="" decoding="async" onerror="this.remove()">' : '';
  }
  var preloaded = {};
  function preloadPhotos() {
    S.products.forEach(function (p) {
      if (!p.image || !p.active) return;
      [360, 120].forEach(function (w) {
        var u = thumb(p.image, w);
        if (preloaded[u]) return;
        preloaded[u] = 1; var im = new Image(); im.decoding = 'async'; im.src = u;
      });
    });
  }
  // After a bag change only the counts on the tiles change: update those instead of redrawing every photo.
  function updateTileCounts() {
    var el = $('#tiles'); if (!el) return;
    var n = {};
    productGroups().forEach(function (g) { var c = 0; g.sizes.forEach(function (p) { S.cart.forEach(function (l) { if (l.product_id === p.id) c += l.qty; }); }); n[g.key] = c; });
    $$('#tiles .ptile[data-g]').forEach(function (t) {
      var c = n[t.getAttribute('data-g')] || 0, b = t.querySelector('.in-cart'), ph = t.querySelector('.ph');
      if (!c) { if (b) ph.removeChild(b); return; }
      if (!b) { b = document.createElement('span'); b.className = 'in-cart'; ph.appendChild(b); }
      b.textContent = c;
    });
  }
  function renderTiles() {
    var el = $('#tiles'); if (!el) return;
    var groups = productGroups();
    if (!groups.length) {
      var any = S.products.some(function (p) { return p.active; });
      el.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="big">' + (any ? 'No products match' : 'No products for sale yet') + '</div>' +
        (any ? 'Try a different search.' : isManager() ? 'Go to <b>Stock</b> to add products.' : 'Ask a manager to add products.') + '</div>';
      return;
    }
    el.innerHTML = '<button class="ptile custom-tile" data-act="custom-item"><span class="ph"><span class="ph-letter">＋</span></span>' +
      '<span class="pt-name">Custom item</span><span class="pt-sub">Type a name and price</span></button>' + groups.map(function (g) {
      var inCart = 0, from = Infinity, anyStock = false;
      g.sizes.forEach(function (p) {
        S.cart.forEach(function (c) { if (c.product_id === p.id) inCart += c.qty; });
        if (p.price < from) from = p.price;
        if (p.stock > 0) anyStock = true;
      });
      var sizes = g.sizes.map(function (p) { return esc(p.variant); }).filter(Boolean).join(' · ');
      return '<button class="ptile' + (anyStock ? '' : ' is-out') + '" data-act="pick" data-g="' + esc(g.key) + '">' +
        '<span class="ph">' + tileImg(g) + '<span class="ph-letter">' + esc(g.name.charAt(0)) + '</span>' +
        (inCart ? '<span class="in-cart">' + inCart + '</span>' : '') + (anyStock ? '' : '<span class="sold">SOLD OUT</span>') + '</span>' +
        '<span class="pt-name">' + esc(g.name) + '</span>' +
        '<span class="pt-sub">' + sizes + '</span>' +
        '<span class="pt-price">' + (g.sizes.length > 1 ? '<small>from</small> ' : '') + money(from) + '</span></button>';
    }).join('');
  }
  function pickGroup(key) {
    var g = productGroups().filter(function (x) { return x.key === key; })[0];
    if (!g) return;
    if (g.sizes.length === 1) { addToCart(g.sizes[0].id); return; }
    openModal(g.name, '<div class="pick-head">' + (g.image ? '<img src="' + esc(thumb(g.image, 360)) + '" alt="" onerror="this.remove()">' : '') +
      '<div class="muted">' + esc(g.family || '') + '<br><b class="pick-q">Which size?</b></div></div>' +
      '<div class="sizes">' + g.sizes.map(function (p) {
        var st = stockState(p), inCart = 0;
        S.cart.forEach(function (c) { if (c.product_id === p.id) inCart = c.qty; });
        return '<button class="size-btn' + (st === 'out' ? ' is-out' : '') + '" data-act="add-size" data-id="' + p.id + '">' +
          '<span class="sz">' + esc(p.variant) + '</span><span class="sp">' + wasHtml(p) + money(p.price) + '</span>' +
          '<span class="ss ' + st + '">' + (st === 'out' ? 'SOLD OUT' : st === 'low' ? 'Only ' + p.stock + ' left' : p.stock + ' in stock') + '</span>' +
          (inCart ? '<span class="in-cart">' + inCart + '</span>' : '') + '</button>';
      }).join('') + '</div>');
  }
  function addToCart(id) {
    var p = productById(id); if (!p) return false;
    if (tapTooSoon(id)) return false;
    var before = bagSnapshot();
    var line = null; S.cart.forEach(function (c) { if (c.product_id === id) line = c; });
    var want = (line ? line.qty : 0) + 1;
    if (want > p.stock) {
      if (S.online) { toast(p.stock <= 0 ? shortName(p.name) + ' ' + p.variant + ' is SOLD OUT.' : 'Only ' + p.stock + ' left of ' + shortName(p.name) + ' ' + p.variant + '.', true); return false; }
      toast('Stock shows ' + Math.max(0, p.stock) + ' — added anyway because you are offline.', true);
    }
    if (line) line.qty = want; else {
      line = { product_id: id, qty: 1 };
      var cpr = S.customer && S.customer.prices; if (cpr && cpr[id] != null) { line.deal = cpr[id]; line.dealSrc = 'client'; }
      S.cart.push(line);
    }
    lastAdd = { id: id, at: Date.now() };
    updateTileCounts(); renderCart();
    flashAdded(shortName(p.name) + ' ' + p.variant, before);
    return true;
  }
  // ---- protection against accidental taps on the Sell page: every change to the bag can be undone for a few seconds
  var addedTimer, undoBag = null;
  function bagSnapshot() { return JSON.stringify({ cart: S.cart, discount: S.discount, customer: S.customer, coupon: S.coupon }); }
  function bagPop(html, before, ms) {
    var old = $('.added-pop'); if (old) old.remove();
    undoBag = before;
    var t = document.createElement('div');
    t.className = 'added-pop'; t.innerHTML = html + (before ? '<button class="undo" data-act="bag-undo">Undo</button>' : '');
    document.body.appendChild(t);
    clearTimeout(addedTimer); addedTimer = setTimeout(function () { t.remove(); undoBag = null; }, ms || 4000);
  }
  function flashAdded(label, before) { bagPop('<span class="tick">✓</span> Added: ' + esc(label), before, 3000); }
  function bagUndo() {
    if (!undoBag) return;
    var b = JSON.parse(undoBag); undoBag = null;
    S.cart = b.cart; S.discount = b.discount; S.customer = b.customer; S.coupon = b.coupon;
    var t = $('.added-pop'); if (t) t.remove();
    renderTiles(); renderCart(); toast('Undone.');
  }
  // A tap that lands while the product list is still scrolling, or a quick second tap on the same product, is not an add.
  var lastScroll = 0, lastAdd = { id: 0, at: 0 };
  document.addEventListener('scroll', function () { lastScroll = Date.now(); }, true);
  function tapTooSoon(id) {
    var now = Date.now();
    if (now - lastScroll < 250) return true;
    if (id && lastAdd.id === id && now - lastAdd.at < 700) return true;
    return false;
  }
  // Custom item: an item that is not in Stock, with the name and price typed in at the till. No stock is used.
  function customItemModal() {
    openModal('Custom item', '<div class="err m-err hidden"></div>' +
      '<div class="pay-switch" style="justify-content:flex-start;margin:0 0 10px">' + ['Gift', 'Combo', 'Gift box', 'Gift wrap'].map(function (n) {
        return '<button class="btn sm" data-act="ci-name" data-v="' + n + '">' + n + '</button>'; }).join('') + '</div>' +
      '<label class="field"><span>Name on the receipt</span><input class="input" id="ci-name" maxlength="60" placeholder="e.g. Combo: Oud 50ml + Musk 10ml" autocomplete="off"></label>' +
      '<label class="field"><span>Price (₹)</span><input class="input num" id="ci-price" inputmode="decimal" placeholder="0.00" autocomplete="off"></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="ci-add">Add to bag</button></div>');
    setTimeout(function () { var i = $('#ci-name'); if (i) i.focus(); }, 50);
  }
  function addCustomItem() {
    var name = ($('#ci-name').value || '').trim().replace(/\s+/g, ' '), price = toFils($('#ci-price').value);
    if (!name) { modalErr('Type the item name.'); return; }
    if (price <= 0) { modalErr('Type the price.'); return; }
    if (price > 10000000) { modalErr('The price is too high (most ₹1,00,000).'); return; }
    var before = bagSnapshot();
    S.cart.push({ product_id: -(Date.now() % 1e9), name: name, variant: '', price: price, qty: 1 });
    closeModal(); renderCart();
    flashAdded(name, before);
  }
  function changeQty(id, d) {
    var before = bagSnapshot(), gone = null;
    S.cart.forEach(function (c) {
      if (c.product_id !== id) return;
      var p = productById(id);
      if (d > 0 && p && c.qty + 1 > p.stock && S.online) { toast('Only ' + p.stock + ' in stock.', true); return; }
      c.qty += d;
      if (c.qty <= 0) gone = productById(id) || c;
    });
    S.cart = S.cart.filter(function (c) { return c.qty > 0; });
    updateTileCounts(); renderCart();
    if (gone) bagPop('Removed: ' + esc(shortName(gone.name) + ' ' + gone.variant), before);
  }
  function renderCart() {
    var el = $('#cart'); if (!el) return;
    var lines = cartLines(), t = cartTotals(), count = 0;
    lines.forEach(function (l) { count += l.qty; });
    var empty = !lines.length, st = S.settings, c = S.customer, d = S.discount;
    var extras = [];
    if (c) extras.push('Customer: ' + esc(c.name || c.phone) + (c.tier ? ' · ' + esc(c.tier) : ''));
    if (S.coupon) extras.push('Coupon: ' + esc(S.coupon.code));
    if (d) extras.push('Discount: ' + (d.type === 'percent' ? d.value + '%' : inr(toFils(d.value))));
    el.innerHTML =
      '<div class="cart-head"><h2>Customer’s bag</h2><div class="row">' +
      (empty ? '' : '<button class="link-btn" data-act="cart-clear">Empty</button>') +
      '<button class="btn icon-btn ghost show-sm" data-act="cart-close" aria-label="Close">' + ICON.close + '</button></div></div>' +
      '<div class="cart-lines">' + (empty ? '<div class="empty"><div class="big">Bag is empty</div>Tap a perfume to add it.</div>' :
        lines.map(function (l) {
          var p = productById(l.product_id) || {};
          return '<div class="cline">' + (p.image ? '<img src="' + esc(thumb(p.image, 120)) + '" alt="" onerror="this.remove()">' : '<span class="cl-ph">' + (l.product_id < 0 ? '🎁' : esc(shortName(l.name).charAt(0))) + '</span>') +
            '<div class="cl-mid"><b>' + esc(shortName(l.name)) + '</b>' + (canDeal() && l.product_id > 0 ?
              (l.variant ? '<span>' + esc(l.variant) + '</span>' : '') + '<button class="price-btn' + (l.list != null ? ' deal' : '') + '" data-act="deal" data-id="' + l.product_id + '">' + (l.list != null ? '<s>' + money(l.list) + '</s> ' : '') + money(l.price) + ' <i>✎</i></button>' :
              '<span>' + (l.variant ? esc(l.variant) + ' · ' : '') + (l.list != null ? '<s>' + money(l.list) + '</s> ' : '') + money(l.price) + (l.dealSrc === 'client' ? ' · client price' : '') + '</span>') + '</div>' +
            '<div class="qty big"><button data-act="qty" data-id="' + l.product_id + '" data-d="-1" aria-label="One less">−</button><span>' + l.qty + '</span>' +
            '<button data-act="qty" data-id="' + l.product_id + '" data-d="1" aria-label="One more">+</button></div></div>';
        }).join('') + freeLineHtml()) + '</div>' +
      '<div class="cart-foot">' +
      (empty ? '' : '<div class="foot-btns"><button class="fbtn' + (c ? ' on' : '') + '" data-act="customer"><span>👤</span><b>' + (c ? esc(c.name || c.phone || c.email) : 'Customer / Member') + '</b></button>' +
        '<button class="fbtn' + (S.coupon || d ? ' on' : '') + '" data-act="more2"><span>🎟</span><b>' + (S.coupon ? esc(S.coupon.code) : d ? 'Discount' : 'Coupon / Discount') + '</b></button>' +
        (isExec() ? '<div class="soldby-me">🧑‍💼 Sold by you</div>' : (S.execs || []).length ? '<button class="fbtn wide' + (S.exec ? ' on' : '') + '" data-act="soldby"><span>🧑‍💼</span><b>' + (S.exec && execById(S.exec) ? 'Sold by ' + esc(execById(S.exec).name) : 'Sold by: pick sales executive') + '</b></button>' : '') + '</div>') +
      (t.discount ? '<div class="t-row"><span>Discount</span><span class="num">−' + money(t.discount) + '</span></div>' : '') +
      (S.coupon && !empty ? '<div class="t-row coupon-row"><span>🎟 ' + esc(S.coupon.code) + (S.coupon.kind === 'free' ? ' — free gift added' : '') + '</span><span class="num">' +
        (!t.couponOk ? 'needs ₹' + money(Math.round(S.coupon.min * 100)) : t.coupon ? '−' + money(t.coupon) : 'FREE') + '</span></div>' : '') +
      (st.vat_rate > 0 && !empty ? '<div class="t-row"><span>GST ' + st.vat_rate + '%' + (st.prices_include_vat ? ' (included)' : '') + '</span><span class="num">' + money(t.vat) + '</span></div>' : '') +
      (!empty && (isExec() || isManager()) ? '<button class="btn block quote-btn" data-act="quote-make">📄 ' + (S.quoteId ? 'Save as a new quotation' : 'Quotation (price on WhatsApp)') + '</button>' : '') +
      '<button class="pay-big" data-act="pay-open"' + (empty ? ' disabled' : '') + '><span>PAY</span><b class="num">' + inr(t.total) + '</b></button>' +
      '</div>';
    var fab = $('#cart-fab');
    if (fab) {
      fab.innerHTML = '<span>🛍 ' + (count ? count + ' item' + (count === 1 ? '' : 's') : 'Bag') + '</span><span>' + (count ? 'PAY ' + inr(t.total) : 'Open') + '</span>';
      fab.classList.toggle('hidden', S.cartOpen || !count);
    }
  }
  function freeLineHtml() {
    var c = S.coupon; if (!c || c.kind !== 'free' || !c.free) return '';
    var p = productById(c.free.product_id) || { name: c.free.name, variant: '' };
    return '<div class="cline free">' + (p.image ? '<img src="' + esc(thumb(p.image, 120)) + '" alt="">' : '<span class="cl-ph">🎁</span>') +
      '<div class="cl-mid"><b>' + esc(shortName(p.name)) + '</b><span>' + esc(p.variant) + ' · Free with coupon</span></div><b class="free-tag">FREE</b></div>';
  }
  function couponModal() {
    var c = S.coupon;
    openModal('Coupon code', '<div class="err m-err hidden"></div>' +
      (c ? '<div class="note" style="margin-bottom:12px">🎟 <b>' + esc(c.code) + '</b> — ' + esc(c.label || '') + (c.min ? ' (min ₹' + money(Math.round(c.min * 100)) + ')' : '') + '</div>' : '') +
      '<label class="field"><span>Type the code from the customer</span><input class="input coupon-in" id="cp-code" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="e.g. WELCOME20" value="' + esc(c ? c.code : '') + '" autofocus></label>' +
      (S.online ? '' : '<p class="small" style="color:var(--low)">Coupons need internet to check.</p>') +
      '<p class="small muted">Expired, used-up or wrong codes are refused automatically.</p>' +
      '<div class="modal-foot">' + (c ? '<button class="btn danger" data-act="cp-remove">Remove</button>' : '') + '<button class="btn gold big" data-act="cp-apply"' + (S.online ? '' : ' disabled') + '>Apply</button></div>');
  }
  function payChooser() {
    var t = cartTotals(), st = S.settings;
    var qrOk = st.razorpay && S.online;
    openModal('How is the customer paying?', '<div class="amount-big"><div class="lbl">Total</div><div class="val num">' + inr(t.total) + '</div></div>' +
      '<div class="pay-choices">' +
      '<button class="pchoice cash" data-act="pay" data-m="cash"><span class="pi">💵</span><b>Cash</b><small>Notes and coins</small></button>' +
      '<button class="pchoice" data-act="pay" data-m="upi"><span class="pi">📱</span><b>UPI · Paytm</b><small>' + (st.store_upi ? 'To the store\u2019s Paytm ' + esc(st.store_upi) : 'Customer scans the store\u2019s Paytm QR') + '</small></button>' +
      '<button class="pchoice" data-act="pay" data-m="rzp-card"' + (qrOk ? '' : ' disabled') + '><span class="pi">💳</span><b>Card · Razorpay</b><small>' + (!st.razorpay ? 'Not set up yet' : S.online ? 'Customer scans the QR and pays by card' : 'Needs internet') + '</small></button>' +
      '</div>');
  }
  function couponDiscountModal() {
    openModal('Coupon or discount', '<div class="more-choices">' +
      '<button class="pchoice" data-act="coupon"><span class="pi">🎟</span><b>Coupon code</b><small>' + (S.coupon ? esc(S.coupon.code) + ' — ' + esc(S.coupon.label || '') : 'Customer has a code') + '</small></button>' +
      '<button class="pchoice" data-act="discount"><span class="pi">🏷</span><b>Discount</b><small>' + (S.discount ? (S.discount.type === 'percent' ? S.discount.value + '% off' : inr(toFils(S.discount.value)) + ' off') : 'None') + '</small></button>' +
      '</div>');
  }
  function setCartOpen(v) { S.cartOpen = v; var c = $('#cart'); if (c) c.classList.toggle('open', v); var f = $('#cart-fab'); if (f) f.classList.toggle('hidden', v); }

  // ---------------------------------------------------------------- phone numbers from any country
  // "ISO name code" — India first, then the Gulf and other common ones, then every other country A–Z.
  var COUNTRIES = 'IN India 91;AE United Arab Emirates 971;SA Saudi Arabia 966;QA Qatar 974;KW Kuwait 965;OM Oman 968;BH Bahrain 973;US United States 1;CA Canada 1;GB United Kingdom 44;AU Australia 61;SG Singapore 65;MY Malaysia 60;LK Sri Lanka 94;NP Nepal 977;BD Bangladesh 880;MV Maldives 960;AF Afghanistan 93;AL Albania 355;DZ Algeria 213;AD Andorra 376;AO Angola 244;AG Antigua and Barbuda 1;AR Argentina 54;AM Armenia 374;AT Austria 43;AZ Azerbaijan 994;BS Bahamas 1;BB Barbados 1;BY Belarus 375;BE Belgium 32;BZ Belize 501;BJ Benin 229;BT Bhutan 975;BO Bolivia 591;BA Bosnia and Herzegovina 387;BW Botswana 267;BR Brazil 55;BN Brunei 673;BG Bulgaria 359;BF Burkina Faso 226;BI Burundi 257;KH Cambodia 855;CM Cameroon 237;CV Cape Verde 238;CF Central African Republic 236;TD Chad 235;CL Chile 56;CN China 86;CO Colombia 57;KM Comoros 269;CG Congo 242;CD Congo (DRC) 243;CR Costa Rica 506;CI Côte d’Ivoire 225;HR Croatia 385;CU Cuba 53;CY Cyprus 357;CZ Czechia 420;DK Denmark 45;DJ Djibouti 253;DM Dominica 1;DO Dominican Republic 1;EC Ecuador 593;EG Egypt 20;SV El Salvador 503;GQ Equatorial Guinea 240;ER Eritrea 291;EE Estonia 372;SZ Eswatini 268;ET Ethiopia 251;FJ Fiji 679;FI Finland 358;FR France 33;GA Gabon 241;GM Gambia 220;GE Georgia 995;DE Germany 49;GH Ghana 233;GR Greece 30;GD Grenada 1;GT Guatemala 502;GN Guinea 224;GW Guinea-Bissau 245;GY Guyana 592;HT Haiti 509;HN Honduras 504;HK Hong Kong 852;HU Hungary 36;IS Iceland 354;ID Indonesia 62;IR Iran 98;IQ Iraq 964;IE Ireland 353;IL Israel 972;IT Italy 39;JM Jamaica 1;JP Japan 81;JO Jordan 962;KZ Kazakhstan 7;KE Kenya 254;KI Kiribati 686;XK Kosovo 383;KG Kyrgyzstan 996;LA Laos 856;LV Latvia 371;LB Lebanon 961;LS Lesotho 266;LR Liberia 231;LY Libya 218;LI Liechtenstein 423;LT Lithuania 370;LU Luxembourg 352;MO Macau 853;MG Madagascar 261;MW Malawi 265;ML Mali 223;MT Malta 356;MH Marshall Islands 692;MR Mauritania 222;MU Mauritius 230;MX Mexico 52;FM Micronesia 691;MD Moldova 373;MC Monaco 377;MN Mongolia 976;ME Montenegro 382;MA Morocco 212;MZ Mozambique 258;MM Myanmar 95;NA Namibia 264;NR Nauru 674;NL Netherlands 31;NZ New Zealand 64;NI Nicaragua 505;NE Niger 227;NG Nigeria 234;KP North Korea 850;MK North Macedonia 389;NO Norway 47;PK Pakistan 92;PW Palau 680;PS Palestine 970;PA Panama 507;PG Papua New Guinea 675;PY Paraguay 595;PE Peru 51;PH Philippines 63;PL Poland 48;PT Portugal 351;PR Puerto Rico 1;RO Romania 40;RU Russia 7;RW Rwanda 250;KN Saint Kitts and Nevis 1;LC Saint Lucia 1;VC Saint Vincent and the Grenadines 1;WS Samoa 685;SM San Marino 378;ST São Tomé and Príncipe 239;SN Senegal 221;RS Serbia 381;SC Seychelles 248;SL Sierra Leone 232;SK Slovakia 421;SI Slovenia 386;SB Solomon Islands 677;SO Somalia 252;ZA South Africa 27;KR South Korea 82;SS South Sudan 211;ES Spain 34;SD Sudan 249;SR Suriname 597;SE Sweden 46;CH Switzerland 41;SY Syria 963;TW Taiwan 886;TJ Tajikistan 992;TZ Tanzania 255;TH Thailand 66;TL Timor-Leste 670;TG Togo 228;TO Tonga 676;TT Trinidad and Tobago 1;TN Tunisia 216;TR Türkiye 90;TM Turkmenistan 993;TV Tuvalu 688;UG Uganda 256;UA Ukraine 380;UY Uruguay 598;UZ Uzbekistan 998;VU Vanuatu 678;VA Vatican City 39;VE Venezuela 58;VN Vietnam 84;YE Yemen 967;ZM Zambia 260;ZW Zimbabwe 263'.split(';').map(function (x) {
    var m = x.match(/^([A-Z]{2}) (.+) (\d+)$/);
    return { iso: m[1], name: m[2], code: m[3], flag: String.fromCodePoint(0x1F1E6 + m[1].charCodeAt(0) - 65, 0x1F1E6 + m[1].charCodeAt(1) - 65) };
  });
  var MAIN_FOR_CODE = { '1': 'US', '7': 'RU', '39': 'IT', '44': 'GB', '91': 'IN' };
  /** Splits "+971501234567" into the country (longest matching code) and the rest; numbers without + are Indian. */
  function splitPhone(p) {
    p = String(p || '').trim();
    var plus = p.charAt(0) === '+' || p.indexOf('00') === 0, d = p.replace(/\D/g, '');
    if (p.charAt(0) !== '+' && plus) d = d.slice(2);
    if (!plus) return { iso: 'IN', num: p };
    for (var len = 4; len >= 1; len--) {
      var code = d.slice(0, len), hit = COUNTRIES.filter(function (c) { return c.code === code; });
      if (hit.length) {
        var main = hit.filter(function (c) { return c.iso === MAIN_FOR_CODE[code]; })[0] || hit[0];
        return { iso: main.iso, num: d.slice(len) };
      }
    }
    return { iso: 'IN', num: p };
  }
  /** The full number from the picker and the typed digits. A number typed with + (or 00) keeps its own country code. */
  function joinPhone(iso, num) {
    num = String(num || '').trim();
    if (!num) return '';
    if (num.charAt(0) === '+') return '+' + num.replace(/\D/g, '');
    if (num.indexOf('00') === 0) return '+' + num.replace(/\D/g, '').slice(2);
    var c = COUNTRIES.filter(function (x) { return x.iso === iso; })[0] || COUNTRIES[0];
    var d = num.replace(/\D/g, '');
    if (c.code !== '39') d = d.replace(/^0+/, ''); // trunk 0 (098765…, 050…, 07911…) is not dialled from abroad; Italy keeps it
    if (d.indexOf(c.code) === 0 && d.length > 10) d = d.slice(c.code.length); // country code typed twice
    return '+' + c.code + d;
  }
  function custPhone() { return $('#c-phone') ? joinPhone($('#c-cc').value, $('#c-phone').value) : ''; }
  function ccOptions(sel) {
    return COUNTRIES.map(function (c, i) {
      return (i === 17 ? '<option disabled>──────────</option>' : '') + '<option value="' + c.iso + '"' + (c.iso === sel ? ' selected' : '') + '>' + c.flag + ' +' + c.code + ' ' + esc(c.name) + '</option>';
    }).join('');
  }

  function customerModal() {
    var c = S.customer || {}, sp = splitPhone(c.phone);
    openModal('Customer', '<div class="err m-err hidden"></div>' +
      '<label class="field"><span>Mobile (any country) — type it and the customer is looked up</span><div class="phone-row">' +
      '<select class="input cc" id="c-cc" aria-label="Country code">' + ccOptions(sp.iso) + '</select>' +
      '<input class="input" id="c-phone" type="tel" inputmode="tel" placeholder="98765 43210" value="' + esc(sp.num) + '" autocomplete="off" autofocus></div></label>' +
      '<div id="c-info"></div>' +
      '<label class="field"><span>Name</span><input class="input cap" id="c-name" value="' + esc(c.name || '') + '" placeholder="CUSTOMER NAME" autocomplete="off" autocapitalize="characters"></label>' +
      '<label class="field"><span>Email (optional)</span><input class="input" id="c-email" type="email" inputmode="email" autocapitalize="none" placeholder="name@example.com" value="' + esc(c.email || '') + '" autocomplete="off"></label>' +
      '<p class="small muted">Mobile or email is enough. Saved store customers and fomaxo.in customers are found automatically.</p>' +
      '<div class="modal-foot">' + (S.customer ? '<button class="btn danger" data-act="c-remove">Remove</button>' : '') +
      '<button class="btn gold big" data-act="c-save">Save customer</button></div>');
    lastLookup = '';
    $('#c-phone').addEventListener('input', autoFind);
    $('#c-cc').addEventListener('change', function () { lastLookup = ''; autoFind(); });
    $('#c-email').addEventListener('change', autoFind);
    if (c.phone || c.email) findCustomer();
  }
  function tierInfo(cu) {
    var parts = ['<div class="note" style="margin-bottom:12px">'];
    parts.push(cu.tier ? '<span class="tier-tag">FOMAXO ' + esc(cu.tier) + '</span> ' : 'Not a member tier yet. ');
    parts.push('Spent ' + inr(cu.year_spend || 0) + ' this year.');
    if (cu.next_tier) parts.push(' ' + inr(cu.next_tier.needed) + ' more to reach ' + esc(cu.next_tier.name) + '.');
    parts.push('</div>');
    return parts.join('');
  }
  var lookupTimer = null, lastLookup = '';
  function autoFind() {
    clearTimeout(lookupTimer);
    lookupTimer = setTimeout(function () {
      var ph = ($('#c-phone') ? $('#c-phone').value : '').replace(/\D/g, '');
      if (ph.length >= 6) ph = custPhone().replace(/\D/g, '');
      var em = $('#c-email') ? $('#c-email').value.trim() : '';
      var emOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em);
      var key = (ph.length >= 8 ? ph : '') + '|' + (emOk ? em : '');
      if (key === '|' || key === lastLookup) return;
      lastLookup = key; findCustomer();
    }, 450);
  }
  function fillIfEmpty(sel, v) { var el = $(sel); if (el && !el.value.trim() && v) el.value = v; }
  function findCustomer() {
    var phone = custPhone(), email = ($('#c-email') ? $('#c-email').value.trim() : '');
    if (!phone && !email) return;
    if (!S.online) { $('#c-info').innerHTML = '<p class="small muted">Offline — the details will still be saved with the sale.</p>'; return; }
    $('#c-info').innerHTML = '<div class="status-line" style="justify-content:flex-start"><span class="spinner"></span> Looking up customer…</div>';
    api('customer', { query: '&phone=' + encodeURIComponent(phone) + '&email=' + encodeURIComponent(email) }).then(function (d) {
      if (!$('#c-info')) return;
      var w = d.web, c = d.customer, wc = d.web_com;
      if (c || w || wc) {
        var name = (c && c.name) || (w && w.name) || (wc && wc.name) || '';
        fillIfEmpty('#c-name', titleCase(name));
        fillIfEmpty('#c-email', (c && c.email) || (w && w.email) || (wc && wc.email) || '');
        var fp = (c && c.phone) || (w && w.phone) || '';
        if (fp && !$('#c-phone').value.trim()) { var fs = splitPhone(fp); $('#c-cc').value = fs.iso; $('#c-phone').value = fs.num; }
        var where = [];
        if (c) where.push('🏬 ' + (c.visits || 0) + ' store purchase' + (c.visits === 1 ? '' : 's'));
        if (c && c.exec_name) where.push('🧑‍💼 Client of ' + esc(c.exec_name) + (c.area ? ' · ' + esc(c.area) : ''));
        if (c && c.prices && Object.keys(c.prices).length) where.push('💲 ' + Object.keys(c.prices).length + ' agreed price' + (Object.keys(c.prices).length === 1 ? '' : 's') + ' — filled in by themselves');
        if (w) where.push('🌐 ' + w.orders + ' fomaxo.in order' + (w.orders === 1 ? '' : 's') + ' (last ' + esc(w.last_order) + ')');
        if (wc) where.push('🇦🇪 ' + wc.orders + ' fomaxo.com order' + (wc.orders === 1 ? '' : 's') + ' · AED ' + Math.round(wc.spent_aed / 100).toLocaleString('en-IN') + ' (last ' + esc(wc.last_order) + ')');
        $('#c-info').innerHTML = '<div class="found"><b>✓ Found: ' + esc(titleCase(name) || 'customer') + '</b><div class="small">' + where.join('<br>') + '</div></div>' +
          tierInfo(c || { tier: d.tier, year_spend: d.year_spend, next_tier: d.next_tier });
        S._found = c || { tier: d.tier };
      } else {
        $('#c-info').innerHTML = '<p class="small muted">New customer — they will be saved with this sale.</p>'; S._found = null;
      }
    }).catch(function (e) { modalErr(e.message); });
  }

  function discountModal() {
    var d = S.discount || { type: 'percent', value: '' };
    var max = S.settings.staff_max_discount;
    openModal('Discount', '<div class="err m-err hidden"></div>' +
      '<div class="seg" style="margin-bottom:12px"><button data-act="d-type" data-t="percent" class="' + (d.type === 'percent' ? 'active' : '') + '">Percent %</button><button data-act="d-type" data-t="amount" class="' + (d.type === 'amount' ? 'active' : '') + '">Amount ₹</button></div>' +
      '<label class="field"><span id="d-label">' + (d.type === 'percent' ? 'Discount %' : 'Discount in ₹') + '</span><input class="input" id="d-val" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(d.value) + '" autofocus></label>' +
      (isManager() ? '' : '<p class="small muted">Staff can give up to ' + max + '%. Bigger discounts need a manager login.</p>') +
      '<div class="modal-foot">' + (S.discount ? '<button class="btn danger" data-act="d-remove">Remove</button>' : '') + '<button class="btn gold" data-act="d-save">Apply</button></div>');
    $('.modal').setAttribute('data-type', d.type);
  }

  // ---------------------------------------------------------------- PAYMENT
  function buildPayload(method, extra) {
    var id = uuid();
    var p = {
      uuid: id, receipt_token: randHex(16), method: method, store_id: curStoreId(),
      items: cartLines().map(function (l) { return l.product_id < 0 ? { product_id: 0, name: l.name, qty: l.qty, price: l.price } : l.list != null ? { product_id: l.product_id, qty: l.qty, price: l.price, deal_price: l.price } : { product_id: l.product_id, qty: l.qty, price: l.price }; }),
      exec_id: isExec() ? S.user.id : (S.exec || 0),
      discount: S.discount, customer: S.customer ? { phone: S.customer.phone, name: S.customer.name, email: S.customer.email || '' } : null,
      coupon: S.coupon ? S.coupon.code : '',
      coupon_info: S.coupon ? { kind: S.coupon.kind, amount: S.coupon.amount, label: S.coupon.label, free_product_id: S.coupon.free ? S.coupon.free.product_id : 0 } : null,
      quote_id: S.quoteId && S.cart.length ? S.quoteId : 0,
      created_at: stamp()
    };
    for (var k in extra) p[k] = extra[k];
    return p;
  }
  // "Pay another way" on each payment screen: switch Cash / UPI / Card without going back.
  function paySwitch(current, saleId) {
    var opts = [['cash', '💵 Cash'], ['upi', '📱 UPI'], ['rzp-card', '💳 Card']].filter(function (o) { return o[0] !== current && (o[0] !== 'rzp-card' || (S.settings.razorpay && S.online)); });
    return '<div class="pay-switch"><span>Pay another way</span>' + opts.map(function (o) {
      return '<button class="btn sm" data-act="pay-switch" data-m="' + o[0] + '"' + (saleId ? ' data-id="' + saleId + '"' : '') + '>' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function payModal(method) {
    var t = cartTotals();
    var amount = '<div class="amount-big"><div class="lbl">Amount to collect</div><div class="val num">' + inr(t.total) + '</div></div>';
    if (method === 'cash') {
      // Likely notes handed over: the total rounded up to the next ₹100, ₹500, ₹1,000, ₹2,000 and ₹5,000.
      var notes = [];
      [100, 500, 1000, 2000, 5000].forEach(function (step) { var v = Math.ceil(t.total / 100 / step) * step; if (v * 100 > t.total && notes.indexOf(v) < 0) notes.push(v); });
      notes = notes.slice(0, 4);
      openModal('Cash', '<div class="err m-err hidden"></div>' + amount +
        '<div class="cash-q">Customer gave:</div>' +
        '<div class="notes"><button class="note-btn exact" data-act="cash-quick" data-v="' + (t.total / 100) + '">Exact<br><small>' + money(t.total) + '</small></button>' +
        notes.map(function (v) { return '<button class="note-btn" data-act="cash-quick" data-v="' + v + '">' + v + '</button>'; }).join('') + '</div>' +
        '<label class="field"><span>Other amount</span><input class="input" id="cash-in" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Type amount"></label>' +
        '<div class="change-box big" id="change-box"><span>Give change</span><span class="num">₹0.00</span></div>' +
        paySwitch('cash') +
        '<div class="modal-foot"><button class="btn gold big" data-act="confirm-pay" data-m="cash">✓ Done — cash received</button></div>', { sticky: true });
      $('#cash-in').addEventListener('input', function () { $$('.note-btn').forEach(function (b) { b.classList.remove('active'); }); updateChange(); });
    } else if (method === 'upi') {
      // UPI straight to the store's own UPI ID. With the UPI ID set (menu → Settings) the till shows a QR for the exact amount;
      // otherwise the customer scans the store's printed QR. Staff confirm when the money shows in the store's UPI app.
      var vpa = S.settings.store_upi, qrSvg = '';
      if (vpa && typeof qrcode === 'function') {
        var upiUrl = 'upi://pay?pa=' + encodeURIComponent(vpa) + '&pn=' + encodeURIComponent(S.settings.store_name || 'FOMAXO') +
          '&am=' + (t.total / 100).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent((S.settings.store_name || 'FOMAXO') + ' store');
        try {
          var uq = qrcode(0, 'M'); uq.addData(upiUrl); uq.make();
          qrSvg = '<div class="upi-name">' + esc(S.settings.store_name || 'FOMAXO') + '</div><div class="qr-box">' + uq.createSvgTag({ cellSize: 6, margin: 2, scalable: true }) + '</div>' +
            (S.settings.store_upi_name ? '<div class="upi-to">Payment goes to <b>' + esc(S.settings.store_upi_name) + '</b> for ' + esc(S.settings.store_name || 'FOMAXO') + '</div>' : '') +
            '<div class="upi-id">UPI ID: ' + esc(vpa) + '</div>';
        } catch (e) { qrSvg = ''; }
      }
      openModal('UPI · Paytm', '<div class="err m-err hidden"></div>' + amount + qrSvg +
        '<ol class="steps big">' + (qrSvg ? '<li><span>Customer scans and pays.</span></li>'
          : '<li><span>Customer pays <b class="num">' + money(t.total) + '</b> to the store\u2019s Paytm QR. <button class="btn sm" data-act="copy-amount" data-v="' + (t.total / 100).toFixed(2) + '">Copy</button></span></li>') +
        '<li><span>Money in Paytm. Press <b>Payment received</b>.</span></li></ol>' +
        '<details class="ref"><summary>Add UPI reference (optional)</summary><input class="input" id="pay-ref" maxlength="40" placeholder="UTR / transaction ID"></details>' +
        paySwitch('upi') +
        '<div class="modal-foot"><button class="btn ghost" data-act="pay-open">Back</button><button class="btn gold big" data-act="confirm-pay" data-m="upi">✓ Payment received</button></div>', { sticky: true });
    } else if (method === 'rzp-card') {
      rzpFlow();
    }
  }
  function updateChange() {
    var t = cartTotals();
    var v = $('#cash-in').value, given = v === '' ? t.total : toFils(v), ch = given - t.total;
    var box = $('#change-box');
    box.classList.toggle('short', ch < 0);
    box.innerHTML = ch < 0 ? '<span>Still to pay</span><span class="num">' + inr(-ch) + '</span>' : '<span>Give change</span><span class="num">' + inr(ch) + '</span>';
  }
  function confirmPay(method, btn) {
    var extra = {};
    var t = cartTotals();
    if (method === 'cash') {
      var v = $('#cash-in').value;
      if (v !== '' && toFils(v) < t.total) { modalErr('Cash received is less than the total.'); return; }
      extra.cash_given = v === '' ? (t.total / 100).toFixed(2) : v;
    } else {
      var ref = $('#pay-ref'); extra.payment_ref = ref ? ref.value.trim() : '';
    }
    btn.disabled = true;
    var payload = buildPayload(method, extra);
    if (!S.online) { queueSale(payload); return; }
    api('sale', { body: payload }).then(function (d) { afterSale(d.sale); }).catch(function (e) {
      if (e.offline) { queueSale(payload); return; }
      btn.disabled = false; modalErr(e.message);
    });
  }
  function queueSale(payload) {
    payload.offline = 1;
    var lines = cartLines(), t = cartTotals();
    var local = {
      queued: true, uuid: payload.uuid, receipt_no: 'FMXIN-' + (curStore().code || 'S') + '-(number after upload)',
      receipt_token: payload.receipt_token, created_at: payload.created_at, staff_name: S.user.name,
      store_name: curStore().name, store_address: curStore().address, store_phone: curStore().phone,
      customer_name: S.customer ? S.customer.name : '', customer_phone: S.customer ? S.customer.phone : '', customer_email: S.customer ? S.customer.email || '' : '',
      customer_tier: S.customer ? S.customer.tier : null,
      items: lines.map(function (l) { return { name: l.name, variant: l.variant, price: l.price, qty: l.qty, line_total: l.price * l.qty }; }),
      subtotal: t.subtotal, discount: t.discount + (t.coupon || 0), coupon: S.coupon ? S.coupon.code : '', coupon_label: S.coupon ? S.coupon.label : '', coupon_disc: t.coupon || 0,
      vat: t.vat, total: t.total, method: payload.method, status: 'paid',
      cash_given: payload.cash_given != null ? toFils(payload.cash_given) : null,
      change_due: payload.cash_given != null ? Math.max(0, toFils(payload.cash_given) - t.total) : null,
      receipt_url: (S.settings.base_url || location.origin) + '/receipt.php?t=' + payload.receipt_token
    };
    S.queue.push({ payload: payload, local: local });
    saveQueue();
    lines.forEach(function (l) { var p = productById(l.product_id); if (p) p.stock -= l.qty; });
    LS.set('fx_products', S.products);
    updateNet();
    afterSale(local);
  }
  function afterSale(sale) {
    nativeRefresh();
    S.cart = []; S.discount = null; S.customer = null; S.coupon = null; S.exec = null; S.quoteId = null;
    setCartOpen(false);
    if (S.view === 'sell') { updateTileCounts(); renderCart(); }
    if (!sale.queued) refreshProducts();
    doneScreen(sale);
  }

  var zPaid = null, zResume = null;
  var CANCEL_REASONS = ['Customer changed their mind', 'Payment not going through', 'Customer will pay later', 'Wrong items or price'];
  // Asks why a waiting sale is cancelled: quick choices, or Other with the reason typed in.
  function cancelReasonHtml(id, back) {
    return '<div class="err m-err hidden"></div><p class="muted" style="margin-top:0">Why is this sale cancelled? No money is taken and no receipt number is used.</p>' +
      CANCEL_REASONS.concat(['Other']).map(function (r, i) {
        return '<label class="check"><input type="radio" name="c-reason" value="' + esc(r) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(r) + '</label>';
      }).join('') +
      '<input class="input" id="c-other" placeholder="Type the reason" style="margin:4px 0 12px">' +
      '<div class="modal-foot"><button class="btn" data-act="' + back + '" data-id="' + id + '">Back</button><button class="btn danger" data-act="cancel-save" data-id="' + id + '">Cancel sale</button></div>';
  }
  function cancelReason() {
    var r = document.querySelector('input[name=c-reason]:checked'), o = $('#c-other');
    if (o && o.value.trim()) return o.value.trim();
    return r && r.value !== 'Other' ? r.value : '';
  }
  // Card · Razorpay: a card payment QR. Staff press Payment received once the customer has paid.
  function rzpFlow() {
    var t = cartTotals();
    if (t.total < 100) { toast('Razorpay needs at least ₹1. Take cash for this sale.', true); return; }
    var body = buildPayload('razorpay', {}); body.as = 'card';
    rzpShow(api('rzp_start', { body: body, timeout: 30000 }), S.customer, afterSale);
  }
  // Shows the card QR for a new sale, or again for a sale that was waiting or cancelled (Sales → Take payment again).
  function rzpShow(start, cust, onPaid) {
    openModal('Card payment · Razorpay', '<div class="status-line"><span class="spinner"></span> Creating payment…</div>', { sticky: true });
    start.then(function (d) {
      if (d.sale.status === 'paid') { closeModal(); onPaid(d.sale); return; }
      var qrHtml = '';
      if (d.qr) { var qr = qrcode(0, 'M'); qr.addData(d.qr); qr.make(); qrHtml = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
      var digits = cust && cust.phone ? cust.phone.replace(/\D/g, '') : '';
      var wa = digits && d.pay_url ? 'https://wa.me/' + (digits.length === 10 ? '91' + digits : digits) + '?text=' + encodeURIComponent('FOMAXO payment of ' + inr(d.sale.total) + ': ' + d.pay_url) : null;
      var mode = S.settings.razorpay_mode;
      var qrBody = (
        (mode !== 'live' ? '<div class="note" style="margin-bottom:12px;text-align:center">' + (mode === 'demo' ? 'PRACTICE MODE — no real money' : 'RAZORPAY TEST MODE — no real money') + '</div>' : '') +
        '<div class="amount-big"><div class="lbl">Customer pays</div><div class="val num">' + inr(d.sale.total) + '</div></div>' +
        '<div class="qr-box">' + qrHtml + '</div>' +
        '<p class="small muted" style="text-align:center;margin:0 0 6px">Customer scans with the phone camera and pays by card. When it is paid, press <b>Payment received</b>.</p>' +
        '<div class="err m-err hidden"></div>' +
        '<div class="modal-foot"><button class="btn gold big block" data-act="rzp-paid" data-id="' + d.sale.id + '">✓ Payment received</button></div>' +
        '<div class="modal-foot">' + (wa ? '<a class="btn" target="_blank" rel="noopener" href="' + esc(wa) + '">Send link on WhatsApp</a>' : '') +
        '<a class="btn" target="_blank" rel="noopener" href="' + esc(d.pay_url) + '">Open on this device</a></div>' +
        paySwitch('rzp-card', d.sale.id) +
        '<div class="modal-foot"><button class="btn danger block" data-act="z-cancel" data-id="' + d.sale.id + '">Cancel payment</button></div>');
      setModalBody(qrBody);
      zPaid = onPaid;
      zResume = function () { setModalBody(qrBody); };
    }).catch(function (e) {
      setModalBody('<div class="err" style="margin-bottom:12px">' + esc(e.offline ? 'No internet — the Razorpay QR needs a connection. Use Cash or UPI to the store.' : e.message) + '</div>' +
        '<div class="modal-foot"><button class="btn" data-act="modal-close">Close</button></div>');
    });
  }

  // ---------------------------------------------------------------- RECEIPT
  var METHOD = { cash: 'Cash', upi: 'UPI', card: 'Card', razorpay: 'Razorpay' };
  function paperHtml(s, qt) {
    var st = S.settings;
    return '<div class="paper">' +
      '<div class="p-brand">' + esc(st.store_name) + '</div>' +
      (st.store_tagline ? '<div class="p-tag">' + esc(st.store_tagline) + '</div>' : '') +
      '<div class="p-small">' + [multiStore() && s.store_name ? s.store_name : '', s.store_address || st.store_address, s.store_phone || st.store_phone, st.store_gstin ? 'GSTIN ' + st.store_gstin : ''].filter(Boolean).map(esc).join('<br>') + '</div>' +
      '<div class="p-title">' + (qt ? 'QUOTATION' : st.store_gstin ? 'TAX INVOICE' : 'RECEIPT') + '</div>' +
      '<div class="p-meta"><div><span>' + (qt ? 'Quotation' : 'Receipt') + '</span><b>' + esc(s.receipt_no) + '</b></div>' +
      '<div><span>Date</span><span>' + niceDate(s.created_at) + '</span></div>' +
      '<div><span>' + (qt ? 'Sales executive' : 'Served by') + '</span><span>' + esc(s.staff_name) + '</span></div>' +
      (s.customer_name || s.customer_phone ? '<div><span>Customer</span><span>' + esc((s.customer_name || '') + ' ' + (s.customer_phone || '')) + '</span></div>' : '') +
      '</div><hr>' +
      s.items.map(function (it) {
        return '<div class="p-line"><div><b>' + esc(it.name) + '</b>' + (it.variant ? '<div class="s">' + esc(it.variant) + '</div>' : '') +
          '<div class="s">' + it.qty + ' x ' + money(it.price) + '</div></div><div class="num">' + money(it.line_total) + '</div></div>';
      }).join('') + '<hr>' +
      '<div class="p-tot"><span>Subtotal</span><span class="num">' + money(s.subtotal) + '</span></div>' +
      (s.discount - (s.coupon_disc || 0) > 0 ? '<div class="p-tot"><span>Discount</span><span class="num">-' + money(s.discount - (s.coupon_disc || 0)) + '</span></div>' : '') +
      (s.coupon ? '<div class="p-tot"><span>Coupon ' + esc(s.coupon) + '</span><span class="num">' + (s.coupon_disc ? '-' + money(s.coupon_disc) : 'FREE') + '</span></div>' : '') +
      (s.vat > 0 ? '<div class="p-tot"><span>GST ' + st.vat_rate + '%' + (st.prices_include_vat ? ' (incl.)' : '') + '</span><span class="num">' + money(s.vat) + '</span></div>' +
        '<div class="p-tot"><span>CGST ' + st.vat_rate / 2 + '% / SGST ' + st.vat_rate / 2 + '%</span><span class="num">' + money(s.vat - Math.floor(s.vat / 2)) + ' / ' + money(Math.floor(s.vat / 2)) + '</span></div>' : '') +
      '<div class="p-grand"><span>TOTAL ₹</span><span class="num">' + money(s.total) + '</span></div>' +
      (qt ? '<div class="p-tot"><span>Valid until</span><span>' + esc(niceDate(qt.valid_until + ' 00:00:00').split(',')[0]) + '</span></div>' + (qt.note ? '<div class="p-foot">' + esc(qt.note) + '</div>' : '') :
        '<div class="p-tot"><span>Paid by</span><span>' + esc(METHOD[s.method] || s.method) + (s.payment_ref ? ' (' + esc(s.payment_ref) + ')' : '') + '</span></div>') +
      (s.method === 'cash' && s.cash_given != null ? '<div class="p-tot"><span>Cash given</span><span class="num">' + money(s.cash_given) + '</span></div><div class="p-tot"><span>Change</span><span class="num">' + money(s.change_due) + '</span></div>' : '') +
      (s.customer_tier ? '<div class="p-tier">FOMAXO ' + esc(s.customer_tier) + ' MEMBER</div>' : '') +
      '<div class="p-foot">' + esc(qt ? 'Reply on WhatsApp to confirm your order.' : st.receipt_footer) + '</div>' + receiptQr(s, qt ? 'Scan to open this quotation' : '') + '</div>';
  }
  function receiptQr(s, label) {
    if (!s.receipt_url || typeof qrcode !== 'function') return '';
    try {
      var qr = qrcode(0, 'M'); qr.addData(s.receipt_url); qr.make();
      return '<div class="p-qr">' + qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true }) + '<div>' + esc(label || 'Scan for your digital receipt') + '</div></div>';
    } catch (e) { return ''; }
  }
  var currentReceipt = null;
  function doneScreen(s) {
    currentReceipt = s;
    var change = s.method === 'cash' && s.change_due ? s.change_due : 0;
    openModal('', '<div class="done"><div class="done-tick">✓</div><div class="done-paid">PAID</div>' +
      '<div class="done-amt num">' + inr(s.total) + '</div>' +
      (change ? '<div class="done-change">Give change: <b class="num">' + inr(change) + '</b></div>' : '') +
      (s.queued ? '<p class="small muted">Saved on this phone (no internet). It uploads by itself later.</p>' : '') + '</div>' +
      '<div class="done-actions">' +
      '<button class="pchoice slim" data-act="r-wa"><span class="pi">📲</span><b>Send receipt</b><small>WhatsApp</small></button>' +
      '<button class="pchoice slim" data-act="r-print"><span class="pi">🖨</span><b>Print</b><small>Receipt printer</small></button>' +
      '<button class="pchoice slim" data-act="r-show"><span class="pi">🧾</span><b>Show receipt</b><small>QR, PDF, email</small></button>' +
      '</div>' + feedbackHtml(s) + '<button class="btn gold big block next-btn" data-act="modal-close">Next customer →</button>', { noClose: true });
  }
  function canRepay(s) { return !s.queued && ['pending', 'cancelled', 'failed'].indexOf(s.status) >= 0; }
  function repayOpen(id) {
    openModal('Take payment again', '<p class="small muted" style="margin-top:0">Same items and total. The sale gets its receipt number once the money is received.</p>' +
      '<div class="err m-err hidden"></div>' +
      '<div class="done-actions">' +
      '<button class="pchoice slim" data-act="repay" data-id="' + id + '" data-m="cash"><span class="pi">💵</span><b>Cash</b><small>Received in full</small></button>' +
      '<button class="pchoice slim" data-act="repay" data-id="' + id + '" data-m="upi"><span class="pi">📱</span><b>UPI · Paytm</b><small>Money arrived in Paytm</small></button>' +
      (S.settings.razorpay ? '<button class="pchoice slim" data-act="repay" data-id="' + id + '" data-m="rzp-card"><span class="pi">💳</span><b>Card · Razorpay</b><small>New QR code</small></button>' : '') +
      '</div><div class="modal-foot"><button class="btn" data-act="modal-close">Close</button></div>');
  }
  function repaid(sale) {
    refreshProducts();
    if (S.view === 'sales') renderSales();
    doneScreen(sale);
  }
  function showReceipt(s, fresh) {
    currentReceipt = s;
    var statusNote = '';
    if (s.queued) statusNote = '<div class="note" style="margin-bottom:12px">Saved on this device (offline). It uploads automatically when internet is back. The WhatsApp link works after upload.</div>';
    else if (s.status === 'void') statusNote = '<div class="err" style="margin-bottom:12px">This sale was voided. ' + esc(s.note || '') + '</div>';
    else if (s.status !== 'paid') statusNote = '<div class="err" style="margin-bottom:12px">' + (s.status === 'pending' ? 'Waiting for payment' : 'Payment ' + esc(s.status)) + ' — not paid, so no receipt number yet. It gets the next number once paid.' +
      (s.status === 'cancelled' && /^CANCELLED: /.test(s.note || '') ? '<br><b>Reason:</b> ' + esc(s.note.slice(11)) : '') + '</div>';
    var paid = s.status === 'paid';
    var styled = !s.queued && s.receipt_token && S.online;
    var src = styled ? 'receipt.php?t=' + encodeURIComponent(s.receipt_token) + '&embed=1&theme=' + (isDark() ? 'dark' : 'light') : '';
    openModal(fresh ? 'Sale complete' : 'Receipt ' + s.receipt_no, statusNote +
      (styled ? '<div class="rframe-wrap"><iframe class="rframe" id="rframe" src="' + esc(src) + '" title="Receipt"></iframe></div>' : paperHtml(s)) +
      '<div class="err m-err hidden" style="margin-top:12px"></div>' +
      '<div class="receipt-actions">' +
      (paid ? (styled ? '<button class="btn" data-act="r-pdf">Download PDF</button>' : '') + '<button class="btn" data-act="r-print">Print (receipt printer)</button>' +
        '<button class="btn" data-act="r-wa">WhatsApp</button><button class="btn" data-act="r-copy">Copy link</button>' +
        '<button class="btn" data-act="r-email">Email</button>' : '') +
      (!fresh && paid && isManager() && !s.queued ? '<button class="btn danger" data-act="r-void">Void sale</button>' : '') +
      (canRepay(s) ? '<button class="btn gold big wide" data-act="repay-open" data-id="' + s.id + '">Take payment again</button>' : '') +
      (!s.queued && s.status === 'pending' ? '<button class="btn danger wide" data-act="s-cancel" data-id="' + s.id + '">Cancel this sale</button>' : '') +
      (!s.queued && isManager() && (s.status === 'cancelled' || s.status === 'failed') ? '<button class="btn danger wide" data-act="s-delete" data-id="' + s.id + '">Delete order</button>' : '') +
      (fresh ? '<button class="btn gold big wide" data-act="modal-close">New sale</button>' : '') +
      '</div>', { wide: true });
    var fr = $('#rframe');
    if (fr) {
      var fit = function () { try { var d = fr.contentDocument; if (d && d.documentElement) fr.style.height = (d.documentElement.scrollHeight + 4) + 'px'; } catch (e) { /* ignore */ } };
      fr.addEventListener('load', function () { fit(); setTimeout(fit, 400); setTimeout(fit, 1200); });
    }
  }
  function receiptText(s) {
    return 'Thank you for shopping at ' + S.settings.store_name + '!\nReceipt ' + s.receipt_no + ' · ' + inr(s.total) + '\n' + s.receipt_url;
  }

  // ---------------------------------------------------------------- STOCK
  function renderStock() {
    var mgr = isManager();
    var showAll = mgr && multiStore();
    if (!showAll) S.stockScope = 'store';
    $('#view').innerHTML = '<div class="page"><div class="page-head"><h1>Stock</h1>' +
      (multiStore() ? '<span class="muted">' + (S.stockScope === 'all' ? 'All stores' : esc(curStore().name)) + '</span>' : '') + '<div class="spacer"></div>' +
      (showAll ? '<div class="seg"><button data-act="scope" data-s="store" class="' + (S.stockScope === 'store' ? 'active' : '') + '">' + esc(curStore().name) + '</button><button data-act="scope" data-s="all" class="' + (S.stockScope === 'all' ? 'active' : '') + '">All stores</button></div>' : '') +
      (mgr ? '<button class="btn" data-act="web-sync" title="Products and prices update from fomaxo.in automatically every 10 minutes">Sync<span class="hide-xs"> with website</span></button><button class="btn" data-act="bulk-open">Count all</button><button class="btn gold" data-act="p-new">+ Add product</button>' : '') + '</div>' +
      '<div class="kpis" id="stock-kpis"></div>' +
      '<div class="catalog-tools" style="position:static;margin:0 0 12px;padding:0"><label class="search">' + ICON.search +
      '<input class="input" id="sq" type="search" placeholder="Search stock" value="' + esc(S.stockSearch) + '"></label>' +
      '<div class="chips" id="stock-chips"></div></div>' +
      '<div class="table-wrap" id="stock-table"></div>' +
      (!S.online ? '<p class="small muted">Offline — showing the last saved stock list.</p>' : '') + '</div>';
    $('#sq').addEventListener('input', function (e) { S.stockSearch = e.target.value; renderStockBody(); });
    renderStockBody();
  }
  function totalStock(p) { var t = 0, m = p.stocks || {}; for (var k in m) t += m[k]; return t; }
  function scoped(p) {
    if (S.stockScope !== 'all') return p;
    var c = {}; for (var k in p) c[k] = p[k]; c.stock = totalStock(p); return c;
  }
  function renderStockBody() {
    var all = S.products.map(scoped), allMode = S.stockScope === 'all';
    var counts = { all: 0, low: 0, out: 0, off: 0 }, value = 0;
    all.forEach(function (p) {
      var s = stockState(p);
      if (s === 'off') counts.off++; else { counts.all++; if (s === 'low') counts.low++; if (s === 'out') counts.out++; value += Math.max(0, p.stock) * p.price; }
    });
    $('#stock-kpis').innerHTML =
      '<button class="kpi" data-act="sf" data-f="all"><div class="k-label">Products on sale</div><div class="k-val">' + counts.all + '</div></button>' +
      '<button class="kpi low" data-act="sf" data-f="low"><div class="k-label"><span class="badge low plain">Running low</span></div><div class="k-val">' + counts.low + '</div></button>' +
      '<button class="kpi out" data-act="sf" data-f="out"><div class="k-label"><span class="badge out plain">Out of stock</span></div><div class="k-val">' + counts.out + '</div></button>' +
      (isManager() ? '<div class="kpi gold"><div class="k-label">Stock value (shelf price)</div><div class="k-val num">' + inr(value) + '</div></div>' : '');
    var filters = [['all', 'All'], ['low', 'Running low'], ['out', 'Out of stock'], ['off', 'Switched off']];
    $('#stock-chips').innerHTML = filters.map(function (f) {
      return '<button class="chip' + (S.stockFilter === f[0] ? ' active' : '') + '" data-act="sf" data-f="' + f[0] + '">' + f[1] + (f[0] !== 'all' && counts[f[0]] ? ' · ' + counts[f[0]] : '') + '</button>';
    }).join('');
    var q = S.stockSearch.trim().toLowerCase(), rank = { out: 0, low: 1, ok: 2, off: 3 };
    var list = all.filter(function (p) {
      var s = stockState(p);
      if (S.stockFilter === 'all' && s === 'off') return false;
      if (S.stockFilter !== 'all' && s !== S.stockFilter) return false;
      return !q || (p.name + ' ' + p.variant + ' ' + p.sku + ' ' + p.category).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return rank[stockState(a)] - rank[stockState(b)] || (a.name + a.variant).localeCompare(b.name + b.variant); });
    var mgr = isManager(), stores = activeStores(), canMove = mgr && stores.length > 1;
    var cell = function (p, n) {
      var st = !p.active ? 'off' : n <= 0 ? 'out' : n <= p.low_at ? 'low' : 'ok';
      return '<span class="stock-cell ' + st + ' num">' + n + '</span>';
    };
    var head = allMode ?
      '<tr><th>Product</th>' + stores.map(function (x) { return '<th class="r">' + esc(x.name) + '</th>'; }).join('') + '<th class="r">Total</th><th class="r"></th></tr>' :
      '<tr><th>Product</th><th class="hide-sm">Category</th><th class="r hide-sm">Exclusive price</th><th>Stock</th><th class="r"></th></tr>';
    var rows = list.map(function (p) {
      var name = '<td><div class="p-name">' + esc(p.name) + '</div><div class="small muted">' + esc([p.variant, p.sku].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="small show-sm price-line">' + wasHtml(p) + '<span class="num">' + money(p.price) + '</span></div></td>';
      var acts = '<td class="act-cell"><div class="actions">' + (mgr && !allMode ? '<button class="btn sm gold" data-act="p-adjust" data-id="' + p.id + '">Adjust</button>' : '') +
        (canMove ? '<button class="btn sm" data-act="p-move" data-id="' + p.id + '">Move</button>' : '') +
        (mgr ? '<button class="btn sm" data-act="p-edit" data-id="' + p.id + '">Edit</button>' : '') +
        '<button class="btn sm ghost" data-act="p-history" data-id="' + p.id + '">History</button></div></td>';
      if (allMode) {
        return '<tr>' + name + stores.map(function (x) { return '<td class="r">' + cell(p, (p.stocks || {})[x.id] || 0) + '</td>'; }).join('') +
          '<td class="r"><div class="stock-num num">' + p.stock + '</div>' + stockBadge(p) + '</td>' + acts + '</tr>';
      }
      return '<tr>' + name + '<td class="hide-sm muted">' + esc(p.category) + '</td><td class="r hide-sm"><div class="num">' + money(p.price) + '</div>' + (p.compare_at > p.price ? '<div class="small">' + wasHtml(p) + '</div>' : '') + (p.from_site ? '<div class="small muted">' + (p.price_lock ? 'Store price' : 'From fomaxo.in') + '</div>' : '') + '</td>' +
        '<td><div class="stock-num num">' + p.stock + '</div>' + stockBadge(p) + '</td>' + acts + '</tr>';
    }).join('');
    var cols = allMode ? stores.length + 3 : 5;
    $('#stock-table').innerHTML = '<table class="tbl ' + (allMode ? 'tbl-all' : 'tbl-stock') + '"><thead>' + head + '</thead><tbody id="stock-body">' + (rows ||
      '<tr><td colspan="' + cols + '"><div class="empty">' + (all.length ? 'Nothing here.' : 'No products yet.' + (mgr ? ' Press <b>+ Add product</b>.' : '')) + '</div></td></tr>') + '</tbody></table>';
    updateNavCounts();
  }
  function bulkModal() {
    var list = S.products.filter(function (p) { return p.active; }).sort(function (a, b) { return (a.name + a.variant).localeCompare(b.name + b.variant); });
    openModal('Count all' + (multiStore() ? ' · ' + curStore().name : ''), '<div class="err m-err hidden"></div>' +
      '<div class="seg" style="margin-bottom:10px"><button data-act="bulk-mode" data-m="set" class="active">Set exact count</button><button data-act="bulk-mode" data-m="add">Add delivery</button></div>' +
      '<p class="small muted" id="bulk-help" style="margin:0 0 10px">Type the number on the shelf for each product. Empty boxes are left as they are.</p>' +
      '<div class="row" style="margin-bottom:12px"><span class="small">Fill every box with</span><input class="input" id="bulk-all" type="number" inputmode="numeric" min="0" value="5" style="width:80px"><button class="btn sm gold" data-act="bulk-fill">Fill all</button><button class="btn sm ghost" data-act="bulk-clear">Clear</button></div>' +
      '<div class="bulk-list">' + list.map(function (p) {
        return '<label class="bulk-row"><span class="grow"><b>' + esc(p.name) + '</b> <span class="muted">' + esc(p.variant) + '</span><br><span class="small muted">Now: <span class="num">' + p.stock + '</span></span></span>' +
          '<input class="input bulk-in" type="number" inputmode="numeric" min="0" data-id="' + p.id + '" data-now="' + p.stock + '" placeholder="–"></label>';
      }).join('') + '</div>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold" data-act="bulk-save">Save all</button></div>', { wide: true, sticky: true });
    $('.modal').setAttribute('data-mode', 'set');
  }
  function transferModal(p) {
    var stores = activeStores(), from = curStoreId(), to = (stores.filter(function (x) { return x.id !== from; })[0] || {}).id;
    var opts = function (sel) { return stores.map(function (x) { return '<option value="' + x.id + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.name) + ' (' + ((p.stocks || {})[x.id] || 0) + ')</option>'; }).join(''); };
    openModal('Move stock', '<div class="err m-err hidden"></div>' +
      '<p style="margin-top:0"><b>' + esc(pName(p)) + '</b></p>' +
      '<div class="grid2"><label class="field"><span>From</span><select class="input" id="t-from">' + opts(from) + '</select></label>' +
      '<label class="field"><span>To</span><select class="input" id="t-to">' + opts(to) + '</select></label></div>' +
      '<label class="field"><span>How many?</span><input class="input" id="t-qty" type="number" inputmode="numeric" min="1" autofocus></label>' +
      '<label class="field"><span>Note (optional)</span><input class="input" id="t-note" placeholder="e.g. sent with driver"></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold" data-act="t-save" data-id="' + p.id + '">Move stock</button></div>');
  }
  function productModal(p) {
    var isNew = !p; p = p || { name: '', variant: '', sku: '', category: '', price: 0, low_at: S.settings.default_low_stock, active: 1 };
    var cats = categories().slice(1);
    openModal(isNew ? 'Add product' : 'Edit product', '<div class="err m-err hidden"></div><form id="p-form">' +
      '<label class="field"><span>Product name</span><input class="input" name="name" required value="' + esc(p.name) + '" autofocus></label>' +
      '<div class="grid2"><label class="field"><span>Size / variant</span><input class="input" name="variant" placeholder="e.g. 100ml" value="' + esc(p.variant) + '"></label>' +
      '<label class="field"><span>Category</span><input class="input" name="category" list="cat-list" placeholder="e.g. Fragrance" value="' + esc(p.category) + '"><datalist id="cat-list">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label></div>' +
      (p.from_site ? '<label class="check"><input type="checkbox" name="follow" ' + (p.price_lock ? '' : 'checked') + '> Use fomaxo.in prices (update automatically)</label>' : '') +
      '<div class="grid2"><label class="field"><span>Exclusive price ₹ (customer pays)' + (S.settings.prices_include_vat ? ', incl. GST' : '') + '</span><input class="input" name="price" type="number" inputmode="decimal" step="0.01" min="0" required value="' + (p.price ? (p.price / 100).toFixed(2) : '') + '"></label>' +
      '<label class="field"><span>Original price ₹ (crossed out on receipt)</span><input class="input" name="compare_at" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Optional" value="' + (p.compare_at ? (p.compare_at / 100).toFixed(2) : '') + '"></label></div>' +
      '<p class="small muted price-note hidden" style="margin:-4px 0 12px">These prices come from fomaxo.in. Untick above to set your own store prices.</p>' +
      '<div class="grid2"><label class="field"><span>Fragrance family (on receipt)</span><input class="input" name="family" placeholder="e.g. Eau de Parfum · Unisex" value="' + esc(p.family || '') + '"></label>' +
      '<label class="field"><span>Warn "running low" at</span><input class="input" name="low_at" type="number" min="0" value="' + p.low_at + '"></label></div>' +
      '<div class="grid2"><label class="field"><span>SKU / barcode (optional)</span><input class="input" name="sku" value="' + esc(p.sku) + '"></label>' +
      (isNew ? '<label class="field"><span>Opening stock' + (multiStore() ? ' at ' + esc(curStore().name) : '') + '</span><input class="input" name="stock" type="number" value="0"></label>' : '<div></div>') + '</div>' +
      '<label class="check"><input type="checkbox" name="active" ' + (p.active ? 'checked' : '') + '> On sale (shows on the Sell screen)</label>' +
      '<div class="modal-foot"><button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold" type="submit">Save</button></div></form>');
    var syncLock = function () {
      var f = $('#p-form'), follow = f.follow && f.follow.checked;
      f.price.readOnly = !!follow; f.compare_at.readOnly = !!follow;
      $('.price-note', f).classList.toggle('hidden', !follow);
    };
    if ($('#p-form').follow) $('#p-form').follow.addEventListener('change', syncLock);
    syncLock();
    $('#p-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, b = $('[type=submit]', f);
      b.disabled = true;
      api('product_save', { body: { id: isNew ? 0 : p.id, name: f.name.value, variant: f.variant.value, category: f.category.value, price: f.price.value, compare_at: f.compare_at.value, family: f.family.value, price_lock: f.follow ? (f.follow.checked ? 0 : 1) : 0, low_at: f.low_at.value, sku: f.sku.value, stock: f.stock ? f.stock.value : 0, store_id: curStoreId(), active: f.active.checked ? 1 : 0 } })
        .then(function () { closeModal(); toast('Saved.'); refreshProducts(); })
        .catch(function (er) { b.disabled = false; modalErr(er.offline ? 'Needs internet to save.' : er.message); });
    });
  }
  var REASONS = [
    ['restock', 'Received new stock', 1], ['count', 'Stock count — set exact number', 0], ['damaged', 'Damaged / broken', -1],
    ['tester', 'Opened as tester', -1], ['return', 'Customer return (back on shelf)', 1], ['other', 'Other correction (+ or −)', 2]
  ];
  var REASON_LABEL = { transfer: 'Moved between stores', sale: 'Sold', opening: 'Opening stock', restock: 'Received stock', count: 'Stock count', damaged: 'Damaged', tester: 'Tester', 'return': 'Customer return', other: 'Correction', void: 'Sale voided' };
  function adjustModal(p) {
    openModal('Adjust stock', '<div class="err m-err hidden"></div>' +
      '<p style="margin-top:0"><b>' + esc(pName(p)) + '</b><br><span class="muted">' + (multiStore() ? 'At ' + esc(curStore().name) + ': ' : 'Now in stock: ') + '<b class="num">' + p.stock + '</b></span></p>' +
      '<label class="field"><span>What happened?</span><select class="input" id="a-reason">' + REASONS.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span id="a-label">How many?</span><input class="input" id="a-num" type="number" inputmode="numeric" autofocus></label>' +
      '<div class="note" id="a-preview">New stock: ' + p.stock + '</div>' +
      '<label class="field" style="margin-top:12px"><span>Note (optional)</span><input class="input" id="a-note" placeholder="e.g. supplier invoice no."></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold" data-act="a-save" data-id="' + p.id + '">Save</button></div>');
    var upd = function () {
      var r = $('#a-reason').value, n = parseInt($('#a-num').value, 10) || 0, sign = REASONS.filter(function (x) { return x[0] === r; })[0][2];
      $('#a-label').textContent = r === 'count' ? 'Number counted on the shelf' : r === 'other' ? 'Change (use − to remove)' : 'How many?';
      var next = r === 'count' ? n : sign === 2 ? p.stock + n : p.stock + sign * Math.abs(n);
      $('#a-preview').textContent = 'New stock: ' + next;
    };
    $('#a-reason').addEventListener('change', upd); $('#a-num').addEventListener('input', upd);
  }
  function historyModal(p) {
    openModal('History · ' + pName(p), '<div class="status-line"><span class="spinner"></span> Loading…</div>', { wide: true });
    api('stock_moves', { query: '&product_id=' + p.id }).then(function (d) {
      setModalBody(d.moves.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>What</th><th class="r">Change</th><th class="r">After</th>' + (multiStore() ? '<th class="hide-sm">Store</th>' : '') + '<th class="hide-sm">By</th></tr></thead><tbody>' +
        d.moves.map(function (m) {
          var ch = parseInt(m.qty_change, 10);
          return '<tr><td class="small">' + niceDate(m.created_at) + '</td><td>' + esc(REASON_LABEL[m.reason] || m.reason) + (m.receipt_no ? ' <span class="small muted">' + esc(m.receipt_no) + '</span>' : '') + (m.note ? '<div class="small muted">' + esc(m.note) + '</div>' : '') + '</td>' +
            '<td class="r num" style="color:' + (ch < 0 ? 'var(--out)' : 'var(--ok)') + '">' + (ch > 0 ? '+' : '') + ch + '</td><td class="r num">' + esc(m.stock_after) + '</td>' + (multiStore() ? '<td class="hide-sm small">' + esc(m.store_name || '') + '</td>' : '') + '<td class="hide-sm small">' + esc(m.staff) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">No stock changes yet.</div>');
    }).catch(function (e) { setModalBody('<div class="err">' + esc(e.offline ? 'History needs internet.' : e.message) + '</div>'); });
  }

  // ---------------------------------------------------------------- SALES
  function renderSales() {
    var q = S.queue;
    var html = '<div class="page"><div class="page-head"><h1>Sales</h1><div class="spacer"></div>' +
      (isManager() ? storeSelect('sst', S.salesStore, true) : '') +
      '<input class="input" id="sd" type="date" style="width:auto" value="' + S.salesDate + '" max="' + ymd() + '"></div>';
    if (q.length) {
      html += '<div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">Waiting to upload (' + q.length + ')</h3><button class="btn sm gold" data-act="sync-now"' + (S.online ? '' : ' disabled') + '>Upload now</button></div>' +
        '<p class="small muted" style="margin:0 0 6px">Made while offline. Stock and reports update once uploaded.</p>' +
        q.map(function (it, i) {
          return '<div class="list-row"><button class="link-btn" style="color:var(--text);text-decoration:none;text-align:left" data-act="q-view" data-i="' + i + '"><b>' + esc(it.local.receipt_no) + '</b> · ' + niceTime(it.local.created_at) + ' · ' + esc(METHOD[it.local.method]) +
            (it.error ? '<div class="small" style="color:var(--out)">Not accepted: ' + esc(it.error) + '</div>' : '') + '</button>' +
            '<div class="row"><span class="num">' + money(it.local.total) + '</span>' + (it.error ? '<button class="btn sm" data-act="q-retry" data-i="' + i + '">Retry</button><button class="btn sm danger" data-act="q-drop" data-i="' + i + '">Discard</button>' : '') + '</div></div>';
        }).join('') + '</div>';
    }
    html += '<div id="sales-list"><div class="status-line"><span class="spinner"></span> Loading…</div></div></div>';
    $('#view').innerHTML = html;
    $('#sd').addEventListener('change', function (e) { S.salesDate = e.target.value || ymd(); loadSales(); });
    if ($('#sst')) $('#sst').addEventListener('change', function (e) { S.salesStore = e.target.value; loadSales(); });
    loadSales();
  }
  var STATUS_BADGE = { paid: '<span class="badge ok">Paid</span>', pending: '<span class="badge low">Waiting</span>', cancelled: '<span class="badge off">Cancelled</span>', failed: '<span class="badge out">Failed</span>', void: '<span class="badge out">Voided</span>' };
  function loadSales() {
    api('sales', { query: '&from=' + S.salesDate + '&to=' + S.salesDate + '&store=' + S.salesStore }).then(function (d) {
      var el = $('#sales-list'); if (!el) return;
      var paid = d.sales.filter(function (s) { return s.status === 'paid'; }), total = 0;
      paid.forEach(function (s) { total += s.total; });
      el.innerHTML = '<div class="kpis"><div class="kpi gold"><div class="k-label">' + (isManager() ? 'Store total' : 'Your sales') + '</div><div class="k-val num">' + inr(total) + '</div></div>' +
        '<div class="kpi"><div class="k-label">Paid sales</div><div class="k-val">' + paid.length + '</div></div></div>' +
        (d.sales.length ? '<div class="table-wrap"><table class="tbl tbl-sales"><thead><tr><th>Time</th><th>Receipt</th>' + (isManager() ? '<th class="hide-sm">Staff</th>' : '') + '<th class="hide-sm">Paid by</th><th class="r">Total</th><th class="r">Status</th></tr></thead><tbody>' +
          d.sales.map(function (s) {
            return '<tr class="click" data-act="s-open" data-id="' + s.id + '"><td class="num">' + niceTime(s.created_at) + '</td><td><b>' + esc(s.receipt_no) + '</b><div class="small muted">' + s.items + ' item' + (s.items === 1 ? '' : 's') + (s.customer_name ? ' · ' + esc(s.customer_name) : '') + (s.exec_name ? ' · 🧑‍💼 ' + esc(s.exec_name) : '') + (s.deals ? ' · own price' : '') + (s.offline ? ' · offline' : '') + (multiStore() && s.store_name ? ' · ' + esc(s.store_name) : '') + (s.status === 'cancelled' && /^CANCELLED: /.test(s.note || '') ? '<div>' + esc(s.note.slice(11)) + '</div>' : '') + '</div></td>' +
              (isManager() ? '<td class="hide-sm">' + esc(s.staff_name) + '</td>' : '') + '<td class="hide-sm">' + esc(METHOD[s.method] || s.method) + '</td><td class="r num">' + money(s.total) + '</td><td class="r">' + (STATUS_BADGE[s.status] || esc(s.status)) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">No sales on this day</div></div>');
    }).catch(function (e) {
      var el = $('#sales-list'); if (el) el.innerHTML = '<div class="empty">' + esc(e.offline ? 'Sales history needs internet. Sales made offline are listed above.' : e.message) + '</div>';
    });
  }
  function voidModal(s) {
    openModal('Void ' + s.receipt_no, '<div class="err m-err hidden"></div>' +
      '<p class="muted" style="margin-top:0">Use this for a mistake or a full refund. Total ' + inr(s.total) + ' paid by ' + esc(METHOD[s.method]) + '.' +
      (s.method === 'razorpay' ? ' <b>Refund the customer in the Razorpay Dashboard as well</b> — voiding here only fixes the records.' : s.method === 'upi' ? ' <b>Send the money back from the store\u2019s UPI app as well</b> — voiding here only fixes the records.' : '') + '</p>' +
      '<label class="field"><span>Reason</span><input class="input" id="v-reason" autofocus placeholder="e.g. customer returned item"></label>' +
      '<label class="check"><input type="checkbox" id="v-restock" checked> Put the items back into stock</label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep sale</button><button class="btn danger" data-act="v-save" data-id="' + s.id + '">Void sale</button></div>');
  }

  // ---------------------------------------------------------------- REPORTS
  function renderReports() {
    var r = S.report;
    $('#view').innerHTML = '<div class="page"><div class="page-head"><h1>Reports</h1><div class="spacer"></div>' +
      '<div class="seg" style="min-width:300px">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', 'This month']].map(function (p) {
        return '<button data-act="r-preset" data-p="' + p[0] + '" class="' + (r.preset === p[0] ? 'active' : '') + '">' + p[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="row date-range"><input class="input" type="date" id="rf" value="' + r.from + '"><span class="muted">to</span><input class="input" type="date" id="rt" value="' + r.to + '"></div>' + storeSelect('rstore', S.reportStore, true) + '</div>' +
      '<div id="report-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div></div>';
    var onDate = function () { S.report = { preset: 'custom', from: $('#rf').value, to: $('#rt').value }; loadReport(); $$('[data-act=r-preset]').forEach(function (b) { b.classList.remove('active'); }); };
    $('#rf').addEventListener('change', onDate); $('#rt').addEventListener('change', onDate);
    if ($('#rstore')) $('#rstore').addEventListener('change', function (e) { S.reportStore = e.target.value; loadReport(); });
    loadReport();
  }
  function bars(rows, label, val, fmt) {
    var max = 0; rows.forEach(function (r) { max = Math.max(max, val(r)); });
    return rows.map(function (r) {
      return '<div class="bar-row"><span>' + esc(label(r)) + '</span><div class="bar"><i style="width:' + (max ? Math.max(2, val(r) / max * 100) : 0) + '%"></i></div><span class="num">' + fmt(r) + '</span></div>';
    }).join('');
  }
  function loadReport() {
    var r = S.report;
    api('report', { query: '&from=' + r.from + '&to=' + r.to + '&store=' + (multiStore() ? S.reportStore : 'all') }).then(function (d) {
      var el = $('#report-body'); if (!el) return;
      var s = d.summary, avg = s.sales ? Math.round(s.total / s.sales) : 0;
      var lowList = S.products.filter(function (p) { var st = stockState(p); return st === 'low' || st === 'out'; });
      el.innerHTML = '<div class="kpis">' +
        '<div class="kpi gold"><div class="k-label">Sales total</div><div class="k-val num">' + inr(s.total) + '</div></div>' +
        '<div class="kpi"><div class="k-label">Number of sales</div><div class="k-val">' + s.sales + '</div></div>' +
        '<div class="kpi"><div class="k-label">Average sale</div><div class="k-val num">' + inr(avg) + '</div></div>' +
        (S.settings.vat_rate > 0 || s.vat > 0 ? '<div class="kpi"><div class="k-label">GST collected</div><div class="k-val num">' + inr(s.vat) + '</div></div>' : '') +
        '<div class="kpi"><div class="k-label">Discounts given</div><div class="k-val num">' + inr(s.discount) + '</div></div></div>' +
        '<div class="cards2">' +
        (multiStore() && d.by_store.length > 1 ? '<div class="card"><h3>Sales by store</h3>' + bars(d.by_store, function (x) { return x.name; }, function (x) { return x.total; }, function (x) { return money(x.total) + ' <span class="muted small">(' + x.sales + ')</span>'; }) + '</div>' : '') +
        '<div class="card"><h3>How customers paid</h3>' + (d.by_method.length ? bars(d.by_method, function (x) { return METHOD[x.method] || x.method; }, function (x) { return x.total; }, function (x) { return money(x.total) + ' <span class="muted small">(' + x.sales + ')</span>'; }) : '<p class="muted">No sales.</p>') + '</div>' +
        '<div class="card"><h3>Sales by staff</h3>' + (d.by_staff.length ? bars(d.by_staff, function (x) { return x.name; }, function (x) { return x.total; }, function (x) { return money(x.total) + ' <span class="muted small">(' + x.sales + ')</span>'; }) : '<p class="muted">No sales.</p>') + '</div>' +
        '<div class="card"><h3>Best sellers</h3>' + (d.top.length ? d.top.map(function (x, i) { return '<div class="list-row"><span>' + (i + 1) + '. ' + esc(x.name + (x.variant ? ' · ' + x.variant : '')) + '</span><span class="num">' + x.qty + ' sold · ' + money(x.total) + '</span></div>'; }).join('') : '<p class="muted">No sales.</p>') + '</div>' +
        (d.by_day.length > 1 ? '<div class="card"><h3>By day</h3>' + bars(d.by_day, function (x) { return x.day.slice(5); }, function (x) { return x.total; }, function (x) { return money(x.total); }) + '</div>' : '') +
        '<div class="card"><h3>Needs reordering</h3>' + (lowList.length ? lowList.map(function (p) { return '<div class="list-row"><span>' + esc(pName(p)) + '</span>' + stockBadge(p) + '</div>'; }).join('') : '<p class="muted">Everything is well stocked.</p>') + '</div>' +
        '</div>';
    }).catch(function (e) { var el = $('#report-body'); if (el) el.innerHTML = '<div class="empty">' + esc(e.offline ? 'Reports need internet.' : e.message) + '</div>'; });
  }
  function presetRange(p) {
    var d = new Date(), t = ymd(d);
    if (p === 'today') return { from: t, to: t };
    if (p === 'yesterday') { d.setDate(d.getDate() - 1); return { from: ymd(d), to: ymd(d) }; }
    if (p === 'week') { var w = new Date(); w.setDate(w.getDate() - 6); return { from: ymd(w), to: t }; }
    return { from: t.slice(0, 8) + '01', to: t };
  }

  // ---------------------------------------------------------------- TEAM (owner / manager)
  var ACT = {
    login: ['Logged in', 'plain'], logout: ['Logged out', 'plain'], sale: ['Sale', 'ok'], razorpay: ['Razorpay QR', 'plain'],
    cancel: ['Cancelled payment', 'low'], void: ['Voided sale', 'out'], stock: ['Stock change', 'low'], transfer: ['Moved stock', 'low'],
    product: ['Product edit', 'plain'], coupon: ['Coupon', 'plain'], settings: ['Settings', 'low'], staff: ['Staff change', 'plain'], store: ['Store change', 'plain'], password: ['Password', 'plain']
  };
  function storeSelect(id, val, withAll) {
    if (!multiStore()) return '';
    return '<select class="input" id="' + id + '" style="width:auto">' + (withAll ? '<option value="all">All stores</option>' : '') +
      S.stores.map(function (x) { return '<option value="' + x.id + '"' + (String(val) === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + (x.active ? '' : ' (closed)') + '</option>'; }).join('') + '</select>';
  }
  function ago(ts) {
    if (!ts) return 'never';
    var d = (Date.now() - new Date(String(ts).replace(' ', 'T')).getTime()) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + ' min ago';
    if (d < 86400) return Math.floor(d / 3600) + ' h ago';
    return niceDate(ts);
  }
  function renderStaff() {
    var t = S.team;
    if (!t.from) { var r0 = presetRange(t.preset); t.from = r0.from; t.to = r0.to; }
    var tabs = [['performance', 'Performance'], ['execs', 'Sales executives']].concat((S.execs || []).length ? [['attend', 'Attendance']] : []).concat([['activity', 'Activity'], ['staff', 'Staff logins'], ['stores', 'Stores']]);
    var dated = S.teamTab === 'performance' || S.teamTab === 'activity' || S.teamTab === 'execs';
    $('#view').innerHTML = '<div class="page"><div class="page-head"><h1>Team</h1><div class="spacer"></div>' +
      '<div class="seg team-tabs">' + tabs.map(function (x) { return '<button data-act="team-tab" data-t="' + x[0] + '" class="' + (S.teamTab === x[0] ? 'active' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      (dated ? '<div class="page-head" style="margin-top:-4px"><div class="seg">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', 'This month']].map(function (p) {
        return '<button data-act="t-preset" data-p="' + p[0] + '" class="' + (t.preset === p[0] ? 'active' : '') + '">' + p[1] + '</button>';
      }).join('') + '</div><div class="row date-range"><input class="input" type="date" id="tf" value="' + t.from + '"><span class="muted">to</span><input class="input" type="date" id="tt" value="' + t.to + '"></div>' +
        storeSelect('tstore', S.reportStore, true) + (S.teamTab === 'activity' ? '<select class="input" id="tuser" style="width:auto"><option value="">Everyone</option></select>' : '') + '</div>' : '') +
      '<div id="team-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div></div>';
    if (dated) {
      var onDate = function () { t.preset = 'custom'; t.from = $('#tf').value; t.to = $('#tt').value; $$('[data-act=t-preset]').forEach(function (b) { b.classList.remove('active'); }); loadTeam(); };
      $('#tf').addEventListener('change', onDate); $('#tt').addEventListener('change', onDate);
      if ($('#tstore')) $('#tstore').addEventListener('change', function (e) { S.reportStore = e.target.value; loadTeam(); });
    }
    loadTeam();
  }
  function teamQuery() { var t = S.team; return '&from=' + t.from + '&to=' + t.to + '&store=' + (multiStore() ? S.reportStore : 'all'); }
  function loadTeam() {
    var el = function () { return $('#team-body'); };
    var fail = function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.offline ? 'Needs internet.' : e.message) + '</div>'; };
    if (S.teamTab === 'attend') { loadAttTeam(); return; }
    if (S.teamTab === 'performance') {
      api('team', { query: teamQuery() }).then(function (d) {
        if (!el()) return;
        var team = d.team, best = 0, sum = 0, cnt = 0, online = 0;
        S._team = team; S._teamBest = 0; team.forEach(function (m) { if (!m.removed) S._teamBest = Math.max(S._teamBest, m.total); });
        S._removed = team.filter(function (m) { return m.removed && !m.deleted; }).map(function (m) { var ri = m.removed_info || {}; return { id: m.id, name: m.name, username: ri.u || '', removed_at: ri.at || null }; });
        team.forEach(function (m) { if (!m.removed) best = Math.max(best, m.total); sum += m.total; cnt += m.sales; if (m.online) online++; });
        el().innerHTML = '<div class="kpis">' +
          '<div class="kpi gold"><div class="k-label">Team sales</div><div class="k-val num">' + inr(sum) + '</div></div>' +
          '<div class="kpi"><div class="k-label">Number of sales</div><div class="k-val">' + cnt + '</div></div>' +
          '<div class="kpi"><div class="k-label">Using the app now</div><div class="k-val">' + online + ' <span class="small muted">of ' + team.filter(function (m) { return m.active; }).length + '</span></div></div>' +
          // Staff box: how many can log in, and the removed staff (tap to see them and reactivate).
          '<button class="kpi kpi-btn" data-act="staff-box"><div class="k-label">Staff</div><div class="k-val">' + team.filter(function (m) { return !m.removed && m.active; }).length +
            ' <span class="small muted">active</span>' + (S._removed.length ? ' <span class="small muted">· ' + S._removed.length + ' removed ›</span>' : '') + '</div></button></div>' +
          '<div class="people">' + team.filter(function (m) { return !m.removed; }).map(function (m) {
            return perfCard(m, best);
          }).join('') + '</div><p class="small muted">Tap a person to see everything they did.</p>';
      }).catch(fail);
    } else if (S.teamTab === 'execs') {
      api('exec_team', { query: teamQuery() }).then(function (d) {
        if (!el()) return;
        el().innerHTML = execTeamHtml(d);
      }).catch(fail);
    } else if (S.teamTab === 'activity') {
      var withUsers = S._users ? Promise.resolve() : api('users').then(function (d) { S._users = d.users; });
      withUsers.then(function () {
        var sel = $('#tuser');
        if (sel && sel.options.length < 2) {
          sel.innerHTML = '<option value="">Everyone</option>' + S._users.map(function (u) { return '<option value="' + u.id + '"' + (String(S.team.user) === String(u.id) ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('');
          sel.addEventListener('change', function (e) { S.team.user = e.target.value; loadTeam(); });
        }
        return api('activity', { query: teamQuery() + '&user=' + (S.team.user || '') });
      }).then(function (d) {
        if (!el()) return;
        var last = '';
        el().innerHTML = d.activity.length ? '<div class="card feed">' + d.activity.map(function (a) {
          var day = a.created_at.slice(0, 10), head = '';
          if (day !== last) { last = day; head = '<div class="feed-day">' + esc(niceDate(day + ' 00:00:00').split(',')[0]) + '</div>'; }
          var k = ACT[a.action] || [a.action, 'plain'];
          return head + '<div class="feed-row"><span class="num feed-time">' + niceTime(a.created_at) + '</span>' +
            '<div class="grow"><b>' + esc(a.user_name) + '</b> <span class="badge ' + k[1] + ' plain">' + esc(k[0]) + '</span>' +
            '<div class="small">' + esc(a.detail) + (a.ref ? ' <span class="muted">' + esc(a.ref) + '</span>' : '') + '</div>' +
            (a.store_name && multiStore() ? '<div class="small muted">' + esc(a.store_name) + '</div>' : '') + '</div></div>';
        }).join('') + '</div>' : '<div class="empty"><div class="big">Nothing recorded</div>No activity for these dates.</div>';
      }).catch(fail);
    } else if (S.teamTab === 'staff') {
      api('users').then(function (d) {
        S._users = d.users;
        if (!el()) return;
        el().innerHTML = '<div class="page-head"><p class="muted grow" style="margin:0">Each person gets their own login. Staff sell and see stock. Sales executives also set client prices, get commission and call their clients back. Managers also edit products and stock, void sales and see Reports and Team.</p><button class="btn gold" data-act="u-new">+ Add staff</button></div>' +
          '<div class="table-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Username</th><th>Role</th>' + (multiStore() ? '<th class="hide-sm">Store</th>' : '') + '<th class="r"></th></tr></thead><tbody>' +
          d.users.map(function (u) {
            var st = u.store_id ? storeById(u.store_id) : null;
            return '<tr><td><b>' + esc(u.name) + '</b>' + (u.active ? '' : ' <span class="badge off">Switched off</span>') + '</td><td class="muted">' + esc(u.username.toUpperCase()) + '</td><td>' + (u.role === 'manager' ? '<span class="tier-tag">Manager</span>' : u.role === 'sales' ? '<span class="tier-tag exec">Sales executive</span>' + (u.commission_pct ? ' <span class="small muted">' + u.commission_pct + '%</span>' : '') : 'Staff') + '</td>' +
              (multiStore() ? '<td class="hide-sm">' + (st ? esc(st.name) : '<span class="muted">Any store</span>') + '</td>' : '') +
              '<td class="r"><button class="btn sm" data-act="u-edit" data-id="' + u.id + '">Edit</button></td></tr>';
          }).join('') + '</tbody></table></div>' +
          (d.removed && d.removed.length ? '<h3 class="set-h" style="margin-top:22px">Removed staff</h3>' +
            '<p class="small muted" style="margin:-4px 0 8px">Not shown in Performance and cannot log in. Their past sales stay in Sales and Reports.</p>' +
            '<div class="table-wrap"><table class="tbl"><tbody>' + d.removed.map(function (u) {
              return '<tr><td><b>' + esc(u.name) + '</b> <span class="badge off">Staff removed</span><div class="small muted">' + esc(u.username.toUpperCase()) + (u.removed_at ? ' · removed ' + niceDate(u.removed_at) : '') + '</div></td>' +
                '<td class="r"><button class="btn sm gold" data-act="u-restore" data-id="' + u.id + '">Reactivate</button> <button class="btn sm danger" data-act="u-forever" data-id="' + u.id + '">Remove forever</button></td></tr>';
            }).join('') + '</tbody></table></div>' : '');
        S._removed = d.removed || [];
      }).catch(fail);
    } else {
      api('stores').then(function (d) {
        S.stores = d.stores; LS.set('fx_stores', S.stores); updateStoreBtn();
        if (!el()) return;
        el().innerHTML = '<div class="page-head"><p class="muted grow" style="margin:0">Each store has its own stock, and its address and phone print on its receipts.</p><button class="btn gold" data-act="st-new">+ Add store</button></div>' +
          '<div class="people">' + d.stores.map(function (x) {
            return '<button class="person' + (x.active ? '' : ' off') + '" data-act="st-edit" data-id="' + x.id + '"><b>' + esc(x.name) + '</b> <span class="badge">' + esc(x.code || '') + '</span>' + (x.active ? '' : ' <span class="badge off">Closed</span>') +
              '<div class="small muted" style="margin-top:4px">Receipts: FMXIN-' + esc(x.code || '') + '-10000…</div>' +
              '<div class="small muted" style="margin-top:6px">' + (esc(x.address) || 'No address yet') + '<br>' + (esc(x.phone) || 'No phone yet') + '</div></button>';
          }).join('') + '</div>';
      }).catch(fail);
    }
  }
  function storeModal(x) {
    var isNew = !x; x = x || { name: '', code: '', address: '', phone: '', active: 1 };
    openModal(isNew ? 'Add store' : 'Edit store', '<div class="err m-err hidden"></div><form id="st-form">' +
      '<label class="field"><span>Store name</span><input class="input" name="name" required value="' + esc(x.name) + '" placeholder="e.g. Kannur" autofocus></label>' +
      '<label class="field"><span>Store code (in receipt numbers: FMXIN-<b>CODE</b>-10000)</span><input class="input cap" name="code" maxlength="6" autocapitalize="characters" autocorrect="off" spellcheck="false" value="' + esc(x.code || '') + '" placeholder="e.g. KNR"></label>' +
      '<label class="field"><span>Address (printed on receipts)</span><input class="input" name="address" value="' + esc(x.address) + '"></label>' +
      '<label class="field"><span>Phone (printed on receipts)</span><input class="input" name="phone" value="' + esc(x.phone) + '"></label>' +
      '<label class="check"><input type="checkbox" name="active" ' + (x.active ? 'checked' : '') + '> Open (can sell and hold stock)</label>' +
      '<div class="modal-foot"><button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold" type="submit">Save</button></div></form>' +
      (isNew ? '' : '<h3 class="set-h" style="margin-top:22px">Staff at this store</h3><div id="st-staff"><div class="status-line"><span class="spinner"></span> Loading…</div></div>'));
    if (!isNew) storeStaff(x);
    $('#st-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, b = $('[type=submit]', f); b.disabled = true;
      api('store_save', { body: { id: isNew ? 0 : x.id, name: f.name.value, code: f.code.value, address: f.address.value, phone: f.phone.value, active: f.active.checked ? 1 : 0 } })
        .then(function (d) { S.stores = d.stores; LS.set('fx_stores', S.stores); closeModal(); toast('Store saved.'); updateStoreBtn(); refreshProducts(); loadTeam(); })
        .catch(function (er) { b.disabled = false; modalErr(er.message); });
    });
  }
  // One person's numbers on Team → Performance (also shown for removed staff from the Staff box).
  function perfCard(m, best) {
    var avg = m.sales ? Math.round(m.total / m.sales) : 0, pm = m.methods || {};
    return '<button class="person' + (m.active ? '' : ' off') + '" data-act="t-person" data-id="' + m.id + '">' +
      '<div class="row"><span class="avatar lg">' + esc(initials(m.name)) + '</span><div class="grow"><b>' + esc(m.name) + '</b>' +
      '<div class="small muted">' + roleName(m.role) + (m.store_name ? ' · ' + esc(m.store_name) : multiStore() ? ' · any store' : '') + (m.active ? '' : ' · switched off') + '</div></div>' +
      '<span class="dot-status ' + (m.online ? 'on' : '') + '">' + (m.online ? 'Active now' : esc(ago(m.last_seen))) + '</span></div>' +
      '<div class="p-total num">' + inr(m.total) + '</div><div class="bar" style="margin:6px 0 10px"><i style="width:' + (best ? Math.max(2, m.total / best * 100) : 0) + '%"></i></div>' +
      '<div class="p-stats"><span><b>' + m.sales + '</b> sales</span><span><b class="num">' + money(avg) + '</b> avg</span><span><b>' + m.items + '</b> items</span>' +
      '<span' + (m.discount ? ' class="warn"' : '') + '><b class="num">' + money(m.discount) + '</b> discounts</span>' +
      '<span' + (m.voids ? ' class="bad"' : '') + '><b>' + m.voids + '</b> voided</span></div>' +
      (m.total ? '<div class="small muted" style="margin-top:8px">' + Object.keys(pm).map(function (k) { return (METHOD[k] || k) + ' ' + money(pm[k]); }).join(' · ') + '</div>' : '') +
      (m.last_sale ? '<div class="small muted">Last sale ' + esc(ago(m.last_sale)) + '</div>' : '') + '</button>';
  }
  // Team → Stores → a store: who works there, add someone, or take someone off this store.
  function storeStaff(x) {
    api('users').then(function (d) {
      S._users = d.users;
      var box = $('#st-staff'); if (!box) return;
      var here = d.users.filter(function (u) { return u.store_id === x.id; });
      var others = d.users.filter(function (u) { return u.store_id !== x.id && u.active; });
      box.innerHTML = (here.length ? here.map(function (u) {
        return '<div class="list-row"><div class="grow"><b>' + esc(u.name) + '</b> <span class="small muted">' + esc(u.username.toUpperCase()) + ' · ' + roleName(u.role) + (u.active ? '' : ' · switched off') + '</span></div>' +
          '<button class="btn sm" type="button" data-act="u-edit" data-id="' + u.id + '" data-back="' + x.id + '">Edit</button>' +
          '<button class="btn sm" type="button" data-act="ss-remove" data-id="' + u.id + '" data-store="' + x.id + '">Move / remove</button></div>';
      }).join('') : '<p class="small muted" style="margin:0 0 10px">Nobody is tied to this store yet. Staff set to <b>All stores</b> can still pick it on their device.</p>') +
        (others.length ? '<div class="phone-row" style="margin-top:12px"><select class="input" id="ss-pick"><option value="">Add existing staff to this store…</option>' + others.map(function (u) {
          var at = u.store_id ? storeById(u.store_id) : null;
          return '<option value="' + u.id + '">' + esc(u.name) + ' (' + (at ? 'now at ' + esc(at.name) : 'all stores') + ')</option>';
        }).join('') + '</select><button class="btn gold" type="button" data-act="ss-add" data-store="' + x.id + '">Add</button></div>' : '') +
        '<button class="btn block" type="button" style="margin-top:10px" data-act="ss-new" data-store="' + x.id + '">+ New staff for this store</button>';
    }).catch(function (er) { var box = $('#st-staff'); if (box) box.innerHTML = '<p class="err">' + esc(er.message) + '</p>'; });
  }
  function userStore(body, store) {
    return api('user_store', { body: body }).then(function () { toast('Saved.'); S._users = null; storeModal(store); if (S.view === 'staff') loadTeam(); })
      .catch(function (er) { modalErr(er.message); });
  }
  function userModal(u, presetStore, backStore) {
    var isNew = !u; u = u || { name: '', username: '', role: S._newRole || 'staff', active: 1, store_id: presetStore || null };
    S._newRole = null;
    openModal(isNew ? 'Add staff' : 'Edit ' + u.name, '<div class="err m-err hidden"></div><form id="u-form">' +
      '<label class="field"><span>Full name</span><input class="input" name="name" required value="' + esc(u.name) + '" autofocus></label>' +
      '<label class="field"><span>Username (for login)</span><input class="input" name="username" required autocapitalize="characters" autocorrect="off" spellcheck="false" value="' + esc(String(u.username || '').toUpperCase()) + '"></label>' +
      '<label class="field"><span>' + (isNew ? 'Password (8+ characters)' : 'New password (leave empty to keep)') + '</span><input class="input" name="password" type="text" autocomplete="new-password" ' + (isNew ? 'required minlength="8"' : '') + '></label>' +
      '<label class="field"><span>Role</span><select class="input" name="role"><option value="staff"' + (u.role === 'staff' ? ' selected' : '') + '>Staff</option><option value="sales"' + (u.role === 'sales' ? ' selected' : '') + '>Sales executive</option><option value="manager"' + (u.role === 'manager' ? ' selected' : '') + '>Manager</option></select></label>' +
      '<div id="u-exec" class="exec-box' + (u.role === 'sales' ? '' : ' hidden') + '"><div class="small muted" style="margin-bottom:10px">A sales executive sells, can set the price agreed with each client, asks for feedback and calls their clients back. Every sale they make is in their name.</div><div class="grid2">' +
        '<label class="field"><span>Commission %</span><input class="input" name="commission_pct" type="number" inputmode="decimal" min="0" max="100" step="0.1" placeholder="e.g. 2.5" value="' + (u.commission_pct || '') + '"></label>' +
        '<label class="field"><span>Monthly target ₹</span><input class="input" name="month_target" type="number" inputmode="numeric" min="0" step="1000" placeholder="e.g. 200000" value="' + (u.month_target ? u.month_target / 100 : '') + '"></label></div>' +
        '<label class="field"><span>Lowest price they can give: up to … % below list price</span><div class="phone-row"><input class="input" name="max_below_pct" type="number" inputmode="decimal" min="0" max="100" step="0.5" placeholder="Empty = no limit" value="' + (u.max_below_pct == null ? '' : u.max_below_pct) + '"><span class="unit">%</span></div></label>' +
        '<p class="small muted" style="margin:-6px 0 12px">Lower than that needs your OK: they press <b>Ask manager to approve</b> and you get Allow / Refuse at the top of your screen. Products can have their own limits (Team → Sales executives → Commission &amp; price limits).</p>' +
        '<label class="field"><span>Area / locations they cover</span><input class="input" name="area" placeholder="e.g. Edappally, Kakkanad" value="' + esc(u.area || '') + '"></label>' +
        '<p class="small muted" style="margin:-4px 0 0">To give them clients: Clients → Give an area to…, or open a client.</p></div>' +
      '<label class="field"><span>Store</span><select class="input" name="store_id"><option value="">All stores (picks the store on the device)</option>' +
        S.stores.filter(function (x) { return x.active || u.store_id === x.id; }).map(function (x) { return '<option value="' + x.id + '"' + (u.store_id === x.id ? ' selected' : '') + '>' + esc(x.name) + (x.code ? ' · ' + esc(x.code) : '') + '</option>'; }).join('') + '</select></label>' +
      '<p class="small muted" style="margin:-6px 0 12px">Staff only sell and see stock for their store. Managers start in their store and can still switch to the others.</p>' +
      '<label class="check"><input type="checkbox" name="active" ' + (u.active ? 'checked' : '') + '> Can log in</label>' +
      '<div class="modal-foot">' + (!isNew && u.id !== S.user.id ? '<button class="btn danger" type="button" data-act="u-remove" data-id="' + u.id + '">Remove staff</button>' : '') +
      '<button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold" type="submit">Save</button></div></form>');
    $('#u-form [name=role]').addEventListener('change', function (e) { $('#u-exec').classList.toggle('hidden', e.target.value !== 'sales'); });
    $('#u-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, b = $('[type=submit]', f); b.disabled = true;
      api('user_save', { body: { id: isNew ? 0 : u.id, name: f.name.value, username: f.username.value, password: f.password.value, role: f.role.value, store_id: f.store_id ? f.store_id.value : '', active: f.active.checked ? 1 : 0,
        commission_pct: f.commission_pct.value, month_target: f.month_target.value, area: f.area.value, max_below_pct: f.max_below_pct.value } })
        .then(function () { closeModal(); toast('Saved.'); S._users = null; refreshMe().then(function () { if (S.view === 'staff') loadTeam(); }); if (backStore) storeModal(backStore); })
        .catch(function (er) { b.disabled = false; modalErr(er.message); });
    });
  }

  // ---------------------------------------------------------------- SALES EXECUTIVES
  // Role 'sales': My day (target, commission, calls), their own clients, deal prices at the till, feedback and call-backs.
  var FACES = [[1, '😞', 'Very unhappy'], [2, '🙁', 'Unhappy'], [3, '😐', 'Okay'], [4, '🙂', 'Happy'], [5, '😍', 'Loved it']];
  var FB_GOOD = ['Loved the scent', 'Great service', 'Will come back', 'Buying as a gift', 'Asked for a bigger size'];
  var FB_BAD = ['Price too high', 'Wanted another size', 'Out of stock', 'Did not like the scent', 'Had to wait long'];
  var CALL_WHY = ['New stock has arrived', 'Wants another size', 'Thinking about it', 'Time for a refill', 'Thank-you call', 'Collect payment'];
  var JOBS = [
    ['Welcome every customer', 'Help them try and choose a perfume.'],
    ['Check stock and price first', 'Open Stock before you promise a size.'],
    ['Put the sale in your name', 'Your sales and commission count only when the sale shows "Sold by" you.'],
    ['Agree the price', 'Tap the price in the bag to set the price you agreed. It is saved for that client.'],
    ['Save the customer’s mobile', 'So the sale, the price and the call-back stay with your client.'],
    ['Ask how they felt', 'Tap a face after the payment.'],
    ['Call back on the day', 'Every name under Calls to make, today. Press what happened after each call.']
  ];
  function isExec() { return S.user && S.user.role === 'sales'; }
  function canDeal() { return S.user && (S.user.role === 'sales' || S.user.role === 'manager'); }
  function roleName(r) { return r === 'manager' ? 'Manager' : r === 'sales' ? 'Sales executive' : 'Staff'; }
  function execById(id) { return (S.execs || []).filter(function (x) { return x.id === id; })[0] || null; }
  function waLink(phone, text) { var d = String(phone || '').replace(/\D/g, ''); return 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : ''); }
  function telLink(phone) { return 'tel:' + String(phone || '').replace(/[^\d+]/g, ''); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  function dueLabel(f) {
    if (f.status !== 'open') return f.status === 'done' ? '<span class="badge ok">Spoke to them</span>' : '<span class="badge off">Not interested</span>';
    if (f.overdue) {
      var days = Math.round((new Date(ymd() + 'T00:00:00') - new Date(f.due + 'T00:00:00')) / 86400000);
      return '<span class="badge out">Late ' + days + ' day' + (days === 1 ? '' : 's') + '</span>';
    }
    if (f.today) return '<span class="badge low">Call today</span>';
    return '<span class="badge plain">' + esc(niceDate(f.due + ' 00:00:00').split(',')[0]) + '</span>';
  }
  function stars(r) { return r == null ? '<span class="muted">—</span>' : '<span class="stars">★</span> ' + r; }

  // ---- calls-to-make counter on the Clients button
  function updateCallCount() {
    if (!S.token || !S.online) return;
    api('followups', { query: '&count=1' + (isManager() ? '&owner=' + S.user.id : '') }).then(function (d) {
      S.callsDue = d.due;
      $$('[data-count="clients"]').forEach(function (c) { c.textContent = d.due; c.classList.toggle('hidden', !d.due); });
    }).catch(function () { /* offline */ });
  }

  // ---- the till: deal price per line, the client's saved prices, Sold by
  function applyClientPrices() {
    var pr = S.customer && S.customer.prices ? S.customer.prices : null;
    S.cart.forEach(function (c) {
      if (c.dealSrc === 'manual') return;
      if (pr && pr[c.product_id] != null) { c.deal = pr[c.product_id]; c.dealSrc = 'client'; }
      else if (c.dealSrc === 'client') { delete c.deal; delete c.dealSrc; }
    });
  }
  function dealModal(id) {
    var line = S.cart.filter(function (c) { return c.product_id === id; })[0], p = productById(id);
    if (!line || !p) return;
    var cur = line.deal != null ? line.deal : p.price;
    var lim = isExec() ? belowLimit(p) : null, minP = lim != null ? Math.ceil(p.price * (100 - lim) / 100 / 100) * 100 : 0;
    var steps = [5, 10, 15].map(function (pc) { var v = Math.round(p.price * (100 - pc) / 100 / 100) * 100; return '<button class="chip" data-act="deal-quick" data-v="' + (v / 100) + '">−' + pc + '% · ' + money(v) + '</button>'; }).join('');
    openModal('Price for this client', '<div class="err m-err hidden"></div>' +
      '<div class="deal-head"><b>' + esc(shortName(p.name)) + '</b> ' + esc(p.variant) + '<div class="muted">List price <b class="num">' + inr(p.price) + '</b> each · ' + (p.stock > 0 ? p.stock + ' in stock' : 'out of stock') + '</div></div>' +
      '<label class="field"><span>Price agreed with the client (₹ each)</span><input class="input big-in" id="deal-in" type="number" inputmode="decimal" min="0" step="0.01" value="' + (cur / 100) + '" autofocus></label>' +
      '<div class="chips wrap" style="margin-bottom:12px">' + steps + '<button class="chip" data-act="deal-quick" data-v="' + (p.price / 100) + '">List price</button></div>' +
      '<div id="deal-diff" class="small"></div>' + (lim != null ? '<div class="limit-note" id="deal-limit">Your limit: up to <b>' + lim + '%</b> below list (lowest <b class="num">' + inr(minP) + '</b>). Lower needs the manager\u2019s OK.</div>' : '') +
      '<p class="small muted">' + (S.customer ? 'Saved for <b>' + esc(S.customer.name || S.customer.phone) + '</b>: next time they buy this, the price is filled in by itself.' : 'Add the customer (👤 below the bag) to remember this price for them.') + ' The owner sees every price below list.</p>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="deal-save" data-id="' + id + '" id="deal-go">Use this price</button></div>');
    var upd = function () {
      var v = toFils($('#deal-in').value), d = p.price - v, el = $('#deal-diff');
      el.innerHTML = d > 0 ? '<span style="color:var(--low)">' + inr(d) + ' below list price (' + Math.round(d * 1000 / p.price) / 10 + '% off)</span>' : d < 0 ? '<span style="color:var(--ok)">' + inr(-d) + ' above list price</span>' : '<span class="muted">Same as list price</span>';
      var over = lim != null && v < minP && !(line.dealSrc === 'client' && v === line.deal);
      var go = $('#deal-go'), ln = $('#deal-limit');
      if (ln) ln.classList.toggle('over', over);
      go.setAttribute('data-act', over ? 'deal-ask' : 'deal-save');
      go.textContent = over ? 'Ask manager to approve' : 'Use this price';
    };
    $('#deal-in').addEventListener('input', upd); upd();
  }
  // The most % below list price this executive may go on a product: the stricter of their own limit and the product's.
  function belowLimit(p) {
    var a = S.user ? S.user.max_below_pct : null, b = p ? p.max_below_pct : null;
    if (a == null) return b == null ? null : b;
    return b == null ? a : Math.min(a, b);
  }
  // Waiting for the manager to allow a price
  var askTimer = null;
  function askWait(reqId, productId, price) {
    clearTimeout(askTimer);
    var tick = function () {
      if (!$('#ask-wait')) return;
      api('price_requests', { query: '&id=' + reqId }).then(function (d) {
        var r = d.request; if (!r || !$('#ask-wait')) return;
        if (r.status === 'approved') {
          var l = S.cart.filter(function (c) { return c.product_id === productId; })[0];
          if (l) { l.deal = price; l.dealSrc = 'manual'; }
          closeModal(); renderCart(); toast('✓ ' + (r.decided_by || 'Manager') + ' allowed ' + inr(price) + '.');
        } else if (r.status === 'rejected') {
          $('#ask-wait').innerHTML = '<div class="err">✕ ' + esc(r.decided_by || 'The manager') + ' did not allow ' + inr(price) + '. Try a higher price.</div>';
        } else askTimer = setTimeout(tick, 4000);
      }).catch(function () { askTimer = setTimeout(tick, 6000); });
    };
    askTimer = setTimeout(tick, 3000);
  }
  // Managers: price approvals waiting, shown as a bar at the top of every screen
  function checkPriceAsks() {
    if (!isManager() || !S.online || !S.token) return;
    api('price_requests').then(function (d) {
      var bar = $('#ask-bar'); if (!bar) return;
      var r = d.requests[0];
      bar.classList.toggle('hidden', !r);
      if (!r) return;
      var off = r.list_price ? Math.round((r.list_price - r.price) * 1000 / r.list_price) / 10 : 0;
      bar.innerHTML = '<span class="grow">💲 <b>' + esc(r.user_name) + '</b> asks to sell <b>' + esc(shortName(r.product)) + '</b> at <b class="num">' + inr(r.price) + '</b> <span class="muted">(list ' + inr(r.list_price) + ', ' + off + '% below)</span>' +
        (r.customer_name ? ' for ' + esc(titleCase(r.customer_name)) : '') + (d.requests.length > 1 ? ' · ' + (d.requests.length - 1) + ' more' : '') + '</span>' +
        '<button class="btn ok-btn" data-act="ask-yes" data-id="' + r.id + '">✓ Allow</button><button class="btn" data-act="ask-no" data-id="' + r.id + '">Refuse</button>';
    }).catch(function () { /* offline */ });
  }
  setInterval(checkPriceAsks, 20000);
  // ---- live chat: each sales executive with the managers (every manager sees every executive's conversation)
  function canChat() { return isExec() || (isManager() && (S.execs || []).length > 0); }
  function updateChatCount() {
    if (!S.token || !S.online || !canChat()) return;
    api('chat_unread').then(function (d) { setChatCount(d.unread); }).catch(function () { /* offline */ });
  }
  function setChatCount(n) {
    if (S.chatUnread != null && n > S.chatUnread && S.view !== 'chat') toast('💬 New message' + (isExec() ? ' from the manager' : '') + '. Open Chat.');
    S.chatUnread = n;
    $$('[data-count="chat"]').forEach(function (c) { c.textContent = n; c.classList.toggle('hidden', !n); });
  }
  setInterval(updateChatCount, 15000);
  setInterval(function () { if (S.view === 'chat' && S.token && S.online && chatTarget()) chatPoll(); }, 4000);

  function chatTarget() { return isExec() ? S.user.id : S.chatWith || null; }
  function renderChat() {
    S.chatMsgs = []; S.chatLast = 0;
    var mgr = isManager();
    $('#view').innerHTML = '<div class="chat' + (mgr ? ' with-list' : '') + (mgr && S.chatWith ? ' open' : '') + '">' +
      (mgr ? '<aside class="chat-list" id="chat-list"><div class="chat-list-head"><h2>Chat</h2><span class="small muted">Your sales executives</span></div><div id="chat-people"><div class="status-line"><span class="spinner"></span> Loading…</div></div></aside>' : '') +
      '<section class="chat-main" id="chat-main"></section></div>';
    if (mgr) loadChatList();
    renderChatMain();
  }
  function loadChatList() {
    api('chat_list').then(function (d) {
      var box = $('#chat-people'); if (!box) return;
      S._chats = d.chats;
      if (!S.chatWith && d.chats.length && window.innerWidth > 700) { S.chatWith = d.chats[0].exec_id; renderChatMain(); }
      box.innerHTML = d.chats.length ? d.chats.map(function (c) {
        return '<button class="chat-person' + (c.exec_id === S.chatWith ? ' active' : '') + '" data-act="chat-with" data-id="' + c.exec_id + '"><span class="avatar">' + esc(initials(c.name)) + '</span>' +
          '<span class="grow"><b>' + esc(c.name) + '</b><span class="small muted cp-last">' + (c.last ? (c.last_mine ? 'You: ' : '') + esc(c.last) : esc(c.area || 'No messages yet')) + '</span></span>' +
          '<span class="cp-side"><span class="small muted">' + (c.last_at ? ago(c.last_at).replace(' ago', '') : '') + '</span>' + (c.unread ? '<span class="cp-count">' + c.unread + '</span>' : '') + '</span></button>';
      }).join('') : '<div class="empty">No sales executives yet. Add one on Team → Sales executives.</div>';
    }).catch(function (er) { var b = $('#chat-people'); if (b) b.innerHTML = '<div class="empty">' + esc(er.offline ? 'Needs internet.' : er.message) + '</div>'; });
  }
  function renderChatMain() {
    var main = $('#chat-main'); if (!main) return;
    var who = chatTarget();
    var wrap = $('.chat'); if (wrap) wrap.classList.toggle('open', !!(isManager() && S.chatWith));
    if (!who) { main.innerHTML = '<div class="empty chat-pick">Pick a sales executive to chat with.</div>'; return; }
    var name = isExec() ? 'Manager' : ((execById(who) || {}).name || 'Sales executive');
    S.chatMsgs = []; S.chatLast = 0;
    main.innerHTML = '<div class="chat-head">' + (isManager() ? '<button class="btn icon-btn ghost chat-back" data-act="chat-back" aria-label="Back">‹</button>' : '') +
      '<span class="avatar">' + (isExec() ? '👔' : esc(initials(name))) + '</span><div class="grow"><b>' + esc(name) + '</b><div class="small muted">' + (isExec() ? 'Ask anything: price, stock, a client' : 'Sales executive') + '</div></div></div>' +
      '<div class="chat-msgs" id="chat-msgs"><div class="status-line"><span class="spinner"></span> Loading…</div></div>' +
      '<div class="chat-attached hidden" id="chat-att"></div>' +
      '<div class="chat-quick" id="chat-quick">' + (isExec() ? ['Is this in stock?', 'Can I give a better price?', 'Client wants to visit today', 'Done ✓'] : ['Good job 👍', 'Call me', 'OK, go ahead', 'Not this time']).map(function (t) { return '<button class="chip" data-act="chat-quick">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<div class="chat-compose"><button class="btn icon-btn chat-clip" data-act="chat-attach" aria-label="Attach a client or sale" title="Attach a client or sale">📎</button>' +
      '<textarea class="input" id="chat-in" rows="1" maxlength="1000" placeholder="Type a message"></textarea>' +
      '<button class="btn gold chat-send" data-act="chat-send" aria-label="Send">➤</button></div>';
    var ta = $('#chat-in');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); chatSend(); } });
    S.chatAtt = null;
    chatPoll(true);
  }
  function chatPoll(first) {
    var who = chatTarget(); if (!who || S._chatBusy) return;
    S._chatBusy = true;
    api('chat', { query: (isManager() ? '&exec=' + who : '') + '&after=' + (S.chatLast || 0) }).then(function (d) {
      S._chatBusy = false;
      if (who !== chatTarget()) return;
      var box = $('#chat-msgs'); if (!box) return;
      if (first) box.innerHTML = '';
      if (d.messages.length) {
        var emp = box.querySelector('.chat-empty'); if (emp) emp.remove();
        var near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
        d.messages.forEach(function (m) { if (m.id > S.chatLast) { box.insertAdjacentHTML('beforeend', chatBubble(m, S.chatMsgs[S.chatMsgs.length - 1])); S.chatMsgs.push(m); S.chatLast = m.id; } });
        if (first || near) box.scrollTop = box.scrollHeight;
        if (isManager() && !first) loadChatList();
      }
      if (first && !S.chatMsgs.length) box.innerHTML = '<div class="chat-empty">' + (isExec() ? 'Send the manager a message. They see it right away.' : 'No messages yet. Say hello 👋') + '</div>';
      setChatCount(d.unread);
      if (isManager() && first) loadChatList();
    }).catch(function () { S._chatBusy = false; });
  }
  function chatBubble(m, prev) {
    var mine = m.from_id === S.user.id || (isManager() && m.from_manager);
    var day = String(m.created_at).slice(0, 10), pday = prev ? String(prev.created_at).slice(0, 10) : '';
    var sep = day !== pday ? '<div class="chat-day">' + (day === addDays(0) ? 'Today' : day === addDays(-1) ? 'Yesterday' : niceDate(m.created_at).split(',')[0]) + '</div>' : '';
    var who = isManager() && m.from_manager && m.from_id !== S.user.id ? '<div class="chat-who">' + esc(m.from_name) + '</div>' : '';
    var att = '';
    if (m.customer) att += '<button class="chat-card" data-act="cl-open" data-id="' + m.customer.id + '">👤 <span class="grow"><b>' + esc(titleCase(m.customer.name || 'Client')) + '</b><span class="small muted">' + esc(m.customer.phone) + '</span></span>›</button>';
    if (m.sale) att += '<button class="chat-card" data-act="s-open" data-id="' + m.sale.id + '">🧾 <span class="grow"><b>' + esc(m.sale.receipt_no || 'Sale') + '</b><span class="small muted">' + inr(m.sale.total) + (m.sale.customer_name ? ' · ' + esc(titleCase(m.sale.customer_name)) : '') + '</span></span>›</button>';
    return sep + '<div class="bubble-row' + (mine ? ' mine' : '') + '"><div class="bubble">' + who + att + (m.body ? '<div class="b-text">' + esc(m.body).replace(/\n/g, '<br>') + '</div>' : '') +
      '<div class="b-time">' + niceTime(m.created_at) + (mine ? (m.seen ? ' ✓✓' : ' ✓') : '') + '</div></div></div>';
  }
  function chatAttShow() {
    var a = S.chatAtt, el = $('#chat-att'); if (!el) return;
    el.classList.toggle('hidden', !a);
    el.innerHTML = a ? '<span class="grow">' + (a.kind === 'client' ? '👤 ' : '🧾 ') + esc(a.label) + '</span><button class="btn sm ghost" data-act="chat-att-x" aria-label="Remove">✕</button>' : '';
  }
  function chatSend(text) {
    var ta = $('#chat-in'), body = text != null ? text : (ta ? ta.value.trim() : ''), a = S.chatAtt, who = chatTarget();
    if (!who || (!body && !a)) return;
    var payload = { body: body, exec_id: isManager() ? who : 0, customer_id: a && a.kind === 'client' ? a.id : 0, sale_id: a && a.kind === 'sale' ? a.id : 0 };
    if (text == null && ta) { ta.value = ''; ta.style.height = 'auto'; }
    S.chatAtt = null; chatAttShow();
    api('chat_send', { body: payload }).then(function () { chatPoll(); var b = $('#chat-msgs'); if (b) setTimeout(function () { b.scrollTop = b.scrollHeight; }, 400); })
      .catch(function (er) { toast(er.offline ? 'Needs internet to send.' : er.message, true); if (ta && text == null) ta.value = body; });
  }
  function chatAttachModal(tab) {
    tab = tab || 'client';
    openModal('Attach to the message', '<div class="seg" style="margin-bottom:10px"><button class="' + (tab === 'client' ? 'active' : '') + '" data-act="chat-att-tab" data-t="client">👤 Client</button><button class="' + (tab === 'sale' ? 'active' : '') + '" data-act="chat-att-tab" data-t="sale">🧾 Sale</button></div>' +
      (tab === 'client' ? '<label class="search" style="margin-bottom:8px">' + ICON.search + '<input class="input" id="att-q" type="search" placeholder="Name or mobile"></label>' : '') +
      '<div id="att-list" class="att-list"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    var ex = isManager() ? chatTarget() : '';
    var show = function (rows) {
      var b = $('#att-list'); if (!b) return;
      b.innerHTML = rows.length ? rows.join('') : '<div class="empty">Nothing found.</div>';
    };
    if (tab === 'client') {
      var load = function () {
        api('clients', { query: '&q=' + encodeURIComponent(($('#att-q') || {}).value || '') + '&exec=' + (ex || '') }).then(function (d) {
          show(d.clients.slice(0, 40).map(function (c) { return '<button class="att-row" data-act="chat-att-pick" data-k="client" data-id="' + c.id + '" data-l="' + esc(titleCase(c.name || c.phone)) + '"><b>' + esc(titleCase(c.name || 'No name')) + '</b><span class="small muted">' + esc(c.phone || '') + (c.area ? ' · ' + esc(c.area) : '') + '</span></button>'; }));
        }).catch(function (er) { show(['<div class="empty">' + esc(er.message) + '</div>']); });
      };
      load();
      var t; $('#att-q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(load, 250); });
    } else {
      api('sales', { query: '&from=' + addDays(-30) + '&to=' + addDays(0) + '&store=all' }).then(function (d) {
        var list = (d.sales || []).filter(function (s) { return s.status === 'paid' && (!ex || s.exec_id === ex || s.user_id === ex); });
        show(list.slice(0, 40).map(function (s) { return '<button class="att-row" data-act="chat-att-pick" data-k="sale" data-id="' + s.id + '" data-l="' + esc(s.receipt_no + ' · ' + inr(s.total)) + '"><b>' + esc(s.receipt_no) + ' <span class="num">' + inr(s.total) + '</span></b><span class="small muted">' + niceDate(s.created_at) + (s.customer_name ? ' · ' + esc(titleCase(s.customer_name)) : '') + '</span></button>'; }));
      }).catch(function (er) { show(['<div class="empty">' + esc(er.message) + '</div>']); });
    }
  }
  // ---- the owner's map: today's route line, check-in pins with notes, live position (free OpenStreetMap)
  var leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (leafletP) return leafletP;
    leafletP = new Promise(function (ok, bad) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/leaflet/leaflet.css?v=1.9.4'; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = 'assets/leaflet/leaflet.js?v=1.9.4'; s.onload = ok; s.onerror = function () { leafletP = null; bad(new Error('Map could not load. Check the internet.')); }; document.head.appendChild(s);
    });
    return leafletP;
  }
  function routeMap(uid, day) {
    day = day || addDays(0);
    S._map = { uid: uid, day: day };
    openModal('Route', '<div class="map-top"><button class="btn icon-btn" data-act="map-day" data-d="-1" aria-label="Day before">‹</button><b id="map-day" class="grow"></b><button class="btn icon-btn" data-act="map-day" data-d="1" aria-label="Next day">›</button></div>' +
      '<div class="map-live" id="map-live"></div><div class="map-box" id="map-box"><div class="status-line"><span class="spinner"></span> Loading map…</div></div><div class="map-list" id="map-list"></div>');
    $('.modal').classList.add('wide', 'map-modal');
    loadMapDay();
  }
  function loadMapDay() {
    var m = S._map; if (!m) return;
    var lbl = $('#map-day'); if (lbl) lbl.textContent = m.day === addDays(0) ? 'Today' : m.day === addDays(-1) ? 'Yesterday' : niceDate(m.day + ' 00:00:00').split(',')[0];
    Promise.all([loadLeaflet(), api('att_route', { query: '&user=' + m.uid + '&day=' + m.day })]).then(function (r) {
      var d = r[1]; if (!$('#map-box') || S._map !== m) return;
      var h2 = $('.modal-head h2'); if (h2) h2.textContent = d.name;
      var live = $('#map-live');
      live.innerHTML = d.now ? (d.now.live && m.day === addDays(0) ? '<span class="dot-live"></span> <b>Working now</b> · last seen ' + niceTime(d.now.at) + ' · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + d.now.lat + ',' + d.now.lng + '">Open in Google Maps</a>' :
        'Last seen ' + niceTime(d.now.at)) : '<span class="muted">No location saved this day. Location is saved only while punched in with the app open.</span>';
      var box = $('#map-box'); box.innerHTML = '';
      if (m.lmap) { m.lmap.remove(); m.lmap = null; }
      var map = m.lmap = L.map(box, { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      var pts = d.route.map(function (p) { return [p[0], p[1]]; }), all = pts.slice();
      if (pts.length > 1) L.polyline(pts, { color: '#b48a2f', weight: 5, opacity: .9, lineJoin: 'round' }).addTo(map);
      var n = 0, items = [];
      d.pins.sort(function (a, b) { return a.time < b.time ? -1 : 1; }).forEach(function (p) {
        var cls = p.kind === 'visit' ? 'pin-visit' : p.kind === 'in' ? 'pin-in' : 'pin-out';
        var label = p.kind === 'visit' ? String(++n) : p.kind === 'in' ? 'IN' : 'OUT';
        var mk = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'pin ' + cls, html: '<span>' + label + '</span>', iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] }) }).addTo(map);
        var ttl = p.kind === 'visit' ? titleCase(p.title) : p.title; p.ttl = ttl;
        mk.bindPopup('<b>' + esc(p.time) + ' · ' + esc(ttl) + '</b>' + (p.note ? '<div>' + esc(p.note) + '</div>' : ''));
        all.push([p.lat, p.lng]);
        items.push({ p: p, label: label, cls: cls, mk: mk });
      });
      if (d.now) {
        L.marker([d.now.lat, d.now.lng], { icon: L.divIcon({ className: 'pin-now' + (d.now.live ? ' live' : ''), html: '<i></i>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map)
          .bindPopup('<b>' + (d.now.live ? 'Now' : 'Last seen') + ' · ' + niceTime(d.now.at) + '</b>');
        all.push([d.now.lat, d.now.lng]);
      }
      if (all.length) map.fitBounds(all, { padding: [30, 30], maxZoom: 16 }); else map.setView([10.0159, 76.3419], 12);
      m.items = items;
      var km = 0; for (var k = 1; k < pts.length; k++) { var dy = (pts[k][0] - pts[k - 1][0]) * 111.32, dx = (pts[k][1] - pts[k - 1][1]) * 111.32 * Math.cos(pts[k][0] * Math.PI / 180); km += Math.sqrt(dx * dx + dy * dy); }
      live.insertAdjacentHTML('beforeend', '<div class="small muted" style="margin-top:3px">' + n + ' visit' + (n === 1 ? '' : 's') + (pts.length > 1 ? ' · about ' + km.toFixed(1) + ' km' : '') + (d.route.length ? ' · ' + d.route[0][2] + ' to ' + d.route[d.route.length - 1][2] : '') + '</div>');
      var nx = $('[data-act=map-day][data-d="1"]'); if (nx) nx.disabled = m.day >= addDays(0);
      $('#map-list').innerHTML = items.length ? items.map(function (it, i) {
        return '<button class="map-item" data-act="map-pin" data-i="' + i + '"><span class="pin ' + it.cls + ' sm"><span>' + it.label + '</span></span><span class="grow"><b>' + esc(it.p.time) + ' · ' + esc(it.p.ttl) + '</b>' + (it.p.note ? '<span class="small muted">' + esc(it.p.note) + '</span>' : '') + '</span></button>';
      }).join('') : '<p class="small muted">No check-ins this day.</p>';
      clearTimeout(m.timer);
      if (d.now && d.now.live && m.day === addDays(0)) m.timer = setTimeout(function () { if (S._map === m && $('#map-box')) loadMapDay(); }, 60000);
    }).catch(function (er) { var b = $('#map-box'); if (b) b.innerHTML = '<div class="empty">' + esc(er.offline ? 'Needs internet.' : er.message) + '</div>'; });
  }
  // ================= Field tools: attendance, check-in, leads, quotations, money owed, payouts, evening summary
  function hm(secs) { var m = Math.max(0, Math.round((secs || 0) / 60)); return Math.floor(m / 60) + ' h ' + (m % 60 < 10 ? '0' : '') + (m % 60) + ' m'; }
  function b64u(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; }
  function getPos(ms) {
    return new Promise(function (ok) {
      if (!navigator.geolocation) { ok(null); return; }
      var done = false, t = setTimeout(function () { if (!done) { done = true; ok(null); } }, ms || 8000);
      navigator.geolocation.getCurrentPosition(function (p) { if (done) return; done = true; clearTimeout(t); ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }); },
        function () { if (done) return; done = true; clearTimeout(t); ok(null); }, { enableHighAccuracy: true, timeout: ms || 8000, maximumAge: 60000 });
    });
  }
  var DAYN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function hoursText(h) { if (!h || !h.start) return 'No fixed hours'; var ds = String(h.days || '').split(',').filter(Boolean).map(Number); return h.start + '–' + h.end + (ds.length && ds.length < 7 ? ' · ' + (ds.length === 6 && ds.indexOf(7) < 0 ? 'Mon–Sat' : ds.map(function (d) { return DAYN[d - 1]; }).join(' ')) : ''); }

  // ---- attendance: the executive's punch card
  function loadAtt() {
    if (!isExec() || !S.online) return Promise.resolve();
    return api('att_status').then(function (d) { S.att = d; S.attAt = Date.now(); renderAttCard(); startTracking(); }).catch(function () { /* offline */ });
  }
  function renderAttCard() {
    var el = $('#att-card'), a = S.att; if (!el || !a) return;
    var open = a.open, mins = open ? hm(open.secs + (Date.now() - (S.attAt || Date.now())) / 1000) : '';
    el.innerHTML = '<div class="att-card' + (open ? ' on' : '') + '"><div class="att-main"><div class="grow">' +
      (open ? '<b class="att-big">🟢 Working · ' + mins + '</b><div class="small">Since ' + niceTime(open.in_at) + ' · ' + (open.track ? '📍 Location on, every ' + a.hours.track_every + ' min while this app is open' : 'Location off') + '</div>' :
        '<b class="att-big">' + (a.hours.workday || !a.hours.start ? 'Not punched in' : 'Day off today') + '</b><div class="small">Work hours: ' + esc(hoursText(a.hours)) + '</div>') +
      '</div><button class="btn big ' + (open ? 'danger' : 'ok-btn') + ' att-btn" data-act="punch" data-d="' + (open ? 'out' : 'in') + '">' + (open ? 'Punch out' : '👆 Punch in') + '</button></div>' +
      '<div class="att-stats"><span><b>' + hm(a.today.secs) + '</b>Today</span><span><b>' + hm(a.week.secs) + '</b>This week</span><span><b>' + hm(a.month.secs) + '</b>This month</span>' +
      '<span' + (a.month.late ? ' class="low-text"' : '') + '><b>' + a.month.late + '</b>Late</span><span' + (a.month.early ? ' class="low-text"' : '') + '><b>' + a.month.early + '</b>Left early</span></div>' + attExtrasRow(a) + '</div>';
  }
  setInterval(function () { if (S.view === 'me' && S.att && S.att.open) renderAttCard(); }, 60000);
  function bioAvailable() {
    if (!window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
  }
  function punch(dir) {
    var a = S.att || { hours: {} };
    var go = function (track) {
      openModal(dir === 'in' ? 'Punch in' : 'Punch out', '<div class="status-line"><span class="spinner"></span> Getting your location…</div>');
      getPos(8000).then(function (pos) {
        S._punch = { dir: dir, track: track, pos: pos };
        return bioAvailable();
      }).then(function (bio) {
        if (bio) fingerPunch(); else selfiePunch(false);
      });
    };
    if (dir === 'in' && a.hours.track_every > 0 && !LS.get('fx_track_ok_' + S.user.id, false)) {
      openModal('Location during work', '<p style="margin-top:0">While you are <b>punched in</b> and this app is <b>open</b>, your location is saved every <b>' + a.hours.track_every + ' minutes</b>, so the owner sees the day’s route and your visits.</p>' +
        '<p class="small muted">It stops when you punch out or close the app. Nothing is saved on days off or after work.</p>' +
        '<div class="modal-foot"><button class="btn" data-act="punch-notrack">Without location</button><button class="btn gold big" data-act="punch-track">I agree, punch in</button></div>');
      S._punchGo = go;
      return;
    }
    go(a.hours.track_every > 0 && LS.get('fx_track_ok_' + S.user.id, false));
  }
  function punchSend(body) {
    var p = S._punch || {};
    body.dir = p.dir; body.track = p.track ? 1 : 0;
    if (p.pos) { body.lat = p.pos.lat; body.lng = p.pos.lng; }
    return api('att_punch', { body: body }).then(function (d) {
      S.att = d; S.attAt = Date.now(); S._forceReg = false; closeModal(); renderAttCard(); startTracking(); if (S.view === 'me') loadMyField(S.user.id, true);
      toast(p.dir === 'in' ? '🟢 Punched in at ' + niceTime(d.open.in_at) + '. Have a good day!' : '👋 Punched out. Today: ' + hm(d.today.secs) + '.');
    });
  }
  function fingerPunch() {
    var a = S.att || {};
    setModalBody('<div class="att-ask"><div class="att-ic">👆</div><b>Use your fingerprint or face</b><p class="small muted">Your phone checks it. The app never sees your fingerprint or face.</p></div><div class="err m-err hidden"></div>' +
      '<div class="modal-foot"><button class="btn" data-act="punch-selfie">Use a selfie instead</button><button class="btn gold big" data-act="punch-finger">👆 ' + (a.passkey ? 'Check now' : 'Set up and check') + '</button></div>');
  }
  function fingerGo() {
    var reg = S.att && S.att.passkey && !S._forceReg ? Promise.resolve() : api('att_pk_options', { query: '&mode=register' }).then(function (o) {
      return navigator.credentials.create({ publicKey: { challenge: unb64u(o.challenge), rp: o.rp, user: { id: unb64u(o.user.id), name: o.user.name, displayName: o.user.displayName },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
        excludeCredentials: o.exclude.map(function (id) { return { type: 'public-key', id: unb64u(id) }; }),
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' } } });
    }).then(function (cr) {
      return api('att_pk_register', { body: { client_data: b64u(cr.response.clientDataJSON), attestation: b64u(cr.response.attestationObject) } }).then(function () { if (S.att) S.att.passkey = true; });
    });
    reg.then(function () { return api('att_pk_options', { query: '&mode=auth' }); }).then(function (o) {
      return navigator.credentials.get({ publicKey: { challenge: unb64u(o.challenge), rpId: o.rp_id, timeout: 60000, userVerification: 'required',
        allowCredentials: o.allow.map(function (id) { return { type: 'public-key', id: unb64u(id), transports: ['internal'] }; }) } });
    }).then(function (as) {
      return punchSend({ how: 'finger', cred_id: b64u(as.rawId), client_data: b64u(as.response.clientDataJSON), auth_data: b64u(as.response.authenticatorData), signature: b64u(as.response.signature) });
    }).catch(function (er) {
      modalErr(er && er.name === 'NotAllowedError' ? 'Not confirmed. Try again, or use a selfie.' : (er && er.message) || 'Fingerprint did not work. Use a selfie.');
      if (S.att && S.att.passkey && !S._forceReg && !$('[data-act=punch-reg]')) { var f = $('.modal-foot'); if (f) f.insertAdjacentHTML('beforebegin', '<button class="btn block" data-act="punch-reg" style="margin-bottom:8px">New phone? Set up fingerprint on this phone</button>'); }
    });
  }
  function selfiePunch(fromFinger) {
    setModalBody('<div class="att-ask"><div class="att-ic">🤳</div><b>Take a selfie</b><p class="small muted">' + (fromFinger ? '' : 'This phone has no fingerprint or face unlock for the app. ') + 'The owner sees it with your punch time.</p></div>' +
      '<img id="selfie-prev" class="selfie-prev hidden" alt=""><div class="err m-err hidden"></div>' +
      '<label class="btn block big selfie-take">📷 Open camera<input type="file" id="selfie-in" accept="image/*" capture="user" hidden></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="punch-send-selfie" disabled id="selfie-go">' + (S._punch && S._punch.dir === 'out' ? 'Punch out' : 'Punch in') + '</button></div>');
    $('#selfie-in').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var w = 480, h = Math.round(img.height * w / img.width), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
        S._selfie = cv.toDataURL('image/jpeg', 0.7);
        var pv = $('#selfie-prev'); pv.src = S._selfie; pv.classList.remove('hidden'); $('#selfie-go').disabled = false;
      };
      img.src = url;
    });
  }
  // Location while punched in, only while the app is open and visible.
  function startTracking() {
    clearInterval(S._trk); S._trk = null;
    var a = S.att; if (!a || !a.open || !a.open.track || !(a.hours.track_every > 0)) return;
    var tick = function () {
      if (document.hidden || !S.att || !S.att.open) return;
      getPos(15000).then(function (p) { if (p) api('att_ping', { body: p }).catch(function () { /* offline */ }); });
    };
    S._trk = setInterval(tick, a.hours.track_every * 60000);
    tick();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.att && S.att.open && S.att.open.track) getPos(15000).then(function (p) { if (p) api('att_ping', { body: p }).catch(function () {}); }); });

  // ---- attendance: the owner's Team → Attendance tab
  function loadAttTeam() {
    var el = $('#team-body'); if (!el) return;
    api('att_team').then(function (d) {
      if (!$('#team-body')) return;
      $('#team-body').innerHTML = '<div id="att-approve"></div><p class="muted" style="margin-top:0">Executives punch in and out with their phone’s fingerprint or face (or a selfie). Location is saved only while they are punched in with the app open.</p>' +
        (d.team.length ? '<div class="people">' + d.team.map(function (a) {
          var o = a.open;
          return '<div class="person att-person"><div class="row"><span class="avatar lg">' + esc(initials(a.name)) + '</span><div class="grow"><b>' + esc(a.name) + '</b><div class="small ' + (o ? 'ok-text' : 'muted') + '">' +
            (o ? '🟢 In since ' + niceTime(o.in_at) + ' · ' + (o.how === 'finger' ? '👆 fingerprint / face' : '🤳 selfie') + (o.track ? '' : ' · location off') : (a.leave && a.leave.today ? '🌴 On leave today' : a.today.secs ? '⚪ Out · worked ' + hm(a.today.secs) + ' today' : (a.hours.workday ? '⚪ Not in yet' : '⚪ Day off'))) +
            '</div><div class="small muted">Hours: ' + esc(hoursText(a.hours)) + (a.leave && a.leave.month ? ' · 🌴 ' + a.leave.month + ' leave day' + (a.leave.month === 1 ? '' : 's') + ' this month' : '') + '</div></div></div>' +
            '<div class="att-stats"><span><b>' + hm(a.today.secs) + '</b>Today</span><span><b>' + hm(a.week.secs) + '</b>Week</span><span><b>' + hm(a.month.secs) + '</b>Month</span>' +
            '<span' + (a.month.late ? ' class="low-text"' : '') + '><b>' + a.month.late + '</b>Late</span><span' + (a.month.early ? ' class="low-text"' : '') + '><b>' + a.month.early + '</b>Early</span></div>' +
            '<div class="row" style="margin-top:10px;justify-content:flex-end;flex-wrap:wrap"><button class="btn sm gold" data-act="route-open" data-id="' + a.user_id + '">📍 Map</button><button class="btn sm" data-act="att-days" data-id="' + a.user_id + '">Punches</button><button class="btn sm" data-act="att-hours" data-id="' + a.user_id + '">Set hours</button></div></div>';
        }).join('') + '</div>' : '<div class="empty">No sales executives yet.</div>');
      S._attTeam = d.team;
      loadApprovals();
    }).catch(function (e) { if ($('#team-body')) $('#team-body').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function attDaysModal(uid) {
    openModal('Punches', '<div class="status-line"><span class="spinner"></span> Loading…</div>');
    api('att_days', { query: '&user=' + uid }).then(function (d) {
      $('.modal-head h2').textContent = d.name + ' · punches';
      setModalBody((d.punches.length ? d.punches.map(function (p) {
        var secs = ((p.out_at ? new Date(p.out_at.replace(' ', 'T')) : new Date()) - new Date(p.in_at.replace(' ', 'T'))) / 1000;
        var late = d.hours.start && niceTime(p.in_at) > d.hours.start, early = d.hours.end && p.out_at && niceTime(p.out_at) < d.hours.end;
        return '<div class="list-row"><span><b>' + esc(niceDate(p.day + ' 00:00:00').split(',')[0]) + '</b><div class="small muted">' + niceTime(p.in_at) + (late ? ' <b class="late-mark">late</b>' : '') + ' → ' + (p.out_at ? niceTime(p.out_at) + (early ? ' <b class="late-mark">early</b>' : '') : 'still in') +
          ' · ' + (p.in_how === 'finger' ? '👆' : '🤳') + '</div></span><span class="row"><b class="num">' + hm(secs) + '</b>' + (p.photo ? '<button class="btn sm" data-act="att-photo" data-id="' + p.id + '">Selfie</button>' : '') + '</span></div>';
      }).join('') : '<p class="muted">No punches in the last month.</p>') + (Object.keys(d.leave_days || {}).length ? '<h3 class="set-h">Leave</h3>' + Object.keys(d.leave_days).sort().reverse().map(function (k) { return '<div class="list-row"><span><b>' + esc(dayShort(k)) + '</b></span><span>🌴 ' + esc(LEAVE_KIND[d.leave_days[k]] || 'Leave') + '</span></div>'; }).join('') : ''));
    }).catch(function (e) { setModalBody('<p class="err">' + esc(e.message) + '</p>'); });
  }
  function attHoursModal(uid) {
    var a = (S._attTeam || []).filter(function (x) { return x.user_id === uid; })[0] || { hours: { start: '', end: '', days: '1,2,3,4,5,6', track_every: 5 }, name: '' };
    var h = a.hours, ds = String(h.days || '').split(',');
    openModal('Working hours · ' + a.name, '<div class="err m-err hidden"></div><div class="grid2"><label class="field"><span>Start</span><input class="input" type="time" id="wh-s" value="' + esc(h.start || '09:30') + '"></label>' +
      '<label class="field"><span>End</span><input class="input" type="time" id="wh-e" value="' + esc(h.end || '18:30') + '"></label></div>' +
      '<div class="field"><span>Working days</span><div class="chips wrap">' + DAYN.map(function (n, i) { return '<button class="chip' + (ds.indexOf(String(i + 1)) >= 0 ? ' active' : '') + '" data-act="wh-day" data-v="' + (i + 1) + '">' + n + '</button>'; }).join('') + '</div></div>' +
      '<label class="field"><span>Save location while punched in</span><select class="input" id="wh-t">' + [[0, 'Off'], [2, 'Every 2 minutes'], [5, 'Every 5 minutes'], [10, 'Every 10 minutes'], [15, 'Every 15 minutes']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === h.track_every ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<p class="small muted">Arriving more than 10 minutes after start counts as late. Punching out before the end counts as leaving early.</p>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="wh-save" data-id="' + uid + '">Save</button></div>');
  }

  // ---- visit check-in
  var VISIT_NOTES = ['Showed new range', 'Gave samples', 'Will buy later', 'Collected payment', 'Took an order', 'Not available'];
  function checkinModal(pre) {
    S._ci = pre || null;
    openModal('📍 Check in', '<div class="err m-err hidden"></div><div id="ci-who"></div>' +
      '<label class="field"><span>Note</span><textarea class="input" id="ci-note" rows="2" maxlength="300" placeholder="What happened? e.g. Liked Oud Royale, call on Friday"></textarea></label>' +
      '<div class="chips wrap" style="margin:-4px 0 12px">' + VISIT_NOTES.map(function (t) { return '<button class="chip" data-act="ci-tag">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<p class="small muted">Your location and the time are saved with the check-in.</p>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="ci-save">📍 Check in now</button></div>');
    ciWho();
  }
  function ciWho() {
    var w = $('#ci-who'); if (!w) return;
    var p = S._ci;
    if (p) { w.innerHTML = '<div class="ci-picked"><span class="grow"><b>' + esc(titleCase(p.name)) + '</b><span class="small muted">' + esc(p.sub || (p.lead_id ? 'Lead' : 'Client')) + '</span></span><button class="btn sm ghost" data-act="ci-change">Change</button></div>'; return; }
    w.innerHTML = '<label class="search" style="margin-bottom:6px">' + ICON.search + '<input class="input" id="ci-q" type="search" placeholder="Client or lead name, or a new name"></label><div id="ci-list" class="att-list" style="max-height:30vh"></div>';
    var load = function () {
      var q = $('#ci-q') ? $('#ci-q').value.trim() : '';
      Promise.all([api('clients', { query: '&q=' + encodeURIComponent(q) }), api('f_leads', { query: '&status=all&q=' + encodeURIComponent(q) })]).then(function (r) {
        var l = $('#ci-list'); if (!l) return;
        var rows = r[0].clients.slice(0, 12).map(function (c) { return '<button class="att-row" data-act="ci-pick" data-k="c" data-id="' + c.id + '" data-n="' + esc(c.name || c.phone) + '" data-s="' + esc((c.area || '') + (c.phone ? ' · ' + c.phone : '')) + '"><b>' + esc(titleCase(c.name || c.phone)) + '</b><span class="small muted">Client' + (c.area ? ' · ' + esc(c.area) : '') + '</span></button>'; })
          .concat(r[1].leads.filter(function (x) { return x.status !== 'won'; }).slice(0, 8).map(function (x) { return '<button class="att-row" data-act="ci-pick" data-k="l" data-id="' + x.id + '" data-n="' + esc(x.name || x.phone) + '" data-s="Lead · ' + esc(x.area) + '"><b>' + esc(titleCase(x.name || x.phone)) + '</b><span class="small muted">Lead · ' + esc(x.area || x.status) + '</span></button>'; }));
        if (q) rows.push('<button class="att-row" data-act="ci-pick" data-k="n" data-n="' + esc(q) + '"><b>➕ ' + esc(q) + '</b><span class="small muted">Someone new</span></button>');
        l.innerHTML = rows.join('') || '<div class="small muted" style="padding:8px">Type a name.</div>';
      }).catch(function () {});
    };
    var t; $('#ci-q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(load, 250); });
    load();
  }

  // ---- leads
  var LEAD_ST = [['new', 'New'], ['talking', 'Talking'], ['won', 'Won'], ['lost', 'Lost']];
  function leadsHead() {
    return '<div class="page-head" style="margin-top:-4px"><div class="seg">' + LEAD_ST.map(function (x) { return '<button data-act="lead-tab" data-t="' + x[0] + '" class="' + ((S.leadTab || 'new') === x[0] ? 'active' : '') + '">' + x[1] + ' <span class="cnt" data-lc="' + x[0] + '"></span></button>'; }).join('') + '</div>' +
      '<label class="search grow">' + ICON.search + '<input class="input" id="ld-q" type="search" placeholder="Search leads" value="' + esc(S.leadQ || '') + '"></label><button class="btn gold" data-act="lead-new">+ New lead</button></div>';
  }
  function loadLeads(el) {
    api('f_leads', { query: '&status=' + (S.leadTab || 'new') + '&q=' + encodeURIComponent(S.leadQ || '') }).then(function (d) {
      if (!el()) return;
      LEAD_ST.forEach(function (x) { var c = $('[data-lc="' + x[0] + '"]'); if (c) c.textContent = d.counts[x[0]] || ''; });
      S._leads = d.leads;
      el().innerHTML = d.leads.length ? '<div class="calls">' + d.leads.map(leadCard).join('') + '</div>' :
        '<div class="empty"><div class="big">' + ({ new: 'No new leads', talking: 'Nobody in talks', won: 'No leads won yet', lost: 'No lost leads' })[S.leadTab || 'new'] + '</div>' + ((S.leadTab || 'new') === 'new' ? 'Met someone who may buy? Tap <b>+ New lead</b>.' : '') + '</div>';
    }).catch(function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function leadCard(l) {
    var mv = l.status === 'new' ? [['talking', '💬 Talking'], ['won', '✓ Won'], ['lost', 'Lost']] : l.status === 'talking' ? [['won', '✓ Won'], ['lost', 'Lost']] : l.status === 'lost' ? [['new', 'Back to New']] : [];
    return '<div class="call-card lead-card"><div class="row"><button class="link-plain grow" data-act="lead-edit" data-id="' + l.id + '"><b>' + esc(titleCase(l.name || l.phone)) + '</b> <span class="badge ' + (l.status === 'won' ? 'ok' : l.status === 'lost' ? 'off' : 'low') + '">' + esc(LEAD_ST.filter(function (x) { return x[0] === l.status; })[0][1]) + '</span>' +
      '<div class="small muted">' + esc([l.phone, l.area, l.source].filter(Boolean).join(' · ')) + (isManager() && l.exec_name ? ' · 🧑‍💼 ' + esc(l.exec_name) : '') + ' · ' + esc(ago(l.updated_at)) + '</div></button></div>' +
      (l.note ? '<div class="call-why">' + esc(l.note) + '</div>' : '') +
      '<div class="call-btns">' + (l.phone ? '<a class="btn gold" href="' + esc(telLink(l.phone)) + '">📞 Call</a><a class="btn" target="_blank" rel="noopener" href="' + esc(waLink(l.phone)) + '">WhatsApp</a>' : '') + '<button class="btn" data-act="lead-checkin" data-id="' + l.id + '">📍 Check in</button></div>' +
      (mv.length ? '<div class="call-btns">' + mv.map(function (m) { return '<button class="btn' + (m[0] === 'won' ? ' ok-btn' : m[0] === 'lost' ? ' ghost' : '') + '" data-act="lead-move" data-id="' + l.id + '" data-s="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div>' :
        l.customer_id ? '<div class="call-btns"><button class="btn" data-act="cl-open" data-id="' + l.customer_id + '">Open client ›</button></div>' : '') + '</div>';
  }
  function leadModal(l) {
    l = l || { id: 0, name: '', phone: '', area: '', source: '', note: '', exec_id: isExec() ? S.user.id : null };
    var sp = splitPhone(l.phone || '');
    openModal(l.id ? 'Lead' : 'New lead', '<div class="err m-err hidden"></div><form id="ld-form"><label class="field"><span>Name</span><input class="input cap" name="name" value="' + esc(l.name) + '"' + (l.id ? '' : ' autofocus') + '></label>' +
      '<label class="field"><span>Mobile</span><div class="phone-row"><select class="input cc" name="cc">' + ccOptions(sp.iso) + '</select><input class="input" name="phone" type="tel" inputmode="tel" value="' + esc(sp.num) + '"></div></label>' +
      '<div class="grid2"><label class="field"><span>Area</span><input class="input" name="area" value="' + esc(l.area) + '" placeholder="e.g. Kakkanad"></label>' +
      '<label class="field"><span>Where from</span><input class="input" name="source" list="ld-src" value="' + esc(l.source) + '" placeholder="e.g. Walk-in"><datalist id="ld-src"><option value="Walk-in"><option value="Friend"><option value="Instagram"><option value="Event"><option value="Office visit"></datalist></label></div>' +
      (isManager() ? '<label class="field"><span>Sales executive</span><select class="input" name="exec_id"><option value="0">Nobody</option>' + (S.execs || []).map(function (x) { return '<option value="' + x.id + '"' + (l.exec_id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' : '') +
      '<label class="field"><span>Note</span><textarea class="input" name="note" rows="2" maxlength="500" placeholder="What do they want?">' + esc(l.note) + '</textarea></label>' +
      '<div class="modal-foot"><button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold big" type="submit">Save lead</button></div></form>');
    $('#ld-form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target;
      var body = { id: l.id, name: titleCase(f.name.value), phone: f.phone.value.trim() ? joinPhone(f.cc.value, f.phone.value) : '', area: f.area.value.trim(), source: f.source.value.trim(), note: f.note.value.trim() };
      if (f.exec_id) body.exec_id = parseInt(f.exec_id.value, 10);
      api('f_lead_save', { body: body }).then(function () { closeModal(); toast('Lead saved.'); if (S.view === 'clients') loadClients(); }).catch(function (er) { modalErr(er.message); });
    });
  }

  // ---- quotations
  function quoteMake() {
    if (!S.customer || !S.customer.phone) { toast('Add the customer first, so you can send them the quotation.'); customerModal(); return; }
    openModal('Make a quotation', '<div class="err m-err hidden"></div><p style="margin-top:0">For <b>' + esc(titleCase(S.customer.name || S.customer.phone)) + '</b> · <b class="num">' + inr(cartTotals().total) + '</b></p>' +
      '<div class="field"><span>Price valid for</span><div class="chips wrap">' + [[3, '3 days'], [7, '1 week'], [15, '15 days'], [30, '1 month']].map(function (x) { return '<button class="chip' + (x[0] === 7 ? ' active' : '') + '" data-act="qv-days" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<label class="field"><span>Note on the quotation (optional)</span><input class="input" id="qv-note" maxlength="300" placeholder="e.g. Free gift wrapping"></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="qv-save">📄 Save quotation</button></div>');
    S._qDays = 7;
  }
  function quoteSave() {
    var t = cartTotals(), c = S.customer;
    var body = { store_id: curStoreId(), customer: { name: c.name, phone: c.phone }, exec_id: isExec() ? S.user.id : (S.exec || 0), valid_days: S._qDays || 7, note: $('#qv-note').value.trim(),
      items: cartLines().map(function (l) { return { product_id: l.product_id > 0 ? l.product_id : 0, name: l.name, qty: l.qty, price: l.price }; }),
      subtotal: t.subtotal, discount: (t.discount || 0) + (t.coupon || 0), vat: t.vat, total: t.total };
    api('f_quote_save', { body: body }).then(function (d) {
      S.cart = []; S.discount = null; S.customer = null; S.coupon = null; S.exec = null; S.quoteId = null;
      if (S.view === 'sell') { updateTileCounts(); renderCart(); }
      quoteModal(d.quote, true);
    }).catch(function (er) { modalErr(er.message); });
  }
  function quoteText(q) {
    return 'Hello ' + titleCase(q.name || '') + ', here is your quotation ' + q.quote_no + ' from ' + (S.settings.store_name || 'FOMAXO') + ':\n' +
      q.items.map(function (i) { return '• ' + shortName(i.name) + (i.variant ? ' ' + i.variant : '') + ' × ' + i.qty + ' = ' + inr(i.price * i.qty); }).join('\n') +
      (q.discount ? '\nDiscount: −' + inr(q.discount) : '') + '\n*Total: ' + inr(q.total) + '*\nValid until ' + niceDate(q.valid_until + ' 00:00:00').split(',')[0] + '.' + (q.note ? '\n' + q.note : '') +
      (q.url ? '\n\nOpen or download your quotation (PDF):\n' + q.url : '') + '\nReply here to confirm. Thank you!';
  }
  function quoteModal(q, fresh) {
    S._quote = q;
    var st = q.status, stTxt = { open: 'Open', sold: 'Sold', lost: 'Lost', expired: 'Expired' }[st] || st;
    openModal('Quotation ' + q.quote_no, (fresh ? '<div class="note ok-note">✓ Quotation saved. Send it to the customer now.</div>' : '') +
      '<div class="q-head"><div class="grow"><b>' + esc(titleCase(q.name || '')) + '</b><div class="small muted">' + esc(q.phone || '') + ' · valid until ' + esc(niceDate(q.valid_until + ' 00:00:00').split(',')[0]) + (q.exec_name ? ' · ' + esc(q.exec_name) : '') + '</div></div><span class="badge ' + (st === 'sold' ? 'ok' : st === 'open' ? 'low' : 'off') + '">' + stTxt + '</span></div>' +
      '<div class="q-btns">' + (q.phone ? '<a class="btn gold big" target="_blank" rel="noopener" href="' + esc(waLink(q.phone, quoteText(q))) + '">📤 Send on WhatsApp</a>' : '') +
      (q.url ? '<button class="btn" data-act="q-pdf">⬇ Download PDF</button><button class="btn" data-act="q-copy">🔗 Copy link</button>' : '') + '<button class="btn" data-act="q-print">🖨 Print (receipt printer)</button></div>' +
      (q.url && S.online ? '<div class="rframe-wrap"><iframe class="rframe" id="qframe" src="' + esc('quote.php?t=' + encodeURIComponent(q.token) + '&embed=1&theme=' + (isDark() ? 'dark' : 'light')) + '" title="Quotation"></iframe></div>' : '<div class="q-items">' + q.items.map(function (i) { return '<div class="list-row"><span>' + esc(shortName(i.name)) + ' <span class="muted">' + esc(i.variant || '') + '</span> × ' + i.qty + '</span><span class="num">' + (i.list ? '<s class="muted">' + money(i.list * i.qty) + '</s> ' : '') + money(i.price * i.qty) + '</span></div>'; }).join('') +
      (q.discount ? '<div class="list-row"><span>Discount</span><span class="num">−' + money(q.discount) + '</span></div>' : '') + '<div class="list-row"><b>Total</b><b class="num">' + inr(q.total) + '</b></div></div>') +
      (q.note && !q.url ? '<p class="small muted">' + esc(q.note) + '</p>' : '') +
      (st === 'sold' ? '<p>Sold as <b>' + esc(q.receipt_no) + '</b>.</p>' : '') +
      (st === 'open' || st === 'expired' ? '<div class="modal-foot"><button class="btn ghost" data-act="q-lost">Mark lost</button><button class="btn ok-btn big" data-act="q-sell">🛍 Turn into sale</button></div>' : st === 'lost' ? '<div class="modal-foot"><button class="btn" data-act="q-reopen">Open again</button></div>' : ''), { wide: true });
    var fr = $('#qframe');
    if (fr) {
      var fit = function () { try { var d = fr.contentDocument, sh = d && d.querySelector('.sheet'); if (sh) fr.style.height = Math.ceil(sh.getBoundingClientRect().bottom + d.defaultView.scrollY + 6) + 'px'; } catch (e) { /* ignore */ } };
      fr.addEventListener('load', function () { fit(); setTimeout(fit, 400); setTimeout(fit, 1200); });
    }
  }
  function quoteSell(q) {
    S.cart = q.items.map(function (i) {
      if (i.product_id > 0 && productById(i.product_id)) { var p = productById(i.product_id); return { product_id: i.product_id, qty: i.qty, deal: i.price !== p.price ? i.price : null, dealSrc: i.price !== p.price ? 'quote' : null }; }
      return { product_id: -(Date.now() % 1e9) - Math.floor(Math.random() * 1000), name: i.name, variant: '', price: i.price, qty: i.qty };
    });
    S.customer = { phone: q.phone, name: q.name, email: '', tier: null, prices: null, exec_id: q.exec_id };
    if (!isExec() && q.exec_id && execById(q.exec_id)) S.exec = q.exec_id;
    S.quoteId = q.id; closeModal(); S.view = 'sell'; renderView(); setCartOpen(true);
    toast('Quotation ' + q.quote_no + ' is in the bag. Tap PAY.');
  }
  function quotesHead() {
    return '<div class="page-head" style="margin-top:-4px"><div class="seg">' + [['open', 'Open'], ['sold', 'Sold'], ['lost', 'Lost']].map(function (x) { return '<button data-act="q-tab" data-t="' + x[0] + '" class="' + ((S.quoteTab || 'open') === x[0] ? 'active' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="spacer"></div><button class="btn gold" data-act="nav" data-view="sell">+ New quotation</button></div><p class="small muted" style="margin:-4px 0 12px">To make one: put products in the bag, add the customer, then tap <b>📄 Quotation</b>.</p>';
  }
  function loadQuotes(el) {
    api('f_quotes', { query: '&status=' + (S.quoteTab || 'open') + (isManager() && S.clientExec && S.clientExec !== 'none' ? '&exec=' + S.clientExec : '') }).then(function (d) {
      if (!el()) return;
      S._quotes = d.quotes;
      el().innerHTML = d.quotes.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Quotation</th><th>Customer</th><th class="hide-sm">Valid until</th><th class="r">Total</th></tr></thead><tbody>' + d.quotes.map(function (q) {
        return '<tr class="click" data-act="q-open" data-id="' + q.id + '"><td><b>' + esc(q.quote_no) + '</b><div class="small muted">' + esc(ago(q.created_at)) + (isManager() && q.exec_name ? ' · ' + esc(q.exec_name) : '') + '</div></td><td>' + esc(titleCase(q.name || q.phone)) + (q.status === 'expired' ? ' <span class="badge off">Expired</span>' : '') + '</td><td class="hide-sm">' + esc(niceDate(q.valid_until + ' 00:00:00').split(',')[0]) + '</td><td class="r num">' + money(q.total) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">No quotations here</div>Put products in the bag, add the customer, then tap <b>📄 Quotation</b>.</div>';
    }).catch(function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  // ---- money owed by clients
  function dueLbl(d) {
    if (d.status === 'paid') return '<span class="badge ok">Paid ' + esc(ago(d.closed_at)) + '</span>';
    var days = Math.round((new Date(d.due_date + 'T00:00:00') - new Date(addDays(0) + 'T00:00:00')) / 86400000);
    return days < 0 ? '<span class="badge out">Late ' + (-days) + ' day' + (days === -1 ? '' : 's') + '</span>' : days === 0 ? '<span class="badge low">Due today</span>' : '<span class="badge">In ' + days + ' day' + (days === 1 ? '' : 's') + '</span>';
  }
  function remindText(d) {
    return 'Hello ' + titleCase(d.name) + ', a gentle reminder from ' + (S.settings.store_name || 'FOMAXO') + ': ' + inr(d.left) + ' is due' + (d.note ? ' for ' + d.note : '') + '.' +
      (S.settings.store_upi ? ' You can pay by UPI to ' + S.settings.store_upi + '.' : '') + ' Thank you!' + (isExec() ? ' – ' + S.user.name : '');
  }
  function dueCard(d) {
    return '<div class="call-card due-card' + (d.status === 'open' && d.due_date < addDays(0) ? ' late' : '') + '"><div class="row"><button class="link-plain grow" data-act="cl-open" data-id="' + d.customer_id + '"><b>' + esc(titleCase(d.name)) + '</b> ' + dueLbl(d) +
      '<div class="small muted">' + esc([d.phone, d.area].filter(Boolean).join(' · ')) + (isManager() && d.exec_name ? ' · 🧑‍💼 ' + esc(d.exec_name) : '') + '</div></button><div class="due-amt"><b class="num">' + inr(d.left) + '</b>' + (d.paid ? '<span class="small muted">of ' + money(d.amount) + '</span>' : '') + '</div></div>' +
      (d.note || d.receipt_no ? '<div class="call-why">' + esc(d.note || '') + (d.receipt_no ? ' · ' + esc(d.receipt_no) : '') + '</div>' : '') +
      (d.status === 'open' ? '<div class="call-btns"><button class="btn ok-btn" data-act="due-paid" data-id="' + d.id + '">✓ Got money</button>' + (d.phone ? '<a class="btn" target="_blank" rel="noopener" data-act="due-remind" data-id="' + d.id + '" href="' + esc(waLink(d.phone, remindText(d))) + '">💬 Remind</a><a class="btn" href="' + esc(telLink(d.phone)) + '">📞</a>' : '') + '<button class="btn ghost" data-act="due-later" data-id="' + d.id + '">Later</button></div>' +
        (d.reminded ? '<div class="small muted" style="margin-top:6px">Reminded ' + d.reminded + '× · last ' + esc(ago(d.reminded_at)) + '</div>' : '') : '') + '</div>';
  }
  function loadDues(el) {
    api('f_dues', { query: '&tab=' + (S.dueTab || 'open') + (isManager() && S.clientExec && S.clientExec !== 'none' ? '&exec=' + S.clientExec : '') }).then(function (d) {
      if (!el()) return;
      S._dues = d.dues;
      el().innerHTML = '<div class="kpis kpis3"><div class="kpi gold"><div class="k-label">Clients owe</div><div class="k-val num">' + inr(d.owed) + '</div><div class="small muted">' + d.count + ' open</div></div>' +
        '<div class="kpi' + (d.due_now ? ' low' : '') + '"><div class="k-label">Due now</div><div class="k-val num">' + inr(d.due_now) + '</div><div class="small muted">today or late</div></div></div>' +
        (d.dues.length ? '<div class="calls">' + d.dues.map(dueCard).join('') + '</div>' : '<div class="empty"><div class="big">' + ((S.dueTab || 'open') === 'open' ? 'Nobody owes money 👍' : 'Nothing paid yet') + '</div>' + ((S.dueTab || 'open') === 'open' ? 'When a client will pay later, open the client and tap <b>💰 Owes money</b>.' : '') + '</div>');
    }).catch(function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function dueNewModal(c) {
    openModal('Money owed · ' + titleCase(c.name || c.phone), '<div class="err m-err hidden"></div><label class="field"><span>Amount still to pay (₹)</span><input class="input big-in" id="du-amt" type="number" inputmode="decimal" min="1" placeholder="e.g. 1500" autofocus></label>' +
      '<div class="field"><span>Pay by</span><div class="chips wrap">' + [[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week'], [30, 'In a month']].map(function (w) { return '<button class="chip' + (w[0] === 7 ? ' active' : '') + '" data-act="du-day" data-v="' + addDays(w[0]) + '">' + w[1] + '</button>'; }).join('') + '</div><input class="input" type="date" id="du-date" value="' + addDays(7) + '" style="margin-top:8px"></div>' +
      '<label class="field"><span>For what (optional)</span><input class="input" id="du-note" maxlength="200" placeholder="e.g. Balance for gift order"></label>' +
      '<p class="small muted">You get a reminder on My day when it is due, with a WhatsApp message ready to send.</p>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="du-save" data-id="' + c.id + '">Save</button></div>');
  }
  function duePaidModal(d) {
    openModal('Money received · ' + titleCase(d.name), '<div class="err m-err hidden"></div><p style="margin-top:0">Still to pay: <b class="num">' + inr(d.left) + '</b></p>' +
      '<label class="field"><span>Amount received (₹)</span><input class="input big-in" id="dp-amt" type="number" inputmode="decimal" min="1" value="' + (d.left / 100) + '"></label>' +
      '<div class="field"><span>How</span><div class="chips wrap" id="dp-m">' + [['cash', '💵 Cash'], ['upi', '📱 UPI'], ['card', '💳 Card'], ['bank', '🏦 Bank']].map(function (m, i) { return '<button class="chip' + (i === 0 ? ' active' : '') + '" data-act="dp-m" data-v="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div>' +
      '<div id="dp-next" class="field hidden"><span>When will they pay the rest?</span><input class="input" type="date" id="dp-date" value="' + addDays(7) + '"></div>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn ok-btn big" data-act="dp-save" data-id="' + d.id + '">✓ Save</button></div>');
    S._dpM = 'cash';
    $('#dp-amt').addEventListener('input', function (e) { $('#dp-next').classList.toggle('hidden', toFils(e.target.value) >= d.left); });
  }

  // ---- visits list (Clients → Visits)
  function loadVisits(el) {
    api('f_visits', { query: '&from=' + addDays(-6) + '&to=' + addDays(0) + (isManager() && S.clientExec && S.clientExec !== 'none' ? '&exec=' + S.clientExec : '') }).then(function (d) {
      if (!el()) return;
      var day = '';
      el().innerHTML = d.visits.length ? '<div class="card visit-list">' + d.visits.map(function (v) {
        var vd = v.created_at.slice(0, 10), h = vd !== day ? '<h3 class="set-h">' + (vd === addDays(0) ? 'Today' : vd === addDays(-1) ? 'Yesterday' : esc(niceDate(v.created_at).split(',')[0])) + '</h3>' : '';
        day = vd;
        return h + '<div class="list-row visit-row"><span class="v-time num">' + niceTime(v.created_at) + '</span><span class="grow"><b>' + esc(titleCase(v.name)) + '</b>' + (v.area ? ' <span class="small muted">' + esc(v.area) + '</span>' : '') +
          (v.note ? '<div class="small">' + esc(v.note) + '</div>' : '') + '<div class="small muted">' + (isManager() ? '🧑‍💼 ' + esc(v.user_name) + ' · ' : '') + (v.lat != null ? '<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + v.lat + ',' + v.lng + '">📍 On map</a>' : 'No location') + '</div></span>' +
          (isManager() ? '<button class="btn sm" data-act="route-open" data-id="' + v.user_id + '" data-day="' + vd + '">Route</button>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty"><div class="big">No visits in the last 7 days</div>At a client, tap <b>📍 Check in</b>.</div>';
    }).catch(function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  // ---- My day: field numbers for the executive
  function loadMyField(uid, mine) {
    api('f_myfield', { query: mine ? '' : '&user=' + uid }).then(function (d) {
      var el = $('#field-card'); if (!el) return;
      var p = d.payout;
      var bo = d.boost || {}, badges = [];
      if (bo.streak >= 2) badges.push('🔥 ' + bo.streak + ' days on time');
      if (bo.visits_today) badges.push('📍 ' + bo.visits_today + ' visit' + (bo.visits_today === 1 ? '' : 's') + ' today');
      if (bo.km >= 0.5) badges.push('👣 ' + bo.km + ' km today');
      if (bo.rating) badges.push('⭐ ' + bo.rating + ' rating');
      var boost = bo.rank ? '<div class="boost"><div class="boost-top"><div class="boost-rank">#' + bo.rank + '<small>of ' + bo.of + '</small></div><div class="grow"><b>' + (bo.rank === 1 ? '🏆 You are #1 this month!' : 'You are #' + bo.rank + ' this month') + '</b>' +
        '<div class="small">' + (bo.rank > 1 ? 'Sell <b class="num">' + inr(bo.gap) + '</b> more to reach #' + (bo.rank - 1) + '.' : 'Keep going, stay on top.') + '</div></div>' +
        (mine ? '<button class="btn sm gold" data-act="route-open" data-id="' + uid + '">🗺 My route</button>' : '') + '</div>' +
        (badges.length ? '<div class="badges">' + badges.map(function (b) { return '<span class="bdg">' + esc(b) + '</span>'; }).join('') + '</div>' : '') + '</div>' : '';
      el.innerHTML = boost + '<div class="field-row">' +
        (mine ? '<button class="pchoice slim" data-act="ci-open"><span class="pi">📍</span><b>Check in</b><small>' + d.visits.length + ' today</small></button>' : '<div class="pchoice slim"><span class="pi">📍</span><b>' + d.visits.length + ' visits</b><small>today</small></div>') +
        '<button class="pchoice slim" data-act="nav" data-view="clients" data-ctab="leads"><span class="pi">🌱</span><b>Leads</b><small>' + d.leads + ' open</small></button>' +
        '<button class="pchoice slim" data-act="nav" data-view="clients" data-ctab="quotes"><span class="pi">📄</span><b>Quotes</b><small>' + d.quotes + ' open</small></button>' +
        '<button class="pchoice slim' + (d.owed ? ' owe' : '') + '" data-act="nav" data-view="clients" data-ctab="money"><span class="pi">💰</span><b>' + (d.owed ? inr(d.owed) : 'Money') + '</b><small>' + (d.owed ? 'to collect' : 'nobody owes') + '</small></button></div>' +
        (d.dues.length ? '<div class="card"><div class="row" style="margin-bottom:6px"><h3 class="grow" style="margin:0">Money to collect today</h3></div>' + d.dues.map(dueCard).join('') + '</div>' : '') +
        (p && (p.commission || p.is_paid) ? '<div class="payout-line">' + (p.is_paid ? '✓ Commission for ' + monthName(p.month) + ' paid: <b class="num">' + inr(p.paid) + '</b> on ' + esc(niceDate(p.paid_at).split(',')[0]) :
          'Commission for ' + monthName(p.month) + ': <b class="num">' + inr(p.commission) + '</b> · <span class="low-text">not paid yet</span>') + '</div>' : '');
      S._dues = (S._dues || []).concat(d.dues);
    }).catch(function () { /* offline */ });
  }
  function monthName(ym) { var d = new Date(ym + '-01T12:00:00'); return d.toLocaleString('en-IN', { month: 'long' }); }

  // ---- commission payout sheet (owner)
  // ---- leave requests, expense claims, product catalogues
  var LEAVE_KIND = { leave: 'Leave', sick: 'Sick leave', half: 'Half day' };
  var EXP_KIND = { fuel: '⛽ Fuel', travel: '🚌 Travel', food: '🍽 Food', other: '🧾 Other' };
  var ST_TXT = { pending: 'Waiting', approved: 'Approved', rejected: 'Not approved' };
  function stBadge(st) { return '<span class="badge ' + (st === 'approved' ? 'ok' : st === 'pending' ? 'low' : 'off') + '">' + ST_TXT[st] + '</span>'; }
  function dayShort(d) { return niceDate(d + ' 00:00:00').split(',')[0]; }
  function leaveDays(l) { return l.kind === 'half' ? dayShort(l.from) + ' · half day' : l.from === l.to ? dayShort(l.from) : dayShort(l.from) + ' to ' + dayShort(l.to) + ' · ' + l.days + ' days'; }
  function attExtrasRow(a) {
    var lv = a.leave || {}, nx = lv.next;
    return (lv.today ? '<div class="att-leave">🌴 On ' + (lv.today === 'half' ? 'half-day leave' : 'leave') + ' today</div>' : nx && nx.from > addDays(0) ? '<div class="att-leave">🌴 ' + (nx.status === 'approved' ? 'Leave' : 'Leave asked') + ': ' + esc(nx.from === nx.to ? dayShort(nx.from) : dayShort(nx.from) + ' to ' + dayShort(nx.to)) + (nx.status === 'pending' ? ' · waiting' : ' · approved') + '</div>' : '') +
      '<div class="att-more"><button class="btn sm" data-act="lv-open">🌴 Leave</button><button class="btn sm" data-act="ex-open">🧾 Expense claim</button></div>';
  }

  function leaveModal() {
    S._lvKind = 'leave';
    openModal('My leave', '<div class="err m-err hidden"></div><div class="field"><span>What kind</span><div class="chips wrap">' + Object.keys(LEAVE_KIND).map(function (k) { return '<button class="chip' + (k === 'leave' ? ' active' : '') + '" data-act="lv-kind" data-v="' + k + '">' + LEAVE_KIND[k] + '</button>'; }).join('') + '</div></div>' +
      '<div class="grid2"><label class="field"><span>From</span><input class="input" type="date" id="lv-from" value="' + addDays(1) + '" min="' + addDays(-7) + '"></label><label class="field" id="lv-to-f"><span>To</span><input class="input" type="date" id="lv-to" value="' + addDays(1) + '" min="' + addDays(-7) + '"></label></div>' +
      '<label class="field"><span>Reason (optional)</span><input class="input" id="lv-why" maxlength="300" placeholder="e.g. Family function"></label>' +
      '<button class="btn gold big block" data-act="lv-save">Send to manager</button><h3 class="set-h">My requests</h3><div id="lv-list"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    $('#lv-from').addEventListener('change', function (e) { if ($('#lv-to').value < e.target.value) $('#lv-to').value = e.target.value; });
    loadMyLeaves();
  }
  function loadMyLeaves() {
    api('x_leaves').then(function (d) {
      var el = $('#lv-list'); if (!el) return;
      el.innerHTML = d.leaves.length ? d.leaves.map(function (l) {
        return '<div class="list-row"><span><b>' + esc(leaveDays(l)) + '</b> ' + stBadge(l.status) + '<div class="small muted">' + esc(LEAVE_KIND[l.kind]) + (l.reason ? ' · ' + esc(l.reason) : '') + (l.reply ? ' · ' + esc(l.decided_by) + ': ' + esc(l.reply) : '') + '</div></span>' +
          (l.status === 'pending' ? '<button class="btn sm ghost" data-act="lv-cancel" data-id="' + l.id + '">Cancel</button>' : '') + '</div>';
      }).join('') : '<p class="small muted">No leave asked yet.</p>';
    }).catch(function (e) { var el = $('#lv-list'); if (el) el.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }

  function expenseModal() {
    S._exKind = 'fuel'; S._exPhoto = '';
    openModal('Expense claim', '<div class="err m-err hidden"></div><div class="field"><span>For</span><div class="chips wrap">' + Object.keys(EXP_KIND).map(function (k) { return '<button class="chip' + (k === 'fuel' ? ' active' : '') + '" data-act="ex-kind" data-v="' + k + '">' + EXP_KIND[k] + '</button>'; }).join('') + '</div></div>' +
      '<div class="grid2"><label class="field"><span>Amount on the bill (₹)</span><input class="input big-in" id="ex-amt" type="number" inputmode="decimal" min="1" step="0.01" placeholder="0"></label><label class="field"><span>Bill date</span><input class="input" type="date" id="ex-day" value="' + addDays(0) + '" max="' + addDays(0) + '"></label></div>' +
      '<label class="field" id="ex-km-f"><span>Kilometres (optional)</span><input class="input" id="ex-km" type="number" inputmode="numeric" min="0" placeholder="e.g. 42"></label>' +
      '<label class="field"><span>Note (optional)</span><input class="input" id="ex-note" maxlength="300" placeholder="e.g. Visit to Kakkanad clients"></label>' +
      '<img id="ex-prev" class="bill-prev hidden" alt=""><label class="btn block big">📷 Photo of the bill<input type="file" id="ex-photo" accept="image/*" capture="environment" hidden></label>' +
      '<button class="btn gold big block" data-act="ex-save" style="margin-top:10px">Send to manager</button><h3 class="set-h">My claims</h3><div id="ex-list"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    $('#ex-photo').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var w = Math.min(900, img.width), h = Math.round(img.height * w / img.width), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
        S._exPhoto = cv.toDataURL('image/jpeg', 0.6);
        var pv = $('#ex-prev'); pv.src = S._exPhoto; pv.classList.remove('hidden');
      };
      img.src = url;
    });
    loadMyExpenses();
  }
  function expRow(x, mgr) {
    return '<div class="list-row exp-row"><span><b class="num">' + inr(x.amount) + '</b> ' + stBadge(x.status) + (mgr ? ' <b>' + esc(x.name) + '</b>' : '') +
      '<div class="small muted">' + EXP_KIND[x.kind] + ' · ' + esc(dayShort(x.day)) + (x.km ? ' · ' + x.km + ' km' : '') + (x.note ? ' · ' + esc(x.note) : '') + (x.reply ? ' · ' + esc(x.reply) : '') + '</div></span>' +
      '<span class="row">' + (x.has_photo ? '<button class="btn sm" data-act="ex-bill" data-id="' + x.id + '">🧾 Bill</button>' : '') +
      (mgr && x.status === 'pending' ? '<button class="btn sm ok-btn" data-act="ex-ok" data-id="' + x.id + '">✓ Approve</button><button class="btn sm ghost" data-act="ex-no" data-id="' + x.id + '">No</button>' : '') +
      (!mgr && x.status === 'pending' ? '<button class="btn sm ghost" data-act="ex-cancel" data-id="' + x.id + '">Cancel</button>' : '') + '</span></div>';
  }
  function loadMyExpenses() {
    api('x_expenses').then(function (d) {
      var el = $('#ex-list'); if (!el) return;
      el.innerHTML = (d.expenses.length ? '<p class="small muted" style="margin-top:0">Approved: <b class="num">' + inr(d.sum.approved) + '</b> · waiting: <b class="num">' + inr(d.sum.pending) + '</b>. Approved claims are paid with your monthly commission.</p>' + d.expenses.map(function (x) { return expRow(x); }).join('') : '<p class="small muted">No claims yet.</p>');
    }).catch(function (e) { var el = $('#ex-list'); if (el) el.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }

  // Manager: requests waiting for a decision, at the top of Team → Attendance
  function loadApprovals() {
    var box = $('#att-approve'); if (!box) return;
    Promise.all([api('x_leaves', { query: '&status=pending' }), api('x_expenses')]).then(function (r) {
      box = $('#att-approve'); if (!box) return;
      var lv = r[0].leaves, ex = r[1].expenses.filter(function (x) { return x.status === 'pending'; });
      S._exList = r[1].expenses;
      box.innerHTML = (lv.length || ex.length ? '<div class="card approve-card"><h3 class="set-h" style="margin-top:0">Waiting for you</h3>' +
        lv.map(function (l) {
          return '<div class="list-row"><span><b>🌴 ' + esc(l.name) + '</b> · ' + esc(leaveDays(l)) + '<div class="small muted">' + esc(LEAVE_KIND[l.kind]) + (l.reason ? ' · ' + esc(l.reason) : '') + '</div></span>' +
            '<span class="row"><button class="btn sm ok-btn" data-act="lv-ok" data-id="' + l.id + '">✓ Approve</button><button class="btn sm ghost" data-act="lv-no" data-id="' + l.id + '">No</button></span></div>';
        }).join('') + ex.map(function (x) { return expRow(x, true); }).join('') + '</div>' : '') +
        '<div class="row" style="justify-content:flex-end;gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="btn sm" data-act="lv-all">🌴 All leave</button><button class="btn sm" data-act="ex-all">🧾 All expenses</button></div>';
    }).catch(function () { /* the list below still works */ });
  }
  function allLeavesModal() {
    openModal('Leave', '<div class="status-line"><span class="spinner"></span> Loading…</div>');
    api('x_leaves').then(function (d) {
      setModalBody(d.leaves.length ? d.leaves.map(function (l) {
        return '<div class="list-row"><span><b>' + esc(l.name) + '</b> · ' + esc(leaveDays(l)) + ' ' + stBadge(l.status) + '<div class="small muted">' + esc(LEAVE_KIND[l.kind]) + (l.reason ? ' · ' + esc(l.reason) : '') + (l.decided_by ? ' · ' + esc(l.decided_by) : '') + '</div></span>' +
          (l.status === 'pending' ? '<span class="row"><button class="btn sm ok-btn" data-act="lv-ok" data-id="' + l.id + '">✓</button><button class="btn sm ghost" data-act="lv-no" data-id="' + l.id + '">No</button></span>' : '<button class="link-btn small" data-act="lv-undo" data-id="' + l.id + '">Undo</button>') + '</div>';
      }).join('') : '<p class="muted">No leave asked in the last 2 months.</p>');
    }).catch(function (e) { setModalBody('<p class="err">' + esc(e.message) + '</p>'); });
  }
  function allExpensesModal(month) {
    month = month || addDays(0).slice(0, 7);
    var opts = []; for (var i = 0; i < 6; i++) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); var v = ymd(d).slice(0, 7); opts.push('<option value="' + v + '"' + (v === month ? ' selected' : '') + '>' + d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }) + '</option>'); }
    openModal('Expense claims', '<select class="input" id="exm-m" style="margin-bottom:12px">' + opts.join('') + '</select><div id="exm-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    $('#exm-m').addEventListener('change', function (e) { allExpensesModal(e.target.value); });
    api('x_expenses', { query: '&month=' + month }).then(function (d) {
      var b = $('#exm-body'); if (!b) return; S._exList = d.expenses; S._exMonth = month;
      b.innerHTML = d.expenses.length ? '<p class="small muted" style="margin-top:0">Approved <b class="num">' + inr(d.sum.approved) + '</b> · waiting <b class="num">' + inr(d.sum.pending) + '</b>. Approved claims are added to the payout sheet.</p>' + d.expenses.map(function (x) { return expRow(x, true); }).join('') : '<p class="muted">No claims this month.</p>';
    }).catch(function (e) { var b = $('#exm-body'); if (b) b.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }
  function decide(kind, id, status) {
    api(kind === 'lv' ? 'x_leave_decide' : 'x_expense_decide', { body: { id: id, status: status } }).then(function () {
      toast(status === 'approved' ? '✓ Approved.' : status === 'rejected' ? 'Not approved.' : 'Back to waiting.');
      if ($('#exm-body')) allExpensesModal(S._exMonth); else if ($('.modal') && $('.modal-head h2') && /^Leave$/.test($('.modal-head h2').textContent)) allLeavesModal();
      loadApprovals();
    }).catch(function (er) { toast(er.message, true); });
  }

  // ---- catalogue: the executive picks products, the client gets a link (photos, sizes, their prices) + PDF
  function catalogPick(client) {
    S._cat = { client: client || null, picked: {}, q: '' };
    openModal('Send a catalogue', '<div class="err m-err hidden"></div>' +
      (client ? '<p style="margin-top:0">For <b>' + esc(titleCase(client.name || client.phone)) + '</b>' + (client.prices_list && client.prices_list.length ? ' · their agreed prices are used' : '') + '</p>' :
        '<div class="grid2"><label class="field"><span>Client name</span><input class="input" id="cat-name" maxlength="100" placeholder="Optional"></label><label class="field"><span>WhatsApp number</span><input class="input" id="cat-phone" type="tel" inputmode="tel" placeholder="Optional"></label></div>') +
      '<label class="search">' + ICON.search + '<input class="input" id="cat-q" type="search" placeholder="Search products"></label>' +
      '<div class="row" style="margin:8px 0"><span class="small muted grow" id="cat-n">0 picked</span><button class="link-btn small" data-act="cat-all">Pick all shown</button></div>' +
      '<div id="cat-list" class="cat-list"></div>' +
      '<label class="field"><span>Note on the catalogue (optional)</span><input class="input" id="cat-note" maxlength="300" placeholder="e.g. New arrivals for your shop"></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="cat-save">📚 Make catalogue</button></div>');
    $('#cat-q').addEventListener('input', function (e) { S._cat.q = e.target.value; renderCatList(); });
    renderCatList();
  }
  function catPrice(p) {
    var c = S._cat.client, l = c && c.prices_list ? c.prices_list.filter(function (x) { return x.product_id === p.id; })[0] : null;
    return l ? l.price : p.price;
  }
  function renderCatList() {
    var q = (S._cat.q || '').trim().toLowerCase(), el = $('#cat-list'); if (!el) return;
    var list = S.products.filter(function (p) { return p.active && (!q || (p.name + ' ' + p.variant + ' ' + p.family).toLowerCase().indexOf(q) >= 0); }).slice(0, 200);
    S._cat.shown = list.map(function (p) { return p.id; });
    el.innerHTML = list.map(function (p) {
      var on = !!S._cat.picked[p.id], pr = catPrice(p);
      return '<button class="cat-row' + (on ? ' on' : '') + '" data-act="cat-tog" data-id="' + p.id + '"><span class="cat-ck">' + (on ? '✓' : '') + '</span>' + (p.image ? '<img src="' + esc(thumb(p.image, 120)) + '" alt="" onerror="this.remove()">' : '<span class="cl-ph">' + esc(shortName(p.name).charAt(0)) + '</span>') +
        '<span class="grow"><b>' + esc(shortName(p.name)) + '</b> <span class="muted">' + esc(p.variant) + '</span></span><span class="num">' + (pr < p.price ? '<s class="muted small">' + money(p.price) + '</s> ' : '') + money(pr) + '</span></button>';
    }).join('') || '<p class="small muted">No products found.</p>';
    $('#cat-n').textContent = Object.keys(S._cat.picked).length + ' picked';
  }
  function catalogSave() {
    var ids = Object.keys(S._cat.picked).map(Number), c = S._cat.client;
    if (!ids.length) { modalErr('Pick at least one product.'); return; }
    api('x_catalog_save', { body: { products: ids, customer_id: c ? c.id : 0, name: c ? '' : ($('#cat-name').value || '').trim(), phone: c ? '' : ($('#cat-phone').value || '').trim(),
      note: $('#cat-note').value.trim(), store_id: curStoreId(), exec_id: isExec() ? S.user.id : 0 } }).then(function (d) { catalogModal(d.catalog, true); if (S.view === 'clients' && S.clientTab === 'catalog') loadClients(); })
      .catch(function (er) { modalErr(er.message); });
  }
  function catalogText(c) {
    return 'Hello' + (c.name ? ' ' + titleCase(c.name) : '') + ', here is our catalogue from ' + (S.settings.store_name || 'FOMAXO') + ' (' + c.items.length + ' product' + (c.items.length === 1 ? '' : 's') + ', with photos and prices):\n' + c.url +
      (c.note ? '\n' + c.note : '') + '\nReply here to order. Thank you!';
  }
  function catalogModal(c, fresh) {
    S._catalog = c;
    openModal('Catalogue', (fresh ? '<div class="note ok-note">✓ Catalogue ready. Send it to the client now.</div>' : '') +
      '<div class="q-head"><div class="grow"><b>' + esc(titleCase(c.name || 'No name')) + '</b><div class="small muted">' + esc(c.phone || '') + (c.phone ? ' · ' : '') + c.items.length + ' products · ' + esc(ago(c.created_at)) + '</div></div></div>' +
      '<div class="q-btns">' + (c.phone ? '<a class="btn gold big" target="_blank" rel="noopener" href="' + esc(waLink(c.phone, catalogText(c))) + '">📤 Send on WhatsApp</a>' : '<a class="btn gold big" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(catalogText(c)) + '">📤 Send on WhatsApp</a>') +
      '<button class="btn" data-act="cat-pdf">⬇ Download PDF</button><button class="btn" data-act="cat-copy">🔗 Copy link</button></div>' +
      (S.online ? '<div class="rframe-wrap"><iframe class="rframe" id="catframe" src="' + esc('catalog.php?t=' + encodeURIComponent(c.token) + '&embed=1&theme=' + (isDark() ? 'dark' : 'light')) + '" title="Catalogue"></iframe></div>' : ''), { wide: true });
    var fr = $('#catframe');
    if (fr) {
      var fit = function () { try { var d = fr.contentDocument, sh = d && d.querySelector('.sheet'); if (sh) fr.style.height = Math.ceil(sh.getBoundingClientRect().bottom + d.defaultView.scrollY + 6) + 'px'; } catch (e) { /* ignore */ } };
      fr.addEventListener('load', function () { fit(); setTimeout(fit, 500); setTimeout(fit, 1500); });
    }
  }
  function loadCatalogs(el) {
    api('x_catalogs', { query: isManager() && S.clientExec && S.clientExec !== 'none' ? '&exec=' + S.clientExec : '' }).then(function (d) {
      if (!el()) return;
      S._catalogs = d.catalogs;
      el().innerHTML = d.catalogs.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Sent to</th><th class="r">Products</th></tr></thead><tbody>' + d.catalogs.map(function (c) {
        return '<tr class="click" data-act="cat-open" data-id="' + c.id + '"><td><b>' + esc(titleCase(c.name || c.phone || 'No name')) + '</b><div class="small muted">' + esc(ago(c.created_at)) + (isManager() && c.exec_name ? ' · ' + esc(c.exec_name) : '') + '</div></td><td class="r num">' + c.items.length + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">No catalogues sent yet. Tap <b>+ New catalogue</b>, pick products and send the link on WhatsApp.</div>';
    }).catch(function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function payoutModal(month) {
    month = month || addDays(0).slice(0, 7);
    var opts = []; for (var i = 0; i < 6; i++) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); var v = ymd(d).slice(0, 7); opts.push('<option value="' + v + '"' + (v === month ? ' selected' : '') + '>' + d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }) + '</option>'); }
    openModal('Commission payout', '<select class="input" id="po-m" style="margin-bottom:12px">' + opts.join('') + '</select><div id="po-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    $('.modal').classList.add('wide');
    $('#po-m').addEventListener('change', function (e) { loadPayouts(e.target.value); });
    loadPayouts(month);
  }
  function loadPayouts(month) {
    S._poMonth = month;
    api('f_payouts', { query: '&month=' + month }).then(function (d) {
      var b = $('#po-body'); if (!b) return;
      S._po = d.rows;
      var tot = 0, paid = 0, exp = 0; d.rows.forEach(function (r) { tot += r.to_pay; paid += r.paid; exp += r.expenses; });
      b.innerHTML = '<div class="table-wrap"><table class="tbl"><thead><tr><th>Sales executive</th><th class="r hide-sm">Sold</th><th class="r hide-sm">Commission</th><th class="r hide-sm">Expenses</th><th class="r">To pay</th><th class="r">Paid</th></tr></thead><tbody>' + d.rows.map(function (r) {
        var more = r.is_paid && r.to_pay > r.paid ? r.to_pay - r.paid : 0;
        return '<tr><td><b>' + esc(r.name) + '</b><div class="small muted">' + r.sales + ' sale' + (r.sales === 1 ? '' : 's') + ' · ' + r.commission_pct + '%</div><div class="small muted show-sm">' + money(r.commission) + ' commission' + (r.expenses ? ' + ' + money(r.expenses) + ' expenses' : '') + '</div></td><td class="r num hide-sm">' + money(r.total) + '</td><td class="r num hide-sm">' + money(r.commission) + '</td><td class="r num hide-sm">' + (r.expenses ? money(r.expenses) + '<div class="small muted">' + r.expense_count + ' bill' + (r.expense_count === 1 ? '' : 's') + '</div>' : '—') + '</td><td class="r num"><b>' + money(r.to_pay) + '</b></td><td class="r">' +
          (r.is_paid ? '<span class="ok-text">✓ ' + money(r.paid) + '</span><div class="small muted">' + esc(niceDate(r.paid_at).split(',')[0]) + (r.paid_note ? ' · ' + esc(r.paid_note) : '') + '</div>' + (more ? '<div class="small low-text">' + money(more) + ' more</div>' : '') + '<button class="link-btn small" data-act="po-undo" data-id="' + r.user_id + '">Undo</button>' :
            r.to_pay ? '<button class="btn sm ok-btn" data-act="po-pay" data-id="' + r.user_id + '">Mark paid</button>' : '<span class="muted">—</span>') + '</td></tr>';
      }).join('') + '<tr class="tot"><td><b>Total</b></td><td class="hide-sm"></td><td class="hide-sm"></td><td class="r num hide-sm">' + money(exp) + '</td><td class="r num"><b>' + money(tot) + '</b></td><td class="r num">' + money(paid) + '</td></tr></tbody></table></div>' +
        '<p class="small muted">To pay = commission + approved expense claims. Commission is worked out on each sale when it is made. Sales or claims after you mark paid show as “more to pay”.</p>' +
        '<div class="modal-foot"><button class="btn" data-act="po-csv">⬇ Download sheet</button><button class="btn" data-act="modal-close">Close</button></div>';
    }).catch(function (e) { var b = $('#po-body'); if (b) b.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }

  // ---- evening summary for the owner (free: opens WhatsApp with the message ready)
  function summaryModal(date) {
    date = date || addDays(0);
    openModal('Daily summary', '<input class="input" type="date" id="sm-d" value="' + date + '" max="' + addDays(0) + '" style="margin-bottom:10px"><div id="sm-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div>');
    $('#sm-d').addEventListener('change', function (e) { loadSummary(e.target.value); });
    loadSummary(date);
  }
  function loadSummary(date) {
    api('f_summary', { query: '&date=' + date }).then(function (d) {
      var b = $('#sm-body'); if (!b) return;
      S._sum = d;
      b.innerHTML = '<pre class="sum-pre">' + esc(d.text).replace(/\*([^*]+)\*/g, '<b>$1</b>') + '</pre>' +
        '<label class="field"><span>Send to WhatsApp number</span><div class="phone-row"><input class="input" id="sm-to" type="tel" inputmode="tel" placeholder="e.g. 919876543210" value="' + esc(d.send_to) + '"></div></label>' +
        '<p class="small muted">Every evening after 7 PM a reminder appears at the top of your screen. One tap opens WhatsApp with this message ready. Sending it fully automatically would need WhatsApp’s paid business service.</p>' +
        '<div class="modal-foot"><button class="btn" data-act="sm-copy">Copy</button><button class="btn gold big" data-act="sm-send">💬 Send on WhatsApp</button></div>';
    }).catch(function (e) { var b = $('#sm-body'); if (b) b.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }
  function checkSummaryBar() {
    var bar = $('#sum-bar'); if (!bar) return;
    var show = isManager() && (S.execs || []).length && new Date().getHours() >= 19 && LS.get('fx_sum_sent', '') !== addDays(0);
    bar.classList.toggle('hidden', !show);
    if (show) bar.innerHTML = '<span class="grow">📊 <b>Today’s summary is ready</b> <span class="muted">· sales, visits and calls of every executive</span></span><button class="btn gold" data-act="sum-open">Send on WhatsApp</button><button class="btn ghost icon-btn" data-act="sum-hide" aria-label="Hide">✕</button>';
  }
  setInterval(checkSummaryBar, 300000);
  // Team → Sales executives → commission and price limit per product
  function rulesModal() {
    openModal('Commission and price limits', '<div class="status-line"><span class="spinner"></span> Loading…</div>');
    $('.modal').classList.add('wide');
    api('product_rules').then(function (d) {
      var ex = S.execs || [];
      setModalBody('<div class="err m-err hidden"></div>' +
        '<p class="small muted" style="margin-top:0"><b>Commission:</b> leave empty to use each executive\u2019s own % (' + (ex.length ? ex.map(function (x) { return esc(x.name.split(' ')[0]) + ' ' + x.commission_pct + '%'; }).join(', ') : 'set on each executive') + '). Or give this product its own % or a fixed ₹ per piece.<br>' +
        '<b>Lowest price:</b> how far below list price executives may sell it. Empty = their own limit. The stricter limit wins; lower prices need your OK.</p>' +
        '<label class="search" style="margin-bottom:10px">' + ICON.search + '<input class="input" id="rules-q" type="search" placeholder="Search product"></label>' +
        '<div class="rules-list">' + d.products.filter(function (x) { return x.active; }).map(function (x) {
          var v = x.com_kind === 'pct' ? x.com_val / 100 : x.com_kind === 'amt' ? x.com_val / 100 : '';
          return '<div class="rule-row" data-id="' + x.id + '" data-name="' + esc((x.name + ' ' + x.variant).toLowerCase()) + '"><div class="rule-name"><b>' + esc(shortName(x.name)) + '</b> <span class="muted">' + esc(x.variant) + '</span><div class="small muted num">List ' + inr(x.price) + '</div></div>' +
            '<div class="rule-in"><span class="small muted">Commission</span><div class="phone-row"><input class="input r-com" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Exec\u2019s %" value="' + v + '">' +
            '<select class="input r-kind"><option value="pct"' + (x.com_kind !== 'amt' ? ' selected' : '') + '>%</option><option value="amt"' + (x.com_kind === 'amt' ? ' selected' : '') + '>₹ each</option></select></div></div>' +
            '<div class="rule-in"><span class="small muted">Max below list</span><div class="phone-row"><input class="input r-lim" type="number" inputmode="decimal" min="0" max="100" step="0.5" placeholder="Exec\u2019s" value="' + (x.max_below_pct == null ? '' : x.max_below_pct) + '"><span class="unit">%</span></div></div></div>';
        }).join('') + '</div>' +
        '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="rules-save">Save</button></div>');
      $('#rules-q').addEventListener('input', function (e) {
        var q = e.target.value.trim().toLowerCase();
        $$('.rule-row').forEach(function (r) { r.classList.toggle('hidden', q && r.getAttribute('data-name').indexOf(q) < 0); });
      });
    }).catch(function (e) { setModalBody('<p class="err">' + esc(e.message) + '</p>'); });
  }
  function soldByModal() {
    var ex = S.execs || [];
    openModal('Who made this sale?', '<p class="small muted" style="margin-top:0">The sales executive gets the sale and the commission.</p><div class="more-choices">' +
      ex.map(function (x) {
        return '<button class="pchoice slim' + (S.exec === x.id ? ' picked' : '') + '" data-act="soldby-pick" data-id="' + x.id + '"><span class="pi">🧑‍💼</span><b>' + esc(x.name) + (S.exec === x.id ? ' ✓' : '') + '</b><small>' + esc(x.area || 'Sales executive') + '</small></button>';
      }).join('') +
      '<button class="pchoice slim' + (!S.exec ? ' picked' : '') + '" data-act="soldby-pick" data-id="0"><span class="pi">🏬</span><b>No sales executive' + (!S.exec ? ' ✓' : '') + '</b><small>Walk-in sale at the counter</small></button></div>');
  }

  // ---- after the payment: how did the customer feel? and call them back later
  function feedbackHtml(s) {
    if (s.queued || !s.id) return '';
    return '<div class="fb-box" id="fb-box" data-sale="' + s.id + '"><div class="fb-q">How did the customer feel?</div><div class="faces">' +
      FACES.map(function (f) { return '<button class="face" data-act="fb-rate" data-r="' + f[0] + '"><span>' + f[1] + '</span><small>' + f[2] + '</small></button>'; }).join('') +
      '</div><div id="fb-more"></div></div>' +
      '<button class="btn block call-later" data-act="fu-from-sale">📞 Call this customer later</button>';
  }
  function feedbackMore(r) {
    var tags = r >= 4 ? FB_GOOD : FB_BAD;
    $('#fb-more').innerHTML = '<div class="small ok-text">✓ Saved. Add what they said (optional):</div><div class="chips wrap">' +
      tags.map(function (t) { return '<button class="chip" data-act="fb-tag">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<div class="phone-row"><input class="input" id="fb-note" maxlength="200" placeholder="Their words…"><button class="btn gold" data-act="fb-save">Save</button></div>';
  }
  function sendFeedback(note) {
    var box = $('#fb-box'); if (!box) return Promise.resolve();
    return api('feedback', { body: { sale_id: parseInt(box.getAttribute('data-sale'), 10), rating: S._fbRating, comment: note || '' } });
  }

  // ---- a call to make (follow-up)
  function callModal(pre) {
    pre = pre || {};
    var who = pre.customer_id || pre.phone;
    var sp = splitPhone(pre.phone || '');
    var owners = isManager() ? [{ id: S.user.id, name: S.user.name + ' (me)' }].concat(S.execs || []) : [];
    var defOwner = pre.owner_id || pre.exec_id || S.user.id;
    var whenOpts = [[0, 'Today'], [1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week'], [30, 'In a month']];
    openModal(pre.id ? 'Change call' : 'Call back later', '<div class="err m-err hidden"></div>' +
      (who && pre.name ? '<div class="found"><b>📞 ' + esc(titleCase(pre.name || '')) + '</b><div class="small">' + esc(pre.phone || '') + '</div></div>' :
        '<label class="field"><span>Customer mobile</span><div class="phone-row"><select class="input cc" id="fu-cc">' + ccOptions(sp.iso) + '</select><input class="input" id="fu-phone" type="tel" inputmode="tel" placeholder="98765 43210" value="' + esc(sp.num) + '"></div></label>' +
        '<label class="field"><span>Name</span><input class="input cap" id="fu-name" autocapitalize="characters" value="' + esc(pre.name || '') + '"></label>') +
      '<div class="set-h">When to call</div><div class="chips wrap" style="margin-bottom:8px">' + whenOpts.map(function (w) {
        return '<button class="chip" data-act="fu-when" data-v="' + addDays(w[0]) + '">' + w[1] + '</button>';
      }).join('') + '</div><input class="input" id="fu-due" type="date" min="' + ymd() + '" value="' + esc(pre.due || addDays(1)) + '" style="margin-bottom:14px">' +
      '<div class="set-h">Why</div><div class="chips wrap" style="margin-bottom:8px">' + CALL_WHY.map(function (w) { return '<button class="chip" data-act="fu-why">' + esc(w) + '</button>'; }).join('') + '</div>' +
      '<input class="input" id="fu-reason" maxlength="200" placeholder="e.g. Wants Oud Royale 100 ml" value="' + esc(pre.reason || '') + '" style="margin-bottom:14px">' +
      (owners.length > 1 ? '<label class="field"><span>Who calls</span><select class="input" id="fu-owner">' + owners.map(function (o) { return '<option value="' + o.id + '"' + (o.id === defOwner ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></label>' : '') +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="fu-save">Save call</button></div>');
    S._fuPre = pre;
    var mark = function () { var v = $('#fu-due').value; $$('[data-act=fu-when]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === v); }); };
    $('#fu-due').addEventListener('change', mark); mark();
  }
  function callCard(f, showOwner) {
    var open = f.status === 'open';
    return '<div class="call' + (f.overdue ? ' late' : '') + '"><div class="call-top"><div class="grow"><b>' + esc(titleCase(f.name) || f.phone) + '</b> ' + dueLabel(f) +
      '<div class="small muted">' + esc(f.phone) + (f.area ? ' · ' + esc(f.area) : '') + (showOwner ? ' · ' + esc(f.owner_name) : '') + (f.tries ? ' · tried ' + f.tries + '×' : '') + '</div></div>' +
      (f.customer_id ? '<button class="btn sm ghost" data-act="cl-open" data-id="' + f.customer_id + '">Client ›</button>' : '') + '</div>' +
      (f.reason ? '<div class="call-why">' + esc(f.reason) + '</div>' : '') +
      (f.outcome ? '<div class="small muted">Last: ' + esc(f.outcome) + '</div>' : '') +
      (open ? '<div class="call-btns"><a class="btn gold" href="' + esc(telLink(f.phone)) + '">📞 Call</a><a class="btn" target="_blank" rel="noopener" href="' + esc(waLink(f.phone)) + '">WhatsApp</a></div>' +
        '<div class="call-btns"><button class="btn ok-btn" data-act="fu-done" data-id="' + f.id + '">✓ Spoke to them</button><button class="btn" data-act="fu-noans" data-id="' + f.id + '">No answer</button><button class="btn ghost" data-act="fu-lost" data-id="' + f.id + '">Not interested</button></div>' :
        '<div class="call-btns"><button class="btn sm" data-act="fu-reopen" data-id="' + f.id + '">Call again</button></div>') + '</div>';
  }

  // ---- My day (sales executive's home)
  function renderMyDay() {
    var uid = S.meUser || S.user.id;
    $('#view').innerHTML = '<div class="page" id="me-page"><div class="status-line"><span class="spinner"></span> Loading…</div></div>';
    api('my_day', { query: S.meUser ? '&user=' + S.meUser : '' }).then(function (d) {
      var el = $('#me-page'); if (!el) return;
      var u = d.user, m = d.month, t = d.today, mine = uid === S.user.id;
      var target = u.month_target, pct = target ? Math.min(100, Math.round(m.total * 100 / target)) : 0, left = Math.max(0, target - m.total);
      var hr = new Date().getHours(), hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
      el.innerHTML = '<div class="page-head"><div class="grow"><h1>' + (mine ? hello + ', ' + esc(u.name.split(' ')[0]) : esc(u.name)) + '</h1>' +
        '<div class="muted">Sales executive' + (u.area ? ' · ' + esc(u.area) : '') + '</div></div>' +
        (S.meUser ? '<button class="btn" data-act="nav" data-view="staff" data-tab="execs">‹ Back to team</button>' : '') + '</div>' +
        (mine ? '<div id="att-card"></div>' : '') +
        '<div id="field-card"></div>' +
        '<div class="kpis">' +
        '<div class="kpi gold"><div class="k-label">Sold today</div><div class="k-val num">' + inr(t.total) + '</div><div class="small muted">' + t.sales + ' sale' + (t.sales === 1 ? '' : 's') + '</div></div>' +
        '<div class="kpi"><div class="k-label">Sold this month</div><div class="k-val num">' + inr(m.total) + '</div><div class="small muted">' + m.sales + ' sale' + (m.sales === 1 ? '' : 's') + '</div></div>' +
        '<div class="kpi ok"><div class="k-label">Commission this month</div><div class="k-val num">' + inr(m.commission) + '</div><div class="small muted">' + (u.commission_pct ? u.commission_pct + '% of each sale' : 'Not set by the manager yet') + '</div></div>' +
        '<button class="kpi kpi-btn' + (d.calls.length ? ' low' : '') + '" data-act="nav" data-view="clients" data-ctab="calls"><div class="k-label">Calls to make today</div><div class="k-val">' + d.calls.length + '</div><div class="small muted">' + (d.next_calls ? d.next_calls + ' more later ›' : 'See all ›') + '</div></button></div>' +
        '<div class="card target-card"><div class="row"><h3 class="grow" style="margin:0">Monthly target</h3><b class="num">' + (target ? inr(target) : 'Not set') + '</b></div>' +
        (target ? '<div class="tbar"><i style="width:' + Math.max(2, pct) + '%"></i></div><div class="small"><b>' + pct + '% done</b><span class="muted"> · ' +
          (left ? inr(left) + ' to go · ' + d.days_left + ' day' + (d.days_left === 1 ? '' : 's') + ' left · about ' + inr(Math.ceil(left / d.days_left / 100) * 100) + ' a day' : '🎉 Target reached!') + '</span></div>' :
          '<p class="small muted" style="margin:6px 0 0">The manager sets your target on Team → Sales executives.</p>') + '</div>' +
        (mine ? '<div class="quick3"><button class="pchoice slim" data-act="nav" data-view="sell"><span class="pi">🛍</span><b>New sale</b><small>Sell to a customer</small></button>' +
          '<button class="pchoice slim" data-act="nav" data-view="clients" data-ctab="clients"><span class="pi">👥</span><b>My clients</b><small>' + m.clients + ' client' + (m.clients === 1 ? '' : 's') + '</small></button>' +
          '<button class="pchoice slim" data-act="nav" data-view="stock"><span class="pi">📦</span><b>Check stock</b><small>What is in the store, and prices</small></button></div>' : '') +
        '<div class="cards2"><div class="card"><div class="row" style="margin-bottom:6px"><h3 class="grow" style="margin:0">Calls to make today</h3>' + (mine ? '<button class="btn sm" data-act="fu-new">+ New call</button>' : '') + '</div>' +
        (d.calls.length ? d.calls.slice(0, 6).map(function (f) { return callCard(f, false); }).join('') + (d.calls.length > 6 ? '<button class="btn block" data-act="nav" data-view="clients" data-ctab="calls">See all ' + d.calls.length + ' calls</button>' : '') :
          '<p class="muted">No calls due today. 👍</p>') + '</div>' +
        '<div class="card"><h3>Your jobs</h3><ol class="jobs">' + JOBS.map(function (j) { return '<li><b>' + esc(j[0]) + '</b><span>' + esc(j[1]) + '</span></li>'; }).join('') + '</ol></div>' +
        '<div class="card"><h3>This month</h3>' +
        '<div class="list-row"><span>How customers felt</span><span>' + stars(m.rating) + ' <span class="small muted">(' + m.ratings + ')</span></span></div>' +
        '<div class="list-row"><span>Calls done</span><b>' + m.calls_done + '</b></div>' +
        '<div class="list-row"><span>Sales at your own price</span><span>' + m.deals + (m.deal_off ? ' <span class="small muted">· ' + inr(m.deal_off) + ' below list</span>' : '') + '</span></div>' +
        '<h3 style="margin-top:16px">Last sales</h3>' + (d.recent.length ? d.recent.map(function (s) {
          return '<div class="list-row"><span><b>' + esc(s.receipt_no) + '</b> <span class="small muted">' + esc(titleCase(s.customer_name || '') || 'Walk-in') + ' · ' + esc(ago(s.created_at)) + '</span></span><span class="num">' + money(s.total) + (Number(s.commission) ? ' <span class="small ok-text">+' + money(s.commission) + '</span>' : '') + '</span></div>';
        }).join('') : '<p class="muted">No sales yet.</p>') + '</div></div>';
      if (mine) { if (S.att) renderAttCard(); loadAtt(); }
      loadMyField(uid, mine);
    }).catch(function (e) { var el = $('#me-page'); if (el) el.innerHTML = '<div class="empty">' + esc(e.offline ? 'My day needs internet.' : e.message) + '</div>'; });
  }

  // ---- Clients: calls to make, and the client list
  function renderClients() {
    var tab = S.clientTab || 'calls';
    var callTab = S.callTab || 'due';
    $('#view').innerHTML = '<div class="page"><div class="page-head"><h1>' + (isExec() ? 'My clients' : 'Clients') + '</h1><div class="spacer"></div>' +
      (isManager() && tab !== 'calls' && tab !== 'clients' ? '<select class="input" id="cl-exec" style="width:auto"><option value="">Everyone</option>' + (S.execs || []).map(function (x) { return '<option value="' + x.id + '"' + (String(S.clientExec) === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' : '') + '</div>' +
      '<div class="tabs-scroll">' + [['calls', '📞 Calls'], ['clients', '👥 Clients'], ['leads', '🌱 Leads'], ['quotes', '📄 Quotes'], ['money', '💰 Money'], ['visits', '📍 Visits'], ['catalog', '📚 Catalogue']].map(function (x) { return '<button data-act="cl-tab" data-t="' + x[0] + '" class="' + (tab === x[0] ? 'active' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (tab === 'leads' ? leadsHead() : tab === 'quotes' ? quotesHead() : tab === 'money' ? '<div class="page-head" style="margin-top:-4px"><div class="seg">' + [['open', 'To collect'], ['paid', 'Paid']].map(function (x) { return '<button data-act="due-tab" data-t="' + x[0] + '" class="' + ((S.dueTab || 'open') === x[0] ? 'active' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' :
       tab === 'catalog' ? '<div class="page-head" style="margin-top:-4px"><p class="muted grow" style="margin:0">Pick products and send the client a link with photos and prices (their agreed price if saved). It opens as a page and a PDF.</p><button class="btn gold" data-act="cat-new">+ New catalogue</button></div>' :
       tab === 'visits' ? '<div class="page-head" style="margin-top:-4px"><p class="muted grow" style="margin:0">Check-ins of the last 7 days, with time, place and notes.</p>' + (isExec() ? '<button class="btn gold" data-act="ci-open">📍 Check in</button>' : '') + '</div>' :
      tab === 'calls' ? '<div class="page-head" style="margin-top:-4px"><div class="seg">' + [['due', 'Today'], ['later', 'Later'], ['done', 'Done']].map(function (x) {
        return '<button data-act="call-tab" data-t="' + x[0] + '" class="' + (callTab === x[0] ? 'active' : '') + '">' + x[1] + '</button>';
      }).join('') + '</div>' + (isManager() ? '<select class="input" id="cl-owner" style="width:auto"><option value="">Everyone’s calls</option>' + [{ id: S.user.id, name: 'My calls' }].concat(S.execs || []).map(function (x) { return '<option value="' + x.id + '"' + (String(S.callOwner || '') === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' : '') +
        '<div class="spacer"></div><button class="btn gold" data-act="fu-new">+ New call</button></div>' :
        '<div class="page-head" style="margin-top:-4px"><label class="search grow">' + ICON.search + '<input class="input" id="cl-q" type="search" placeholder="Search name, mobile or area" value="' + esc(S.clientQ || '') + '"></label>' +
        (isManager() ? '<select class="input" id="cl-exec" style="width:auto"><option value="">All clients</option><option value="none"' + (S.clientExec === 'none' ? ' selected' : '') + '>Not given to anyone</option>' + (S.execs || []).map(function (x) { return '<option value="' + x.id + '"' + (String(S.clientExec) === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' : '') +
        '<select class="input" id="cl-area" style="width:auto"><option value="">All areas</option></select>' +
        (isManager() ? '<button class="btn" data-act="cl-area-give">Give an area to…</button>' : '') + '<button class="btn gold" data-act="cl-new">+ New client</button></div>') +
      '<div id="cl-body"><div class="status-line"><span class="spinner"></span> Loading…</div></div></div>';
    if ($('#cl-owner')) $('#cl-owner').addEventListener('change', function (e) { S.callOwner = e.target.value; loadClients(); });
    if ($('#cl-exec')) $('#cl-exec').addEventListener('change', function (e) { S.clientExec = e.target.value; loadClients(); });
    if ($('#cl-area')) $('#cl-area').addEventListener('change', function (e) { S.clientArea = e.target.value; loadClients(); });
    var qt = null;
    if ($('#cl-q')) $('#cl-q').addEventListener('input', function (e) { S.clientQ = e.target.value; clearTimeout(qt); qt = setTimeout(loadClients, 300); });
    if ($('#ld-q')) $('#ld-q').addEventListener('input', function (e) { S.leadQ = e.target.value; clearTimeout(qt); qt = setTimeout(loadClients, 300); });
    loadClients();
  }
  function loadClients() {
    var el = function () { return $('#cl-body'); };
    var fail = function (e) { if (el()) el().innerHTML = '<div class="empty">' + esc(e.offline ? 'Needs internet.' : e.message) + '</div>'; };
    var ct = S.clientTab || 'calls';
    if (ct === 'leads') { loadLeads(el); return; }
    if (ct === 'quotes') { loadQuotes(el); return; }
    if (ct === 'money') { loadDues(el); return; }
    if (ct === 'visits') { loadVisits(el); return; }
    if (ct === 'catalog') { loadCatalogs(el); return; }
    if ((S.clientTab || 'calls') === 'calls') {
      var tab = S.callTab || 'due';
      api('followups', { query: '&tab=' + tab + (S.callOwner ? '&owner=' + S.callOwner : '') }).then(function (d) {
        if (!el()) return;
        var list = d.followups, showOwner = isManager() && !S.callOwner;
        el().innerHTML = list.length ? '<div class="calls">' + list.map(function (f) { return callCard(f, showOwner); }).join('') + '</div>' :
          '<div class="empty"><div class="big">' + (tab === 'due' ? 'No calls to make today 👍' : tab === 'later' ? 'Nothing planned' : 'No calls done yet') + '</div>' +
          (tab === 'done' ? '' : 'After a sale, press <b>📞 Call this customer later</b>, or tap <b>+ New call</b>.') + '</div>';
        if (tab === 'due') { S.callsDue = list.length; updateCallCount(); }
      }).catch(fail);
    } else {
      api('clients', { query: '&q=' + encodeURIComponent(S.clientQ || '') + '&exec=' + encodeURIComponent(S.clientExec || '') + '&area=' + encodeURIComponent(S.clientArea || '') }).then(function (d) {
        if (!el()) return;
        S._areas = d.areas;
        var sel = $('#cl-area');
        if (sel) sel.innerHTML = '<option value="">All areas</option>' + d.areas.map(function (a) { return '<option' + (a === S.clientArea ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('');
        el().innerHTML = d.clients.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Client</th><th class="hide-sm">Area</th>' + (isManager() ? '<th>Sales executive</th>' : '') + '<th class="hide-sm">Last bought</th><th class="r">Spent</th></tr></thead><tbody>' +
          d.clients.map(function (c) {
            return '<tr class="click" data-act="cl-open" data-id="' + c.id + '"><td><b>' + esc(titleCase(c.name) || 'No name') + '</b>' + (c.calls ? ' <span class="badge low plain">📞 ' + c.calls + ' call' + (c.calls === 1 ? '' : 's') + '</span>' : '') + (c.prices ? ' <span class="badge plain">💲 ' + c.prices + ' price' + (c.prices === 1 ? '' : 's') + '</span>' : '') +
              '<div class="small muted">' + esc(c.phone || c.email) + '<span class="show-sm">' + (c.area ? ' · ' + esc(c.area) : '') + '</span></div></td>' +
              '<td class="hide-sm">' + (esc(c.area) || '<span class="muted">—</span>') + '</td>' +
              (isManager() ? '<td>' + (c.exec_name ? esc(c.exec_name) : '<span class="muted">Nobody</span>') + '</td>' : '') +
              '<td class="hide-sm">' + (c.last_sale ? esc(ago(c.last_sale)) : '<span class="muted">Never</span>') + '</td><td class="r num">' + money(c.spend) + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="small muted">' + d.clients.length + ' client' + (d.clients.length === 1 ? '' : 's') + '. Tap one to see their prices, calls and purchases.</p>' :
          '<div class="empty"><div class="big">No clients yet</div>' + (isExec() ? 'Clients you sell to become yours. The manager can also give you clients.' : 'Clients are saved when a sale has a customer mobile.') + '</div>';
      }).catch(fail);
    }
  }
  function clientModal(id, c) {
    if (!c) {
      openModal('Client', '<div class="status-line"><span class="spinner"></span> Loading…</div>');
      api('client_get', { query: '&id=' + id }).then(function (d) { clientModal(id, d.client); }).catch(function (e) { setModalBody('<p class="err">' + esc(e.message) + '</p>'); });
      return;
    }
    S._client = c;
    var isNew = !c.id, sp = splitPhone(c.phone || '');
    var body = '<div class="err m-err hidden"></div>' +
      (isNew ? '' : '<div class="call-btns" style="margin:0 0 14px">' + (c.phone ? '<a class="btn gold" href="' + esc(telLink(c.phone)) + '">📞 Call</a><a class="btn" target="_blank" rel="noopener" href="' + esc(waLink(c.phone)) + '">WhatsApp</a>' : '') +
        '<button class="btn" data-act="cl-sell">🛍 Sell to this client</button><button class="btn" data-act="cl-call">+ Call later</button><button class="btn" data-act="cl-checkin">📍 Check in</button><button class="btn" data-act="cl-owes">💰 Owes money</button><button class="btn" data-act="cl-catalog">📚 Send catalogue</button></div><div id="cl-dues"></div>') +
      '<form id="cl-form">' +
      '<label class="field"><span>Name</span><input class="input cap" name="name" autocapitalize="characters" value="' + esc(c.name || '') + '"' + (isNew ? ' autofocus' : '') + '></label>' +
      '<label class="field"><span>Mobile</span><div class="phone-row"><select class="input cc" name="cc">' + ccOptions(sp.iso) + '</select><input class="input" name="phone" type="tel" inputmode="tel" value="' + esc(sp.num) + '"></div></label><div class="grid2">' +
      '<label class="field"><span>Area / location</span><input class="input" name="area" list="area-list" placeholder="e.g. Edappally" value="' + esc(c.area || '') + '"><datalist id="area-list">' + (S._areas || []).map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></label>' +
      (isManager() ? '<label class="field"><span>Sales executive</span><select class="input" name="exec_id"><option value="0">Nobody</option>' + (S.execs || []).map(function (x) { return '<option value="' + x.id + '"' + (c.exec_id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' :
        '<div class="field"><span>Sales executive</span><div class="muted" style="padding:10px 0">' + esc(c.exec_name || (isExec() ? S.user.name : 'Nobody')) + '</div></div>') +
      '</div><div class="modal-foot" style="margin-top:0"><button class="btn" type="button" data-act="modal-close">Close</button><button class="btn gold" type="submit">Save client</button></div></form>';
    if (!isNew) {
      body += '<div class="client-more"><h3 class="set-h">Prices agreed with this client</h3>' + (c.prices_list.length ? c.prices_list.map(function (p) {
        return '<div class="list-row"><span>' + esc(shortName(p.name)) + ' <span class="muted">' + esc(p.variant) + '</span><div class="small muted">by ' + esc(p.by || '') + ' · ' + esc(ago(p.updated_at)) + '</div></span>' +
          '<span class="row"><span class="num"><s class="muted">' + money(p.list) + '</s> <b>' + money(p.price) + '</b></span>' + (canDeal() ? '<button class="btn sm ghost" data-act="cl-price-del" data-pid="' + p.product_id + '" aria-label="Remove price">✕</button>' : '') + '</span></div>';
      }).join('') : '<p class="small muted">None yet. At the till, tap the price in the bag to set this client’s price.</p>') +
        '<h3 class="set-h">Calls</h3>' + (c.calls_list.length ? c.calls_list.map(function (f) { return '<div class="list-row"><span>' + esc(f.reason || 'Call') + '<div class="small muted">' + esc(f.owner_name) + (f.outcome ? ' · ' + esc(f.outcome) : '') + '</div></span>' + dueLabel(f) + '</div>'; }).join('') : '<p class="small muted">No calls planned.</p>') +
        '<h3 class="set-h">Purchases</h3>' + (c.sales.length ? c.sales.map(function (s) { return '<div class="list-row"><span><b>' + esc(s.receipt_no) + '</b> <span class="small muted">' + esc(niceDate(s.created_at)) + (s.exec_name ? ' · ' + esc(s.exec_name) : '') + '</span></span><span class="num">' + money(s.total) + '</span></div>'; }).join('') : '<p class="small muted">Nothing bought yet.</p>') +
        (c.feedback.length ? '<h3 class="set-h">How they felt</h3>' + c.feedback.map(function (f) { return '<div class="list-row"><span>' + FACES[f.rating - 1][1] + ' ' + esc(f.comment || FACES[f.rating - 1][2]) + '</span><span class="small muted">' + esc(ago(f.created_at)) + '</span></div>'; }).join('') : '') + '</div>';
    }
    var title = isNew ? 'New client' : (titleCase(c.name) || c.phone || 'Client');
    if (!isNew && (isExec() || isManager())) setTimeout(function () { api('f_dues', { query: '&customer=' + c.id }).then(function (d) { var b = $('#cl-dues'); if (b && d.dues.length) { S._dues = d.dues; b.innerHTML = '<div class="calls" style="margin-bottom:12px">' + d.dues.map(dueCard).join('') + '</div>'; } }).catch(function () {}); }, 0);
    if (modalState) { $('.modal-head h2', modalState.el) && ($('.modal-head h2', modalState.el).textContent = title); setModalBody(body); } else openModal(title, body);
    $('#cl-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, b = $('[type=submit]', f); b.disabled = true;
      var data = { id: c.id || 0, name: titleCase(f.name.value), phone: joinPhone(f.cc.value, f.phone.value), area: f.area.value.trim() };
      if (f.exec_id) data.exec_id = parseInt(f.exec_id.value, 10);
      api('client_save', { body: data }).then(function (d) { toast('Client saved.'); clientModal(d.client.id, d.client); if (S.view === 'clients') loadClients(); })
        .catch(function (er) { b.disabled = false; modalErr(er.message); });
    });
  }
  function areaGiveModal() {
    openModal('Give an area to a sales executive', '<div class="err m-err hidden"></div><p class="small muted" style="margin-top:0">Every client in that area becomes the executive’s client. They see them under My clients.</p>' +
      '<label class="field"><span>Area</span><select class="input" id="ag-area">' + (S._areas || []).map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Sales executive</span><select class="input" id="ag-exec">' + (S.execs || []).map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + (x.area ? ' (' + esc(x.area) + ')' : '') + '</option>'; }).join('') + '<option value="0">Nobody</option></select></label>' +
      '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold" data-act="ag-save">Give area</button></div>');
  }

  // ---- Team → Sales executives (managers)
  function execTeamHtml(d) {
    var best = 0; d.execs.forEach(function (x) { best = Math.max(best, x.total); });
    var tot = 0, com = 0, off = 0; d.execs.forEach(function (x) { tot += x.total; com += x.commission; off += x.deal_off; });
    return '<div class="page-head"><p class="muted grow" style="margin:0">Each sales executive sells, sets their own client prices, asks for feedback and calls clients back. Tap a person to see their day.</p><div class="row" style="flex-wrap:wrap"><button class="btn" data-act="rules-open">💲 Commission &amp; price limits</button><button class="btn" data-act="po-open">💰 Payout sheet</button><button class="btn" data-act="sum-open">📊 Daily summary</button><button class="btn gold" data-act="u-new-exec">+ Add sales executive</button></div></div>' +
      '<div class="kpis"><div class="kpi gold"><div class="k-label">Sold by executives</div><div class="k-val num">' + inr(tot) + '</div></div>' +
      '<div class="kpi"><div class="k-label">Commission to pay</div><div class="k-val num">' + inr(com) + '</div></div>' +
      '<div class="kpi' + (off ? ' low' : '') + '"><div class="k-label">Given below list price</div><div class="k-val num">' + inr(off) + '</div></div></div>' +
      (d.execs.length ? '<div class="people">' + d.execs.map(function (x, i) {
        var pct = x.month_target ? Math.min(100, Math.round(x.month_total * 100 / x.month_target)) : 0;
        return '<div class="person' + (x.active ? '' : ' off') + '"><button class="person-main" data-act="exec-day" data-id="' + x.id + '"><div class="row"><span class="rank">' + (i + 1) + '</span><span class="avatar lg">' + esc(initials(x.name)) + '</span><div class="grow"><b>' + esc(x.name) + '</b>' +
          '<div class="small muted">' + esc(x.area || 'No area set') + ' · ' + x.commission_pct + '% commission · ' + (x.max_below_pct == null ? 'no price limit' : 'up to ' + x.max_below_pct + '% below list') + '</div>' +
          '<span class="dot-status ' + (x.online ? 'on' : '') + '">' + (x.online ? 'Active now' : 'Last seen ' + esc(ago(x.last_seen))) + '</span></div></div>' +
          '<div class="p-total num">' + inr(x.total) + '</div><div class="bar" style="margin:6px 0 10px"><i style="width:' + (best ? Math.max(2, x.total / best * 100) : 0) + '%"></i></div>' +
          '<div class="p-stats"><span><b>' + x.sales + '</b> sales</span><span><b class="num">' + money(x.commission) + '</b> commission</span><span><b>' + x.clients + '</b> client' + (x.clients === 1 ? '' : 's') + '</span>' +
          '<span>' + stars(x.rating) + ' <span class="small">(' + x.ratings + ')</span></span>' +
          '<span' + (x.deals ? ' class="warn"' : '') + '><b>' + x.deals + '</b> own prices' + (x.deal_off ? ' (−' + money(x.deal_off) + ')' : '') + '</span>' +
          '<span><b>' + x.calls_done + '</b> calls done</span><span' + (x.calls_overdue ? ' class="bad"' : '') + '><b>' + x.calls_open + '</b> calls due' + (x.calls_overdue ? ', ' + x.calls_overdue + ' late' : '') + '</span></div>' +
          (x.month_target ? '<div class="small muted" style="margin-top:10px">Month target ' + inr(x.month_target) + ' · <b>' + pct + '%</b> done</div><div class="tbar sm"><i style="width:' + Math.max(2, pct) + '%"></i></div>' : '<div class="small muted" style="margin-top:10px">No monthly target set</div>') +
          '</button><div class="row" style="margin-top:10px;justify-content:flex-end;flex-wrap:wrap"><button class="btn sm gold" data-act="route-open" data-id="' + x.id + '">📍 Map today</button><button class="btn sm" data-act="u-edit-exec" data-id="' + x.id + '">Edit commission, target, area</button></div></div>';
      }).join('') + '</div>' : '<div class="empty"><div class="big">No sales executives yet</div>Press <b>+ Add sales executive</b>.</div>') +
      '<div class="cards2"><div class="card"><h3>Sold below list price</h3>' + (d.deals.length ? d.deals.map(function (x) {
        return '<div class="list-row"><span>' + esc(shortName(x.name)) + ' <span class="muted">' + esc(x.variant) + '</span>' + (Number(x.qty) > 1 ? ' ×' + x.qty : '') + '<div class="small muted">' + esc(x.exec_name || 'No executive') + ' · ' + esc(titleCase(x.customer_name || '') || 'Walk-in') + ' · ' + esc(x.receipt_no) + '</div></span>' +
          '<span class="num"><s class="muted">' + money(x.list_price) + '</s> <b>' + money(x.price) + '</b></span></div>';
      }).join('') : '<p class="muted">Every sale was at list price or above.</p>') + '</div>' +
      '<div class="card"><h3>What customers said</h3>' + (d.feedback.length ? d.feedback.map(function (f) {
        var fc = FACES[(f.rating || 3) - 1];
        return '<div class="list-row"><span>' + fc[1] + ' <b>' + esc(f.comment || fc[2]) + '</b><div class="small muted">' + esc(titleCase(f.customer_name || '') || 'Customer') + ' · ' + esc(f.exec_name || f.by_name) + ' · ' + esc(ago(f.created_at)) + '</div></span></div>';
      }).join('') : '<p class="muted">No feedback for these dates.</p>') + '</div></div>';
  }

  // ---------------------------------------------------------------- user menu
  function userMenu(btn) {
    closeMenu();
    var r = btn.getBoundingClientRect();
    var m = document.createElement('div');
    m.className = 'menu';
    m.style.top = Math.max(r.bottom + 6, 8) + 'px'; m.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
    m.innerHTML = '<div class="m-head"><b>' + esc(S.user.name) + '</b><div class="small muted">' + roleName(S.user.role) + ' · ' + esc(S.user.username.toUpperCase()) + '</div></div>' +
      '<div class="m-label">Appearance</div><div class="seg">' + [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (o) {
        return '<button data-act="theme-set" data-t="' + o[0] + '" class="' + (themeChoice() === o[0] ? 'active' : '') + '">' + o[1] + '</button>';
      }).join('') + '</div>' +
      (isManager() ? '<button data-act="coupons">Coupons</button><button data-act="settings">Settings · payments &amp; GST</button>' : '') + (!isInstalled() ? '<button data-act="install">Install app on this device</button>' : '') + '<button data-act="pw">Change password</button><button data-act="reload">Refresh app</button><button data-act="logout">Log out</button>';
    document.body.appendChild(m);
  }
  function settingsModal() {
    openModal('Settings', '<div class="status-line"><span class="spinner"></span> Loading…</div>');
    api('settings_get').then(function (d) {
      setModalBody('<div class="err m-err hidden"></div><form id="set-form" autocomplete="off">' +
        '<h3 class="set-h">Razorpay — card payments</h3>' +
        '<p class="small muted" style="margin:-4px 0 10px">' + (d.razorpay_key_saved ? (d.razorpay_key_from === 'shop' ? 'Using the fomaxo.in shop’s Razorpay keys (' : 'Keys saved (') + esc(d.razorpay_key_id) + ')' + (d.razorpay_test ? ' — <b>test keys</b>, no real money.' : '.') : 'No Razorpay keys yet.') + '</p>' +
        '<label class="field"><span>Key Id</span><input class="input" name="razorpay_key_id" autocomplete="off" spellcheck="false" placeholder="rzp_live_…"></label>' +
        '<label class="field"><span>Key Secret</span><input class="input" name="razorpay_key_secret" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (d.razorpay_key_saved ? 'Leave empty to keep the keys above' : 'From Razorpay → Account & Settings → API Keys') + '"></label>' +
        '<label class="field"><span>Razorpay QR at the till</span><select class="input" name="razorpay_mode">' +
        [['demo', 'Practice — no Razorpay, no money'], ['test', 'Test — Razorpay test keys, no real money'], ['live', 'LIVE — real money (live keys)']].map(function (o) {
          return '<option value="' + o[0] + '"' + (d.razorpay_mode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        (d.razorpay_key_from === 'app' ? '<label class="check"><input type="checkbox" name="remove_razorpay_keys"> Remove the saved keys' + ' (the shop’s keys are used again)</label>' : '') +
        '<h3 class="set-h">UPI · Paytm</h3>' +
        '<label class="field"><span>Store\u2019s Paytm UPI ID</span><input class="input" name="store_upi" autocapitalize="none" spellcheck="false" value="' + esc(d.store_upi) + '" placeholder="e.g. fomaxo@paytm"></label>' +
        '<label class="field"><span>Name on the Paytm account (customers see it after scanning)</span><input class="input" name="store_upi_name" autocapitalize="characters" spellcheck="false" value="' + esc(d.store_upi_name || '') + '" placeholder="e.g. ADIL RIZWAN N P"></label>' +
        '<p class="small muted" style="margin:-4px 0 14px">With a UPI ID, <b>UPI · Paytm</b> shows a QR with the exact amount filled in. Staff confirm when the money arrives. No Razorpay fees.</p>' +
        '<h3 class="set-h">Website customers</h3>' +
        [['in', 'fomaxo.in', 'India orders. Typing a mobile in Customer finds website buyers and fills in their name and email.'], ['com', 'fomaxo.com', 'UAE orders (shown in AED, not added to member tiers).']].map(function (x) {
          var st = (d.websites || {})[x[0]];
          return st && st.ok ? '<p class="small" style="margin:0 0 8px;color:var(--ok)">✓ ' + x[1] + ' connected — ' + st.orders.toLocaleString('en-IN') + ' ' + x[2] + '</p>'
            : '<p class="small" style="margin:0 0 8px;color:var(--out)">✗ ' + x[1] + ' not connected (' + esc((st && st.why) || 'unknown') + ').</p>';
        }).join('') +
        '<h3 class="set-h">Coupons</h3>' +
        '<label class="check"><input type="checkbox" name="web_coupons" ' + (d.web_coupons ? 'checked' : '') + '> Also accept fomaxo.in coupon codes in the store</label>' +
        '<p class="small muted" style="margin:-6px 0 14px">Your store codes (menu → Coupons) always work. Tick this to also accept the website’s codes.</p>' +
        '<h3 class="set-h">GST</h3>' +
        '<label class="field"><span>GSTIN (15 characters)</span><input class="input" name="store_gstin" autocapitalize="characters" value="' + esc(d.store_gstin) + '" placeholder="Leave empty while not registered"></label>' +
        '<p class="small muted" style="margin:-4px 0 6px">Empty: no GST on sales or receipts. With a GSTIN: GST 18% (included, shown as CGST + SGST) and receipts become Tax invoices.</p>' +
        '<div class="modal-foot"><button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold" type="submit">Save</button></div></form>' +
        '<h3 class="set-h" style="margin-top:22px">Start fresh</h3>' +
        '<p class="small muted" style="margin:-4px 0 10px">Deletes every sale made in the store app (test sales too) and starts receipt numbers again at FMXIN-CODE-10000. Products, stock counts, customers, staff and stores stay. fomaxo.in orders are never touched. A backup file is saved on the server first.</p>' +
        '<button class="btn danger" type="button" data-act="reset-open">Delete all sales and start again…</button>');
      $('#set-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var f = e.target, b = $('[type=submit]', f); b.disabled = true;
        var body = { razorpay_mode: f.razorpay_mode.value, store_gstin: f.store_gstin.value, store_upi: f.store_upi.value, store_upi_name: f.store_upi_name.value, web_coupons: f.web_coupons.checked ? 1 : 0 };
        if (f.razorpay_key_id.value.trim() || f.razorpay_key_secret.value.trim()) { body.razorpay_key_id = f.razorpay_key_id.value.trim(); body.razorpay_key_secret = f.razorpay_key_secret.value.trim(); }
        if (f.remove_razorpay_keys && f.remove_razorpay_keys.checked) body.remove_razorpay_keys = 1;
        api('settings_save', { body: body }).then(function () {
          f.razorpay_key_secret.value = '';
          return refreshMe();
        }).then(function () {
          closeModal(); toast('Settings saved.'); if (S.view === 'sell') renderCart();
        }).catch(function (er) { b.disabled = false; modalErr(er.offline ? 'Needs internet.' : er.message); });
      });
    }).catch(function (e) { setModalBody('<div class="err">' + esc(e.offline ? 'Needs internet.' : e.message) + '</div>'); });
  }
  function couponsModal() {
    openModal('Coupons', '<div class="status-line"><span class="spinner"></span> Loading…</div>', { wide: true });
    api('coupons').then(function (d) {
      S._coupons = d.coupons;
      setModalBody('<div class="row" style="margin-bottom:12px"><p class="small muted grow" style="margin:0">Codes your staff type in the bag. ' +
        (d.web ? 'fomaxo.in codes are also accepted (Settings).' : 'Website codes are not accepted (switch in Settings).') + '</p>' +
        '<button class="btn gold" data-act="cpn-new">+ New coupon</button></div>' +
        (d.coupons.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Code</th><th>Gives</th><th class="hide-sm">Rules</th><th class="r">Used</th><th class="r"></th></tr></thead><tbody>' +
          d.coupons.map(function (c) {
            var rules = [c.min_order ? 'min ₹' + money(c.min_order) : '', c.ends ? 'until ' + c.ends : '', c.max_uses ? 'max ' + c.max_uses + ' uses' : '', c.store_name ? c.store_name + ' only' : ''].filter(Boolean).join(' · ') || 'Any time, any store';
            return '<tr><td><b class="num">' + esc(c.code) + '</b>' + (c.active ? '' : ' <span class="badge off">Off</span>') + (c.note ? '<div class="small muted">' + esc(c.note) + '</div>' : '') + '</td>' +
              '<td>' + esc(c.label) + '</td><td class="hide-sm small muted">' + esc(rules) + '</td><td class="r num">' + c.uses + '</td>' +
              '<td class="r"><button class="btn sm" data-act="cpn-edit" data-id="' + c.id + '">Edit</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">No coupons yet</div>Press <b>+ New coupon</b>, e.g. WELCOME10 for 10% off.</div>'));
    }).catch(function (e) { setModalBody('<div class="err">' + esc(e.offline ? 'Needs internet.' : e.message) + '</div>'); });
  }
  function couponEdit(c) {
    var isNew = !c; c = c || { code: '', kind: 'pct', amount: 0, min_order: 0, free_product_id: null, ends: '', max_uses: null, store_id: null, active: 1, note: '' };
    var prods = S.products.filter(function (p) { return p.active || p.id === c.free_product_id; });
    openModal(isNew ? 'New coupon' : 'Edit coupon ' + c.code, '<div class="err m-err hidden"></div><form id="cpn-form" autocomplete="off">' +
      '<label class="field"><span>Code (what the customer says)</span><input class="input coupon-in" name="code" required value="' + esc(c.code) + '" placeholder="e.g. WELCOME10" autofocus></label>' +
      '<label class="field"><span>Gives</span><select class="input" name="kind"><option value="pct"' + (c.kind === 'pct' ? ' selected' : '') + '>% off the bag</option><option value="aed"' + (c.kind === 'aed' ? ' selected' : '') + '>₹ off the bag</option><option value="free"' + (c.kind === 'free' ? ' selected' : '') + '>A free product (gift)</option></select></label>' +
      '<div class="grid2"><label class="field k-amt"><span class="k-amt-l">Amount</span><input class="input" name="amount" type="number" step="0.01" min="0" value="' + (c.kind === 'free' || !c.amount ? '' : (c.amount / 100)) + '"></label>' +
      '<label class="field"><span>Minimum bag ₹ (optional)</span><input class="input" name="min_order" type="number" step="0.01" min="0" value="' + (c.min_order ? c.min_order / 100 : '') + '"></label></div>' +
      '<label class="field k-free"><span>Free product</span><select class="input" name="free_product_id">' + prods.map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === c.free_product_id ? ' selected' : '') + '>' + esc(shortName(p.name) + ' ' + p.variant) + '</option>'; }).join('') + '</select></label>' +
      '<div class="grid2"><label class="field"><span>Last day (optional)</span><input class="input" name="ends" type="date" value="' + esc(c.ends || '') + '"></label>' +
      '<label class="field"><span>Max uses (optional)</span><input class="input" name="max_uses" type="number" min="1" value="' + (c.max_uses || '') + '"></label></div>' +
      (multiStore() ? '<label class="field"><span>Where</span><select class="input" name="store_id"><option value="">All stores</option>' + S.stores.map(function (x) { return '<option value="' + x.id + '"' + (x.id === c.store_id ? ' selected' : '') + '>' + esc(x.name) + ' only</option>'; }).join('') + '</select></label>' : '') +
      '<label class="field"><span>Note (optional, only you see it)</span><input class="input" name="note" value="' + esc(c.note || '') + '" placeholder="e.g. Instagram promo"></label>' +
      '<label class="check"><input type="checkbox" name="active" ' + (c.active ? 'checked' : '') + '> Active (can be used)</label>' +
      '<div class="modal-foot"><button class="btn" type="button" data-act="coupons">Back</button><button class="btn gold" type="submit">Save</button></div></form>', { wide: true });
    var f = $('#cpn-form');
    var sync = function () {
      var k = f.kind.value;
      $('.k-free', f).classList.toggle('hidden', k !== 'free');
      $('.k-amt', f).classList.toggle('hidden', k === 'free');
      $('.k-amt-l', f).textContent = k === 'pct' ? 'Percent off (%)' : '₹ off';
    };
    f.kind.addEventListener('change', sync); sync();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('[type=submit]', f); b.disabled = true;
      api('coupon_save', { body: { id: isNew ? 0 : c.id, code: f.code.value, kind: f.kind.value, amount: f.amount.value, min_order: f.min_order.value,
        free_product_id: f.free_product_id.value, ends: f.ends.value, max_uses: f.max_uses.value, store_id: f.store_id ? f.store_id.value : '', note: f.note.value, active: f.active.checked ? 1 : 0 } })
        .then(function () { toast('Coupon saved.'); couponsModal(); })
        .catch(function (er) { b.disabled = false; modalErr(er.message); });
    });
  }
  function passwordModal() {
    openModal('Change password', '<div class="err m-err hidden"></div><form id="pw-form">' +
      '<label class="field"><span>Current password</span><input class="input" name="current" type="password" required autofocus></label>' +
      '<label class="field"><span>New password (8+ characters)</span><input class="input" name="new" type="password" minlength="8" required></label>' +
      '<div class="modal-foot"><button class="btn" type="button" data-act="modal-close">Cancel</button><button class="btn gold" type="submit">Save</button></div></form>');
    $('#pw-form').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target;
      api('change_password', { body: { current: f.current.value, 'new': f['new'].value } }).then(function () { closeModal(); toast('Password changed.'); }).catch(function (er) { modalErr(er.message); });
    });
  }
  function logout(force) {
    closeMenu();
    if (S.queue.length && !force) {
      openModal('Sales waiting to upload', '<p style="margin-top:0">' + S.queue.length + ' offline sale(s) have not uploaded yet. Connect to the internet and wait a moment before logging out.</p>' +
        '<p class="small muted">If you log out anyway, they stay saved on this device and upload after the next login.</p>' +
        '<div class="modal-foot"><button class="btn gold" data-act="modal-close">Stay logged in</button><button class="btn danger" data-act="logout-force">Log out anyway</button></div>');
      return;
    }
    closeModal();
    api('logout', { body: {} }).catch(function () { /* fine offline */ });
    S.token = null; LS.del('fx_token');
    S.cart = []; S.discount = null; S.customer = null;
    nativeRefresh();
    renderLogin();
  }

  // ---------------------------------------------------------------- clicks
  // Usernames are shown and typed in CAPITALS (logins ignore capitals, so AJAY and ajay are the same login).
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.name !== 'username' || t.value === t.value.toUpperCase()) return;
    var pos = t.selectionStart; t.value = t.value.toUpperCase(); try { t.setSelectionRange(pos, pos); } catch (er) { /* ignore */ }
  });
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!e.target.closest('.menu') && !(el && el.getAttribute('data-act') === 'user-menu')) closeMenu();
    if (!el || el.disabled) return;
    var act = el.getAttribute('data-act'), id = parseInt(el.getAttribute('data-id'), 10);
    switch (act) {
      case 'nav': closeMenu(); closeModal(); if (el.getAttribute('data-tab')) S.teamTab = el.getAttribute('data-tab'); if (el.getAttribute('data-ctab')) S.clientTab = el.getAttribute('data-ctab'); S.view = el.getAttribute('data-view'); S.cartOpen = false; renderView(); if (S.view === 'sell' || S.view === 'stock') refreshProducts(); break;
      case 'net':
        if (S.online && S.queue.length) syncQueue();
        toast(S.online ? (S.queue.length ? 'Uploading waiting sales…' : 'Connected. Everything is up to date.') : 'Offline. Cash, UPI and card-machine sales are saved on this device and upload when internet is back.');
        break;
      case 'user-menu': if ($('.menu')) closeMenu(); else userMenu(el); break;
      case 'store-menu': if ($('.menu')) closeMenu(); else storeMenu(el); break;
      case 'store-pick': pickStore(id); break;
      case 'web-sync':
        el.disabled = true; el.textContent = 'Syncing…';
        api('import_web', { body: {}, timeout: 30000 }).then(function (r) {
          toast(r.added ? r.added + ' new product size' + (r.added > 1 ? 's' : '') + ' added from fomaxo.in.' : 'Up to date with fomaxo.in — prices checked.');
          return refreshProducts();
        }).catch(function (er) { toast(er.offline ? 'Needs internet.' : er.message, true); })
          .then(function () { if (S.view === 'stock') renderStock(); });
        break;
      case 'scope': S.stockScope = el.getAttribute('data-s'); renderStock(); break;
      case 'p-move': transferModal(productById(id)); break;
      case 'bulk-open': bulkModal(); break;
      case 'bulk-mode': {
        var bm = el.getAttribute('data-m');
        $('.modal').setAttribute('data-mode', bm);
        $$('[data-act=bulk-mode]').forEach(function (b) { b.classList.toggle('active', b === el); });
        $('#bulk-help').textContent = bm === 'set' ? 'Type the number on the shelf for each product. Empty boxes are left as they are.' : 'Type how many of each product arrived. They are added to what is already there.';
        break;
      }
      case 'bulk-fill': $$('.bulk-in').forEach(function (i) { i.value = $('#bulk-all').value; }); break;
      case 'bulk-clear': $$('.bulk-in').forEach(function (i) { i.value = ''; }); break;
      case 'bulk-save': {
        var items = $$('.bulk-in').filter(function (i) { return i.value !== ''; }).map(function (i) { return { product_id: parseInt(i.getAttribute('data-id'), 10), qty: parseInt(i.value, 10) }; });
        if (!items.length) { modalErr('Type at least one number.'); break; }
        el.disabled = true;
        api('stock_bulk', { body: { store_id: curStoreId(), mode: $('.modal').getAttribute('data-mode'), items: items } })
          .then(function (r) { closeModal(); toast(r.changed + ' product' + (r.changed === 1 ? '' : 's') + ' updated.'); refreshProducts(); })
          .catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Needs internet to save stock.' : er.message); });
        break;
      }
      case 't-save': {
        var tq = parseInt($('#t-qty').value, 10);
        if (!(tq > 0)) { modalErr('Enter how many to move.'); break; }
        el.disabled = true;
        api('stock_transfer', { body: { product_id: id, from: parseInt($('#t-from').value, 10), to: parseInt($('#t-to').value, 10), qty: tq, note: $('#t-note').value } })
          .then(function () { closeModal(); toast('Stock moved.'); refreshProducts(); })
          .catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Needs internet.' : er.message); });
        break;
      }
      case 'team-tab': S.teamTab = el.getAttribute('data-t'); renderStaff(); break;
      case 't-preset': {
        var tr = presetRange(el.getAttribute('data-p'));
        S.team.preset = el.getAttribute('data-p'); S.team.from = tr.from; S.team.to = tr.to;
        renderStaff(); break;
      }
      case 't-person': closeModal(); S.team.user = String(id); S.teamTab = 'activity'; renderStaff(); break;
      case 'u-remove': {
        var ru = (S._users || []).filter(function (x) { return x.id === id; })[0]; if (!ru) break;
        openModal('Remove ' + ru.name + '?', '<div class="err m-err hidden"></div><p style="margin:0 0 14px"><b>' + esc(ru.username.toUpperCase()) + '</b> will no longer be able to log in. They move to <b>Removed staff</b> (hidden from Performance), where you can reactivate them later. Their past sales stay in Sales and Reports under their name.</p>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep</button><button class="btn danger" data-act="u-remove-yes" data-id="' + ru.id + '">Remove staff</button></div>');
        break;
      }
      case 'staff-box':
        openModal('Staff', (S._removed.length ? '<p class="small muted" style="margin:0 0 8px">Removed staff cannot log in and are left out of Performance. Their past sales stay in Sales and Reports.</p>' +
          S._removed.map(function (u) {
            return '<div class="list-row"><button class="grow link-btn" style="text-align:left;color:var(--text);text-decoration:none" data-act="rm-perf" data-id="' + u.id + '"><b>' + esc(u.name) + '</b> <span class="badge off">Staff removed</span><div class="small muted">' + esc(u.username.toUpperCase()) + (u.removed_at ? ' · removed ' + niceDate(u.removed_at) : '') + ' · <u>see performance</u></div></button>' +
              '<div class="row" style="gap:6px;flex:none"><button class="btn sm gold" data-act="u-restore" data-id="' + u.id + '">Reactivate</button>' +
              '<button class="btn sm danger" data-act="u-forever" data-id="' + u.id + '">Remove forever</button></div></div>';
          }).join('') : '<p class="muted" style="margin:0 0 8px">No removed staff.</p>') +
          '<div class="modal-foot"><button class="btn" data-act="staff-logins">Staff logins</button><button class="btn gold" data-act="modal-close">Done</button></div>');
        break;
      case 'rm-perf': {
        var pm2 = (S._team || []).filter(function (x) { return x.id === id; })[0];
        if (!pm2) { toast('Open Team → Performance to see their numbers.'); break; }
        openModal(pm2.name + ' · Staff removed', '<p class="small muted" style="margin:0 0 10px">Performance for the dates chosen on Team → Performance.</p>' +
          '<div class="people">' + perfCard(pm2, Math.max(S._teamBest || 0, pm2.total)) + '</div>' +
          '<div class="modal-foot"><button class="btn" data-act="staff-box">‹ Back</button><button class="btn gold" data-act="u-restore" data-id="' + pm2.id + '">Reactivate</button></div>');
        break;
      }
      case 'staff-logins': closeModal(); S.teamTab = 'staff'; renderStaff(); break;
      case 'u-forever': {
        var fu = (S._removed || []).filter(function (x) { return x.id === id; })[0]; if (!fu) break;
        openModal('Remove ' + fu.name + ' forever?', '<div class="err m-err hidden"></div>' +
          '<p style="margin:0 0 14px">Their login is deleted for good and <b>cannot be reactivated</b>. Their name stays on their old sales in Sales and Reports.</p>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep</button><button class="btn danger" data-act="u-forever-yes" data-id="' + fu.id + '">Remove forever</button></div>');
        break;
      }
      case 'u-forever-yes':
        el.disabled = true;
        api('user_delete', { body: { id: id } }).then(function () { closeModal(); toast('Removed forever.'); S._users = null; loadTeam(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'u-restore': {
        var rr = (S._removed || []).filter(function (x) { return x.id === id; })[0]; if (!rr) break;
        openModal('Reactivate ' + rr.name + '?', '<div class="err m-err hidden"></div>' +
          '<p style="margin:0 0 12px">' + esc(rr.name) + ' can log in again with their old password, and shows in Performance again.</p>' +
          '<label class="field"><span>Username</span><input class="input" id="rr-user" name="username" autocapitalize="characters" autocorrect="off" spellcheck="false" value="' + esc(rr.username.toUpperCase()) + '"></label>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold" data-act="u-restore-yes" data-id="' + rr.id + '">Reactivate</button></div>');
        break;
      }
      case 'u-restore-yes':
        el.disabled = true;
        api('user_restore', { body: { id: id, username: $('#rr-user').value } }).then(function () { closeModal(); toast('Reactivated.'); S._users = null; loadTeam(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'u-remove-yes':
        el.disabled = true;
        api('user_remove', { body: { id: id } }).then(function () { closeModal(); toast('Staff removed.'); S._users = null; loadTeam(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'reset-open':
        openModal('Delete all sales?', '<div class="err m-err hidden"></div>' +
          '<p style="margin:0 0 10px">Every sale in the store app is deleted and receipt numbers start again at <b>10000</b>. This cannot be undone in the app (a backup file is kept on the server).</p>' +
          '<label class="check"><input type="checkbox" id="rs-restock"> Put the items those sales took back into stock (leave unticked to keep stock counts as they are)</label>' +
          '<p class="small muted" style="margin:10px 0 4px">Also clear:</p>' +
          '<label class="check"><input type="checkbox" id="rs-activity" checked> Activity log</label>' +
          '<label class="check"><input type="checkbox" id="rs-moves" checked> Stock history</label>' +
          '<label class="check"><input type="checkbox" id="rs-customers" checked> Customers (store customers only; fomaxo.in customers are not touched)</label>' +
          '<label class="field" style="margin-top:10px"><span>Type <b>DELETE</b> to confirm</span><input class="input cap" id="rs-confirm" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep sales</button><button class="btn danger" data-act="reset-yes">Delete all sales</button></div>');
        break;
      case 'reset-yes':
        el.disabled = true;
        api('sales_reset', { body: { confirm: $('#rs-confirm').value, restock: $('#rs-restock').checked ? 1 : 0,
          activity: $('#rs-activity').checked ? 1 : 0, moves: $('#rs-moves').checked ? 1 : 0, customers: $('#rs-customers').checked ? 1 : 0 } }).then(function (d) {
          closeModal(); toast('Done: ' + d.deleted + ' sale' + (d.deleted === 1 ? '' : 's') + ' deleted. Receipts start again at 10000.');
          refreshProducts(); if (S.view !== 'sell') renderView();
        }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'ss-add': {
        var pick = parseInt($('#ss-pick').value, 10); if (!pick) { modalErr('Choose who to add.'); break; }
        userStore({ id: pick, store_id: parseInt(el.getAttribute('data-store'), 10) }, storeById(parseInt(el.getAttribute('data-store'), 10)));
        break;
      }
      case 'ss-new': userModal(null, parseInt(el.getAttribute('data-store'), 10), storeById(parseInt(el.getAttribute('data-store'), 10))); break;
      case 'ss-remove': {
        var su = (S._users || []).filter(function (x) { return x.id === id; })[0], from = storeById(parseInt(el.getAttribute('data-store'), 10));
        if (!su || !from) break;
        openModal('Take ' + su.name + ' off ' + from.name + '?', '<div class="err m-err hidden"></div><p style="margin:0 0 12px">Where does ' + esc(su.name) + ' work now?</p>' +
          S.stores.filter(function (s2) { return s2.id !== from.id && s2.active; }).map(function (s2) {
            return '<button class="btn block" style="margin-bottom:8px" data-act="ss-move" data-id="' + su.id + '" data-to="' + s2.id + '" data-from="' + from.id + '">Move to ' + esc(s2.name) + '</button>';
          }).join('') +
          '<button class="btn block" style="margin-bottom:8px" data-act="ss-move" data-id="' + su.id + '" data-to="0" data-from="' + from.id + '">All stores (picks the store on the device)</button>' +
          (su.id !== S.user.id ? '<button class="btn block danger" data-act="ss-off" data-id="' + su.id + '" data-from="' + from.id + '">Nowhere: switch off their login</button>' : '') +
          '<p class="small muted" style="margin:10px 0 0">To delete the login completely, use Team → Staff logins → Edit → Remove staff.</p>');
        break;
      }
      case 'ss-move': userStore({ id: id, store_id: parseInt(el.getAttribute('data-to'), 10) }, storeById(parseInt(el.getAttribute('data-from'), 10))); break;
      case 'ss-off': userStore({ id: id, switch_off: 1 }, storeById(parseInt(el.getAttribute('data-from'), 10))); break;
      case 'st-new': storeModal(null); break;
      case 'st-edit': storeModal(storeById(id)); break;
      case 'theme-toggle': setTheme(isDark() ? 'light' : 'dark'); break;
      case 'theme-set':
        setTheme(el.getAttribute('data-t'));
        $$('.menu [data-act=theme-set]').forEach(function (b) { b.classList.toggle('active', b === el); });
        break;
      case 'pw': closeMenu(); passwordModal(); break;
      case 'settings': closeMenu(); settingsModal(); break;
      case 'coupons': closeMenu(); couponsModal(); break;
      case 'cpn-new': couponEdit(null); break;
      case 'cpn-edit': couponEdit((S._coupons || []).filter(function (x) { return x.id === id; })[0]); break;
      case 'install': installApp(); break;
      case 'install-hide': LS.set('fx_install_hide2', true); updateInstallBar(); break;
      case 'reload': location.reload(); break;
      case 'logout': logout(false); break;
      case 'logout-force': logout(true); break;
      case 'modal-close': closeModal(); break;
      // sell
      case 'cat': S.category = el.getAttribute('data-cat'); renderChips(); renderTiles(); break;
      case 'add': addToCart(id); break;
      case 'pick': if (!tapTooSoon()) pickGroup(el.getAttribute('data-g')); break;
      case 'bag-undo': bagUndo(); break;
      case 'sv':
        S.sellView = el.getAttribute('data-v'); LS.set('fx_sell_view', S.sellView);
        closeModal(); $('#tiles').classList.toggle('list', S.sellView === 'list'); renderTiles(); syncSortBtn(); break;
      case 'sort-open': sortModal(); break;
      case 'sort-set':
        S.sellSort = el.getAttribute('data-k'); LS.set('fx_sell_sort', S.sellSort);
        closeModal(); syncSortBtn(); renderTiles();
        toast('Sorted: ' + SORTS[S.sellSort]); break;
      case 'add-size': if (addToCart(id)) closeModal(); break;
      case 'custom-item': customItemModal(); break;
      case 'ci-name': $('#ci-name').value = el.getAttribute('data-v'); $('#ci-price').focus(); break;
      case 'ci-add': addCustomItem(); break;
      case 'pay-open':
        if (!S.cart.length) break;
        if (S.coupon && !cartTotals().couponOk) { toast('Coupon ' + S.coupon.code + ' needs a bag of at least ₹' + money(Math.round(S.coupon.min * 100)) + '. Add more or remove the coupon.', true); break; }
        payChooser(); break;
      case 'more2': couponDiscountModal(); break;
      case 'r-show': showReceipt(currentReceipt, false); break;
      case 'qty': {
        var qd = parseInt(el.getAttribute('data-d'), 10), ql = S.cart.filter(function (c) { return c.product_id === id; })[0];
        if (qd < 0 && ql && ql.qty === 1) {
          var qp = productById(id) || ql, qa = $('.added-pop'); if (qa) qa.remove();
          openModal('Remove from the bag?', '<p style="margin:0 0 14px"><b>' + esc(shortName(qp.name || '') + ' ' + (qp.variant || '')) + '</b> will be taken off this sale.</p>' +
            '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep</button><button class="btn danger" data-act="qty-remove" data-id="' + id + '">Remove</button></div>');
          break;
        }
        changeQty(id, qd); break;
      }
      case 'qty-remove': closeModal(); changeQty(id, -1); break;
      case 'cart-clear': {
        var n = 0; S.cart.forEach(function (c) { n += c.qty; });
        var ap = $('.added-pop'); if (ap) ap.remove();
        openModal('Empty the bag?', '<p style="margin:0 0 14px">' + (n === 1 ? 'The 1 item' : 'All ' + n + ' items') + (S.customer ? ', the customer' : '') + (S.coupon || S.discount ? ', the coupon and discount' : '') + ' will be taken off this sale.</p>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Keep</button><button class="btn danger" data-act="cart-clear-yes">Empty bag</button></div>');
        break;
      }
      case 'cart-clear-yes': {
        closeModal();
        var cb = bagSnapshot();
        S.cart = []; S.discount = null; S.customer = null; S.coupon = null; renderTiles(); renderCart();
        bagPop('Bag emptied', cb, 6000); break;
      }
      case 'coupon': couponModal(); break;
      case 'cp-remove': S.coupon = null; closeModal(); renderCart(); toast('Coupon removed.'); break;
      case 'cp-apply': {
        var code = ($('#cp-code').value || '').trim().toUpperCase();
        if (!code) { modalErr('Type the coupon code.'); break; }
        el.disabled = true;
        api('coupon_check', { body: { code: code, phone: S.customer ? S.customer.phone : '', store_id: curStoreId() } }).then(function (d) {
          var c = d.coupon;
          if (c.kind === 'free') {
            var fp = productById(c.free.product_id);
            if (!fp || fp.stock <= 0) { el.disabled = false; modalErr('The free gift for this coupon is out of stock at this store.'); return; }
          }
          S.coupon = c; closeModal(); renderCart();
          var t = cartTotals();
          toast(t.couponOk ? '🎟 Coupon ' + c.code + ' applied' + (c.kind === 'free' ? ' — free gift added.' : '.') : 'Coupon added, but the bag must be at least ₹' + money(Math.round(c.min * 100)) + '.', !t.couponOk);
        }).catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Coupons need internet to check.' : er.message); });
        break;
      }
      case 'cart-open': setCartOpen(true); break;
      case 'cart-close': setCartOpen(false); break;
      case 'customer': customerModal(); break;
      case 'discount': discountModal(); break;
      case 'c-save': {
        var ph = custPhone(), em = $('#c-email').value.trim().toLowerCase(), nm = titleCase($('#c-name').value);
        if (!ph && !em && !nm) { S.customer = null; closeModal(); renderCart(); break; }
        var phd = ph.replace(/\D/g, '');
        if (ph && (phd.length < 8 || phd.length > 15)) { modalErr('Enter the full mobile number.'); break; }
        if (/^91/.test(phd) && $('#c-phone').value.trim().charAt(0) !== '+' && !/^91[6-9]\d{9}$/.test(phd)) { modalErr('An Indian mobile has 10 digits. For another country, pick it in the list first.'); break; }
        if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { modalErr('That email does not look right.'); break; }
        if (!ph && !em) { modalErr('Add a mobile number or an email for the customer.'); break; }
        var f = S._found;
        S.customer = { phone: ph, name: nm, email: em, tier: f ? f.tier : null, prices: f && f.prices ? f.prices : null, exec_id: f ? f.exec_id : null };
        if (!isExec() && f && f.exec_id && !S.exec && execById(f.exec_id)) S.exec = f.exec_id;
        applyClientPrices();
        closeModal(); updateTileCounts(); renderCart(); break;
      }
      case 'c-remove': S.customer = null; applyClientPrices(); closeModal(); renderCart(); break;
      case 'd-type': {
        var t = el.getAttribute('data-t');
        $$('[data-act=d-type]').forEach(function (b) { b.classList.toggle('active', b === el); });
        $('.modal').setAttribute('data-type', t);
        $('#d-label').textContent = t === 'percent' ? 'Discount %' : 'Discount in ₹';
        break;
      }
      case 'd-save': {
        var type = $('.modal').getAttribute('data-type'), val = parseFloat($('#d-val').value);
        if (!(val > 0)) { S.discount = null; closeModal(); renderCart(); break; }
        if (type === 'percent' && val > 100) { modalErr('Percent cannot be more than 100.'); break; }
        var sub = calcTotals(cartLines(), null).subtotal;
        var pct = type === 'percent' ? val : (sub ? val * 100 * 100 / sub : 0);
        if (!isManager() && pct > S.settings.staff_max_discount + 0.001) { modalErr('Staff discounts are limited to ' + S.settings.staff_max_discount + '%.'); break; }
        S.discount = { type: type, value: val }; closeModal(); renderCart(); break;
      }
      case 'd-remove': S.discount = null; closeModal(); renderCart(); break;
      case 'pay': if (S.cart.length) payModal(el.getAttribute('data-m')); break;
      case 'pay-switch': {
        var to = el.getAttribute('data-m');
        if (!id) { closeModal(); payModal(to); break; }
        // A Razorpay QR is open: close it first so the customer cannot pay twice.
        if (zPaid !== afterSale) { repayOpen(id); break; }   // from Sales: the same sale takes the new method
        el.disabled = true;
        api('rzp_cancel', { body: { id: id, reason: 'Customer paid another way' } }).then(function (r) {
          closeModal();
          if (r.status === 'paid') { afterSale(r.sale); toast('The customer had already paid — sale completed.'); return; }
          payModal(to);
        }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      case 'copy-amount': {
        var amt = el.getAttribute('data-v');
        (navigator.clipboard ? navigator.clipboard.writeText(amt) : Promise.reject()).then(function () { toast('Amount ' + amt + ' copied.'); }, function () { toast('Amount: ' + amt); });
        break;
      }
      case 'cash-quick':
        $('#cash-in').value = el.getAttribute('data-v');
        $$('.note-btn').forEach(function (b) { b.classList.toggle('active', b === el); });
        updateChange(); break;
      case 'confirm-pay': confirmPay(el.getAttribute('data-m'), el); break;
      case 'z-cancel': setModalBody(cancelReasonHtml(id, 'z-back')); break;
      case 'z-back': if (zResume) zResume(); break;
      case 'rzp-paid':
        if (!confirm('Has the customer paid ' + $('.amount-big .val').textContent + ' by card? The sale gets the next receipt number.')) break;
        el.disabled = true;
        api('rzp_received', { body: { id: id } }).then(function (r) { closeModal(); (zPaid || repaid)(r.sale); if (S.view === 'sales') renderSales(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'cancel-save': {
        var why = cancelReason();
        if (!why) { modalErr('Choose a reason, or type it under Other.'); break; }
        el.disabled = true;
        api('rzp_cancel', { body: { id: id, reason: why } }).then(function (r) {
          closeModal();
          if (r.status === 'paid') { (zPaid || repaid)(r.sale); toast('The customer had already paid — sale completed.'); }
          else toast('Sale cancelled: ' + why + '. No money was taken and no number was used.');
          if (S.view === 'sales') renderSales();
        }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      // receipt
      case 'r-print': $('#print-area').innerHTML = paperHtml(currentReceipt); window.print(); break;
      case 'r-pdf': { if (window.FomaxoAndroid) { window.FomaxoAndroid.openUrl(currentReceipt.receipt_url); break; } var rf = $('#rframe'); try { rf.contentWindow.focus(); rf.contentWindow.print(); } catch (e) { window.open(currentReceipt.receipt_url, '_blank', 'noopener'); } break; }
      case 'r-wa': {
        var s = currentReceipt, digits = (s.customer_phone || '').replace(/\D/g, '');
        window.open('https://wa.me/' + digits + '?text=' + encodeURIComponent(receiptText(s)), '_blank', 'noopener');
        break;
      }
      case 'r-copy': {
        var url = currentReceipt.receipt_url;
        (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast('Receipt link copied.'); }, function () { prompt('Copy this link:', url); });
        break;
      }
      case 'r-email': location.href = 'mailto:' + encodeURIComponent(currentReceipt.customer_email || '') + '?subject=' + encodeURIComponent(S.settings.store_name + ' receipt ' + currentReceipt.receipt_no) + '&body=' + encodeURIComponent(receiptText(currentReceipt)); break;
      case 'r-void': voidModal(currentReceipt); break;
      case 'v-save': {
        var reason = $('#v-reason').value.trim();
        if (!reason) { modalErr('Please give a reason.'); break; }
        el.disabled = true;
        api('void_sale', { body: { id: id, reason: reason, restock: $('#v-restock').checked ? 1 : 0 } }).then(function () {
          closeModal(); toast('Sale voided.'); refreshProducts(); if (S.view === 'sales') loadSales();
        }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      // stock
      case 'sf': S.stockFilter = el.getAttribute('data-f'); renderStockBody(); break;
      case 'p-new': productModal(null); break;
      case 'p-edit': productModal(productById(id)); break;
      case 'p-adjust': adjustModal(productById(id)); break;
      case 'p-history': historyModal(productById(id)); break;
      case 'a-save': {
        var r = $('#a-reason').value, n = parseInt($('#a-num').value, 10);
        if (isNaN(n)) { modalErr('Enter a number.'); break; }
        var sign = REASONS.filter(function (x) { return x[0] === r; })[0][2];
        var body = { product_id: id, reason: r, note: $('#a-note').value, store_id: curStoreId() };
        if (r === 'count') { if (n < 0) { modalErr('Count cannot be negative.'); break; } body.counted = n; }
        else body.change = sign === 2 ? n : sign * Math.abs(n);
        el.disabled = true;
        api('stock_adjust', { body: body }).then(function () { closeModal(); toast('Stock updated.'); refreshProducts(); })
          .catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Needs internet to change stock.' : er.message); });
        break;
      }
      // sales
      case 'repay-open': repayOpen(id); break;
      case 's-delete':
        if (!confirm('Delete this unpaid order for good? It had no receipt number, so no numbers are skipped.')) break;
        el.disabled = true;
        api('sale_delete', { body: { id: id } }).then(function () { closeModal(); toast('Order deleted.'); if (S.view === 'sales') renderSales(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 's-cancel': zPaid = repaid; openModal('Cancel this sale', cancelReasonHtml(id, 's-open')); break;
      case 'repay': {
        var rm = el.getAttribute('data-m');
        if (rm === 'rzp-card') { rzpShow(api('sale_repay', { body: { id: id, method: 'razorpay', as: 'card' }, timeout: 30000 }), null, repaid); break; }
        if (!confirm('Mark this sale paid by ' + (rm === 'upi' ? 'UPI (Paytm)' : METHOD[rm]) + '? It gets the next receipt number.')) break;
        el.disabled = true;
        api('sale_repay', { body: { id: id, method: rm } }).then(function (d) { closeModal(); repaid(d.sale); })
          .catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Needs internet.' : er.message); });
        break;
      }
      case 's-open':
        api('sale_get', { query: '&id=' + id }).then(function (d) { showReceipt(d.sale, false); }).catch(function (er) { toast(er.message, true); });
        break;
      case 'q-view': showReceipt(S.queue[parseInt(el.getAttribute('data-i'), 10)].local, false); break;
      case 'sync-now': syncQueue(); break;
      case 'q-retry': delete S.queue[parseInt(el.getAttribute('data-i'), 10)].error; saveQueue(); syncQueue().then(function () { if (S.view === 'sales') renderSales(); }); break;
      case 'q-drop':
        if (confirm('Discard this offline sale? It will not be recorded and stock will not change.')) {
          S.queue.splice(parseInt(el.getAttribute('data-i'), 10), 1); saveQueue(); updateNet(); renderSales(); refreshProducts();
        }
        break;
      // reports
      case 'r-preset': {
        var pr = el.getAttribute('data-p'), rg = presetRange(pr);
        S.report = { preset: pr, from: rg.from, to: rg.to };
        $('#rf').value = rg.from; $('#rt').value = rg.to;
        $$('[data-act=r-preset]').forEach(function (b) { b.classList.toggle('active', b === el); });
        loadReport(); break;
      }
      // staff
      // ---- sales executives
      case 'deal': dealModal(id); break;
      case 'deal-quick': $('#deal-in').value = el.getAttribute('data-v'); $('#deal-in').dispatchEvent(new Event('input')); break;
      case 'deal-save': {
        var dl = S.cart.filter(function (c) { return c.product_id === id; })[0], dp = productById(id), dv = $('#deal-in').value;
        if (!dl || !dp) { closeModal(); break; }
        if (dv === '' || toFils(dv) < 0) { modalErr('Type the price.'); break; }
        var df = toFils(dv);
        if (df === dp.price) { dl.deal = null; dl.dealSrc = null; } else { dl.deal = df; dl.dealSrc = 'manual'; }
        closeModal(); renderCart(); toast(df === dp.price ? 'Back to list price.' : 'Price set: ' + inr(df) + ' each.');
        break;
      }
      case 'soldby': soldByModal(); break;
      case 'deal-ask': {
        var ap = productById(id), av = toFils($('#deal-in').value);
        if (!ap) break;
        el.disabled = true;
        api('price_ask', { body: { product_id: id, price: av, customer_name: S.customer ? S.customer.name : '', customer_phone: S.customer ? S.customer.phone : '' } }).then(function (d) {
          setModalBody('<div class="ask-wait" id="ask-wait"><div class="spinner big-spin"></div><div class="fb-q">Waiting for the manager…</div>' +
            '<p class="muted"><b>' + esc(shortName(ap.name)) + ' ' + esc(ap.variant) + '</b> at <b class="num">' + inr(av) + '</b> (list ' + inr(ap.price) + ')</p>' +
            '<p class="small muted">The manager sees Allow / Refuse at the top of their screen. This changes by itself when they answer.</p></div>' +
            '<div class="modal-foot"><button class="btn" data-act="modal-close">Close</button></div>');
          askWait(d.id, id, av);
        }).catch(function (er) { el.disabled = false; modalErr(er.offline ? 'Needs internet to ask the manager.' : er.message); });
        break;
      }
      case 'ask-yes': case 'ask-no':
        el.disabled = true;
        api('price_decide', { body: { id: id, approve: act === 'ask-yes' ? 1 : 0 } }).then(function () { toast(act === 'ask-yes' ? '✓ Price allowed.' : 'Price refused.'); checkPriceAsks(); })
          .catch(function (er) { toast(er.message, true); checkPriceAsks(); });
        break;
      case 'rules-open': rulesModal(); break;
      case 'rules-save': {
        var items = $$('.rule-row').map(function (r) {
          return { id: parseInt(r.getAttribute('data-id'), 10), com_kind: $('.r-kind', r).value, com_val: $('.r-com', r).value, max_below_pct: $('.r-lim', r).value };
        });
        el.disabled = true;
        api('product_rules_save', { body: { items: items } }).then(function () { closeModal(); toast('Saved. New sales use these rules.'); refreshProducts(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      case 'soldby-pick': S.exec = id || null; closeModal(); renderCart(); break;
      case 'fb-rate': {
        S._fbRating = parseInt(el.getAttribute('data-r'), 10);
        $$('.face').forEach(function (b) { b.classList.toggle('picked', b === el); });
        sendFeedback('').then(function () { feedbackMore(S._fbRating); }).catch(function (er) { toast(er.offline ? 'Needs internet.' : er.message, true); });
        break;
      }
      case 'fb-tag': { el.classList.toggle('active'); var nt = $('#fb-note'), tg = el.textContent; if (el.classList.contains('active')) nt.value = (nt.value ? nt.value + ', ' : '') + tg; else nt.value = nt.value.split(', ').filter(function (x) { return x !== tg; }).join(', '); break; }
      case 'fb-save': sendFeedback($('#fb-note').value.trim()).then(function () { $('#fb-more').innerHTML = '<div class="small ok-text">✓ Thank you — feedback saved.</div>'; }).catch(function (er) { toast(er.message, true); }); break;
      case 'fu-from-sale': {
        var rs = currentReceipt || {};
        var pre = { sale_id: rs.id, customer_id: rs.customer_id, name: rs.customer_name || '', phone: rs.customer_phone || '', exec_id: rs.exec_id };
        S._afterCall = function () { doneScreen(rs); };
        callModal(pre); break;
      }
      case 'fu-new': S._afterCall = null; callModal({}); break;
      case 'cl-call': { var cc = S._client || {}; S._afterCall = function () { clientModal(cc.id); }; callModal({ customer_id: cc.id, name: cc.name, phone: cc.phone, exec_id: cc.exec_id }); break; }
      case 'fu-when': $('#fu-due').value = el.getAttribute('data-v'); $('#fu-due').dispatchEvent(new Event('change')); break;
      case 'fu-why': { var rr = $('#fu-reason'); rr.value = rr.value ? rr.value + ', ' + el.textContent : el.textContent; break; }
      case 'fu-save': {
        var pr0 = S._fuPre || {}, body = { id: pr0.id || 0, customer_id: pr0.customer_id || 0, sale_id: pr0.sale_id || 0, due: $('#fu-due').value, reason: $('#fu-reason').value.trim() };
        if ($('#fu-phone')) { body.phone = joinPhone($('#fu-cc').value, $('#fu-phone').value); body.name = titleCase($('#fu-name').value); if ($('#fu-phone').value.replace(/\D/g, '').length < 8) { modalErr('Type the customer’s full mobile number.'); break; } }
        else if (!pr0.customer_id && pr0.phone) { body.phone = pr0.phone; body.name = pr0.name; }
        if ($('#fu-owner')) body.owner_id = parseInt($('#fu-owner').value, 10);
        el.disabled = true;
        api('followup_save', { body: body }).then(function () {
          toast('📞 Call saved for ' + niceDate(body.due + ' 00:00:00').split(',')[0] + '.');
          var after = S._afterCall; S._afterCall = null;
          if (after) after(); else closeModal();
          if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay();
          updateCallCount();
        }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      case 'fu-done':
        openModal('What did they say?', '<div class="err m-err hidden"></div><input class="input" id="fr-note" maxlength="200" placeholder="e.g. Coming on Saturday" autofocus style="margin-bottom:14px">' +
          '<label class="check"><input type="checkbox" id="fr-again"> Call them again</label><div id="fr-when" class="hidden"><div class="chips wrap" style="margin:6px 0 8px">' + [[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week'], [30, 'In a month']].map(function (w) { return '<button class="chip" data-act="fr-day" data-v="' + addDays(w[0]) + '">' + w[1] + '</button>'; }).join('') + '</div><input class="input" type="date" id="fr-due" value="' + addDays(7) + '"></div>' +
          '<div class="modal-foot"><button class="btn" data-act="modal-close">Cancel</button><button class="btn gold big" data-act="fr-save" data-id="' + id + '">✓ Save</button></div>');
        $('#fr-again').addEventListener('change', function (e2) { $('#fr-when').classList.toggle('hidden', !e2.target.checked); });
        break;
      case 'fr-day': $('#fr-due').value = el.getAttribute('data-v'); $$('[data-act=fr-day]').forEach(function (b) { b.classList.toggle('active', b === el); }); break;
      case 'fr-save': {
        var fnote = $('#fr-note').value.trim(), again = $('#fr-again').checked, fdue = $('#fr-due').value;
        el.disabled = true;
        api('followup_result', { body: { id: id, result: 'done', note: fnote, again_due: again ? fdue : '' } })
          .then(function () { closeModal(); toast(again ? '✓ Done. Next call saved.' : '✓ Done.'); if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay(); updateCallCount(); })
          .catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      }
      case 'fu-noans': case 'fu-lost': case 'fu-reopen': {
        var res = act === 'fu-noans' ? 'no_answer' : act === 'fu-lost' ? 'not_interested' : 'reopen';
        el.disabled = true;
        api('followup_result', { body: { id: id, result: res } }).then(function () {
          toast(res === 'no_answer' ? 'No answer — moved to tomorrow.' : res === 'reopen' ? 'Back on today’s calls.' : 'Closed: not interested.');
          if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay(); updateCallCount();
        }).catch(function (er) { el.disabled = false; toast(er.message, true); });
        break;
      }
      case 'cl-tab': S.clientTab = el.getAttribute('data-t'); renderClients(); break;
      case 'call-tab': S.callTab = el.getAttribute('data-t'); renderClients(); break;
      case 'cl-open': closeModal(); clientModal(id); break;
      case 'cl-new': clientModal(0, { id: 0, name: '', phone: '', area: S.clientArea || '', exec_id: null }); break;
      case 'cl-sell': {
        var sc = S._client; if (!sc) break;
        api('customer', { query: '&phone=' + encodeURIComponent(sc.phone || '') }).then(function (d) {
          var cu = d.customer || {};
          S.customer = { phone: sc.phone, name: titleCase(sc.name), email: sc.email || '', tier: cu.tier || null, prices: cu.prices || null, exec_id: cu.exec_id || null };
          if (!isExec() && cu.exec_id && execById(cu.exec_id)) S.exec = cu.exec_id;
          applyClientPrices(); closeModal(); S.view = 'sell'; renderView(); toast('Selling to ' + titleCase(sc.name || sc.phone) + '.');
        }).catch(function (er) { toast(er.message, true); });
        break;
      }
      case 'cl-price-del': {
        var pc = S._client;
        api('client_price_delete', { body: { customer_id: pc.id, product_id: parseInt(el.getAttribute('data-pid'), 10) } }).then(function (d) { toast('Price removed. List price from now on.'); clientModal(pc.id, d.client); }).catch(function (er) { modalErr(er.message); });
        break;
      }
      case 'cl-area-give': if (!(S._areas || []).length) { toast('No areas yet. Open a client and type their area first.', true); break; } areaGiveModal(); break;
      case 'ag-save': {
        var ga = $('#ag-area').value, ge = parseInt($('#ag-exec').value, 10);
        api('client_assign', { body: { area: ga, exec_id: ge } }).then(function (r) { closeModal(); toast(r.changed + ' client' + (r.changed === 1 ? '' : 's') + ' in ' + ga + ' given to ' + (execById(ge) ? execById(ge).name : 'nobody') + '.'); loadClients(); }).catch(function (er) { modalErr(er.message); });
        break;
      }
      case 'chat-with': S.chatWith = id; $$('.chat-person').forEach(function (b) { b.classList.toggle('active', b === el); }); renderChatMain(); break;
      case 'chat-back': S.chatWith = null; renderChatMain(); loadChatList(); break;
      case 'chat-send': chatSend(); break;
      case 'chat-quick': chatSend(el.textContent); break;
      case 'chat-attach': chatAttachModal('client'); break;
      case 'chat-att-tab': chatAttachModal(el.getAttribute('data-t')); break;
      case 'chat-att-pick': S.chatAtt = { kind: el.getAttribute('data-k'), id: id, label: el.getAttribute('data-l') }; closeModal(); chatAttShow(); if ($('#chat-in')) $('#chat-in').focus(); break;
      case 'chat-att-x': S.chatAtt = null; chatAttShow(); break;
      case 'chat-exec': S.chatWith = id; S.view = 'chat'; renderView(); break;
      case 'route-open': closeModal(); routeMap(id, el.getAttribute('data-day') || null); break;
      case 'map-day': if (S._map) { var md = new Date(S._map.day + 'T12:00:00'); md.setDate(md.getDate() + parseInt(el.getAttribute('data-d'), 10)); var mds = ymd(md); if (mds <= addDays(0)) { S._map.day = mds; loadMapDay(); } } break;
      case 'map-pin': { var it = S._map && S._map.items[parseInt(el.getAttribute('data-i'), 10)]; if (it) { S._map.lmap.setView(it.mk.getLatLng(), 15); it.mk.openPopup(); $('#map-box').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } break; }
      case 'punch': punch(el.getAttribute('data-d')); break;
      case 'punch-track': LS.set('fx_track_ok_' + S.user.id, true); closeModal(); S._punchGo(true); break;
      case 'punch-notrack': closeModal(); S._punchGo(false); break;
      case 'punch-finger': fingerGo(); break;
      case 'punch-reg': S._forceReg = true; el.remove(); fingerGo(); break;
      case 'punch-selfie': selfiePunch(true); break;
      case 'punch-send-selfie': el.disabled = true; punchSend({ how: 'selfie', photo: S._selfie }).catch(function (er) { el.disabled = false; modalErr(er.message); }); break;
      case 'att-days': attDaysModal(id); break;
      case 'att-hours': attHoursModal(id); break;
      case 'att-photo': api('att_photo', { query: '&id=' + id }).then(function (d) { openModal('Selfie', (d.in ? '<p class="small muted">Punch in</p><img class="selfie-prev" src="' + d.in + '" alt="">' : '') + (d.out ? '<p class="small muted">Punch out</p><img class="selfie-prev" src="' + d.out + '" alt="">' : '')); }).catch(function (er) { toast(er.message, true); }); break;
      case 'wh-day': el.classList.toggle('active'); break;
      case 'wh-save':
        api('att_hours_save', { body: { user_id: id, start: $('#wh-s').value, end: $('#wh-e').value, track_every: parseInt($('#wh-t').value, 10), days: $$('[data-act=wh-day].active').map(function (b) { return parseInt(b.getAttribute('data-v'), 10); }) } })
          .then(function () { closeModal(); toast('Working hours saved.'); loadAttTeam(); }).catch(function (er) { modalErr(er.message); });
        break;
      case 'ci-open': checkinModal(null); break;
      case 'cl-checkin': { var cc2 = S._client || {}; closeModal(); checkinModal({ customer_id: cc2.id, name: cc2.name || cc2.phone, sub: cc2.area || 'Client' }); break; }
      case 'lead-checkin': { var lc = (S._leads || []).filter(function (x) { return x.id === id; })[0]; if (lc) checkinModal({ lead_id: lc.id, name: lc.name || lc.phone, sub: 'Lead · ' + (lc.area || '') }); break; }
      case 'ci-pick': { var k = el.getAttribute('data-k'); S._ci = { customer_id: k === 'c' ? id : 0, lead_id: k === 'l' ? id : 0, name: el.getAttribute('data-n'), sub: el.getAttribute('data-s') || (k === 'n' ? 'Someone new' : '') }; ciWho(); break; }
      case 'ci-change': S._ci = null; ciWho(); break;
      case 'ci-tag': { var cn = $('#ci-note'); cn.value = cn.value ? cn.value + ', ' + el.textContent : el.textContent; break; }
      case 'ci-save': {
        if (!S._ci) { modalErr('Pick who you are visiting, or type a new name.'); break; }
        el.disabled = true; el.textContent = 'Getting location…';
        var ci = S._ci;
        getPos(10000).then(function (pos) {
          var body = { customer_id: ci.customer_id || 0, lead_id: ci.lead_id || 0, name: ci.name, note: $('#ci-note').value.trim() };
          if (pos) { body.lat = pos.lat; body.lng = pos.lng; body.acc = pos.acc; }
          return api('f_checkin', { body: body }).then(function () { closeModal(); toast('📍 Checked in at ' + titleCase(ci.name) + ', ' + niceTime(stamp()) + (pos ? '.' : ' (location was off).')); if (S.view === 'me') renderMyDay(); else if (S.view === 'clients') loadClients(); });
        }).catch(function (er) { el.disabled = false; el.textContent = '📍 Check in now'; modalErr(er.message); });
        break;
      }
      case 'lead-tab': S.leadTab = el.getAttribute('data-t'); renderClients(); break;
      case 'lead-new': leadModal(null); break;
      case 'lead-edit': leadModal((S._leads || []).filter(function (x) { return x.id === id; })[0]); break;
      case 'lead-move': {
        var ns = el.getAttribute('data-s'); el.disabled = true;
        api('f_lead_status', { body: { id: id, status: ns } }).then(function () { toast(ns === 'won' ? '🎉 Won! They are now your client.' : ns === 'lost' ? 'Marked lost.' : ns === 'talking' ? 'Moved to Talking.' : 'Back to New.'); loadClients(); }).catch(function (er) { el.disabled = false; toast(er.message, true); });
        break;
      }
      case 'quote-make': quoteMake(); break;
      case 'qv-days': S._qDays = parseInt(el.getAttribute('data-v'), 10); $$('[data-act=qv-days]').forEach(function (b) { b.classList.toggle('active', b === el); }); break;
      case 'qv-save': el.disabled = true; quoteSave(); break;
      case 'q-tab': S.quoteTab = el.getAttribute('data-t'); renderClients(); break;
      case 'q-open': { var qq = (S._quotes || []).filter(function (x) { return x.id === id; })[0]; if (qq) quoteModal(qq); break; }
      case 'q-pdf': { var qu = S._quote; if (window.FomaxoAndroid) { window.FomaxoAndroid.openUrl(qu.url); break; } var qf = $('#qframe'); try { qf.contentWindow.focus(); qf.contentWindow.print(); } catch (e) { window.open(qu.url, '_blank', 'noopener'); } break; }
      case 'q-print': {
        var pq = S._quote, st0 = curStore ? curStore() : {};
        $('#print-area').innerHTML = paperHtml({ receipt_no: pq.quote_no, created_at: pq.created_at, staff_name: pq.exec_name || S.user.name, customer_name: titleCase(pq.name || ''), customer_phone: pq.phone,
          store_name: st0.name, store_address: st0.address, store_phone: st0.phone, subtotal: pq.subtotal, discount: pq.discount, coupon_disc: 0, vat: pq.vat, total: pq.total, receipt_url: pq.url,
          items: pq.items.map(function (i) { return { name: i.name, variant: i.variant, qty: i.qty, price: i.price, line_total: i.price * i.qty }; }) }, pq);
        window.print(); break;
      }
      case 'q-copy': { var qurl = S._quote.url; (navigator.clipboard ? navigator.clipboard.writeText(qurl) : Promise.reject()).then(function () { toast('Quotation link copied.'); }, function () { prompt('Copy this link:', qurl); }); break; }
      case 'q-sell': quoteSell(S._quote); break;
      case 'q-lost': case 'q-reopen': api('f_quote_status', { body: { id: S._quote.id, status: act === 'q-lost' ? 'lost' : 'open' } }).then(function () { closeModal(); toast(act === 'q-lost' ? 'Marked lost.' : 'Open again for 7 days.'); if (S.view === 'clients') loadClients(); }).catch(function (er) { toast(er.message, true); }); break;
      case 'due-tab': S.dueTab = el.getAttribute('data-t'); renderClients(); break;
      case 'cl-owes': { var oc = S._client; if (oc) dueNewModal(oc); break; }
      case 'du-day': $('#du-date').value = el.getAttribute('data-v'); $$('[data-act=du-day]').forEach(function (b) { b.classList.toggle('active', b === el); }); break;
      case 'du-save':
        api('f_due_save', { body: { customer_id: id, amount: toFils($('#du-amt').value), due_date: $('#du-date').value, note: $('#du-note').value.trim() } })
          .then(function () { closeModal(); toast('💰 Saved. You get a reminder when it is due.'); if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay(); }).catch(function (er) { modalErr(er.message); });
        break;
      case 'due-paid': { var dd = (S._dues || []).filter(function (x) { return x.id === id; })[0]; if (dd) duePaidModal(dd); break; }
      case 'dp-m': S._dpM = el.getAttribute('data-v'); $$('[data-act=dp-m]').forEach(function (b) { b.classList.toggle('active', b === el); }); break;
      case 'dp-save':
        api('f_due_pay', { body: { id: id, amount: toFils($('#dp-amt').value), method: S._dpM || 'cash', next_date: $('#dp-date').value } })
          .then(function (r) { closeModal(); toast(r.paid_off ? '✓ Fully paid. Thank you!' : '✓ Saved. ' + inr(r.left) + ' still to pay.'); if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay(); }).catch(function (er) { modalErr(er.message); });
        break;
      case 'due-remind': api('f_due_reminded', { body: { id: id } }).catch(function () {}); return;
      case 'due-later':
        openModal('Pay later', '<div class="chips wrap" style="margin-bottom:12px">' + [[1, 'Tomorrow'], [3, 'In 3 days'], [7, 'Next week']].map(function (w) { return '<button class="chip" data-act="dl-pick" data-id="' + id + '" data-v="' + addDays(w[0]) + '">' + w[1] + '</button>'; }).join('') + '</div>');
        break;
      case 'dl-pick': api('f_due_later', { body: { id: id, due_date: el.getAttribute('data-v') } }).then(function () { closeModal(); toast('Moved.'); if (S.view === 'clients') loadClients(); else if (S.view === 'me') renderMyDay(); }).catch(function (er) { toast(er.message, true); }); break;
      case 'po-open': payoutModal(); break;
      case 'lv-open': leaveModal(); break;
      case 'lv-kind': S._lvKind = el.getAttribute('data-v'); $$('[data-act=lv-kind]').forEach(function (b) { b.classList.toggle('active', b === el); }); $('#lv-to-f').classList.toggle('hidden', S._lvKind === 'half'); break;
      case 'lv-save':
        api('x_leave_save', { body: { kind: S._lvKind, from: $('#lv-from').value, to: S._lvKind === 'half' ? $('#lv-from').value : $('#lv-to').value, reason: $('#lv-why').value.trim() } })
          .then(function () { toast('🌴 Sent. Your manager will approve it.'); $('#lv-why').value = ''; loadMyLeaves(); if (S.view === 'me') loadAtt(); }).catch(function (er) { modalErr(er.message); });
        break;
      case 'lv-cancel': api('x_leave_cancel', { body: { id: id } }).then(function () { loadMyLeaves(); if (S.view === 'me') loadAtt(); }).catch(function (er) { toast(er.message, true); }); break;
      case 'lv-ok': decide('lv', id, 'approved'); break;
      case 'lv-no': decide('lv', id, 'rejected'); break;
      case 'lv-undo': decide('lv', id, 'pending'); break;
      case 'lv-all': allLeavesModal(); break;
      case 'ex-open': expenseModal(); break;
      case 'ex-kind': S._exKind = el.getAttribute('data-v'); $$('[data-act=ex-kind]').forEach(function (b) { b.classList.toggle('active', b === el); }); $('#ex-km-f').classList.toggle('hidden', S._exKind !== 'fuel' && S._exKind !== 'travel'); break;
      case 'ex-save':
        el.disabled = true;
        api('x_expense_save', { body: { kind: S._exKind, amount: toFils($('#ex-amt').value), day: $('#ex-day').value, km: parseInt($('#ex-km').value, 10) || 0, note: $('#ex-note').value.trim(), photo: S._exPhoto } })
          .then(function () { toast('🧾 Sent. Your manager will approve it.'); expenseModal(); }).catch(function (er) { el.disabled = false; modalErr(er.message); });
        break;
      case 'ex-cancel': api('x_expense_cancel', { body: { id: id } }).then(loadMyExpenses).catch(function (er) { toast(er.message, true); }); break;
      case 'ex-ok': decide('ex', id, 'approved'); break;
      case 'ex-no': decide('ex', id, 'rejected'); break;
      case 'ex-all': allExpensesModal(); break;
      case 'ex-bill': api('x_expense_photo', { query: '&id=' + id }).then(function (d) { var w = window.open(''); if (w && d.photo) { w.document.title = 'Bill'; w.document.body.style.margin = '0'; w.document.body.innerHTML = '<img src="' + d.photo + '" style="max-width:100%">'; } else if (d.photo) { toast('Allow pop-ups to see the bill.', true); } }).catch(function (er) { toast(er.message, true); }); break;
      case 'cat-new': catalogPick(null); break;
      case 'cl-catalog': catalogPick(S._client); break;
      case 'cat-tog': if (S._cat.picked[id]) delete S._cat.picked[id]; else S._cat.picked[id] = 1; renderCatList(); break;
      case 'cat-all': (S._cat.shown || []).forEach(function (x) { S._cat.picked[x] = 1; }); renderCatList(); break;
      case 'cat-save': catalogSave(); break;
      case 'cat-open': { var cc = (S._catalogs || []).filter(function (x) { return x.id === id; })[0]; if (cc) catalogModal(cc); break; }
      case 'cat-pdf': { var cu = S._catalog; if (window.FomaxoAndroid) { window.FomaxoAndroid.openUrl(cu.url); break; } var cf = $('#catframe'); try { cf.contentWindow.focus(); cf.contentWindow.print(); } catch (e) { window.open(cu.url, '_blank', 'noopener'); } break; }
      case 'cat-copy': { var curl = S._catalog.url; (navigator.clipboard ? navigator.clipboard.writeText(curl) : Promise.reject()).then(function () { toast('Catalogue link copied.'); }, function () { prompt('Copy this link:', curl); }); break; }
      case 'po-pay': {
        var pr = (S._po || []).filter(function (x) { return x.user_id === id; })[0]; if (!pr) break;
        openModal('Mark paid · ' + pr.name, '<div class="err m-err hidden"></div><label class="field"><span>Amount paid (₹)</span><input class="input big-in" id="pp-amt" type="number" inputmode="decimal" value="' + (pr.to_pay / 100) + '">' + (pr.expenses ? '<span class="small muted">' + money(pr.commission) + ' commission + ' + money(pr.expenses) + ' expenses</span>' : '') + '</label>' +
          '<label class="field"><span>How (optional)</span><input class="input" id="pp-note" maxlength="100" placeholder="e.g. UPI, cash, with salary"></label>' +
          '<div class="modal-foot"><button class="btn" data-act="po-back">Back</button><button class="btn ok-btn big" data-act="po-save" data-id="' + id + '">✓ Mark paid</button></div>');
        break;
      }
      case 'po-back': payoutModal(S._poMonth); break;
      case 'po-save': api('f_payout_mark', { body: { user_id: id, month: S._poMonth, amount: toFils($('#pp-amt').value), note: $('#pp-note').value.trim() } }).then(function () { toast('Marked paid.'); payoutModal(S._poMonth); }).catch(function (er) { modalErr(er.message); }); break;
      case 'po-undo': api('f_payout_mark', { body: { user_id: id, month: S._poMonth, undo: 1 } }).then(function () { loadPayouts(S._poMonth); }).catch(function (er) { toast(er.message, true); }); break;
      case 'po-csv': {
        var rows = [['Sales executive', 'Sales', 'Sold (Rs)', 'Commission (Rs)', 'Expenses (Rs)', 'To pay (Rs)', 'Paid (Rs)', 'Paid on', 'Note']].concat((S._po || []).map(function (r) { return [r.name, r.sales, (r.total / 100).toFixed(2), (r.commission / 100).toFixed(2), (r.expenses / 100).toFixed(2), (r.to_pay / 100).toFixed(2), (r.paid / 100).toFixed(2), r.paid_at || '', r.paid_note]; }));
        var csv = rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
        var ca = document.createElement('a'); ca.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); ca.download = 'commission-' + S._poMonth + '.csv'; document.body.appendChild(ca); ca.click(); ca.remove();
        break;
      }
      case 'sum-open': summaryModal(); break;
      case 'sum-hide': LS.set('fx_sum_sent', addDays(0)); checkSummaryBar(); break;
      case 'sm-copy': (navigator.clipboard ? navigator.clipboard.writeText(S._sum.text) : Promise.reject()).then(function () { toast('Copied.'); }).catch(function () { toast('Could not copy.', true); }); break;
      case 'sm-send': {
        var to = ($('#sm-to').value || '').replace(/\D/g, '');
        if (to.length === 10) to = '91' + to;
        if (to !== (S._sum.send_to || '')) api('f_summary_to', { body: { phone: to } }).catch(function () {});
        window.open(waLink(to, S._sum.text), '_blank');
        LS.set('fx_sum_sent', addDays(0)); checkSummaryBar();
        break;
      }
      case 'exec-day': S.meUser = id; S.view = 'me'; renderView(); break;
      case 'u-new-exec': S._newRole = 'sales'; userModal(null); break;
      case 'u-edit-exec': api('users').then(function (d) { S._users = d.users; userModal(d.users.filter(function (u) { return u.id === id; })[0]); }).catch(function (er) { toast(er.message, true); }); break;
      case 'u-new': userModal(null); break;
      case 'u-edit': userModal((S._users || []).filter(function (u) { return u.id === id; })[0], null, el.getAttribute('data-back') ? storeById(parseInt(el.getAttribute('data-back'), 10)) : null); break;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalState && !$('.modal-back [data-act=confirm-pay]') && !$('.modal-back [data-act=rzp-paid]')) closeModal();
    if (e.key === 'Enter' && e.target.id === 'c-phone') { e.preventDefault(); findCustomer(); }
    if (e.key === 'Enter' && (e.target.id === 'ci-price' || e.target.id === 'ci-name')) { e.preventDefault(); if (e.target.id === 'ci-name') $('#ci-price').focus(); else addCustomItem(); }
    if (e.key === 'Enter' && e.target.id === 'cash-in') { e.preventDefault(); var b = $('[data-act=confirm-pay]'); if (b) b.click(); }
  });
  window.addEventListener('online', function () { setOnline(true); refreshProducts(); });
  window.addEventListener('offline', function () { setOnline(false); });

  // ---------------------------------------------------------------- start
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      // Check for a new version when the app is opened again, comes back to the screen or back online, and every 10 minutes.
      var check = function () { if (navigator.onLine) reg.update().catch(function () {}); };
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('online', check);
      setInterval(check, 10 * 60 * 1000);
    }).catch(function () { /* app still works online */ });
    // A new version took over: reload once, but never in the middle of a sale.
    var hadController = !!navigator.serviceWorker.controller, reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloading) { hadController = true; return; }
      var reloadWhenFree = function () {
        if (S.cart.length || modalState) { setTimeout(reloadWhenFree, 5000); return; }
        reloading = true; location.reload();
      };
      reloadWhenFree();
    });
  }
  setInterval(function () {
    if (!S.token) return;
    if (S.view === 'sell' || S.view === 'stock') refreshProducts();
    syncQueue();
  }, 30000);

  applyTheme();
  if (S.token && S.user && S.settings) {
    renderApp();
    refreshMe().then(function () { if (S.token) { updateNet(); } });
    refreshProducts().then(syncQueue);
  } else {
    renderLogin();
  }
})();
