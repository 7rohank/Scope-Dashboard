/* Scope · Keyword Rankings
 * Reads data/keywords.csv (keyword x location x month) and data/keywords-meta.json and draws the
 * Keyword Rankings dashboard. No server, sheet or login is needed: it is a static page.
 */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = { kwGeo: 'India', kwMonth: '', kwCluster: '', kwIntent: '', kwComp: '', kwQ: '', kwSort: { k: 'volume', dir: -1 } };
  const ICON = {
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17v.01"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k] || ''}</svg>`;

  // ---------- helpers ----------
  const pct = (a, n) => (n ? Math.round((1000 * a) / n) / 10 : 0);
  const fmtN = (v) => Number(v).toLocaleString('en-IN');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const groupBy = (rows, key) => { const m = new Map(); rows.forEach((r) => { const k = typeof key === 'function' ? key(r) : r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const isDark = () => document.documentElement.dataset.theme === 'dark';

  // ---------- motion ----------
  function countUp(el, to, suffix = '') {
    const dec = !Number.isInteger(to);
    if (reduceMotion || !isFinite(to)) { el.textContent = (dec ? to.toFixed(1) : fmtN(to)) + suffix; return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 4); const v = to * e; el.textContent = (dec ? v.toFixed(1) : fmtN(Math.round(v))) + suffix; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  const later = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

  // ---------- KPI cards ----------
  function sparkSvg(values, color) {
    if (!values || values.length < 2) return '';
    const max = Math.max(...values, 1), w = 100, h = 32;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - (v / max) * (h - 4) - 2]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const id = 'sg' + Math.random().toString(36).slice(2, 8);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#${id})" stroke="none"/><path d="${line}" stroke="${color}" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function kpis(target, items) {
    const el = $(target);
    el.className = `kpis cols-${items.length}`;
    el.innerHTML = items.map((k) => `
      <div class="kpi" style="--accent:${k.accent}">
        <div class="kpi-top"><span class="kpi-label">${esc(k.label)}</span><span class="kpi-icon">${svg(k.icon)}</span></div>
        <div class="kpi-value${k.text != null ? ' text' : ''}" data-v="${k.value ?? ''}" data-suffix="${k.suffix || ''}">${k.text != null ? esc(k.text) : '0'}</div>
        <div class="kpi-sub">${k.delta || ''}${k.chip != null ? `<span class="chip">${esc(k.chip)}</span>` : ''}<span>${esc(k.sub || '')}</span></div>
        ${k.spark ? `<div class="spark">${sparkSvg(k.spark, k.accent)}</div>` : ''}
      </div>`).join('');
    $$('.kpi-value:not(.text)', el).forEach((v) => countUp(v, +v.dataset.v, v.dataset.suffix));
  }

  // ---------- charts ----------
  const charts = {};
  function chart(id, config) {
    if (charts[id]) charts[id].destroy();
    const cv = document.getElementById(id);
    if (!cv || !window.Chart) return null;
    charts[id] = new Chart(cv, config);
    return charts[id];
  }
  function chartDefaults() {
    if (!window.Chart) return;
    const d = Chart.defaults;
    d.font.family = 'Inter, system-ui, sans-serif';
    d.font.size = 12;
    d.color = css('--fg-2');
    d.borderColor = css('--grid');
    d.maintainAspectRatio = false;
    d.animation.duration = reduceMotion ? 0 : 900;
    d.animation.easing = 'easeOutQuart';
    d.plugins.legend.display = false;
    Object.assign(d.plugins.tooltip, {
      backgroundColor: css('--surface-solid'), titleColor: css('--fg'), bodyColor: css('--fg-2'),
      borderColor: css('--line-2'), borderWidth: 1, padding: 12, cornerRadius: 12,
      titleFont: { weight: '700', family: 'Sora, Inter, sans-serif' }, boxPadding: 5, usePointStyle: true, caretSize: 0,
    });
  }
  const tick = () => ({ padding: 8, color: css('--fg-3') });
  const gridScale = (extra = {}) => ({ grid: { color: css('--grid'), drawTicks: false }, border: { display: false }, ticks: { ...tick(), precision: 0 }, ...extra });
  const noGrid = (extra = {}) => ({ grid: { display: false }, border: { display: false }, ticks: tick(), ...extra });
  const vGrad = (c1, c2) => (ctx) => { const a = ctx.chart.chartArea; if (!a) return c1; const g = ctx.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const hGrad = (c1, c2) => (ctx) => { const a = ctx.chart.chartArea; if (!a) return c1; const g = ctx.chart.ctx.createLinearGradient(a.left, 0, a.right, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const legendTop = { display: true, align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7, padding: 16, font: { weight: '600' } } };


  // ---------- keyword rankings ----------
  /* Data lives in data/keywords.csv (one row per keyword x location x month) and
   * data/keywords-meta.json. Add a new month by appending rows with that month; older
   * months stay in the file, so every report remains available in the month picker. */
  const KW_GEOS = ['India', 'Maharashtra', 'Mumbai', 'Pune', 'Nashik'];
  const CTR = [0, .28, .15, .11, .08, .06, .045, .035, .03, .025, .02];
  let KW = [], KW_MONTHS = [], KW_META = {}, KW_LOADED = false;
  const rankClass = (r) => (!r ? 'r5' : r <= 3 ? 'r1' : r <= 10 ? 'r2' : r <= 20 ? 'r3' : 'r4');
  const rankBadge = (r) => `<span class="rk ${rankClass(r)}">${r || '50+'}</span>`;
  const monthLabel = (m) => { const [y, mo] = m.split('-'); return new Date(Date.UTC(+y, +mo - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  const kwOpp = (d) => { const r = d.rank || 60; return Math.round(d.volume * (r <= 3 ? .1 : r <= 10 ? .6 : r <= 20 ? 1 : .7) * (1 - d.kd / 130)); };
  const kwClicks = (d) => (d.rank >= 1 && d.rank <= 10 ? d.volume * CTR[d.rank] : 0);

  function parseCsv(t) {
    const rows = []; let r = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { r.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.length > 1 || r[0] !== '') rows.push(r); r = []; }
      else f += c;
    }
    if (f !== '' || r.length) { r.push(f); rows.push(r); }
    return rows;
  }
  async function loadKeywords() {
    try {
      const [c, m] = await Promise.all([fetch('data/keywords.csv', { cache: 'no-cache' }), fetch('data/keywords-meta.json', { cache: 'no-cache' }).catch(() => null)]);
      if (!c.ok) throw new Error('csv ' + c.status);
      const p = parseCsv(await c.text());
      const hd = p[0].map((x) => x.trim().toLowerCase());
      KW = p.slice(1).map((r) => { const o = {}; hd.forEach((k, i) => { o[k] = (r[i] || '').trim(); }); return { month: o.month, keyword: o.keyword, cluster: o.cluster || 'Other', intent: o.intent || 'Other', page: o.page || '', geo: o.geo, volume: +o.volume || 0, competition: o.competition || 'Medium', kd: +o.kd || 0, cpc: +o.cpc || 0, rank: +o.rank || 0 }; })
        .filter((d) => d.keyword && d.month && KW_GEOS.includes(d.geo));
      KW_MONTHS = [...new Set(KW.map((d) => d.month))].sort();
      if (!KW_MONTHS.includes(state.kwMonth)) state.kwMonth = KW_MONTHS[KW_MONTHS.length - 1] || '';
      try { KW_META = m && m.ok ? await m.json() : {}; } catch { KW_META = {}; }
    } catch (e) { KW = []; KW_MONTHS = []; }
    KW_LOADED = true;
    fillKeywordFilters();
    renderKeywords();
  }
  function fillKeywordFilters() {
    const mSel = $('#kw-month');
    mSel.innerHTML = KW_MONTHS.slice().reverse().map((m) => `<option value="${esc(m)}">${esc(monthLabel(m))}</option>`).join('');
    mSel.value = state.kwMonth;
    const refill = (sel, vals, key) => { while (sel.options.length > 1) sel.remove(1); vals.forEach((v) => sel.add(new Option(v, v))); sel.value = vals.includes(state[key]) ? state[key] : ''; state[key] = sel.value; };
    refill($('#kw-cluster'), [...new Set(KW.map((d) => d.cluster))].sort(), 'kwCluster');
    refill($('#kw-intent'), [...new Set(KW.map((d) => d.intent))].sort(), 'kwIntent');
  }
  const kwMatch = (d) => (!state.kwCluster || d.cluster === state.kwCluster) && (!state.kwIntent || d.intent === state.kwIntent) && (!state.kwComp || d.competition === state.kwComp) && (!state.kwQ || d.keyword.toLowerCase().includes(state.kwQ.toLowerCase()));
  function kwStats(list) {
    const ranked = list.filter((d) => d.rank > 0);
    return { n: list.length, vol: list.reduce((s, d) => s + d.volume, 0), ranked: ranked.length, top3: ranked.filter((d) => d.rank <= 3).length, top10: ranked.filter((d) => d.rank <= 10).length, avg: ranked.length ? ranked.reduce((s, d) => s + d.rank, 0) / ranked.length : 0, clicks: Math.round(list.reduce((s, d) => s + kwClicks(d), 0)) };
  }
  const kwSetLede = () => { $('#lede').innerHTML = KW_MONTHS.length ? `Where <b>scope.org.in</b> ranks on Google for course keywords in <b>${esc(state.kwGeo)}</b>, report month <b>${esc(monthLabel(state.kwMonth))}</b>. Compare Nashik, Pune, Mumbai, Maharashtra and India with the location filter.` : 'Keyword rankings from data/keywords.csv.'; };

  function renderKeywords() {
    kwSetLede();
    const nt = $('#kw-notice');
    if (!KW_LOADED) return;
    if (!KW.length) { nt.hidden = false; nt.innerHTML = '<b>No keyword data found.</b> Add <code>data/keywords.csv</code> (see the README) and redeploy.'; return; }
    nt.hidden = !KW_META.sample;
    if (KW_META.sample) nt.innerHTML = '<b>Sample data.</b> Volumes, competition and ranks are placeholders, not measured figures. Replace <code>data/keywords.csv</code> with your Search Console / Semrush / Ahrefs export.';
    const idx = KW_MONTHS.indexOf(state.kwMonth), prevMonth = idx > 0 ? KW_MONTHS[idx - 1] : '';
    const inMonth = (mo, geo) => KW.filter((d) => d.month === mo && d.geo === geo && kwMatch(d));
    const rows = inMonth(state.kwMonth, state.kwGeo);
    const prevRows = prevMonth ? inMonth(prevMonth, state.kwGeo) : [];
    const prevRank = new Map(prevRows.map((d) => [d.keyword, d.rank]));
    rows.forEach((d) => { const p = prevRank.get(d.keyword); d.chg = p && d.rank ? p - d.rank : null; d.score = kwOpp(d); });
    const s = kwStats(rows), ps = prevMonth ? kwStats(prevRows) : null;
    const dl = (cur, prev, goodUp = true, unit = '') => { if (!ps) return ''; const d = Math.round((cur - prev) * 10) / 10; if (!d) return '<span class="delta flat">No change</span>'; return `<span class="delta ${(d > 0) === goodUp ? 'good' : 'bad'}" title="vs ${esc(monthLabel(prevMonth))}">${svg(d > 0 ? 'up' : 'down')}${Math.abs(d)}${unit}</span>`; };
    kpis('#kpis-kw', [
      { label: 'Keywords tracked', value: s.n, icon: 'target', accent: '#818cf8', sub: `${s.ranked} ranking in the top 50` },
      { label: 'Monthly search volume', value: s.vol, icon: 'trend', accent: '#22d3ee', sub: state.kwGeo },
      { label: 'Average rank', value: Math.round(s.avg * 10) / 10, icon: 'star', accent: '#fbbf24', delta: dl(s.avg, ps ? ps.avg : 0, false), sub: 'of ranking keywords' },
      { label: 'Top 10 keywords', value: s.top10, icon: 'check', accent: '#34d399', delta: dl(s.top10, ps ? ps.top10 : 0), sub: `${s.top3} in the top 3` },
      { label: 'Est. monthly clicks', value: s.clicks, icon: 'bolt', accent: '#a78bfa', sub: 'from top-10 positions (estimate)' },
      { label: 'Not ranking', value: s.n - s.ranked, icon: 'alert', accent: '#fb7185', sub: 'outside the top 50' },
    ]);
    // rank distribution
    const bk = [0, 0, 0, 0, 0];
    rows.forEach((d) => { bk[!d.rank ? 4 : d.rank <= 3 ? 0 : d.rank <= 10 ? 1 : d.rank <= 20 ? 2 : 3]++; });
    chart('ch-kw-rank', { type: 'bar', data: { labels: ['1 to 3', '4 to 10', '11 to 20', '21 to 50', 'Not ranking'], datasets: [{ data: bk, backgroundColor: ['#34d399', '#86efac', '#fbbf24', '#fb7185', '#94a3b8'], borderRadius: 10, borderSkipped: false, maxBarThickness: 56 }] },
      options: { scales: { x: noGrid(), y: gridScale({ beginAtZero: true }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw} keywords (${pct(c.raw, s.n)}%)` } } } } });
    // volume by cluster
    const byC = [...groupBy(rows, 'cluster')].map(([k, g]) => ({ k, vol: g.reduce((a, d) => a + d.volume, 0), top10: g.filter((d) => d.rank > 0 && d.rank <= 10).length, n: g.length })).sort((x, y) => y.vol - x.vol);
    chart('ch-kw-cluster', { type: 'bar', data: { labels: byC.map((x) => x.k), datasets: [{ data: byC.map((x) => x.vol), backgroundColor: hGrad('rgba(129,140,248,.95)', 'rgba(34,211,238,.9)'), borderRadius: 8, borderSkipped: false, maxBarThickness: 20 }] },
      options: { indexAxis: 'y', scales: { x: gridScale({ beginAtZero: true }), y: noGrid({ ticks: { ...tick(), color: css('--fg-2'), autoSkip: false } }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${fmtN(c.raw)} searches/month`, afterLabel: (c) => ` ${byC[c.dataIndex].top10} of ${byC[c.dataIndex].n} keywords in the top 10` } } } } });
    // trend across months (selected location)
    const tr = KW_MONTHS.map((m) => ({ m, st: kwStats(inMonth(m, state.kwGeo)) }));
    chart('ch-kw-trend', { data: { labels: tr.map((x) => monthLabel(x.m)), datasets: [
      { type: 'bar', label: 'Top-10 keywords', data: tr.map((x) => x.st.top10), backgroundColor: 'rgba(52,211,153,.8)', borderRadius: 10, borderSkipped: false, maxBarThickness: 52, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Avg. rank', data: tr.map((x) => Math.round(x.st.avg * 10) / 10), borderColor: '#818cf8', backgroundColor: '#818cf8', tension: .3, pointRadius: 5, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true }), y2: { position: 'right', reverse: true, grid: { display: false }, border: { display: false }, ticks: { color: '#818cf8' }, title: { display: true, text: 'Avg. rank (lower is better)', color: css('--fg-3') } } }, plugins: { legend: legendTop } } });
    // location comparison (all locations, other filters applied)
    const gs = KW_GEOS.map((g) => ({ g, st: kwStats(inMonth(state.kwMonth, g)) }));
    chart('ch-kw-geo', { data: { labels: gs.map((x) => x.g), datasets: [
      { type: 'bar', label: 'Top-10 share %', data: gs.map((x) => pct(x.st.top10, x.st.n)), backgroundColor: 'rgba(52,211,153,.8)', borderRadius: 10, borderSkipped: false, maxBarThickness: 48, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Avg. rank', data: gs.map((x) => Math.round(x.st.avg * 10) / 10), borderColor: '#fbbf24', backgroundColor: '#fbbf24', pointRadius: 6, showLine: false, yAxisID: 'y2', order: 1 },
    ] }, options: { interaction: { mode: 'index', intersect: false }, scales: { x: noGrid(), y: gridScale({ beginAtZero: true, max: 100, ticks: { ...tick(), callback: (v) => v + '%' } }), y2: { position: 'right', reverse: true, min: 0, grid: { display: false }, border: { display: false }, ticks: { color: '#fbbf24' } } }, plugins: { legend: legendTop } } });
    // quick wins
    const win = rows.filter((d) => d.rank >= 4 && d.rank <= 20).sort((x, y) => y.score - x.score).slice(0, 12);
    $('#tb-kwwin').innerHTML = '<thead><tr><th>Keyword</th><th class="num">Rank</th><th class="num">Volume</th><th class="num">Score</th></tr></thead><tbody>' + (win.map((d) => `<tr><td>${esc(d.keyword)}</td><td class="num">${rankBadge(d.rank)}</td><td class="num">${fmtN(d.volume)}</td><td class="num">${fmtN(d.score)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No keywords between rank 4 and 20.</td></tr>') + '</tbody>';
    // movers
    const mv = rows.filter((d) => d.chg).sort((x, y) => Math.abs(y.chg) - Math.abs(x.chg)).slice(0, 12);
    $('#tb-kwmove').innerHTML = '<thead><tr><th>Keyword</th><th class="num">Was</th><th class="num">Now</th><th class="num">Change</th></tr></thead><tbody>' + (mv.map((d) => `<tr><td>${esc(d.keyword)}</td><td class="num">${prevRank.get(d.keyword)}</td><td class="num">${rankBadge(d.rank)}</td><td class="num ${d.chg > 0 ? 'mv-up' : 'mv-dn'}">${d.chg > 0 ? '▲' : '▼'} ${Math.abs(d.chg)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${prevMonth ? 'No rank changes.' : 'Needs a second report month to compare.'}</td></tr>`) + '</tbody>';
    // heatmap
    const clusters = [...new Set(KW.filter(kwMatch).map((d) => d.cluster))].sort();
    $('#tb-kwheat').innerHTML = '<thead><tr><th>Course</th>' + KW_GEOS.map((g) => `<th>${esc(g)}</th>`).join('') + '</tr></thead><tbody>' + clusters.map((cl) => '<tr><td>' + esc(cl) + '</td>' + KW_GEOS.map((g) => {
      const L = KW.filter((d) => d.month === state.kwMonth && d.geo === g && d.cluster === cl && kwMatch(d) && d.rank > 0);
      if (!L.length) return '<td class="h h0">–</td>';
      const av = L.reduce((x, d) => x + d.rank, 0) / L.length;
      return `<td class="h ${av <= 10 ? 'h1' : av <= 20 ? 'h3' : 'h4'}">${Math.round(av)}</td>`;
    }).join('') + '</tr>').join('') + '</tbody>';
    // main table
    const { k, dir } = state.kwSort;
    const list = rows.slice().sort((x, y) => { let a = x[k], b = y[k]; if (k === 'rank') { a = a || 99; b = b || 99; } if (k === 'chg') { a = a ?? -99; b = b ?? -99; } const c = typeof a === 'number' ? a - b : String(a).localeCompare(String(b)); return c * dir || y.volume - x.volume; });
    $$('#tb-kw th').forEach((th) => { th.classList.toggle('asc', th.dataset.k === k && dir === 1); th.classList.toggle('desc', th.dataset.k === k && dir === -1); });
    $('#kw-count').textContent = `${list.length} keywords · ${state.kwGeo} · ${monthLabel(state.kwMonth)}`;
    $('#tb-kw tbody').innerHTML = list.map((d) => `<tr><td><b>${esc(d.keyword)}</b></td><td>${esc(d.cluster)}</td><td>${esc(d.intent)}</td><td class="muted">${esc(d.page)}</td><td class="num">${fmtN(d.volume)}</td><td><span class="cmp ${esc(d.competition)}">${esc(d.competition)}</span></td><td class="num">${d.kd}</td><td class="num">${d.cpc}</td><td class="num">${rankBadge(d.rank)}</td><td class="num ${d.chg > 0 ? 'mv-up' : d.chg < 0 ? 'mv-dn' : 'mv-0'}">${d.chg ? (d.chg > 0 ? '▲ ' : '▼ ') + Math.abs(d.chg) : '–'}</td><td class="num">${fmtN(d.score)}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">No keywords match.</td></tr>';
    renderKeywords.rows = list;
  }
  function exportKeywordsCsv() {
    const list = renderKeywords.rows || [];
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const head = ['month', 'location', 'keyword', 'course', 'intent', 'page', 'volume', 'competition', 'kd', 'cpc', 'rank', 'change'];
    const csv = [head.join(','), ...list.map((d) => [state.kwMonth, d.geo, d.keyword, d.cluster, d.intent, d.page, d.volume, d.competition, d.kd, d.cpc, d.rank || '', d.chg ?? ''].map(cell).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `keywords-${state.kwGeo}-${state.kwMonth}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- page ----------
  function moveGlider() {
    const a = $('.nav-item.active'), g = $('.nav-glider');
    if (a && g) g.style.transform = `translateY(${a.offsetTop}px)`;
  }
  const render = () => renderKeywords();
  function segmented(el, options, current, onPick) {
    el.innerHTML = options.map(([v, label]) => `<button type="button" role="radio" data-v="${esc(v)}" aria-checked="${v === current}">${esc(label)}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.setAttribute('aria-checked', x === b)); onPick(b.dataset.v); };
  }

  function init() {
    const saved = localStorage.getItem('scope-theme');
    if (saved) document.documentElement.dataset.theme = saved;
    chartDefaults();
    $('#theme').addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('scope-theme', t); chartDefaults(); render(); });
    window.addEventListener('resize', moveGlider);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveGlider);
    if (!window.Chart) $('#lede').insertAdjacentHTML('afterend', '<p class="lede" style="color:var(--rose)">Charts could not load. Please check your connection and reload.</p>');

    segmented($('#kw-geo'), KW_GEOS.map((g) => [g, g]), state.kwGeo, (v) => { state.kwGeo = v; renderKeywords(); });
    [['#kw-month', 'kwMonth'], ['#kw-cluster', 'kwCluster'], ['#kw-intent', 'kwIntent'], ['#kw-comp', 'kwComp']].forEach(([sel, key]) => $(sel).addEventListener('change', (e) => { state[key] = e.target.value; renderKeywords(); }));
    $('#kw-search').addEventListener('input', (e) => { state.kwQ = e.target.value; renderKeywords(); });
    $$('#tb-kw th').forEach((th) => th.addEventListener('click', () => { const k = th.dataset.k; state.kwSort = { k, dir: state.kwSort.k === k ? -state.kwSort.dir : (['keyword', 'cluster', 'intent', 'page', 'competition', 'rank'].includes(k) ? 1 : -1) }; renderKeywords(); }));
    $('#kw-dl').addEventListener('click', exportKeywordsCsv);
    $('#lede').textContent = 'Loading keyword data…';
    $('.nav-item').classList.add('active');
    moveGlider();
    loadKeywords();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
