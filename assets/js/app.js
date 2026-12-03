/* DengueCast · interfaz sin dependencias. Lee window.DENGUECAST (data/datos.js, provincia) y, si existe,
   window.DENGUECAST_V3 (data/distrital_v3.js, pronóstico distrital). No entrena ni ejecuta el modelo. */
(function () {
  'use strict';
  const D = window.DENGUECAST;
  let V3 = window.DENGUECAST_V3 || null;
  // Corte con semanas 2026 cargadas (posterior al último de datos.js): se agrega con su pronóstico provincial y sus casos.
  if (V3 && V3.cortes.length === D.cortes.length + 1 && V3.vigente && V3.vigente.meta.corte === V3.cortes[V3.cortes.length - 1]) {
    const vg = V3.vigente, ex = V3.casos_extra;
    if (ex) {
      ex.semanas.forEach((w) => D.semanas.push(w));
      Object.keys(D.casos_dist).forEach((u) => D.casos_dist[u].push(...(ex.dist[u] || ex.semanas.map(() => 0))));
      D.provincias.forEach((p) => D.casos_prov[p.nombre].push(...(ex.prov[p.nombre] || ex.semanas.map(() => 0))));
    }
    D.cortes.push(vg.meta.corte);
    [1, 2, 3, 4].forEach((h) => {
      D.pred[h].push(D.provincias.map((p) => { const x = (vg.provincias[p.nombre] || {})[h]; return x ? [x.mu, x.p10, x.p90, x.p_alarma, x.p_brote, null] : null; }));
      D.eff[h].push(D.provincias.map((p) => ((vg.provincias[p.nombre] || {})[h] || {}).efectos || null));
    });
    D.vals.push(D.provincias.map((p) => vg.vals[p.nombre] || null));
  }
  if (V3 && (V3.cortes.length !== D.cortes.length || V3.cortes.some((c, i) => c !== D.cortes[i]))) V3 = null;   // contratos desalineados: se usa solo la provincia
  const $ = (id) => document.getElementById(id);
  const NIV = ['verde', 'amarillo', 'naranja', 'rojo'], COL = ['#157347', '#d4a017', '#e07b16', '#b3262e'], CLS = ['green', 'yellow', 'orange', 'red'];
  const ACC = [
    'Mantener la vigilancia y las campañas de rutina.',
    'Reforzar la eliminación de criaderos y el control larvario; intensificar la comunicación y la vigilancia de febriles.',
    'Se sugiere evaluar una intervención focalizada en los sectores con casos; preparar pruebas, personal y camas; priorizar zonas para vacunación.',
    'Se sugiere evaluar activar el plan de contingencia: brigadas intensivas, aviso a la red de salud y a la municipalidad, y refuerzo de servicios.'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const F = (n, d = 0) => (n === null || n === undefined || isNaN(n)) ? '—' : Number(n).toLocaleString('es-PE', { maximumFractionDigits: d, minimumFractionDigits: d });
  const pct = (p) => (p < 0.005 ? '<1' : F(p * 100)) + ' %';
  const fdate = (s) => { const d = s.split('-'); return `${+d[2]} ${MESES[+d[1] - 1]} ${d[0]}`; };
  const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const PI = new Map(D.provincias.map((p, i) => [p.nombre, i]));
  const WI = new Map(D.semanas.map((s, i) => [s, i]));
  const cutWeek = D.cortes.map((c) => WI.get(addDays(c, -6)));
  const C = D.meta.cortes_prob;
  const lvl = (pa, pb) => (pb >= C.brote_rojo ? 3 : pa >= C.alarma_naranja ? 2 : pa >= C.alarma_amarillo ? 1 : 0);
  const cell = (ci, h, pi) => D.pred[h][ci][pi];
  // celda distrital v3: [mu, p10, p90, p_alarma‰, p_brote‰, observado, nivel]
  const dcell = (ci, h, u) => (V3 && V3.pred[h] && V3.pred[h][u] ? V3.pred[h][u][ci] : null);
  const nice = (t) => String(t || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
  const nivelProv = (ci, h, pi) => { const x = cell(ci, h, pi); return x ? lvl(x[3], x[4]) : -1; };

  // semana epidemiológica (domingo a sábado; regla MMWR)
  function inicioSE1(y) { const e = new Date(Date.UTC(y, 0, 1)), dow = e.getUTCDay(), ini = new Date(+e - dow * 864e5); return dow <= 3 ? ini : new Date(+ini + 7 * 864e5); }
  function epiweek(ws) { const d = new Date(ws + 'T00:00:00Z'), y = new Date(+d + 3 * 864e5).getUTCFullYear(); return { y, w: Math.floor((+d - +inicioSE1(y)) / (7 * 864e5)) + 1 }; }

  const ultimo = D.cortes.length - 1;
  const iPre = D.cortes.indexOf('2023-01-14'), iPico = D.cortes.indexOf('2023-05-13');
  const S = { ci: ultimo, h: 2, prov: PI.get('PIURA') || 0, dist: null, tab: 'mapa' };

  // ---------------------------------------------------------------- mapa
  const feats = D.geojson.features;
  function districtInfo(ubigeo) {
    const f = feats.find((x) => x.properties.ubigeo === ubigeo);
    const d = D.distritos[ubigeo] || {};
    const provincia = d.provincia || (f && f.properties.provincia);
    const pi = PI.get(provincia);
    return {
      nombre: d.nombre || (f && f.properties.distrito) || ubigeo,
      provincia,
      departamento: pi === undefined ? '' : D.provincias[pi].depto,
      feature: f
    };
  }
  let minLon = 1e9, maxLon = -1e9, minLat = 1e9, maxLat = -1e9;
  feats.forEach((f) => { (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).forEach((poly) => poly.forEach((ring) => ring.forEach(([x, y]) => { minLon = Math.min(minLon, x); maxLon = Math.max(maxLon, x); minLat = Math.min(minLat, y); maxLat = Math.max(maxLat, y); }))); });
  const K = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180), W = 620, SC = W / ((maxLon - minLon) * K), H = Math.round((maxLat - minLat) * SC);
  const px = (x) => ((x - minLon) * K * SC).toFixed(1), py = (y) => ((maxLat - y) * SC).toFixed(1);
  const pathOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((poly) => poly.map((r) => 'M' + r.map(([x, y]) => px(x) + ',' + py(y)).join('L') + 'Z').join('')).join('');
  const provCent = {};
  feats.forEach((f) => { const pr = f.properties.provincia, c = provCent[pr] || (provCent[pr] = { x: 0, y: 0, n: 0 }); const r = (f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0]); const m = r.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]); c.x += m[0] / r.length; c.y += m[1] / r.length; c.n++; });

  function buildMap() {
    const paths = feats.map((f) => `<path class="dist" data-u="${f.properties.ubigeo}" tabindex="0" d="${pathOf(f.geometry)}"><title>${esc(f.properties.distrito)} (${esc(f.properties.provincia)})</title></path>`).join('');
    const labels = Object.entries(provCent).map(([pr, c]) => `<text class="plabel" x="${px(c.x / c.n)}" y="${py(c.y / c.n)}" text-anchor="middle">${esc(pr.charAt(0) + pr.slice(1).toLowerCase())}</text>`).join('');
    $('map').setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('map').innerHTML = paths + labels;
    $('map-legend').innerHTML = NIV.map((n, i) => `<span><i style="background:${COL[i]}"></i>${n[0].toUpperCase() + n.slice(1)}</span>`).join('') + '<span><i style="background:#cbd5d3"></i>Sin pronóstico</span>';
    const sp = Object.keys(D.sin_poligono).length, cs = Object.values(D.sin_poligono).reduce((a, d) => a + d.casos, 0);
    $('map-note').textContent = V3 ? `Color: nivel de cada distrito. ${sp} distritos con casos no están en el mapa del INEI 2007; se pronostican igual (elígelos en el selector).`
      : `Cada distrito muestra el nivel de su provincia. ${sp} distritos con casos (${F(cs)} casos) no figuran en el shapefile del INEI 2007.`;
  }
  function paintMap() {
    const els = $('map').querySelectorAll('.dist');
    els.forEach((el) => {
      const u = el.getAttribute('data-u'), pr = D.distritos[u] ? D.distritos[u].provincia : feats.find((f) => f.properties.ubigeo === u).properties.provincia;
      const xd = dcell(S.ci, S.h, u), l = V3 ? (xd ? xd[6] : -1) : nivelProv(S.ci, S.h, PI.get(pr));
      el.setAttribute('fill', l < 0 ? '#cbd5d3' : COL[l]);
      el.setAttribute('class', 'dist' + (S.dist === u ? ' sel' : ''));
    });
  }

  // ---------------------------------------------------------------- motivos y detalle
  const GR = ['casos', 'temperatura', 'lluvia', 'icen'];
  const COND = ['fría', 'neutra', 'cálida débil', 'cálida moderada', 'cálida fuerte', 'cálida extraordinaria'];
  function motivos(ci, h, pi) {
    const e = D.eff[h][ci][pi], v = D.vals[ci][pi]; if (!e || !v) return [];
    const ew = epiweek(addDays(D.cortes[ci], -6)).w, ref = D.refs[D.provincias[pi].nombre][Math.min(ew, 52) - 1];
    const T = {
      casos: () => `Casos recientes: media de 4 semanas = ${F(v[0], 0)} (lo habitual en esta época: ${F(ref[0], 0)}); la tendencia ${v[1] > 0.05 ? 'sube' : v[1] < -0.05 ? 'baja' : 'se mantiene'}.`,
      temperatura: () => `Temperatura media de las últimas 8 semanas: ${F(v[2], 1)} °C (lo habitual en esta época: ${F(ref[1], 1)} °C).`,
      lluvia: () => `Lluvia acumulada de 8 semanas: ${F(v[3], 0)} mm (lo habitual en esta época: ${F(ref[2], 0)} mm).`,
      icen: () => `ICEN de hace 2 meses: ${v[4] > 0 ? '+' : ''}${F(v[4], 1)} (condición ${COND[[-0.7, 0.5, 1.0, 1.7, 3.0].filter((t) => v[4] > t).length]}).` };
    return GR.map((g, i) => [g, e[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3)
      .map(([g, x]) => ({ txt: T[g](), efecto: x > 0.02 ? 'aumenta' : x < -0.02 ? 'reduce' : 'casi no cambia' }));
  }
  const sum = (a, i, j) => { let s = 0; for (let k = Math.max(0, i); k <= j; k++) s += a[k] || 0; return s; };
  function spark(arr, i0, i1) {
    const v = arr.slice(Math.max(0, i0), i1 + 1), m = Math.max(1, ...v), w = 300, h = 54;
    const pts = v.map((y, i) => `${(i / Math.max(1, v.length - 1) * w).toFixed(1)},${(h - 4 - y / m * (h - 10)).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Casos semanales del distrito, último año"><polyline points="${pts}" fill="none" stroke="#116c6a" stroke-width="1.8"/></svg>`;
  }
  const VAR = { tmax: 'Tmáx', tmin: 'Tmín', pp: 'Lluvia' };
  function stationsHtml(u) {
    const e = V3 && V3.estaciones ? V3.estaciones[u] : null;
    if (!e) return '';
    if (!e.lista.length) return '<h4>Estaciones SENAMHI</h4><p class="caveat">Sin estación en el distrito ni a menos de 40 km: se usa el clima de la provincia.</p>';
    const items = e.lista.map((x) => `<li><b>${esc(nice(x.nombre))}</b> <span class="caveat">${esc(x.categoria)}${e.regla === 'dentro_del_distrito' ? '' : ' · ' + F(x.distancia_km) + ' km'}${x.ultimo_dato ? ' · hasta ' + fdate(x.ultimo_dato) : ''}</span>`
      + `<span class="station-vars">${Object.keys(VAR).map((v) => `<i class="${x.utilizable[v] ? 'ok' : 'no'}" title="${x.utilizable[v] ? 'calibrada frente a la rejilla del modelo' : 'sin calibrar'}">${VAR[v]}</i>`).join('')}</span></li>`).join('');
    return `<h4>Estaciones SENAMHI ${e.regla === 'dentro_del_distrito' ? 'en el distrito' : 'cercanas'}</h4><ul class="stations">${items}</ul>`;
  }
  function renderDetail() {
    const info = S.dist ? districtInfo(S.dist) : null;
    const el = $('detail'), pi = info ? PI.get(info.provincia) : S.prov, x = cell(S.ci, S.h, pi);
    const prov = D.provincias[pi], hist = D.casos_prov[prov.nombre], cw = cutWeek[S.ci];
    if (!x) { el.innerHTML = '<p>Sin pronóstico para esta semana.</p>'; return; }
    const lp = lvl(x[3], x[4]), tgt = addDays(D.cortes[S.ci], 7 * S.h);
    const provName = nice(prov.nombre), depName = nice(prov.depto);
    const mot = motivos(S.ci, S.h, pi).map((m) => `<li>${esc(m.txt)} <em>(${m.efecto} el riesgo)</em></li>`).join('');
    const obsP = x[5] === null ? '' : `<div><b>${F(x[5])}</b><span>observado (semana del ${fdate(tgt)})</span></div>`;
    if (!S.dist) {
      el.innerHTML = `<p class="eyebrow">Provincia · ${esc(depName)}</p><h3>${esc(provName)}</h3>
        <span class="big-level" style="background:${COL[lp]}">${NIV[lp].toUpperCase()}</span> <span class="caveat">a ${S.h} semana(s) · semana del ${fdate(tgt)}</span>
        <div class="mini-grid"><div><b>${F(x[0])} <small>(${F(x[1])} a ${F(x[2])})</small></b><span>casos esperados (rango P10–P90)</span></div>
          <div><b>${pct(x[3])} · ${pct(x[4])}</b><span>probabilidad de alarma · de brote</span></div>${obsP}</div>
        <h4>Por qué</h4><ul class="why">${mot || '<li>Sin datos de apoyo para este corte.</li>'}</ul>
        <div class="action"><strong>Qué hacer:</strong> ${ACC[lp]}</div>
        ${V3 ? '<p class="caveat">Elige un distrito en el mapa o en el selector para ver su pronóstico.</p>' : ''}`;
      return;
    }
    const dd = D.distritos[S.dist] || { nombre: info.nombre, provincia: info.provincia }, title = nice(dd.nombre);
    const arr = D.casos_dist[S.dist] || [], hasSeries = Object.prototype.hasOwnProperty.call(D.casos_dist, S.dist);
    const sub = `Distrito · ${provName} · ${depName}`;
    if (!hasSeries) {
      el.innerHTML = `<p class="eyebrow">${esc(sub)}</p><h3>${esc(title)}</h3><div class="empty-state"><strong>Sin serie semanal distrital</strong><span>No registra casos en 2000–2025; no se calcula un pronóstico para este distrito.</span></div>
        <h4>Su provincia</h4><p><span class="level level-${CLS[lp]}">${NIV[lp]}</span> ${esc(provName)}: ${F(x[0])} casos esperados (${F(x[1])} a ${F(x[2])}).</p>
        <div class="action"><strong>Qué hacer:</strong> ${ACC[lp]}</div>${stationsHtml(S.dist)}`;
      return;
    }
    const u4 = sum(arr, cw - 3, cw), p4 = sum(arr, cw - 7, cw - 4), xd = dcell(S.ci, S.h, S.dist);
    let head, grid, why;
    if (xd) {
      const l = xd[6], share = x[0] > 0 ? xd[0] / x[0] : null;
      head = `<span class="big-level" style="background:${COL[l]}">${NIV[l].toUpperCase()}</span> <span class="caveat">a ${S.h} semana(s) · semana del ${fdate(tgt)}</span>`;
      grid = `<div><b>${F(xd[0], 1)} <small>(${F(xd[1])} a ${F(xd[2])})</small></b><span>casos esperados en el distrito (P10–P90)</span></div>
          <div><b>${pct(xd[3] / 1000)} · ${pct(xd[4] / 1000)}</b><span>probabilidad de alarma · de brote</span></div>
          ${xd[5] === null || xd[5] === undefined ? '' : `<div><b>${F(xd[5])}</b><span>observado en el distrito</span></div>`}`;
      why = (share === null ? '' : `<li>Le corresponde ≈ ${F(share * 100)} % del pronóstico de ${esc(provName)} (${F(x[0])} casos; nivel ${NIV[lp]}), según su participación reciente y de largo plazo.</li>`) + mot;
      el.innerHTML = `<p class="eyebrow">${esc(sub)}</p><h3>${esc(title)}</h3>${head}<div class="mini-grid">${grid}<div><b>${F(u4)} vs ${F(p4)}</b><span>casos: últimas 4 semanas vs 4 previas</span></div></div>${spark(arr, cw - 51, cw)}
        <h4>Por qué</h4><ul class="why">${why || '<li>Sin datos de apoyo para este corte.</li>'}</ul>
        <div class="action"><strong>Qué hacer:</strong> ${ACC[l]}</div>${stationsHtml(S.dist)}
        <p class="caveat">Alarma: ${esc(V3.meta.definicion_alarma)}. Brote: ${esc(V3.meta.definicion_brote)}.</p>`;
      return;
    }
    // sin contrato v3: estimación proporcional heredada de v2
    const pr8 = sum(hist, cw - 7, cw), d8 = sum(arr, cw - 7, cw), share = pr8 > 0 ? d8 / pr8 : null;
    el.innerHTML = `<p class="eyebrow">${esc(sub)}</p><h3>${esc(title)}</h3>
      <span class="big-level" style="background:${COL[lp]}">${NIV[lp].toUpperCase()}</span> <span class="caveat">nivel de la provincia a ${S.h} semana(s)</span>
      <div class="mini-grid"><div><b>${share === null ? '—' : '≈ ' + F(x[0] * share, 1)}</b><span>casos esperados en el distrito (estimación proporcional)</span></div>
        <div><b>${F(u4)} vs ${F(p4)}</b><span>casos: últimas 4 semanas vs 4 previas</span></div></div>${spark(arr, cw - 51, cw)}
      <h4>Por qué</h4><ul class="why">${mot || '<li>Sin datos de apoyo para este corte.</li>'}</ul>
      <div class="action"><strong>Qué hacer:</strong> ${ACC[lp]}</div>`;
  }

  // ---------------------------------------------------------------- resumen
  function renderResumen() {
    const isHist = S.ci !== ultimo && cell(S.ci, S.h, 0) && cell(S.ci, S.h, 0)[5] !== null;
    if ($('resumen-tag')) $('resumen-tag').textContent = isHist ? 'Prueba 2020–2025' : 'Último corte';
    if (!V3) {
      const rows = D.provincias.map((p, i) => ({ i, p, x: cell(S.ci, S.h, i) })).filter((r) => r.x);
      const cnt = [0, 0, 0, 0]; rows.forEach((r) => cnt[lvl(r.x[3], r.x[4])]++);
      $('kpis').innerHTML = NIV.map((n, i) => `<article class="kpi"><div class="kpi-label">Provincias en ${n}</div><div class="kpi-value" style="color:${COL[i]}">${cnt[i]}</div><div class="kpi-note">de ${rows.length}</div></article>`).join('');
      rows.sort((a, b) => lvl(b.x[3], b.x[4]) - lvl(a.x[3], a.x[4]) || b.x[3] - a.x[3]);
      $('ranking').innerHTML = rows.map((r) => { const l = lvl(r.x[3], r.x[4]); return `<tr data-prov="${r.i}" tabindex="0" role="button"><td><b>${esc(r.p.nombre)}</b></td><td>${esc(r.p.depto)}</td><td class="numeric">${F(r.x[0])} (${F(r.x[1])}-${F(r.x[2])})</td><td class="numeric">${pct(r.x[3])}</td><td class="numeric">${pct(r.x[4])}</td><td><span class="level level-${CLS[l]}">${NIV[l]}</span></td><td class="numeric">${F(r.x[5])}</td></tr>`; }).join('');
      return;
    }
    const rows = Object.keys(V3.distritos).map((u) => ({ u, d: V3.distritos[u], x: dcell(S.ci, S.h, u) })).filter((r) => r.x);
    const cnt = [0, 0, 0, 0]; rows.forEach((r) => cnt[r.x[6]]++);
    const tot = rows.reduce((a, r) => a + r.x[0], 0), totObs = rows.every((r) => r.x[5] !== null) ? rows.reduce((a, r) => a + r.x[5], 0) : null;
    $('kpis').innerHTML = NIV.map((n, i) => `<article class="kpi"><div class="kpi-label">Distritos en ${n}</div><div class="kpi-value" style="color:${COL[i]}">${cnt[i]}</div><div class="kpi-note">de ${rows.length}</div></article>`).join('')
      + `<article class="kpi"><div class="kpi-label">Casos esperados</div><div class="kpi-value">${F(tot)}</div><div class="kpi-note">semana del ${fdate(addDays(D.cortes[S.ci], 7 * S.h))}${totObs === null ? '' : ' · observado ' + F(totObs)}</div></article>`;
    rows.sort((a, b) => b.x[6] - a.x[6] || b.x[3] - a.x[3] || b.x[0] - a.x[0]);
    $('ranking').innerHTML = rows.slice(0, 20).map((r) => { const l = r.x[6]; return `<tr data-dist="${r.u}" tabindex="0" role="button" aria-label="Ver ${esc(nice(r.d.nombre))} en el mapa"><td><b>${esc(nice(r.d.nombre))}</b></td><td>${esc(nice(r.d.provincia))}</td><td class="numeric">${F(r.x[0], 1)} (${F(r.x[1])}-${F(r.x[2])})</td><td class="numeric">${pct(r.x[3] / 1000)}</td><td class="numeric">${pct(r.x[4] / 1000)}</td><td><span class="level level-${CLS[l]}">${NIV[l]}</span></td><td class="numeric">${r.x[5] === null ? '—' : F(r.x[5])}</td></tr>`; }).join('');
  }

  // ---------------------------------------------------------------- gráficos
  function lineChart(o) { // o: {x: [fechas], series: [{y, color, w}], band: [lo, hi], marker: idx}
    const w = 820, h = 300, L = 46, R = 10, T = 12, B = 26, n = o.x.length;
    const ymax = Math.max(1, ...o.series.flatMap((s) => s.y.filter((v) => v !== null)), ...(o.band ? o.band[1].filter((v) => v !== null) : [])) * 1.05;
    const X = (i) => L + i / Math.max(1, n - 1) * (w - L - R), Y = (v) => T + (1 - v / ymax) * (h - T - B);
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(o.label || 'gráfico')}">`;
    for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d8e5e2"/><text x="${L - 4}" y="${Y(v) + 3}" font-size="10" text-anchor="end" fill="#5c7172">${F(v)}</text>`; }
    let last = ''; o.x.forEach((d, i) => { const y = d.slice(0, 4); if (y !== last && d.slice(5, 7) <= '02') { last = y; s += `<text x="${X(i)}" y="${h - 8}" font-size="10" fill="#5c7172">${y}</text>`; } });
    if (o.band) { const up = [], lo = []; o.x.forEach((_, i) => { if (o.band[0][i] !== null) { up.push(`${X(i)},${Y(o.band[1][i])}`); lo.unshift(`${X(i)},${Y(o.band[0][i])}`); } }); s += `<polygon points="${up.concat(lo).join(' ')}" fill="#e07b16" opacity=".18"/>`; }
    o.series.forEach((se) => { const pts = []; se.y.forEach((v, i) => { if (v !== null) pts.push(`${X(i).toFixed(1)},${Y(v).toFixed(1)}`); }); s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${se.color}" stroke-width="${se.w || 1.6}"/>`; });
    if (o.marker !== undefined && o.marker >= 0) s += `<line x1="${X(o.marker)}" x2="${X(o.marker)}" y1="${T}" y2="${h - B}" stroke="#303873" stroke-dasharray="4 3"/>`;
    return s + '</svg>';
  }
  function renderForecast() {
    const pi = S.prov, h = S.h, nC = D.cortes.length - 1, u = S.dist && dcell(0, h, S.dist) ? S.dist : null;
    const name = u ? D.distritos[u].nombre : D.provincias[pi].nombre, serie = u ? D.casos_dist[u] : D.casos_prov[name];
    const x = [], obs = [], mu = [], lo = [], hi = [];
    let eM = 0, eP = 0, k = 0;
    for (let ci = 0; ci < nC; ci++) {
      const c = u ? dcell(ci, h, u) : cell(ci, h, pi); if (!c || c[5] === null || c[5] === undefined) continue;
      x.push(addDays(D.cortes[ci], 7 * h)); obs.push(c[5]); mu.push(c[0]); lo.push(c[1]); hi.push(c[2]);
      eM += Math.abs(c[5] - c[0]); eP += Math.abs(c[5] - (serie[cutWeek[ci]] || 0)); k++;
    }
    $('fc-title').textContent = `${nice(name)}${u ? ' (distrito)' : ''} · a ${h} semana(s), 2020-2025`;
    $('fc-kpis').innerHTML = `<article class="kpi"><div class="kpi-label">Error medio del modelo</div><div class="kpi-value">${F(eM / Math.max(k, 1), 1)}</div><div class="kpi-note">casos por semana</div></article>
      <article class="kpi"><div class="kpi-label">Error de la persistencia</div><div class="kpi-value">${F(eP / Math.max(k, 1), 1)}</div><div class="kpi-note">repetir la semana de corte</div></article>
      <article class="kpi"><div class="kpi-label">Modelo / persistencia</div><div class="kpi-value">${eP > 0 ? F(eM / eP, 2) : '—'}</div><div class="kpi-note">menor que 1 = mejora</div></article>`;
    const mk = x.indexOf(addDays(D.cortes[S.ci], 7 * h));
    $('fc-chart').innerHTML = lineChart({ x, series: [{ y: obs, color: '#102a2b', w: 1.4 }, { y: mu, color: '#e07b16', w: 2 }], band: [lo, hi], marker: mk, label: 'Observado frente a pronóstico' });
  }
  function anualDistrito(u) {
    const out = {}, arr = D.casos_dist[u] || [];
    D.semanas.forEach((w, i) => { const y = epiweek(w).y; out[y] = (out[y] || 0) + (arr[i] || 0); });
    return out;
  }
  function renderHistorial() {
    const esDist = S.dist && D.casos_dist[S.dist], pr = S.dist ? districtInfo(S.dist).provincia : D.provincias[S.prov].nombre;
    const an = esDist ? anualDistrito(S.dist) : D.anual[pr];
    const yrs = Object.keys(an).sort(), m = Math.max(...yrs.map((y) => an[y])), bw = 760 / yrs.length;
    $('hist-title').textContent = esDist ? `Distrito de ${nice(D.distritos[S.dist].nombre)}` : `Provincia de ${nice(pr)}`;
    $('hist-chart').innerHTML = `<svg viewBox="0 0 820 300" width="100%" role="img" aria-label="Casos por año">${yrs.map((y, i) => { const hh = an[y] / m * 240; return `<rect x="${50 + i * bw + 2}" y="${270 - hh}" width="${bw - 4}" height="${hh}" fill="#116c6a"/><text x="${50 + i * bw + bw / 2}" y="288" font-size="9" text-anchor="middle" fill="#5c7172">${y.slice(2)}</text>`; }).join('')}<text x="4" y="14" font-size="10" fill="#5c7172">máx. ${F(m)}</text></svg>`;
    $('hist-table').innerHTML = yrs.slice().reverse().map((y) => { const prev = an[String(+y - 1)]; return `<tr><td>${y}</td><td class="numeric">${F(an[y])}</td><td class="numeric">${prev ? F((an[y] - prev) / prev * 100) + ' %' : '—'}</td></tr>`; }).join('');
  }
  // Lectura del rendimiento por anticipación calculada desde final_metrics.csv (D.final), no escrita a mano:
  // cociente MAE modelo / mejor línea base; < 0,98 mejora, 0,98-1,02 empata, > 1,02 no la supera.
  function textoHorizontes() {
    const q = (h) => (D.final.find((r) => r.modelo === D.meta.modelo_elegido && r.horizonte === h) || {}).mae_vs_mejor_M0;
    const hs = [1, 2, 3, 4].filter((h) => q(h) !== undefined), sem = (h) => `${h} semana${h > 1 ? 's' : ''}`, x = (h) => `${F(q(h), 2)}×`;
    const no = hs.filter((h) => q(h) > 1.02), emp = hs.filter((h) => q(h) >= 0.98 && q(h) <= 1.02), si = hs.filter((h) => q(h) < 0.98);
    const partes = [];
    if (no.length) partes.push(`a ${no.map(sem).join(' y ')} el modelo no supera a la persistencia (${no.map(x).join(', ')})`);
    if (emp.length) partes.push(`a ${emp.map(sem).join(' y ')} empata con ella (${emp.map(x).join(', ')})`);
    partes.push(si.length ? `la ventaja aparece desde las ${sem(si[0])} (${si.map((h) => `${x(h)} a ${h}`).join(' y ')})` : 'no hay anticipación en que la supere con claridad');
    const t = partes.join('; ');
    return t.charAt(0).toUpperCase() + t.slice(1) + '. Error absoluto medio de la prueba final 2020-2025 frente a la mejor línea base.';
  }
  function renderModelo() {
    const fm = D.final, mods = [...new Set(fm.map((r) => r.modelo))];
    const nom = { M0a_persistencia: 'Línea base: persistencia', M0b_canal_endemico: 'Línea base: canal endémico', M1_glm_poisson: 'GLM Poisson (elegido)', M3_rf_tasa_clima: 'Random Forest Poisson + clima', M3b_rf_tasa_sin_clima: 'Random Forest Poisson sin clima', M5_rf_profe: 'Random Forest del profesor (solo casos)', M4_ensamble: 'Ensamble' };
    const h = S.h, val = (m) => (fm.find((r) => r.modelo === m && r.horizonte === h) || {}).mae, base = Math.min(val('M0a_persistencia'), val('M0b_canal_endemico'));
    const top = Math.max(...mods.filter((m) => m !== 'M0b_canal_endemico').map(val));
    $('model-bars').innerHTML = `<p class="caveat">Anticipación elegida: ${h} semana(s). El canal endémico (error ${F(val('M0b_canal_endemico'), 1)}) se omite del gráfico por su escala.</p>` + mods.filter((m) => m !== 'M0b_canal_endemico' && m !== 'M4_ensamble').map((m) => `<div class="bar-row ${m === D.meta.modelo_elegido ? 'sel' : m.startsWith('M0') ? 'base' : ''}"><span class="nm">${nom[m] || m}</span><span class="bar" style="width:${(val(m) / top * 55).toFixed(1)}%"></span><b>${F(val(m), 1)}</b><span class="caveat">(${F(val(m) / base, 2)}× la mejor línea base)</span></div>`).join('');
    const df = D.meta.deteccion_final, an = D.meta.anticipacion_final;
    $('model-kpis').innerHTML = `<article class="kpi"><div class="kpi-label">Modelo elegido (con datos de desarrollo)</div><div class="kpi-value" style="font-size:1.1rem">${esc(nom[D.meta.modelo_elegido] || D.meta.modelo_elegido)}</div><div class="kpi-note">el Random Forest del profesor no mejora a la línea base en validación 2012-2019</div></article>
      <article class="kpi"><div class="kpi-label">Alarma (prueba final)</div><div class="kpi-value">${F(df.alarma.sensibilidad * 100)} %</div><div class="kpi-note">sensibilidad · falsos positivos ${F(df.alarma.fpr * 100)} % · AUC-PR ${F(df.alarma.auc_pr, 2)}</div></article>
      <article class="kpi"><div class="kpi-label">Brote (prueba final)</div><div class="kpi-value">${F(df.brote.sensibilidad * 100)} %</div><div class="kpi-note">sensibilidad · falsos positivos ${F(df.brote.fpr * 100)} % · AUC-PR ${F(df.brote.auc_pr, 2)}</div></article>
      <article class="kpi"><div class="kpi-label">Rango P10-P90</div><div class="kpi-value">${F(D.meta.cobertura_final * 100)} %</div><div class="kpi-note">de las semanas cae dentro (meta 75-85 %)</div></article>
      <article class="kpi"><div class="kpi-label">Episodios con ≥2 semanas de aviso</div><div class="kpi-value">${an.alarma.aviso_2_o_mas_semanas}/${an.alarma.episodios} · ${an.brote.aviso_2_o_mas_semanas}/${an.brote.episodios}</div><div class="kpi-note">alarma · brote</div></article>`;
    const prov = D.meta.lluvia.provisional;
    $('rain-warning').innerHTML = prov ? `<div class="inline-caution caution-purple"><strong>Lluvia provisional.</strong><span>${esc(D.meta.lluvia.lluvia)}. ${esc(D.meta.lluvia.aviso || '')}</span></div>` : `<div class="inline-caution"><strong>Lluvia:</strong><span>${esc(D.meta.lluvia.lluvia)}.</span></div>`;
    const vm = V3 ? V3.vigente.meta : null, viejo = diasDesde(V3 ? V3.meta.casos_hasta : D.semanas[D.semanas.length - 1]) > 21;
    const recIcen = vm ? (vm.variables_recortadas || []).filter((r) => r.variable.startsWith('icen')) : [];
    $('limits').innerHTML = ['Es apoyo a la decisión; no reemplaza el criterio epidemiológico ni la vigilancia oficial.',
      V3 ? 'El distrito recibe el pronóstico de su provincia según su participación reciente y de largo plazo; el clima y El Niño entran por la provincia.' : 'El modelo pronostica por provincia; el nivel de un distrito se deriva de su provincia.',
      'Los umbrales de alarma y brote son experimentales y deben validarse con un epidemiólogo.',
      'Los datos de entrenamiento son retrospectivos y completos; en tiempo real las últimas semanas llegan incompletas.',
      textoHorizontes(),
      `Subestima los picos extremos (por ejemplo, 2023): en esas semanas el valor real queda por encima del rango P10-P90, aunque en el conjunto de la prueba el rango cubre el ${F(D.meta.cobertura_final * 100)} % de las semanas.`,
      viejo ? `Los casos llegan hasta ${fdate(V3 ? V3.meta.casos_hasta : D.semanas[D.semanas.length - 1])}: para la situación actual hay que cargar las semanas siguientes.` : '',
      recIcen.length ? `El ICEN del corte (${F(recIcen[0].valor, 1)}) supera el rango de entrenamiento (máx. ${F(recIcen[0].rango_entrenamiento[1], 1)}); su efecto se limita a ese rango.` : '',
      V3 ? 'Para semanas sin ERA5/PISCO se usan estaciones SENAMHI calibradas frente a esa rejilla (datos sin control de calidad).' : '',
      D.meta.lluvia.provisional ? 'La lluvia es una sola serie regional (CHIRPS), provisional hasta procesar PISCO por provincia.' : 'La lluvia usa PISCO promediada por provincia.'].filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('');
    $('sources').innerHTML = ['Casos: MINSA / CDC Perú, datos abiertos de vigilancia de dengue (2000-2025).', 'Temperatura: ERA5 (Copernicus CDS), promedio por provincia.',
      'Lluvia: ' + D.meta.lluvia.lluvia + '.', 'El Niño: ICEN causal calculado con NOAA OISST (no es el ICEN oficial del ENFEN).', 'Estaciones: SENAMHI, API pública del Observatorio (datos sin control de calidad).', 'Límites: shapefile de distritos INEI 2007 (no incluye distritos creados después).'].map((t) => `<p>${esc(t)}</p>`).join('');
  }

  // ---------------------------------------------------------------- vigencia de los datos
  // Reemplaza el aviso fijo de v2: solo aparece si los casos están desactualizados o si el corte usa variables fuera de rango.
  function diasDesde(iso) { return iso ? (Date.now() - Date.parse(iso + 'T00:00:00Z')) / 864e5 : 0; }
  function renderFreshness() {
    const el = $('data-notice'); if (!el) return;
    if (window.__dcActualizando) { el.hidden = false; $('notice-title').textContent = 'Actualizando datos.'; $('notice-text').textContent = 'Descargando casos (CDC), clima (SENAMHI) y océano (NOAA). La página se recargará al terminar.'; return; }
    const hasta = V3 ? V3.meta.casos_hasta : D.semanas[D.semanas.length - 1], partes = [];
    if (diasDesde(hasta) > 21) { const ew = epiweek(hasta); partes.push(`Casos hasta la SE ${ew.w}-${ew.y}: carga las semanas siguientes para un pronóstico actual.`); }
    el.hidden = !partes.length;
    $('notice-title').textContent = 'Datos de casos desactualizados.';
    $('notice-text').textContent = partes.join(' ');
  }

  // ---------------------------------------------------------------- orquestación
  function renderAll() {
    const c = D.cortes[S.ci], isLast = S.ci === ultimo;
    $('cut-label').textContent = fdate(c) + (isLast ? ' (último corte)' : '');
    $('header-cutoff').textContent = `Semana de corte: ${fdate(c)}`;
    const ew = epiweek(addDays(c, -6));
    $('cut-summary').textContent = isLast ? `SE ${ew.w}-${ew.y}: último corte con casos; modelo entrenado con toda la serie.`
      : `SE ${ew.w}-${ew.y}: pronóstico hecho con datos hasta ese sábado (modelo entrenado hasta 2019); se compara con lo observado.`;
    $('map-context').textContent = `${S.h} semana(s) de anticipación · ${fdate(addDays(c, 7 * S.h))}`;
    $('cut').value = S.ci;
    document.querySelectorAll('#horizon button').forEach((b) => { const on = +b.getAttribute('data-h') === S.h; b.setAttribute('aria-pressed', on); b.setAttribute('class', on ? 'active' : ''); });
    paintMap(); renderDetail(); renderResumen(); renderForecast(); renderHistorial(); renderModelo(); renderFreshness();
    if (window.DCUX && typeof window.DCUX.refresh === 'function') window.DCUX.refresh();
  }
  function showTab(t) {
    S.tab = t;
    document.querySelectorAll('[data-panel]').forEach((p) => { if (p.getAttribute('data-panel') === t) p.removeAttribute('hidden'); else p.setAttribute('hidden', ''); });
    document.querySelectorAll('[data-tab]').forEach((b) => {
      const on = b.getAttribute('data-tab') === t;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    });
  }
  function init() {
    $('footer-note').textContent = `Datos generados el ${V3 ? V3.meta.generado : D.meta.generado} · ${V3 ? 'pronóstico distrital (' + V3.meta.metodo + ')' : 'modelo ' + D.meta.modelo_elegido}`;
    $('cut').max = ultimo;
    $('presets').innerHTML = [['Antes de la epidemia 2023 (14-ene-2023)', iPre], ['Pico de 2023 (13-may-2023)', iPico], [`Último corte (${fdate(D.cortes[ultimo])})`, ultimo]].filter((p) => p[1] >= 0).map((p) => `<button type="button" class="text-button" data-preset="${p[1]}">${p[0]}</button>`).join('');
    $('prov-select').innerHTML = D.provincias.map((p, i) => `<option value="${i}">${esc(p.nombre)}</option>`).join('');
    $('prov-select').value = S.prov;
    buildMap();
    $('cut').addEventListener('input', (e) => { S.ci = +e.target.value; renderAll(); });
    $('prov-select').addEventListener('change', (e) => { S.prov = +e.target.value; S.dist = null; renderAll(); });
    document.body.addEventListener('click', (e) => {
      const t = e.target.closest ? e.target : e.target.parentNode;
      const d = t.closest && t.closest('.dist'), b = t.closest && t.closest('[data-h]'), pr = t.closest && t.closest('[data-preset]'), tb = t.closest && t.closest('[data-tab]'), rw = t.closest && t.closest('[data-prov]'), rd = t.closest && t.closest('[data-dist]');
      if (d) { S.dist = d.getAttribute('data-u'); S.prov = PI.get(feats.find((f) => f.properties.ubigeo === S.dist).properties.provincia); $('prov-select').value = S.prov; renderAll(); }
      else if (b) { S.h = +b.getAttribute('data-h'); renderAll(); }
      else if (pr) { S.ci = +pr.getAttribute('data-preset'); renderAll(); }
      else if (tb) { showTab(tb.getAttribute('data-tab')); }
      else if (rw) { S.prov = +rw.getAttribute('data-prov'); S.dist = null; $('prov-select').value = S.prov; renderAll(); showTab('mapa'); }
      else if (rd) { S.dist = rd.getAttribute('data-dist'); S.prov = PI.get(D.distritos[S.dist].provincia); $('prov-select').value = S.prov; renderAll(); showTab('mapa'); }
    });
    $('map').addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-u')) {
        e.preventDefault();
        e.target.dispatchEvent(new Event('click', { bubbles: true }));
      }
    });
    document.body.addEventListener('keydown', (e) => {
      const rw = e.target.closest && (e.target.closest('[data-prov]') || e.target.closest('[data-dist]'));
      if (rw && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); rw.click(); }
    });
    renderAll();
  }
  try { init(); } catch (err) { const el = $('app-error'); el.hidden = false; el.textContent = 'Error al iniciar la interfaz: ' + err.message; console.error(err); }
  window.__dc = { S, renderAll, showTab, D, V3, dcell, renderFreshness };
})();
