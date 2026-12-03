/* DengueCast · capa visual: ficha sencilla + "Mayor detalle" y título que se escribe.
   No cambia cálculos: lee la ficha que ya genera app.js y la presenta en lenguaje simple. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Título que se escribe ---------- */
  function typeTitle() {
    var h = document.getElementById('hero-title');
    if (!h || h.dataset.typed) return;
    var text = h.textContent.trim();
    h.dataset.typed = '1';
    h.setAttribute('aria-label', text);
    h.classList.add('typing');
    h.innerHTML = '<span class="tw-ghost" aria-hidden="true"></span><span class="tw-live" aria-hidden="true"><span class="tw-text"></span><span class="tw-caret"></span></span>';
    h.querySelector('.tw-ghost').textContent = text;
    var out = h.querySelector('.tw-text');
    if (reduce) { out.textContent = text; h.classList.add('typed'); return; }
    var i = 0;
    (function step() {
      i += 1;
      out.textContent = text.slice(0, i);
      if (i < text.length) {
        var ch = text.charAt(i - 1);
        setTimeout(step, ch === ' ' ? 70 : ch === '.' ? 200 : 48 + Math.random() * 40);
      } else {
        setTimeout(function () { h.classList.add('typed'); }, 2200);
      }
    })();
  }

  /* ---------- Ficha sencilla ---------- */
  var LEVELS = {
    VERDE: { i: 0, name: 'Riesgo bajo', say: 'Sin señales de alarma.' },
    AMARILLO: { i: 1, name: 'Riesgo moderado', say: 'Podría haber más casos de lo normal.' },
    NARANJA: { i: 2, name: 'Riesgo alto', say: 'Probablemente habrá más casos de lo normal.' },
    ROJO: { i: 3, name: 'Riesgo muy alto', say: 'Probable brote de dengue.' }
  };
  var COLORS = ['#157347', '#d4a017', '#e07b16', '#b3262e'];
  var expanded = false;

  function num(s) {
    var m = String(s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('es-PE'); }

  function build(detail) {
    var pill = detail.querySelector('.big-level');
    if (!pill || detail.querySelector('.plain')) return;
    var lv = LEVELS[pill.textContent.trim().toUpperCase()];
    if (!lv) return;
    var title = (detail.querySelector('h3') || {}).textContent || '';
    var sub = (detail.querySelector('.eyebrow') || {}).textContent || '';
    var cav = (detail.querySelector('.caveat') || {}).textContent || '';
    var week = (cav.match(/semana del ([^·]+)/) || ['', ''])[1].replace(/\s\d{4}\s*$/, '').trim();
    var expected = null, u4 = null, p4 = null;
    detail.querySelectorAll('.mini-grid > div').forEach(function (d) {
      var label = (d.querySelector('span') || {}).textContent || '', b = d.querySelector('b');
      if (!b) return;
      if (/casos esperados/.test(label) && expected === null) expected = num(b.firstChild ? b.firstChild.textContent : b.textContent);
      if (/últimas 4 semanas/.test(label)) { var v = b.textContent.split('vs'); u4 = num(v[0]); p4 = num(v[1]); }
    });
    var REASONS = [
      [/^Casos recientes/, 'En la zona ya hay más casos de lo habitual.', 'En la zona hay pocos casos para esta época.'],
      [/^Temperatura/, 'Hace más calor de lo normal: el mosquito se reproduce y pica más.', 'Hace menos calor de lo normal: el mosquito se reproduce más lento.'],
      [/^Lluvia/, 'Llovió más de lo normal: hay más agua estancada donde nace el mosquito.', 'Llovió menos de lo normal: hay menos charcos donde nace el mosquito.'],
      [/^ICEN/, 'El mar está más caliente de lo normal (El Niño costero), lo que favorece al mosquito.', 'El mar está más frío de lo normal, lo que frena al mosquito.']
    ];
    var reasons = [];
    detail.querySelectorAll('.why li').forEach(function (li) {
      var s = li.textContent.trim(), up = /aumenta el riesgo/.test(s), down = /reduce el riesgo/.test(s);
      if (!up && !down) return;
      REASONS.forEach(function (r) { if (r[0].test(s)) reasons.push({ up: up, txt: up ? r[1] : r[2] }); });
    });
    var action = (detail.querySelector('.action') || {}).textContent || '';
    action = action.replace(/^\s*Qué hacer:\s*/, '').replace(/^Se sugiere\s+/, '').split(/[:;]/)[0].trim().replace(/\.$/, '');
    action = action.charAt(0).toUpperCase() + action.slice(1);

    var stats = '';
    if (expected !== null) {
      stats += '<div class="plain-stat"><b>' + (expected < 1 ? '&lt;1' : '≈' + fmt(expected)) + '</b><span>casos esperados' + (week ? '<br>semana del ' + esc(week) : '') + '</span></div>';
    }
    if (u4 !== null && p4 !== null) {
      var up = u4 > p4 * 1.2 && u4 - p4 >= 3, down = u4 < p4 * 0.8 && p4 - u4 >= 3;
      var arrow = up ? '↑' : down ? '↓' : '→', word = up ? 'Subiendo' : down ? 'Bajando' : 'Estable';
      stats += '<div class="plain-stat plain-trend ' + (up ? 'is-up' : down ? 'is-down' : 'is-flat') + '"><b><span aria-hidden="true">' + arrow + '</span> ' + word + '</b><span>' + fmt(u4) + ' casos el último mes<br>(' + fmt(p4) + ' el mes anterior)</span></div>';
    }

    var full = document.createElement('div');
    full.className = 'detail-full';
    full.id = 'detail-full';
    while (detail.firstChild) full.appendChild(detail.firstChild);
    var back = document.createElement('button');
    back.type = 'button';
    back.className = 'plain-back';
    back.innerHTML = '<span aria-hidden="true">←</span> Vista sencilla';
    full.insertBefore(back, full.firstChild);

    var meter = [0, 1, 2, 3].map(function (k) { return '<i' + (k <= lv.i ? ' class="on"' : '') + '></i>'; }).join('');
    var plain = document.createElement('div');
    plain.className = 'plain';
    plain.id = 'detail-plain';
    plain.innerHTML =
      '<p class="eyebrow">' + esc(sub) + '</p><h3>' + esc(title) + '</h3>' +
      '<div class="plain-hero lv-' + lv.i + '"><span class="plain-meter" aria-hidden="true">' + meter + '</span><strong>' + lv.name + '</strong><p>' + lv.say + '</p></div>' +
      (stats ? '<div class="plain-stats">' + stats + '</div>' : '') +
      (reasons.length ? '<div class="plain-why"><h4>¿Por qué?</h4><ul>' + reasons.map(function (r) { return '<li class="' + (r.up ? 'is-up' : 'is-down') + '"><span aria-hidden="true">' + (r.up ? '↑' : '↓') + '</span>' + r.txt + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="plain-do"><h4>¿Qué hacer?</h4>' +
      (action ? '<p><b>Autoridades:</b> ' + esc(action) + '.</p>' : '') +
      '<p><b>En casa:</b> tapa tanques y baldes, cambia el agua de floreros cada 3 días y usa repelente.</p>' +
      '<p><b>Si tienes fiebre</b> con dolor de cabeza, de ojos o del cuerpo, ve al centro de salud y no te automediques.</p></div>' +
      '<button type="button" class="plain-toggle" aria-controls="detail-full">Mayor detalle <span aria-hidden="true">→</span></button>';
    detail.appendChild(plain);
    detail.appendChild(full);

    function apply(focus) {
      plain.hidden = expanded;
      full.hidden = !expanded;
      if (focus) (expanded ? back : plain.querySelector('.plain-toggle')).focus();
    }
    plain.querySelector('.plain-toggle').addEventListener('click', function () { expanded = true; apply(true); });
    back.addEventListener('click', function () { expanded = false; apply(true); });
    apply(false);
  }


  /* ---------- Prioridades: podio, tabla con barras y contador de rojos ---------- */
  var LVNAME = { red: 'Riesgo muy alto', orange: 'Riesgo alto', yellow: 'Riesgo moderado', green: 'Riesgo bajo' };
  var LVCOL = { red: '#b3262e', orange: '#e07b16', yellow: '#d4a017', green: '#157347' };
  function levelOf(row) {
    var s = row.querySelector('.level');
    var m = s && s.className.match(/level-(red|orange|yellow|green)/);
    return m ? m[1] : 'green';
  }
  function enhanceRanking() {
    var tb = document.getElementById('ranking');
    if (!tb || tb.dataset.enh === tb.innerHTML.length + '') return;
    var rows = [].slice.call(tb.querySelectorAll('tr'));
    var vals = rows.map(function (r) { var c = r.querySelectorAll('td')[2]; return c ? num(c.textContent) || 0 : 0; });
    var max = Math.max.apply(null, vals.concat([1]));
    rows.forEach(function (r, i) {
      var lv = levelOf(r), tds = r.querySelectorAll('td');
      r.classList.add('rank-row', 'rank-' + lv);
      if (i < 3) r.classList.add('rank-top');
      if (tds[0] && !tds[0].querySelector('.rank-n')) tds[0].insertAdjacentHTML('afterbegin', '<span class="rank-n">' + (i + 1) + '</span>');
      if (tds[2] && !tds[2].querySelector('.rank-bar')) tds[2].insertAdjacentHTML('beforeend', '<span class="rank-bar" aria-hidden="true"><i style="width:' + Math.max(2, vals[i] / max * 100).toFixed(1) + '%;background:' + LVCOL[lv] + '"></i></span>');
    });
    tb.dataset.enh = tb.innerHTML.length + '';
    var pod = document.getElementById('top3');
    if (pod) {
      var top = rows.slice(0, 5), topMax = Math.max.apply(null, vals.slice(0, 5).concat([1]));
      pod.innerHTML = top.map(function (r, i) {
        var td = r.querySelector('td'), lv = levelOf(r), name = (td.querySelector('b') || td).textContent;
        return '<li><button type="button" data-row="' + i + '" aria-label="' + esc(name) + ': ' + fmt(vals[i]) + ' casos esperados, ' + LVNAME[lv].toLowerCase() + '. Ver en el mapa">' +
          '<span class="tb-n">' + (i + 1) + '</span><span class="tb-name">' + esc(name) + '</span>' +
          '<span class="tb-track"><i style="width:' + (vals[i] / topMax * 100).toFixed(1) + '%;background:' + LVCOL[lv] + '"></i></span>' +
          '<span class="tb-val">' + fmt(vals[i]) + '</span></button></li>';
      }).join('');
      pod.querySelectorAll('button[data-row]').forEach(function (b) {
        b.addEventListener('click', function () { var r = rows[+b.dataset.row]; if (r) r.click(); });
      });
    }
    var ctx = document.getElementById('map-context'), sub = document.getElementById('prio-sub');
    if (sub && ctx && ctx.textContent.trim()) sub.textContent = ctx.textContent.trim().replace(/semana\(s\)/, 'semanas') + ' · ordenados por nivel de riesgo y probabilidad de alarma.';
  }
  function updateRedCount() {
    var dc = window.__dc, n = null;
    try {
      if (dc && dc.V3 && dc.dcell && dc.S) {
        n = 0;
        Object.keys(dc.V3.distritos).forEach(function (u) { var x = dc.dcell(dc.S.ci, dc.S.h, u); if (x && x[6] === 3) n++; });
      }
    } catch (e) { n = null; }
    document.querySelectorAll('[data-red-count]').forEach(function (s) {
      if (n === null || !n) { s.hidden = true; return; }
      s.hidden = false; s.textContent = n; s.title = n + ' distritos en riesgo muy alto';
    });
  }
  function watchRanking() {
    var tb = document.getElementById('ranking');
    if (!tb || !window.MutationObserver) return;
    var run = function () { enhanceRanking(); updateRedCount(); };
    run();
    new MutationObserver(function () { if (tb.dataset.enh !== tb.innerHTML.length + '') run(); }).observe(tb, { childList: true });
  }

  /* ---------- Navegación: dos páginas (Inicio y Explorador) con dirección propia ---------- */
  var ROUTES = { mapa: 'mapa', 'mas-afectados': 'resumen', pronostico: 'pronostico', analitica: 'analitica', historial: 'historial', evidencia: 'modelo' };
  var SLUG = {}; Object.keys(ROUTES).forEach(function (k) { SLUG[ROUTES[k]] = k; });
  function view() { return document.body.getAttribute('data-view') || 'inicio'; }
  function setView(v) {
    if (view() === v) return;
    document.body.setAttribute('data-view', v);
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('scroll'));
  }
  function currentTab() {
    var t = document.querySelector('[role=tab][aria-selected="true"]');
    return t ? t.getAttribute('data-tab') : 'mapa';
  }
  function route() {
    var h = decodeURIComponent(location.hash.slice(1)), dc = window.__dc;
    if (h === 'explorar' || ROUTES[h]) {
      setView('explorar');
      if (ROUTES[h] && dc && dc.showTab) dc.showTab(ROUTES[h]);
      window.scrollTo(0, 0);
      return;
    }
    setView('inicio');
    var target = h && document.getElementById(h);
    if (target && h !== 'inicio') target.scrollIntoView(); else window.scrollTo(0, 0);
  }
  function watchTabs() {
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-open-tab]');
      if (!b) return;
      setView('explorar');
      setTimeout(function () { window.scrollTo(0, 0); }, 0);
    }, true);
    function sync() {
      var v = view(), cur = currentTab();
      document.body.setAttribute('data-tab', cur);
      var ft = document.getElementById('filter-title');
      if (ft) ft.textContent = cur === 'resumen' ? 'Elige una semana' : 'Elige un lugar y una semana';
      if (v === 'explorar') {
        var want = '#' + (SLUG[cur] || 'mapa');
        if (location.hash !== want) history.replaceState(null, '', want);
      }
      document.querySelectorAll('.site-header [data-open-tab], .site-header [data-nav]').forEach(function (b) {
        var on = v === 'explorar' ? b.getAttribute('data-open-tab') === cur : b.getAttribute('data-nav') === 'inicio';
        b.classList.toggle('is-active', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
    }
    var tabs = [].slice.call(document.querySelectorAll('[role=tab][data-tab]'));
    if (window.MutationObserver) {
      tabs.forEach(function (t) { new MutationObserver(sync).observe(t, { attributes: true, attributeFilter: ['aria-selected'] }); });
      new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
    }
    window.addEventListener('hashchange', route);
    window.addEventListener('popstate', route);
    route();
    sync();
  }

  function watchDetail() {
    var d = document.getElementById('detail');
    if (!d || !window.MutationObserver) return;
    build(d);
    new MutationObserver(function () { if (!d.querySelector('.plain')) build(d); }).observe(d, { childList: true });
  }

  /* ---------- Pie: nota de datos sin el nombre interno del método ---------- */
  function tidyFooterNote() {
    var n = document.getElementById('footer-note');
    if (!n) return;
    var clean = function () { var s = n.textContent, c = s.replace(/\s*\([^)]*\)\s*$/, ''); if (c !== s) n.textContent = c; };
    clean();
    if (window.MutationObserver) new MutationObserver(clean).observe(n, { childList: true, characterData: true, subtree: true });
  }

  function start() { tidyFooterNote(); typeTitle(); watchDetail(); watchRanking(); watchTabs(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
