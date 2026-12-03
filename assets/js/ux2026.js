/* Capa UX 2026: navegación, selección territorial, accesibilidad y analítica.
   Conserva el contrato histórico window.DENGUECAST, usa DENGUECAST_DISTRICT (v2) para el catálogo y el contexto,
   y DENGUECAST_V3 (pronóstico distrital, estaciones, fuentes) cuando está presente. */
(function () {
  'use strict';
  const D = window.DENGUECAST, V2 = window.DENGUECAST_DISTRICT || null;
  const dc = window.__dc;
  const V3 = dc ? dc.V3 : null;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>\"]/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;' }[c]));
  const fmt = (n, d = 0) => n === null || n === undefined || Number.isNaN(+n) ? '—' : Number(n).toLocaleString('es-PE', { maximumFractionDigits:d, minimumFractionDigits:d });
  const nice = (v) => String(v || '').toLocaleLowerCase('es-PE').replace(/(^|[\s-])\p{L}/gu, (c) => c.toLocaleUpperCase('es-PE'));
  const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  if (!D || !dc) return;

  const features = D.geojson?.features || [];
  const catalogById = new Map((V2?.catalog || []).map((x) => [String(x.ubigeo), {
    ubigeo:String(x.ubigeo), distrito:x.district, provincia:x.province, departamento:x.department, hasPolygon:false, hasSeries:true
  }]));
  features.forEach((f) => {
    const x = f.properties, id = String(x.ubigeo), prior = catalogById.get(id) || {};
    catalogById.set(id, { ubigeo:id, distrito:prior.distrito || x.distrito, provincia:prior.provincia || x.provincia, departamento:prior.departamento || x.departamento, hasPolygon:true, hasSeries:prior.hasSeries === true });
  });
  if (!catalogById.size) Object.entries((V3 && V3.distritos) || D.distritos || {}).forEach(([id,x]) => {
    const pi = D.provincias.find((p) => p.nombre === x.provincia);
    catalogById.set(String(id), { ubigeo:String(id), distrito:x.nombre, provincia:x.provincia, departamento:x.departamento || pi?.depto || '', hasPolygon:false, hasSeries:true });
  });
  const catalog = [...catalogById.values()].sort((a,b) => a.departamento.localeCompare(b.departamento,'es') || a.provincia.localeCompare(b.provincia,'es') || a.distrito.localeCompare(b.distrito,'es'));
  const provinceIndex = new Map(D.provincias.map((p,i) => [p.nombre,i]));
  const chartColors = ['#16b8a6','#ff765f','#5e7fc0','#c7e870','#e6a43a','#7a5ba6'];
  const state = { analytic:'territorio', all:false, fontStep:0 };

  function option(value, label, selected) { return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`; }
  function currentFeature() { return dc.S.dist ? catalog.find((x) => x.ubigeo === String(dc.S.dist)) : null; }
  function selectedProvince() { return D.provincias[dc.S.prov] || D.provincias[0]; }

  // Alcance del territorio elegido: 'all' (todos), 'dept' (un departamento) o 'prov' (una provincia).
  // Con un distrito elegido (dc.S.dist) manda el distrito.
  const scope = { mode:'all', dept:'', prov:null };
  const departments = [...new Set(catalog.map((x) => x.departamento))].sort((a,b) => a.localeCompare(b,'es'));
  const provincesOf = (dept) => [...new Set(catalog.filter((x) => !dept || x.departamento === dept).map((x) => x.provincia))].sort((a,b) => a.localeCompare(b,'es'));

  function fillDepartments(preferred) {
    const current = preferred && departments.includes(preferred) ? preferred : '';
    $('dept-select').innerHTML = option('','Todos los departamentos',current==='') + departments.map((v) => option(v,nice(v),v===current)).join('');
    return current;
  }
  function fillProvinces(dept, preferred) {
    const ps = provincesOf(dept);
    const current = preferred && ps.includes(preferred) ? preferred : '';
    $('prov-cascade').innerHTML = option('',dept ? `Todas las provincias de ${nice(dept)}` : 'Todas las provincias',current==='') + ps.map((v) => option(v,nice(v),v===current)).join('');
    return current;
  }
  function fillDistricts(prov, preferred) {
    const sel = $('dist-select');
    if (!prov) { sel.innerHTML = option('','Elige una provincia para ver sus distritos',true); sel.disabled = true; return; }
    sel.disabled = false;
    const ds = catalog.filter((x) => x.provincia === prov);
    sel.innerHTML = option('',`Toda la provincia de ${nice(prov)}`,!preferred) + ds.map((x) => option(x.ubigeo,`${nice(x.distrito)}${x.hasPolygon === false ? ' · sin mapa' : x.hasSeries === false ? ' · sin serie' : ''}`,x.ubigeo===String(preferred || ''))).join('');
  }
  function syncTerritory() {
    const feature = currentFeature(), p = selectedProvince();
    // Si otra vista cambió la provincia (Pronóstico, Prioridades), el alcance pasa a esa provincia.
    if (scope.mode !== 'prov' && scope.prov !== dc.S.prov) scope.mode = 'prov';
    const mode = feature ? 'dist' : scope.mode;
    const deptWanted = feature ? feature.departamento : mode === 'all' ? '' : mode === 'dept' ? scope.dept : p.depto;
    const dept = fillDepartments(deptWanted);
    const prov = fillProvinces(dept, mode === 'dist' ? feature.provincia : mode === 'prov' ? p.nombre : '');
    fillDistricts(prov, feature?.ubigeo || '');
    if (prov && $('prov-select')) $('prov-select').value = provinceIndex.get(prov) ?? dc.S.prov;
    renderMethod(); renderAnalytics();
    focusMap(mode, dept, prov, feature);
    if (mode === 'all' || mode === 'dept') renderOverview(mode, dept);
  }
  function chooseTerritory(dept, prov, ubigeo) {
    if (prov || ubigeo) scope.mode = 'prov';
    else if (dept) { scope.mode = 'dept'; scope.dept = dept; }
    else scope.mode = 'all';
    const pi = provinceIndex.get(prov || provincesOf(dept)[0]);
    if (pi !== undefined && (prov || dept)) dc.S.prov = pi;
    scope.prov = dc.S.prov;
    dc.S.dist = ubigeo || null;
    if ($('prov-select')) $('prov-select').value = dc.S.prov;
    dc.renderAll();
    syncTerritory();
  }

  // ---- Mapa: acercamiento a la zona elegida y contorno, sin cambiar los colores de nivel
  const SVGNS = 'http://www.w3.org/2000/svg';
  const LEVEL_COLORS = ['#157347','#d4a017','#e07b16','#b3262e'];
  let fullBox = null, currentBox = null, zoomFrame = 0;
  const reduceMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setBox(svg, b) {
    currentBox = b;
    svg.setAttribute('viewBox', b.map((v) => v.toFixed(1)).join(' '));
    if (svg.style && typeof svg.style.setProperty === 'function') svg.style.setProperty('--map-scale', (b[2] / fullBox[2]).toFixed(3));
  }
  function animateBox(svg, target) {
    if (!currentBox || reduceMotion() || typeof window.requestAnimationFrame !== 'function') { setBox(svg, target); return; }
    const from = currentBox.slice(), dur = 520;
    let t0 = null;
    if (zoomFrame) window.cancelAnimationFrame(zoomFrame);
    const step = (now) => {
      if (t0 === null) t0 = now;
      const k = Math.min(1, Math.max(0, (now - t0) / dur)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setBox(svg, from.map((v, i) => v + (target[i] - v) * e));
      zoomFrame = k < 1 ? window.requestAnimationFrame(step) : 0;
    };
    zoomFrame = window.requestAnimationFrame(step);
  }
  function focusMap(mode, dept, prov, feature) {
    const svg = $('map');
    if (!svg || typeof document.createElementNS !== 'function' || typeof svg.querySelector !== 'function') return;
    if (!fullBox) { const v = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number); if (v.length !== 4 || !v[2]) return; fullBox = v; currentBox = v.slice(); }
    const old = svg.querySelector('.zone-focus'); if (old) old.remove();
    const paths = [...svg.querySelectorAll('.dist')];
    const info = (el) => catalogById.get(el.getAttribute('data-u')) || {};
    let sel = [];
    if (mode === 'dist') sel = paths.filter((el) => el.getAttribute('data-u') === String(feature.ubigeo));
    if (mode === 'prov' || (mode === 'dist' && !sel.length)) sel = paths.filter((el) => info(el).provincia === (prov || feature?.provincia));
    if (mode === 'dept') sel = paths.filter((el) => info(el).departamento === dept);
    if (!sel.length || typeof sel[0].getBBox !== 'function') { animateBox(svg, fullBox); return; }
    // Contorno exterior: trazo grueso debajo y copias con el mismo color encima (tapa los bordes internos).
    const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'zone-focus'); g.setAttribute('aria-hidden', 'true');
    const layer = (cls, withFill) => { const l = document.createElementNS(SVGNS, 'g'); l.setAttribute('class', cls); sel.forEach((el) => { const c = document.createElementNS(SVGNS, 'path'); c.setAttribute('d', el.getAttribute('d')); if (withFill) c.setAttribute('fill', el.getAttribute('fill') || '#cbd5d3'); l.appendChild(c); }); g.appendChild(l); };
    layer('zone-halo', false); layer('zone-edge', false); layer('zone-fill', true);
    svg.insertBefore(g, svg.querySelector('.plabel'));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    sel.forEach((el) => { const b = el.getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); });
    // Margen alrededor, tamaño mínimo y misma proporción que el mapa completo (el mapa no cambia de alto).
    const ratio = fullBox[3] / fullBox[2], pad = 0.14;
    let w = Math.max((x1 - x0) * (1 + 2 * pad), fullBox[2] * 0.22), h = Math.max((y1 - y0) * (1 + 2 * pad), w * ratio);
    w = Math.max(w, h / ratio); h = w * ratio;
    let x = (x0 + x1) / 2 - w / 2, y = (y0 + y1) / 2 - h / 2;
    if (w >= fullBox[2]) { x = fullBox[0]; y = fullBox[1]; w = fullBox[2]; h = fullBox[3]; }
    else { x = Math.min(Math.max(x, fullBox[0]), fullBox[0] + fullBox[2] - w); y = Math.min(Math.max(y, fullBox[1]), fullBox[1] + fullBox[3] - h); }
    animateBox(svg, [x, y, w, h]);
  }

  // ---- Ficha de resumen cuando se mira toda la costa norte o un departamento
  function renderOverview(mode, dept) {
    if (!V3 || !dc.dcell) return;
    const ci = dc.S.ci, h = dc.S.h, ids = Object.keys(V3.distritos).filter((u) => mode === 'all' || String(V3.distritos[u].departamento) === dept);
    const rows = ids.map((u) => ({ u, c:dc.dcell(ci, h, u) })).filter((r) => r.c);
    if (!rows.length) return;
    const n = [0,0,0,0]; let total = 0;
    rows.forEach((r) => { n[r.c[6]]++; total += r.c[0]; });
    const top = rows.slice().sort((a,b) => b.c[0] - a.c[0]).slice(0, 5);
    const when = new Date(Date.parse(addDays(D.cortes[ci], 7 * h) + 'T00:00:00Z')).toLocaleDateString('es-PE', { day:'numeric', month:'short', year:'numeric', timeZone:'UTC' });
    const names = ['Verde','Amarillo','Naranja','Rojo'];
    $('detail').innerHTML = `<p class="eyebrow">${mode === 'all' ? 'Costa norte' : 'Departamento'}</p><h3>${mode === 'all' ? 'Piura, Tumbes y Lambayeque' : esc(nice(dept))}</h3>
      <span class="caveat">a ${h} semana(s) · semana del ${esc(when)}</span>
      <div class="mini-grid"><div><b>${fmt(total)}</b><span>casos esperados en ${rows.length} distritos</span></div><div><b>${n[3]} de ${rows.length}</b><span>distritos en nivel rojo</span></div></div>
      <ul class="level-count">${[3,2,1,0].map((l) => `<li><i style="background:${LEVEL_COLORS[l]}"></i>${names[l]}<b>${n[l]}</b></li>`).join('')}</ul>
      <h4>Más casos esperados</h4><ol class="why">${top.map((r) => `<li>${esc(nice(V3.distritos[r.u].nombre))} <span class="caveat">(${esc(nice(V3.distritos[r.u].provincia))})</span>: ${fmt(r.c[0])}</li>`).join('')}</ol>
      <p class="caveat">Elige ${mode === 'all' ? 'un departamento, una provincia' : 'una provincia'} o toca un distrito en el mapa para ver su ficha completa.</p>`;
  }

  function setupCascade() {
    scope.prov = dc.S.prov;
    syncTerritory();
    $('dept-select').addEventListener('change', (e) => { fillProvinces(e.target.value); fillDistricts(''); chooseTerritory(e.target.value,'',null); });
    $('prov-cascade').addEventListener('change', (e) => { fillDistricts(e.target.value); chooseTerritory($('dept-select').value,e.target.value,null); });
    $('dist-select').addEventListener('change', (e) => chooseTerritory($('dept-select').value,$('prov-cascade').value,e.target.value || null));
    $('reset-territory').addEventListener('click', () => chooseTerritory('','',null));
  }

  function setupTabs() {
    const tabs = [...document.querySelectorAll('[role="tab"][data-tab]')];
    tabs.forEach((tab,i) => tab.addEventListener('keydown', (e) => {
      let next = i;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i+1)%tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i-1+tabs.length)%tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length-1;
      else return;
      e.preventDefault(); tabs[next].focus(); tabs[next].click();
    }));
    document.querySelectorAll('[data-open-tab]').forEach((b) => b.addEventListener('click', () => {
      dc.showTab(b.getAttribute('data-open-tab')); document.querySelector(`[data-tab="${b.getAttribute('data-open-tab')}"]`)?.focus(); document.querySelector('.app-nav')?.scrollIntoView({behavior:'smooth'});
    }));
    document.querySelector('.app-nav')?.addEventListener('click', () => {
      tabs.forEach((t) => t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1);
      if (dc.S.tab === 'analitica') renderAnalytics();
    });
  }

  function setupAccess() {
    $('text-size').addEventListener('click', () => { state.fontStep = (state.fontStep+1)%3; document.body.classList.toggle('text-large',state.fontStep>0); document.documentElement.style.fontSize = state.fontStep===2 ? '112.5%' : ''; $('text-size').setAttribute('aria-label',state.fontStep ? 'Restablecer tamaño del texto' : 'Aumentar tamaño del texto'); });
    $('contrast').addEventListener('click', () => { const on = !document.body.classList.contains('high-contrast'); document.body.classList.toggle('high-contrast',on); $('contrast').setAttribute('aria-pressed',String(on)); });
  }

  function setRuntimeState(mode, label, detail='') {
    const status = $('runtime-status'), note = $('runtime-note');
    if (!status) return;
    status.className = `runtime-status is-${mode}`;
    $('runtime-status-label').textContent = label;
    status.setAttribute('title', detail || label);
    if (note) note.hidden = mode !== 'local';
  }

  async function checkBackend() {
    setRuntimeState('checking','Verificando servicio','Comprobando la API local de DengueCast');
    if (typeof window.fetch !== 'function') {
      setRuntimeState('local','Modo local','La interfaz usa los datos incluidos porque la API no está disponible.');
      setupUpdatePanel(null);
      return { mode:'local' };
    }
    const controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 2800) : null;
    try {
      const response = await window.fetch('/api/health', { headers:{ Accept:'application/json' }, signal:controller?.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json().catch(() => ({}));
      const version = payload.version || payload.api_version || '';
      setRuntimeState('online','API conectada',version ? `Servicio DengueCast ${version}` : 'Servicio DengueCast disponible');
      setupUpdatePanel(payload);
      return { mode:'online', data:payload };
    } catch (error) {
      setRuntimeState('local','Modo local','La API no respondió. La aplicación continúa con el paquete de datos incluido.');
      setupUpdatePanel(null);
      return { mode:'local', error:String(error?.message || error) };
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  // Panel «Actualizar»: solo se habilita si la API local confirma que acepta escrituras desde este equipo.
  let updateWired = false;
  function setupUpdatePanel(health) {
    const btn = $('update-run'), file = $('cases-file'), st = $('update-status'), mode = $('update-mode');
    if (!btn || !file || !st) return;
    const ok = !!(health && health.actualizacion && health.actualizacion.permitida);
    btn.disabled = !ok; file.disabled = !ok;
    if (mode) mode.textContent = ok ? 'Servidor local conectado' : 'Requiere el servidor local';
    if (!ok || updateWired) return;
    updateWired = true;
    const busy = (b) => { btn.disabled = b; file.disabled = b; window.__dcActualizando = b; if (dc && dc.renderFreshness) dc.renderFreshness(); };
    async function follow(id) {
      for (;;) {
        await new Promise((r) => window.setTimeout(r, 3000));
        let j;
        try { j = await (await window.fetch(`/api/v1/trabajos/${id}`, { headers:{ Accept:'application/json' } })).json(); }
        catch (e) { st.textContent = 'Se perdió la conexión con el servidor.'; busy(false); return; }
        if (j.estado === 'en_curso') { st.textContent = (j.registro || []).slice(-1)[0] || 'En curso…'; continue; }
        const fallos = Object.entries(j.resultado || {}).filter(([,v]) => !v.ok).map(([k,v]) => `${k}: ${v.error}`);
        if (j.estado === 'terminado') { st.textContent = 'Listo. Recargando con los datos nuevos…'; window.setTimeout(() => window.location.reload(), 1500); return; }
        st.textContent = `Terminó con avisos: ${fallos.join(' · ') || j.estado}`;
        busy(false); return;
      }
    }
    async function send(url, body, headers) {
      busy(true);
      try {
        const r = await window.fetch(url, { method:'POST', headers, body });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { st.textContent = j.error ? j.error.message : `Error ${r.status}`; busy(false); return; }
        st.textContent = 'En curso…'; follow(j.trabajo);
      } catch (e) { st.textContent = 'No se pudo contactar al servidor local.'; busy(false); }
    }
    const enCurso = health.actualizacion.trabajo_en_curso;
    if (enCurso) { busy(true); st.textContent = 'Actualizando casos, clima y océano (puede tardar varios minutos)…'; follow(enCurso); }
    btn.addEventListener('click', () => { st.textContent = 'Descargando casos CDC, SENAMHI y OISST…'; send('/api/v1/actualizar', '{}', { 'Content-Type':'application/json', 'X-DengueCast-Accion':'actualizar' }); });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      if (f.size > 2e6) { st.textContent = 'El archivo supera 2 MB.'; return; }
      st.textContent = 'Validando casos…';
      await send('/api/v1/casos', await f.text(), { 'Content-Type':'text/csv', 'X-DengueCast-Accion':'cargar' });
      file.value = '';
    });
  }

  function setupRuntime() {
    $('retry-backend')?.addEventListener('click', () => checkBackend());
    return checkBackend();
  }

  function finishStartup(error) {
    const startup = $('startup-state'), main = $('contenido');
    document.body.classList.remove('app-loading');
    if (main) main.setAttribute('aria-busy','false');
    if (!startup) return;
    if (error) {
      startup.hidden = false;
      startup.innerHTML = `<strong>No se pudo preparar la vista.</strong><span>${esc(error.message || error)}</span>`;
      return;
    }
    startup.hidden = true;
  }

  function renderMethod() {
    const feature = currentFeature();
    const method = feature ? (feature.hasSeries === false ? 'district_without_series' : (V3 ? 'district_v3' : 'provincial_distributed')) : (V3 ? 'province_v3' : 'province_validated');
    const labels = {
      province_v3:['Pronóstico distrital validado','Mapa por distrito. Elige uno para ver su pronóstico, sus estaciones y los motivos.'],
      district_v3:['Pronóstico distrital validado','GLM provincial × participación suavizada del distrito; canal endémico y cortes propios.'],
      province_validated:['Pronóstico provincial validado','GLM Poisson probado en 2020–2025. La ventaja aparece con claridad desde tres semanas.'],
      provincial_distributed:['Estimación distrital derivada','El nivel proviene de la provincia y los casos se reparten con el peso reciente del distrito.'],
      district_without_series:['Distrito sin serie propia','Se muestra el nivel de su provincia; no se calcula una cifra distrital para este polígono.'],
      pooled_district:['Prototipo distrital histórico','Resultado experimental del nuevo análisis; todavía no es una alerta operativa.'],
      hybrid:['Método híbrido en evaluación','Usa estimación distrital solo donde existe señal suficiente y reparto provincial en el resto.']
    };
    const copy = labels[method] || labels.provincial_distributed;
    $('method-banner').innerHTML = `<strong>${esc(copy[0])}</strong><span>${esc(copy[1])}</span>`;
    $('status-method').textContent = V3 ? 'Distrital validado' : (feature ? copy[0] : labels.province_validated[0]);
    if ($('hero-map-count')) $('hero-map-count').textContent = fmt(catalog.filter((x)=>x.hasPolygon && x.hasSeries).length);
  }

  function renderContext() {
    const sources = V2?.sources || {}, observed = sources.observed_2026_context;
    const checks = sources.new_2026_files?.checks || {}, daily = observed?.daily_dashboard;
    if (!daily) {
      $('context-2026-body').innerHTML = '<div class="empty-state"><strong>Contexto no disponible</strong><span>La interfaz sigue operativa con la prueba histórica 2020–2025.</span></div>';
      return;
    }
    const north = Object.values(daily.departments || {}).reduce((sum,x) => sum + (+x.cases || 0), 0);
    const chulucanas = checks.indicator_chulucanas_cases?.['2026'];
    const station = checks.chulucanas_valid_days_min_20_hours;
    $('context-2026-body').innerHTML = `<p>Instantánea de la sala diaria del CDC.</p><div class="context-stat"><strong>${fmt(daily.national?.cases)}</strong><span>casos en Perú al ${esc(daily.cutoff)}</span></div><div class="context-stat"><strong>${fmt(north)}</strong><span>casos en Piura, Lambayeque y Tumbes</span></div><div class="context-stat"><strong>${fmt(chulucanas)}</strong><span>casos del indicador anual recibido para Chulucanas</span></div><p class="context-note">${V3 && String(V3.meta.casos_hasta) >= '2026' ? 'El pronóstico usa los casos semanales por distrito de la Sala situacional del CDC; esta instantánea es solo referencia.' : `La estación de Chulucanas aporta ${fmt(station)} días válidos, pero no una serie semanal comparable para los 112 distritos. Por eso estos datos no actualizan el pronóstico.`}</p>`;
    if (!V3) $('status-context').textContent = `CDC · ${daily.cutoff} · separado`;
  }

  const fdate = (iso) => { if (!iso) return '—'; const [y,m,d] = iso.split('-'); const M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return d ? `${+d} ${M[+m-1]} ${y}` : `${M[+m-1]} ${y}`; };
  function renderSourceStatusV3() {
    const age = (iso) => (Date.now() - Date.parse((iso.length === 7 ? iso + '-01' : iso) + 'T00:00:00Z')) / 864e5;
    $('source-status-list').innerHTML = V3.fuentes.map((x) => `<div class="source-status-item${age(x.hasta) > 75 ? ' stale' : ''}"><i aria-hidden="true"></i><div><strong>${esc(x.nombre)} · hasta ${esc(fdate(x.hasta))}</strong><span>${esc(x.detalle)}</span></div></div>`).join('');
    const f = Object.fromEntries(V3.fuentes.map((x) => [x.id, x])), ic = V3.vigente.meta.icen_ultimo_mes;
    const se = V3.vigente.meta.semana_epi;
    $('status-cases').textContent = String(f.casos.hasta) >= '2026' && se ? `CDC · hasta la SE ${se[1]}-${se[0]}` : `MINSA · hasta ${fdate(f.casos.hasta)}`;
    $('status-climate').textContent = 'ERA5/PISCO + SENAMHI';
    $('status-context').textContent = `ICEN ${fdate(ic.mes)}: ${ic.icen > 0 ? '+' : ''}${fmt(ic.icen,1)}`;
    if ($('status-context-label')) $('status-context-label').textContent = 'El Niño';
  }
  function renderSourceStatus() {
    if (V3) { renderSourceStatusV3(); return; }
    const s = V2?.sources || {};
    const src = s.cases ? [
      {name:'Casos semanales del modelo',detail:`MINSA · cierre ${s.cases.cutoff}`,stale:true},
      {name:'Temperatura provincial',detail:`ERA5 · cierre ${s.temperature?.cutoff || '2025'}`,stale:true},
      {name:'Lluvia provincial',detail:`PISCO · cierre ${s.rain?.cutoff || '2025'}`,stale:true},
      {name:'Archivos recibidos de 2026',detail:'Validados; no integrados por cobertura o frecuencia insuficiente',stale:true},
      {name:'Contexto oficial 2026',detail:`CDC Perú · ${s.observed_2026_context?.daily_dashboard?.cutoff || 'corte verificado'} · separado del modelo`,stale:false}
    ] : [
      {name:'Casos del modelo',detail:'MINSA 2000–2025',stale:true},
      {name:'Temperatura y lluvia',detail:'Fuentes históricas por provincia',stale:true},
      {name:'Contexto 2026',detail:'No disponible en este paquete',stale:true}
    ];
    $('source-status-list').innerHTML = src.map((x) => `<div class="source-status-item${x.stale?' stale':''}"><i aria-hidden="true"></i><div><strong>${esc(x.name)}</strong><span>${esc(x.detail)}</span></div></div>`).join('');
    if (s.cases) $('status-cases').textContent = `MINSA · hasta ${s.cases.cutoff.slice(0,4)}`;
    if (s.temperature || s.rain) $('status-climate').textContent = 'ERA5 y PISCO · escala provincial';
  }

  function renderDistrictEvidenceV3(el) {
    const ev = V3.evaluacion, sem = (k) => `${k} semana${k > 1 ? 's' : ''}`;
    const rows = ev.metodos.filter((m) => m.mae_prueba !== null).map((m) => { const chosen = m.id === ev.metodo_elegido;
      return `<tr${chosen?' class="selected-method"':''}><th scope="row">${esc(m.nombre)}${chosen?' <span class="method-choice">elegido</span>':''}</th><td>${fmt(m.mae_cv,2)}</td><td>${fmt(m.dev_cv,2)}</td><td>${fmt(m.mae_prueba,2)}</td><td>${fmt(m.dev_prueba,2)}</td></tr>`; }).join('');
    const ph = ev.mae_prueba_por_horizonte, el_ = ph[ev.metodo_elegido] || {}, pe = ph.D0a_persistencia || {};
    const gana = [1,2,3,4].filter((k) => el_[k] < pe[k]), pierde = [1,2,3,4].filter((k) => el_[k] >= pe[k]);
    const dp = ev.deteccion_prueba || {}, na = dp.alarma_naranja, ro = dp.brote_rojo;
    const nombre = (ev.metodos.find((m) => m.id === ev.metodo_elegido) || {}).nombre || ev.metodo_elegido;
    el.innerHTML = `<div class="proof-summary"><strong>${esc(nombre)}</strong><p>Elegido con validación 2015–2019. En la prueba 2020–2025 ${gana.length ? 'supera a la persistencia a ' + gana.map(sem).join(' y ') : 'no supera a la persistencia'}${pierde.length ? '; la persistencia gana a ' + pierde.map(sem).join(' y ') : ''}.${na ? ` Naranja: acierta ${fmt(na.precision*100)} % de sus avisos y detecta ${fmt(na.sensibilidad*100)} % de las alarmas; rojo: ${fmt(ro.precision*100)} % y ${fmt(ro.sensibilidad*100)} %.` : ''}</p></div><div class="table-wrap"><table><caption>Error medio por método (4 horizontes)</caption><thead><tr><th>Método</th><th>MAE validación</th><th>Desv. validación</th><th>MAE prueba</th><th>Desv. prueba</th></tr></thead><tbody>${rows}</tbody></table></div><p class="microcopy">Menor es mejor. Cortes de color fijados para acertar como la provincia (validación 2015–2019).</p>`;
  }
  function renderDistrictEvidence() {
    const el = $('district-method-evidence'), ev = V2?.evaluation;
    if (!el) return;
    if (V3?.evaluacion) { renderDistrictEvidenceV3(el); return; }
    if (!ev?.final_test) {
      el.innerHTML = '<div class="empty-state"><strong>Sin evaluación distrital adjunta</strong><span>Se conserva el reparto provincial documentado.</span></div>';
      return;
    }
    const labels = { provincial_distributed:'Reparto provincial', pooled_district_glm:'GLM distrital agrupado', hybrid:'Híbrido' };
    const rows = Object.keys(ev.final_test).map((key) => {
      const cv = ev.cv?.[key] || {}, test = ev.final_test[key] || {}, chosen = key === ev.selected_method;
      return `<tr${chosen?' class="selected-method"':''}><th scope="row">${esc(labels[key] || key)}${chosen?' <span class="method-choice">elegido</span>':''}</th><td>${fmt(cv.mae,2)}</td><td>${fmt(cv.poisson_deviance,2)}</td><td>${fmt(test.mae,2)}</td><td>${fmt(test.poisson_deviance,2)}</td></tr>`;
    }).join('');
    el.innerHTML = `<div class="proof-summary"><strong>Se mantiene el reparto provincial.</strong><p>Fue el método seleccionado antes de abrir la prueba final. El GLM distrital experimental no justificó reemplazarlo y sigue solo como evidencia.</p></div><div class="table-wrap"><table><caption>Validación temporal y prueba final por método</caption><thead><tr><th>Método</th><th>MAE validación</th><th>Desv. validación</th><th>MAE prueba</th><th>Desv. prueba</th></tr></thead><tbody>${rows}</tbody></table></div><p class="microcopy">MAE y desviación Poisson: menor es mejor. Los datos semanales terminan en 2025; esta comparación no es una alerta 2026.</p>`;
  }

  function barRows(rows, color=chartColors[0], suffix='') {
    if (!rows.length) return '<div class="empty-state"><strong>Sin datos para esta selección</strong><span>Prueba otro territorio o semana de corte.</span></div>';
    const max = Math.max(1,...rows.map((x)=>Math.max(0,+x.value||0)));
    return `<div class="data-pairs" role="list">${rows.map((x)=>`<div role="listitem" aria-label="${esc(x.label)}: ${fmt(x.value,x.decimals||0)}${suffix}"><span>${esc(x.label)}</span><span class="mini-bar" aria-hidden="true"><i style="width:${Math.max(2,(+x.value||0)/max*100).toFixed(1)}%;background:${color}"></i></span><b>${fmt(x.value,x.decimals||0)}${suffix}</b></div>`).join('')}</div>`;
  }
  function card(title,note,body,theme) { return `<article class="analytic-card" data-theme="${theme}"><h3>${esc(title)}</h3><p>${esc(note)}</p>${body}</article>`; }
  function analyticsCards() {
    const ci=dc.S.ci,h=dc.S.h,p=selectedProvince(),feature=currentFeature(),pi=dc.S.prov;
    const allPred=D.provincias.map((x,i)=>{const c=D.pred[h]?.[ci]?.[i];return c?{label:nice(x.nombre),value:c[0],alarm:c[3]}:null}).filter(Boolean);
    const predRows=[...allPred].sort((a,b)=>b.value-a.value).slice(0,7);
    const alarmRows=[...allPred].sort((a,b)=>b.alarm-a.alarm).slice(0,7).map(x=>({label:x.label,value:x.alarm*100,decimals:0}));
    const depRows=V3 ? Object.keys(V3.distritos).filter(u=>V3.distritos[u].departamento===p.depto).map(u=>({label:nice(V3.distritos[u].nombre),value:(dc.dcell(ci,h,u)||[0,0,0,0])[3]/10,decimals:0})).sort((a,b)=>b.value-a.value).slice(0,7)
      : [...new Set(catalog.filter(x=>x.hasSeries).map(x=>x.departamento))].map(dep=>({label:nice(dep),value:catalog.filter(x=>x.hasSeries&&x.departamento===dep).length}));
    const weekIndex = Math.max(0, D.semanas.indexOf(addDays(D.cortes[ci],-6)));
    const districtRows=catalog.filter(x=>x.hasSeries&&x.provincia===p.nombre).map(x=>({label:nice(x.distrito),value:(D.casos_dist?.[x.ubigeo]||[]).slice(Math.max(0,weekIndex-51),weekIndex+1).reduce((a,b)=>a+(+b||0),0)})).sort((a,b)=>b.value-a.value).slice(0,7);
    const cutYear=+D.cortes[ci].slice(0,4), annual=Object.entries(D.anual?.[p.nombre]||{}).filter(([year])=>+year<=cutYear).slice(-8).map(([label,value])=>({label,value}));
    const distSeries=feature ? (D.casos_dist?.[feature.ubigeo]||[]) : (D.casos_prov?.[p.nombre]||[]);
    const recentStart=Math.max(0,weekIndex-11), recent=distSeries.slice(recentStart,weekIndex+1).map((value,i)=>({label:(D.semanas[recentStart+i]||'').slice(5),value}));
    const month=Array.from({length:12},(_,m)=>{let sum=0,n=0;(D.semanas||[]).forEach((date,i)=>{if(+date.slice(5,7)===m+1){sum+=+(D.casos_prov?.[p.nombre]?.[i]||0);n++;}});return{label:['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][m],value:n?sum/n:0,decimals:1};});
    const trend=recent.slice(-8);
    const ratios=[1,2,3,4].map(x=>{const r=D.final.find(v=>v.modelo===D.meta.modelo_elegido&&v.horizonte===x);return{label:`${x} sem.`,value:r?.mae_vs_mejor_M0||0,decimals:2};});
    const chosen=D.final.filter(x=>x.horizonte===h&&['M0a_persistencia','M1_glm_poisson','M3_rf_tasa_clima','M5_rf_profe'].includes(x.modelo)).map(x=>({label:({M0a_persistencia:'Persistencia',M1_glm_poisson:'GLM elegido',M3_rf_tasa_clima:'RF + clima',M5_rf_profe:'RF profesor'})[x.modelo],value:x.mae,decimals:1}));
    const cover=[{label:'Cobertura P10–P90',value:D.meta.cobertura_final*100,decimals:0},{label:'Sensibilidad alarma',value:D.meta.deteccion_final.alarma.sensibilidad*100,decimals:0},{label:'Sensibilidad brote',value:D.meta.deteccion_final.brote.sensibilidad*100,decimals:0}];
    const evLabels={provincial_distributed:'Reparto provincial',pooled_district_glm:'GLM distrital',hybrid:'Híbrido'};
    const districtMethods=V3 ? V3.evaluacion.metodos.filter(m=>m.mae_prueba!==null&&m.id!=='D0b_canal_endemico').map(m=>({label:m.nombre,value:m.mae_prueba,decimals:2}))
      : Object.entries(V2?.evaluation?.final_test||{}).map(([key,value])=>({label:evLabels[key]||key,value:value.mae,decimals:2}));
    return [
      card('Casos esperados por provincia','Siete valores más altos en el corte elegido.',barRows(predRows,chartColors[0]),'territorio'),
      card('Probabilidad de alarma','Comparación provincial; no confirma un brote.',barRows(alarmRows,chartColors[1], ' %'),'territorio'),
      V3 ? card(`Alarma por distrito · ${nice(p.depto)}`,'Siete distritos con mayor probabilidad.',barRows(depRows,chartColors[2],' %'),'territorio')
         : card('Cobertura territorial','Distritos con serie por departamento.',barRows(depRows,chartColors[2]),'territorio'),
      card(`Distritos de ${nice(p.nombre)}`,'Casos observados en las 52 semanas previas al corte.',barRows(districtRows,chartColors[3]),'territorio'),
      card(`Historia anual · ${nice(p.nombre)}`,'Ocho años más recientes de la serie observada.',barRows(annual,chartColors[0]),'tiempo'),
      card(feature?`Últimas semanas · ${nice(feature.distrito)}`:`Últimas semanas · ${nice(p.nombre)}`,'Doce semanas observadas antes del cierre de la serie.',barRows(recent,chartColors[1]),'tiempo'),
      card('Patrón mensual histórico','Promedio semanal por mes en toda la serie.',barRows(month,chartColors[2]),'tiempo'),
      card('Pulso reciente','Ocho valores semanales de la selección.',barRows(trend,chartColors[3]),'tiempo'),
      card('Modelo frente a persistencia','Cociente de error; menos de 1 favorece al modelo.',barRows(ratios,chartColors[1]),'modelo'),
      card(`Métodos · ${h} semana(s)`,'Error absoluto medio en la prueba final.',barRows(chosen,chartColors[2]),'modelo'),
      card('Detección e incertidumbre','Métricas de la prueba 2020–2025.',barRows(cover,chartColors[0], ' %'),'modelo'),
      card('Métodos distritales','Error medio en la prueba 2020–2025; menor es mejor.',barRows(districtMethods,chartColors[3]),'modelo')
    ].join('');
  }
  function applyAnalyticsVisibility() {
    [...document.querySelectorAll('.analytic-card')].forEach((el)=>{el.hidden=!state.all&&el.dataset.theme!==state.analytic;});
    document.querySelectorAll('[data-analytic]').forEach((b)=>{const on=b.dataset.analytic===state.analytic;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
    $('analytics-more').textContent=state.all?'Ver solo el tema elegido':'Ver las 12 lecturas'; $('analytics-more').setAttribute('aria-expanded',String(state.all));
  }
  function renderAnalytics() { if(!$('analytics-grid'))return; $('analytics-grid').innerHTML=analyticsCards(); applyAnalyticsVisibility(); }

  function renderForecastTable() {
    const p=selectedProvince(), u=dc.S.dist && V3 && dc.dcell(dc.S.ci,1,dc.S.dist) ? dc.S.dist : null;
    const rows=[1,2,3,4].map((h)=>{const c=u?dc.dcell(dc.S.ci,h,u):D.pred[h]?.[dc.S.ci]?.[dc.S.prov];if(!c)return '';const pc=(v)=>fmt(u?v/10:v*100);return `<tr><th scope="row">${h} semana${h>1?'s':''}</th><td>${fmt(c[0],u?1:0)}</td><td>${fmt(c[1])}–${fmt(c[2])}</td><td>${pc(c[3])} %</td><td>${pc(c[4])} %</td></tr>`;}).join('');
    const nombre = u ? nice(V3.distritos[u].nombre) : nice(p.nombre);
    $('fc-chart-table').innerHTML=rows?`<div class="table-wrap"><table><caption>${esc(nombre)}, corte elegido</caption><thead><tr><th>Horizonte</th><th>Esperado</th><th>P10–P90</th><th>Alarma</th><th>Brote</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty-state"><strong>Sin pronóstico para este corte</strong><span>Elige otra semana histórica.</span></div>';
  }

  function refresh() { syncTerritory(); renderForecastTable(); renderContext(); renderSourceStatus(); renderDistrictEvidence(); }
  window.DCUX={refresh,syncTerritory,checkBackend};

  try {
    setupCascade(); setupTabs(); setupAccess(); setupRuntime(); renderContext(); renderSourceStatus(); renderDistrictEvidence(); renderAnalytics(); renderForecastTable();
    document.querySelectorAll('[data-analytic]').forEach((b)=>b.addEventListener('click',()=>{state.analytic=b.dataset.analytic;state.all=false;applyAnalyticsVisibility();}));
    $('analytics-more').addEventListener('click',()=>{state.all=!state.all;applyAnalyticsVisibility();});
    document.body.addEventListener('click',(e)=>{if(e.target.closest?.('.dist')||e.target.closest?.('[data-prov]')) setTimeout(syncTerritory,0);});
    finishStartup();
  } catch (err) {
    const panel=$('app-error'); panel.hidden=false; panel.textContent='No se pudo completar la experiencia avanzada: '+err.message; console.error(err);
    finishStartup(err);
  }
})();
