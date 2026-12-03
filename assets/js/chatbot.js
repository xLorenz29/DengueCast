/* DengueCast · Asistente de ayuda (chatbot) · v2
   Funciona solo en el navegador: no usa servidor ni claves, y no envía lo que escribe la persona a ningún lado.
   Responde con dos fuentes:
     1) una base de conocimiento en lenguaje sencillo (la página y el dengue en la vida diaria), y
     2) los datos que la página ya cargó (window.DENGUECAST y window.DENGUECAST_V3) para contestar
        «¿cómo estará mi distrito?» con el pronóstico vigente.
   Para agregar respuestas: edite la lista KB (frases clave en `keys`, respuesta en `a`).
   Se carga después de app.js, ux2026.js y efectos.js. */
(function () {
  'use strict';
  if (window.__dcBot) return;

  const D = window.DENGUECAST || null;
  const V3 = window.DENGUECAST_V3 || null;
  const VG = V3 && V3.vigente ? V3.vigente : null;

  // ------------------------------------------------------------------ utilidades
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const F = (n, d = 0) => (n === null || n === undefined || isNaN(n)) ? '—' : Number(n).toLocaleString('es-PE', { maximumFractionDigits: d, minimumFractionDigits: d });
  const Fc = (n) => F(n, n < 10 ? 1 : 0);
  const pct = (p) => (p === null || p === undefined || isNaN(p)) ? '—' : (p < 0.005 ? 'menos de 1 %' : p > 0.995 ? 'casi 100 %' : F(p * 100) + ' %');
  const fdate = (s, y = true) => { if (!s) return '—'; const d = String(s).split('-'); return d.length < 3 ? s : `${+d[2]} ${MESES[+d[1] - 1]}${y ? ' ' + d[0] : ''}`; };
  const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const TILDE = { 'MORROPON': 'Morropón', 'MANCORA': 'Máncora', 'JOSE LEONARDO ORTIZ': 'José Leonardo Ortiz', 'TUCUME': 'Túcume', 'MORROPE': 'Mórrope', 'ILLIMO': 'Íllimo', 'MONSEFU': 'Monsefú', 'PATAPO': 'Pátapo', 'PUCALA': 'Pucalá', 'TUMAN': 'Tumán', 'MOCHUMI': 'Mochumí', 'EL TALLAN': 'El Tallán', 'FRIAS': 'Frías', 'JILILI': 'Jililí', 'SONDOR': 'Sóndor', 'COLAN': 'Colán', 'LOS ORGANOS': 'Los Órganos', 'SAN JOSE': 'San José', 'OYOTUN': 'Oyotún', 'PITIPO': 'Pítipo', 'PACORA': 'Pácora', 'VEINTISEIS DE OCTUBRE': 'Veintiséis de Octubre', 'CAYALTI': 'Cayaltí', 'LA UNION': 'La Unión', 'BELLAVISTA DE LA UNION': 'Bellavista de la Unión', 'PAIMAS': 'Paimas', 'MATAPALO': 'Matapalo', 'RINCONADA-LLICUAR': 'Rinconada Llicuar' };
  const nice = (t) => TILDE[String(t || '').toUpperCase()] || niceRaw(t);
  const niceRaw = (t) => String(t || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase()).replace(/\b(De|La|El|Los|Las|Del)\b/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
  const norm = (s) => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const reduceMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  };
  function lev(a, b) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > 2) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const fuzzyMax = (len) => (len >= 9 ? 2 : len >= 6 ? 1 : 0);

  // ------------------------------------------------------------------ niveles y acciones
  const LEVEL = [
    { cls: 'green', simple: 'Riesgo bajo', color: 'verde', dot: '🟢' },
    { cls: 'yellow', simple: 'Riesgo moderado', color: 'amarillo', dot: '🟡' },
    { cls: 'orange', simple: 'Riesgo alto', color: 'naranja', dot: '🟠' },
    { cls: 'red', simple: 'Riesgo muy alto', color: 'rojo', dot: '🔴' }];
  // Acción para equipos de salud y municipalidades (la misma que la ficha del mapa)
  const ACC = [
    'Mantener la vigilancia y las campañas de rutina.',
    'Reforzar la eliminación de criaderos y el control larvario; intensificar la comunicación y la vigilancia de febriles.',
    'Evaluar una intervención focalizada en los sectores con casos; preparar pruebas, personal y camas; priorizar zonas para vacunación.',
    'Evaluar activar el plan de contingencia: brigadas intensivas, aviso a la red de salud y a la municipalidad, y refuerzo de servicios.'];
  // Lo que puede hacer cualquier vecino, según el nivel
  function citizenTips(n) {
    const t = [
      '<b>Revisa tu casa una vez por semana:</b> tapa bien tanques y bidones, y lava con escobilla baldes y tinas (los huevos del zancudo se quedan pegados a las paredes).',
      '<b>Bota o voltea lo que junte agua:</b> llantas, botellas, latas, platitos de macetas. Cambia el agua de floreros y bebederos de animales.',
      '<b>Usa repelente</b> y ropa que cubra brazos y piernas, sobre todo <b>en la mañana y al atardecer</b>, que es cuando más pica el zancudo.'];
    if (n >= 2) t.push('<b>Duerme con mosquitero</b>, en especial bebés, gestantes y adultos mayores, y <b>abre la puerta a las brigadas</b> de salud cuando pasen.');
    if (n >= 2) t.push('<b>Si alguien en casa tiene fiebre, no esperes:</b> acude al establecimiento de salud y no se automedique.');
    return t;
  }
  const badge = (n) => `<span class="cb-level cb-level-${LEVEL[n].cls}">${LEVEL[n].simple}</span>`;
  const REMINDER = '<p class="cb-note">Recuerda: es un pronóstico para <b>priorizar</b>, no un brote confirmado. No reemplaza los avisos oficiales del MINSA.</p>';

  // ------------------------------------------------------------------ catálogo de lugares
  const PLACES = [];
  const DEPT_OF_PROV = {};
  if (D && D.provincias) D.provincias.forEach((p) => { DEPT_OF_PROV[p.nombre] = p.depto; });
  const distSrc = (V3 && V3.distritos) || (D && D.distritos) || {};
  Object.keys(distSrc).forEach((u) => {
    const d = distSrc[u];
    PLACES.push({ kind: 'dist', id: u, name: d.nombre, prov: d.provincia, dept: d.departamento || DEPT_OF_PROV[d.provincia] || '' });
  });
  Object.keys(DEPT_OF_PROV).forEach((p) => PLACES.push({ kind: 'prov', id: p, name: p, prov: p, dept: DEPT_OF_PROV[p] }));
  [...new Set(Object.values(DEPT_OF_PROV))].forEach((d) => PLACES.push({ kind: 'dept', id: d, name: d, prov: '', dept: d }));
  const ALIAS = {
    'JOSE LEONARDO ORTIZ': ['jlo', 'leonardo ortiz'], 'VEINTISEIS DE OCTUBRE': ['26 de octubre', 'veintiseis octubre'],
    'TAMBO GRANDE': ['tambogrande'], 'ETEN PUERTO': ['puerto eten'], 'CONTRALMIRANTE VILLAR': ['villar', 'contralmirante'],
    'MANUEL ANTONIO MESONES MURO': ['mesones muro'], 'CANOAS DE PUNTA SAL': ['punta sal'], 'RINCONADA-LLICUAR': ['rinconada llicuar', 'rinconada'],
    'PARIÑAS': ['talara alta'], 'MANCORA': ['mancora']
  };
  // Nombres que también son palabras comunes: solo cuentan si la frase dice «distrito» o es corta
  const RISKY = new Set(['el alto', 'salas', 'vice', 'suyo', 'arenal', 'casitas', 'corrales', 'lagunas', 'la cruz', 'la union', 'santa rosa', 'san jose', 'pueblo nuevo', 'buenos aires', 'bellavista', 'la victoria', 'la arena', 'la huaca', 'frias', 'olmos', 'reque', 'picsi']);
  const DUP = {};
  PLACES.forEach((p) => {
    p.keys = [norm(p.name).trim()].concat((ALIAS[p.name] || []).map((a) => norm(a).trim()));
    p.label = nice(p.name);
    p.nk = p.keys[0];
    if (p.kind === 'dist') DUP[p.nk] = (DUP[p.nk] || 0) + 1;
  });
  const placeSub = (p) => p.kind === 'dist' ? `${nice(p.prov)} · ${nice(p.dept)}` : p.kind === 'prov' ? `Provincia · ${nice(p.dept)}` : 'Departamento';
  const placeQuery = (p) => p.kind === 'prov' ? `provincia de ${p.label}` : p.kind === 'dept' ? `departamento de ${p.label}` : (p.name === p.prov ? `distrito de ${p.label}` : DUP[p.nk] > 1 ? `${p.label}, ${nice(p.prov)}` : p.label);

  function findPlaces(msg) {
    const hits = [];
    const hasDistWord = / distrito /.test(msg);
    const shortMsg = msg.trim().split(' ').length <= 5;
    PLACES.forEach((p) => p.keys.forEach((k) => {
      const i = msg.indexOf(' ' + k + ' ');
      if (i < 0) return;
      if (RISKY.has(k) && !hasDistWord && !shortMsg && !new RegExp(' (en|vivo en|soy de|de|y|como esta|como estara) ' + k + ' ').test(msg)) return;
      if (k === 'el alto' && / el alto (riesgo|nivel|numero|valor)/.test(msg)) return;
      hits.push({ p, start: i, end: i + k.length + 1, len: k.length, exact: true });
    }));
    if (!hits.length) {
      const toks = msg.trim().split(' ');
      PLACES.forEach((p) => p.keys.forEach((k) => {
        const n = k.split(' ').length, max = fuzzyMax(k.length);
        if (!max || RISKY.has(k)) return;
        for (let i = 0; i + n <= toks.length; i++) {
          const w = toks.slice(i, i + n).join(' ');
          if (w[0] === k[0] && lev(w, k) <= max) hits.push({ p, start: i * 100, end: (i + n) * 100, len: k.length, exact: false });
        }
      }));
    }
    return hits.filter((h) => !hits.some((o) => o !== h && o.exact === h.exact && o.len > h.len && o.start <= h.start && o.end >= h.end));
  }
  // Agrupa coincidencias por nombre y decide qué lugar quiso decir en cada grupo
  function resolvePlaces(msg, hits) {
    if (!hits.length) return [];
    const want = / provincia /.test(msg) ? 'prov' : / (departamento|region|depa) /.test(msg) ? 'dept' : / distrito /.test(msg) ? 'dist' : null;
    const dists = hits.filter((h) => h.p.kind === 'dist').map((h) => h.p);
    const provs = hits.filter((h) => h.p.kind === 'prov').map((h) => h.p);
    const inProv = dists.filter((d) => provs.some((p) => p.name === d.prov) && d.name !== d.prov);
    if (inProv.length) return [{ place: inProv[0], alts: [] }];   // «Castilla, Piura» o «Salitral, Sullana»
    const groups = new Map();
    hits.slice().sort((a, b) => a.start - b.start).forEach((h) => { const k = h.p.nk; if (!groups.has(k)) groups.set(k, []); if (!groups.get(k).includes(h.p)) groups.get(k).push(h.p); });
    return [...groups.values()].map((same) => {
      let chosen = (want && same.find((p) => p.kind === want)) || same.find((p) => p.kind === 'prov') || same.find((p) => p.kind === 'dist') || same[0];
      return { place: chosen, alts: same.filter((p) => p !== chosen) };
    });
  }

  // ------------------------------------------------------------------ lectura del pronóstico vigente
  function currentH() { const s = window.__dc && window.__dc.S; return s && s.h >= 1 && s.h <= 4 ? s.h : 2; }
  function parseH(msg) {
    const m = msg.match(/ (1|2|3|4|una|un|dos|tres|cuatro) semanas? /) || msg.match(/ (proxima|siguiente) semana /) || msg.match(/ (un|1) mes /);
    if (!m) return null;
    return { '1': 1, una: 1, un: 1, proxima: 1, siguiente: 1, '2': 2, dos: 2, '3': 3, tres: 3, '4': 4, cuatro: 4 }[m[1]] || (/ mes /.test(msg) ? 4 : null);
  }
  const provCell = (prov, h) => (VG && VG.provincias[prov] ? VG.provincias[prov][h] : null);
  const distCell = (u, h) => (VG && VG.distritos[u] ? VG.distritos[u][h] : null);
  function cellOf(p, h) {
    if (p.kind === 'dist') return distCell(p.id, h);
    if (p.kind === 'prov') return provCell(p.name, h);
    const provs = Object.keys(DEPT_OF_PROV).filter((k) => DEPT_OF_PROV[k] === p.name);
    const cs = provs.map((k) => provCell(k, h)).filter(Boolean);
    if (!cs.length) return null;
    return { mu: cs.reduce((a, c) => a + c.mu, 0), p10: null, p90: null, nivel: Math.max(...cs.map((c) => c.nivel)), p_alarma: Math.max(...cs.map((c) => c.p_alarma)), p_brote: Math.max(...cs.map((c) => c.p_brote)) };
  }
  function obsSeries(p) {
    if (!V3 || !V3.casos_extra) return null;
    if (p.kind === 'dist') return V3.casos_extra.dist ? V3.casos_extra.dist[p.id] : null;
    const provs = p.kind === 'prov' ? [p.name] : Object.keys(DEPT_OF_PROV).filter((k) => DEPT_OF_PROV[k] === p.name);
    const arrs = provs.map((k) => (V3.casos_extra.prov || {})[k]).filter(Boolean);
    if (!arrs.length) return null;
    return arrs[0].map((_, i) => arrs.reduce((a, s) => a + (s[i] || 0), 0));
  }
  const weekOf = (h) => (VG && VG.meta.corte ? fdate(addDays(VG.meta.corte, 7 * h), false) : '');
  const dataDate = () => (VG ? fdate(VG.meta.casos_hasta) : '');

  function plainProb(c) {
    if (!c) return '';
    if (c.nivel >= 3) return c.p_brote >= 0.8 ? 'Es <b>muy probable un brote</b>: muchos más casos de lo normal para esta época.' : `Hay <b>riesgo real de brote</b> (probabilidad de ${pct(c.p_brote)}), algo poco común en este lugar.`;
    if (c.nivel === 2) return 'Es <b>probable que haya más casos de lo normal</b> para esta época.';
    if (c.nivel === 1) return '<b>Podría haber algo más de casos de lo normal</b>, conviene estar atentos.';
    return 'Por ahora <b>no se ven señales de alarma</b>.';
  }
  function trendWord(p) {
    const a = cellOf(p, 1), b = cellOf(p, 4);
    if (!a || !b) return '';
    const r = (b.mu + 0.5) / (a.mu + 0.5);
    return r > 1.15 ? 'van <b>subiendo</b> 📈' : r < 0.87 ? 'van <b>bajando</b> 📉' : 'se mantienen <b>parecidos</b>';
  }
  const COND = ['fría', 'neutra', 'cálida débil', 'cálida moderada', 'cálida fuerte', 'cálida extraordinaria'];
  function motivos(prov, h) {
    const c = provCell(prov, h), v = VG && VG.vals ? VG.vals[prov] : null;
    if (!c || !c.efectos || !v || !D || !D.refs || !D.refs[prov]) return [];
    const ew = VG.meta.semana_epi ? VG.meta.semana_epi[1] : 1, ref = D.refs[prov][Math.min(Math.max(ew, 1), 52) - 1] || [];
    const T = {
      casos: () => `<b>Casos recientes:</b> en las últimas 4 semanas la provincia tuvo unos ${F(v[0])} casos por semana (lo habitual en esta época: ${F(ref[0])}), y la tendencia ${v[1] > 0.05 ? 'sube' : v[1] < -0.05 ? 'baja' : 'se mantiene'}.`,
      temperatura: () => `<b>Calor:</b> ${F(v[2], 1)} °C de promedio en 8 semanas (lo habitual: ${F(ref[1], 1)} °C). El calor acelera al zancudo y al virus.`,
      lluvia: () => `<b>Lluvia:</b> ${F(v[3])} mm en 8 semanas (lo habitual: ${F(ref[2])} mm). La lluvia deja agua donde se crían zancudos.`,
      icen: () => `<b>El mar (El Niño costero):</b> índice de ${v[4] > 0 ? '+' : ''}${F(v[4], 1)}, condición ${COND[[-0.7, 0.5, 1.0, 1.7, 3.0].filter((t) => v[4] > t).length]}.`
    };
    return ['casos', 'temperatura', 'lluvia', 'icen'].map((g, i) => [g, c.efectos[i]])
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3)
      .map(([g, x]) => `<li>${T[g]()} <em>→ ${x > 0.02 ? 'sube' : x < -0.02 ? 'baja' : 'casi no cambia'} el riesgo.</em></li>`);
  }
  function rankDistricts(h, filter) {
    if (!VG) return [];
    return Object.keys(VG.distritos).map((u) => ({ u, p: PLACES.find((x) => x.kind === 'dist' && x.id === u), c: VG.distritos[u][h] }))
      .filter((r) => r.c && r.p && (!filter || filter(r.p)))
      .sort((a, b) => b.c.nivel - a.c.nivel || b.c.p_brote - a.c.p_brote || b.c.p_alarma - a.c.p_alarma || b.c.mu - a.c.mu);
  }
  function levelCounts(rows) {
    const n = [0, 0, 0, 0]; rows.forEach((r) => { n[r.c.nivel] = (n[r.c.nivel] || 0) + 1; });
    const tot = rows.length || 1;
    return `<div class="cb-stack" role="img" aria-label="${[3, 2, 1, 0].map((l) => `${n[l]} en ${LEVEL[l].color}`).join(', ')}">${[3, 2, 1, 0].map((l) => n[l] ? `<span class="cb-seg cb-seg-${LEVEL[l].cls}" style="flex:${n[l] / tot}" title="${LEVEL[l].simple}: ${n[l]}">${n[l]}</span>` : '').join('')}</div>`
      + `<ul class="cb-counts">${[3, 2, 1, 0].map((l) => `<li>${badge(l)} <b>${n[l]}</b></li>`).join('')}</ul>`;
  }
  const topList = (rows, k = 5) => `<ol class="cb-top">${rows.slice(0, k).map((r) => `<li><button type="button" class="cb-linkbtn" data-cb-place="dist:${r.u}">${esc(r.p.label)}</button> <span class="cb-muted">${esc(nice(r.p.prov))}</span> <span class="cb-dot cb-dot-${LEVEL[r.c.nivel].cls}" title="${LEVEL[r.c.nivel].simple}"></span> ~${Fc(r.c.mu)} casos</li>`).join('')}</ol>`;

  // Gráfico pequeño: últimas 12 semanas notificadas (barras) + 4 semanas pronosticadas (barras punteadas)
  function sparkSvg(p, hSel) {
    const obs = obsSeries(p);
    const fc = [1, 2, 3, 4].map((h) => cellOf(p, h));
    if (!obs && !fc[0]) return '';
    const o = (obs || []).slice(-12), f = fc.map((c) => (c ? c.mu : 0));
    const all = o.concat(f), m = Math.max(1, ...all), W = 300, H = 74, n = all.length, bw = W / n;
    const y = (v) => H - 14 - (v / m) * (H - 22);
    let s = '';
    o.forEach((v, i) => { s += `<rect x="${(i * bw + 1.5).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(H - 14 - y(v)).toFixed(1)}" rx="1.5" class="cb-bar-obs"/>`; });
    f.forEach((v, j) => {
      const i = o.length + j, sel = j + 1 === hSel;
      s += `<rect x="${(i * bw + 1.5).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(H - 14 - y(v)).toFixed(1)}" rx="1.5" class="cb-bar-fc${sel ? ' is-sel' : ''}"/>`;
    });
    const x0 = o.length * bw;
    s += `<line x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="4" y2="${H - 12}" class="cb-now"/>`;
    s += `<text x="${(x0 - 4).toFixed(1)}" y="${H - 2}" text-anchor="end" class="cb-axis">ocurrido</text><text x="${(x0 + 4).toFixed(1)}" y="${H - 2}" class="cb-axis">pronóstico</text>`;
    return `<svg class="cb-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Casos por semana: ${o.length ? 'últimas ' + o.length + ' semanas notificadas ' + o.join(', ') + '; ' : ''}pronóstico de 1 a 4 semanas ${f.map((v) => Fc(v)).join(', ')}">${s}</svg>`;
  }

  // ------------------------------------------------------------------ respuestas por lugar
  function noData() {
    return { html: '<p>Uy, no pude leer el pronóstico en esta página (faltan los datos distritales). Puedes revisar el <b>Mapa</b> directamente.</p>', actions: [{ label: 'Ir al mapa', go: 'mapa' }] };
  }
  function placeCard(p, h) {
    const c = cellOf(p, h);
    const hBtns = [1, 2, 3, 4].map((k) => `<button type="button" class="cb-hbtn" data-cb-h="${p.kind}:${p.id}:${k}" aria-pressed="${k === h}">${k} sem</button>`).join('');
    return `<div class="cb-card cb-card-${LEVEL[c.nivel].cls}">`
      + `<div class="cb-card-head"><div><b class="cb-card-name">${esc(p.kind === 'prov' ? 'Provincia de ' + p.label : p.kind === 'dept' ? p.label : p.label)}</b><span class="cb-card-sub">${esc(placeSub(p))}</span></div>${badge(c.nivel)}</div>`
      + `<div class="cb-card-big"><span class="cb-num">~${Fc(c.mu)}</span><span class="cb-num-lbl">casos esperados<br>semana del ${weekOf(h)}</span></div>`
      + `<div class="cb-hseg" role="group" aria-label="Ver pronóstico a">${hBtns}</div>`
      + sparkSvg(p, h)
      + `</div>`;
  }
  const OPENERS = {
    plain: ['Te cuento cómo viene {X} 👇', 'Esto es lo que se ve para {X}:', 'Mira, así está {X}:', 'Revisé {X} con los datos más recientes:'],
    action: ['Buena pregunta. Primero, cómo viene {X}:', 'Te ayudo. Así está {X} y luego te digo qué hacer:', 'Vamos por partes: así viene {X}…'],
    home: ['Tu distrito, {X}, viene así:', 'Así está {X}, tu zona:']
  };
  function answerPlace(sel, h, opt = {}) {
    const p = sel.place;
    const c = cellOf(p, h);
    if (!c) return noData();
    const name = p.kind === 'prov' ? 'la provincia de ' + p.label : p.label;
    const kind = opt.wantsAction ? 'action' : opt.isHome ? 'home' : 'plain';
    let html = opt.silentIntro ? '' : `<p>${opt.greet ? pick(['¡Hola! 😊 ', '¡Hola, qué tal! ', '¡Hola! ']) : ''}${pick(OPENERS[kind]).replace('{X}', `<b>${esc(name)}</b>`)}</p>`;
    html += placeCard(p, h);
    const tw = trendWord(p);
    html += `<p><b>En simple:</b> ${plainProb(c)}${tw ? ` De aquí a 4 semanas los casos ${tw}.` : ''}</p>`;
    if (p.kind !== 'dist') {
      const rows = rankDistricts(h, (x) => (p.kind === 'prov' ? x.prov === p.name : x.dept === p.name));
      html += `<p><b>Sus ${rows.length} distritos</b> por nivel:</p>${levelCounts(rows)}<p><b>Los que más preocupan:</b></p>${topList(rows, 3)}`;
    }
    if (opt.travel) html += `<p>🧳 <b>Si vas de viaje:</b> el pronóstico por sí solo no es motivo para cancelar, pero sí para cuidarte: lleva repelente y úsalo de día, prefiere ropa que cubra y, si te da fiebre durante o después del viaje, acude a un establecimiento de salud y cuenta dónde estuviste.</p>`;
    const tips = citizenTips(c.nivel);
    const tipsIntro = c.nivel >= 2 ? (opt.wantsAction ? 'Con este nivel, <b>esto es lo que te recomiendo hacer esta misma semana</b>:' : '<b>¿Qué puedes hacer tú?</b> Con este nivel conviene hacerlo esta misma semana:') : (opt.wantsAction ? '<b>Esto es lo que te recomiendo</b> (lo de siempre, que funciona):' : '<b>¿Qué puedes hacer tú?</b> Lo de siempre, que funciona:');
    if (opt.wantsAction || c.nivel >= 1) html += `<p>${tipsIntro}</p><ul class="cb-tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>`;
    else html += '<p>Igual vale la pena mantener la casa sin agua estancada: así se evita que el riesgo suba.</p>';
    // detalle técnico plegado
    const obs = obsSeries(p), last4 = obs ? obs.slice(-4) : null, total = obs ? obs.reduce((a, b) => a + b, 0) : null;
    const mot = p.kind === 'dept' ? [] : motivos(p.prov, h);
    let det = `<p>Datos de casos hasta el <b>${dataDate()}</b>${VG && VG.meta.semana_epi ? ` (semana epidemiológica ${VG.meta.semana_epi[1]})` : ''}. Pronóstico para la semana del ${weekOf(h)} ${VG ? VG.meta.casos_hasta.slice(0, 4) : ''}.</p>`;
    if (c.p10 !== null && c.p10 !== undefined) det += `<p>Rango probable: <b>${F(c.p10)} a ${F(c.p90)} casos</b> (P10–P90). Probabilidad de alarma: <b>${pct(c.p_alarma)}</b>; de brote: <b>${pct(c.p_brote)}</b>.</p>`;
    if (last4) det += `<p>Casos notificados en las últimas 4 semanas: <b>${last4.map((x) => F(x)).join(', ')}</b> (${F(total)} en 2026). Las últimas pueden crecer por notificación tardía.</p>`;
    if (mot.length) det += `<p>${p.kind === 'dist' ? `Motivos (el distrito comparte el clima de ${esc(nice(p.prov))}):` : 'Motivos:'}</p><ul>${mot.join('')}</ul>`;
    det += `<p><b>Para equipos de salud y municipalidad:</b> ${ACC[c.nivel]}</p>`;
    if (p.kind === 'dist' && D && D.sin_poligono && D.sin_poligono[p.id]) det += '<p class="cb-muted">Este distrito no tiene dibujo en el mapa (cartografía 2007), pero se elige desde el selector.</p>';
    html += `<details class="cb-details"><summary>Ver detalle técnico</summary>${det}</details>`;
    html += REMINDER;

    const actions = [{ label: `Ver ${p.label} en el mapa`, place: p }];
    if (p.kind === 'prov') actions.push({ label: 'Pronóstico vs. lo ocurrido', go: 'pronostico', prov: p.name });
    sel.alts.forEach((a) => actions.push({ label: a.kind === 'prov' ? `Ver toda la provincia de ${a.label}` : a.kind === 'dept' ? `Ver todo el departamento de ${a.label}` : `Ver solo el distrito ${a.label}${DUP[a.nk] > 1 ? ' (' + nice(a.prov) + ')' : ''}`, ask: placeQuery(a) }));
    const home = getHome();
    const chips = [];
    if (!opt.wantsAction && c.nivel < 1) chips.push('¿Qué puedo hacer en mi casa?');
    chips.push('¿Y si me da fiebre?', 'Revisar mi casa paso a paso');
    if (!home || home.id !== p.id || home.kind !== p.kind) chips.push(`${p.label} es mi ${p.kind === 'dist' ? 'distrito' : p.kind === 'prov' ? 'provincia' : 'departamento'}`);
    chips.push('Compararlo con otro lugar', '¿Hay vacuna?');
    return { html, actions, chips, place: p, h, opt };
  }

  function answerCompare(a, b, h) {
    const ca = cellOf(a, h), cb = cellOf(b, h);
    if (!ca || !cb) return noData();
    const row = (lbl, f) => `<tr><th scope="row">${lbl}</th><td>${f(a, ca)}</td><td>${f(b, cb)}</td></tr>`;
    const worse = ca.nivel !== cb.nivel ? (ca.nivel > cb.nivel ? a : b) : (Math.abs(ca.p_brote - cb.p_brote) >= 0.1 ? (ca.p_brote > cb.p_brote ? a : b) : null);
    const html = `<p>${pick(['Pongámoslos lado a lado 👇', 'Aquí va la comparación:', 'Comparando los dos:'])}</p>`
      + `<table class="cb-cmp"><thead><tr><th></th><th>${esc(a.label)}</th><th>${esc(b.label)}</th></tr></thead><tbody>`
      + row('Nivel', (p, c) => badge(c.nivel))
      + row(`Casos esperados (sem. ${weekOf(h)})`, (p, c) => `<b>~${Fc(c.mu)}</b>`)
      + row('Prob. de brote', (p, c) => pct(c.p_brote))
      + row('Tendencia 4 sem.', (p) => (trendWord(p) || '—').replace(/ 📈| 📉/, ''))
      + `</tbody></table>`
      + `<p>${worse ? `Ahora mismo <b>${esc(worse.label)}</b> está más complicado.` : `Los dos están en una situación parecida (${LEVEL[ca.nivel].color}).`}${a.kind !== b.kind ? ' <span class="cb-muted">Ojo: uno es más grande que el otro, así que los casos totales no se comparan directamente; mira mejor el nivel.</span>' : ''}</p>`;
    return { html, actions: [{ label: `Ver ${a.label}`, ask: placeQuery(a) }, { label: `Ver ${b.label}`, ask: placeQuery(b) }], chips: ['¿Qué puedo hacer en mi casa?', '¿Cuáles son los más afectados?'] };
  }

  function answerOverview(h, greet) {
    if (!VG) return noData();
    const rows = rankDistricts(h);
    const depts = [...new Set(Object.values(DEPT_OF_PROV))];
    const hi = rows.filter((r) => r.c.nivel >= 2).length;
    const html = `<p>${greet ? '¡Hola! ' : ''}${pick(['Así está la costa norte en general 👇', 'Te doy el panorama general:', 'Este es el resumen de los 112 distritos:'])}</p>`
      + `<p>Con datos hasta el ${dataDate()}, mirando la semana del ${weekOf(h)}:</p>${levelCounts(rows)}`
      + `<p>${hi > rows.length / 2 ? `<b>${hi} de ${rows.length} distritos</b> están en naranja o rojo: es un momento de riesgo alto en la región, así que conviene que todos revisemos nuestras casas.` : hi ? `<b>${hi} distritos</b> están en naranja o rojo.` : 'Ningún distrito está en naranja o rojo.'}</p>`
      + `<p><b>Los 5 que más preocupan</b> (toca uno para verlo):</p>${topList(rows, 5)}`
      + `<p class="cb-muted">${depts.map((d) => { const r = rankDistricts(h, (x) => x.dept === d); return `${esc(nice(d))}: ${r.filter((x) => x.c.nivel >= 2).length} de ${r.length} en naranja/rojo`; }).join(' · ')}</p>`;
    return { html, actions: [{ label: 'Ver los más afectados', go: 'resumen' }, { label: 'Ir al mapa', go: 'mapa' }], chips: ['¿Cómo está mi distrito?', '¿Por qué hay tanto dengue este año?', '¿Qué puedo hacer en mi casa?'] };
  }

  // ------------------------------------------------------------------ «mi distrito»
  function getHome() {
    const v = store.get('dcBotHome'); if (!v) return null;
    const [kind, id] = v.split(':'); return PLACES.find((x) => x.kind === kind && x.id === id) || null;
  }
  function setHome(p) { store.set('dcBotHome', p ? `${p.kind}:${p.id}` : null); }

  // ------------------------------------------------------------------ pantalla actual
  const SCREENS = {
    inicio: '<p>Estás en el <b>Inicio</b>, la portada. Aquí se cuenta qué es DengueCast, los tres pasos para usarlo y de dónde salen los datos.</p><p>Para ver el riesgo de tu zona, pulsa <b>Explorar el territorio</b> o simplemente escríbeme el nombre de tu distrito 😉</p>',
    mapa: '<p>Estás en el <b>Mapa</b>. Cada distrito tiene un color según su riesgo: 🟢 bajo, 🟡 moderado, 🟠 alto y 🔴 muy alto.</p><p>Toca un distrito (o elígelo arriba en <b>Departamento → Provincia → Distrito</b>) y a la derecha verás su ficha: cuántos casos se esperan, si suben o bajan, <b>por qué</b> y <b>qué hacer</b>. <b>Mayor detalle</b> abre la ficha técnica.</p>',
    resumen: '<p>Estás en <b>Más afectados</b>, la lista de prioridades. Arriba, los 5 lugares con más riesgo; abajo, la tabla de los 20 primeros con sus casos esperados, su probabilidad de alarma y de brote, y su color.</p><p>Toca una fila para verla en el mapa.</p>',
    pronostico: '<p>Estás en <b>Pronóstico</b>. Eliges una provincia y ves dos líneas: lo que <b>realmente pasó</b> y lo que el modelo <b>había pronosticado</b>, con una banda sombreada (el rango) donde se esperaba el valor real.</p><p>Sirve para juzgar si el pronóstico acierta: si la línea real cae casi siempre dentro de la banda, va bien.</p>',
    analitica: '<p>Estás en <b>Analítica</b>: doce gráficos en tres grupos. <b>Territorio</b> (qué zonas tienen más riesgo), <b>Tiempo</b> (en qué meses sube el dengue y cómo vienen las últimas semanas) y <b>Modelo</b> (qué tan bien acierta). Usan los mismos filtros del mapa.</p>',
    historial: '<p>Estás en <b>Historial</b>: cuántos casos de dengue hubo cada año en la provincia elegida y cuánto cambió frente al año anterior. Ahí se ven los años de epidemia, como 2017 y 2023.</p>',
    modelo: '<p>Estás en <b>Evidencia</b>: es la parte que muestra <b>en qué se apoya cada cifra</b> — la comparación de métodos, qué tan actualizada está cada fuente, cómo se calcula cada distrito y sus límites.</p><p>Los botones <b>Actualizar</b> y <b>Cargar casos (CSV)</b> solo funcionan con el servidor local del proyecto.</p>'
  };
  function currentScreen() {
    if (document.body.getAttribute('data-view') !== 'explorar') return 'inicio';
    const t = document.querySelector('[role=tab][aria-selected="true"]');
    return t ? t.getAttribute('data-tab') : 'mapa';
  }

  // ------------------------------------------------------------------ lista para revisar la casa
  const CHECK = [
    'Tanques, bidones y cilindros bien tapados',
    'Baldes y tinas lavados con escobilla esta semana',
    'Floreros y bebederos de animales con agua cambiada',
    'Llantas, botellas y latas sin agua (volteadas o botadas)',
    'Platitos de macetas sin agua acumulada',
    'Techos y canaletas sin charcos',
    'Mosquiteros o mallas en camas y ventanas',
    'Repelente a la mano para la familia'];
  const checklist = () => ({
    html: `<p>¡Vamos! Recorre tu casa y marca lo que ya está listo ✅. Toma unos 10 minutos.</p><div class="cb-check" data-cb-checklist>${CHECK.map((t, i) => `<label><input type="checkbox" data-cb-ck="${i}"> <span>${t}</span></label>`).join('')}<div class="cb-progress"><span style="width:0%"></span></div><p class="cb-progress-txt" aria-live="polite">0 de ${CHECK.length} listos</p></div>`,
    chips: ['¿Qué es el abate?', '¿Sirve fumigar?', '¿Cómo está mi distrito?']
  });

  // ------------------------------------------------------------------ base de conocimiento
  const ICEN_NOTE = '<p class="cb-muted">En 2026 el índice llegó a +5,47, más de lo que el modelo vio al entrenar (+3,15). Por eso su efecto se limita y el riesgo real podría ser incluso mayor.</p>';
  const FEVER = '<p>🌡️ <b>Si tienes fiebre:</b> acude al establecimiento de salud más cercano, toma mucho líquido y <b>no te automediques</b> (evita aspirina e ibuprofeno salvo que un médico lo indique). Consultas: <b>Infosalud 113</b>.</p>';
  const KB = [
    { id: 'saludo', keys: ['hola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'hey', 'que tal', 'saludos', 'ola', 'alo'],
      a: () => ({ html: `<p>${pick(['¡Hola! 😊', '¡Hola, qué gusto!', '¡Hola! 👋'])} Soy el asistente de DengueCast. Puedo decirte <b>cómo viene el dengue en tu distrito</b>, qué hacer para cuidarte y explicarte cualquier cosa de esta página.</p><p>¿De qué distrito eres?</p>`, chips: ['¿Cómo está mi distrito?', '¿Qué es DengueCast?', '¿Qué puedo hacer en mi casa?', 'Explícame esta pantalla'] }) },
    { id: 'gracias', keys: ['gracias', 'muchas gracias', 'genial', 'perfecto', 'excelente', 'ok gracias', 'listo', 'chevere', 'bacan', 'buena', 'ya entendi', 'entendido'],
      a: () => ({ html: `<p>${pick(['¡De nada! 😊', '¡Con gusto!', '¡Para eso estoy!'])} Cuídate mucho y no dejes agua estancada en casa. Si te surge otra duda, aquí sigo.</p>`, chips: ['Revisar mi casa paso a paso', '¿Cómo está mi distrito?'] }) },
    { id: 'adios', keys: ['chau', 'adios', 'hasta luego', 'nos vemos', 'bye'],
      a: () => ({ html: '<p>¡Chau! 👋 Cuídate y cuida a tu familia del zancudo.</p>' }) },
    { id: 'quien', keys: ['quien eres', 'que eres', 'eres un robot', 'eres humano', 'como te llamas', 'eres ia', 'chatgpt', 'con quien hablo'],
      a: () => ({ html: '<p>Soy el asistente automático de DengueCast 🦟 (el zancudo de mi foto es el enemigo, ¡no te preocupes!). Funciono dentro de tu navegador: conozco cada parte de la página y leo los mismos datos del mapa. No envío lo que escribes a ningún lado y no doy diagnósticos médicos.</p>', chips: ['¿Qué es DengueCast?', '¿Cómo está mi distrito?'] }) },
    { id: 'que_es', keys: ['que es denguecast', 'denguecast', 'de que trata', 'que trata', 'para que sirve', 'que hace la pagina', 'que hace la aplicacion', 'que es esta pagina', 'que es esta aplicacion', 'que es esto', 'de que se trata', 'explicame la pagina', 'explicame la aplicacion', 'que es la app', 'para que es', 'objetivo', 'proposito'],
      a: () => ({ html: '<p><b>DengueCast</b> es como un <b>pronóstico del tiempo, pero del dengue</b> ☀️🦟. Avisa con 1 a 4 semanas de anticipación <b>dónde podrían aumentar los casos</b> en Piura, Tumbes y Lambayeque.</p><p>Para cada uno de sus <b>112 distritos</b> dice cuántos casos se esperan, si el riesgo es bajo o alto (por colores), <b>por qué</b> (casos recientes, calor, lluvia, El Niño) y <b>qué hacer</b>.</p><p>Lo pueden usar equipos de salud, municipalidades y cualquier vecino. Es un proyecto académico: ayuda a decidir dónde mirar primero, pero no reemplaza los avisos oficiales.</p>', chips: ['¿Cómo está mi distrito?', '¿Cómo la uso?', '¿Qué significan los colores?', '¿Qué tan confiable es?'] }) },
    { id: 'como_usar', keys: ['como la uso', 'como se usa', 'como uso', 'como usar', 'por donde empiezo', 'que hago primero', 'pasos', 'tutorial', 'guia', 'instrucciones', 'como funciona la pagina', 'como navego', 'que puedo hacer aqui', 'que mas puedo hacer', 'ayuda', 'ayudame', 'no entiendo nada', 'no entiendo la pagina'],
      a: () => ({ html: '<p>¡Es fácil! Son <b>3 pasos</b>:</p><ol><li><b>Elige tu lugar</b> arriba del mapa (Departamento → Provincia → Distrito). Si quieres, también la semana y cuántas semanas hacia adelante mirar.</li><li><b>Mira el color y la ficha:</b> cuántos casos se esperan y por qué.</li><li><b>Mira qué hacer:</b> cada color trae una recomendación.</li></ol><p>O más fácil aún: <b>escríbeme tu distrito</b> y te lo resumo aquí mismo 😉</p>', actions: [{ label: 'Empezar en el mapa', go: 'mapa' }], chips: ['¿Cómo está mi distrito?', 'Explícame esta pantalla', '¿Qué es la semana de corte?'] }) },
    { id: 'pantalla', keys: ['esta pantalla', 'explicame esta pantalla', 'que estoy viendo', 'donde estoy', 'que es esto que veo', 'explicame esto', 'esta seccion', 'que significa esta vista', 'esta vista', 'que veo aqui'],
      a: () => ({ html: SCREENS[currentScreen()] || SCREENS.inicio, chips: ['¿Qué significan los colores?', '¿Cómo está mi distrito?'] }) },
    { id: 'colores', keys: ['colores', 'color', 'que significan los colores', 'verde', 'amarillo', 'naranja', 'rojo', 'niveles', 'nivel', 'leyenda', 'semaforo', 'nivel de riesgo', 'que significa rojo', 'esta en rojo que significa'],
      a: () => ({ html: `<p>Funcionan como un <b>semáforo</b> 🚦:</p><ul class="cb-legend"><li>${badge(0)} Todo tranquilo, sin señales de alarma.</li><li>${badge(1)} Podría haber algo más de casos de lo normal. Ojo.</li><li>${badge(2)} Es probable que haya más casos de lo normal. Hay que actuar.</li><li>${badge(3)} Es probable un brote. Prioridad máxima.</li></ul><p>Importante: <b>rojo significa «revisar primero»</b>, no que ya haya un brote confirmado.</p>`, chips: ['¿Qué es un brote?', '¿Qué puedo hacer en mi casa?', '¿Cómo está mi distrito?'] }) },
    { id: 'alarma_vs_brote', keys: ['diferencia entre alarma y brote', 'alarma y brote', 'alarma o brote', 'alarma vs brote'],
      a: () => ({ html: '<p>Las dos comparan los casos con lo que es <b>normal</b> en ese distrito para esa época del año:</p><ul><li><b>Alarma</b> = <b>más de lo normal</b> (pasa el percentil 75 de su canal endémico y son al menos 5 casos).</li><li><b>Brote</b> = <b>muchísimo más de lo normal</b> (pasa el percentil 95 de toda su historia y son al menos 15).</li></ul><p>Todo brote es también alarma, pero no al revés.</p>' }) },
    { id: 'alarma', keys: ['alarma', 'que es una alarma', 'que es alarma', 'canal endemico', 'percentil 75', 'p75', 'lo habitual'],
      a: () => ({ html: '<p>Hay <b>alarma</b> cuando un distrito tiene <b>más casos de lo normal para esa época del año</b>. Por ejemplo: si en marzo un distrito suele tener de 3 a 8 casos por semana y se esperan 20, eso es alarma.</p><p class="cb-muted">Técnicamente: supera el percentil 75 de su canal endémico (la «franja normal» de años sin epidemia) y son al menos 5 casos.</p>', chips: ['¿Qué es un brote?', '¿Qué significan los colores?'] }) },
    { id: 'brote', keys: ['brote', 'que es un brote', 'epidemia', 'percentil 95', 'p95'],
      a: () => ({ html: '<p>Un <b>brote</b> es cuando los casos se disparan <b>muy por encima de lo normal</b>, algo que casi nunca se ve en ese lugar para esa época.</p><p class="cb-muted">Técnicamente: supera el percentil 95 de toda su historia y son al menos 15 casos por semana.</p>', chips: ['¿Qué puedo hacer en mi casa?', '¿Cómo está mi distrito?'] }) },
    { id: 'prob', keys: ['probabilidad', 'probabilidad de alarma', 'probabilidad de brote', 'prob alarma', 'prob brote', 'porcentaje', 'que significa el porcentaje', 'chance'],
      a: () => ({ html: '<p>La <b>probabilidad</b> dice qué tan posible es que pase algo. Si un distrito tiene <b>70 % de probabilidad de alarma</b>, quiere decir que en situaciones parecidas, unas <b>7 de cada 10 veces</b> terminaron con más casos de lo normal.</p><p>Con la probabilidad de alarma y la de brote se decide el color del distrito.</p>' }) },
    { id: 'casos_esperados', keys: ['casos esperados', 'que son los casos esperados', 'numero de casos', 'cifra', 'estimado'],
      a: () => ({ html: '<p>Los <b>casos esperados</b> son la mejor estimación de cuántos casos de dengue se van a notificar en esa semana. No es exacto: por eso en el detalle siempre viene con un <b>rango</b> (por ejemplo, «unos 12, entre 6 y 20»).</p>' }) },
    { id: 'rango', keys: ['rango', 'p10', 'p90', 'p10 p90', 'incertidumbre', 'intervalo', 'banda', 'que significa el rango', 'margen', 'sombreado'],
      a: () => ({ html: '<p>El <b>rango</b> es el margen de error. Si dice «entre 6 y 20 casos», lo más probable es que el número real caiga ahí (solo hay ~10 % de chance de que sea menos y ~10 % de que sea más).</p><p>Al probarlo con 2020–2025, el valor real cayó dentro del rango <b>9 de cada 10 veces</b>. Un rango ancho significa más incertidumbre.</p>' }) },
    { id: 'anticipacion', keys: ['anticipacion', 'horizonte', 'semanas adelante', 'cuantas semanas', '1 a 4 semanas', 'a futuro', 'con cuanto tiempo', 'adelanto', 'que es la anticipacion'],
      a: () => ({ html: '<p>La <b>anticipación</b> es <b>cuántas semanas hacia adelante</b> quieres mirar: 1, 2, 3 o 4. Con 4 semanas tienes casi un mes para prepararte.</p><p>Dato curioso: el modelo <b>se luce más a 3 y 4 semanas</b>. Para la semana siguiente, mirar los casos más recientes funciona igual de bien.</p>' }) },
    { id: 'corte', keys: ['semana de corte', 'corte', 'que es la semana de corte', 'deslizador', 'slider', 'barra de fechas', 'fecha de corte', 'momentos historicos', 'comparar momentos'],
      a: () => ({ html: `<p>La <b>semana de corte</b> es «el día en que te pones a pronosticar»: se usan datos <b>solo hasta esa semana</b> y se mira hacia adelante.</p><p>Por defecto está en la más reciente${VG ? ` (datos hasta el ${dataDate()})` : ''}. Si la mueves hacia atrás puedes ver <b>qué habría dicho el modelo en el pasado</b>, por ejemplo antes de la epidemia de 2023, y compararlo con lo que pasó.</p>` }) },
    { id: 'se', keys: ['semana epidemiologica', 'se 46', 'se46', 'semana epi'],
      a: () => ({ html: '<p>La <b>semana epidemiológica</b> es la forma en que salud pública cuenta las semanas: van de domingo a sábado, de la 1 a la 52. Así todos comparan las mismas semanas. La SE 46 de 2026 fue del 15 al 21 de noviembre.</p>' }) },
    { id: 'por_que_anio', keys: ['por que hay tanto dengue', 'tanto dengue', 'por que hay tantos casos', 'por que aumento', 'por que subio', 'este ano', 'por que esta tan alto', 'que esta pasando'],
      a: () => ({ html: `<p>Este año se juntan varias cosas que le encantan al zancudo 🦟:</p><ul><li><b>El mar está muy caliente</b> (El Niño costero). Eso trae más calor y lluvias a la costa norte meses después.</li><li><b>Calor:</b> el zancudo se reproduce más rápido y el virus madura antes dentro de él.</li><li><b>Agua estancada</b> por lluvias y por guardar agua en casa: ahí se crían.</li><li>Y cuando ya hay muchos casos, hay más zancudos infectados que contagian a más gente.</li></ul>${ICEN_NOTE}`, chips: ['¿Qué es el ICEN?', '¿Qué puedo hacer en mi casa?'] }) },
    { id: 'cuando_baja', keys: ['cuando baja', 'cuando va a bajar', 'cuando termina', 'cuando se acaba', 'hasta cuando', 'va a empeorar', 'va a mejorar', 'temporada'],
      a: (ctx) => { const r = rankDistricts(1), r4 = rankDistricts(4); const s1 = r.reduce((a, x) => a + x.c.mu, 0), s4 = r4.reduce((a, x) => a + x.c.mu, 0); return { html: `<p>Nadie puede decirlo con certeza, pero te doy dos pistas:</p><ul><li><b>Lo que dice el pronóstico:</b> sumando los 112 distritos, se esperan unos <b>${F(s1)}</b> casos la semana del ${weekOf(1)} y unos <b>${F(s4)}</b> la del ${weekOf(4)}, o sea que en el próximo mes ${s4 > s1 * 1.1 ? '<b>todavía sube</b>' : s4 < s1 * 0.9 ? '<b>empezaría a bajar</b>' : '<b>se mantendría</b>'}.</li><li><b>Lo que suele pasar:</b> en la costa norte el dengue sube con el calor y las lluvias del verano y empieza a bajar cuando llega el frío (otoño-invierno).</li></ul><p>Lo que sí depende de nosotros: sin criaderos en casa, baja más rápido 💪</p>`, chips: ['¿Cómo está mi distrito?', 'Revisar mi casa paso a paso'] }; } },
    { id: 'motivos', keys: ['por que', 'motivos', 'que influye', 'factores', 'variables', 'causas', 'que explica', 'razones'],
      a: () => ({ html: '<p>El pronóstico mira <b>4 cosas</b>:</p><ul><li>📊 <b>Casos recientes</b> y si vienen subiendo (lo que más pesa).</li><li>🌡️ <b>Calor</b> de las últimas 8 semanas.</li><li>🌧️ <b>Lluvia</b> de las últimas 8 semanas.</li><li>🌊 <b>El Niño costero</b> (qué tan caliente está el mar).</li></ul><p>Si me dices tu distrito, en «Ver detalle técnico» te muestro cuáles pesaron más ahí.</p>', chips: ['¿Cómo está mi distrito?', '¿Qué es el ICEN?'] }) },
    { id: 'clima', keys: ['clima', 'temperatura', 'lluvia', 'calor', 'era5', 'pisco', 'senamhi', 'estaciones', 'estacion meteorologica', 'precipitacion', 'llueve'],
      a: () => ({ html: '<p>El clima importa porque el zancudo ama el <b>calor</b> y el <b>agua estancada</b>. DengueCast usa temperatura de <b>ERA5</b> (Copernicus), lluvia de <b>PISCO</b> (SENAMHI) y, para 2026, <b>estaciones del SENAMHI</b> ajustadas para que sean comparables.</p><p class="cb-muted">El clima se mide por provincia: los distritos de una provincia comparten el mismo clima.</p>' }) },
    { id: 'icen', keys: ['icen', 'nino', 'el nino', 'nino costero', 'fenomeno del nino', 'mar', 'oceano', 'temperatura del mar', 'oisst', 'noaa', 'enfen'],
      a: () => ({ html: `<p>El <b>ICEN</b> (Índice Costero El Niño) mide <b>qué tan caliente está el mar</b> frente a nuestra costa 🌊. Cuando se calienta (El Niño costero), unos meses después suele haber <b>más calor y lluvias</b>, y con eso más zancudos y más dengue, como en 2017 y 2023.</p>${ICEN_NOTE}`, chips: ['¿Por qué hay tanto dengue este año?'] }) },
    { id: 'modelo', keys: ['como se calcula', 'como se calcula el pronostico', 'como funciona el pronostico', 'modelo', 'glm', 'poisson', 'algoritmo', 'inteligencia artificial', 'machine learning', 'como predice', 'regresion', 'estadistica', 'como se hizo', 'como sabe'],
      a: () => ({ html: '<p>Imagina a alguien que lleva <b>20 años anotando</b> los casos de dengue, el calor, la lluvia y el mar, y que aprendió qué pasa después de cada combinación. Eso hace el modelo (un <b>GLM de Poisson</b>, una técnica estadística para contar casos):</p><ol><li>Pronostica cada una de las <b>14 provincias</b> con casos recientes, calor, lluvia, El Niño y la época del año.</li><li>A cada <b>distrito</b> le toca una parte del pronóstico de su provincia, según cuántos casos viene aportando.</li></ol><p>No es una «caja negra»: por eso puede decir qué pesó más.</p>', chips: ['¿Cómo se calcula para un distrito?', '¿Qué tan confiable es?'] }) },
    { id: 'distrital', keys: ['como se calcula para un distrito', 'reparto', 'reparto suavizado', 'participacion', 'kappa', 'pronostico distrital', 'como se reparte'],
      a: () => ({ html: '<p>Piensa en la provincia como una <b>torta</b> 🎂: el modelo calcula la torta entera y a cada distrito le toca una tajada según <b>qué parte de los casos aportó en las últimas 8 semanas</b>, mezclado con lo que aportó en los <b>últimos 5 años</b> (para que una semana rara no lo dispare).</p><p class="cb-formula">distrito = provincia × (d8 + 10·s_larga) / (p8 + 10)</p><p class="cb-muted">d8 y p8: casos del distrito y de la provincia en 8 semanas; s_larga: participación del distrito en 260 semanas. Fue el método que mejor funcionó en la validación 2015–2019.</p>' }) },
    { id: 'confiable', keys: ['que tan confiable', 'confiable', 'precision', 'que tan bien funciona', 'acierta', 'exactitud', 'funciona bien', 'puedo confiar', 'desempeno', 'metricas', 'sensibilidad', 'falsos positivos', 'se equivoca', 'es real'],
      a: () => ({ html: '<p>Se le tomó un «examen» con <b>2020–2025</b>, años que el modelo nunca vio:</p><ul><li>En las provincias <b>detectó 9 de cada 10</b> semanas con más casos de lo normal, con pocas falsas alarmas (14 %).</li><li>En los distritos se equivoca en promedio por <b>2 a 4 casos por semana</b>, y el valor real cayó dentro del rango 9 de cada 10 veces.</li><li>Es mejor que «copiar la semana pasada» cuando miras a <b>3 y 4 semanas</b>.</li></ul><p>En resumen: es bueno para <b>saber dónde mirar primero</b>, no para dar el número exacto.</p>', actions: [{ label: 'Ver la evidencia', go: 'modelo' }], chips: ['¿Por qué la prueba es 2020–2025?', '¿Cuáles son las limitaciones?'] }) },
    { id: 'prueba', keys: ['por que la prueba es 2020 2025', 'prueba 2020 2025', 'anos de prueba', 'por que 2020', 'por que no 2000', 'validacion', 'retrospectiva', '2020 2025', 'como se probo'],
      a: () => ({ html: '<p>Los datos van de <b>2000 a 2025</b>, pero se separan como para un examen 📝:</p><ul><li><b>2000–2019:</b> el modelo estudia (aprende).</li><li><b>2020–2025:</b> el examen, con años que <b>nunca vio</b>.</li></ul><p>Si lo evaluáramos con los mismos años con los que estudió, «acertaría» de memoria y las cifras saldrían infladas. Además, el examen incluyó la gran epidemia de 2023 y tuvo que anticiparla sin conocerla.</p>' }) },
    { id: 'mae', keys: ['que es el mae', 'error absoluto medio', 'mae', 'deviance', 'error medio'],
      a: () => ({ html: '<p>El <b>MAE</b> es <b>por cuántos casos se equivoca el pronóstico, en promedio</b>. Un MAE de 3 quiere decir que suele quedar 3 casos arriba o abajo de lo que pasó. Menor es mejor.</p>' }) },
    { id: 'persistencia', keys: ['persistencia', 'repetir la ultima semana', 'metodo simple', 'linea base'],
      a: () => ({ html: '<p>La <b>persistencia</b> es el método más simple: decir que <b>la próxima semana habrá los mismos casos que esta</b>. Sirve de vara para medir: DengueCast le gana a 3 y 4 semanas, empata a 2 y pierde a 1.</p>' }) },
    { id: 'fuentes', keys: ['de donde salen los datos', 'fuentes', 'fuente', 'de donde sale', 'minsa', 'cdc', 'inei', 'origen de los datos', 'sala situacional', 'actualizado', 'que tan actualizado', 'datos son reales'],
      a: () => ({ html: `<p>Todo viene de fuentes públicas y oficiales:</p><ul><li>🏥 <b>Casos:</b> MINSA (2000–2025) y la Sala situacional del CDC Perú para 2026${VG ? `, hasta el ${dataDate()}` : ''}.</li><li>🌡️ <b>Clima:</b> ERA5 (Copernicus), PISCO y estaciones del SENAMHI.</li><li>🌊 <b>Mar:</b> NOAA.</li><li>🗺️ <b>Mapa:</b> INEI, Censo 2007.</li></ul><p>Solo se usan <b>números por distrito y semana</b>: no hay datos de ninguna persona.</p>`, actions: [{ label: 'Ver vigencia de las fuentes', go: 'modelo' }] }) },
    { id: 'limites', keys: ['limitaciones', 'limites', 'debilidades', 'fallas', 'desventajas', 'que no hace', 'advertencias'],
      a: () => ({ html: '<p>Para ser honestos, tiene límites:</p><ol><li>Para la semana siguiente, mirar los casos recientes funciona igual de bien.</li><li>Los distritos heredan el pronóstico y el clima de su provincia.</li><li>El mar de 2026 está más caliente que todo lo que el modelo vio: el riesgo podría estar subestimado.</li><li>Los picos muy extremos pueden quedarse cortos.</li><li>Los casos se notifican con retraso: las últimas semanas pueden crecer.</li><li>9 distritos no tienen dibujo en el mapa (cartografía de 2007).</li></ol><p>Por eso un nivel alto significa <b>«revisar primero»</b>.</p>' }) },
    { id: 'que_hacer', keys: ['que hago', 'que hacer', 'que debo hacer', 'que debo de hacer', 'que puedo hacer en mi casa', 'que puedo hacer', 'como me protejo', 'como me cuido', 'cuidarme', 'protegerme', 'proteger a mi familia', 'recomendaciones', 'recomendacion', 'consejos', 'medidas', 'que me recomiendas'],
      a: () => ({ html: `<p>${pick(['¡Buena pregunta!', 'Te cuento lo que más funciona:', 'Lo más importante está en casa 🏠:'])} El zancudo del dengue se cría en <b>agua limpia estancada</b>, casi siempre dentro o cerca de la casa. Entonces:</p><ul class="cb-tips">${citizenTips(3).map((t) => `<li>${t}</li>`).join('')}</ul><p>Si me dices tu distrito te digo qué tan urgente es ahí.</p>`, chips: ['Revisar mi casa paso a paso', '¿Cómo está mi distrito?', '¿Hay vacuna?'] }) },
    { id: 'checklist', keys: ['revisar mi casa paso a paso', 'revisar mi casa', 'paso a paso', 'checklist', 'lista de revision', 'lista para revisar', 'revisar la casa'],
      a: () => checklist() },
    { id: 'dengue', keys: ['que es el dengue', 'dengue', 'zancudo', 'mosquito', 'aedes', 'aedes aegypti', 'como se contagia', 'contagio', 'transmision', 'virus', 'como da el dengue'],
      a: () => ({ html: '<p>El <b>dengue</b> es una enfermedad por un virus que pasa con la <b>picadura del zancudo Aedes aegypti</b> 🦟 (el de patitas con rayas blancas). El zancudo pica a una persona enferma, se infecta y luego contagia a otras.</p><p>Se cría en <b>agua limpia estancada</b>: baldes, tanques, llantas, floreros. Por eso con calor y lluvia hay más.</p>', chips: ['¿Cuáles son los síntomas?', '¿Qué puedo hacer en mi casa?', '¿Se contagia de persona a persona?'] }) },
    { id: 'contagio_persona', keys: ['de persona a persona', 'se contagia de persona', 'me contagia mi familiar', 'contagioso', 'se pega', 'perro', 'gato', 'mascota', 'mascotas', 'animales'],
      a: () => ({ html: '<p><b>No</b>, el dengue no pasa directamente de persona a persona (ni por abrazos, ni por compartir cubiertos), y tampoco lo transmiten perros ni gatos 🐶🐱. Solo lo contagia el <b>zancudo</b>.</p><p>Pero ojo: si alguien en casa tiene dengue y un zancudo lo pica, ese zancudo puede contagiar a otros. Por eso el enfermo debe <b>dormir con mosquitero</b> y usar repelente mientras tenga fiebre.</p>' }) },
    { id: 'sintomas', keys: ['sintomas', 'signos de alarma', 'me siento mal', 'dolor de cabeza', 'que siento', 'como se si tengo dengue', 'como saber si tengo dengue', 'dolor de huesos', 'manchas'],
      a: () => ({ html: '<p>Los síntomas más comunes son <b>fiebre</b> alta, dolor de cabeza, dolor detrás de los ojos, dolor de músculos y huesos, y a veces manchitas en la piel.</p><p>⚠️ <b>Ve de inmediato</b> al establecimiento de salud si aparece: dolor fuerte de barriga, vómitos que no paran, sangrado de encías o nariz, mucho sueño o decaimiento. Suele pasar justo <b>cuando baja la fiebre</b>, así que no te confíes.</p>' + FEVER + '<p class="cb-note">No soy médico ni doy diagnósticos; esto es información general.</p>', chips: ['Ya tengo dengue, ¿qué hago?', '¿El dengue es peligroso?'] }) },
    { id: 'fiebre', keys: ['fiebre', 'tengo fiebre', 'tiene fiebre', 'me da fiebre', 'si me da fiebre', 'y si me da fiebre', 'con fiebre', 'calentura', 'temperatura alta', 'afiebrado'],
      a: (ctx) => ({ html: `<p>${ctx.child ? 'Entiendo la preocupación 💚. Con niños es mejor no esperar:' : 'Ante fiebre, lo más importante es <b>no esperar</b>:'}</p><ul><li><b>Acude ${ctx.child ? 'hoy mismo' : 'pronto'} al establecimiento de salud</b> más cercano (posta, centro de salud, hospital o EsSalud). Bebés, niños, gestantes y adultos mayores, <b>el mismo día</b>.</li><li><b>Mucho líquido</b> (agua, suero oral) y reposo.</li><li><b>No automediques:</b> nada de aspirina ni ibuprofeno salvo que el médico lo indique.</li><li>Que duerma con <b>mosquitero</b> para que el zancudo no lo pique y contagie a otros.</li></ul><p>⚠️ <b>Ve a emergencia de inmediato</b> si hay dolor fuerte de barriga, vómitos que no paran, sangrado de encías o nariz, mucho sueño o decaimiento, o si ${ctx.child ? 'el niño está muy irritable o no quiere tomar líquidos' : 'empeora cuando baja la fiebre'}.</p><p>📞 Orientación gratuita: <b>Infosalud 113</b>.</p><p class="cb-note">No soy médico ni doy diagnósticos; esto es información general.</p>`, chips: ['¿Cuáles son los síntomas?', '¿A dónde voy?', '¿El dengue es peligroso?'] }) },
    { id: 'tengo_dengue', keys: ['tengo dengue', 'ya tengo dengue', 'me dio dengue', 'me diagnosticaron', 'que tomo', 'que como', 'que puedo tomar', 'cuidados en casa', 'que pastilla', 'medicina para el dengue', 'tratamiento', 'como se cura', 'paracetamol', 'ibuprofeno', 'aspirina'],
      a: () => ({ html: '<p>Lamento que estés pasando por eso 💚. El dengue no tiene un remedio que lo «mate»; se trata cuidando el cuerpo mientras pasa:</p><ul><li><b>Sigue las indicaciones del médico</b> y vuelve a tus controles.</li><li>Toma <b>mucho líquido</b> (agua, suero oral, jugos) y descansa.</li><li><b>No te automediques:</b> evita aspirina e ibuprofeno salvo indicación médica, porque pueden favorecer sangrados.</li><li>Duerme con <b>mosquitero</b> para que el zancudo no te pique y contagie a tu familia.</li></ul><p>⚠️ Vuelve <b>de inmediato</b> si tienes dolor fuerte de barriga, vómitos seguidos, sangrados o mucho decaimiento, sobre todo cuando baja la fiebre.</p><p class="cb-note">Esto es información general; manda lo que te diga tu médico. Consultas: Infosalud 113.</p>' }) },
    { id: 'peligroso', keys: ['es peligroso', 'es grave', 'el dengue mata', 'puedo morir', 'se muere', 'mortal', 'dengue grave', 'hemorragico'],
      a: () => ({ html: '<p>La mayoría de personas se recupera en <b>una o dos semanas</b>. Pero algunas pueden desarrollar <b>dengue grave</b>, que sí puede ser mortal si no se atiende a tiempo.</p><p>La clave es <b>no esperar</b>: con atención oportuna el riesgo baja muchísimo. Presta atención a los signos de alarma (dolor fuerte de barriga, vómitos seguidos, sangrados, decaimiento), sobre todo cuando baja la fiebre.</p>', chips: ['¿Cuáles son los síntomas?', '¿Me puede dar dos veces?'] }) },
    { id: 'reinfeccion', keys: ['dos veces', 'otra vez', 'de nuevo', 'ya tuve dengue', 'me vuelve a dar', 'volver a dar', 'segunda vez', 'inmune', 'quedo inmune'],
      a: () => ({ html: '<p><b>Sí, te puede dar más de una vez</b>. Hay <b>4 tipos</b> de virus del dengue: cuando te da uno, quedas protegido contra ese, pero no contra los otros tres.</p><p>Y ojo: <b>la segunda vez puede ser más fuerte</b>. Si ya tuviste dengue, cuídate igual o más.</p>', chips: ['¿Hay vacuna?', '¿Qué puedo hacer en mi casa?'] }) },
    { id: 'duracion', keys: ['cuanto dura', 'cuantos dias', 'cuanto tiempo dura', 'cuando me recupero'],
      a: () => ({ html: '<p>La <b>fiebre</b> suele durar de <b>2 a 7 días</b>. Los días más delicados suelen ser <b>cuando baja la fiebre</b> (ahí aparecen los signos de alarma). El cansancio puede seguir unas semanas más.</p>' + FEVER }) },
    { id: 'vacuna', keys: ['vacuna', 'hay vacuna', 'vacunarme', 'vacunar', 'qdenga', 'vacuna del dengue', 'donde me vacuno', 'vacunan'],
      a: () => ({ html: '<p><b>Sí 💉.</b> El MINSA aplica gratis la vacuna <b>Qdenga</b>, que protege contra los 4 tipos de dengue. En 2026 está dirigida principalmente a <b>personas de 10 a 20 años</b> de regiones priorizadas, entre ellas <b>Piura, Tumbes y Lambayeque</b>. Son <b>dos dosis</b> separadas por tres meses.</p><p>Pregunta en tu <b>establecimiento de salud</b> o en EsSalud si te corresponde, porque los grupos y lugares pueden cambiar.</p><p class="cb-muted">La vacuna ayuda, pero no reemplaza eliminar los criaderos y usar repelente.</p>', chips: ['¿Qué puedo hacer en mi casa?', '¿Me puede dar dos veces?'] }) },
    { id: 'embarazo_ninos', keys: ['embarazada', 'gestante', 'embarazo', 'bebe', 'bebes', 'nino', 'ninos', 'mi hijo', 'mis hijos', 'adulto mayor', 'abuelo', 'abuelita', 'diabetico', 'hipertenso'],
      a: () => ({ html: '<p>Bebés, niños, gestantes, adultos mayores y personas con enfermedades como diabetes o presión alta tienen <b>más riesgo de complicarse</b>. Para ellos:</p><ul><li><b>Mosquitero</b> al dormir (también en siestas: el zancudo pica de día).</li><li><b>Repelente</b> apto para su edad o condición (pregunta en tu farmacia o establecimiento).</li><li>Ante <b>cualquier fiebre</b>, llévalos <b>ese mismo día</b> al establecimiento de salud. No esperes.</li></ul><p>Los chicos de 10 a 20 años pueden vacunarse en las regiones priorizadas.</p>', chips: ['¿Hay vacuna?', '¿Cuáles son los síntomas?'] }) },
    { id: 'donde_atenderme', keys: ['a donde voy', 'donde voy', 'donde me atiendo', 'donde me atienden', 'hospital', 'posta', 'centro de salud', 'establecimiento de salud', 'emergencia', 'telefono', 'numero', 'llamar'],
      a: () => ({ html: '<p>Acude al <b>establecimiento de salud más cercano</b> (posta, centro de salud u hospital; si tienes seguro, también EsSalud). Si hay signos de alarma, ve directo a <b>emergencia</b>.</p><p>📞 Para orientación, llama gratis a <b>Infosalud 113</b> (MINSA).</p>' }) },
    { id: 'horario', keys: ['a que hora pica', 'hora pica', 'pica de noche', 'pica de dia', 'cuando pica', 'horario'],
      a: () => ({ html: '<p>El zancudo del dengue pica <b>de día</b> 🌅, sobre todo <b>temprano en la mañana</b> y <b>al atardecer</b>. Por eso el repelente se usa también de día, y el mosquitero sirve en siestas y para bebés.</p>' }) },
    { id: 'repelente', keys: ['repelente', 'que repelente', 'cada cuanto repelente', 'deet', 'icaridina'],
      a: () => ({ html: '<p>Usa un repelente de farmacia (con DEET, icaridina o IR3535) y <b>sigue las indicaciones de la etiqueta</b>: cuánto aplicar y cada cuántas horas renovar. Si usas bloqueador, ponte primero el bloqueador y luego el repelente.</p><p>Para bebés, niños pequeños y gestantes, pregunta en la farmacia o en tu establecimiento cuál es adecuado.</p>' }) },
    { id: 'fumigacion', keys: ['fumigar', 'fumigacion', 'fumigan', 'nebulizacion', 'humo', 'sirve fumigar', 'fumigadores'],
      a: () => ({ html: '<p>La fumigación (nebulización) <b>mata los zancudos adultos</b> que están volando en ese momento, pero <b>no mata los huevos ni las larvas</b> del agua. Por eso, si no se eliminan los criaderos, a los pocos días vuelven.</p><p>Cuando pasen las brigadas: <b>abre puertas y ventanas</b>, deja entrar al personal, cubre alimentos y sigue sus indicaciones.</p>', chips: ['¿Qué es el abate?', 'Revisar mi casa paso a paso'] }) },
    { id: 'abate', keys: ['abate', 'larvicida', 'polvo en el tanque', 'temefos', 'bolsita en el agua', 'pusieron algo en mi agua', 'larvas', 'gusanitos en el agua', 'cabezones'],
      a: () => ({ html: '<p>El <b>abate</b> (larvicida) es lo que el personal de salud coloca en tanques y cilindros para <b>matar las larvas</b> del zancudo (esos «gusanitos» que se mueven en el agua).</p><p>Si lo pusieron en tu agua, <b>no lo saques</b> y sigue las indicaciones del personal sobre cuánto dura y cómo usar esa agua. Si ves larvas en un recipiente sin abate: bota el agua y escobilla el recipiente.</p>' }) },
    { id: 'vecino', keys: ['mi vecino tiene dengue', 'vecino', 'alguien en mi casa tiene dengue', 'mi familiar tiene dengue', 'mi mama tiene dengue', 'mi papa tiene dengue', 'mi hermano tiene dengue', 'casos en mi cuadra', 'en mi barrio hay casos'],
      a: () => ({ html: '<p>Si hay alguien con dengue cerca, quiere decir que <b>hay zancudos infectados en la zona</b>. Lo que más ayuda:</p><ul><li>Que la persona enferma <b>duerma con mosquitero</b> y use repelente mientras tenga fiebre.</li><li><b>Revisen juntos las casas</b> de la cuadra: un solo criadero alimenta a toda la manzana.</li><li>Avisen al <b>establecimiento de salud</b> para que vengan las brigadas.</li><li>Si alguien más tiene fiebre, que no espere para atenderse.</li></ul>', chips: ['Revisar mi casa paso a paso', '¿Cuáles son los síntomas?'] }) },
    { id: 'viajar', keys: ['viajar', 'viaje', 'voy a viajar', 'puedo viajar', 'es seguro ir', 'puedo ir', 'vacaciones', 'playa', 'visitar', 'turismo'],
      a: () => ({ html: '<p>🧳 En general, el pronóstico <b>no es motivo para cancelar un viaje</b>, pero sí para cuidarte: lleva repelente y úsalo de día, prefiere ropa que cubra y elige alojamientos con mallas o mosquitero. Si te da fiebre durante o después del viaje, atiéndete y cuenta dónde estuviste.</p><p>Si me dices a qué distrito vas, te digo cómo está.</p>', chips: ['¿Cómo está Máncora?', '¿Cómo está Zorritos?'] }) },
    { id: 'sec_mapa', keys: ['mapa', 'para que sirve el mapa', 'territorio', 'ficha', 'mayor detalle', 'vista sencilla', 'ficha tecnica'],
      a: () => ({ html: SCREENS.mapa, actions: [{ label: 'Ir al mapa', go: 'mapa' }] }) },
    { id: 'sec_resumen', keys: ['para que sirve mas afectados', 'prioridades', 'los 20', 'tabla de los 20', 'seccion mas afectados'],
      a: () => ({ html: SCREENS.resumen, actions: [{ label: 'Ir a Más afectados', go: 'resumen' }] }) },
    { id: 'sec_pronostico', keys: ['seccion pronostico', 'grafico de pronostico', 'pronostico frente a lo ocurrido', 'previsto frente a ocurrido', 'lo que ocurrio', 'pronostico vs'],
      a: () => ({ html: SCREENS.pronostico, actions: [{ label: 'Ir a Pronóstico', go: 'pronostico' }] }) },
    { id: 'sec_analitica', keys: ['analitica', 'graficos', 'doce graficos', '12 graficos', 'doce lecturas', 'estadisticas'],
      a: () => ({ html: SCREENS.analitica, actions: [{ label: 'Ir a Analítica', go: 'analitica' }] }) },
    { id: 'sec_historial', keys: ['historial', 'historico', 'casos por ano', 'anos anteriores', '2017', '2023'],
      a: () => ({ html: SCREENS.historial, actions: [{ label: 'Ir a Historial', go: 'historial' }] }) },
    { id: 'sec_evidencia', keys: ['evidencia', 'metodos', 'comparacion de metodos', 'vigencia de las fuentes'],
      a: () => ({ html: SCREENS.modelo, actions: [{ label: 'Ir a Evidencia', go: 'modelo' }] }) },
    { id: 'sin_mapa', keys: ['no aparece en el mapa', 'no encuentro mi distrito', 'sin mapa', 'no sale mi distrito', 'falta mi distrito', 'distritos sin mapa', 'no esta mi distrito'],
      a: () => ({ html: `<p>Hay <b>9 distritos</b> sin dibujo en el mapa porque la cartografía es del Censo 2007${D && D.sin_poligono ? ` (${Object.keys(D.sin_poligono).map((u) => esc(nice((distSrc[u] || {}).nombre || u))).join(', ')})` : ''}. Igual tienen pronóstico: escríbeme su nombre o elígelo en el selector <b>Distrito</b>.</p><p>Ojo: DengueCast solo cubre <b>Piura, Tumbes y Lambayeque</b>.</p>` }) },
    { id: 'cobertura', keys: ['que zonas', 'que departamentos', 'que lugares', 'cobertura', 'lima', 'arequipa', 'loreto', 'ica', 'cajamarca', 'la libertad', 'trujillo', 'san martin', 'ucayali', 'otras regiones', 'todo el peru'],
      a: () => ({ html: '<p>Por ahora DengueCast cubre solo la <b>costa norte</b>: <b>Piura, Tumbes y Lambayeque</b> (14 provincias, 112 distritos). Para otras regiones, revisa los reportes del CDC Perú (MINSA).</p>', chips: ['¿Cómo está Piura?', '¿Cómo está Tumbes?', '¿Cómo está Lambayeque?'] }) },
    { id: 'modo_local', keys: ['modo local', 'modo local activo', 'verificando servicio', 'api', 'servidor', 'actualizar', 'cargar casos', 'csv', 'plantilla', 'no actualiza', 'reintentar', 'error'],
      a: () => ({ html: '<p>Tranquilo, el aviso <b>«Modo local activo»</b> es normal: la página usa los datos que trae incluidos y todo se puede ver. Solo <b>Actualizar</b> y <b>Cargar casos (CSV)</b> necesitan el servidor local del equipo del proyecto.</p>' }) },
    { id: 'accesibilidad', keys: ['letra', 'tamano de letra', 'letra grande', 'letra pequena', 'contraste', 'no veo bien', 'accesibilidad', 'agrandar'],
      a: () => ({ html: '<p>Arriba a la derecha tienes <b>A+</b> para agrandar la letra y <b>◐</b> para alto contraste. Aquí en el chat también puedes <b>dictar tu pregunta</b> con el micrófono 🎤 si tu navegador lo permite.</p>' }) },
    { id: 'compartir', keys: ['compartir', 'enlace', 'link', 'url', 'mandar a mi familia', 'whatsapp'],
      a: () => ({ html: '<p>Cada sección tiene su propia dirección (<b>#mapa</b>, <b>#mas-afectados</b>, <b>#pronostico</b>…). Copia la dirección del navegador estando ahí y compártela por WhatsApp o correo.</p>' }) },
    { id: 'contexto2026', keys: ['contexto 2026', 'chulucanas separado', 'observacion separada', 'contexto observado'],
      a: () => ({ html: '<p><b>Contexto observado 2026</b> (en Más afectados) muestra datos reales de 2026 <b>aparte</b>, como referencia, sin mezclarlos con el cálculo del modelo.</p>' }) },
    { id: 'ubigeo', keys: ['ubigeo', 'codigo de distrito'],
      a: () => ({ html: '<p>El <b>ubigeo</b> es el código de 6 dígitos que el INEI da a cada distrito (2 del departamento, 2 de la provincia y 2 del distrito). Por ejemplo, 200101 es Piura.</p>' }) },
    { id: 'creditos', keys: ['quien lo hizo', 'quien hizo', 'autores', 'creditos', 'equipo', 'hackathon', 'mills', 'donnelly', 'base cientifica', 'paper', 'investigacion', 'proyecto academico'],
      a: () => ({ html: '<p>DengueCast es un <b>proyecto académico</b>. Su base científica es el estudio de <b>Mills y Donnelly</b> (PLOS Neglected Tropical Diseases, 2024) sobre pronóstico de dengue con clima en el Perú, y usa datos de MINSA/CDC Perú, Copernicus, SENAMHI, NOAA e INEI.</p>' }) },
    { id: 'chiste', keys: ['chiste', 'cuentame un chiste', 'algo gracioso', 'aburrido'],
      a: () => ({ html: `<p>${pick(['¿Qué le dijo un balde tapado a un zancudo? «Aquí no hay sitio para ti» 🪣😄', '¿Sabes cuál es el peor enemigo del zancudo? Una escobilla y alguien con ganas de usarla 🧽😄', 'Un zancudo entra a una casa sin agua estancada y dice: «Uy, aquí no se puede vivir» 🦟🏃'])}</p><p>¿Revisamos tu casa juntos?</p>`, chips: ['Revisar mi casa paso a paso'] }) },
    { id: 'general', keys: ['situacion', 'situacion actual', 'como esta todo', 'como estamos', 'riesgo actual', 'hay brote', 'hay brotes', 'resumen', 'panorama', 'estado actual', 'como va el dengue', 'costa norte', 'en general', 'como esta la region', 'como esta el dengue'],
      a: (ctx) => answerOverview(ctx.h, ctx.greet) },
    { id: 'top', keys: ['cuales son los mas afectados', 'mas afectados', 'ranking', 'peores', 'mas casos', 'top', 'mas riesgo', 'mas peligrosos', 'cuales estan en rojo', 'cuantos distritos', 'donde hay mas', 'que distritos'],
      a: (ctx) => answerOverview(ctx.h, ctx.greet) }
  ];
  KB.forEach((it) => { it.nk = it.keys.map((k) => norm(k).trim()); });
  const STOP = new Set(['que', 'es', 'el', 'la', 'los', 'las', 'de', 'del', 'un', 'una', 'y', 'o', 'a', 'en', 'para', 'por', 'se', 'me', 'mi', 'como', 'esta', 'lo', 'con', 'al', 'su', 'sus', 'significa', 'cual', 'cuales', 'hay', 'si', 'no', 'yo', 'tu', 'te', 'le']);
  function scoreIntents(msg) {
    const toks = msg.trim().split(' ').filter((t) => t && !STOP.has(t));
    return KB.map((it) => {
      let s = 0;
      it.nk.forEach((k) => {
        const n = k.split(' ').length;
        if (msg.indexOf(' ' + k + ' ') >= 0) s = Math.max(s, 1 + 0.6 * (n - 1) + k.length / 40);
        else if (n === 1 && fuzzyMax(k.length) && toks.some((t) => t[0] === k[0] && lev(t, k) <= fuzzyMax(k.length))) s = Math.max(s, 0.85);
      });
      return { it, s };
    }).sort((a, b) => b.s - a.s);
  }
  const byId = (id) => KB.find((x) => x.id === id);

  // ------------------------------------------------------------------ cerebro
  const ctx = { lastPlace: null, h: 2, greet: false, compareFrom: null };
  const GREET_RX = /^ (hola|holi|ola|buenas|buenos dias|buenas tardes|buenas noches|hey|alo|que tal) /;
  const ACTION_RX = / (que (debo|tengo que|puedo|hago|hacer)|debo hacer|debo de hacer|como me (protejo|cuido)|cuidarme|protegerme|me recomiendas|recomendaciones|consejos|medidas|prevenir) /;
  const STATUS_RX = / (como esta|como estara|como viene|como va|como anda|riesgo|casos|situacion|nivel|pronostico|brote|alarma|que tal|y en|y a|y para|esta en|hay dengue|peligroso|seguro) /;
  const TRAVEL_RX = / (viajar|viaje|vacaciones|visitar|playa|es seguro ir|puedo ir|voy a ir) /;
  const COMPARE_RX = / (compara|comparar|comparalo|comparacion|vs|versus|o|cual esta peor|cual esta mejor|diferencia entre) /;
  const HOME_RX = / (vivo en|soy de|mi distrito es|mi provincia es|estoy en|resido en) |(es mi (distrito|provincia|departamento|zona)) /;
  const HOME_ASK_RX = / (mi distrito|mi zona|mi barrio|donde vivo|mi provincia|mi ciudad|mi casa|aqui donde vivo|por mi casa) /;
  const HEALTH_IDS = ['fiebre', 'sintomas', 'tengo_dengue', 'peligroso', 'reinfeccion', 'vacuna', 'embarazo_ninos', 'donde_atenderme', 'contagio_persona', 'duracion', 'abate', 'fumigacion', 'vecino', 'checklist'];

  function reply(text) {
    const msg = norm(text);
    const hParsed = parseH(msg);
    ctx.h = hParsed || currentH();
    ctx.greet = GREET_RX.test(msg) && msg.trim().split(' ').length > 2;
    if (!msg.trim()) return { html: '<p>Escríbeme tu pregunta 🙂</p>' };

    ctx.child = / (mi hijo|mi hija|mis hijos|nino|nina|ninos|bebe|bebito|mi nieto|mi nieta|wawa) /.test(msg);
    // Fiebre o síntomas: la salud de la persona va primero, aunque pregunte «qué hago»
    if (/ (fiebre|calentura|afiebrad[oa]) /.test(msg) && !/ (tengo|tiene|ya tengo) dengue /.test(msg)) return byId('fiebre').a(ctx);
    const sels = resolvePlaces(msg, findPlaces(msg));
    const ranked = scoreIntents(msg);
    const best = ranked[0];
    const wantsAction = ACTION_RX.test(msg) || / que debo /.test(msg);
    const travel = TRAVEL_RX.test(msg);

    // «Castilla es mi distrito», «vivo en Chulucanas»
    if (sels.length && HOME_RX.test(msg)) {
      const p = sels[0].place; setHome(p); ctx.lastPlace = sels[0];
      const res = answerPlace(sels[0], ctx.h, { wantsAction, travel, isHome: true, silentIntro: true });
      res.html = `<p>${ctx.greet ? '¡Hola! ' : ''}¡Listo! Recordaré que tu ${p.kind === 'dist' ? 'distrito' : p.kind === 'prov' ? 'provincia' : 'departamento'} es <b>${esc(p.label)}</b> 📍. La próxima vez solo pregúntame <i>«¿cómo está mi distrito?»</i>.</p>` + res.html;
      res.chips = res.chips.filter((c) => !/ es mi /.test(norm(c)));
      return res;
    }
    // Comparar dos lugares
    if (sels.length >= 2 && (COMPARE_RX.test(msg) || ctx.compareFrom)) { ctx.compareFrom = null; ctx.lastPlace = sels[0]; return answerCompare(sels[0].place, sels[1].place, ctx.h); }
    if (sels.length && ctx.compareFrom && ctx.compareFrom.place !== sels[0].place) { const a = ctx.compareFrom.place; ctx.compareFrom = null; ctx.lastPlace = sels[0]; return answerCompare(a, sels[0].place, ctx.h); }
    if (/ compar(alo|ar|a) con otro /.test(msg)) {
      if (ctx.lastPlace) { ctx.compareFrom = ctx.lastPlace; return { html: `<p>¡Dale! ¿Con qué lugar quieres comparar <b>${esc(ctx.lastPlace.place.label)}</b>? Escríbeme el nombre 👇</p>`, chips: [] }; }
      return { html: '<p>Escríbeme los dos lugares, por ejemplo: <i>compara Castilla y Sullana</i>.</p>' };
    }
    if (sels.length) {
      // Preguntas de salud personal que solo mencionan el lugar de paso
      if (best.s >= 1 && HEALTH_IDS.includes(best.it.id) && !STATUS_RX.test(msg) && !wantsAction) return best.it.a(ctx);
      ctx.lastPlace = sels[0];
      const res = answerPlace(sels[0], ctx.h, { wantsAction, travel, greet: ctx.greet });
      if (sels.length > 1) res.chips = [`Compara ${sels[0].place.label} y ${sels[1].place.label}`].concat(res.chips);
      return res;
    }
    // «¿Cómo está mi distrito?»
    if (HOME_ASK_RX.test(msg) && !(best.s >= 1 && ['sin_mapa', 'cobertura'].includes(best.it.id)) && (STATUS_RX.test(msg) || wantsAction || msg.trim().split(' ').length <= 4)) {
      const home = getHome();
      if (home) { ctx.lastPlace = { place: home, alts: [] }; return answerPlace(ctx.lastPlace, ctx.h, { wantsAction, travel, isHome: true, greet: ctx.greet }); }
      return { html: `<p>${ctx.greet ? '¡Hola! ' : ''}¡Claro! ¿Cuál es tu distrito? Escríbeme su nombre (por ejemplo <i>Chulucanas</i>, <i>Castilla</i> o <i>Aguas Verdes</i>) y, si quieres, lo recuerdo para la próxima 📍.</p>`, chips: ['Chulucanas', 'Castilla', 'José Leonardo Ortiz', 'Aguas Verdes'], focusInput: true };
    }
    // Seguimientos: «¿y a 4 semanas?», «¿y qué hago?»
    if (ctx.lastPlace && hParsed && (best.s < 1.2 || best.it.id === 'anticipacion')) return answerPlace(ctx.lastPlace, ctx.h, { wantsAction, silentIntro: false });
    if (ctx.lastPlace && wantsAction && !/ (fiebre|sintomas|tengo dengue|vacuna) /.test(msg)) return answerPlace(ctx.lastPlace, ctx.h, { wantsAction: true });
    if (ctx.lastPlace && /^ (y|y en|y a|y para|y si|entonces) /.test(msg) && best.s < 1) return answerPlace(ctx.lastPlace, ctx.h, {});

    // ¿Preguntó por un lugar que no está cubierto?
    const um = msg.match(/ (?:como esta|como estara|como va|como viene|como anda|riesgo en|casos en|dengue en|brote en|alarma en|situacion en|y en|vivo en|soy de) ([a-z]{4,})/);
    const NOT_PLACE = new Set(['todo', 'todos', 'toda', 'situacion', 'denguecast', 'esto', 'ahora', 'general', 'semana', 'semanas', 'riesgo', 'dengue', 'pronostico', 'pagina', 'mapa', 'nivel', 'zona', 'barrio', 'ciudad', 'provincia', 'distrito', 'departamento', 'region', 'costa', 'norte', 'peru', 'casa', 'esta', 'este', 'estos', 'estas', 'usted', 'ustedes', 'tanto', 'bien', 'mal']);
    if (um && !NOT_PLACE.has(um[1]) && (best.s < 0.85 || ['general', 'top', 'cobertura'].includes(best.it.id))) {
      return { html: `<p>Mmm, no encontré <b>«${esc(um[1])}»</b> entre los lugares de DengueCast 🤔. La herramienta solo cubre <b>Piura, Tumbes y Lambayeque</b> (112 distritos). ¿Lo escribiste bien? Prueba con el nombre del distrito o la provincia.</p>`, chips: ['¿Cómo está Piura?', '¿Cómo está Tumbes?', '¿Cómo está Lambayeque?'] };
    }
    if (best.s >= 0.85) {
      const res = best.it.a(ctx);
      if (ctx.greet && best.it.id !== 'saludo' && res.html && !/^<p>¡Hola/.test(res.html)) res.html = res.html.replace(/^<p>/, '<p>¡Hola! 😊 ');
      return res;
    }
    // Sugerencias de «¿quisiste decir…?»
    const close = ranked.filter((r) => r.s > 0).slice(0, 2).map((r) => r.it.keys[0]);
    return {
      html: `<p>${pick(['Perdón, no te entendí bien 😅.', 'Uy, esa no me la sé todavía 🤔.', 'Mmm, no estoy seguro de haberte entendido.'])} Prueba preguntándome de otra forma o toca una de estas opciones. También puedes escribir <b>el nombre de tu distrito</b>.</p>`,
      chips: close.map((k) => `¿${k.charAt(0).toUpperCase()}${k.slice(1)}?`).concat(['¿Cómo está mi distrito?', '¿Qué puedo hacer en mi casa?', '¿Qué es DengueCast?']).slice(0, 5)
    };
  }

  // ------------------------------------------------------------------ acciones en la página
  function goTab(tab) {
    const slug = { mapa: 'mapa', resumen: 'mas-afectados', pronostico: 'pronostico', analitica: 'analitica', historial: 'historial', modelo: 'evidencia' }[tab] || 'mapa';
    if (location.hash !== '#' + slug) location.hash = slug;
    else if (window.__dc && window.__dc.showTab) window.__dc.showTab(tab);
  }
  function setSelect(id, value) {
    const el = document.getElementById(id);
    if (!el || el.disabled) return false;
    if (![...el.options].some((o) => o.value === value)) return false;
    el.value = value; el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function showPlace(p) {
    goTab('mapa');
    setTimeout(() => {
      setSelect('dept-select', p.dept);
      if (p.kind !== 'dept') setSelect('prov-cascade', p.prov);
      if (p.kind === 'dist') setSelect('dist-select', p.id);
      const target = document.getElementById(p.kind === 'dist' ? 'detail' : 'map');
      if (target && window.innerWidth < 760) { closePanel(false); target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); }
    }, 60);
  }
  function showProvForecast(prov) {
    goTab('pronostico');
    setTimeout(() => { const i = D ? D.provincias.findIndex((x) => x.nombre === prov) : -1; if (i >= 0) setSelect('prov-select', String(i)); }, 60);
  }

  // ------------------------------------------------------------------ interfaz
  // Zancudo (Aedes, con patas rayadas) dibujado a mano; original del proyecto
  const MOSQUITO = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" class="cb-mosq">
    <circle cx="24" cy="24" r="24" class="cb-mosq-bg"/>
    <g class="cb-mosq-wing"><ellipse cx="27.5" cy="15" rx="9" ry="3.6" transform="rotate(-28 27.5 15)"/><ellipse cx="31" cy="18.5" rx="7.5" ry="2.8" transform="rotate(-8 31 18.5)"/></g>
    <g class="cb-mosq-legs" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20.5 25.5 L15.5 31 L12.5 39"/><path d="M22.5 26.5 L20.5 33.5 L20 41"/><path d="M24.5 26.3 L28 32.5 L31.5 39.5"/>
      <path d="M20 23.5 L14 22 L9.5 26.5"/>
    </g>
    <g class="cb-mosq-stripes" fill="none" stroke-linecap="round"><path d="M14.3 32.4 l2 1.1"/><path d="M20.2 36 l1.6 .2"/><path d="M29 34.5 l1.6 -.8"/><path d="M11.8 23.8 l1.4 1.4"/></g>
    <ellipse cx="31.5" cy="27.5" rx="9.5" ry="3.3" transform="rotate(28 31.5 27.5)" class="cb-mosq-body"/>
    <g class="cb-mosq-stripes" fill="none"><path d="M28.6 24.6 l-1.6 3.1"/><path d="M32 26.4 l-1.6 3.1"/><path d="M35.4 28.3 l-1.5 3"/></g>
    <circle cx="22" cy="23.5" r="3.9" class="cb-mosq-body"/>
    <circle cx="17.2" cy="20.6" r="2.7" class="cb-mosq-body"/>
    <circle cx="16.4" cy="19.9" r=".9" class="cb-mosq-eye"/>
    <path d="M15.4 21.5 L8 26.5" class="cb-mosq-snout" fill="none" stroke-linecap="round"/>
    <path d="M16.5 18.3 Q13.5 13.5 10.5 13.2 M18 18.2 Q17 13 14.5 11.3" class="cb-mosq-ant" fill="none" stroke-linecap="round"/>
  </svg>`;
  const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12l15-7-5.5 15-2.6-6z" fill="currentColor"/></svg>';
  const ICON_MIC = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  const root = document.createElement('div');
  root.className = 'cb-root';
  root.innerHTML = `
    <div class="cb-teaser" hidden><button type="button" class="cb-teaser-x" aria-label="Cerrar sugerencia">${ICON_X}</button><p>¡Hola! 👋 ¿Quieres saber <b>cómo viene el dengue en tu distrito</b>? Pregúntame.</p></div>
    <button type="button" class="cb-launcher" aria-expanded="false" aria-controls="cb-panel"><span class="cb-launcher-av">${MOSQUITO}</span><span class="cb-launcher-txt">¿Dudas? Pregúntame</span></button>
    <section class="cb-panel" id="cb-panel" role="dialog" aria-modal="false" aria-labelledby="cb-title" hidden>
      <header class="cb-head">
        <span class="cb-avatar">${MOSQUITO}</span>
        <div class="cb-head-txt"><h2 id="cb-title">Asistente DengueCast</h2><p><span class="cb-online"></span>Te explico el riesgo de tu zona</p></div>
        <button type="button" class="cb-icon-btn cb-restart" aria-label="Empezar de nuevo" title="Empezar de nuevo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.1-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="cb-icon-btn cb-close" aria-label="Cerrar asistente">${ICON_X}</button>
      </header>
      <div class="cb-log" role="log" aria-live="polite" aria-relevant="additions" tabindex="0"></div>
      <div class="cb-chips" aria-label="Preguntas sugeridas"></div>
      <div class="cb-sugg" aria-label="Lugares que coinciden" hidden></div>
      <form class="cb-form" autocomplete="off">
        <label for="cb-input" class="sr-only">Escribe tu pregunta</label>
        <input id="cb-input" type="text" maxlength="300" placeholder="Pregunta algo o escribe tu distrito…" enterkeyhint="send">
        ${SR ? `<button type="button" class="cb-mic" aria-label="Dictar pregunta" title="Dictar pregunta">${ICON_MIC}</button>` : ''}
        <button type="submit" class="cb-send" aria-label="Enviar">${ICON_SEND}</button>
      </form>
      <p class="cb-foot">Información de apoyo, no diagnóstico médico. Ante fiebre, acude a un establecimiento de salud.</p>
    </section>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const panel = $('.cb-panel'), log = $('.cb-log'), chipsEl = $('.cb-chips'), suggEl = $('.cb-sugg'), input = $('#cb-input'), launcher = $('.cb-launcher'), teaser = $('.cb-teaser');
  let actionStore = [];

  function bubbleHtml(res) {
    let acts = '';
    if (res.actions && res.actions.length) {
      acts = '<div class="cb-actions">' + res.actions.map((a) => { actionStore.push(a); return `<button type="button" class="cb-action" data-cb-act="${actionStore.length - 1}">${esc(a.label)} →</button>`; }).join('') + '</div>';
    }
    return res.html + acts;
  }
  function addUser(text) {
    const el = document.createElement('div');
    el.className = 'cb-msg cb-user';
    el.innerHTML = `<div class="cb-bubble">${esc(text)}</div>`;
    log.appendChild(el); scrollTo();
  }
  function addBot(res) {
    const el = document.createElement('div');
    el.className = 'cb-msg cb-bot';
    el.innerHTML = `<span class="cb-mini-avatar">${MOSQUITO}</span><div class="cb-bubble">${bubbleHtml(res)}</div>`;
    if (res.place) { el._place = res.place; el._opt = res.opt || {}; }
    log.appendChild(el);
    setChips(res.chips || []);
    scrollTo(el);
    return el;
  }
  function scrollTo(el) {
    if (el) log.scrollTop = Math.max(0, el.offsetTop - 10);
    else log.scrollTop = log.scrollHeight;
  }
  function setChips(list) {
    chipsEl.innerHTML = list.map((c) => `<button type="button" class="cb-chip">${esc(c)}</button>`).join('');
    chipsEl.hidden = !list.length;
  }
  function typing(on) {
    let t = log.querySelector('.cb-typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'cb-msg cb-bot cb-typing'; t.innerHTML = `<span class="cb-mini-avatar">${MOSQUITO}</span><div class="cb-bubble"><i></i><i></i><i></i><span class="sr-only">Escribiendo…</span></div>`; log.appendChild(t); scrollTo(); }
    if (!on && t) t.remove();
  }
  function respond(res) {
    typing(true);
    const wait = reduceMotion() ? 0 : Math.min(1100, 380 + (res.html || '').replace(/<[^>]+>/g, '').length * 0.6);
    setTimeout(() => { typing(false); addBot(res); }, wait);
  }
  function ask(text) {
    const q = String(text || '').trim();
    if (!q) return;
    addUser(q);
    setChips([]); hideSugg();
    let res;
    try { res = reply(q); } catch (err) { console.error(err); res = { html: '<p>Uy, tuve un problema para responder eso 😓. Intenta con otra pregunta o revisa el mapa.</p>' }; }
    respond(res);
  }
  function welcome() {
    log.innerHTML = ''; actionStore = []; ctx.lastPlace = null; ctx.compareFrom = null;
    const home = getHome();
    const hour = new Date().getHours();
    const hi = hour < 12 ? '¡Buenos días!' : hour < 19 ? '¡Buenas tardes!' : '¡Buenas noches!';
    addBot({
      html: home
        ? `<p>${hi} 👋 Qué bueno verte de nuevo.</p><p>¿Quieres ver cómo viene <b>${esc(home.label)}</b> esta semana, o tienes otra duda?</p>`
        : `<p>${hi} 👋 Soy el asistente de <b>DengueCast</b>.</p><p>Te ayudo a saber <b>cómo viene el dengue en tu distrito</b> (Piura, Tumbes y Lambayeque), qué hacer para cuidarte y qué significa cada cosa de esta página.</p><p>Para empezar, <b>¿de qué distrito eres?</b> 📍</p>`,
      chips: home
        ? [`¿Cómo está ${home.label}?`, '¿Qué puedo hacer en mi casa?', 'Explícame esta pantalla', 'Cambiar mi distrito']
        : ['Chulucanas', 'Castilla', 'José Leonardo Ortiz', '¿Qué es DengueCast?', 'Explícame esta pantalla']
    });
  }
  let lastFocus = null;
  function openPanel() {
    if (!panel.hidden) return;
    lastFocus = document.activeElement;
    hideTeaser(true);
    panel.hidden = false; root.classList.add('is-open');
    launcher.setAttribute('aria-expanded', 'true');
    if (!log.children.length) welcome();
    setTimeout(() => input.focus(), 30);
  }
  function closePanel(restoreFocus = true) {
    if (panel.hidden) return;
    panel.hidden = true; root.classList.remove('is-open');
    launcher.setAttribute('aria-expanded', 'false');
    stopMic();
    if (restoreFocus) (lastFocus && lastFocus.focus ? lastFocus : launcher).focus();
  }
  function hideTeaser(remember) {
    teaser.hidden = true;
    if (remember) { try { sessionStorage.setItem('dcBotTeaser', '1'); } catch (e) { /* sin almacenamiento */ } }
  }

  // Autocompletar lugares mientras se escribe
  function hideSugg() { suggEl.hidden = true; suggEl.innerHTML = ''; }
  input.addEventListener('input', () => {
    const v = norm(input.value).trim();
    const toks = v.split(' ');
    const frag = toks.slice(-3);
    let found = [], used = 0;
    for (let k = frag.length; k >= 1 && !found.length; k--) {
      const f = frag.slice(-k).join(' ');
      if (f.length < 3) continue;
      found = PLACES.filter((p) => p.kind !== 'dept' && p.keys.some((key) => key.startsWith(f) || key.indexOf(' ' + f) >= 0)).slice(0, 4);
      used = k;
    }
    suggEl.dataset.k = used;
    if (!found.length || found.some((p) => p.nk === v)) { hideSugg(); return; }
    suggEl.innerHTML = found.map((p) => `<button type="button" class="cb-sugg-btn" data-cb-sugg="${p.kind}:${p.id}">📍 <b>${esc(p.label)}</b> <span>${esc(p.kind === 'prov' ? 'provincia' : nice(p.prov))}</span></button>`).join('');
    suggEl.hidden = false;
  });
  suggEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cb-sugg]'); if (!b) return;
    const [kind, id] = b.getAttribute('data-cb-sugg').split(':');
    const p = PLACES.find((x) => x.kind === kind && x.id === id); if (!p) return;
    const words = input.value.trim().split(/\s+/);
    const prefix = words.slice(0, Math.max(0, words.length - (+suggEl.dataset.k || 1))).join(' ');
    input.value = '';
    ask(prefix.split(' ').filter(Boolean).length >= 2 ? `${prefix} ${placeQuery(p)}` : `¿Cómo está ${placeQuery(p)}?`);
    input.focus();
  });

  // Dictado por voz (si el navegador lo permite)
  let rec = null;
  function stopMic() { if (rec) { try { rec.stop(); } catch (e) { /* ya detenido */ } } }
  if (SR) {
    const mic = $('.cb-mic');
    mic.addEventListener('click', () => {
      if (rec) { stopMic(); return; }
      try {
        rec = new SR(); rec.lang = 'es-PE'; rec.interimResults = true; rec.maxAlternatives = 1;
        mic.classList.add('is-on'); mic.setAttribute('aria-label', 'Detener dictado'); input.placeholder = 'Te escucho… 🎤';
        rec.onresult = (ev) => { const r = ev.results[ev.results.length - 1]; input.value = r[0].transcript; if (r.isFinal) { const v = input.value; input.value = ''; ask(v); } };
        rec.onerror = () => {};
        rec.onend = () => { rec = null; mic.classList.remove('is-on'); mic.setAttribute('aria-label', 'Dictar pregunta'); input.placeholder = 'Pregunta algo o escribe tu distrito…'; };
        rec.start();
      } catch (e) { rec = null; mic.classList.remove('is-on'); }
    });
  }

  launcher.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
  $('.cb-close').addEventListener('click', () => closePanel());
  $('.cb-restart').addEventListener('click', () => { welcome(); input.focus(); });
  teaser.addEventListener('click', (e) => { if (e.target.closest('.cb-teaser-x')) { hideTeaser(true); return; } openPanel(); });
  $('.cb-form').addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; ask(v); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !suggEl.hidden) { e.stopPropagation(); hideSugg(); } });
  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.cb-chip'); if (!b) return;
    const t = b.textContent;
    if (t === 'Cambiar mi distrito') { setHome(null); addUser(t); respond({ html: '<p>¡Listo, lo olvidé! 🙂 ¿Cuál es tu distrito ahora?</p>', chips: ['Chulucanas', 'Castilla', 'Sullana', 'Tumbes'] }); return; }
    ask(t); input.focus();
  });
  log.addEventListener('click', (e) => {
    const hb = e.target.closest('[data-cb-h]');
    if (hb) {
      const [kind, id, h] = hb.getAttribute('data-cb-h').split(':');
      const p = PLACES.find((x) => x.kind === kind && x.id === id), msgEl = hb.closest('.cb-msg');
      if (!p || !msgEl) return;
      const res = answerPlace({ place: p, alts: [] }, +h, Object.assign({}, msgEl._opt || {}, { silentIntro: true }));
      const keepIntro = msgEl.querySelector('.cb-bubble > p:first-child:not(.cb-note)');
      const openDet = msgEl.querySelector('details[open]');
      msgEl.querySelector('.cb-bubble').innerHTML = (keepIntro && !keepIntro.querySelector('.cb-card') ? keepIntro.outerHTML : '') + bubbleHtml(res);
      if (openDet) { const d = msgEl.querySelector('details'); if (d) d.open = true; }
      ctx.h = +h;
      const btn = msgEl.querySelector(`[data-cb-h="${kind}:${id}:${h}"]`); if (btn) btn.focus();
      return;
    }
    const pl = e.target.closest('[data-cb-place]');
    if (pl) {
      const [kind, id] = pl.getAttribute('data-cb-place').split(':');
      const p = PLACES.find((x) => x.kind === kind && x.id === id);
      if (p) { addUser(p.label); ctx.lastPlace = { place: p, alts: [] }; respond(answerPlace(ctx.lastPlace, ctx.h || currentH(), {})); }
      return;
    }
    const b = e.target.closest('[data-cb-act]');
    if (!b) return;
    const a = actionStore[+b.getAttribute('data-cb-act')];
    if (!a) return;
    if (a.place) showPlace(a.place);
    else if (a.prov && a.go === 'pronostico') showProvForecast(a.prov);
    else if (a.go) goTab(a.go);
    else if (a.ask) ask(a.ask);
  });
  log.addEventListener('change', (e) => {
    const ck = e.target.closest('[data-cb-ck]'); if (!ck) return;
    const box = ck.closest('[data-cb-checklist]');
    const all = box.querySelectorAll('[data-cb-ck]'), done = box.querySelectorAll('[data-cb-ck]:checked').length;
    box.querySelector('.cb-progress span').style.width = (done / all.length * 100) + '%';
    const txt = box.querySelector('.cb-progress-txt');
    txt.textContent = done === all.length ? '¡Excelente! 🎉 Tu casa está lista. Repite la revisión cada semana.' : `${done} de ${all.length} listos${done >= all.length - 2 ? ' — ¡ya casi!' : ''}`;
    box.classList.toggle('is-done', done === all.length);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) closePanel(); });

  // Sugerencia suave para quien llega por primera vez (una vez por sesión)
  let seen = false;
  try { seen = sessionStorage.getItem('dcBotTeaser') === '1'; } catch (e) { seen = false; }
  if (!seen) setTimeout(() => { if (panel.hidden) teaser.hidden = false; }, 3500);

  window.__dcBot = { open: openPanel, close: closePanel, ask, reply: (t) => reply(t), _setHome: setHome };
})();
